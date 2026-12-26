import { ProtocolCapabilityError, SerializationError } from '../core/errors.js'
import type { EpochId, ProtocolState, Seq, WireError } from '../core/types.js'
import type { PluginSpec } from './plugin-loader.js'
import type { SabRingDescriptor } from './sab-ring.js'
export type { SabRingDescriptor }

export type ParentToWorkerKind =
  | 'HELLO'
  | 'SNAPSHOT_BEGIN'
  | 'PACKET'
  | 'PACKET_END'
  | 'SAB_NOTIFY'
  | 'STATE'
  | 'LIFECYCLE'
  | 'SNAPSHOT_END'
  | 'COMMIT'
  | 'REVOKE'
  | 'DISPOSITION'
  | 'CHAT_RPC_RESULT'
  | 'TASK_RUN'
  | 'TASK_CANCEL'
  | 'MAIN_RESPONSE'
  | 'MAIN_ERROR'
  | 'MAIN_PROGRESS'
  | 'CREDITS'
  | 'DISPOSE'

export type WorkerToParentKind =
  | 'BOOTSTRAPPED'
  | 'APPLIED'
  | 'READY'
  | 'WRITE'
  | 'CHAT_RPC'
  | 'QUIESCED'
  | 'HEARTBEAT'
  | 'ERROR'
  | 'TASK_PROGRESS'
  | 'TASK_RESULT'
  | 'TASK_ERROR'
  | 'TASK_CANCELLED'
  | 'TASK_CANCEL_ACK'
  | 'MAIN_REQUEST'
  | 'CREDITS'

export type BridgeMessageKind = ParentToWorkerKind | WorkerToParentKind

export interface BridgeEnvelope<K extends BridgeMessageKind = BridgeMessageKind, P = unknown> {
  readonly v: 1
  readonly epoch: EpochId
  readonly generation: bigint
  readonly seq: bigint
  readonly state: ProtocolState
  readonly type: K
  readonly payload: P
}

export interface HelloPayload {
  readonly version: string
  readonly protocolVersion: number
  readonly username: string
  readonly uuid: string
  readonly plugins: readonly PluginSpec[]
  readonly trustedRoots: readonly string[]
  readonly dedicatedIsolate: boolean
  readonly requiredScopes?: Readonly<Record<string, boolean>>
  readonly protocolLocal?: {
    readonly useItemSequence: number
    readonly effectiveSelectedSlot: number | null
    readonly knownFireworks: readonly number[]
  }
  readonly initialInboundCredits: number
  readonly initialOutboundCredits: number
}

export interface PacketPayload {
  readonly inSeq: Seq
  readonly packetState: ProtocolState
  readonly name: string
  readonly rawBody: Uint8Array
  readonly isSnapshot: boolean
}

export interface PacketEndPayload {
  readonly inSeq: Seq
}

export interface StatePayload {
  readonly from: ProtocolState | undefined
  readonly to: ProtocolState
}

export interface LifecyclePayload {
  readonly event: 'connect' | 'playerJoin' | 'end'
  readonly reason?: string
}

export interface SnapshotBeginPayload {
  readonly boundarySeq: Seq
  readonly expectedRecords: number
  readonly completeness: {
    readonly configuration: boolean
    readonly world: boolean
    readonly entities: boolean
    readonly inventory: boolean
    readonly keyedServerState: boolean
  }
  readonly hasPlayEntity: boolean
  readonly alive: boolean
  readonly localPose?: {
    readonly x: number
    readonly y: number
    readonly z: number
    readonly vx: number
    readonly vy: number
    readonly vz: number
    readonly yawRad: number
    readonly pitchRad: number
    readonly onGround: boolean
    readonly absolute: boolean
  }
  readonly health?: { readonly health: number; readonly food: number; readonly foodSaturation: number }
}

export interface SnapshotEndPayload {
  readonly boundarySeq: Seq
  readonly recordCount: number
}

export interface CommitPayload {
  readonly activeBoundarySeq: Seq
  readonly outboundOrdinal: bigint
  readonly enablePhysics: boolean
}

export interface RevokePayload {
  readonly drainSeq: Seq
  readonly outboundOrdinal: bigint
  readonly reason?: string
}

export interface WritePayload {
  readonly wseq: bigint
  readonly requestId: string
  readonly name: string
  readonly state: ProtocolState
  readonly rawBody: Uint8Array
  readonly afterIn: Seq
  readonly recoverySummary?: Readonly<Record<string, unknown>>
}

export interface DispositionPayload {
  readonly requestId: string
  readonly wseq: bigint
  readonly status: 'accepted' | 'rejected'
  readonly ordinal?: bigint
  readonly reasonCode?: string
}

export interface ChatRpcPayload {
  readonly rpcId: string
  readonly message: string
  readonly isCommand?: boolean
  readonly afterIn: Seq
}

export interface ChatRpcResultPayload {
  readonly rpcId: string
  readonly ok: boolean
  readonly sequence?: bigint
  readonly error?: WireError
}

export interface ReadyPayload {
  readonly appliedSeq: Seq
  readonly mutedWatermark: bigint
  readonly recoveryDigest: string
  readonly spawnCount: number
  readonly entityId: number | null
  readonly alive: boolean
  readonly pluginsLoaded: readonly string[]
}

export interface QuiescedPayload {
  readonly drainSeq: Seq
  readonly wMax: bigint
}

export interface TaskRunPayload {
  readonly taskId: string
  readonly ref: {
    readonly kind: 'module-ref' | 'builtin-workflow'
    readonly fileUrl?: string
    readonly exportName?: string
    readonly integrity?: string
  }
  readonly args: unknown
  readonly allowMainMethods: readonly string[]
  readonly progressCreditWindow: number
}

export interface TaskCancelPayload {
  readonly taskId: string
  readonly reason?: string
}

export interface MainRequestPayload {
  readonly callId: string
  readonly taskId: string
  readonly method: string
  readonly args: readonly unknown[]
}

export interface MainResponsePayload {
  readonly callId: string
  readonly value: unknown
}

export interface MainErrorPayload {
  readonly callId: string
  readonly error: WireError
}

export interface CreditsPayload {
  readonly packets: number
  readonly bytes: number
}

export function createEnvelope<K extends BridgeMessageKind, P>(
  epoch: EpochId,
  generation: bigint,
  seq: bigint,
  state: ProtocolState,
  type: K,
  payload: P,
): BridgeEnvelope<K, P> {
  return { v: 1, epoch, generation, seq, state, type, payload }
}

export function assertValidEnvelope(
  msg: unknown,
  expected: { epoch?: EpochId; generation?: bigint; minSeq?: bigint },
): BridgeEnvelope {
  if (typeof msg !== 'object' || msg === null) {
    throw new SerializationError('Bridge message must be an object')
  }
  const env = msg as Partial<BridgeEnvelope>
  if (env.v !== 1) {
    throw new SerializationError(`Unsupported bridge envelope version: ${String(env.v)}`)
  }
  if (typeof env.epoch !== 'string' || typeof env.generation !== 'bigint' || typeof env.seq !== 'bigint') {
    throw new SerializationError('Bridge envelope missing epoch/generation/seq')
  }
  if (typeof env.type !== 'string' || typeof env.state !== 'string') {
    throw new SerializationError('Bridge envelope missing type/state')
  }
  if (expected.epoch !== undefined && env.epoch !== expected.epoch) {
    throw new ProtocolCapabilityError(`Bridge epoch mismatch: expected ${expected.epoch}, got ${env.epoch}`, {
      epoch: expected.epoch,
    })
  }
  if (expected.generation !== undefined && env.generation !== expected.generation) {
    throw new ProtocolCapabilityError(
      `Bridge generation mismatch: expected ${expected.generation}, got ${env.generation}`,
      { epoch: env.epoch },
    )
  }
  if (expected.minSeq !== undefined && env.seq < expected.minSeq) {
    throw new ProtocolCapabilityError(
      `Bridge out-of-order seq: expected >= ${expected.minSeq}, got ${env.seq}`,
      { epoch: env.epoch },
    )
  }
  return env as BridgeEnvelope
}
