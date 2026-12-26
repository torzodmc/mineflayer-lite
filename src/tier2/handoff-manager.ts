import { MessageChannel, type MessagePort, type ResourceLimits, type Worker } from 'node:worker_threads'
import {
  DisconnectedError,
  HydrationError,
  OperationalError,
  ProtocolCapabilityError,
  TaskCancelledError,
  WorkerError,
  serializeWireError,
} from '../core/errors.js'
import { cloneExactView } from '../core/buffer-ownership.js'
import type { MemoryLedger } from '../core/memory-accounting.js'
import type { EpochId, MemoryReservation, ProtocolState, Seq, WireError } from '../core/types.js'
import type { LiteNmpClientInstance, Tier0Record } from '../tier0/lite-nmp-client.js'
import type { Tier0ControlPlane } from '../tier0/control-plane.js'
import type { WriteArbiter } from '../tier0/write-arbiter.js'
import type { Tier0ChatService } from '../tier0/chat-service.js'
import type { FrozenSnapshotBoundary, LiveTailRecord, PassiveStateRecorder } from '../recorder/state-recorder.js'
import type { ScopeManager } from '../tier1/scoped-client-proxy.js'
import type { ModuleRef, TaskHandle } from '../tasks.js'
import type { PluginSpec } from './plugin-loader.js'
import { buildTwelveStepReplayStream, type OrderedReplayEntry } from './replay-driver.js'
import {
  assertValidEnvelope,
  createEnvelope,
  type BridgeEnvelope,
  type ChatRpcPayload,
  type CreditsPayload,
  type MainRequestPayload,
  type ParentToWorkerKind,
  type QuiescedPayload,
  type ReadyPayload,
  type WritePayload,
} from './protocol.js'
import {
  assertCloneablePayload,
  createWorkerLaunchSpec,
  spawnIsolatedWorker,
  type WorkerLaunchSpec,
} from './launch-spec.js'
import { SabRingProducer } from './sab-ring.js'

export type HandoffState =
  | 'IDLE_TIER0'
  | 'HYDRATING'
  | 'ACTIVE_TIER2'
  | 'DEHYDRATING'
  | 'CRASH_RECOVERY'
  | 'DISCONNECTED'

export type QuarantineReason =
  | 'needsInventoryResync'
  | 'corruptJournal'
  | 'unresolvedProtocolState'
  | 'legacyTransactionPending'

export interface HandoffManagerOptions {
  readonly launchSpec?: WorkerLaunchSpec
  readonly memoryLedger: MemoryLedger
  readonly botId: string
  readonly epoch: EpochId
  readonly version: string
  readonly username: string
  readonly rawClient: LiteNmpClientInstance
  readonly recorder: PassiveStateRecorder
  readonly arbiter: WriteArbiter
  readonly controlPlane: Tier0ControlPlane
  readonly chatService: Tier0ChatService
  readonly scopeManager: ScopeManager
  readonly onLifecycleChange?: (next: 'IDLE_TIER1' | 'HYDRATING' | 'ACTIVE_TIER2' | 'DEHYDRATING' | 'RECOVERING_TIER1' | 'DISCONNECTED', reason?: unknown) => void
  readonly inboundCreditWindow?: number
  readonly outboundCreditWindow?: number
  readonly maxInFlightBytes?: number
  readonly bootstrapTimeoutMs?: number
  readonly readyTimeoutMs?: number
  readonly drainTimeoutMs?: number
  readonly heartbeatIntervalMs?: number
  readonly heartbeatMissLimit?: number
  readonly crashCloseWindowPolicy?: 'none' | 'close-once-if-owned'
}

export interface HydrateOptions {
  readonly plugins?: readonly PluginSpec[]
  readonly trustedRoots?: readonly string[]
  readonly dedicatedIsolate?: boolean
  readonly enablePhysics?: boolean
  readonly resourceLimits?: ResourceLimits
  readonly requiredScopes?: Readonly<Record<string, boolean>>
  readonly mainHandlers?: Readonly<Record<string, (...args: unknown[]) => unknown | Promise<unknown>>>
  readonly launchSpec?: WorkerLaunchSpec
  readonly bootstrapTimeoutMs?: number
  readonly readyTimeoutMs?: number
  readonly transportMode?: 'message-port' | 'sab-ring'
  readonly sabRingBytes?: number
}

export interface RunTaskOptions {
  readonly allowMainMethods?: readonly string[]
  readonly progressCreditWindow?: number
  readonly signal?: AbortSignal
}

export interface HydrationHandle {
  readonly epoch: EpochId
  readonly generation: bigint
  readonly readyReport: ReadyPayload
  readonly isActive: boolean
  runTask<A = unknown, R = unknown, P = unknown>(
    ref: ModuleRef<unknown>,
    args: A,
    opts?: RunTaskOptions,
  ): TaskHandle<R, P>
  dehydrate(opts?: { timeoutMs?: number; reason?: unknown }): Promise<void>
}

interface PendingTaskState {
  readonly taskId: string
  resolve(value: unknown): void
  reject(err: Error): void
  readonly progressListeners: Set<(p: unknown) => void>
  settled: boolean
  abortCleanup?: () => void
}

function concatIdAndPayload(idBytes: Uint8Array, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(idBytes.byteLength + payload.byteLength)
  out.set(idBytes, 0)
  out.set(payload, idBytes.byteLength)
  return out
}

/**
 * Parent-side Option A* Tier 2 Worker bridge & handoff state machine (`research/04`).
 * Owns `S`/`A`/`D` barriers, generation fencing, credit backpressure, heartbeat watchdog,
 * atomic COMMIT/REVOKE, and protocol-specific crash recovery + quarantine.
 */
export class HandoffManager {
  private readonly opts: HandoffManagerOptions
  private readonly defaultLaunchSpec: WorkerLaunchSpec
  private readonly inboundCreditWindow: number
  private readonly maxInFlightBytes: number
  private readonly bootstrapTimeoutMs: number
  private readonly readyTimeoutMs: number
  private readonly drainTimeoutMs: number
  private readonly heartbeatIntervalMs: number
  private readonly heartbeatMissLimit: number
  private readonly crashCloseWindowPolicy: 'none' | 'close-once-if-owned'

  private currentState: HandoffState = 'IDLE_TIER0'
  private quarantine: QuarantineReason | null = null
  private generationCounter = 0n
  private activeGeneration: bigint | null = null
  private outSeq = 0n
  private taskCounter = 0

  private worker: Worker | null = null
  private port: MessagePort | null = null
  private sabProducer: SabRingProducer | null = null
  private sabDirty = false
  private reservation: MemoryReservation | null = null
  private frozenBoundary: FrozenSnapshotBoundary | null = null
  private mainHandlers: Readonly<Record<string, (...args: unknown[]) => unknown | Promise<unknown>>> = {}

  private inboundPacketCredits = 0
  private pendingForwardQueue: Array<{ kind: 'PACKET' | 'STATE' | 'LIFECYCLE'; seq: Seq; packetState?: ProtocolState; name?: string; rawBody?: Uint8Array; fromState?: ProtocolState; toState?: ProtocolState; lifecycle?: 'connect' | 'playerJoin' | 'end' }> = []
  private pendingForwardBytes = 0
  private lastSentInSeq: Seq = '0'
  private lastPositionInSeq: bigint | null = null
  private workerClickedSinceResync = false
  private workerChatPending = false

  private liveForwardListener: ((rec: Tier0Record) => void) | null = null
  private resyncWatcherAttached = false
  private heartbeatWatchTimer: NodeJS.Timeout | null = null
  private lastHeartbeatMonoMs = 0
  private readyResolver: ((p: ReadyPayload) => void) | null = null
  private readyRejecter: ((err: Error) => void) | null = null
  private bootstrapResolver: (() => void) | null = null
  private bootstrapRejecter: ((err: Error) => void) | null = null
  private quiescedResolver: ((p: QuiescedPayload) => void) | null = null

  private readonly pendingTasks = new Map<string, PendingTaskState>()
  private recoveryInProgress: Promise<void> | null = null

  constructor(options: HandoffManagerOptions) {
    this.opts = options
    this.defaultLaunchSpec = options.launchSpec ?? createWorkerLaunchSpec('compiled')
    this.inboundCreditWindow = options.inboundCreditWindow ?? 256
    this.maxInFlightBytes = options.maxInFlightBytes ?? 16 * 1024 * 1024
    this.bootstrapTimeoutMs = options.bootstrapTimeoutMs ?? 15000
    this.readyTimeoutMs = options.readyTimeoutMs ?? 15000
    this.drainTimeoutMs = options.drainTimeoutMs ?? 5000
    this.heartbeatIntervalMs = options.heartbeatIntervalMs ?? 1000
    this.heartbeatMissLimit = options.heartbeatMissLimit ?? 4
    this.crashCloseWindowPolicy = options.crashCloseWindowPolicy ?? 'close-once-if-owned'

    // Watch for authoritative window_items resync to clear `needsInventoryResync` quarantine automatically
    this.attachResyncWatcher()
  }

  get state(): HandoffState {
    return this.currentState
  }

  get quarantineReason(): QuarantineReason | null {
    return this.quarantine
  }

  clearQuarantine(): void {
    this.quarantine = null
  }

  markQuarantined(reason: QuarantineReason): void {
    this.quarantine = reason
  }

  private setState(next: HandoffState, reason?: unknown): void {
    this.currentState = next
    const mapped =
      next === 'IDLE_TIER0'
        ? 'IDLE_TIER1'
        : next === 'CRASH_RECOVERY'
          ? 'RECOVERING_TIER1'
          : next
    this.opts.onLifecycleChange?.(mapped, reason)
  }

  private attachResyncWatcher(): void {
    if (this.resyncWatcherAttached) return
    this.resyncWatcherAttached = true
    this.opts.rawClient.on('window_items', () => {
      if (this.quarantine === 'needsInventoryResync' && this.currentState === 'IDLE_TIER0') {
        this.quarantine = null
      }
    })
  }

  async hydrate(options: HydrateOptions = {}): Promise<HydrationHandle> {
    if (this.currentState === 'DISCONNECTED') {
      throw new DisconnectedError('Cannot hydrate disconnected bot', { botId: this.opts.botId, epoch: this.opts.epoch })
    }
    if (this.currentState !== 'IDLE_TIER0') {
      throw new HydrationError(`Cannot hydrate while in state ${this.currentState}`, {
        code: 'INVALID_HANDOFF_STATE',
        botId: this.opts.botId,
        epoch: this.opts.epoch,
      })
    }
    if (this.quarantine !== null) {
      throw new HydrationError(`Bot is quarantined (${this.quarantine}); cannot hydrate until resynced`, {
        code: 'BOT_QUARANTINED',
        botId: this.opts.botId,
        epoch: this.opts.epoch,
      })
    }

    // Reserve Worker memory upfront via MemoryLedger
    const workerReserve = this.opts.memoryLedger.reserve(this.opts.botId, {
      isolateBytes: 48 * 1024 * 1024,
      queuedBytes: Math.min(this.maxInFlightBytes, 4 * 1024 * 1024),
    })

    const gen = ++this.generationCounter
    this.activeGeneration = gen
    this.reservation = workerReserve
    this.mainHandlers = options.mainHandlers ?? {}
    this.workerClickedSinceResync = false
    this.workerChatPending = false
    this.lastPositionInSeq = null
    this.inboundPacketCredits = this.inboundCreditWindow
    this.pendingForwardQueue = []
    this.pendingForwardBytes = 0
    this.setState('HYDRATING')

    try {
      // 1. Barrier S: freeze snapshot synchronously and start live FIFO BEFORE spawning Worker
      await this.opts.recorder.flushPending()
      const frozen = await this.opts.recorder.freezeBoundary()
      this.frozenBoundary = frozen

      // Validate completeness before spending Worker spawn cost
      const reqScopes = options.requiredScopes ?? { configuration: true, world: true, inventory: true }
      if (!frozen.snapshot.login) {
        throw new HydrationError('Cannot hydrate before PLAY login packet is recorded', {
          code: 'SNAPSHOT_INCOMPLETE',
          botId: this.opts.botId,
          epoch: this.opts.epoch,
        })
      }
      if (reqScopes.world && !frozen.snapshot.completeness.world) {
        throw new HydrationError('World snapshot is incomplete', {
          code: 'SNAPSHOT_INCOMPLETE',
          botId: this.opts.botId,
          epoch: this.opts.epoch,
        })
      }

      // 2. Spawn dedicated isolated Worker with one transferred MessagePort
      const spec = options.launchSpec ?? this.defaultLaunchSpec
      const launchSpec: WorkerLaunchSpec = options.resourceLimits
        ? { ...spec, resourceLimits: options.resourceLimits }
        : spec
      const { port1, port2 } = new MessageChannel()
      this.port = port1

      const useSab = options.transportMode === 'sab-ring'
      let sabDescriptor
      if (useSab) {
        const allocated = SabRingProducer.allocate(options.sabRingBytes ?? 2 * 1024 * 1024)
        this.sabProducer = allocated.producer
        this.sabDirty = false
        sabDescriptor = allocated.descriptor
      }

      const worker = spawnIsolatedWorker(
        launchSpec,
        {
          epoch: this.opts.epoch,
          generation: gen,
          bridgePort: port2,
          ...(sabDescriptor ? { sabRing: sabDescriptor } : {}),
          heartbeatIntervalMs: this.heartbeatIntervalMs,
        },
        [port2],
      )
      this.worker = worker
      this.wireWorkerAndPort(worker, port1, gen)

      // 3. Send HELLO & await BOOTSTRAPPED
      const bootstrapTimeout = options.bootstrapTimeoutMs ?? this.bootstrapTimeoutMs
      const bootstrappedPromise = new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          this.bootstrapResolver = null
          this.bootstrapRejecter = null
          reject(new HydrationError(`Worker bootstrap timed out after ${bootstrapTimeout}ms`, { code: 'BOOTSTRAP_TIMEOUT' }))
        }, bootstrapTimeout)
        this.bootstrapResolver = () => {
          clearTimeout(timer)
          this.bootstrapResolver = null
          this.bootstrapRejecter = null
          resolve()
        }
        this.bootstrapRejecter = (err: Error) => {
          clearTimeout(timer)
          this.bootstrapResolver = null
          this.bootstrapRejecter = null
          reject(err)
        }
      })

      this.postToWorker(gen, 'HELLO', {
        version: this.opts.version,
        protocolVersion: frozen.snapshot.protocolVersion,
        username: this.opts.username,
        uuid: (this.opts.rawClient as unknown as { uuid?: string }).uuid ?? '00000000-0000-3000-8000-000000000001',
        plugins: options.plugins ?? [],
        trustedRoots: options.trustedRoots ?? [process.cwd()],
        dedicatedIsolate: options.dedicatedIsolate ?? true,
        requiredScopes: reqScopes,
        protocolLocal: {
          useItemSequence: frozen.snapshot.inventory.useItemSequence,
          effectiveSelectedSlot: frozen.snapshot.inventory.effectiveSelectedSlot,
          knownFireworks: frozen.snapshot.protocolLocal.firework.knownEntityIds,
        },
        initialInboundCredits: this.inboundCreditWindow,
        initialOutboundCredits: this.opts.outboundCreditWindow ?? 256,
      })

      await bootstrappedPromise

      // 4. Stream SNAPSHOT_BEGIN + 12-step snapshot records
      const stream: OrderedReplayEntry[] = buildTwelveStepReplayStream(frozen.snapshot, frozen.columns)
      this.postToWorker(gen, 'SNAPSHOT_BEGIN', {
        boundarySeq: frozen.boundarySeq,
        expectedRecords: stream.length,
        completeness: {
          configuration: frozen.snapshot.completeness.configuration,
          world: frozen.snapshot.completeness.world,
          entities: frozen.snapshot.completeness.entities,
          inventory: frozen.snapshot.completeness.inventory,
          keyedServerState: frozen.snapshot.completeness.keyedServerState,
        },
        hasPlayEntity: Boolean(frozen.snapshot.login),
        alive: true,
      })

      for (const entry of stream) {
        this.sendReplayEntry(gen, entry, true)
      }

      // 5. Barrier A: drain live FIFO (S+1..A) strictly in order, then attach live forwarder
      let drainedIdx = 0
      const drainFifo = () => {
        while (drainedIdx < frozen.liveFifo.length) {
          const rec = frozen.liveFifo[drainedIdx++]!
          this.sendLiveTailRecord(gen, rec)
        }
      }
      drainFifo()

      // Switch from recorder liveFifo to live forwarding queue before awaiting READY so zero packets are lost (C02)
      const postAQueue: Tier0Record[] = []
      this.liveForwardListener = (rec: Tier0Record) => {
        if (this.activeGeneration !== gen) return
        if (this.currentState === 'HYDRATING') {
          postAQueue.push(rec)
        } else if (this.currentState === 'ACTIVE_TIER2') {
          this.forwardLiveTier0Record(gen, rec)
        }
      }
      this.opts.rawClient.on('tier0:record', this.liveForwardListener)
      drainFifo()
      frozen.releaseFifo()
      this.frozenBoundary = null

      // Await READY
      const readyTimeout = options.readyTimeoutMs ?? this.readyTimeoutMs
      const readyPromise = new Promise<ReadyPayload>((resolve, reject) => {
        const timer = setTimeout(() => {
          this.readyResolver = null
          this.readyRejecter = null
          reject(new HydrationError(`Worker READY timed out after ${readyTimeout}ms`, { code: 'READY_TIMEOUT' }))
        }, readyTimeout)
        this.readyResolver = (payload) => {
          clearTimeout(timer)
          this.readyResolver = null
          this.readyRejecter = null
          resolve(payload)
        }
        this.readyRejecter = (err) => {
          clearTimeout(timer)
          this.readyResolver = null
          this.readyRejecter = null
          reject(err)
        }
      })

      this.postToWorker(gen, 'SNAPSHOT_END', {
        boundarySeq: frozen.boundarySeq,
        recordCount: stream.length + drainedIdx,
      })

      const readyReport = await readyPromise

      // 6. Atomic COMMIT in one turn: apply Tier 1 coexistence, flip leases, enter ACTIVE_TIER2, post COMMIT, flush A+1..
      if (this.activeGeneration !== gen || this.state !== 'HYDRATING') {
        throw new HydrationError('Handoff aborted before COMMIT', { code: 'HANDOFF_ABORTED' })
      }
      await this.opts.scopeManager.applyTier2Coexistence('enter-tier2')
      if (this.activeGeneration !== gen || this.state !== 'HYDRATING') {
        throw new HydrationError('Handoff aborted during coexistence pause', { code: 'HANDOFF_ABORTED' })
      }

      this.opts.arbiter.setLease({ kind: 'worker', generation: gen })
      this.opts.controlPlane.setMovementLease('worker')
      this.setState('ACTIVE_TIER2')
      this.startHeartbeatWatchdog(gen)

      this.postToWorker(gen, 'COMMIT', {
        activeBoundarySeq: this.lastSentInSeq,
        outboundOrdinal: this.opts.arbiter.lastOrdinal,
        enablePhysics: options.enablePhysics ?? true,
      })

      for (const queued of postAQueue) {
        this.forwardLiveTier0Record(gen, queued)
      }
      postAQueue.length = 0

      return {
        epoch: this.opts.epoch,
        generation: gen,
        readyReport,
        get isActive() {
          return true
        },
        runTask: <A, R, P>(ref: ModuleRef<unknown>, args: A, taskOpts?: RunTaskOptions) =>
          this.runTaskOnWorker<A, R, P>(gen, ref, args, taskOpts),
        dehydrate: (dehydrateOpts) => this.dehydrate(dehydrateOpts),
      }
    } catch (err) {
      await this.recoverFromWorkerFault(err, true)
      throw err
    }
  }

  async dehydrate(opts: { timeoutMs?: number; reason?: unknown } = {}): Promise<void> {
    if (this.currentState === 'IDLE_TIER0' || this.currentState === 'DISCONNECTED') return
    if (this.currentState !== 'ACTIVE_TIER2') {
      await this.recoverFromWorkerFault(opts.reason ?? 'dehydrate-non-active', false)
      return
    }

    const gen = this.activeGeneration
    if (gen === null) return

    this.setState('DEHYDRATING', opts.reason)
    this.stopHeartbeatWatchdog()

    // Stop forwarding new live packets beyond D = lastSentInSeq
    if (this.liveForwardListener) {
      this.opts.rawClient.removeListener('tier0:record', this.liveForwardListener)
      this.liveForwardListener = null
    }

    // Cancel any active tasks cleanly
    for (const [taskId, task] of [...this.pendingTasks]) {
      this.postToWorker(gen, 'TASK_CANCEL', { taskId, reason: 'dehydrate' })
      if (!task.settled) {
        task.settled = true
        task.abortCleanup?.()
        task.reject(new TaskCancelledError('Task cancelled by dehydration'))
      }
    }
    this.pendingTasks.clear()

    const timeoutMs = opts.timeoutMs ?? this.drainTimeoutMs
    const quiescePromise = new Promise<QuiescedPayload | null>((resolve) => {
      const timer = setTimeout(() => {
        this.quiescedResolver = null
        resolve(null)
      }, timeoutMs)
      this.quiescedResolver = (p) => {
        clearTimeout(timer)
        this.quiescedResolver = null
        resolve(p)
      }
    })

    this.postToWorker(gen, 'DISPOSE', { reason: typeof opts.reason === 'string' ? opts.reason : 'dehydrate' })
    await quiescePromise

    // Drain accepted physical writes before revoking
    await this.opts.arbiter.drainWritable(Math.min(timeoutMs, 2000)).catch(() => {})

    // Atomically revoke generation g
    this.opts.arbiter.setLease({ kind: 'tier0' })
    this.opts.controlPlane.setMovementLease('tier0')
    this.postToWorker(gen, 'REVOKE', {
      drainSeq: this.lastSentInSeq,
      outboundOrdinal: this.opts.arbiter.lastOrdinal,
      reason: 'dehydrate',
    })

    await this.terminateAndCleanupWorker()

    if (this.state !== 'DISCONNECTED') {
      await this.opts.scopeManager.applyTier2Coexistence('exit-tier2')
      this.setState('IDLE_TIER0', 'dehydrated')
    }
  }

  async handlePhysicalDisconnect(reason: unknown): Promise<void> {
    this.setState('DISCONNECTED', reason)
    this.opts.arbiter.setLease({ kind: 'tier0' })
    this.opts.controlPlane.setMovementLease('tier0')
    this.failPendingWaiters(new DisconnectedError(`Physical disconnect: ${String(reason)}`))
    await this.terminateAndCleanupWorker()
  }

  /**
   * Synchronous-revoke crash recovery (`research/04 §9.3`, `C07`–`C11`).
   */
  async recoverFromWorkerFault(cause: unknown, suppressThrow = false): Promise<void> {
    if (this.recoveryInProgress) return this.recoveryInProgress
    this.recoveryInProgress = (async () => {
      const wasActive = this.currentState === 'ACTIVE_TIER2'
      const prevGen = this.activeGeneration

      // 1. SYNCHRONOUSLY revoke lease BEFORE awaiting worker.terminate() (C09 invariant!)
      this.activeGeneration = null
      this.opts.arbiter.setLease({ kind: 'tier0' })
      this.opts.controlPlane.setMovementLease('tier0')
      this.stopHeartbeatWatchdog()

      if (this.liveForwardListener) {
        this.opts.rawClient.removeListener('tier0:record', this.liveForwardListener)
        this.liveForwardListener = null
      }
      if (this.frozenBoundary) {
        this.frozenBoundary.releaseFifo()
        this.frozenBoundary = null
      }

      if (this.currentState !== 'DISCONNECTED') {
        this.setState('CRASH_RECOVERY', cause)
      }

      const crashErr =
        cause instanceof OperationalError
          ? cause
          : new WorkerError(cause instanceof Error ? cause.message : String(cause), {
              botId: this.opts.botId,
              epoch: this.opts.epoch,
              cause,
            })
      this.failPendingWaiters(crashErr)

      // 2. Protocol-specific recovery ONLY if physical socket is still alive and Worker held ACTIVE_TIER2
      if (wasActive && this.currentState !== 'DISCONNECTED') {
        // 2a. Movement / Teleport recovery (C07 / I10):
        // If authoritative `position` arrived at seq i while worker held movement lease and NO accepted
        // position_look with afterIn >= i exists in Jout, send ONE authoritative position_look now.
        if (this.lastPositionInSeq !== null && this.opts.rawClient.state === 'play') {
          const targetIn = this.lastPositionInSeq
          const alreadyAnswered = this.opts.arbiter.getJournalOut().some(
            (e) =>
              !e.reserved &&
              (e.name === 'position_look' || e.name === 'position') &&
              BigInt(e.afterIn) >= targetIn,
          )
          if (!alreadyAnswered) {
            this.opts.controlPlane.sendAuthoritativePoseEcho()
          }
        }

        // 2b. Window / Inventory recovery (C08 / I11):
        // NEVER replay clicks! Close open container at most once if policy allows; quarantine if click was in flight.
        const invSnap = this.opts.recorder.inventoryRecorder.snapshot()
        if (
          invSnap.activeWindow?.active &&
          this.crashCloseWindowPolicy === 'close-once-if-owned' &&
          this.opts.rawClient.state === 'play'
        ) {
          this.opts.arbiter.submitApplication(
            {
              epoch: this.opts.epoch,
              state: 'play',
              requestId: `crash-close-${prevGen?.toString() ?? '0'}-${invSnap.activeWindow.id}`,
              name: 'close_window',
              params: { windowId: invSnap.activeWindow.id },
            },
            this.opts.rawClient.currentSeq,
          )
        }
        if (this.workerClickedSinceResync || invSnap.pendingClicks.length > 0) {
          this.quarantine = 'needsInventoryResync'
        }

        // 2c. Chat recovery: NEVER retry pending chat RPCs (remote outcome is unknown)
        this.workerChatPending = false
      }

      // 3. Terminate & join Worker, clean ports/timers/buffers/reservations
      await this.terminateAndCleanupWorker()

      if (this.currentState !== 'DISCONNECTED') {
        await this.opts.scopeManager.applyTier2Coexistence('exit-tier2')
        this.setState('IDLE_TIER0', 'recovered')
      }
    })().finally(() => {
      this.recoveryInProgress = null
    })

    await this.recoveryInProgress
    void suppressThrow
  }

  private runTaskOnWorker<A, R, P>(
    gen: bigint,
    ref: ModuleRef<unknown>,
    args: A,
    taskOpts: RunTaskOptions = {},
  ): TaskHandle<R, P> {
    if (this.currentState !== 'ACTIVE_TIER2' || this.activeGeneration !== gen) {
      throw new HydrationError('Cannot run task: Tier 2 worker generation is not active', {
        botId: this.opts.botId,
        epoch: this.opts.epoch,
      })
    }
    assertCloneablePayload(args, 'taskArgs')

    const taskId = `task-${gen.toString()}-${++this.taskCounter}`
    const progressListeners = new Set<(p: unknown) => void>()

    let resolveFn!: (v: R) => void
    let rejectFn!: (e: Error) => void
    const result = new Promise<R>((resolve, reject) => {
      resolveFn = resolve
      rejectFn = reject
    })
    // Prevent unhandledRejection when caller awaits differently
    result.catch(() => {})

    const state: PendingTaskState = {
      taskId,
      resolve: resolveFn as (v: unknown) => void,
      reject: rejectFn,
      progressListeners,
      settled: false,
    }
    this.pendingTasks.set(taskId, state)

    const cancel = (reason = 'cancelled') => {
      if (this.activeGeneration === gen) {
        this.postToWorker(gen, 'TASK_CANCEL', { taskId, reason })
      }
    }

    if (taskOpts.signal) {
      const onAbort = () => cancel(String(taskOpts.signal?.reason ?? 'aborted'))
      if (taskOpts.signal.aborted) {
        onAbort()
      } else {
        taskOpts.signal.addEventListener('abort', onAbort, { once: true })
        state.abortCleanup = () => taskOpts.signal?.removeEventListener('abort', onAbort)
      }
    }

    this.postToWorker(gen, 'TASK_RUN', {
      taskId,
      ref: {
        kind: ref.kind,
        fileUrl: ref.fileUrl,
        exportName: ref.exportName,
        integrity: ref.integrity,
      },
      args,
      allowMainMethods: taskOpts.allowMainMethods ?? Object.keys(this.mainHandlers),
      progressCreditWindow: taskOpts.progressCreditWindow ?? 32,
    })

    return {
      taskId,
      result,
      onProgress(fn: (progress: P) => void) {
        const wrapped = fn as (p: unknown) => void
        progressListeners.add(wrapped)
        return () => {
          progressListeners.delete(wrapped)
        }
      },
      cancel,
    }
  }

  private wireWorkerAndPort(worker: Worker, port: MessagePort, gen: bigint): void {
    this.lastHeartbeatMonoMs = performance.now()

    port.on('message', (raw: unknown) => {
      if (this.activeGeneration !== gen) return
      let env: BridgeEnvelope
      try {
        env = assertValidEnvelope(raw, { epoch: this.opts.epoch, generation: gen })
      } catch (err) {
        void this.recoverFromWorkerFault(err, true)
        return
      }

      switch (env.type) {
        case 'BOOTSTRAPPED':
          this.lastHeartbeatMonoMs = performance.now()
          this.bootstrapResolver?.()
          break

        case 'READY':
          this.lastHeartbeatMonoMs = performance.now()
          this.readyResolver?.(env.payload as ReadyPayload)
          break

        case 'HEARTBEAT':
          this.lastHeartbeatMonoMs = performance.now()
          break

        case 'CREDITS': {
          const p = env.payload as CreditsPayload
          this.inboundPacketCredits += Math.max(0, p.packets)
          this.flushForwardQueue(gen)
          break
        }

        case 'WRITE':
          this.handleWorkerWrite(gen, env.payload as WritePayload)
          break

        case 'CHAT_RPC':
          void this.handleWorkerChatRpc(gen, env.payload as ChatRpcPayload)
          break

        case 'QUIESCED':
          this.quiescedResolver?.(env.payload as QuiescedPayload)
          break

        case 'TASK_PROGRESS': {
          const p = env.payload as { taskId: string; progress: unknown }
          const t = this.pendingTasks.get(p.taskId)
          if (t && !t.settled) {
            for (const fn of [...t.progressListeners]) {
              try {
                fn(p.progress)
              } catch {
                // isolate listener errors
              }
            }
          }
          break
        }

        case 'TASK_RESULT': {
          const p = env.payload as { taskId: string; value: unknown }
          const t = this.pendingTasks.get(p.taskId)
          if (t && !t.settled) {
            t.settled = true
            t.abortCleanup?.()
            this.pendingTasks.delete(p.taskId)
            t.resolve(p.value)
          }
          break
        }

        case 'TASK_ERROR': {
          const p = env.payload as { taskId: string; error: WireError }
          const t = this.pendingTasks.get(p.taskId)
          if (t && !t.settled) {
            t.settled = true
            t.abortCleanup?.()
            this.pendingTasks.delete(p.taskId)
            const err = new OperationalError(p.error.message, {
              code: p.error.code ?? 'TASK_ERROR',
              botId: this.opts.botId,
              epoch: this.opts.epoch,
            })
            err.name = p.error.name
            t.reject(err)
          }
          break
        }

        case 'TASK_CANCELLED': {
          const p = env.payload as { taskId: string; reason?: string }
          const t = this.pendingTasks.get(p.taskId)
          if (t && !t.settled) {
            t.settled = true
            t.abortCleanup?.()
            this.pendingTasks.delete(p.taskId)
            t.reject(new TaskCancelledError(p.reason ?? 'Task cancelled'))
          }
          break
        }

        case 'MAIN_REQUEST':
          void this.handleMainRequest(gen, env.payload as MainRequestPayload)
          break

        case 'ERROR': {
          const p = env.payload as { error: WireError; fatal?: boolean }
          const err = new WorkerError(p.error?.message ?? 'Worker error', {
            botId: this.opts.botId,
            epoch: this.opts.epoch,
          })
          if (this.currentState === 'HYDRATING') {
            this.bootstrapRejecter?.(err)
            this.readyRejecter?.(err)
          } else if (p.fatal) {
            void this.recoverFromWorkerFault(err, true)
          }
          break
        }
      }
    })

    worker.on('error', (err) => {
      if (this.activeGeneration !== gen) return
      if (this.currentState === 'HYDRATING') {
        this.bootstrapRejecter?.(err)
        this.readyRejecter?.(err)
      } else if (this.currentState === 'ACTIVE_TIER2') {
        void this.recoverFromWorkerFault(err, true)
      }
    })

    worker.on('exit', (code) => {
      if (this.activeGeneration !== gen) return
      if (this.currentState === 'DEHYDRATING' || this.currentState === 'CRASH_RECOVERY' || this.currentState === 'DISCONNECTED') {
        return
      }
      const err = new WorkerError(`Worker exited unexpectedly with code ${code}`, {
        botId: this.opts.botId,
        epoch: this.opts.epoch,
      })
      if (this.currentState === 'HYDRATING') {
        this.bootstrapRejecter?.(err)
        this.readyRejecter?.(err)
      } else {
        void this.recoverFromWorkerFault(err, true)
      }
    })
  }

  private handleWorkerWrite(gen: bigint, payload: WritePayload): void {
    if (this.activeGeneration !== gen || this.currentState !== 'ACTIVE_TIER2') return
    if (payload.name === 'window_click') {
      this.workerClickedSinceResync = true
    }

    const disp = this.opts.arbiter.submitApplication(
      {
        epoch: this.opts.epoch,
        generation: gen,
        state: payload.state,
        requestId: payload.requestId,
        name: payload.name,
        rawBody: payload.rawBody,
        recoverySummary: payload.recoverySummary,
      },
      payload.afterIn,
    )

    this.postToWorker(gen, 'DISPOSITION', {
      requestId: payload.requestId,
      wseq: payload.wseq,
      status: disp.status,
      ordinal: disp.ordinal,
      reasonCode: disp.reasonCode,
    })
  }

  private async handleWorkerChatRpc(gen: bigint, payload: ChatRpcPayload): Promise<void> {
    if (this.activeGeneration !== gen || this.currentState !== 'ACTIVE_TIER2') return
    this.workerChatPending = true
    try {
      const receipt = await this.opts.chatService.sendChat(
        payload.message,
        'delegate',
        payload.afterIn,
        { generation: gen },
      )
      this.workerChatPending = false
      if (this.activeGeneration === gen) {
        this.postToWorker(gen, 'CHAT_RPC_RESULT', {
          rpcId: payload.rpcId,
          ok: true,
          sequence: receipt.sequence,
        })
      }
    } catch (err) {
      this.workerChatPending = false
      if (this.activeGeneration === gen) {
        this.postToWorker(gen, 'CHAT_RPC_RESULT', {
          rpcId: payload.rpcId,
          ok: false,
          error: serializeWireError(err),
        })
      }
    }
  }

  private async handleMainRequest(gen: bigint, payload: MainRequestPayload): Promise<void> {
    const handler = this.mainHandlers[payload.method]
    if (!handler) {
      this.postToWorker(gen, 'MAIN_ERROR', {
        callId: payload.callId,
        error: serializeWireError(new ProtocolCapabilityError(`Unknown main RPC method: ${payload.method}`)),
      })
      return
    }
    try {
      const val = await handler(...payload.args)
      if (this.activeGeneration === gen) {
        this.postToWorker(gen, 'MAIN_RESPONSE', { callId: payload.callId, value: val })
      }
    } catch (err) {
      if (this.activeGeneration === gen) {
        this.postToWorker(gen, 'MAIN_ERROR', { callId: payload.callId, error: serializeWireError(err) })
      }
    }
  }

  private postPacketToWorker(
    gen: bigint,
    seq: Seq,
    packetState: ProtocolState,
    name: string,
    rawBody: Uint8Array,
    isSnapshot: boolean,
  ): void {
    if (this.sabProducer) {
      const wr = this.sabProducer.tryWriteFrame({
        kind: 'PACKET',
        state: packetState,
        seq,
        isSnapshot,
        payload: rawBody,
        nameIdOrLen: Number(this.outSeq),
      })
      if (wr === 'written') {
        this.sabDirty = true
        return
      }
      // 'oversize' or 'full' -> seamlessly fall back to MessagePort (worker drains SAB first to preserve strict FIFO!)
    }
    this.postToWorker(gen, 'PACKET', {
      inSeq: seq,
      packetState,
      name,
      rawBody,
      isSnapshot,
    })
    this.postToWorker(gen, 'PACKET_END', { inSeq: seq })
  }

  private sendReplayEntry(gen: bigint, entry: OrderedReplayEntry, isSnapshot: boolean): void {
    if (entry.kind === 'STATE' && entry.toState) {
      this.postToWorker(gen, 'STATE', { from: entry.fromState, to: entry.toState })
    } else if (entry.kind === 'PACKET' && entry.rawBody && entry.packetState) {
      this.lastSentInSeq = entry.seq
      this.postPacketToWorker(
        gen,
        entry.seq,
        entry.packetState,
        entry.name ?? '',
        cloneExactView(entry.rawBody),
        isSnapshot,
      )
    } else if (entry.kind === 'LIFECYCLE' && entry.lifecycle) {
      this.postToWorker(gen, 'LIFECYCLE', { event: entry.lifecycle })
    }
  }

  private sendLiveTailRecord(gen: bigint, rec: LiveTailRecord): void {
    if (rec.kind === 'STATE' && rec.toState) {
      this.postToWorker(gen, 'STATE', { from: rec.fromState, to: rec.toState })
    } else if (rec.kind === 'LIFECYCLE' && rec.lifecycle) {
      this.postToWorker(gen, 'LIFECYCLE', { event: rec.lifecycle })
    } else if (rec.kind === 'PACKET' && rec.packet) {
      const pktState: ProtocolState =
        rec.packet.phase === 'configuration'
          ? 'configuration'
          : rec.packet.phase === 'login'
            ? 'login'
            : 'play'
      const body = concatIdAndPayload(rec.packet.idBytes, rec.packet.payload)
      this.lastSentInSeq = rec.seq
      this.postPacketToWorker(gen, rec.seq, pktState, rec.packet.name, body, false)
    }
  }

  private forwardLiveTier0Record(gen: bigint, rec: Tier0Record): void {
    if (rec.kind === 'STATE') {
      this.enqueueForward(gen, { kind: 'STATE', seq: rec.seq, fromState: rec.from, toState: rec.to })
      return
    }
    if (rec.kind === 'LIFECYCLE') {
      this.enqueueForward(gen, { kind: 'LIFECYCLE', seq: rec.seq, lifecycle: rec.event })
      return
    }
    if (rec.kind === 'PACKET') {
      if (rec.frame.name === 'position') {
        this.lastPositionInSeq = BigInt(rec.frame.seq)
      } else if (rec.frame.name === 'window_items') {
        this.workerClickedSinceResync = false
      }
      const pktState: ProtocolState =
        rec.frame.phase === 'configuration'
          ? 'configuration'
          : rec.frame.phase === 'login'
            ? 'login'
            : 'play'
      const rawBody = concatIdAndPayload(rec.frame.idBytes, rec.frame.payload)
      this.enqueueForward(gen, {
        kind: 'PACKET',
        seq: rec.frame.seq,
        packetState: pktState,
        name: rec.frame.name,
        rawBody,
      })
    }
  }

  private enqueueForward(
    gen: bigint,
    item: (typeof this.pendingForwardQueue)[number],
  ): void {
    const bytes = item.rawBody?.byteLength ?? 0
    if (this.pendingForwardBytes + bytes > this.maxInFlightBytes) {
      // Backpressure limit exceeded -> fail-closed worker termination (C10)
      void this.recoverFromWorkerFault(
        new WorkerError(`Worker inbound backpressure exceeded maxInFlightBytes (${this.maxInFlightBytes})`, {
          botId: this.opts.botId,
          epoch: this.opts.epoch,
        }),
        true,
      )
      return
    }
    this.pendingForwardQueue.push(item)
    this.pendingForwardBytes += bytes
    this.flushForwardQueue(gen)
  }

  private flushForwardQueue(gen: bigint): void {
    if (this.activeGeneration !== gen || this.currentState !== 'ACTIVE_TIER2') return
    while (this.pendingForwardQueue.length > 0) {
      const next = this.pendingForwardQueue[0]!
      if (next.kind === 'PACKET' && this.inboundPacketCredits <= 0) {
        break
      }
      this.pendingForwardQueue.shift()
      const bytes = next.rawBody?.byteLength ?? 0
      this.pendingForwardBytes = Math.max(0, this.pendingForwardBytes - bytes)
      if (next.kind === 'PACKET' && next.rawBody && next.packetState) {
        this.inboundPacketCredits--
        this.lastSentInSeq = next.seq
        this.postPacketToWorker(gen, next.seq, next.packetState, next.name ?? '', next.rawBody, false)
      } else if (next.kind === 'STATE' && next.toState) {
        this.postToWorker(gen, 'STATE', { from: next.fromState, to: next.toState })
      } else if (next.kind === 'LIFECYCLE' && next.lifecycle) {
        this.postToWorker(gen, 'LIFECYCLE', { event: next.lifecycle })
      }
    }
    if (this.sabDirty) {
      this.sabDirty = false
      this.postToWorker(gen, 'SAB_NOTIFY', {})
    }
  }

  private startHeartbeatWatchdog(gen: bigint): void {
    this.stopHeartbeatWatchdog()
    this.lastHeartbeatMonoMs = performance.now()
    const deadlineMs = this.heartbeatIntervalMs * this.heartbeatMissLimit
    this.heartbeatWatchTimer = setInterval(() => {
      if (this.activeGeneration !== gen || this.currentState !== 'ACTIVE_TIER2') {
        this.stopHeartbeatWatchdog()
        return
      }
      if (performance.now() - this.lastHeartbeatMonoMs > deadlineMs) {
        void this.recoverFromWorkerFault(
          new WorkerError(`Worker heartbeat missed for >${deadlineMs}ms (possible infinite loop)`, {
            botId: this.opts.botId,
            epoch: this.opts.epoch,
          }),
          true,
        )
      }
    }, Math.max(100, Math.floor(this.heartbeatIntervalMs / 2)))
    this.heartbeatWatchTimer.unref?.()
  }

  private stopHeartbeatWatchdog(): void {
    if (this.heartbeatWatchTimer !== null) {
      clearInterval(this.heartbeatWatchTimer)
      this.heartbeatWatchTimer = null
    }
  }

  private postToWorker<K extends ParentToWorkerKind, P>(gen: bigint, type: K, payload: P): void {
    if (!this.port) return
    this.sabDirty = false
    const env = createEnvelope(
      this.opts.epoch,
      gen,
      ++this.outSeq,
      this.opts.rawClient.state,
      type,
      payload,
    )
    try {
      this.port.postMessage(env)
    } catch {
      // Port may already be closed during crash teardown
    }
  }

  private failPendingWaiters(err: Error): void {
    this.bootstrapRejecter?.(err)
    this.bootstrapResolver = null
    this.bootstrapRejecter = null
    this.readyRejecter?.(err)
    this.readyResolver = null
    this.readyRejecter = null
    this.quiescedResolver?.({ drainSeq: this.lastSentInSeq, wMax: 0n })
    this.quiescedResolver = null
    for (const task of this.pendingTasks.values()) {
      if (!task.settled) {
        task.settled = true
        task.abortCleanup?.()
        task.reject(err)
      }
    }
    this.pendingTasks.clear()
  }

  private async terminateAndCleanupWorker(): Promise<void> {
    this.stopHeartbeatWatchdog()
    this.pendingForwardQueue = []
    this.pendingForwardBytes = 0

    if (this.liveForwardListener) {
      this.opts.rawClient.removeListener('tier0:record', this.liveForwardListener)
      this.liveForwardListener = null
    }
    if (this.frozenBoundary) {
      this.frozenBoundary.releaseFifo()
      this.frozenBoundary = null
    }

    const sab = this.sabProducer
    this.sabProducer = null
    this.sabDirty = false
    if (sab) {
      sab.close()
    }

    const p = this.port
    this.port = null
    if (p) {
      p.removeAllListeners()
      try {
        p.close()
      } catch {
        // ignore
      }
    }

    const w = this.worker
    this.worker = null
    if (w) {
      w.removeAllListeners()
      await w.terminate().catch(() => {})
    }

    const res = this.reservation
    this.reservation = null
    if (res) {
      await res.release()
    }
    this.activeGeneration = null
  }
}
