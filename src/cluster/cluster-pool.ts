import { fork, spawn, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { DisconnectedError, OperationalError } from '../core/errors.js'
import { MetricsRegistry } from '../observability/metrics.js'
import type { ModuleRef } from '../tasks.js'
import { sanitizeWorkerEnv } from '../tier2/launch-spec.js'
import type {
  ParentToShardMessage,
  SerializableBotConnectSpec,
  ShardToParentMessage,
} from './shard-protocol.js'

export interface ClusterPoolOptions {
  readonly maxBotsPerShard?: number
  readonly maxShards?: number
  readonly maxConcurrentWorkersPerShard?: number
  readonly shardMaxRssBytes?: number
  readonly recycleDrainTimeoutMs?: number
  readonly shardEntryPath?: string
  readonly workerEntryPath?: string
  readonly sharedChunksPerShard?: boolean
}

export interface ShardStatus {
  readonly shardId: string
  readonly pid: number
  readonly state: 'starting' | 'active' | 'draining' | 'exited'
  readonly botIds: readonly string[]
  readonly rssBytes: number
  readonly heapUsedBytes: number
  readonly activeWorkers: number
}

export interface ClusterBotPlacement {
  readonly botId: string
  readonly shardId: string
  readonly epoch: string
}

export interface ShardRecycleReport {
  readonly migratedBots: number
  readonly oldPid: number
  readonly newShardId?: string
}

interface PendingShardRpc {
  resolve(value: unknown): void
  reject(err: Error): void
  timer: NodeJS.Timeout
}

interface ManagedShard {
  readonly shardId: string
  readonly child: ChildProcess
  pid: number
  state: 'starting' | 'active' | 'draining' | 'exited'
  botIds: Set<string>
  rssBytes: number
  heapUsedBytes: number
  activeWorkers: number
  readonly pending: Map<string, PendingShardRpc>
  readyResolve?: () => void
  exitPromise: Promise<void>
}

function forceKillProcessTree(child: ChildProcess): void {
  if (child.exitCode !== null || !child.pid) return
  if (process.platform === 'win32') {
    const killer = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
    killer.unref?.()
  } else {
    try {
      process.kill(child.pid, 'SIGKILL')
    } catch {
      // already dead
    }
  }
}

/**
 * Multi-process fleet shard supervisor (`V2-G11`).
 * Places bots across isolated Node child shard processes (each running its own `BotPool` + `SharedChunkPool`),
 * routes tasks across IPC, isolates shard crashes (`SIGKILL`), and supports rolling OS-RSS shard recycling
 * that genuinely returns 100% of old shard native/V8 memory pages to the OS kernel!
 */
export class ClusterPool {
  private readonly maxBotsPerShard: number
  private readonly maxShards: number
  private readonly maxConcurrentWorkersPerShard: number
  private readonly recycleDrainTimeoutMs: number
  private readonly shardEntryPath: string
  private readonly workerEntryPath?: string
  private readonly sharedChunksPerShard: boolean
  private readonly metrics = new MetricsRegistry()

  private readonly shards = new Map<string, ManagedShard>()
  private readonly botToShard = new Map<string, string>()
  private readonly botSpecs = new Map<string, SerializableBotConnectSpec>()
  private shardCounter = 0
  private closed = false

  constructor(options: ClusterPoolOptions = {}) {
    this.maxBotsPerShard = Math.max(1, options.maxBotsPerShard ?? 50)
    this.maxShards = Math.max(1, options.maxShards ?? 16)
    this.maxConcurrentWorkersPerShard = Math.max(1, options.maxConcurrentWorkersPerShard ?? 2)
    this.recycleDrainTimeoutMs = Math.max(500, options.recycleDrainTimeoutMs ?? 10_000)
    this.shardEntryPath =
      options.shardEntryPath ??
      path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), 'shard-host.js')
    this.workerEntryPath = options.workerEntryPath
    this.sharedChunksPerShard = options.sharedChunksPerShard ?? true
  }

  async connect(
    spec: Omit<SerializableBotConnectSpec, 'botId'> & { readonly botId?: string },
  ): Promise<ClusterBotPlacement> {
    if (this.closed) {
      throw new DisconnectedError('ClusterPool is closed')
    }
    const botId = spec.botId ?? `cbot-${randomUUID().slice(0, 8)}`
    const fullSpec: SerializableBotConnectSpec = { ...spec, botId }
    const shard = await this.selectOrSpawnShard()
    const placement = (await this.sendRpc(shard, {
      kind: 'SHARD_CONNECT_BOT',
      reqId: randomUUID(),
      spec: fullSpec,
    })) as ClusterBotPlacement

    shard.botIds.add(botId)
    this.botToShard.set(botId, shard.shardId)
    this.botSpecs.set(botId, fullSpec)
    return placement
  }

  async disconnect(botId: string, reason = 'disconnect'): Promise<void> {
    const shardId = this.botToShard.get(botId)
    if (!shardId) return
    const shard = this.shards.get(shardId)
    this.botToShard.delete(botId)
    this.botSpecs.delete(botId)
    if (!shard || shard.state === 'exited') return
    shard.botIds.delete(botId)
    await this.sendRpc(shard, {
      kind: 'SHARD_DISCONNECT_BOT',
      reqId: randomUUID(),
      botId,
      reason,
    }).catch(() => {})
  }

  async submitTask<A = unknown, R = unknown>(opts: {
    readonly botId: string
    readonly ref: ModuleRef<unknown>
    readonly args: A
  }): Promise<R> {
    if (this.closed) throw new DisconnectedError('ClusterPool is closed')
    const shardId = this.botToShard.get(opts.botId)
    if (!shardId) {
      throw new DisconnectedError(`Bot '${opts.botId}' is not placed on any active shard`, { botId: opts.botId })
    }
    const shard = this.shards.get(shardId)
    if (!shard || shard.state === 'exited') {
      throw new DisconnectedError(`Owning shard '${shardId}' is not active`, { botId: opts.botId })
    }
    return (await this.sendRpc(shard, {
      kind: 'SHARD_SUBMIT_TASK',
      reqId: randomUUID(),
      botId: opts.botId,
      ref: opts.ref,
      args: opts.args,
    })) as R
  }

  /**
   * Drains an active shard, optionally migrates its bots onto a fresh child shard process,
   * and terminates the old child process to genuinely return 100% of its OS RSS pages to the kernel!
   */
  async recycleShard(
    shardId: string,
    opts: { readonly reconnectOnFreshShard?: boolean } = {},
  ): Promise<ShardRecycleReport> {
    const shard = this.shards.get(shardId)
    if (!shard || shard.state === 'exited') {
      throw new OperationalError(`Shard '${shardId}' does not exist or already exited`, {
        code: 'SHARD_NOT_FOUND',
      })
    }

    const oldPid = shard.pid
    shard.state = 'draining'

    const botsToMigrate: SerializableBotConnectSpec[] = []
    for (const botId of shard.botIds) {
      const spec = this.botSpecs.get(botId)
      if (spec) botsToMigrate.push(spec)
    }

    // Drain & exit old child process
    await this.drainAndTerminateShard(shard)

    // Clear old bot mappings
    for (const spec of botsToMigrate) {
      if (this.botToShard.get(spec.botId) === shardId) {
        this.botToShard.delete(spec.botId)
      }
    }

    let newShardId: string | undefined
    let migratedBots = 0
    if (opts.reconnectOnFreshShard && botsToMigrate.length > 0 && !this.closed) {
      const freshShard = await this.spawnShard()
      newShardId = freshShard.shardId
      for (const spec of botsToMigrate) {
        await this.sendRpc(freshShard, {
          kind: 'SHARD_CONNECT_BOT',
          reqId: randomUUID(),
          spec,
        })
        freshShard.botIds.add(spec.botId)
        this.botToShard.set(spec.botId, freshShard.shardId)
        migratedBots++
      }
    }

    return { migratedBots, oldPid, newShardId }
  }

  getShardStatuses(): readonly ShardStatus[] {
    return Array.from(this.shards.values()).map((s) => ({
      shardId: s.shardId,
      pid: s.pid,
      state: s.state,
      botIds: Array.from(s.botIds),
      rssBytes: s.rssBytes,
      heapUsedBytes: s.heapUsedBytes,
      activeWorkers: s.activeWorkers,
    }))
  }

  renderClusterPrometheusMetrics(): string {
    this.metrics.collectProcessMetrics('supervisor')
    for (const s of this.shards.values()) {
      if (s.state === 'exited') continue
      const labels = { shard: s.shardId }
      this.metrics.setGauge('mflite_process_rss_bytes', s.rssBytes, labels)
      this.metrics.setGauge('mflite_process_heap_used_bytes', s.heapUsedBytes, labels)
      this.metrics.setGauge('mflite_bots_active', s.botIds.size, labels)
      this.metrics.setGauge('mflite_workers_active', s.activeWorkers, labels)
    }
    return this.metrics.renderPrometheusText()
  }

  async close(): Promise<void> {
    if (this.closed) return
    this.closed = true
    const all = Array.from(this.shards.values()).filter((s) => s.state !== 'exited')
    await Promise.all(all.map((s) => this.drainAndTerminateShard(s)))
    this.botToShard.clear()
    this.botSpecs.clear()
  }

  private async selectOrSpawnShard(): Promise<ManagedShard> {
    const candidates = Array.from(this.shards.values()).filter(
      (s) => s.state === 'active' && s.botIds.size < this.maxBotsPerShard,
    )
    if (candidates.length > 0) {
      candidates.sort((a, b) => a.botIds.size - b.botIds.size)
      return candidates[0]!
    }
    const liveCount = Array.from(this.shards.values()).filter((s) => s.state !== 'exited').length
    if (liveCount >= this.maxShards) {
      throw new OperationalError(`ClusterPool maxShards (${this.maxShards}) reached`, {
        code: 'CLUSTER_CAPACITY_EXCEEDED',
        retryable: true,
      })
    }
    return this.spawnShard()
  }

  private async spawnShard(): Promise<ManagedShard> {
    const shardId = `shard-${++this.shardCounter}`
    const env: NodeJS.ProcessEnv = {
      ...sanitizeWorkerEnv(process.env),
      MFLITE_SHARD_ID: shardId,
      MFLITE_SHARD_MAX_WORKERS: String(this.maxConcurrentWorkersPerShard),
      MFLITE_SHARD_SHARED_CHUNKS: this.sharedChunksPerShard ? '1' : '0',
      ...(this.workerEntryPath ? { MFLITE_WORKER_ENTRY_PATH: this.workerEntryPath } : {}),
    }

    const child = fork(this.shardEntryPath, [], {
      env,
      execArgv: [],
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    })

    let resolveExit!: () => void
    const exitPromise = new Promise<void>((r) => {
      resolveExit = r
    })

    const shard: ManagedShard = {
      shardId,
      child,
      pid: child.pid ?? 0,
      state: 'starting',
      botIds: new Set(),
      rssBytes: 0,
      heapUsedBytes: 0,
      activeWorkers: 0,
      pending: new Map(),
      exitPromise,
    }
    this.shards.set(shardId, shard)

    const readyPromise = new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new OperationalError(`Shard '${shardId}' startup timed out`, { code: 'SHARD_START_TIMEOUT' })), 10_000)
      shard.readyResolve = () => {
        clearTimeout(t)
        resolve()
      }
      child.once('exit', (code) => {
        clearTimeout(t)
        if (shard.state === 'starting') {
          reject(new OperationalError(`Shard '${shardId}' exited prematurely with code ${code}`, { code: 'SHARD_START_FAILED' }))
        }
      })
    })

    child.on('message', (raw: unknown) => {
      const msg = raw as ShardToParentMessage
      if (!msg || typeof msg !== 'object') return
      switch (msg.kind) {
        case 'SHARD_HELLO':
          shard.pid = msg.pid
          shard.state = 'active'
          shard.readyResolve?.()
          shard.readyResolve = undefined
          break
        case 'SHARD_STATS':
          shard.rssBytes = msg.rssBytes
          shard.heapUsedBytes = msg.heapUsedBytes
          shard.activeWorkers = msg.activeWorkers
          shard.botIds = new Set(msg.botIds)
          break
        case 'SHARD_RESPONSE': {
          const p = shard.pending.get(msg.reqId)
          if (!p) break
          shard.pending.delete(msg.reqId)
          clearTimeout(p.timer)
          if (msg.ok) {
            p.resolve(msg.value)
          } else {
            p.reject(
              new OperationalError(msg.error?.message ?? 'Shard RPC error', {
                code: msg.error?.code ?? 'SHARD_RPC_ERROR',
              }),
            )
          }
          break
        }
        case 'SHARD_DRAINED': {
          const p = shard.pending.get(msg.reqId)
          if (!p) break
          shard.pending.delete(msg.reqId)
          clearTimeout(p.timer)
          p.resolve(true)
          break
        }
      }
    })

    child.on('exit', () => {
      shard.state = 'exited'
      for (const [reqId, p] of shard.pending.entries()) {
        clearTimeout(p.timer)
        p.reject(new DisconnectedError(`Shard '${shardId}' exited while RPC ${reqId} was pending`))
      }
      shard.pending.clear()
      for (const botId of shard.botIds) {
        if (this.botToShard.get(botId) === shardId) {
          this.botToShard.delete(botId)
        }
      }
      shard.botIds.clear()
      resolveExit()
    })

    await readyPromise
    return shard
  }

  private sendRpc(shard: ManagedShard, msg: ParentToShardMessage, timeoutMs = 30_000): Promise<unknown> {
    if (shard.state === 'exited' || !shard.child.connected) {
      return Promise.reject(new DisconnectedError(`Shard '${shard.shardId}' is disconnected`))
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        shard.pending.delete(msg.reqId)
        reject(new OperationalError(`Shard RPC ${msg.kind} timed out after ${timeoutMs}ms`, { code: 'SHARD_RPC_TIMEOUT' }))
      }, timeoutMs)
      shard.pending.set(msg.reqId, { resolve, reject, timer })
      shard.child.send(msg)
    })
  }

  private async drainAndTerminateShard(shard: ManagedShard): Promise<void> {
    if (shard.state === 'exited') return
    shard.state = 'draining'
    try {
      if (shard.child.connected) {
        await this.sendRpc(
          shard,
          { kind: 'SHARD_DRAIN', reqId: randomUUID(), timeoutMs: this.recycleDrainTimeoutMs },
          this.recycleDrainTimeoutMs,
        )
      }
    } catch {
      // Proceed to force terminate
    }
    await Promise.race([
      shard.exitPromise,
      new Promise<void>((resolve) => {
        setTimeout(() => {
          forceKillProcessTree(shard.child)
          resolve()
        }, 500)
      }),
    ])
    await Promise.race([shard.exitPromise, new Promise((r) => setTimeout(r, 1000))])
  }
}
