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
import { Tier0ChatService, type ChatSigningContext } from '../tier0/chat-service.js'
import { PassiveStateRecorder } from '../recorder/state-recorder.js'
import type { EntityRecordMode } from '../recorder/entity-store.js'
import type { ChunkStore, ChunkStoreOptions } from '../recorder/types.js'
import { ScopeManager } from '../tier1/scoped-client-proxy.js'
import { createChatModule, type ChatCapability, type LiteChatEvent } from '../tier1/modules/chat.js'
import { createChestModule, type ChestCapability } from '../tier1/modules/chest.js'
import { createRespawnModule, type RespawnCapability } from '../tier1/modules/respawn.js'
import { createActivityModule, type ActivityCapability } from '../tier1/modules/activity.js'
import {
  createInterceptorModule,
  type InterceptorHandle,
  type InterceptOptions,
} from '../tier1/modules/interceptor.js'
import type { SlotHashAdapter } from '../tier1/hashed-slot.js'
import { ConnectionSupervisor } from '../transport/connection-supervisor.js'
import type { SrvRecord } from '../transport/srv-planner.js'

export type LiteBotEvent =
  | { readonly type: 'state'; readonly from: BotLifecycle; readonly to: BotLifecycle; readonly reason?: unknown }
  | { readonly type: 'mount'; readonly mountId: string; readonly moduleId: string }
  | { readonly type: 'unmount'; readonly report: MountReport }
  | { readonly type: 'backpressure'; readonly botId: string; readonly queued: number; readonly queuedBytes: number }
  | { readonly type: 'memoryPressure'; readonly usage: MemoryCost; readonly limits: MemoryCost }
  | { readonly type: 'moduleError'; readonly mountId?: string; readonly error: OperationalError }
  | { readonly type: 'error'; readonly error: OperationalError; readonly fatal: boolean }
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
  readonly recorder: PassiveStateRecorder
  readonly arbiter: WriteArbiter
  readonly controlPlane: Tier0ControlPlane
  readonly chatService: Tier0ChatService
  readonly scopeManager: ScopeManager
  respawn(options?: { signal?: AbortSignal }): Promise<WriteReceipt>
  intercept(options: InterceptOptions): Promise<MountHandle<InterceptorHandle>>
  mount<M>(module: Tier1Module<M>, options?: MountOptions): Promise<MountHandle<M>>
  attachHandoffDriver(driver: Tier2HandoffDriver): void
  hydrate<H = unknown>(options: unknown): Promise<H>
  dehydrate(options?: { timeoutMs?: number; reason?: unknown }): Promise<void>
  disconnect(reason?: unknown): Promise<void>
}

const MODULE_ALLOWED_PACKETS: Record<string, ReadonlySet<string>> = {
  chat: new Set(['chat_message', 'chat_command', 'chat_command_signed']),
  chest: new Set(['window_click', 'close_window']),
  respawn: new Set(['client_command']),
  activity: new Set(['look', 'arm_animation', 'entity_action', 'player_input']),
  interceptor: new Set(),
}

export class LiteBotImpl implements LiteBot {
  readonly botId: string
  readonly epoch: EpochId
  readonly version: string
  readonly client: ScopedClientProxy
  readonly recorder: PassiveStateRecorder
  readonly arbiter: WriteArbiter
  readonly controlPlane: Tier0ControlPlane
  readonly chatService: Tier0ChatService
  readonly scopeManager: ScopeManager

  private readonly rawClient: LiteNmpClientInstance
  private readonly supervisor: ConnectionSupervisor
  private readonly ledger: MemoryLedger
  private readonly baseReservation: ReturnType<MemoryLedger['reserve']>
  private readonly eventListeners = new Map<LiteBotEvent['type'], Set<(ev: LiteBotEvent) => void>>()
  private readonly errors: OperationalError[] = []

  private lifecycle: BotLifecycle = 'IDLE_TIER1'
  private chatHandle!: MountHandle<ChatCapability>
  private chestHandle!: MountHandle<ChestCapability>
  private respawnHandle!: MountHandle<RespawnCapability>
  private activityHandle!: MountHandle<ActivityCapability>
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
  }) {
    this.botId = args.botId
    this.epoch = args.epoch
    this.version = args.version
    this.rawClient = args.rawClient
    this.supervisor = args.supervisor
    this.ledger = args.ledger
    this.baseReservation = args.baseReservation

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

    this.recorder = new PassiveStateRecorder({
      epoch: this.epoch,
      username: args.options.username,
      schema: this.rawClient.schemaIdentity,
      entityMode: args.options.entityMode ?? 'players-only',
      enableCompactAll: args.options.enableCompactAll,
      chunkStore: args.options.chunkStore,
      chunkOptions: args.options.chunkOptions,
      memoryLedger: this.ledger,
      botId: this.botId,
    })

    this.arbiter = new WriteArbiter({
      epoch: this.epoch,
      sink: this.rawClient,
      onAccepted: (entry) => this.recorder.recordOutboundAccepted(entry),
    })

    this.controlPlane = new Tier0ControlPlane({
      version: this.version,
      resourcePackPolicy: args.options.resourcePackPolicy,
      cookieStore: this.supervisor.cookieStore,
      tickIntervalMs: args.options.tickIntervalMs,
    })
    this.controlPlane.attach(this.rawClient, (name, params) => {
      this.arbiter.submitReserved(name, params, this.rawClient.currentSeq)
    })

    this.chatService = new Tier0ChatService({
      epoch: this.epoch,
      version: this.version,
      arbiter: this.arbiter,
      signingContext: args.options.signingContext,
    })
    this.chatService.attach(this.rawClient)

    this.scopeManager = new ScopeManager({
      rawClient: this.rawClient,
      arbiter: this.arbiter,
      ledger: this.ledger,
      botId: this.botId,
      epoch: this.epoch,
      getProtocolState: () => this.rawClient.state,
      getCurrentSeq: () => this.rawClient.currentSeq,
      onModuleError: (mountId, err) => {
        const opErr =
          err instanceof OperationalError
            ? err
            : new OperationalError(err.message, { code: 'MODULE_ERROR', botId: this.botId, mountId, cause: err })
        this.errors.push(opErr)
        this.emitDiag({ type: 'moduleError', mountId, error: opErr })
      },
    })

    const rootHandle = this.scopeManager.createRootScope()
    this.client = rootHandle.module

    this.rawClient.on('login', (p: { entityId?: number }) => {
      if (typeof p?.entityId === 'number') this.selfEntityId = p.entityId
    })

    this.rawClient.on('tier0:record', (rec: Tier0Record) => {
      try {
        if (rec.kind === 'PACKET') {
          this.recorder.recordInbound(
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
          this.recorder.recordStateTransition(rec.from, rec.to, rec.seq)
        } else if (rec.kind === 'LIFECYCLE') {
          this.recorder.recordLifecycle(rec.event, rec.seq)
        }
      } catch (err) {
        const opErr =
          err instanceof OperationalError
            ? err
            : new OperationalError(String(err), { code: 'RECORDER_ERROR', botId: this.botId, cause: err })
        this.errors.push(opErr)
        this.emitDiag({ type: 'error', error: opErr, fatal: true })
        void this.disconnect('recorderOverflow')
      }
    })

    this.rawClient.on('end', (reason?: string) => {
      void this.handlePhysicalEnd(reason ?? 'socketClosed')
    })

    this.rawClient.on('error', (err: Error) => {
      const opErr = new OperationalError(err.message, { code: 'NMP_ERROR', botId: this.botId, cause: err })
      this.errors.push(opErr)
      this.emitDiag({ type: 'error', error: opErr, fatal: false })
    })
  }

  static async connect(options: ConnectOptions, ledger: MemoryLedger = new MemoryLedger()): Promise<LiteBotImpl> {
    const botId = options.botId ?? `bot-${randomUUID().slice(0, 8)}`
    // Reserve base Tier 0 footprint before creating socket (research/06 §10.2)
    const baseReservation = ledger.reserve(botId, { modelBytes: 1024 * 1024, journalBytes: 256 * 1024 })
    const supervisor = new ConnectionSupervisor({
      host: options.host,
      port: options.port,
      username: options.username,
      version: options.version,
      auth: options.auth,
      accountKey: options.accountKey,
      baseProfilesDir: options.baseProfilesDir,
      proxyUri: options.proxyUri,
      directFallbackPolicy: options.directFallbackPolicy,
      allowSrv: options.allowSrv,
      resolveSrv: options.resolveSrv,
      connectTimeoutMs: options.timeoutMs,
    })

    try {
      const session = await supervisor.connect(options.signal)
      const bot = new LiteBotImpl({
        botId,
        epoch: session.epoch,
        version: options.version,
        rawClient: session.client,
        supervisor,
        ledger,
        baseReservation,
        options,
      })

      bot.chatHandle = await bot.mount(
        createChatModule({
          mode: 'delegate',
          chatService: bot.chatService,
          getCurrentSeq: () => bot.rawClient.currentSeq,
          onMessage: options.onChat,
        }),
      )
      bot.chestHandle = await bot.mount(createChestModule({ hashAdapter: options.hashAdapter }))
      bot.respawnHandle = await bot.mount(createRespawnModule({ auto: options.autoRespawn ?? true }))
      bot.activityHandle = await bot.mount(
        createActivityModule({
          getAuthoritativePose: () => bot.controlPlane.getAuthoritativePose(),
          getSelfEntityId: () => bot.selfEntityId,
        }),
      )

      return bot
    } catch (err) {
      await supervisor.disconnect('connectFailed')
      await baseReservation.release()
      throw err
    }
  }

  get state(): BotLifecycle {
    return this.lifecycle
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

  setLifecycle(next: BotLifecycle, reason?: unknown): void {
    const prev = this.lifecycle
    if (prev === next) return
    this.lifecycle = next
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

  async hydrate<H = unknown>(options: unknown): Promise<H> {
    if (!this.handoffDriver) {
      throw new ProtocolCapabilityError('Tier 2 HandoffDriver not attached', {
        botId: this.botId,
        epoch: this.epoch,
      })
    }
    return (await this.handoffDriver.hydrate(options)) as H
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
      await this.supervisor.disconnect(typeof reason === 'string' ? reason : 'disconnect')
      await this.baseReservation.release()
      if (this.lifecycle !== 'DISCONNECTED') {
        this.setLifecycle('DISCONNECTED', reason)
        this.emitDiag({ type: 'disconnected', reason, errors: [...this.errors] })
      }
    })()
    return this.disconnectPromise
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
