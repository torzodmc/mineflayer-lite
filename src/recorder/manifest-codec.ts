import { createHash } from 'node:crypto'
import { mkdir, open, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { brotliCompressSync, brotliDecompressSync, gunzipSync, gzipSync } from 'node:zlib'
import { HydrationError } from '../core/errors.js'
import type { BlobRef, ChunkColumnState, PacketRef, ReplayManifest, ReplaySnapshot, StoredPacket } from './types.js'

export type BlobCodec = 'none' | 'gzip' | 'brotli'

function compressBytes(data: Uint8Array, codec: BlobCodec): Uint8Array {
  if (codec === 'none') return data
  if (codec === 'gzip') return gzipSync(data)
  return brotliCompressSync(data)
}

function decompressBytes(data: Uint8Array, codec: BlobCodec): Uint8Array {
  if (codec === 'none') return data
  if (codec === 'gzip') return gunzipSync(data)
  return brotliDecompressSync(data)
}

function isPacketRef(v: unknown): v is PacketRef {
  if (typeof v !== 'object' || v === null) return false
  const o = v as Record<string, unknown>
  return (
    typeof o.epoch === 'string' &&
    typeof o.seq === 'string' &&
    typeof o.name === 'string' &&
    o.idBytes instanceof Uint8Array &&
    o.payload instanceof Uint8Array
  )
}

function assertNoForbiddenSecrets(key: string): void {
  const lower = key.toLowerCase()
  if (lower.includes('privatekey') || lower.includes('accesstoken') || lower.includes('password')) {
    throw new HydrationError(`Refusing to persist secret field in durable manifest: ${key}`)
  }
}

export async function writeDurableManifest(
  dir: string,
  snapshot: ReplaySnapshot,
  columns: readonly ChunkColumnState[],
  codec: BlobCodec = 'none',
): Promise<ReplayManifest> {
  await mkdir(dir, { recursive: true })
  const segmentName = `blobs-${snapshot.connectionEpoch}-${snapshot.boundarySeq}.bin`
  const segmentPath = path.join(dir, segmentName)
  const chunks: Buffer[] = []
  let offset = 0n

  function appendBlob(pkt: PacketRef): StoredPacket {
    const combined = Buffer.concat([
      Buffer.from(pkt.idBytes.buffer, pkt.idBytes.byteOffset, pkt.idBytes.byteLength),
      Buffer.from(pkt.payload.buffer, pkt.payload.byteOffset, pkt.payload.byteLength),
    ])
    const sha256 = createHash('sha256').update(combined).digest('hex')
    const compressed = compressBytes(combined, codec)
    const compBuf = Buffer.from(compressed.buffer, compressed.byteOffset, compressed.byteLength)
    const blob: BlobRef = {
      codec,
      segment: segmentName,
      offset: offset.toString(),
      compressedLength: compBuf.byteLength.toString(),
      uncompressedLength: combined.byteLength.toString(),
      sha256,
    }
    chunks.push(compBuf)
    offset += BigInt(compBuf.byteLength)

    return {
      epoch: pkt.epoch,
      seq: pkt.seq,
      observedMonoMs: pkt.observedMonoMs,
      observedWallMs: pkt.observedWallMs,
      phase: pkt.phase,
      name: pkt.name,
      numericId: pkt.numericId,
      bundleDepth: pkt.bundleDepth,
      blob,
      idByteLength: pkt.idBytes.byteLength,
    }
  }

  function encodeValue(val: unknown): unknown {
    if (val === null || val === undefined) return val
    if (typeof val === 'bigint') return { __type: 'bigint', value: val.toString() }
    if (isPacketRef(val)) return { __type: 'storedPacket', value: appendBlob(val) }
    if (val instanceof Uint8Array) {
      return { __type: 'bytes', base64: Buffer.from(val.buffer, val.byteOffset, val.byteLength).toString('base64') }
    }
    if (Array.isArray(val)) return val.map(encodeValue)
    if (typeof val === 'object') {
      const out: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        assertNoForbiddenSecrets(k)
        if (v !== undefined) out[k] = encodeValue(v)
      }
      return out
    }
    return val
  }

  const { chunks: _omitStore, liveTail, ...snapRest } = snapshot
  const encodedSnap = encodeValue(snapRest) as Record<string, unknown>
  const encodedColumns = columns.map((c) => encodeValue(c) as Record<string, unknown>)
  const encodedTail = liveTail.map((p) => appendBlob(p))

  // Write segment file atomically with fsync
  const tmpSegment = `${segmentPath}.tmp`
  const segHandle = await open(tmpSegment, 'w')
  try {
    if (chunks.length > 0) {
      await segHandle.writeFile(Buffer.concat(chunks))
    }
    await segHandle.sync()
  } finally {
    await segHandle.close()
  }
  await rename(tmpSegment, segmentPath)

  const body = { snapshot: encodedSnap, columns: encodedColumns, liveTail: encodedTail }
  const manifestSha256 = createHash('sha256').update(JSON.stringify(body)).digest('hex')
  const manifest: ReplayManifest = { ...body, manifestSha256 }

  const manifestPath = path.join(dir, 'manifest.json')
  const tmpManifest = `${manifestPath}.tmp`
  await writeFile(tmpManifest, JSON.stringify(manifest, null, 2), 'utf8')
  const fh = await open(tmpManifest, 'r+')
  try {
    await fh.sync()
  } finally {
    await fh.close()
  }
  await rename(tmpManifest, manifestPath)
  return manifest
}

export async function readDurableManifest(dir: string): Promise<{
  readonly manifest: ReplayManifest
  resolveBlob(ref: BlobRef): Promise<Uint8Array>
  decodeStoredPacket(stored: StoredPacket): Promise<PacketRef>
}> {
  const manifestPath = path.join(dir, 'manifest.json')
  const rawJson = await readFile(manifestPath, 'utf8')
  let parsed: ReplayManifest
  try {
    parsed = JSON.parse(rawJson) as ReplayManifest
  } catch (err) {
    throw new HydrationError(`Corrupt manifest JSON in ${dir}`, { cause: err })
  }

  const { manifestSha256, ...body } = parsed
  const computed = createHash('sha256').update(JSON.stringify(body)).digest('hex')
  if (!manifestSha256 || computed !== manifestSha256) {
    throw new HydrationError(`Manifest SHA-256 mismatch in ${dir}: expected ${String(manifestSha256)}, got ${computed}`)
  }

  const segmentCache = new Map<string, Buffer>()

  async function resolveBlob(ref: BlobRef): Promise<Uint8Array> {
    if (ref.segment.includes('..') || path.isAbsolute(ref.segment)) {
      throw new HydrationError(`Invalid blob segment path: ${ref.segment}`)
    }
    let segBuf = segmentCache.get(ref.segment)
    if (!segBuf) {
      segBuf = await readFile(path.join(dir, ref.segment))
      segmentCache.set(ref.segment, segBuf)
    }
    const off = Number(BigInt(ref.offset))
    const compLen = Number(BigInt(ref.compressedLength))
    const uncompLen = Number(BigInt(ref.uncompressedLength))
    if (off < 0 || compLen < 0 || off + compLen > segBuf.byteLength) {
      throw new HydrationError(`Truncated blob segment ${ref.segment} at offset=${off}, len=${compLen}`)
    }
    const slice = segBuf.subarray(off, off + compLen)
    let uncompressed: Uint8Array
    try {
      uncompressed = decompressBytes(slice, ref.codec)
    } catch (err) {
      throw new HydrationError(`Failed to decompress blob (${ref.codec}) in ${ref.segment}`, { cause: err })
    }
    if (uncompressed.byteLength !== uncompLen) {
      throw new HydrationError(`Blob uncompressed length mismatch: expected ${uncompLen}, got ${uncompressed.byteLength}`)
    }
    const digest = createHash('sha256').update(uncompressed).digest('hex')
    if (digest !== ref.sha256) {
      throw new HydrationError(`Blob SHA-256 mismatch in ${ref.segment}: expected ${ref.sha256}, got ${digest}`)
    }
    return new Uint8Array(uncompressed)
  }

  async function decodeStoredPacket(stored: StoredPacket): Promise<PacketRef> {
    const full = await resolveBlob(stored.blob)
    if (stored.idByteLength < 0 || stored.idByteLength > full.byteLength) {
      throw new HydrationError(`Invalid idByteLength ${stored.idByteLength} for blob length ${full.byteLength}`)
    }
    return {
      epoch: stored.epoch,
      seq: stored.seq,
      observedMonoMs: stored.observedMonoMs,
      observedWallMs: stored.observedWallMs,
      phase: stored.phase,
      name: stored.name,
      numericId: stored.numericId,
      idBytes: full.subarray(0, stored.idByteLength),
      payload: full.subarray(stored.idByteLength),
      bundleDepth: stored.bundleDepth,
    }
  }

  return { manifest: parsed, resolveBlob, decodeStoredPacket }
}
