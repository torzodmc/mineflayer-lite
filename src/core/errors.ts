import type { EpochId, RemoteDisposition, TaskPhase, WireData, WireError } from './types.js'

export interface OperationalErrorOptions {
  readonly code: string
  readonly botId?: string
  readonly taskId?: string
  readonly epoch?: EpochId
  readonly mountId?: string
  readonly phase?: TaskPhase
  readonly retryable?: boolean
  readonly remoteDisposition?: RemoteDisposition
  readonly details?: WireData
  readonly cause?: unknown
}

export class OperationalError extends Error {
  readonly code: string
  readonly botId?: string
  readonly taskId?: string
  readonly epoch?: EpochId
  readonly mountId?: string
  readonly phase?: TaskPhase
  readonly retryable: boolean
  readonly remoteDisposition: RemoteDisposition
  readonly details?: WireData

  constructor(message: string, opts: OperationalErrorOptions) {
    super(redactSecrets(message), opts.cause !== undefined ? { cause: opts.cause } : undefined)
    this.name = new.target.name
    this.code = opts.code
    this.botId = opts.botId
    this.taskId = opts.taskId
    this.epoch = opts.epoch
    this.mountId = opts.mountId
    this.phase = opts.phase
    this.retryable = opts.retryable ?? false
    this.remoteDisposition = opts.remoteDisposition ?? 'not-submitted'
    this.details = opts.details
  }
}

export type ScopeErrorCode =
  | 'SCOPE_UNMOUNTED'
  | 'SCOPE_PAUSED'
  | 'SCOPE_STATE'
  | 'DISCONNECTED'
  | 'LEASE_REVOKED'
  | 'SHARED_MUTATION'
  | 'PROTOCOL_CAPABILITY'

export class ScopeError extends OperationalError {
  declare readonly code: ScopeErrorCode
  constructor(message: string, opts: Omit<OperationalErrorOptions, 'code'> & { code: ScopeErrorCode }) {
    super(message, opts)
  }
}

export class ScopeUnmountedError extends ScopeError {
  constructor(message = 'Scope is unmounted', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'SCOPE_UNMOUNTED', retryable: false })
  }
}

export class ScopePausedError extends ScopeError {
  constructor(message = 'Scope is paused', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'SCOPE_PAUSED', retryable: false })
  }
}

export class ScopeStateError extends ScopeError {
  constructor(message = 'Invalid scope state for operation', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'SCOPE_STATE', retryable: false })
  }
}

export class LeaseRevokedError extends ScopeError {
  constructor(message = 'Application lease revoked', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'LEASE_REVOKED', retryable: false })
  }
}

export class DisconnectedError extends ScopeError {
  constructor(message = 'Physical session disconnected', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'DISCONNECTED', retryable: false })
  }
}

export class SharedMutationError extends ScopeError {
  constructor(message = 'Shared client mutation forbidden', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'SHARED_MUTATION', retryable: false })
  }
}

export class ProtocolCapabilityError extends ScopeError {
  constructor(message = 'Protocol capability not permitted or unsupported', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'PROTOCOL_CAPABILITY', retryable: false })
  }
}

export class ConnectError extends OperationalError {
  constructor(message: string, opts: Omit<OperationalErrorOptions, 'code'> & { code?: string } = {}) {
    super(message, { ...opts, code: opts.code ?? 'CONNECT_ERROR', retryable: opts.retryable ?? true })
  }
}

export class UnsupportedVersionError extends OperationalError {
  constructor(version: string, opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(`Unsupported Minecraft version: ${version}`, { ...opts, code: 'UNSUPPORTED_VERSION', retryable: false })
  }
}

export class QueueFullError extends OperationalError {
  constructor(message = 'Task queue is full', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'QUEUE_FULL', retryable: true })
  }
}

export class AdmissionQueueFullError extends OperationalError {
  constructor(message = 'Admission waiter queue is full', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'ADMISSION_QUEUE_FULL', retryable: true })
  }
}

export class MemoryBudgetError extends OperationalError {
  constructor(message = 'Memory budget exceeded', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'MEMORY_BUDGET_EXCEEDED', retryable: true })
  }
}

export class PayloadBudgetError extends OperationalError {
  constructor(message = 'Payload size or structure exceeds configured budget', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'PAYLOAD_BUDGET_EXCEEDED', retryable: false })
  }
}

export class HydrationError extends OperationalError {
  constructor(message: string, opts: Omit<OperationalErrorOptions, 'code'> & { code?: string } = {}) {
    super(message, { ...opts, code: opts.code ?? 'HYDRATION_ERROR', retryable: false })
  }
}

export class SchemaMismatchError extends OperationalError {
  constructor(message: string, opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'SCHEMA_MISMATCH', retryable: false })
  }
}

export class WorkerError extends OperationalError {
  constructor(message: string, opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'WORKER_ERROR', retryable: false })
  }
}

export class WorkerTerminatedError extends OperationalError {
  constructor(message = 'Worker isolate terminated', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, {
      ...opts,
      code: 'WORKER_TERMINATED',
      retryable: false,
      remoteDisposition: opts.remoteDisposition ?? 'unknown',
    })
  }
}

export class TaskTimeoutError extends OperationalError {
  constructor(message = 'Task timed out', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, {
      ...opts,
      code: 'TASK_TIMEOUT',
      retryable: false,
      remoteDisposition: opts.remoteDisposition ?? 'unknown',
    })
  }
}

export class TaskCancelledError extends OperationalError {
  constructor(message = 'Task cancelled', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, {
      ...opts,
      code: 'TASK_CANCELLED',
      retryable: false,
      remoteDisposition: opts.remoteDisposition ?? 'not-submitted',
    })
  }
}

export class RemoteOutcomeUnknownError extends OperationalError {
  constructor(message = 'Remote outcome unknown after acceptance', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'REMOTE_OUTCOME_UNKNOWN', retryable: false, remoteDisposition: 'unknown' })
  }
}

export class UnsupportedClickModeError extends OperationalError {
  constructor(mode: number, opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(`Unsupported Tier 1 chest click mode: ${mode}`, { ...opts, code: 'UNSUPPORTED_CLICK_MODE', retryable: false })
  }
}

export class MissingHashAdapterError extends OperationalError {
  constructor(message = 'Verified HashedSlot CRC32C adapter required for 1.21.5+ component-bearing clicks', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'MISSING_HASH_ADAPTER', retryable: false })
  }
}

export class PluginBootstrapError extends OperationalError {
  constructor(message: string, opts: Omit<OperationalErrorOptions, 'code'> & { code?: string } = {}) {
    super(message, { ...opts, code: opts.code ?? 'PLUGIN_BOOTSTRAP_ERROR', retryable: false })
  }
}

export class InterceptorTimeoutError extends OperationalError {
  constructor(message = 'Packet interceptor timed out', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'INTERCEPTOR_TIMEOUT', retryable: false })
  }
}

export class InterceptorPredicateError extends OperationalError {
  constructor(message = 'Packet interceptor predicate threw', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'INTERCEPTOR_PREDICATE_ERROR', retryable: false })
  }
}

export class InterceptorStoppedError extends OperationalError {
  constructor(message = 'Packet interceptor stopped', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'INTERCEPTOR_STOPPED', retryable: false })
  }
}

export class SerializationError extends OperationalError {
  constructor(message = 'Value is not structured-cloneable or wire-serializable', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'SERIALIZATION_ERROR', retryable: false })
  }
}

export class RateLimitError extends OperationalError {
  constructor(
    message = 'Outbound packet rate limit exceeded',
    opts: Omit<OperationalErrorOptions, 'code'> & {
      details?: { packetName: string; retryAfterMs: number; bucket: string }
    } = {},
  ) {
    super(message, { ...opts, code: 'RATE_LIMITED', retryable: true })
  }
}

export class ManifestCorruptionError extends OperationalError {
  constructor(message = 'Corrupt or tampered archive/manifest', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'MANIFEST_CORRUPTION', retryable: false })
  }
}

export class ProxyPoolExhaustedError extends OperationalError {
  constructor(message = 'All configured proxies in ProxyPool are exhausted or unhealthy', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'PROXY_POOL_EXHAUSTED', retryable: true })
  }
}

export class VaultError extends OperationalError {
  constructor(message = 'Encrypted token vault error', opts: Omit<OperationalErrorOptions, 'code'> = {}) {
    super(message, { ...opts, code: 'VAULT_ERROR', retryable: false })
  }
}

const SECRET_PATTERNS: readonly [RegExp, string][] = [
  [/([a-z][a-z0-9+.-]*:\/\/[^:\s/@]+:)([^@\s/]+)(@)/gi, '$1[REDACTED]$3'],
  [/(Proxy-Authorization:\s*Basic\s+)([A-Za-z0-9+/=]+)/gi, '$1[REDACTED]'],
  [/(Authorization:\s*Bearer\s+)([^\s]+)/gi, '$1[REDACTED]'],
  [/(password["'=:\s]+)([^\s,"'}]+)/gi, '$1[REDACTED]'],
]

export function redactSecrets(input: string): string {
  let out = input
  for (const [pattern, replacement] of SECRET_PATTERNS) {
    out = out.replace(pattern, replacement)
  }
  return out
}

export function serializeWireError(
  err: unknown,
  opts: { includeStack?: boolean; maxDepth?: number } = {},
): WireError {
  const maxDepth = opts.maxDepth ?? 4
  const includeStack = opts.includeStack ?? false

  function walk(val: unknown, depth: number): WireError {
    if (val instanceof OperationalError) {
      return {
        name: val.name,
        message: redactSecrets(val.message),
        code: val.code,
        retryable: val.retryable,
        remoteDisposition: val.remoteDisposition,
        ...(includeStack && val.stack ? { stack: redactSecrets(val.stack) } : {}),
        ...(val.details !== undefined ? { details: val.details } : {}),
        ...(depth < maxDepth && val.cause !== undefined ? { cause: walk(val.cause, depth + 1) } : {}),
      }
    }
    if (val instanceof Error) {
      const maybeCode = (val as unknown as { code?: unknown }).code
      const code = typeof maybeCode === 'string' ? maybeCode : undefined
      return {
        name: val.name || 'Error',
        message: redactSecrets(val.message || ''),
        ...(code ? { code } : {}),
        ...(includeStack && val.stack ? { stack: redactSecrets(val.stack) } : {}),
        ...(depth < maxDepth && val.cause !== undefined ? { cause: walk(val.cause, depth + 1) } : {}),
      }
    }
    return {
      name: 'Error',
      message: redactSecrets(String(val)),
    }
  }

  return walk(err, 0)
}
