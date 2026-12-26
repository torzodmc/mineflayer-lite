import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  MemoryChunkStore,
  AppendOnlyChunkStore,
  applyChunkPacket,
} from '../../src/recorder/chunk-store.js'
import { readUnsignedVarInt } from '../../src/core/varint.js'
import type { ChunkStoreOptions, PacketRef } from '../../src/recorder/types.js'
import {
  serializeServerPacket,
  buildValidMapChunkParams,
  buildUnloadChunkParams,
  buildUpdateLightParams,
} from '../helpers/goldens.js'

function toPacketRef(seq: string, name: string, buf: Buffer, params?: unknown): PacketRef {
  const { value, size } = readUnsignedVarInt(buf, 0)
  return {
    epoch: 'e-chunk',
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

const BASE_OPTS: ChunkStoreOptions = {
  maxColumns: 2,
  maxUncompressedBytes: (10 * 1024 * 1024).toString(),
  maxCompressedBytes: (10 * 1024 * 1024).toString(),
  maxDeltasPerColumn: 10,
  pinLocalPlayerColumn: true,
  persistence: 'memory',
  compression: 'none',
}

test('U07/U08: map -> delta -> unload (1.20.4 Z/X) -> reload and LRU eviction sets complete=false while pinning player chunk', async () => {
  const store = new MemoryChunkStore()
  const dim = 'minecraft:overworld'
  const pinned = { dimension: dim, x: 0, z: 0 }

  // Map (0, 0) + light delta
  await applyChunkPacket(store, toPacketRef('1', 'map_chunk', serializeServerPacket('1.20.4', 'play', 'map_chunk', buildValidMapChunkParams('1.20.4', 0, 0))), '1.20.4', dim, BASE_OPTS, pinned)
  await applyChunkPacket(store, toPacketRef('2', 'update_light', serializeServerPacket('1.20.4', 'play', 'update_light', buildUpdateLightParams(0, 0))), '1.20.4', dim, BASE_OPTS, pinned)
  let col00 = await store.get(dim, 0, 0)
  assert.equal(col00?.baseKind, 'map_chunk')
  assert.equal(col00?.orderedDeltas.length, 1)

  // Unload (0, 0) using 1.20.4 Z/X wire order, then reload fresh map_chunk -> old deltas gone
  await applyChunkPacket(store, toPacketRef('3', 'unload_chunk', serializeServerPacket('1.20.4', 'play', 'unload_chunk', buildUnloadChunkParams('1.20.4', 0, 0))), '1.20.4', dim, BASE_OPTS, pinned)
  assert.equal(await store.get(dim, 0, 0), undefined)
  await applyChunkPacket(store, toPacketRef('4', 'map_chunk', serializeServerPacket('1.20.4', 'play', 'map_chunk', buildValidMapChunkParams('1.20.4', 0, 0))), '1.20.4', dim, BASE_OPTS, pinned)
  col00 = await store.get(dim, 0, 0)
  assert.equal(col00?.orderedDeltas.length, 0)

  // Light-only column without map_chunk
  await applyChunkPacket(store, toPacketRef('5', 'update_light', serializeServerPacket('1.20.4', 'play', 'update_light', buildUpdateLightParams(5, 5))), '1.20.4', dim, BASE_OPTS, pinned)
  const col55 = await store.get(dim, 5, 5)
  assert.equal(col55?.baseKind, 'light-only')
  assert.equal(col55?.base, undefined)

  // Third column triggers LRU eviction (maxColumns=2), protecting pinned (0, 0) and marking complete=false
  const res = await applyChunkPacket(
    store,
    toPacketRef('6', 'map_chunk', serializeServerPacket('1.20.4', 'play', 'map_chunk', buildValidMapChunkParams('1.20.4', 1, 1))),
    '1.20.4',
    dim,
    BASE_OPTS,
    pinned,
  )
  assert.equal(res.complete, false)
  assert.ok(await store.get(dim, 0, 0), 'pinned player column must survive eviction')
  assert.ok(await store.get(dim, 1, 1))
  assert.equal(await store.get(dim, 5, 5), undefined)
})

test('AppendOnlyChunkStore spills to disk with gzip + SHA-256 verification and reloads byte-identical chunks', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'mflite-spill-'))
  try {
    const store = new AppendOnlyChunkStore(dir, 'gzip')
    const rawBuf = serializeServerPacket('1.21.4', 'play', 'map_chunk', buildValidMapChunkParams('1.21.4', -3, 4))
    const ref = toPacketRef('10', 'map_chunk', rawBuf)
    await applyChunkPacket(store, ref, '1.21.4', 'minecraft:overworld', { ...BASE_OPTS, persistence: 'append-only-file', compression: 'gzip' })
    const reloaded = await store.get('minecraft:overworld', -3, 4)
    assert.ok(reloaded?.base)
    assert.deepEqual(Array.from(reloaded!.base!.payload), Array.from(ref.payload))
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
