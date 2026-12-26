import {
  InterceptorPredicateError,
  InterceptorStoppedError,
  InterceptorTimeoutError,
} from '../../core/errors.js'
import { cloneExactView } from '../../core/buffer-ownership.js'
import type { EpochId, ProtocolState, Tier1Module } from '../../core/types.js'

export interface RawPacketFrame {
  readonly epoch: EpochId
  readonly sequence: bigint
  readonly state: ProtocolState
  readonly name: string
  readonly params: unknown
  readonly metadata: Readonly<Record<string, unknown>>
  readonly body?: Uint8Array
}

export interface InterceptOptions {
  readonly names?: readonly string[]
  readonly states?: readonly ProtocolState[]
  readonly predicate?: (frame: RawPacketFrame) => boolean
  readonly includeBody?: boolean
  readonly maxBodyBytes?: number
  readonly timeoutMs?: number
  readonly signal?: AbortSignal
  readonly autoUnmount?: boolean
  readonly sharedReadOnly?: boolean
  readonly onFrame?: (frame: RawPacketFrame) => void
}

export interface InterceptorHandle {
  readonly matched: Promise<RawPacketFrame>
  stop(reason?: unknown): void
}

/**
 * Read-only scoped packet observer (`research/06 §6`).
 * Copies raw bodies safely under explicit memory reservation and settles every promise cleanly.
 */
export function createInterceptorModule(options: InterceptOptions = {}): Tier1Module<InterceptorHandle> {
  const nameFilter = options.names ? new Set(options.names) : null
  const stateFilter = options.states ? new Set(options.states) : null
  const includeBody = options.includeBody ?? false
  const maxBodyBytes = options.maxBodyBytes ?? 2 * 1024 * 1024
  const autoUnmount = options.autoUnmount ?? true

  return {
    id: 'interceptor',
    capabilities: ['interceptor:read'],
    defaultCoexistence: options.sharedReadOnly ? 'read-only' : 'suspend',
    create(ctx) {
      const bodyReservation = includeBody ? ctx.reserveMemory({ externalBytes: maxBodyBytes }) : null
      let settled = false
      let seq = 0n
      let timeoutHandle: NodeJS.Timeout | null = null

      let resolveMatch!: (frame: RawPacketFrame) => void
      let rejectMatch!: (err: Error) => void
      const matched = new Promise<RawPacketFrame>((resolve, reject) => {
        resolveMatch = resolve
        rejectMatch = reject
      })
      // Prevent process-level unhandledRejection if caller only uses onFrame
      matched.catch(() => {})

      const cleanup = (err?: Error, matchedFrame?: RawPacketFrame) => {
        if (settled) return
        settled = true
        if (timeoutHandle !== null) {
          ctx.client.clearTimeout(timeoutHandle)
          timeoutHandle = null
        }
        ctx.client.removeAllListeners()
        if (bodyReservation) void bodyReservation.release()
        if (matchedFrame) {
          resolveMatch(matchedFrame)
        } else {
          rejectMatch(err ?? new InterceptorStoppedError('Interceptor stopped', { epoch: ctx.epoch }))
        }
        if (autoUnmount) {
          void ctx.client.end('interceptor-settled').catch(() => {})
        }
      }

      if (options.timeoutMs !== undefined && options.timeoutMs > 0) {
        timeoutHandle = ctx.client.setTimeout(() => {
          cleanup(
            new InterceptorTimeoutError(`Interceptor timed out after ${options.timeoutMs}ms`, {
              epoch: ctx.epoch,
            }),
          )
        }, options.timeoutMs)
      }

      options.signal?.addEventListener(
        'abort',
        () => cleanup(new InterceptorStoppedError('Interceptor aborted by caller signal', { epoch: ctx.epoch })),
        { once: true },
      )
      ctx.signal.addEventListener(
        'abort',
        () => cleanup(new InterceptorStoppedError('Interceptor scope unmounted', { epoch: ctx.epoch })),
        { once: true },
      )

      ctx.client.on('packet', (params: unknown, metadata: unknown, buffer: unknown) => {
        if (settled) return
        const meta = (metadata ?? {}) as { name?: string; state?: ProtocolState }
        const name = meta.name ?? 'unknown'
        const state = meta.state ?? 'play'
        if (nameFilter && !nameFilter.has(name)) return
        if (stateFilter && !stateFilter.has(state)) return

        let body: Uint8Array | undefined
        if (includeBody && buffer instanceof Uint8Array) {
          // Always copy exact bytes so interceptor cannot alias/mutate recorder buffers
          body = cloneExactView(buffer.subarray(0, Math.min(buffer.byteLength, maxBodyBytes)))
        }

        const frame: RawPacketFrame = Object.freeze({
          epoch: ctx.epoch,
          sequence: ++seq,
          state,
          name,
          params,
          metadata: Object.freeze({ ...meta }),
          body,
        })

        options.onFrame?.(frame)

        if (options.predicate) {
          let hit = false
          try {
            hit = options.predicate(frame)
          } catch (predErr) {
            cleanup(
              new InterceptorPredicateError('Interceptor predicate threw', {
                epoch: ctx.epoch,
                cause: predErr,
              }),
            )
            return
          }
          if (hit) {
            cleanup(undefined, frame)
          }
        }
      })

      return {
        matched,
        stop(reason?: unknown) {
          cleanup(
            new InterceptorStoppedError(
              reason !== undefined ? `Interceptor stopped: ${String(reason)}` : 'Interceptor stopped',
              { epoch: ctx.epoch },
            ),
          )
        },
      }
    },
  }
}
