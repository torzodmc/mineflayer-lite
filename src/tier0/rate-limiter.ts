import { RESERVED_PACKETS } from './write-arbiter.js'

export type PacketRateClass = 'global' | 'chat' | 'window_click' | 'movement' | 'action' | 'custom'

export interface BucketConfig {
  readonly capacity: number
  readonly refillPerSec: number
}

export interface OutboundRateLimitConfig {
  readonly enabled: boolean
  readonly mode: 'reject' | 'drop'
  readonly global: BucketConfig
  readonly classes?: Readonly<Partial<Record<PacketRateClass, BucketConfig>>>
  readonly clock?: () => number
}

export type RateConsumeResult =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly bucket: PacketRateClass; readonly retryAfterMs: number }

export interface RateLimiterStats {
  readonly consumed: number
  readonly rejected: number
  readonly byClass: Readonly<Record<PacketRateClass, number>>
}

interface TokenBucketState {
  readonly capacity: number
  readonly refillPerSec: number
  tokens: number
  lastRefillMs: number
}

/**
 * Outbound token-bucket rate limiter protecting bots from accidental packet floods.
 * Tier 0 liveness/protocol RESERVED_PACKETS ALWAYS bypass rate limiting unconditionally.
 */
export class OutboundRateLimiter {
  readonly config: OutboundRateLimitConfig
  private readonly clock: () => number
  private readonly globalBucket: TokenBucketState
  private readonly classBuckets = new Map<PacketRateClass, TokenBucketState>()
  private consumed = 0
  private rejected = 0
  private readonly byClass: Record<PacketRateClass, number> = {
    global: 0,
    chat: 0,
    window_click: 0,
    movement: 0,
    action: 0,
    custom: 0,
  }

  constructor(config: OutboundRateLimitConfig) {
    this.config = config
    this.clock = config.clock ?? (() => performance.now())
    const now = this.clock()
    this.globalBucket = {
      capacity: Math.max(0, config.global.capacity),
      refillPerSec: Math.max(0, config.global.refillPerSec),
      tokens: Math.max(0, config.global.capacity),
      lastRefillMs: now,
    }
    if (config.classes) {
      for (const [k, cfg] of Object.entries(config.classes)) {
        if (!cfg) continue
        const cls = k as PacketRateClass
        this.classBuckets.set(cls, {
          capacity: Math.max(0, cfg.capacity),
          refillPerSec: Math.max(0, cfg.refillPerSec),
          tokens: Math.max(0, cfg.capacity),
          lastRefillMs: now,
        })
      }
    }
  }

  classify(packetName: string): PacketRateClass {
    if (packetName.startsWith('chat_') || packetName === 'chat') return 'chat'
    if (packetName === 'window_click' || packetName === 'close_window') return 'window_click'
    if (
      packetName === 'position' ||
      packetName === 'position_look' ||
      packetName === 'look' ||
      packetName === 'flying' ||
      packetName === 'vehicle_move'
    ) {
      return 'movement'
    }
    if (
      packetName === 'arm_animation' ||
      packetName === 'use_item' ||
      packetName === 'use_item_on' ||
      packetName === 'block_dig' ||
      packetName === 'block_place' ||
      packetName === 'entity_action' ||
      packetName === 'use_entity'
    ) {
      return 'action'
    }
    return 'custom'
  }

  tryConsume(packetName: string): RateConsumeResult {
    // Defense-in-depth: Tier 0 reserved liveness/protocol packets NEVER get rate-limited
    if (!this.config.enabled || RESERVED_PACKETS.has(packetName)) {
      return { allowed: true }
    }

    const now = this.clock()
    const cls = this.classify(packetName)
    this.refill(this.globalBucket, now)
    const clsBucket = this.classBuckets.get(cls)
    if (clsBucket) this.refill(clsBucket, now)

    // Check class bucket first (atomic: do not deduct from global if class bucket rejects)
    if (clsBucket && clsBucket.tokens < 1) {
      this.rejected++
      return {
        allowed: false,
        bucket: cls,
        retryAfterMs: this.computeRetryAfterMs(clsBucket),
      }
    }

    if (this.globalBucket.tokens < 1) {
      this.rejected++
      return {
        allowed: false,
        bucket: 'global',
        retryAfterMs: this.computeRetryAfterMs(this.globalBucket),
      }
    }

    this.globalBucket.tokens -= 1
    if (clsBucket) clsBucket.tokens -= 1
    this.consumed++
    this.byClass[cls]++
    return { allowed: true }
  }

  getStats(): RateLimiterStats {
    return {
      consumed: this.consumed,
      rejected: this.rejected,
      byClass: { ...this.byClass },
    }
  }

  private refill(bucket: TokenBucketState, now: number): void {
    const elapsedMs = Math.max(0, now - bucket.lastRefillMs)
    if (elapsedMs <= 0) return
    const added = (elapsedMs / 1000) * bucket.refillPerSec
    bucket.tokens = Math.min(bucket.capacity, bucket.tokens + added)
    bucket.lastRefillMs = now
  }

  private computeRetryAfterMs(bucket: TokenBucketState): number {
    const deficit = Math.max(0, 1 - bucket.tokens)
    if (bucket.refillPerSec <= 0) return Number.MAX_SAFE_INTEGER
    return Math.ceil((deficit / bucket.refillPerSec) * 1000)
  }
}
