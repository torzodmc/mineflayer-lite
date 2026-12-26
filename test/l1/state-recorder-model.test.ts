import test from 'node:test'
import assert from 'node:assert/strict'
import { PassiveStateRecorder } from '../../src/recorder/state-recorder.js'
import { computeSchemaIdentity } from '../../src/tier0/schema-cache.js'
import { MemoryBudgetError } from '../../src/core/errors.js'
import { readUnsignedVarInt } from '../../src/core/varint.js'
import type { PacketRef } from '../../src/recorder/types.js'
import { serializeServerPacket, buildValidMapChunkParams } from '../helpers/goldens.js'

function makeRef(seq: number, name: string, phase: 'login' | 'configuration' | 'play', params?: unknown, rawBuf?: Buffer): PacketRef {
  if (rawBuf) {
    const { value, size } = readUnsignedVarInt(rawBuf, 0)
    return {
      epoch: 'e-rec',
      seq: String(seq),
      observedMonoMs: seq,
      observedWallMs: 1700000000000 + seq,
      phase,
      name,
      numericId: value,
      idBytes: new Uint8Array(rawBuf.subarray(0, size)),
      payload: new Uint8Array(rawBuf.subarray(size)),
      params,
      bundleDepth: 0,
    }
  }
  return {
    epoch: 'e-rec',
    seq: String(seq),
    observedMonoMs: seq,
    observedWallMs: 1700000000000 + seq,
    phase,
    name,
    numericId: 1,
    idBytes: new Uint8Array([1]),
    payload: new Uint8Array([0]),
    params,
    bundleDepth: 0,
  }
}

test('U06/U07/U09: PassiveStateRecorder freezes boundary S, buffers contiguous live FIFO, handles resets and tail overflow', async () => {
  const schema = computeSchemaIdentity('1.21.4')
  const rec = new PassiveStateRecorder({
    epoch: 'e-rec',
    username: 'bot0',
    schema,
    entityMode: 'players-only',
    maxTailRecords: 30,
    maxTailBytes: 1024 * 1024,
    mandatoryChannels: new Set(['minecraft:brand']),
  })

  // Configuration -> PLAY -> chunks -> game_state_change keyed by reason -> position
  rec.recordStateTransition('login', 'configuration', '1')
  rec.recordInbound(makeRef(2, 'registry_data', 'configuration'))
  rec.recordInbound(makeRef(3, 'finish_configuration', 'configuration'))
  rec.recordStateTransition('configuration', 'play', '4')
  rec.recordInbound(makeRef(5, 'login', 'play', { entityId: 1, worldName: 'minecraft:overworld' }))
  const chunkBuf = serializeServerPacket('1.21.4', 'play', 'map_chunk', buildValidMapChunkParams('1.21.4', 0, 0))
  rec.recordInbound(makeRef(6, 'map_chunk', 'play', undefined, chunkBuf))
  rec.recordInbound(makeRef(7, 'game_state_change', 'play', { reason: 3, gameMode: 0 }))
  rec.recordInbound(makeRef(8, 'game_state_change', 'play', { reason: 7, gameMode: 1 })) // rain level must NOT overwrite gameMode reason 3
  rec.recordInbound(makeRef(9, 'position', 'play', { x: 8, y: 64, z: 8, yaw: 0, pitch: 0, flags: 0, teleportId: 1 }))

  // Freeze boundary S = 9
  const frozen = await rec.freezeBoundary()
  assert.equal(frozen.boundarySeq, '9')
  assert.equal(frozen.columns.length, 1)
  assert.ok(frozen.snapshot.singletons.gameEvents['3'])
  assert.ok(frozen.snapshot.singletons.gameEvents['7'])
  assert.equal(frozen.snapshot.singletons.localPose.absolute, true)
  assert.equal(frozen.snapshot.singletons.localPose.position.x, 8)

  // Live packets arriving AFTER freeze go strictly into liveFifo with seq > S
  for (let s = 10; s <= 25; s++) {
    rec.recordInbound(makeRef(s, 'update_time', 'play', { age: BigInt(s), time: BigInt(s) }))
  }
  assert.equal(frozen.liveFifo.length, 16)
  assert.equal(frozen.liveFifo[0]!.seq, '10')
  assert.equal(frozen.liveFifo[15]!.seq, '25')

  // Tail overflow MUST throw MemoryBudgetError (never silent drop!)
  assert.throws(() => {
    for (let s = 26; s <= 45; s++) {
      rec.recordInbound(makeRef(s, 'update_time', 'play', { age: BigInt(s), time: BigInt(s) }))
    }
  }, MemoryBudgetError)

  frozen.releaseFifo()

  // Unknown mandatory custom channel sets keyedServerState=false (U12)
  rec.recordInbound(makeRef(100, 'custom_payload', 'play', { channel: 'bungeecord:custom_mod' }))
  assert.equal(rec.getCompleteness().keyedServerState, false)

  // Reconfiguration bumps configurationGeneration without losing cookies
  rec.recordInbound(makeRef(101, 'store_cookie', 'play', { key: 'k1', value: new Uint8Array([7, 8]) }))
  rec.recordStateTransition('play', 'configuration', '102')
  const frozen2 = await rec.freezeBoundary()
  assert.equal(frozen2.snapshot.configuration.generation, 2)
  assert.equal(frozen2.snapshot.configuration.ordered.length, 0)
  assert.deepEqual(Array.from(frozen2.snapshot.configuration.cookies.k1!.value), [7, 8])
  frozen2.releaseFifo()
})

test('U06: 100 seeded x 200 mixed-op deterministic model reduction maintains consistent checkpoint invariants', async () => {
  const schema = computeSchemaIdentity('1.21.4')
  for (let seed = 1; seed <= 100; seed++) {
    let rng = seed * 2654435761 >>> 0
    const next = () => {
      rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0
      return rng
    }
    const rec = new PassiveStateRecorder({ epoch: `seed-${seed}`, username: 'u', schema })
    let seq = 0
    rec.recordInbound(makeRef(++seq, 'login', 'play', { entityId: 1, worldName: 'minecraft:overworld' }))
    for (let op = 0; op < 200; op++) {
      const k = next() % 5
      if (k === 0) {
        rec.recordInbound(makeRef(++seq, 'position', 'play', { x: next() % 32, y: 64, z: next() % 32, flags: 0, teleportId: op }))
      } else if (k === 1) {
        rec.recordInbound(makeRef(++seq, 'window_items', 'play', { windowId: 0, stateId: op, items: [], carriedItem: null }))
      } else if (k === 2) {
        rec.recordInbound(makeRef(++seq, 'player_info', 'play', { data: [{ uuid: `p-${op % 4}` }] }))
      } else if (k === 3) {
        rec.recordInbound(makeRef(++seq, 'update_health', 'play', { health: 20, food: 20, foodSaturation: 5 }))
      } else {
        rec.recordInbound(makeRef(++seq, 'scoreboard_score', 'play', { itemName: 's', scoreName: 'o', value: op }))
      }
    }
    const frozen = await rec.freezeBoundary()
    assert.equal(frozen.boundarySeq, String(seq))
    assert.equal(frozen.snapshot.singletons.localPose.absolute, true)
    frozen.releaseFifo()
  }
})
