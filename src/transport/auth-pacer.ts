import { TaskCancelledError } from '../core/errors.js'

export interface AuthPacerOptions {
  readonly maxConcurrent?: number
  readonly minSpacingMs?: number
  readonly jitterMs?: number
  readonly rng?: () => number
}

interface QueuedAuthJob {
  readonly accountKey: string
  readonly start: () => void
  readonly abort: () => void
  readonly cleanupAbort?: () => void
}

/**
 * Fleet-wide auth refresh pacer preventing Microsoft/Xbox/Mojang HTTP 429 bursts
 * by enforcing a global concurrency cap plus minimum start spacing and jitter.
 */
export class GlobalAuthPacer {
  private readonly maxConcurrent: number
  private readonly minSpacingMs: number
  private readonly jitterMs: number
  private readonly rng: () => number

  private active = 0
  private nextAllowedStartMs = 0
  private readonly queue: QueuedAuthJob[] = []
  private pumpTimer: NodeJS.Timeout | null = null

  constructor(options: AuthPacerOptions = {}) {
    this.maxConcurrent = Math.max(1, options.maxConcurrent ?? 2)
    this.minSpacingMs = Math.max(0, options.minSpacingMs ?? 250)
    this.jitterMs = Math.max(0, options.jitterMs ?? 0)
    this.rng = options.rng ?? Math.random
  }

  get activeCount(): number {
    return this.active
  }

  get queuedCount(): number {
    return this.queue.length
  }

  schedule<T>(accountKey: string, fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) {
      return Promise.reject(new TaskCancelledError(`Auth pacer aborted for '${accountKey}'`))
    }

    return new Promise<T>((resolve, reject) => {
      let settled = false
      const job: QueuedAuthJob = {
        accountKey,
        start: () => {
          if (settled) return
          job.cleanupAbort?.()
          this.active++
          Promise.resolve()
            .then(fn)
            .then(
              (val) => {
                settled = true
                this.active = Math.max(0, this.active - 1)
                this.pump()
                resolve(val)
              },
              (err) => {
                settled = true
                this.active = Math.max(0, this.active - 1)
                this.pump()
                reject(err)
              },
            )
        },
        abort: () => {
          if (settled) return
          settled = true
          const idx = this.queue.indexOf(job)
          if (idx >= 0) this.queue.splice(idx, 1)
          job.cleanupAbort?.()
          reject(new TaskCancelledError(`Auth pacer aborted while queued for '${accountKey}'`))
        },
      }

      if (signal) {
        const onAbort = () => job.abort()
        signal.addEventListener('abort', onAbort, { once: true })
        ;(job as { cleanupAbort?: () => void }).cleanupAbort = () => signal.removeEventListener('abort', onAbort)
      }

      this.queue.push(job)
      this.pump()
    })
  }

  private pump(): void {
    if (this.pumpTimer !== null) return
    while (this.active < this.maxConcurrent && this.queue.length > 0) {
      const now = performance.now()
      const waitMs = this.nextAllowedStartMs - now
      if (waitMs > 0) {
        this.pumpTimer = setTimeout(() => {
          this.pumpTimer = null
          this.pump()
        }, Math.ceil(waitMs))
        this.pumpTimer.unref?.()
        return
      }
      const next = this.queue.shift()!
      const extraJitter = this.jitterMs > 0 ? Math.round(this.rng() * this.jitterMs) : 0
      this.nextAllowedStartMs = performance.now() + this.minSpacingMs + extraJitter
      next.start()
    }
  }
}
