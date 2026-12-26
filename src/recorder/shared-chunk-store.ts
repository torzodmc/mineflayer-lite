import { cloneExactView } from '../core/buffer-ownership.js'
import type { MemoryLedger } from '../core/memory-accounting.js'
import type { DimensionKey, MemoryReservation, Seq } from '../core/types.js'
import { getNativeAccelerator } from '../native/accelerator.js'
import type { ChunkColumnState, ChunkStore, ChunkStoreOptions, PacketRef } from './types.js'

export interface SharedChunkPoolOptions {
  readonly clusterId?: string
  readonly maxUniqueBases?: number
  readonly maxUniqueBytes?: number
  readonly ledger?: MemoryLedger
}

export interface SharedChunkPoolStats {
  readonly clusterId: string
  readonly uniqueBases: number
  readonly totalColumnRefs: number
  readonly deduplicatedBytesSaved: number
  readonly uniqueBaseBytes: number
  readonly activeBots: number
}

export interface SharedChunkBotView extends ChunkStore {
  readonly botId: string
  dispose(): Promise<void>
}

interface SharedBaseEntry {
  readonly sha256: string
  readonly idBytes: Uint8Array
  readonly payload: Uint8Array
  readonly byteLength: number
  refCount: number
  lastAccessSeq: bigint
  reservation?: MemoryReservation
}

interface BotColumnMeta {
  dimension: DimensionKey
  x: number
  z: number
  baseKind: 'map_chunk' | 'light-only'
  baseSha256?: string
  baseMeta?: Omit<PacketRef, 'idBytes' | 'payload'>
  orderedDeltas: PacketRef[]
  syntheticDeltas?: PacketRef[]
  firstSeq: Seq
  lastSeq: Seq
  lastAccessSeq: Seq
  storedBytes: string
  complete: boolean
}

function colKey(dimension: DimensionKey, x: number, z: number): string {
  return `${dimension}|${x}|${z}`
}

function packetByteSize(p: PacketRef): number {
  return p.idBytes.byteLength + p.payload.byteLength
}

function computeBaseSha256(idBytes: Uint8Array, payload: Uint8Array): string {
  const combined = new Uint8Array(idBytes.byteLength + payload.byteLength)
  combined.set(idBytes, 0)
  combined.set(payload, idBytes.byteLength)
  return getNativeAccelerator().sha256Hex(combined)
}

function parseSeqBigInt(seq: Seq): bigint {
  try {
    return BigInt(seq)
  } catch {
    return 0n
  }
}

/**
 * SHA-256 content-addressed shared chunk base pool across multiple bots in the same cluster.
 * - Identical `map_chunk` payloads are stored ONCE in RAM across all bots.
 * - Per-bot `orderedDeltas` (e.g., `block_change`, `update_light`) are strictly isolated per bot view.
 * - Eviction and bot disconnect maintain exact reference counts so no bot's chunk is ever mutated or prematurely evicted.
 */
export class SharedChunkPool {
  readonly clusterId: string
  private readonly maxUniqueBases: number
  private readonly maxUniqueBytes: number
  private readonly ledger?: MemoryLedger

  private readonly uniqueBases = new Map<string, SharedBaseEntry>()
  private readonly botViews = new Map<string, BotSharedChunkView>()
  private uniqueBaseBytes = 0
  private totalColumnRefs = 0

  constructor(opts: SharedChunkPoolOptions = {}) {
    this.clusterId = opts.clusterId ?? 'default'
    this.maxUniqueBases = opts.maxUniqueBases ?? 16384
    this.maxUniqueBytes = opts.maxUniqueBytes ?? 256 * 1024 * 1024
    this.ledger = opts.ledger
  }

  createBotView(botId: string): SharedChunkBotView {
    const existing = this.botViews.get(botId)
    if (existing) {
      return existing
    }
    const view = new BotSharedChunkView(this, botId)
    this.botViews.set(botId, view)
    return view
  }

  getStats(): SharedChunkPoolStats {
    let deduplicatedBytesSaved = 0
    for (const entry of this.uniqueBases.values()) {
      if (entry.refCount > 1) {
        deduplicatedBytesSaved += (entry.refCount - 1) * entry.byteLength
      }
    }
    return {
      clusterId: this.clusterId,
      uniqueBases: this.uniqueBases.size,
      totalColumnRefs: this.totalColumnRefs,
      deduplicatedBytesSaved,
      uniqueBaseBytes: this.uniqueBaseBytes,
      activeBots: this.botViews.size,
    }
  }

  /** @internal */
  acquireBase(packet: PacketRef): string {
    const sha256 = computeBaseSha256(packet.idBytes, packet.payload)
    const seqBig = parseSeqBigInt(packet.seq)
    const existing = this.uniqueBases.get(sha256)
    if (existing) {
      existing.refCount++
      if (seqBig > existing.lastAccessSeq) existing.lastAccessSeq = seqBig
      this.totalColumnRefs++
      return sha256
    }

    const idBytes = cloneExactView(packet.idBytes)
    const payload = cloneExactView(packet.payload)
    const byteLength = idBytes.byteLength + payload.byteLength

    let reservation: MemoryReservation | undefined
    if (this.ledger) {
      reservation = this.ledger.reserve(`shared-chunks:${this.clusterId}`, { modelBytes: byteLength })
    }

    const entry: SharedBaseEntry = {
      sha256,
      idBytes,
      payload,
      byteLength,
      refCount: 1,
      lastAccessSeq: seqBig,
      reservation,
    }
    this.uniqueBases.set(sha256, entry)
    this.uniqueBaseBytes += byteLength
    this.totalColumnRefs++
    return sha256
  }

  /** @internal */
  releaseBase(sha256: string): void {
    const entry = this.uniqueBases.get(sha256)
    if (!entry) return
    entry.refCount--
    this.totalColumnRefs = Math.max(0, this.totalColumnRefs - 1)
    if (entry.refCount <= 0) {
      this.uniqueBases.delete(sha256)
      this.uniqueBaseBytes = Math.max(0, this.uniqueBaseBytes - entry.byteLength)
      if (entry.reservation) {
        void entry.reservation.release()
      }
    }
  }

  /** @internal */
  getBaseEntry(sha256: string): SharedBaseEntry | undefined {
    return this.uniqueBases.get(sha256)
  }

  /** @internal */
  touchBase(sha256: string, seq: Seq): void {
    const entry = this.uniqueBases.get(sha256)
    if (!entry) return
    const seqBig = parseSeqBigInt(seq)
    if (seqBig > entry.lastAccessSeq) entry.lastAccessSeq = seqBig
  }

  /** @internal */
  unregisterBotView(botId: string, view: BotSharedChunkView): void {
    if (this.botViews.get(botId) === view) {
      this.botViews.delete(botId)
    }
  }

  /** @internal */
  isOverPoolBudget(): boolean {
    return this.uniqueBases.size > this.maxUniqueBases || this.uniqueBaseBytes > this.maxUniqueBytes
  }
}

class BotSharedChunkView implements SharedChunkBotView {
  readonly botId: string
  private readonly pool: SharedChunkPool
  private readonly columns = new Map<string, BotColumnMeta>()
  private disposed = false

  constructor(pool: SharedChunkPool, botId: string) {
    this.pool = pool
    this.botId = botId
  }

  async get(dimension: DimensionKey, x: number, z: number): Promise<ChunkColumnState | undefined> {
    const meta = this.columns.get(colKey(dimension, x, z))
    if (!meta) return undefined
    return this.materialize(meta)
  }

  async put(column: ChunkColumnState): Promise<void> {
    if (this.disposed) return
    const key = colKey(column.dimension, column.x, column.z)
    const prev = this.columns.get(key)

    let baseSha256: string | undefined
    let baseMeta: Omit<PacketRef, 'idBytes' | 'payload'> | undefined
    let baseBytes = 0

    if (column.base) {
      const candidateSha = computeBaseSha256(column.base.idBytes, column.base.payload)
      if (prev?.baseSha256 === candidateSha && this.pool.getBaseEntry(candidateSha)) {
        // Same base payload: reuse existing reference without bouncing refCount
        baseSha256 = candidateSha
        this.pool.touchBase(candidateSha, column.lastAccessSeq)
      } else {
        baseSha256 = this.pool.acquireBase(column.base)
        if (prev?.baseSha256) {
          this.pool.releaseBase(prev.baseSha256)
        }
      }
      const { idBytes: _id, payload: _pl, ...rest } = column.base
      baseMeta = rest
      baseBytes = packetByteSize(column.base)
    } else if (prev?.baseSha256) {
      this.pool.releaseBase(prev.baseSha256)
    }

    let deltaBytes = 0
    for (const d of column.orderedDeltas) deltaBytes += packetByteSize(d)
    const storedBytes = (baseBytes + deltaBytes).toString()
    column.storedBytes = storedBytes

    this.columns.set(key, {
      dimension: column.dimension,
      x: column.x,
      z: column.z,
      baseKind: column.baseKind,
      baseSha256,
      baseMeta,
      orderedDeltas: [...column.orderedDeltas],
      syntheticDeltas: column.syntheticDeltas ? [...column.syntheticDeltas] : undefined,
      firstSeq: column.firstSeq,
      lastSeq: column.lastSeq,
      lastAccessSeq: column.lastAccessSeq,
      storedBytes,
      complete: column.complete,
    })
  }

  async delete(dimension: DimensionKey, x: number, z: number): Promise<void> {
    const key = colKey(dimension, x, z)
    const prev = this.columns.get(key)
    if (!prev) return
    this.columns.delete(key)
    if (prev.baseSha256) {
      this.pool.releaseBase(prev.baseSha256)
    }
  }

  async resetDimension(dimension: DimensionKey): Promise<void> {
    const prefix = `${dimension}|`
    for (const [key, meta] of [...this.columns.entries()]) {
      if (key.startsWith(prefix)) {
        this.columns.delete(key)
        if (meta.baseSha256) {
          this.pool.releaseBase(meta.baseSha256)
        }
      }
    }
  }

  async touch(dimension: DimensionKey, x: number, z: number, seq: Seq): Promise<void> {
    const meta = this.columns.get(colKey(dimension, x, z))
    if (!meta) return
    meta.lastAccessSeq = seq
    if (meta.baseSha256) {
      this.pool.touchBase(meta.baseSha256, seq)
    }
  }

  async listAll(): Promise<ChunkColumnState[]> {
    const out: ChunkColumnState[] = []
    for (const meta of this.columns.values()) {
      const col = this.materialize(meta)
      if (col) out.push(col)
    }
    return out
  }

  async evictToLimits(
    options: ChunkStoreOptions,
    pinnedCoord?: { dimension: DimensionKey; x: number; z: number },
  ): Promise<{ complete: boolean; evicted: number }> {
    const maxBytes = BigInt(options.maxUncompressedBytes)
    let totalBytes = 0n
    for (const meta of this.columns.values()) {
      totalBytes += BigInt(meta.storedBytes)
    }

    const pinnedKey =
      options.pinLocalPlayerColumn && pinnedCoord
        ? colKey(pinnedCoord.dimension, pinnedCoord.x, pinnedCoord.z)
        : undefined

    let evicted = 0
    let complete = true

    if (this.columns.size <= options.maxColumns && totalBytes <= maxBytes && !this.pool.isOverPoolBudget()) {
      return { complete: true, evicted: 0 }
    }

    const candidates = Array.from(this.columns.entries())
      .filter(([k]) => k !== pinnedKey)
      .sort((a, b) => {
        const sa = parseSeqBigInt(a[1].lastAccessSeq)
        const sb = parseSeqBigInt(b[1].lastAccessSeq)
        return sa < sb ? -1 : sa > sb ? 1 : 0
      })

    for (const [key, meta] of candidates) {
      if (this.columns.size <= options.maxColumns && totalBytes <= maxBytes && !this.pool.isOverPoolBudget()) {
        break
      }
      this.columns.delete(key)
      if (meta.baseSha256) {
        this.pool.releaseBase(meta.baseSha256)
      }
      totalBytes -= BigInt(meta.storedBytes)
      evicted++
      complete = false
    }

    if (this.columns.size > options.maxColumns || totalBytes > maxBytes) {
      complete = false
    }

    return { complete, evicted }
  }

  async dispose(): Promise<void> {
    if (this.disposed) return
    this.disposed = true
    for (const meta of this.columns.values()) {
      if (meta.baseSha256) {
        this.pool.releaseBase(meta.baseSha256)
      }
    }
    this.columns.clear()
    this.pool.unregisterBotView(this.botId, this)
  }

  private materialize(meta: BotColumnMeta): ChunkColumnState | undefined {
    let base: PacketRef | undefined
    if (meta.baseSha256 && meta.baseMeta) {
      const shared = this.pool.getBaseEntry(meta.baseSha256)
      if (!shared) return undefined
      base = {
        ...meta.baseMeta,
        idBytes: shared.idBytes,
        payload: shared.payload,
      }
    }
    return {
      dimension: meta.dimension,
      x: meta.x,
      z: meta.z,
      baseKind: meta.baseKind,
      base,
      orderedDeltas: [...meta.orderedDeltas],
      ...(meta.syntheticDeltas ? { syntheticDeltas: [...meta.syntheticDeltas] } : {}),
      firstSeq: meta.firstSeq,
      lastSeq: meta.lastSeq,
      lastAccessSeq: meta.lastAccessSeq,
      storedBytes: meta.storedBytes,
      complete: meta.complete,
    }
  }
}
