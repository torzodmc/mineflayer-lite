import { randomUUID } from 'node:crypto'
import {
  AdmissionQueueFullError,
  DisconnectedError,
  ProtocolCapabilityError,
  QueueFullError,
  TaskCancelledError,
} from '../core/errors.js'
import { MemoryLedger } from '../core/memory-accounting.js'
import type {
  CancelReport,
  MemoryBudget,
  MemoryCost,
  RemoteDisposition,
  TaskPhase,
} from '../core/types.js'
import type { ModuleRef } from '../tasks.js'
import type { HydrateOptions, HydrationHandle, RunTaskOptions } from '../tier2/handoff-manager.js'
import { SharedChunkPool, type SharedChunkPoolOptions } from '../recorder/shared-chunk-store.js'
import type { MetricsRegistry } from '../observability/metrics.js'
import { createLiteBot, type ConnectOptions, type LiteBot } from './lite-bot.js'

export type QueueDiscipline = 'fifo' | 'priority'
export type BackpressurePolicy = 'reject' | 'wait'

export interface BotPoolOptions {
  readonly maxConcurrentWorkers?: number
  readonly maxConcurrentHydrations?: number
  readonly discipline?: QueueDiscipline
  readonly perBotMaxQueuedTasks?: number
  readonly maxQueuedTasks?: number
  readonly maxAdmissionWaiters?: number
  readonly defaultBackpressure?: BackpressurePolicy
  readonly defaultWorkerIdleTtlMs?: number
  readonly memoryBudget?: MemoryBudget
  readonly sharedChunks?: SharedChunkPoolOptions | SharedChunkPool
  readonly metrics?: MetricsRegistry
}

export interface SubmitPoolTaskOptions<A = unknown> {
  readonly botId: string
  readonly ref: ModuleRef<unknown>
  readonly args: A
  readonly hydrateOptions?: HydrateOptions
  readonly taskOptions?: RunTaskOptions
  readonly priority?: number
  readonly backpressure?: BackpressurePolicy
  readonly signal?: AbortSignal
}

export interface PoolTaskHandle<R = unknown, P = unknown> {
  readonly taskId: string
  readonly botId: string
  readonly queueSequence: bigint
  readonly phase: TaskPhase
  readonly admitted: Promise<void>
  readonly result: Promise<R>
  onProgress(fn: (progress: P) => void): () => void
  cancel(reason?: string): Promise<CancelReport>
}

export interface PoolCloseReport {
  readonly botsDisconnected: number
  readonly tasksCancelled: number
  readonly errors: readonly Error[]
}

export interface BotPool {
  readonly ledger: MemoryLedger
  readonly sharedChunkPool?: SharedChunkPool
  readonly metrics?: MetricsRegistry
  readonly activeWorkerCount: number
  readonly queuedTaskCount: number
  connect(options: ConnectOptions): Promise<LiteBot>
  registerBot(bot: LiteBot): void
  get(botId: string): LiteBot | undefined
  list(): readonly LiteBot[]
  submitTask<A = unknown, R = unknown, P = unknown>(opts: SubmitPoolTaskOptions<A>): PoolTaskHandle<R, P>
  disconnect(botId: string, reason?: unknown): Promise<void>
  close(options?: { timeoutMs?: number; reason?: unknown }): Promise<PoolCloseReport>
}

interface QueuedTaskEntry {
  readonly taskId: string
  readonly botId: string
  readonly queueSequence: bigint
  readonly priority: number
  readonly opts: SubmitPoolTaskOptions
  phase: TaskPhase
  remoteDisposition: RemoteDisposition
  settled: boolean
  admittedResolve(): void
  admittedReject(err: Error): void
  resultResolve(value: unknown): void
  resultReject(err: Error): void
  readonly progressListeners: Set<(p: unknown) => void>
  activeCancel?: (reason?: string) => void
  abortCleanup?: () => void
}

interface ActiveWorkerSlot {
  readonly botId: string
  readonly bot: LiteBot
  handle: HydrationHandle | null
  busy: boolean
  idleTimer: NodeJS.Timeout | null
}

/**
 * Production multi-bot pool orchestrator (`research/06 §10`, Gate `G6`).
 * Enforces `maxConcurrentWorkers`, `maxConcurrentHydrations <= maxConcurrentWorkers`,
 * FIFO/priority queueing, reject/wait backpressure, MemoryLedger admission, graceful
 * idle TTL dehydration through barrier `D`, and exact cancellation phase reporting.
 */
export class BotPoolImpl implements BotPool {
  readonly ledger: MemoryLedger
  readonly sharedChunkPool?: SharedChunkPool
  readonly metrics?: MetricsRegistry
  private readonly maxConcurrentWorkers: number
  private readonly maxConcurrentHydrations: number
  private readonly discipline: QueueDiscipline
  private readonly perBotMaxQueuedTasks: number
  private readonly maxQueuedTasks: number
  private readonly maxAdmissionWaiters: number
  private readonly defaultBackpressure: BackpressurePolicy
  private readonly defaultWorkerIdleTtlMs: number

  private readonly bots = new Map<string, LiteBot>()
  private readonly activeSlots = new Map<string, ActiveWorkerSlot>()
  private readonly queue: QueuedTaskEntry[] = []
  private readonly admissionWaiters: QueuedTaskEntry[] = []
  private hydratingCount = 0
  private queueSeqCounter = 0n
  private closed = false

  constructor(options: BotPoolOptions = {}) {
    this.maxConcurrentWorkers = Math.max(1, options.maxConcurrentWorkers ?? 2)
    this.maxConcurrentHydrations = Math.min(
      this.maxConcurrentWorkers,
      Math.max(1, options.maxConcurrentHydrations ?? this.maxConcurrentWorkers),
    )
    this.discipline = options.discipline ?? 'fifo'
    this.perBotMaxQueuedTasks = options.perBotMaxQueuedTasks ?? 8
    this.maxQueuedTasks = options.maxQueuedTasks ?? 64
    this.maxAdmissionWaiters = options.maxAdmissionWaiters ?? 32
    this.defaultBackpressure = options.defaultBackpressure ?? 'reject'
    this.defaultWorkerIdleTtlMs = options.defaultWorkerIdleTtlMs ?? 30000
    this.ledger = new MemoryLedger(options.memoryBudget)
    this.metrics = options.metrics
    if (options.sharedChunks instanceof SharedChunkPool) {
      this.sharedChunkPool = options.sharedChunks
    } else if (options.sharedChunks) {
      this.sharedChunkPool = new SharedChunkPool({
        ...options.sharedChunks,
        ledger: options.sharedChunks.ledger ?? this.ledger,
      })
    }
  }

  get activeWorkerCount(): number {
    return this.activeSlots.size
  }

  get queuedTaskCount(): number {
    return this.queue.length
  }

  get memoryUsage(): MemoryCost {
    return this.ledger.getPoolUsage()
  }

  async connect(options: ConnectOptions): Promise<LiteBot> {
    if (this.closed) {
      throw new DisconnectedError('BotPool is closed')
    }
    const botId = options.botId ?? `bot-${randomUUID().slice(0, 8)}`
    const sharedView = !options.chunkStore && this.sharedChunkPool
      ? this.sharedChunkPool.createBotView(botId)
      : undefined
    try {
      const bot = await createLiteBot(
        {
          ...options,
          botId,
          ...(sharedView ? { chunkStore: sharedView } : {}),
          ...(this.metrics && !options.metrics ? { metrics: this.metrics } : {}),
        },
        this.ledger,
      )
      this.bots.set(bot.botId, bot)
      this.metrics?.setGauge('mflite_bots_active', this.bots.size)
      return bot
    } catch (err) {
      await sharedView?.dispose()
      throw err
    }
  }

  registerBot(bot: LiteBot): void {
    if (this.closed) {
      throw new DisconnectedError('BotPool is closed')
    }
    this.bots.set(bot.botId, bot)
  }

  get(botId: string): LiteBot | undefined {
    return this.bots.get(botId)
  }

  list(): readonly LiteBot[] {
    return Array.from(this.bots.values())
  }

  submitTask<A = unknown, R = unknown, P = unknown>(opts: SubmitPoolTaskOptions<A>): PoolTaskHandle<R, P> {
    if (this.closed) {
      throw new DisconnectedError('BotPool is closed', { botId: opts.botId })
    }
    if (!this.bots.has(opts.botId)) {
      throw new DisconnectedError(`Bot '${opts.botId}' is not registered in BotPool`, { botId: opts.botId })
    }
    if (this.discipline === 'fifo' && opts.priority !== undefined) {
      throw new ProtocolCapabilityError('priority option is forbidden when BotPool discipline is fifo', {
        botId: opts.botId,
      })
    }

    const backpressure = opts.backpressure ?? this.defaultBackpressure
    const botQueuedCount = this.countBotQueued(opts.botId)
    const queueFull = this.queue.length >= this.maxQueuedTasks || botQueuedCount >= this.perBotMaxQueuedTasks

    if (queueFull && backpressure === 'reject') {
      throw new QueueFullError(
        `BotPool queue full (pool=${this.queue.length}/${this.maxQueuedTasks}, bot=${botQueuedCount}/${this.perBotMaxQueuedTasks})`,
        { botId: opts.botId },
      )
    }
    if (queueFull && backpressure === 'wait' && this.admissionWaiters.length >= this.maxAdmissionWaiters) {
      throw new AdmissionQueueFullError(
        `BotPool admission waiter cap reached (${this.admissionWaiters.length}/${this.maxAdmissionWaiters})`,
        { botId: opts.botId },
      )
    }

    const taskId = `pt-${randomUUID().slice(0, 8)}`
    const queueSequence = ++this.queueSeqCounter
    const progressListeners = new Set<(p: unknown) => void>()

    let admittedResolve!: () => void
    let admittedReject!: (e: Error) => void
    const admitted = new Promise<void>((res, rej) => {
      admittedResolve = res
      admittedReject = rej
    })
    admitted.catch(() => {}) // prevent unhandledRejection when caller awaits only result

    let resultResolve!: (v: R) => void
    let resultReject!: (e: Error) => void
    const result = new Promise<R>((res, rej) => {
      resultResolve = res
      resultReject = rej
    })
    result.catch(() => {}) // prevent unhandledRejection when caller awaits only admitted

    const entry: QueuedTaskEntry = {
      taskId,
      botId: opts.botId,
      queueSequence,
      priority: opts.priority ?? 0,
      opts,
      phase: queueFull ? 'admission' : 'queued',
      remoteDisposition: 'not-submitted',
      settled: false,
      admittedResolve,
      admittedReject,
      resultResolve: resultResolve as (v: unknown) => void,
      resultReject,
      progressListeners,
    }

    const cancelFn = async (reason = 'cancelled'): Promise<CancelReport> => {
      const phaseAtCancel = entry.phase
      if (entry.settled || phaseAtCancel === 'settled') {
        return { phase: 'settled', cancelledLocally: false, remoteDisposition: entry.remoteDisposition }
      }
      if (phaseAtCancel === 'admission') {
        const idx = this.admissionWaiters.indexOf(entry)
        if (idx >= 0) this.admissionWaiters.splice(idx, 1)
        entry.settled = true
        entry.phase = 'settled'
        entry.abortCleanup?.()
        const err = new TaskCancelledError(reason, { botId: entry.botId, taskId: entry.taskId })
        entry.admittedReject(err)
        entry.resultReject(err)
        return { phase: 'admission', cancelledLocally: true, remoteDisposition: 'not-submitted' }
      }
      if (phaseAtCancel === 'queued') {
        const idx = this.queue.indexOf(entry)
        if (idx >= 0) this.queue.splice(idx, 1)
        entry.settled = true
        entry.phase = 'settled'
        entry.abortCleanup?.()
        const err = new TaskCancelledError(reason, { botId: entry.botId, taskId: entry.taskId })
        entry.resultReject(err)
        this.promoteAdmissionWaiters()
        return { phase: 'queued', cancelledLocally: true, remoteDisposition: 'not-submitted' }
      }
      // hydrating or running: forward cancel to worker; remote outcome may be unknown if mid-flight!
      entry.activeCancel?.(reason)
      return {
        phase: phaseAtCancel,
        cancelledLocally: true,
        remoteDisposition: phaseAtCancel === 'running' ? 'unknown' : 'not-submitted',
      }
    }

    if (opts.signal) {
      const onAbort = () => {
        void cancelFn(String(opts.signal?.reason ?? 'aborted'))
      }
      if (opts.signal.aborted) {
        onAbort()
      } else {
        opts.signal.addEventListener('abort', onAbort, { once: true })
        entry.abortCleanup = () => opts.signal?.removeEventListener('abort', onAbort)
      }
    }

    if (!entry.settled) {
      if (queueFull) {
        this.admissionWaiters.push(entry)
      } else {
        this.enqueueEntry(entry)
        entry.admittedResolve()
        queueMicrotask(() => this.pumpScheduler())
      }
    }

    return {
      taskId,
      botId: opts.botId,
      queueSequence,
      get phase() {
        return entry.phase
      },
      admitted,
      result,
      onProgress(fn: (progress: P) => void) {
        const wrapped = fn as (p: unknown) => void
        progressListeners.add(wrapped)
        return () => {
          progressListeners.delete(wrapped)
        }
      },
      cancel: cancelFn,
    }
  }

  async disconnect(botId: string, reason: unknown = 'pool-disconnect'): Promise<void> {
    const bot = this.bots.get(botId)
    this.bots.delete(botId)
    const slot = this.activeSlots.get(botId)
    if (slot) {
      if (slot.idleTimer) clearTimeout(slot.idleTimer)
      this.activeSlots.delete(botId)
    }
    this.cancelBotEntries(botId, `Bot ${botId} disconnected`)
    if (bot) {
      await bot.disconnect(reason)
    }
    this.promoteAdmissionWaiters()
    this.pumpScheduler()
  }

  async close(options: { timeoutMs?: number; reason?: unknown } = {}): Promise<PoolCloseReport> {
    this.closed = true
    const errors: Error[] = []
    let tasksCancelled = 0

    for (const entry of [...this.admissionWaiters, ...this.queue]) {
      if (!entry.settled) {
        entry.settled = true
        entry.phase = 'settled'
        entry.abortCleanup?.()
        const err = new DisconnectedError('BotPool closing', { botId: entry.botId, taskId: entry.taskId })
        entry.admittedReject(err)
        entry.resultReject(err)
        tasksCancelled++
      }
    }
    this.admissionWaiters.length = 0
    this.queue.length = 0

    for (const slot of this.activeSlots.values()) {
      if (slot.idleTimer) clearTimeout(slot.idleTimer)
    }
    this.activeSlots.clear()

    const botsToDisconnect = Array.from(this.bots.values())
    this.bots.clear()
    await Promise.all(
      botsToDisconnect.map(async (b) => {
        try {
          await b.disconnect(options.reason ?? 'pool-close')
        } catch (err) {
          errors.push(err instanceof Error ? err : new Error(String(err)))
        }
      }),
    )

    return {
      botsDisconnected: botsToDisconnect.length,
      tasksCancelled,
      errors,
    }
  }

  private countBotQueued(botId: string): number {
    let n = 0
    for (const q of this.queue) {
      if (q.botId === botId) n++
    }
    return n
  }

  private enqueueEntry(entry: QueuedTaskEntry): void {
    this.queue.push(entry)
    if (this.discipline === 'priority') {
      this.queue.sort((a, b) => {
        if (b.priority !== a.priority) return b.priority - a.priority
        return a.queueSequence < b.queueSequence ? -1 : 1
      })
    }
  }

  private promoteAdmissionWaiters(): void {
    let i = 0
    while (i < this.admissionWaiters.length && this.queue.length < this.maxQueuedTasks) {
      const candidate = this.admissionWaiters[i]!
      if (this.countBotQueued(candidate.botId) < this.perBotMaxQueuedTasks) {
        this.admissionWaiters.splice(i, 1)
        candidate.phase = 'queued'
        this.enqueueEntry(candidate)
        candidate.admittedResolve()
      } else {
        i++
      }
    }
  }

  private cancelBotEntries(botId: string, reason: string): void {
    const cancelList = (arr: QueuedTaskEntry[]) => {
      for (let i = arr.length - 1; i >= 0; i--) {
        const e = arr[i]!
        if (e.botId !== botId) continue
        arr.splice(i, 1)
        if (!e.settled) {
          e.settled = true
          e.phase = 'settled'
          e.abortCleanup?.()
          const err = new DisconnectedError(reason, { botId, taskId: e.taskId })
          e.admittedReject(err)
          e.resultReject(err)
        }
      }
    }
    cancelList(this.admissionWaiters)
    cancelList(this.queue)
  }

  private pumpScheduler(): void {
    if (this.closed) return
    this.promoteAdmissionWaiters()

    // Try to dispatch every queued task that can fit within maxConcurrentWorkers / maxConcurrentHydrations
    let idx = 0
    while (idx < this.queue.length) {
      const entry = this.queue[idx]!
      const existingSlot = this.activeSlots.get(entry.botId)

      if (existingSlot) {
        if (existingSlot.busy) {
          idx++
          continue
        }
        // Reuse already-hydrated warm slot for this same bot!
        this.queue.splice(idx, 1)
        this.promoteAdmissionWaiters()
        if (existingSlot.idleTimer) {
          clearTimeout(existingSlot.idleTimer)
          existingSlot.idleTimer = null
        }
        existingSlot.busy = true
        void this.executeOnSlot(existingSlot, entry)
        continue
      }

      // Need a new Worker slot
      if (this.activeSlots.size >= this.maxConcurrentWorkers) {
        // Evict an idle worker slot gracefully if one exists so waiting bots make progress!
        const idleSlot = Array.from(this.activeSlots.values()).find((s) => !s.busy)
        if (idleSlot) {
          void this.evictSlotGracefully(idleSlot)
        }
        break
      }
      if (this.hydratingCount >= this.maxConcurrentHydrations) {
        break
      }

      const bot = this.bots.get(entry.botId)
      if (!bot) {
        this.queue.splice(idx, 1)
        if (!entry.settled) {
          entry.settled = true
          entry.phase = 'settled'
          entry.resultReject(new DisconnectedError(`Bot ${entry.botId} missing`))
        }
        continue
      }

      this.queue.splice(idx, 1)
      this.promoteAdmissionWaiters()

      const slot: ActiveWorkerSlot = {
        botId: entry.botId,
        bot,
        handle: null,
        busy: true,
        idleTimer: null,
      }
      this.activeSlots.set(entry.botId, slot)
      void this.executeOnSlot(slot, entry)
    }
  }

  private async executeOnSlot(slot: ActiveWorkerSlot, entry: QueuedTaskEntry): Promise<void> {
    try {
      if (!slot.handle) {
        entry.phase = 'hydrating'
        this.hydratingCount++
        try {
          slot.handle = await slot.bot.hydrate(entry.opts.hydrateOptions)
        } finally {
          this.hydratingCount--
        }
      }

      if (entry.settled) return
      entry.phase = 'running'
      entry.remoteDisposition = 'unknown'

      const taskHandle = slot.handle.runTask(entry.opts.ref, entry.opts.args, entry.opts.taskOptions)
      entry.activeCancel = (reason?: string) => taskHandle.cancel(reason)
      const unsub = taskHandle.onProgress((p) => {
        for (const fn of [...entry.progressListeners]) {
          try {
            fn(p)
          } catch {
            // isolate progress listeners
          }
        }
      })

      try {
        const val = await taskHandle.result
        entry.remoteDisposition = 'accepted'
        if (!entry.settled) {
          entry.settled = true
          entry.phase = 'settled'
          entry.abortCleanup?.()
          entry.resultResolve(val)
        }
      } finally {
        unsub()
      }
    } catch (err) {
      // If bot dropped out of ACTIVE_TIER2 (e.g. crash), clear slot handle so next task rehydrates cleanly
      if (slot.bot.state !== 'ACTIVE_TIER2') {
        slot.handle = null
        this.activeSlots.delete(slot.botId)
      }
      if (!entry.settled) {
        entry.settled = true
        entry.phase = 'settled'
        entry.abortCleanup?.()
        entry.resultReject(err instanceof Error ? err : new Error(String(err)))
      }
    } finally {
      slot.busy = false
      // If slot is still active and no more tasks queued for this bot, arm graceful idle TTL dehydration
      if (this.activeSlots.get(slot.botId) === slot) {
        const hasMoreForBot = this.queue.some((q) => q.botId === slot.botId)
        const waitingOtherBot = this.queue.some((q) => !this.activeSlots.has(q.botId))
        if (!hasMoreForBot && (waitingOtherBot || this.defaultWorkerIdleTtlMs === 0)) {
          void this.evictSlotGracefully(slot)
        } else if (!hasMoreForBot && this.defaultWorkerIdleTtlMs > 0) {
          slot.idleTimer = setTimeout(() => {
            if (!slot.busy && this.activeSlots.get(slot.botId) === slot) {
              void this.evictSlotGracefully(slot)
            }
          }, this.defaultWorkerIdleTtlMs)
          slot.idleTimer.unref?.()
        } else {
          this.pumpScheduler()
        }
      } else {
        this.pumpScheduler()
      }
    }
  }

  private async evictSlotGracefully(slot: ActiveWorkerSlot): Promise<void> {
    if (slot.busy) return
    if (slot.idleTimer) {
      clearTimeout(slot.idleTimer)
      slot.idleTimer = null
    }
    if (this.activeSlots.get(slot.botId) !== slot) return
    slot.busy = true
    try {
      await slot.bot.dehydrate({ reason: 'idle-ttl' })
    } catch {
      // ignore dehydration errors during eviction
    } finally {
      slot.handle = null
      slot.busy = false
      if (this.activeSlots.get(slot.botId) === slot) {
        this.activeSlots.delete(slot.botId)
      }
      this.pumpScheduler()
    }
  }
}

export function createBotPool(options?: BotPoolOptions): BotPool {
  return new BotPoolImpl(options)
}
