import { Worker, type ResourceLimits } from 'node:worker_threads'
import { fileURLToPath } from 'node:url'
import { SerializationError } from '../core/errors.js'

export type LaunchMode = 'compiled' | 'tsx-dev' | 'ts-node-dev'

export interface WorkerLaunchSpec {
  readonly mode: LaunchMode
  readonly entryUrl: URL
  readonly execArgv: readonly string[]
  readonly resourceLimits?: ResourceLimits
}

const FORBIDDEN_EXEC_ARGV_PREFIXES = [
  '--expose-gc',
  '--inspect',
  '--inspect-brk',
  '--prof',
  '--cpu-prof',
  '--heap-prof',
]

const SENSITIVE_ENV_PATTERN = /(SECRET|TOKEN|PASS|PASSWORD|KEY|COOKIE|AUTH|PROXY|CREDENTIAL)/i
const FORBIDDEN_ENV_KEYS = new Set([
  'NODE_OPTIONS',
  'NODE_EXTRA_CA_CERTS',
  'NODE_PATH',
  'LD_PRELOAD',
  'DYLD_INSERT_LIBRARIES',
])

/**
 * Explicitly builds a deterministic WorkerLaunchSpec (`research/08 §4.1`).
 * Never auto-detects tsx/ts-node from parent `process.execArgv` and never inherits `--expose-gc`.
 */
export function createWorkerLaunchSpec(
  mode: LaunchMode,
  opts: {
    entryUrl?: URL
    resourceLimits?: ResourceLimits
    enableSourceMaps?: boolean
  } = {},
): WorkerLaunchSpec {
  let entryUrl: URL
  let execArgv: string[]

  if (mode === 'compiled') {
    entryUrl = opts.entryUrl ?? new URL('./worker-entry.js', import.meta.url)
    execArgv = opts.enableSourceMaps ? ['--enable-source-maps'] : []
  } else if (mode === 'tsx-dev') {
    entryUrl = opts.entryUrl ?? new URL('./worker-entry.ts', import.meta.url)
    execArgv = ['--import', 'tsx']
  } else {
    entryUrl = opts.entryUrl ?? new URL('./worker-entry.ts', import.meta.url)
    execArgv = ['--loader', 'ts-node/esm']
  }

  for (const arg of execArgv) {
    if (FORBIDDEN_EXEC_ARGV_PREFIXES.some((p) => arg === p || arg.startsWith(`${p}=`))) {
      throw new SerializationError(`Forbidden Worker execArgv flag: ${arg}`)
    }
  }

  return Object.freeze({
    mode,
    entryUrl,
    execArgv: Object.freeze(execArgv),
    resourceLimits: opts.resourceLimits,
  })
}

/**
 * Strips `NODE_OPTIONS`, preload hooks, and credential/secret-bearing env keys before spawning a Worker.
 */
export function sanitizeWorkerEnv(env: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const clean: Record<string, string> = {}
  for (const [key, val] of Object.entries(env)) {
    if (val === undefined) continue
    if (FORBIDDEN_ENV_KEYS.has(key.toUpperCase())) continue
    if (SENSITIVE_ENV_PATTERN.test(key)) continue
    clean[key] = val
  }
  return clean
}

/**
 * Validates that `workerData` is strictly structured-cloneable (rejects functions, sockets, AbortSignals)
 * BEFORE spawning a Worker isolate.
 */
export function assertCloneablePayload(value: unknown, label = 'workerData'): void {
  const seen = new WeakSet<object>()
  const walk = (v: unknown, path: string): void => {
    if (v === null || v === undefined) return
    const t = typeof v
    if (t === 'string' || t === 'number' || t === 'boolean' || t === 'bigint') return
    if (t === 'function' || t === 'symbol') {
      throw new SerializationError(`Uncloneable ${t} in ${label} at ${path}`)
    }
    if (t === 'object') {
      const obj = v as object
      if (obj instanceof AbortSignal || obj instanceof AbortController) {
        throw new SerializationError(`AbortSignal/AbortController cannot cross MessagePort in ${label} at ${path}`)
      }
      if (
        obj instanceof Uint8Array ||
        obj instanceof ArrayBuffer ||
        obj instanceof SharedArrayBuffer ||
        obj instanceof Date ||
        obj instanceof RegExp ||
        obj instanceof URL
      ) {
        return
      }
      if (seen.has(obj)) return
      seen.add(obj)
      if (Array.isArray(obj)) {
        for (let i = 0; i < obj.length; i++) walk(obj[i], `${path}[${i}]`)
        return
      }
      if (obj instanceof Map) {
        for (const [mk, mv] of obj.entries()) {
          walk(mk, `${path}.mapKey`)
          walk(mv, `${path}.mapVal`)
        }
        return
      }
      if (obj instanceof Set) {
        for (const sv of obj.values()) walk(sv, `${path}.setVal`)
        return
      }
      // Reject EventEmitters, Streams, Sockets, etc. (non-plain objects with internal handles)
      const proto = Object.getPrototypeOf(obj)
      if (proto !== Object.prototype && proto !== null) {
        const ctorName = (proto as { constructor?: { name?: string } })?.constructor?.name ?? 'Object'
        if (ctorName !== 'MessagePort') {
          throw new SerializationError(`Uncloneable host instance (${ctorName}) in ${label} at ${path}`)
        }
        return
      }
      for (const [k, val] of Object.entries(obj)) {
        walk(val, `${path}.${k}`)
      }
    }
  }
  walk(value, '$')
}

export function spawnIsolatedWorker(
  spec: WorkerLaunchSpec,
  workerData: Record<string, unknown>,
  transferList?: readonly import('node:worker_threads').Transferable[],
): Worker {
  assertCloneablePayload(workerData, 'workerData')
  const entryPath = spec.entryUrl.protocol === 'file:' ? fileURLToPath(spec.entryUrl) : spec.entryUrl
  return new Worker(entryPath, {
    workerData,
    transferList: transferList ? [...transferList] : undefined,
    execArgv: [...spec.execArgv],
    env: sanitizeWorkerEnv(process.env),
    resourceLimits: spec.resourceLimits,
    trackUnmanagedFds: true,
  })
}
