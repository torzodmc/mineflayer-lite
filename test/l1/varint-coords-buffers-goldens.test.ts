import test from 'node:test'
import assert from 'node:assert/strict'
import mc from 'minecraft-protocol'
import {
  readUnsignedVarInt,
  readSignedVarInt,
  writeVarInt,
  readMapChunkCoords,
  readUnloadChunkCoords,
  readUpdateLightCoords,
} from '../../src/core/varint.js'
import {
  isTransferableExclusive,
  cloneExactView,
  prepareBridgeBytes,
} from '../../src/core/buffer-ownership.js'
import { PayloadBudgetError } from '../../src/core/errors.js'
import {
  serializeServerPacket,
  buildValidMapChunkParams,
  buildUnloadChunkParams,
  buildUpdateLightParams,
} from '../helpers/goldens.js'

const ALL_MATRIX_VERSIONS = ['1.20.2', '1.20.4', '1.21.1', '1.21.3', '1.21.4', '1.21.11', '26.1'] as const

test('VarInt codec handles 1..5 byte values and rejects >5-byte continuation bombs and truncations', () => {
  for (const v of [0, 1, 127, 128, 16383, 16384, 2097151, 2147483647, -1, -300, -2147483648]) {
    const encoded = writeVarInt(v)
    assert.ok(encoded.byteLength >= 1 && encoded.byteLength <= 5)
    const decoded = readSignedVarInt(encoded, 0)
    assert.equal(decoded.value, v | 0)
    assert.equal(decoded.size, encoded.byteLength)
  }

  // 6-byte continuation bomb
  const bomb = new Uint8Array([0x80, 0x80, 0x80, 0x80, 0x80, 0x01])
  assert.throws(() => readUnsignedVarInt(bomb), PayloadBudgetError)
  // Truncated
  assert.throws(() => readUnsignedVarInt(new Uint8Array([0x80, 0x80])), PayloadBudgetError)
  // Empty
  assert.throws(() => readUnsignedVarInt(new Uint8Array(0)), PayloadBudgetError)
})

test('U1/U14: raw coordinate extractors match NMP serializer across all 7 versions including 1.20.2 Z/X flip', () => {
  for (const version of ALL_MATRIX_VERSIONS) {
    // map_chunk negative coords
    const mapBuf = serializeServerPacket(version, 'play', 'map_chunk', buildValidMapChunkParams(version, -17, -42))
    const mapId = readUnsignedVarInt(mapBuf, 0)
    assert.deepEqual(readMapChunkCoords(mapBuf.subarray(mapId.size)), { x: -17, z: -42 }, `map_chunk failed for ${version}`)

    // unload_chunk Z/X on 1.20.2+
    const unloadBuf = serializeServerPacket(version, 'play', 'unload_chunk', buildUnloadChunkParams(version, -17, 42))
    const unloadId = readUnsignedVarInt(unloadBuf, 0)
    assert.deepEqual(
      readUnloadChunkCoords(unloadBuf.subarray(unloadId.size), version),
      { x: -17, z: 42 },
      `unload_chunk Z/X failed for ${version}`,
    )

    // update_light signed VarInt coords
    const lightBuf = serializeServerPacket(version, 'play', 'update_light', buildUpdateLightParams(-300, 512))
    const lightId = readUnsignedVarInt(lightBuf, 0)
    assert.deepEqual(
      readUpdateLightCoords(lightBuf.subarray(lightId.size)),
      { x: -300, z: 512 },
      `update_light VarInt failed for ${version}`,
    )
  }

  // Control check: pre-1.20.2 (1.20.1) unload_chunk uses X/Z order
  const oldUnload = serializeServerPacket('1.20.1', 'play', 'unload_chunk', { chunkX: -17, chunkZ: 42 })
  const oldId = readUnsignedVarInt(oldUnload, 0)
  assert.deepEqual(readUnloadChunkCoords(oldUnload.subarray(oldId.size), '1.20.1'), { x: -17, z: 42 })
})

test('U2: multi_block_change round-trips high block-state IDs and negative section coords across versions', () => {
  for (const version of ['1.20.2', '1.20.4', '1.21.1', '1.21.4', '1.21.11', '26.1'] as const) {
    const record = (1234 << 12) | ((3 << 8) | (5 << 4) | 7)
    const buf = serializeServerPacket(version, 'play', 'multi_block_change', {
      chunkCoordinates: { x: -2, y: -1, z: 4 },
      records: [record],
    })
    const deserializer = mc.createDeserializer({ state: mc.states.PLAY, isServer: false, version, customPackets: {} })
    const parsed = deserializer.parsePacketBuffer(buf)
    assert.equal(parsed.data.name, 'multi_block_change')
    assert.equal(parsed.data.params.chunkCoordinates.x, -2)
    assert.equal(parsed.data.params.chunkCoordinates.y, -1)
    assert.equal(parsed.data.params.chunkCoordinates.z, 4)
    assert.deepEqual(parsed.data.params.records, [record])
  }
})

test('U15: buffer ownership prevents detaching pooled, offset, or journal-retained views', () => {
  // Pooled Buffer.allocUnsafe is usually backed by an 8192-byte slab
  const pooled = Buffer.allocUnsafe(16)
  pooled.fill(0xab)
  if (pooled.byteOffset !== 0 || pooled.byteLength !== pooled.buffer.byteLength) {
    assert.equal(isTransferableExclusive(pooled), false)
  }
  const pooledPrep = prepareBridgeBytes(pooled, false)
  assert.notEqual(pooledPrep.bytes.buffer, pooled.buffer)
  assert.deepEqual(Array.from(pooledPrep.bytes), Array.from(pooled))

  // Retained journal exact buffer must be cloned, never transferred
  const journal = new Uint8Array([1, 2, 3, 4])
  assert.equal(isTransferableExclusive(journal), true)
  const retainedPrep = prepareBridgeBytes(journal, true)
  assert.notEqual(retainedPrep.bytes.buffer, journal.buffer)
  assert.equal(retainedPrep.transferList.length, 1)
  assert.equal(retainedPrep.transferList[0], retainedPrep.bytes.buffer)

  // Unretained exact buffer transfers directly without copy
  const owned = new Uint8Array([9, 8, 7])
  const ownedPrep = prepareBridgeBytes(owned, false)
  assert.equal(ownedPrep.bytes.buffer, owned.buffer)
  assert.equal(ownedPrep.transferList[0], owned.buffer)

  // Offset view clones only the exact visible slice
  const parent = new Uint8Array([10, 20, 30, 40, 50])
  const slice = parent.subarray(1, 4)
  assert.equal(isTransferableExclusive(slice), false)
  const cloned = cloneExactView(slice)
  assert.equal(isTransferableExclusive(cloned), true)
  assert.deepEqual(Array.from(cloned), [20, 30, 40])
})
