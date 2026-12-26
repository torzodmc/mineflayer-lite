import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { ScopeManager } from '../../src/tier1/scoped-client-proxy.js'
import { WriteArbiter } from '../../src/tier0/write-arbiter.js'
import { MemoryLedger } from '../../src/core/memory-accounting.js'
import { PayloadBudgetError } from '../../src/core/errors.js'
import { createMicroAutoModule } from '../../src/tier1/modules/micro-auto.js'

function makeHarness(version = '1.21.4') {
  const raw = new EventEmitter()
  const writes: Array<{ name: string; params: unknown }> = []
  const arbiter = new WriteArbiter({
    epoch: 'e-micro',
    sink: {
      state: 'play',
      write(name, params) {
        writes.push({ name, params })
      },
      writeRawBody() {},
    },
  })
  const manager = new ScopeManager({
    rawClient: raw,
    arbiter,
    ledger: new MemoryLedger(),
    botId: 'b-micro',
    epoch: 'e-micro',
    getProtocolState: () => 'play',
    getCurrentSeq: () => '1',
  })
  return { raw, writes, manager, version }
}

test('Tier 1 micro-auto validates hotbar slot, handles auto-fish with pause safety, and eats held food cleanly (V2-G04)', async () => {
  const { raw, writes, manager } = makeHarness('1.21.4')
  let seq = 0
  const mod = createMicroAutoModule({
    getNextUseSequence: () => ++seq,
    getSelfPose: () => ({
      x: 0,
      y: 64,
      z: 0,
      dx: 0,
      dy: 0,
      dz: 0,
      yaw: 90,
      pitch: 15,
      onGround: true,
      absolute: true,
    }),
  })
  assert.equal(mod.defaultCoexistence, 'suspend')

  const { proxy, makeHandle, reserve } = manager.createChildScope({
    moduleId: mod.id,
    coexistence: 'suspend',
    allowedPackets: new Set(['held_item_slot', 'use_item']),
    isReadOnly: false,
  })
  const cap = await mod.create({
    botId: 'b-micro',
    epoch: 'e-micro',
    version: '1.21.4',
    client: proxy,
    signal: proxy.mountSignal,
    reserveMemory: reserve,
  })
  const handle = makeHandle(cap)

  // Hotbar slot bounds check
  await assert.rejects(() => cap.selectHotbarSlot(9), PayloadBudgetError)
  await assert.rejects(() => cap.selectHotbarSlot(-1), PayloadBudgetError)
  await cap.selectHotbarSlot(3)
  assert.equal(writes[0]!.name, 'held_item_slot')
  assert.deepEqual(writes[0]!.params, { slotId: 3 })

  // Start auto-fish -> casts rod (1.21.4 use_item includes rotation)
  cap.startAutoFish({ recastDelayMs: 25, maxWaitMs: 5000 })
  await new Promise((r) => setTimeout(r, 15))
  assert.equal(writes.length, 2)
  assert.equal(writes[1]!.name, 'use_item')
  const castParams = writes[1]!.params as Record<string, unknown>
  assert.deepEqual(castParams.rotation, { x: 90, y: 15 })

  // Bobber spawns + splash velocity triggers reel-in and recast
  raw.emit('spawn_entity', { entityId: 901, type: 147, x: 2, y: 63, z: 0 })
  raw.emit('entity_velocity', { entityId: 901, velocityX: 0, velocityY: -2500, velocityZ: 0 })
  await new Promise((r) => setTimeout(r, 60))
  // Should have reeled in (write #3) and recast (write #4)
  assert.ok(writes.length >= 4, `Expected reel + recast writes, got ${writes.length}`)

  // Pause scope -> zero catch-up burst on events while paused!
  const countBeforePause = writes.length
  await handle.pause('tier2-handoff')
  raw.emit('entity_velocity', { entityId: 901, velocityX: 0, velocityY: -3000, velocityZ: 0 })
  await new Promise((r) => setTimeout(r, 40))
  assert.equal(writes.length, countBeforePause)
  await handle.resume()
  cap.stopAutoFish()

  // Eat held food resolves when update_health increases food
  raw.emit('update_health', { health: 20, food: 12, foodSaturation: 0 })
  const eatP = cap.eatHeldFood({ timeoutMs: 2000 })
  await new Promise((r) => setTimeout(r, 10))
  raw.emit('update_health', { health: 20, food: 20, foodSaturation: 5 })
  const eatRes = await eatP
  assert.deepEqual(eatRes, { completed: true, foodAfter: 20 })

  await handle.unmount('done')
  assert.equal(raw.eventNames().length, 0)
})
