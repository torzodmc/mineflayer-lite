/**
 * Core shared domain types for mineflayer-lite across Tier 0, Recorder, Tier 1, Transport, Tier 2, and BotPool.
 * EpochId is unified as string (JSON-safe across ReplayManifest, BridgeEnvelope, WriteReceipt, MountHandle, LiteBot).
 */

export type EpochId = string
export type Seq = string
export type Phase = 'login' | 'configuration' | 'play'
export type ProtocolState = 'handshaking' | 'status' | 'login' | 'configuration' | 'play'
export type Bytes = Uint8Array
export type EntityId = number
export type WindowId = number
export type DimensionKey = string

export type RemoteDisposition = 'not-submitted' | 'accepted' | 'unknown'

export type BotLifecycle =
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'IDLE_TIER1'
  | 'HYDRATING'
  | 'ACTIVE_TIER2'
  | 'DEHYDRATING'
  | 'RECOVERING_TIER1'
  | 'DISCONNECTING'

export type Coexistence = 'suspend' | 'read-only' | 'unmount'

export type ScopeState = 'MOUNTED' | 'PAUSED' | 'UNMOUNTING' | 'UNMOUNTED'

export interface WriteReceipt {
  readonly epoch: EpochId
  readonly sequence: bigint
  readonly packetName: string
  readonly signed: 'yes' | 'no' | 'unknown'
  readonly remoteDisposition: 'accepted'
}

export interface MemoryCost {
  readonly isolateBytes: number
  readonly modelBytes: number
  readonly queuedBytes: number
  readonly journalBytes: number
  readonly externalBytes: number
}

export interface MemoryBudget {
  readonly poolLimits: MemoryCost
  readonly perBotLimits: MemoryCost
  readonly queueOverflow: 'reject' | 'revoke-worker'
  readonly journalOverflow: 'disconnect-bot'
}

export interface MemoryReservation {
  readonly reservationId: string
  readonly botId: string
  readonly cost: Readonly<Partial<MemoryCost>>
  readonly released: boolean
  release(): Promise<void>
}

export type WireData =
  | null
  | boolean
  | number
  | bigint
  | string
  | Uint8Array
  | readonly WireData[]
  | { readonly [key: string]: WireData }
  | ReadonlyMap<WireData, WireData>

export interface WireError {
  readonly name: string
  readonly message: string
  readonly code?: string
  readonly retryable?: boolean
  readonly remoteDisposition?: RemoteDisposition
  readonly stack?: string
  readonly details?: WireData
  readonly cause?: WireError
}

export type TaskPhase = 'admission' | 'queued' | 'hydrating' | 'running' | 'settled'
export type TaskTerminal = 'SUCCEEDED' | 'FAILED' | 'CANCELLED' | 'UNKNOWN'

export interface CancelReport {
  readonly phase: TaskPhase
  readonly cancelledLocally: boolean
  readonly remoteDisposition: RemoteDisposition
}

export interface MountReport {
  readonly mountId: string
  readonly state: 'UNMOUNTED'
  readonly reason: unknown
  readonly errors: readonly Error[]
  readonly remoteDisposition: RemoteDisposition
}

export type EventKey = string | symbol
export type Listener = (...args: unknown[]) => unknown

export interface ScopedTimerApi {
  setTimeout(fn: Listener, ms?: number, ...args: unknown[]): NodeJS.Timeout
  setInterval(fn: Listener, ms?: number, ...args: unknown[]): NodeJS.Timeout
  setImmediate(fn: Listener, ...args: unknown[]): NodeJS.Immediate
  clearTimeout(handle: NodeJS.Timeout): void
  clearInterval(handle: NodeJS.Timeout): void
  clearImmediate(handle: NodeJS.Immediate): void
}

export interface OutboundCapability {
  write(name: string, params: unknown): Promise<WriteReceipt>
  writeRaw(body: Uint8Array): Promise<WriteReceipt>
  writeChannel(channel: string, params: unknown): Promise<WriteReceipt>
  end(reason?: unknown): Promise<MountReport>
}

export interface ScopedClientProxy extends ScopedTimerApi, OutboundCapability {
  on(event: EventKey, fn: Listener): this
  addListener(event: EventKey, fn: Listener): this
  once(event: EventKey, fn: Listener): this
  prependListener(event: EventKey, fn: Listener): this
  prependOnceListener(event: EventKey, fn: Listener): this
  off(event: EventKey, fn: Listener): this
  removeListener(event: EventKey, fn: Listener): this
  removeAllListeners(event?: EventKey): this
  listeners(event: EventKey): Listener[]
  rawListeners(event: EventKey): Listener[]
  listenerCount(event: EventKey, fn?: Listener): number
  eventNames(): EventKey[]
  readonly state: ScopeState
  readonly activeGeneration: bigint
  readonly signal: AbortSignal
}

export interface MountHandle<M = unknown> {
  readonly module: M
  readonly mountId: string
  readonly epoch: EpochId
  readonly activeGeneration: bigint
  readonly state: ScopeState
  readonly signal: AbortSignal
  readonly done: Promise<MountReport>
  pause(reason?: unknown): Promise<void>
  resume(): Promise<void>
  unmount(reason?: unknown): Promise<MountReport>
}

export type BuiltinModuleId =
  | 'chat'
  | 'chest'
  | 'respawn'
  | 'activity'
  | 'interceptor'
  | 'ui-state'
  | 'radar'
  | 'merchant'
  | 'anvil'
  | 'sign-book'
  | 'micro-auto'

export interface Tier1ModuleContext {
  readonly botId: string
  readonly epoch: EpochId
  readonly version: string
  readonly client: ScopedClientProxy
  readonly signal: AbortSignal
  readonly reserveMemory: (cost: Partial<MemoryCost>) => MemoryReservation
}

export interface Tier1Module<M = unknown> {
  readonly id: BuiltinModuleId | `extension:${string}`
  readonly capabilities: readonly string[]
  readonly defaultCoexistence: Coexistence
  create(context: Tier1ModuleContext): M | Promise<M>
}

export interface MountOptions {
  readonly coexistence?: Coexistence
  readonly signal?: AbortSignal
  readonly timeoutMs?: number
}

export interface EventSubscription {
  off(): void
}
