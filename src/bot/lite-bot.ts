import { randomUUID } from 'node:crypto'
import {
  DisconnectedError,
  OperationalError,
  ProtocolCapabilityError,
} from '../core/errors.js'
import { MemoryLedger } from '../core/memory-accounting.js'
import type {
  BotLifecycle,
  Coexistence,
  EpochId,
  EventSubscription,
  MemoryCost,
  MountHandle,
  MountOptions,
  MountReport,
  ProtocolState,
  ScopedClientProxy,
  Tier1Module,
  WriteReceipt,
} from '../core/types.js'
import type { LiteNmpClientInstance, Tier0Record } from '../tier0/lite-nmp-client.js'
import { Tier0ControlPlane, type ResourcePackPolicy } from '../tier0/control-plane.js'
import { WriteArbiter } from '../tier0/write-arbiter.js'
import { OutboundRateLimiter, type OutboundRateLimitConfig } from '../tier0/rate-limiter.js'
import { Tier0ChatService, type ChatSigningContext } from '../tier0/chat-service.js'
import { FlightRecorder, type FlightRecorderOptions } from '../diagnostics/flight-recorder.js'
import type { MetricsRegistry } from '../observability/metrics.js'
import { PassiveStateRecorder } from '../recorder/state-recorder.js'
import type { EntityRecordMode } from '../recorder/entity-store.js'
import type { ChunkStore, ChunkStoreOptions } from '../recorder/types.js'
import { ScopeManager } from '../tier1/scoped-client-proxy.js'
import { createChatModule, type ChatCapability, type LiteChatEvent } from '../tier1/modules/chat.js'
import { createChestModule, type ChestCapability } from '../tier1/modules/chest.js'
import { createRespawnModule, type RespawnCapability } from '../tier1/modules/respawn.js'
import { createActivityModule, type ActivityCapability } from '../tier1/modules/activity.js'
import { createUiStateModule, type UiStateCapability } from '../tier1/modules/ui-state.js'
import { createRadarModule, type RadarCapability } from '../tier1/modules/radar.js'
import {
  createInterceptorModule,
  type InterceptorHandle,
  type InterceptOptions,
} from '../tier1/modules/interceptor.js'
import type { SlotHashAdapter } from '../tier1/hashed-slot.js'
import { ConnectionSupervisor } from '../transport/connection-supervisor.js'
import type { SrvRecord } from '../transport/srv-planner.js'
import type { ProxyLease, ProxyPoolManager, ProxyFailureKind } from '../transport/proxy-pool.js'
import type { EncryptedTokenVault } from '../transport/token-vault.js'
import type { GlobalAuthPacer } from '../transport/auth-pacer.js'
import {
  TransferCoordinator,
  type TransferEvent,
  type TransferTarget,
} from '../transport/transfer-coordinator.js'
import {
  HandoffManager,
  type HydrateOptions,
  type HydrationHandle,
  type QuarantineReason,
} from '../tier2/handoff-manager.js'
import type { WorkerLaunchSpec } from '../tier2/launch-spec.js'

export type LiteBotEvent =
  | { readonly type: 'state'; readonly from: BotLifecycle; readonly to: BotLifecycle; readonly reason?: unknown }
  | { readonly type: 'mount'; readonly mountId: string; readonly moduleId: string }
  | { readonly type: 'unmount'; readonly report: MountReport }
  | { readonly type: 'backpressure'; readonly botId: string; readonly queued: number; readonly queuedBytes: number }
  | { readonly type: 'memoryPressure'; readonly usage: MemoryCost; readonly limits: MemoryCost }
  | { readonly type: 'moduleError'; readonly mountId?: string; readonly error: OperationalError }
  | { readonly type: 'error'; readonly error: OperationalError; readonly fatal: boolean }
  | { readonly type: 'transfer'; readonly transfer: TransferEvent }
  | { readonly type: 'disconnected'; readonly reason: unknown; readonly errors: readonly OperationalError[] }

export interface LiteBotEvents {
  on<K extends LiteBotEvent['type']>(
    event: K,
    listener: (ev: Extract<LiteBotEvent, { type: K }>) => void,
  ): EventSubscription
}

export interface ConnectOptions {
  readonly botId?: string
  readonly host: string
  readonly port?: number
  readonly username: string
  readonly version: string
  readonly auth: 'offline' | 'microsoft' | 'mojang'
  readonly accountKey?: string
  readonly baseProfilesDir?: string
  readonly proxyUri?: string
  readonly proxyPool?: ProxyPoolManager
  readonly tokenVault?: EncryptedTokenVault
  readonly authPacer?: GlobalAuthPacer
  readonly autoTransfer?: boolean
  readonly onTransfer?: (ev: TransferEvent) => void
  readonly directFallbackPolicy?: 'never' | 'explicit-allow'
  readonly allowSrv?: boolean
  readonly resolveSrv?: (name: string) => Promise<SrvRecord[]>
  readonly timeoutMs?: number
  readonly signal?: AbortSignal
  readonly resourcePackPolicy?: ResourcePackPolicy
  readonly entityMode?: EntityRecordMode
  readonly enableCompactAll?: boolean
  readonly chunkStore?: ChunkStore
  readonly chunkOptions?: Partial<ChunkStoreOptions>
  readonly signingContext?: ChatSigningContext
  readonly hashAdapter?: SlotHashAdapter
  readonly autoRespawn?: boolean
  readonly onChat?: (ev: LiteChatEvent) => void
  readonly tickIntervalMs?: number
  readonly workerLaunchSpec?: WorkerLaunchSpec
  readonly heartbeatIntervalMs?: number
  readonly heartbeatMissLimit?: number
  readonly maxInFlightBytes?: number
  readonly crashCloseWindowPolicy?: 'none' | 'close-once-if-owned'
  readonly rateLimit?: OutboundRateLimitConfig | OutboundRateLimiter
  readonly flightRecorder?: FlightRecorderOptions | FlightRecorder
  readonly metrics?: MetricsRegistry
}

export interface Tier2HandoffDriver {
  hydrate(options: unknown): Promise<unknown>
  dehydrate(options?: { timeoutMs?: number; reason?: unknown }): Promise<void>
  handlePhysicalDisconnect(reason: unknown): Promise<void>
}

export interface LiteBot {
  readonly botId: string
  readonly state: BotLifecycle
  readonly epoch: EpochId
  readonly version: string
  readonly protocolState: ProtocolState
  readonly client: ScopedClientProxy
  readonly events: LiteBotEvents
  readonly chat: ChatCapability
  readonly chest: ChestCapability
  readonly activity: ActivityCapability
  readonly ui: UiStateCapability
  readonly radar: RadarCapability
  readonly recorder: PassiveStateRecorder
  readonly arbiter: WriteArbiter
  readonly controlPlane: Tier0ControlPlane
  readonly chatService: Tier0ChatService
  readonly scopeManager: ScopeManager
  readonly handoff: HandoffManager
  readonly flightRecorder?: FlightRecorder
  readonly transferCoordinator: TransferCoordinator
  readonly quarantineReason: QuarantineReason | null
  transferTo(target: TransferTarget, opts?: { readonly rehydrateAfter?: boolean }): Promise<TransferEvent>
  respawn(options?: { signal?: AbortSignal }): Promise<WriteReceipt>
  intercept(options: InterceptOptions): Promise<MountHandle<InterceptorHandle>>
  mount<M>(module: Tier1Module<M>, options?: MountOptions): Promise<MountHandle<M>>
  attachHandoffDriver(driver: Tier2HandoffDriver): void
  hydrate(options?: HydrateOptions): Promise<HydrationHandle>
  dehydrate(options?: { timeoutMs?: number; reason?: unknown }): Promise<void>
  disconnect(reason?: unknown): Promise<void>
}

const MODULE_ALLOWED_PACKETS: Record<string, ReadonlySet<string>> = {
  chat: new Set(['chat_message', 'chat_command', 'chat_command_signed']),
  chest: new Set(['window_click', 'close_window']),
  respawn: new Set(['client_command']),
  activity: new Set(['look', 'arm_animation', 'entity_action', 'player_input']),
  interceptor: new Set(),
  'ui-state': new Set(),
  radar: new Set(),
  merchant: new Set(['select_trade', 'window_click', 'close_window']),
  anvil: new Set(['name_item', 'window_click', 'close_window']),
  'sign-book': new Set(['update_sign']),
  'micro-auto': new Set(['held_item_slot', 'use_item']),
}

export class LiteBotImpl implements LiteBot {
  readonly botId: string
  readonly version: string
  readonly transferCoordinator: TransferCoordinator

  private _epoch: EpochId
  private _client!: ScopedClientProxy
  private _recorder: PassiveStateRecorder
  private _arbiter: WriteArbiter
  private _controlPlane: Tier0ControlPlane
  private _chatService: Tier0ChatService
  private _scopeManager!: ScopeManager
  private _handoff!: HandoffManager
  private _flightRecorder?: FlightRecorder

  private rawClient: LiteNmpClientInstance
  private readonly supervisor: ConnectionSupervisor
  private readonly ledger: MemoryLedger
  private readonly baseReservation: ReturnType<MemoryLedger['reserve']>
  private readonly connectOptions: ConnectOptions
  private readonly getLatestAttachedTier0: () => {
    recorder: PassiveStateRecorder
    arbiter: WriteArbiter
    controlPlane: Tier0ControlPlane
    chatService: Tier0ChatService
    flightRecorder?: FlightRecorder
    selfEntityId: number
  } | null
  private readonly proxyLease?: ProxyLease
  private readonly eventListeners = new Map<LiteBotEvent['type'], Set<(ev: LiteBotEvent) => void>>()
  private readonly errors: OperationalError[] = []

  private lifecycle: BotLifecycle = 'IDLE_TIER1'
  private chatHandle!: MountHandle<ChatCapability>
  private chestHandle!: MountHandle<ChestCapability>
  private respawnHandle!: MountHandle<RespawnCapability>
  private activityHandle!: MountHandle<ActivityCapability>
  private uiHandle!: MountHandle<UiStateCapability>
  private radarHandle!: MountHandle<RadarCapability>
  private handoffDriver: Tier2HandoffDriver | null = null
  private disconnectPromise: Promise<void> | null = null
  private selfEntityId = 0

  readonly events: LiteBotEvents

  private constructor(args: {
    botId: string
    epoch: EpochId
    version: string
    rawClient: LiteNmpClientInstance
    supervisor: ConnectionSupervisor
    ledger: MemoryLedger
    baseReservation: ReturnType<MemoryLedger['reserve']>
    options: ConnectOptions
    recorder: PassiveStateRecorder
    arbiter: WriteArbiter
    controlPlane: Tier0ControlPlane
    chatService: Tier0ChatService
    flightRecorder?: FlightRecorder
    earlySelfEntityId: number
    getLatestAttachedTier0: () => {
      recorder: PassiveStateRecorder
      arbiter: WriteArbiter
      controlPlane: Tier0ControlPlane
      chatService: Tier0ChatService
      flightRecorder?: FlightRecorder
      selfEntityId: number
    } | null
    proxyLease?: ProxyLease
  }) {
    this.botId = args.botId
    this._epoch = args.epoch
    this.version = args.version
    this.rawClient = args.rawClient
    this.supervisor = args.supervisor
    this.ledger = args.ledger
    this.baseReservation = args.baseReservation
    this.connectOptions = args.options
    this._recorder = args.recorder
    this._arbiter = args.arbiter
    this._controlPlane = args.controlPlane
    this._chatService = args.chatService
    this._flightRecorder = args.flightRecorder
    this.selfEntityId = args.earlySelfEntityId
    this.getLatestAttachedTier0 = args.getLatestAttachedTier0
    this.proxyLease = args.proxyLease

    this.events = {
      on: (event, listener) => {
        let set = this.eventListeners.get(event)
        if (!set) {
          set = new Set()
          this.eventListeners.set(event, set)
        }
        const wrapped = listener as (ev: LiteBotEvent) => void
        set.add(wrapped)
        return {
          off: () => {
            set?.delete(wrapped)
          },
        }
      },
    }

    this.transferCoordinator = new TransferCoordinator({
      getEpoch: () => this._epoch,
      isTier2Active: () => this.lifecycle === 'ACTIVE_TIER2' || this.lifecycle === 'HYDRATING',
      teardownTier2: async (reason) => {
        if (this.handoffDriver) {
          await this.handoffDriver
            .dehydrate({ reason })
            .catch(() => this.handoffDriver?.handlePhysicalDisconnect(reason))
            .catch(() => {})
        }
      },
      performTransportTransfer: async (target) => {
        // Tear down old Tier 1 scopes & recorder BEFORE switching physical session
        this._arbiter.markDisconnected()
        await this._scopeManager.teardownAll('transfer')
        this._controlPlane.dispose()
        this._chatService.dispose()
        await this._recorder.dispose().catch(() => {})

        const nextSession = await this.supervisor.transferTo(target)
        const nextT0 = this.getLatestAttachedTier0()
        if (!nextT0) {
          throw new OperationalError('Transfer succeeded without attached Tier 0 recorder', {
            code: 'TRANSFER_STATE_ERROR',
            botId: this.botId,
          })
        }
        this._epoch = nextSession.epoch
        this.rawClient = nextSession.client
        this._recorder = nextT0.recorder
        this._arbiter = nextT0.arbiter
        this._controlPlane = nextT0.controlPlane
        this._chatService = nextT0.chatService
        this._flightRecorder = nextT0.flightRecorder
        this.selfEntityId = nextT0.selfEntityId
        this.bindSessionLayers()
        this.setLifecycle('IDLE_TIER1', 'transfer')
        await this.mountBuiltinTier1Modules()
        return nextSession.epoch
      },
      rehydrateTier2: async () => {
        await this.hydrate()
      },
      onTransferComplete: (ev) => {
        this.emitDiag({ type: 'transfer', transfer: ev })
        try {
          this.connectOptions.onTransfer?.(ev)
        } catch {
          // isolate user callback
        }
      },
    })

    this.bindSessionLayers()
  }

  private bindSessionLayers(): void {
    const boundClient = this.rawClient
    this._scopeManager = new ScopeManager({
      rawClient: boundClient,
      arbiter: this._arbiter,
      ledger: this.ledger,
      botId: this.botId,
      epoch: this._epoch,
      getProtocolState: () => boundClient.state,
      getCurrentSeq: () => boundClient.currentSeq,
      onModuleError: (mountId, err) => {
        const opErr =
          err instanceof OperationalError
            ? err
            : new OperationalError(err.message, { code: 'MODULE_ERROR', botId: this.botId, mountId, cause: err })
        this.errors.push(opErr)
        this.emitDiag({ type: 'moduleError', mountId, error: opErr })
      },
    })

    const rootHandle = this._scopeManager.createRootScope()
    this._client = rootHandle.module

    this._handoff = new HandoffManager({
      launchSpec: this.connectOptions.workerLaunchSpec,
      memoryLedger: this.ledger,
      botId: this.botId,
      epoch: this._epoch,
      version: this.version,
      username: this.connectOptions.username,
      rawClient: boundClient,
      recorder: this._recorder,
      arbiter: this._arbiter,
      controlPlane: this._controlPlane,
      chatService: this._chatService,
      scopeManager: this._scopeManager,
      onLifecycleChange: (next, reason) => this.setLifecycle(next, reason),
      heartbeatIntervalMs: this.connectOptions.heartbeatIntervalMs,
      heartbeatMissLimit: this.connectOptions.heartbeatMissLimit,
      maxInFlightBytes: this.connectOptions.maxInFlightBytes,
      crashCloseWindowPolicy: this.connectOptions.crashCloseWindowPolicy,
    })
    this.handoffDriver = this._handoff

    boundClient.on('login', (p: { entityId?: number }) => {
      if (this.rawClient === boundClient && typeof p?.entityId === 'number') {
        this.selfEntityId = p.entityId
      }
    })

    boundClient.on('end', (reason?: string) => {
      if (this.rawClient !== boundClient || this.transferCoordinator.isTransferring) return
      void this.handlePhysicalEnd(reason ?? 'socketClosed')
    })

    boundClient.on('error', (err: Error) => {
      if (this.rawClient !== boundClient) return
      const opErr = new OperationalError(err.message, { code: 'NMP_ERROR', botId: this.botId, cause: err })
      this.errors.push(opErr)
      this.emitDiag({ type: 'error', error: opErr, fatal: false })
    })
  }

  private async mountBuiltinTier1Modules(): Promise<void> {
    this.chatHandle = await this.mount(
      createChatModule({
        mode: 'delegate',
        chatService: this._chatService,
        getCurrentSeq: () => this.rawClient.currentSeq,
        onMessage: this.connectOptions.onChat,
      }),
    )
    this.chestHandle = await this.mount(createChestModule({ hashAdapter: this.connectOptions.hashAdapter }))
    this.respawnHandle = await this.mount(createRespawnModule({ auto: this.connectOptions.autoRespawn ?? true }))
    this.activityHandle = await this.mount(
      createActivityModule({
        getAuthoritativePose: () => this._controlPlane.getAuthoritativePose(),
        getSelfEntityId: () => this.selfEntityId,
      }),
    )
    this.uiHandle = await this.mount(createUiStateModule(), { coexistence: 'read-only' })
    this.radarHandle = await this.mount(
      createRadarModule({
        getEntitySnapshot: () => this._recorder.entityRecorder.snapshot(),
        getSelfPose: () => this._controlPlane.getAuthoritativePose(),
        getSelfEntityId: () => this.selfEntityId,
      }),
      { coexistence: 'read-only' },
    )
  }

  get epoch(): EpochId {
    return this._epoch
  }

  get client(): ScopedClientProxy {
    return this._client
  }

  get recorder(): PassiveStateRecorder {
    return this._recorder
  }

  get arbiter(): WriteArbiter {
    return this._arbiter
  }

  get controlPlane(): Tier0ControlPlane {
    return this._controlPlane
  }

  get chatService(): Tier0ChatService {
    return this._chatService
  }

  get scopeManager(): ScopeManager {
    return this._scopeManager
  }

  get handoff(): HandoffManager {
    return this._handoff
  }

  get flightRecorder(): FlightRecorder | undefined {
    return this._flightRecorder
  }

  async transferTo(
    target: TransferTarget,
    opts?: { readonly rehydrateAfter?: boolean },
  ): Promise<TransferEvent> {
    return this.transferCoordinator.executeTransfer(target, opts)
  }

  private static classifyProxyFailure(err: unknown): ProxyFailureKind {
    const msg = String(err instanceof Error ? `${err.message} ${err.cause ?? ''}` : err)
    if (msg.includes('407') || msg.toLowerCase().includes('proxy auth')) return 'auth-407'
    if (msg.toLowerCase().includes('timeout') || msg.includes('ETIMEDOUT')) return 'timeout'
    return 'refused'
  }

  static async connect(options: ConnectOptions, ledger: MemoryLedger = new MemoryLedger()): Promise<LiteBotImpl> {
    const botId = options.botId ?? `bot-${randomUUID().slice(0, 8)}`
    const accountKey = options.accountKey ?? `${options.auth}:${options.username}`

    if (options.proxyPool) {
      const tried = new Set<string>()
      while (true) {
        const lease = options.proxyPool.acquire(accountKey, { excludeProxyIds: tried })
        const t0 = performance.now()
        try {
          const bot = await LiteBotImpl.connectSingle(botId, options, ledger, lease)
          options.proxyPool.reportSuccess(lease.proxyId, performance.now() - t0)
          return bot
        } catch (err) {
          options.proxyPool.reportFailure(lease.proxyId, LiteBotImpl.classifyProxyFailure(err))
          lease.release()
          tried.add(lease.proxyId)
          // Loop will acquire next healthy proxy or throw ProxyPoolExhaustedError fail-closed!
        }
      }
    }

    return LiteBotImpl.connectSingle(botId, options, ledger, undefined)
  }

  private static async connectSingle(
    botId: string,
    options: ConnectOptions,
    ledger: MemoryLedger,
    proxyLease: ProxyLease | undefined,
  ): Promise<LiteBotImpl> {
    // Reserve base Tier 0 footprint before creating socket (research/06 §10.2)
    const baseReservation = ledger.reserve(botId, { modelBytes: 1024 * 1024, journalBytes: 256 * 1024 })

    interface AttachedTier0 {
      recorder: PassiveStateRecorder
      arbiter: WriteArbiter
      controlPlane: Tier0ControlPlane
      chatService: Tier0ChatService
      flightRecorder?: FlightRecorder
      selfEntityId: number
      cleanupTemp(): void
    }
    let activeTier0: AttachedTier0 | null = null
    let boundBot: LiteBotImpl | null = null

    const supervisor = new ConnectionSupervisor({
      host: options.host,
      port: options.port,
      username: options.username,
      version: options.version,
      auth: options.auth,
      accountKey: options.accountKey,
      baseProfilesDir: options.baseProfilesDir,
      proxyUri: proxyLease ? undefined : options.proxyUri,
      proxy: proxyLease?.proxy,
      tokenVault: options.tokenVault,
      authPacer: options.authPacer,
      directFallbackPolicy: options.directFallbackPolicy,
      allowSrv: options.allowSrv,
      resolveSrv: options.resolveSrv,
      connectTimeoutMs: options.timeoutMs,
      onClientCreated: (rawClient, epoch) => {
        // Attach PassiveStateRecorder, WriteArbiter, ControlPlane & ChatService BEFORE LOGIN/CONFIGURATION
        // so 100% of CONFIGURATION registry_data/tags/cookies/resource_packs are captured from sequence 1!
        activeTier0?.cleanupTemp()

        const recorder = new PassiveStateRecorder({
          epoch,
          username: options.username,
          schema: rawClient.schemaIdentity,
          entityMode: options.entityMode ?? 'players-only',
          enableCompactAll: options.enableCompactAll,
          chunkStore: options.chunkStore,
          chunkOptions: options.chunkOptions,
          memoryLedger: ledger,
          botId,
        })
        const flightRecorder =
          options.flightRecorder instanceof FlightRecorder
            ? options.flightRecorder
            : options.flightRecorder
              ? new FlightRecorder({
                  ...options.flightRecorder,
                  botId,
                  epoch,
                  version: options.version,
                  protocolVersion: rawClient.schemaIdentity.protocolVersion,
                })
              : undefined
        const rateLimiter =
          options.rateLimit instanceof OutboundRateLimiter
            ? options.rateLimit
            : options.rateLimit
              ? new OutboundRateLimiter(options.rateLimit)
              : undefined
        const arbiter = new WriteArbiter({
          epoch,
          sink: rawClient,
          rateLimiter,
          onAccepted: (entry) => {
            recorder.recordOutboundAccepted(entry)
            flightRecorder?.recordOutbound(entry)
          },
        })
        const controlPlane = new Tier0ControlPlane({
          version: options.version,
          resourcePackPolicy: options.resourcePackPolicy,
          cookieStore: supervisor.cookieStore,
          tickIntervalMs: options.tickIntervalMs,
          onTransferRequest: (target) => {
            if (options.autoTransfer && boundBot) {
              void boundBot.transferTo(target).catch((err) => {
                boundBot?.handleRecorderError(err)
              })
            }
          },
        })
        controlPlane.attach(rawClient, (name, params) => {
          arbiter.submitReserved(name, params, rawClient.currentSeq)
        })
        const chatService = new Tier0ChatService({
          epoch,
          version: options.version,
          arbiter,
          signingContext: options.signingContext,
        })
        chatService.attach(rawClient)

        const stateHolder: AttachedTier0 = {
          recorder,
          arbiter,
          controlPlane,
          chatService,
          flightRecorder,
          selfEntityId: 0,
          cleanupTemp: () => {
            rawClient.removeListener('tier0:record', onRecord)
            rawClient.removeListener('login', onEarlyLogin)
            controlPlane.dispose()
            chatService.dispose()
          },
        }
        const onEarlyLogin = (p: { entityId?: number }) => {
          if (typeof p?.entityId === 'number') stateHolder.selfEntityId = p.entityId
        }
        const onRecord = (rec: Tier0Record) => {
          try {
            flightRecorder?.recordInbound(rec)
            if (rec.kind === 'PACKET') {
              if (
                rec.frame.name === 'kick_disconnect' &&
                flightRecorder &&
                flightRecorder.dumpDir &&
                flightRecorder.autoDumpOn.has('kick')
              ) {
                void flightRecorder.writeDumpFile('kick').catch(() => {})
              }
              recorder.recordInbound(
                {
                  epoch: rec.frame.epoch,
                  seq: rec.frame.seq,
                  observedMonoMs: rec.frame.observedMonoMs,
                  observedWallMs: rec.frame.observedWallMs,
                  phase: rec.frame.phase,
                  name: rec.frame.name,
                  numericId: rec.frame.numericId,
                  idBytes: rec.frame.idBytes,
                  payload: rec.frame.payload,
                  params: rec.params,
                  bundleDepth: 0,
                },
                rec.params,
              )
            } else if (rec.kind === 'STATE') {
              recorder.recordStateTransition(rec.from, rec.to, rec.seq)
            } else if (rec.kind === 'LIFECYCLE') {
              recorder.recordLifecycle(rec.event, rec.seq)
            }
          } catch (err) {
            if (boundBot) {
              boundBot.handleRecorderError(err)
            }
          }
        }
        rawClient.on('login', onEarlyLogin)
        rawClient.on('tier0:record', onRecord)
        activeTier0 = stateHolder
      },
    })

    try {
      const session = await supervisor.connect(options.signal)
      const t0 = activeTier0!
      const bot = new LiteBotImpl({
        botId,
        epoch: session.epoch,
        version: options.version,
        rawClient: session.client,
        supervisor,
        ledger,
        baseReservation,
        options,
        recorder: t0.recorder,
        arbiter: t0.arbiter,
        controlPlane: t0.controlPlane,
        chatService: t0.chatService,
        flightRecorder: t0.flightRecorder,
        earlySelfEntityId: t0.selfEntityId,
        getLatestAttachedTier0: () => activeTier0,
        proxyLease,
      })
      boundBot = bot

      await bot.mountBuiltinTier1Modules()

      return bot
    } catch (err) {
      ;(activeTier0 as AttachedTier0 | null)?.cleanupTemp()
      await supervisor.disconnect('connectFailed')
      await baseReservation.release()
      throw err
    }
  }

  get state(): BotLifecycle {
    return this.lifecycle
  }

  get quarantineReason(): QuarantineReason | null {
    return this.handoff.quarantineReason
  }

  get protocolState(): ProtocolState {
    return this.rawClient.state
  }

  get rawNmpClient(): LiteNmpClientInstance {
    return this.rawClient
  }

  get chat(): ChatCapability {
    return this.chatHandle.module
  }

  get chest(): ChestCapability {
    return this.chestHandle.module
  }

  get activity(): ActivityCapability {
    return this.activityHandle.module
  }

  get ui(): UiStateCapability {
    return this.uiHandle.module
  }

  get radar(): RadarCapability {
    return this.radarHandle.module
  }

  setLifecycle(next: BotLifecycle, reason?: unknown): void {
    const prev = this.lifecycle
    if (prev === next) return
    this.lifecycle = next
    this.connectOptions.metrics?.incCounter('mflite_bot_state_transitions_total', 1, {
      from: prev,
      to: next,
    })
    this.emitDiag({ type: 'state', from: prev, to: next, reason })
  }

  async respawn(options?: { signal?: AbortSignal }): Promise<WriteReceipt> {
    return this.respawnHandle.module.respawn(options)
  }

  async intercept(options: InterceptOptions): Promise<MountHandle<InterceptorHandle>> {
    return this.mount(createInterceptorModule(options), {
      coexistence: options.sharedReadOnly ? 'read-only' : 'suspend',
    })
  }

  async mount<M>(module: Tier1Module<M>, options: MountOptions = {}): Promise<MountHandle<M>> {
    if (this.lifecycle === 'DISCONNECTED' || this.lifecycle === 'DISCONNECTING') {
      throw new DisconnectedError(`Cannot mount ${module.id} on disconnected bot`, {
        botId: this.botId,
        epoch: this.epoch,
      })
    }
    const coexistence: Coexistence = options.coexistence ?? module.defaultCoexistence
    if (this.lifecycle === 'ACTIVE_TIER2' && coexistence !== 'read-only') {
      throw new ProtocolCapabilityError(`Only read-only modules may mount during ACTIVE_TIER2`, {
        botId: this.botId,
        epoch: this.epoch,
      })
    }

    const allowedPackets =
      coexistence === 'read-only' ? new Set<string>() : MODULE_ALLOWED_PACKETS[module.id]
    const { proxy, makeHandle, reserve } = this.scopeManager.createChildScope<M>({
      moduleId: module.id,
      coexistence,
      allowedPackets,
      isReadOnly: coexistence === 'read-only',
    })

    try {
      const modInstance = await module.create({
        botId: this.botId,
        epoch: this.epoch,
        version: this.version,
        client: proxy,
        signal: proxy.mountSignal,
        reserveMemory: reserve,
      })
      const handle = makeHandle(modInstance)
      this.emitDiag({ type: 'mount', mountId: handle.mountId, moduleId: module.id })
      void handle.done.then((report) => this.emitDiag({ type: 'unmount', report }))
      return handle
    } catch (err) {
      await proxy.unmount('mountFailed')
      throw err
    }
  }

  attachHandoffDriver(driver: Tier2HandoffDriver): void {
    this.handoffDriver = driver
  }

  async hydrate(options: HydrateOptions = {}): Promise<HydrationHandle> {
    if (!this.handoffDriver) {
      throw new ProtocolCapabilityError('Tier 2 HandoffDriver not attached', {
        botId: this.botId,
        epoch: this.epoch,
      })
    }
    return (await this.handoffDriver.hydrate(options)) as HydrationHandle
  }

  async dehydrate(options?: { timeoutMs?: number; reason?: unknown }): Promise<void> {
    if (!this.handoffDriver) return
    await this.handoffDriver.dehydrate(options)
  }

  async disconnect(reason: unknown = 'disconnect'): Promise<void> {
    if (this.disconnectPromise) return this.disconnectPromise
    this.disconnectPromise = (async () => {
      if (this.lifecycle !== 'DISCONNECTED') {
        this.setLifecycle('DISCONNECTING', reason)
      }
      this.arbiter.markDisconnected()
      if (this.handoffDriver) {
        await this.handoffDriver.handlePhysicalDisconnect(reason).catch(() => {})
      }
      await this.scopeManager.teardownAll('disconnected')
      this.controlPlane.dispose()
      this.chatService.dispose()
      await this.recorder.dispose().catch(() => {})
      await this.supervisor.disconnect(typeof reason === 'string' ? reason : 'disconnect')
      this.proxyLease?.release()
      await this.baseReservation.release()
      if (this.lifecycle !== 'DISCONNECTED') {
        this.setLifecycle('DISCONNECTED', reason)
        this.emitDiag({ type: 'disconnected', reason, errors: [...this.errors] })
      }
    })()
    return this.disconnectPromise
  }

  private handleRecorderError(err: unknown): void {
    const opErr =
      err instanceof OperationalError
        ? err
        : new OperationalError(String(err), { code: 'RECORDER_ERROR', botId: this.botId, cause: err })
    this.errors.push(opErr)
    this.emitDiag({ type: 'error', error: opErr, fatal: true })
    void this.disconnect('recorderOverflow')
  }

  private async handlePhysicalEnd(reason: string): Promise<void> {
    if (this.lifecycle === 'DISCONNECTED' || this.disconnectPromise) return
    await this.disconnect(reason)
  }

  private emitDiag(event: LiteBotEvent): void {
    const set = this.eventListeners.get(event.type)
    if (!set) return
    for (const fn of [...set]) {
      try {
        fn(event)
      } catch {
        // Error-isolated diagnostics dispatcher never unwinds NMP packet parsing
      }
    }
  }
}

export async function createLiteBot(
  options: ConnectOptions,
  ledger?: MemoryLedger,
): Promise<LiteBot> {
  return LiteBotImpl.connect(options, ledger)
}
