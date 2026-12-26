import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import {
  Tier0ControlPlane,
  MemoryTransferCookieStore,
} from '../../src/tier0/control-plane.js'
import type { ProtocolState } from '../../src/core/types.js'
import { buildPositionParams } from '../helpers/goldens.js'

function createMockClient(initialState: ProtocolState = 'play') {
  const ee = new EventEmitter() as EventEmitter & { state: ProtocolState }
  ee.state = initialState
  return ee
}

test('Review Focus #2 (I03): chunk_batch_finished computes exact 7/3 parity and guards 0/0 NaN poisoning', () => {
  let now = 1000
  const sent: Array<{ name: string; params: Record<string, unknown> }> = []
  const client = createMockClient('play')
  const cp = new Tier0ControlPlane({ version: '1.21.4', clock: () => now })
  cp.attach(client, (name, params) => sent.push({ name, params }))

  // Stock-parity batch: A=2, w=1, elapsed=20, batchSize=5 -> m=4, c=4, A'=3, chunksPerTick=f32(7/3)
  client.emit('chunk_batch_start', {})
  now += 20
  client.emit('chunk_batch_finished', { batchSize: 5 })
  assert.equal(sent.length, 1)
  assert.equal(sent[0]!.name, 'chunk_batch_received')
  assert.equal(sent[0]!.params.chunksPerTick, Math.fround(7 / 3))
  assert.equal(cp.getChunkBatchState().weightedAverage, 3)

  // Singularity: batchSize=0 with elapsed=0 (0/0 -> NaN in stock Mineflayer!)
  client.emit('chunk_batch_start', {})
  client.emit('chunk_batch_finished', { batchSize: 0 })
  assert.equal(sent.length, 2)
  assert.ok(Number.isFinite(sent[1]!.params.chunksPerTick as number))
  assert.equal(cp.getChunkBatchState().weightedAverage, 3)

  // Finish without prior start + backward clock
  client.emit('chunk_batch_finished', { batchSize: 4 })
  assert.ok(Number.isFinite(sent[2]!.params.chunksPerTick as number))
  client.emit('chunk_batch_start', {})
  now -= 50
  client.emit('chunk_batch_finished', { batchSize: 4 })
  assert.ok(Number.isFinite(sent[3]!.params.chunksPerTick as number))

  cp.dispose()
})

test('position emits teleport_confirm then version-accurate position_look; worker lease keeps confirm in Tier 0', () => {
  // 1.20.4 (onGround bool)
  const sent1204: Array<{ name: string; params: Record<string, unknown> }> = []
  const c1204 = createMockClient('play')
  const cp1204 = new Tier0ControlPlane({ version: '1.20.4' })
  cp1204.attach(c1204, (name, params) => sent1204.push({ name, params }))
  c1204.emit('position', buildPositionParams('1.20.4', { x: 10, y: 64, z: -5, yaw: 90, pitch: 15, teleportId: 42 }))
  assert.deepEqual(sent1204.map((s) => s.name), ['teleport_confirm', 'position_look'])
  assert.equal(sent1204[0]!.params.teleportId, 42)
  assert.equal(sent1204[1]!.params.onGround, false)
  cp1204.dispose()

  // 1.21.4 (MovementFlags) + worker lease
  const sent1214: Array<{ name: string; params: Record<string, unknown> }> = []
  const c1214 = createMockClient('play')
  const cp1214 = new Tier0ControlPlane({ version: '1.21.4' })
  cp1214.attach(c1214, (name, params) => sent1214.push({ name, params }))
  c1214.emit('position', buildPositionParams('1.21.4', { x: 1, y: 70, z: 2, teleportId: 7 }))
  assert.deepEqual(sent1214[1]!.params.flags, { onGround: false, hasHorizontalCollision: false })

  sent1214.length = 0
  cp1214.setMovementLease('worker')
  c1214.emit('position', buildPositionParams('1.21.4', { x: 5, y: 70, z: 6, teleportId: 8 }))
  assert.deepEqual(sent1214.map((s) => s.name), ['teleport_confirm'])
  assert.equal(sent1214[0]!.params.teleportId, 8)
  cp1214.dispose()
})

test('tick_end (1.21.2+) and player_loaded (1.21.4+) obey exact cutoffs and suspend in CONFIGURATION', () => {
  // 1.21.1: zero tick_end, zero player_loaded
  const sent211: string[] = []
  const c211 = createMockClient('play')
  const cp211 = new Tier0ControlPlane({ version: '1.21.1', tickIntervalMs: 60000 })
  cp211.attach(c211, (name) => sent211.push(name))
  c211.emit('login', {})
  c211.emit('update_health', { health: 20 })
  cp211.runPlayTick()
  assert.deepEqual(sent211, [])
  cp211.dispose()

  // 1.21.4: emits tick_end in PLAY, suspends in CONFIGURATION, sends player_loaded once per life
  const sent214: string[] = []
  const c214 = createMockClient('play')
  const cp214 = new Tier0ControlPlane({ version: '1.21.4', tickIntervalMs: 60000 })
  cp214.attach(c214, (name) => sent214.push(name))
  c214.emit('login', {})
  cp214.runPlayTick()
  c214.emit('update_health', { health: 20 })
  c214.emit('update_health', { health: 18 }) // duplicate positive health must NOT re-send player_loaded
  assert.deepEqual(sent214, ['tick_end', 'player_loaded'])

  c214.state = 'configuration'
  c214.emit('start_configuration', {})
  cp214.runPlayTick()
  assert.deepEqual(sent214, ['tick_end', 'player_loaded'])
  cp214.dispose()
})

test('Review Focus #6: resource pack denial sends single UUID packet on 1.20.4+ and cookies persist across transfer', () => {
  const sent: Array<{ name: string; params: Record<string, unknown> }> = []
  const cookies = new MemoryTransferCookieStore()
  const transfers: Array<{ host: string; port: number }> = []
  const client = createMockClient('configuration')
  const cp = new Tier0ControlPlane({
    version: '1.21.4',
    cookieStore: cookies,
    resourcePackPolicy: { onConfiguration: 'decline', onPlay: 'decline' },
    onTransferRequest: (t) => transfers.push(t),
  })
  cp.attach(client, (name, params) => sent.push({ name, params }))

  client.emit('add_resource_pack', { uuid: '11111111-2222-3333-4444-555555555555', url: 'http://x', hash: '' })
  assert.equal(sent.length, 1)
  assert.deepEqual(sent[0], {
    name: 'resource_pack_receive',
    params: { uuid: '11111111-2222-3333-4444-555555555555', result: 1 },
  })

  // Cookies + transfer + ping/pong + settings particleStatus
  client.emit('store_cookie', { key: 'minecraft:session', value: Uint8Array.from([1, 2, 3]) })
  client.emit('cookie_request', { cookie: 'minecraft:session' })
  assert.equal(sent[1]!.name, 'cookie_response')
  assert.equal(sent[1]!.params.key, 'minecraft:session')
  assert.deepEqual(Array.from(sent[1]!.params.value as Uint8Array), [1, 2, 3])

  client.emit('ping', { id: 55 })
  assert.deepEqual(sent[2], { name: 'pong', params: { id: 55 } })

  client.emit('transfer', { host: 'lobby2.local', port: 25566 })
  assert.deepEqual(transfers, [{ host: 'lobby2.local', port: 25566 }])

  assert.equal(cp.buildClientSettings().particleStatus, 'all')
  cp.dispose()
})
