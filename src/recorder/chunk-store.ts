import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { brotliCompressSync, brotliDecompressSync, gunzipSync, gzipSync } from 'node:zlib'
import { HydrationError } from '../core/errors.js'
import { cloneExactView } from '../core/buffer-ownership.js'
import {
  readMapChunkCoords,
  readUnloadChunkCoords,
  readUpdateLightCoords,
} from '../core/varint.js'
import type { DimensionKey, Seq } from '../core/types.js'
import type { ChunkColumnState, ChunkStore, ChunkStoreOptions, PacketRef } from './types.js'

function colKey(dimension: DimensionKey, x: number, z: number): string {
  return `${dimension}|${x}|${z}`
}

function packetByteSize(p: PacketRef): number {
  return p.idBytes.byteLength + p.payload.byteLength
}

function columnByteSize(c: ChunkColumnState): number {
  let total = c.base ? packetByteSize(c.base) : 0
  for (const d of c.orderedDeltas) total += packetByteSize(d)
  return total
}

export class MemoryChunkStore implements ChunkStore {
  private readonly map = new Map<string, ChunkColumnState>()

  async get(dimension: DimensionKey, x: number, z: number): Promise<ChunkColumnState | undefined> {
    return this.map.get(colKey(dimension, x, z))
  }

  async put(column: ChunkColumnState): Promise<void> {
    column.storedBytes = columnByteSize(column).toString()
    this.map.set(colKey(column.dimension, column.x, column.z), column)
  }

  async delete(dimension: DimensionKey, x: number, z: number): Promise<void> {
    this.map.delete(colKey(dimension, x, z))
  }

  async resetDimension(dimension: DimensionKey): Promise<void> {
    const prefix = `${dimension}|`
    for (const key of this.map.keys()) {
      if (key.startsWith(prefix)) this.map.delete(key)
    }
  }

  async touch(dimension: DimensionKey, x: number, z: number, seq: Seq): Promise<void> {
    const col = this.map.get(colKey(dimension, x, z))
    if (col) col.lastAccessSeq = seq
  }

  async listAll(): Promise<ChunkColumnState[]> {
    return Array.from(this.map.values())
  }

  async evictToLimits(
    options: ChunkStoreOptions,
    pinnedCoord?: { dimension: DimensionKey; x: number; z: number },
  ): Promise<{ complete: boolean; evicted: number }> {
    const maxBytes = BigInt(options.maxUncompressedBytes)
    let totalBytes = 0n
    for (const col of this.map.values()) {
      totalBytes += BigInt(col.storedBytes)
    }

    const pinnedKey =
      options.pinLocalPlayerColumn && pinnedCoord
        ? colKey(pinnedCoord.dimension, pinnedCoord.x, pinnedCoord.z)
        : undefined

    let evicted = 0
    let complete = true

    if (this.map.size <= options.maxColumns && totalBytes <= maxBytes) {
      return { complete: true, evicted: 0 }
    }

    // Sort candidates by oldest lastAccessSeq ascending, excluding pinned column
    const candidates = Array.from(this.map.entries())
      .filter(([k]) => k !== pinnedKey)
      .sort((a, b) => {
        const sa = BigInt(a[1].lastAccessSeq)
        const sb = BigInt(b[1].lastAccessSeq)
        return sa < sb ? -1 : sa > sb ? 1 : 0
      })

    for (const [key, col] of candidates) {
      if (this.map.size <= options.maxColumns && totalBytes <= maxBytes) break
      this.map.delete(key)
      totalBytes -= BigInt(col.storedBytes)
      evicted++
      complete = false
    }

    // Even if only pinned column remains and still exceeds budget, never silently claim complete
    if (this.map.size > options.maxColumns || totalBytes > maxBytes) {
      complete = false
    }

    return { complete, evicted }
  }
}

interface DiskSpillMeta {
  readonly file: string
  readonly codec: 'none' | 'gzip' | 'brotli'
  readonly idByteLength: number
  readonly sha256: string
  readonly packetMeta: Omit<PacketRef, 'idBytes' | 'payload'>
}

interface SpilledColumnRecord {
  dimension: DimensionKey
  x: number
  z: number
  baseKind: 'map_chunk' | 'light-only'
  base?: DiskSpillMeta
  deltas: DiskSpillMeta[]
  firstSeq: Seq
  lastSeq: Seq
  lastAccessSeq: Seq
  storedBytes: string
  complete: boolean
}

/**
 * Append-only disk-backed ChunkStore keeping only lightweight metadata in RAM while spilling
 * raw map_chunk / delta bytes to SHA-256 verified files on disk.
 */
export class AppendOnlyChunkStore implements ChunkStore {
  private readonly dir: string
  private readonly codec: 'none' | 'gzip' | 'brotli'
  private readonly records = new Map<string, SpilledColumnRecord>()
  private fileCounter = 0

  constructor(dir: string, codec: 'none' | 'gzip' | 'brotli' = 'gzip') {
    this.dir = dir
    this.codec = codec
  }

  private async spillPacket(p: PacketRef): Promise<DiskSpillMeta> {
    await mkdir(this.dir, { recursive: true })
    const raw = Buffer.concat([
      Buffer.from(p.idBytes.buffer, p.idBytes.byteOffset, p.idBytes.byteLength),
      Buffer.from(p.payload.buffer, p.payload.byteOffset, p.payload.byteLength),
    ])
    const sha256 = createHash('sha256').update(raw).digest('hex')
    const encoded =
      this.codec === 'none' ? raw : this.codec === 'gzip' ? gzipSync(raw) : brotliCompressSync(raw)
    const file = `chunk-${++this.fileCounter}-${p.seq}.bin`
    await writeFile(path.join(this.dir, file), encoded)
    const { idBytes: _id, payload: _pl, ...packetMeta } = p
    return {
      file,
      codec: this.codec,
      idByteLength: p.idBytes.byteLength,
      sha256,
      packetMeta,
    }
  }

  private async loadPacket(meta: DiskSpillMeta): Promise<PacketRef> {
    const encoded = await readFile(path.join(this.dir, meta.file))
    const raw =
      meta.codec === 'none'
        ? encoded
        : meta.codec === 'gzip'
          ? gunzipSync(encoded)
          : brotliDecompressSync(encoded)
    const digest = createHash('sha256').update(raw).digest('hex')
    if (digest !== meta.sha256) {
      throw new HydrationError(`Spilled chunk blob SHA-256 mismatch for ${meta.file}`)
    }
    const full = cloneExactView(raw)
    return {
      ...meta.packetMeta,
      idBytes: full.subarray(0, meta.idByteLength),
      payload: full.subarray(meta.idByteLength),
    }
  }

  async get(dimension: DimensionKey, x: number, z: number): Promise<ChunkColumnState | undefined> {
    const rec = this.records.get(colKey(dimension, x, z))
    if (!rec) return undefined
    const base = rec.base ? await this.loadPacket(rec.base) : undefined
    const orderedDeltas: PacketRef[] = []
    for (const d of rec.deltas) {
      orderedDeltas.push(await this.loadPacket(d))
    }
    return {
      dimension: rec.dimension,
      x: rec.x,
      z: rec.z,
      baseKind: rec.baseKind,
      base,
      orderedDeltas,
      firstSeq: rec.firstSeq,
      lastSeq: rec.lastSeq,
      lastAccessSeq: rec.lastAccessSeq,
      storedBytes: rec.storedBytes,
      complete: rec.complete,
    }
  }

  async put(column: ChunkColumnState): Promise<void> {
    const base = column.base ? await this.spillPacket(column.base) : undefined
    const deltas: DiskSpillMeta[] = []
    for (const d of column.orderedDeltas) {
      deltas.push(await this.spillPacket(d))
    }
    const storedBytes = columnByteSize(column).toString()
    column.storedBytes = storedBytes
    this.records.set(colKey(column.dimension, column.x, column.z), {
      dimension: column.dimension,
      x: column.x,
      z: column.z,
      baseKind: column.baseKind,
      base,
      deltas,
      firstSeq: column.firstSeq,
      lastSeq: column.lastSeq,
      lastAccessSeq: column.lastAccessSeq,
      storedBytes,
      complete: column.complete,
    })
  }

  async delete(dimension: DimensionKey, x: number, z: number): Promise<void> {
    this.records.delete(colKey(dimension, x, z))
  }

  async resetDimension(dimension: DimensionKey): Promise<void> {
    const prefix = `${dimension}|`
    for (const key of this.records.keys()) {
      if (key.startsWith(prefix)) this.records.delete(key)
    }
  }

  async touch(dimension: DimensionKey, x: number, z: number, seq: Seq): Promise<void> {
    const rec = this.records.get(colKey(dimension, x, z))
    if (rec) rec.lastAccessSeq = seq
  }

  async listAll(): Promise<ChunkColumnState[]> {
    const out: ChunkColumnState[] = []
    for (const rec of this.records.values()) {
      const col = await this.get(rec.dimension, rec.x, rec.z)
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
    for (const rec of this.records.values()) totalBytes += BigInt(rec.storedBytes)

    const pinnedKey =
      options.pinLocalPlayerColumn && pinnedCoord
        ? colKey(pinnedCoord.dimension, pinnedCoord.x, pinnedCoord.z)
        : undefined

    let evicted = 0
    let complete = true
    if (this.records.size <= options.maxColumns && totalBytes <= maxBytes) {
      return { complete: true, evicted: 0 }
    }

    const candidates = Array.from(this.records.entries())
      .filter(([k]) => k !== pinnedKey)
      .sort((a, b) => {
        const sa = BigInt(a[1].lastAccessSeq)
        const sb = BigInt(b[1].lastAccessSeq)
        return sa < sb ? -1 : sa > sb ? 1 : 0
      })

    for (const [key, rec] of candidates) {
      if (this.records.size <= options.maxColumns && totalBytes <= maxBytes) break
      this.records.delete(key)
      totalBytes -= BigInt(rec.storedBytes)
      evicted++
      complete = false
    }

    if (this.records.size > options.maxColumns || totalBytes > maxBytes) {
      complete = false
    }
    return { complete, evicted }
  }
}

export async function applyChunkPacket(
  store: ChunkStore,
  packet: PacketRef,
  version: string,
  dimension: DimensionKey,
  options: ChunkStoreOptions,
  pinnedCoord?: { dimension: DimensionKey; x: number; z: number },
): Promise<{ mutated: boolean; complete: boolean; crossDelta?: PacketRef }> {
  if (packet.name === 'map_chunk') {
    const { x, z } = readMapChunkCoords(packet.payload)
    const col: ChunkColumnState = {
      dimension,
      x,
      z,
      baseKind: 'map_chunk',
      base: packet,
      orderedDeltas: [],
      firstSeq: packet.seq,
      lastSeq: packet.seq,
      lastAccessSeq: packet.seq,
      storedBytes: packetByteSize(packet).toString(),
      complete: true,
    }
    await store.put(col)
    const ev = await store.evictToLimits(options, pinnedCoord)
    return { mutated: true, complete: ev.complete }
  }

  if (packet.name === 'unload_chunk') {
    const { x, z } = readUnloadChunkCoords(packet.payload, version)
    await store.delete(dimension, x, z)
    return { mutated: true, complete: true }
  }

  if (packet.name === 'update_light') {
    const { x, z } = readUpdateLightCoords(packet.payload)
    const existing = await store.get(dimension, x, z)
    if (existing) {
      existing.orderedDeltas.push(packet)
      existing.lastSeq = packet.seq
      existing.lastAccessSeq = packet.seq
      if (existing.orderedDeltas.length > options.maxDeltasPerColumn) {
        existing.complete = false
      }
      await store.put(existing)
      return { mutated: true, complete: existing.complete }
    }
    const lightOnly: ChunkColumnState = {
      dimension,
      x,
      z,
      baseKind: 'light-only',
      orderedDeltas: [packet],
      firstSeq: packet.seq,
      lastSeq: packet.seq,
      lastAccessSeq: packet.seq,
      storedBytes: packetByteSize(packet).toString(),
      complete: true,
    }
    await store.put(lightOnly)
    return { mutated: true, complete: true }
  }

  if (packet.name === 'block_change' || packet.name === 'tile_entity_data') {
    const params = packet.params as { location?: { x: number; z: number } } | undefined
    if (params?.location) {
      const cx = Math.floor(params.location.x / 16)
      const cz = Math.floor(params.location.z / 16)
      const existing = await store.get(dimension, cx, cz)
      if (existing) {
        existing.orderedDeltas.push(packet)
        existing.lastSeq = packet.seq
        existing.lastAccessSeq = packet.seq
        await store.put(existing)
        return { mutated: true, complete: existing.complete }
      }
    }
    return { mutated: false, complete: true, crossDelta: packet }
  }

  if (packet.name === 'multi_block_change') {
    const params = packet.params as { chunkCoordinates?: { x: number; z: number } } | undefined
    if (params?.chunkCoordinates) {
      const cx = params.chunkCoordinates.x
      const cz = params.chunkCoordinates.z
      const existing = await store.get(dimension, cx, cz)
      if (existing) {
        existing.orderedDeltas.push(packet)
        existing.lastSeq = packet.seq
        existing.lastAccessSeq = packet.seq
        await store.put(existing)
        return { mutated: true, complete: existing.complete }
      }
    }
    return { mutated: false, complete: true, crossDelta: packet }
  }

  if (packet.name === 'explosion' || packet.name === 'chunk_biomes') {
    return { mutated: true, complete: true, crossDelta: packet }
  }

  return { mutated: false, complete: true }
}
