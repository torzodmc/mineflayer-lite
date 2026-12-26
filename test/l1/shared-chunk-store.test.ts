import test from 'node:test'
import assert from 'node:assert/strict'
import { SharedChunkPool } from '../../src/recorder/shared-chunk-store.js'
import { applyChunkPacket } from '../../src/recorder/chunk-store.js'
import { readUnsignedVarInt } from '../../src/core/varint.js'
import type { ChunkStoreOptions, PacketRef } from '../../src/recorder/types.js'
import { serializeServerPacket, buildValidMapChunkParams } from '../helpers/goldens.js'

function toPacketRef(seq: string, name: string, buf: Buffer, params?: unknown): PacketRef {
  const { value, size } = readUnsignedVarInt(buf, 0)
  return {
    epoch: 'e-shared',
    seq,
    observedMonoMs: 1,
    observedWallMs: 1,
    phase: 'play',
    name,
    numericId: value,
    idBytes: new Uint8Array(buf.subarray(0, size)),
    payload: new Uint8Array(buf.subarray(size)),
    params,
    bundleDepth: 0,
  }
}

const OPTS: ChunkStoreOptions = {
  maxColumns: 64,
  maxUncompressedBytes: (64 * 1024 * 1024).toString(),
  maxCompressedBytes: (32 * 1024 * 1024).toString(),
  maxDeltasPerColumn: 64,
  pinLocalPlayerColumn: true,
  persistence: 'memory',
  compression: 'none',
}

test('SharedChunkPool deduplicates identical map_chunk payloads across 20 bots (95% savings) with strict per-bot delta isolation & pinning (V2-G02)', async () => {
  const pool = new SharedChunkPool({ clusterId: 'hub-alpha' })
  const dim = 'minecraft:overworld'

  // Pre-build 9 identical 3x3 chunk payloads
  const rawChunks: Array<{ x: number; z: number; buf: Buffer }> = []
  for (let x = -1; x <= 1; x++) {
    for (let z = -1; z <= 1; z++) {
      rawChunks.push({
        x,
        z,
        buf: serializeServerPacket('1.21.4', 'play', 'map_chunk', buildValidMapChunkParams('1.21.4', x, z)),
      })
    }
  }
  const singleSetBytes = rawChunks.reduce((acc, c) => acc + c.buf.byteLength, 0)

  const views = Array.from({ length: 20 }, (_, i) => pool.createBotView(`b${i}`))
  let seq = 1
  for (const v of views) {
    for (const c of rawChunks) {
      await applyChunkPacket(v, toPacketRef(String(seq++), 'map_chunk', c.buf), '1.21.4', dim, OPTS)
    }
  }

  const stats = pool.getStats()
  assert.equal(stats.activeBots, 20)
  assert.equal(stats.uniqueBases, 9)
  assert.equal(stats.totalColumnRefs, 180)
  assert.equal(stats.uniqueBaseBytes, singleSetBytes)
  assert.equal(stats.deduplicatedBytesSaved, 19 * singleSetBytes)

  // Review Focus #2: Per-bot delta isolation (block_change on b0 MUST NOT mutate b1)
  const deltaBuf = Buffer.from([0x09, 0x01, 0x02, 0x03])
  const deltaPkt = toPacketRef(String(seq++), 'block_change', deltaBuf, { location: { x: 2, y: 64, z: 3 }, type: 1 })
  await applyChunkPacket(views[0]!, deltaPkt, '1.21.4', dim, OPTS)

  const b0Col = await views[0]!.get(dim, 0, 0)
  const b1Col = await views[1]!.get(dim, 0, 0)
  assert.ok(b0Col && b1Col)
  assert.equal(b0Col.orderedDeltas.length, 1)
  assert.equal(b1Col.orderedDeltas.length, 0)
  assert.deepEqual(Array.from(b0Col.base!.payload), Array.from(b1Col.base!.payload))

  // Disposing b0 decrements refCount without harming b1..b19
  await views[0]!.dispose()
  const afterDispose0 = pool.getStats()
  assert.equal(afterDispose0.activeBots, 19)
  assert.equal(afterDispose0.uniqueBases, 9)
  assert.equal(afterDispose0.totalColumnRefs, 171)

  const b1Still = await views[1]!.get(dim, 0, 0)
  assert.ok(b1Still?.base)
  assert.deepEqual(Array.from(b1Still.base!.payload), Array.from(b1Col.base!.payload))

  // Tight eviction on b1 respects pinned (0, 0)
  const ev = await views[1]!.evictToLimits(
    { ...OPTS, maxColumns: 2, pinLocalPlayerColumn: true },
    { dimension: dim, x: 0, z: 0 },
  )
  assert.equal(ev.complete, false)
  assert.ok(ev.evicted >= 7)
  assert.ok(await views[1]!.get(dim, 0, 0), 'pinned (0, 0) must survive eviction for b1')

  // Disposing all remaining bots releases 100% of unique bases and bytes
  for (let i = 1; i < views.length; i++) {
    await views[i]!.dispose()
  }
  const finalStats = pool.getStats()
  assert.equal(finalStats.activeBots, 0)
  assert.equal(finalStats.uniqueBases, 0)
  assert.equal(finalStats.totalColumnRefs, 0)
  assert.equal(finalStats.uniqueBaseBytes, 0)
})
