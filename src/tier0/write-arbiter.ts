import type { EpochId, ProtocolState, Seq } from '../core/types.js'
import { cloneExactView } from '../core/buffer-ownership.js'
import type { OutboundRateLimiter } from './rate-limiter.js'

export const RESERVED_PACKETS: ReadonlySet<string> = new Set([
  'keep_alive',
  'pong',
  'teleport_confirm',
  'tick_end',
  'chunk_batch_received',
  'player_loaded',
  'login_acknowledged',
  'finish_configuration',
  'configuration_acknowledged',
  'select_known_packs',
  'accept_code_of_conduct',
  'cookie_response',
  'login_plugin_response',
  'message_acknowledgement',
  'chat_session_update',
])

export type LeaseOwner =
  | { readonly kind: 'tier0' }
  | { readonly kind: 'tier1'; readonly mountId: string }
  | { readonly kind: 'worker'; readonly generation: bigint }

export interface ArbiterRequest {
  readonly epoch: EpochId
  readonly generation?: bigint
  readonly mountId?: string
  readonly state: ProtocolState
  readonly requestId: string
  readonly name: string
  readonly params?: unknown
  readonly rawBody?: Uint8Array
  readonly recoverySummary?: Readonly<Record<string, unknown>>
}

export interface ArbiterDisposition {
  readonly requestId: string
  readonly status: 'accepted' | 'rejected'
  readonly ordinal?: bigint
  readonly afterIn?: Seq
  readonly reasonCode?: string
  readonly retryAfterMs?: number
  readonly rateBucket?: string
}

export interface OutboundJournalEntry {
  readonly epoch: EpochId
  readonly ordinal: bigint
  readonly requestId: string
  readonly afterIn: Seq
  readonly state: ProtocolState
  readonly owner: LeaseOwner
  readonly reserved: boolean
  readonly name: string
  readonly params?: unknown
  readonly rawBody?: Uint8Array
  readonly recoverySummary?: Readonly<Record<string, unknown>>
  readonly submittedMonoMs: number
}

export interface PhysicalWriteSink {
  readonly state: ProtocolState
  write(name: string, params: unknown): void
  writeRawBody(body: Uint8Array): void
  readonly writableStream?: { readonly writableNeedDrain?: boolean; once(ev: 'drain', fn: () => void): void; removeListener(ev: 'drain', fn: () => void): void }
}

export interface WriteArbiterOptions {
  readonly epoch: EpochId
  readonly sink: PhysicalWriteSink
  readonly maxJournalEntries?: number
  readonly rateLimiter?: OutboundRateLimiter
  readonly onAccepted?: (entry: OutboundJournalEntry) => void
}

/**
 * Single physical writer for a Tier 0 session.
 * Enforces: reserved packet ownership R (Tier 0 only), exact (epoch, generation/mountId, state) fencing,
 * idempotent requestId deduplication (at-most-once physical submission), and contiguous Jout journaling.
 */
export class WriteArbiter {
  readonly epoch: EpochId
  private readonly sink: PhysicalWriteSink
  private readonly maxJournalEntries: number
  private readonly rateLimiter?: OutboundRateLimiter
  private readonly onAccepted?: (entry: OutboundJournalEntry) => void

  private lease: LeaseOwner = { kind: 'tier0' }
  private disconnected = false
  private ordinalCounter = 0n
  private readonly dispositions = new Map<string, ArbiterDisposition>()
  private readonly journal: OutboundJournalEntry[] = []

  constructor(options: WriteArbiterOptions) {
    this.epoch = options.epoch
    this.sink = options.sink
    this.maxJournalEntries = options.maxJournalEntries ?? 8192
    this.rateLimiter = options.rateLimiter
    this.onAccepted = options.onAccepted
  }

  getLease(): LeaseOwner {
    return this.lease
  }

  setLease(owner: LeaseOwner): void {
    this.lease = owner
  }

  markDisconnected(): void {
    this.disconnected = true
  }

  get lastOrdinal(): bigint {
    return this.ordinalCounter
  }

  getJournalOut(): readonly OutboundJournalEntry[] {
    return this.journal
  }

  getDisposition(requestId: string): ArbiterDisposition | undefined {
    return this.dispositions.get(requestId)
  }

  submitReserved(name: string, params: unknown, afterIn: Seq, requestId?: string): ArbiterDisposition {
    const id = requestId ?? `reserved-${++this.ordinalCounter}`
    if (this.disconnected) {
      return { requestId: id, status: 'rejected', reasonCode: 'DISCONNECTED' }
    }
    const existing = this.dispositions.get(id)
    if (existing) return existing

    const ordinal = requestId ? ++this.ordinalCounter : this.ordinalCounter
    const entry: OutboundJournalEntry = {
      epoch: this.epoch,
      ordinal,
      requestId: id,
      afterIn,
      state: this.sink.state,
      owner: { kind: 'tier0' },
      reserved: true,
      name,
      params,
      submittedMonoMs: performance.now(),
    }
    this.appendJournal(entry)
    this.sink.write(name, params)

    const disp: ArbiterDisposition = {
      requestId: id,
      status: 'accepted',
      ordinal,
      afterIn,
    }
    this.recordDisposition(id, disp)
    this.onAccepted?.(entry)
    return disp
  }

  submitApplication(req: ArbiterRequest, afterIn: Seq): ArbiterDisposition {
    const existing = this.dispositions.get(req.requestId)
    if (existing) return existing

    const reject = (reasonCode: string): ArbiterDisposition => {
      const disp: ArbiterDisposition = { requestId: req.requestId, status: 'rejected', reasonCode }
      this.recordDisposition(req.requestId, disp)
      return disp
    }

    if (this.disconnected) return reject('DISCONNECTED')
    if (req.epoch !== this.epoch) return reject('EPOCH_MISMATCH')

    // Reserved packets are PERMANENTLY Tier 0 only — never writable by Tier 1 or Workers
    if (RESERVED_PACKETS.has(req.name)) {
      return reject('PROTOCOL_CAPABILITY')
    }

    // Protocol state must match real physical NMP state (prevents PLAY write in CONFIGURATION)
    if (req.state !== this.sink.state) {
      return reject('SCOPE_STATE')
    }

    // Check application lease fencing
    if (req.generation !== undefined) {
      if (this.lease.kind !== 'worker' || this.lease.generation !== req.generation) {
        return reject('LEASE_REVOKED')
      }
    } else if (req.mountId !== undefined) {
      if (this.lease.kind === 'worker') {
        return reject('LEASE_REVOKED')
      }
      if (this.lease.kind === 'tier1' && this.lease.mountId !== req.mountId) {
        return reject('LEASE_REVOKED')
      }
    } else {
      if (this.lease.kind !== 'tier0') {
        return reject('LEASE_REVOKED')
      }
    }

    // Check optional outbound token-bucket rate limiter strictly AFTER reserved/state/lease fencing
    if (this.rateLimiter) {
      const rate = this.rateLimiter.tryConsume(req.name)
      if (!rate.allowed) {
        const disp: ArbiterDisposition = {
          requestId: req.requestId,
          status: 'rejected',
          reasonCode: 'RATE_LIMITED',
          retryAfterMs: rate.retryAfterMs,
          rateBucket: rate.bucket,
        }
        this.recordDisposition(req.requestId, disp)
        return disp
      }
    }

    const ordinal = ++this.ordinalCounter
    const clonedRaw = req.rawBody ? cloneExactView(req.rawBody) : undefined
    const entry: OutboundJournalEntry = {
      epoch: this.epoch,
      ordinal,
      requestId: req.requestId,
      afterIn,
      state: this.sink.state,
      owner: this.lease,
      reserved: false,
      name: req.name,
      params: req.params,
      rawBody: clonedRaw,
      recoverySummary: req.recoverySummary,
      submittedMonoMs: performance.now(),
    }

    // Journal BEFORE physical submission (research/04 §9.2)
    this.appendJournal(entry)
    if (clonedRaw) {
      this.sink.writeRawBody(clonedRaw)
    } else {
      this.sink.write(req.name, req.params)
    }

    const disp: ArbiterDisposition = {
      requestId: req.requestId,
      status: 'accepted',
      ordinal,
      afterIn,
    }
    this.recordDisposition(req.requestId, disp)
    this.onAccepted?.(entry)
    return disp
  }

  async drainWritable(timeoutMs: number): Promise<void> {
    const stream = this.sink.writableStream
    if (!stream || !stream.writableNeedDrain) return
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        stream.removeListener('drain', onDrain)
        reject(new Error(`Physical writable stream drain timed out after ${timeoutMs}ms`))
      }, timeoutMs)
      const onDrain = () => {
        clearTimeout(timer)
        resolve()
      }
      stream.once('drain', onDrain)
    })
  }

  private appendJournal(entry: OutboundJournalEntry): void {
    this.journal.push(entry)
    if (this.journal.length > this.maxJournalEntries) {
      this.journal.shift()
    }
  }

  private recordDisposition(requestId: string, disp: ArbiterDisposition): void {
    this.dispositions.set(requestId, disp)
    if (this.dispositions.size > this.maxJournalEntries * 2) {
      const oldest = this.dispositions.keys().next().value
      if (oldest !== undefined) this.dispositions.delete(oldest)
    }
  }
}
