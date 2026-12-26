import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type mc from 'minecraft-protocol'
import { createLiteBot } from '../../src/bot/lite-bot.js'
import { createWorkerLaunchSpec } from '../../src/tier2/launch-spec.js'
import { moduleRef } from '../../src/tasks.js'
import { HydrationError } from '../../src/core/errors.js'
import { LoopbackMcServer } from '../helpers/loopback-server.js'
import { buildEmptySlot, buildPositionParams } from '../helpers/goldens.js'
import { installEgressGuard } from '../helpers/egress-guard.js'

const COMPILED_WORKER_SPEC = createWorkerLaunchSpec('compiled', {
  entryUrl: pathToFileURL(path.resolve('dist/tier2/worker-entry.js')),
})

const FAULT_TASKS_URL = pathToFileURL(
  path.resolve('dist-test/test/fixtures/tasks/fault-tasks.js'),
).href

async function waitForState(bot: { state: string }, expected: string, timeoutMs = 6000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (bot.state !== expected && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 40))
  }
  assert.equal(bot.state, expected, `expected bot.state=${expected}, got ${bot.state}`)
}

test('G4 (C09/C10/I12): Worker uncaught throw, process.exit(1), and infinite loop are terminated while physical socket survives', async () => {
  const restore = installEgressGuard()
  const server = new LoopbackMcServer({ version: '1.21.4' })
  const port = await server.start()

  ;(server.server as unknown as NodeJS.EventEmitter).once('playerJoin', (sc: mc.ServerClient) => {
    server.sendStandardSpawn(sc, { chunkRadius: 0 })
  })

  const bot = await createLiteBot({
    host: '127.0.0.1',
    port,
    username: 'crashbot',
    version: '1.21.4',
    auth: 'offline',
    workerLaunchSpec: COMPILED_WORKER_SPEC,
    heartbeatIntervalMs: 250,
    heartbeatMissLimit: 2,
  })

  try {
    await new Promise((r) => setTimeout(r, 120))

    // 1. Uncaught exception inside Worker
    const h1 = await bot.hydrate({ trustedRoots: [process.cwd()], enablePhysics: false })
    const t1 = h1.runTask(moduleRef({ fileUrl: FAULT_TASKS_URL, exportName: 'uncaughtCrashTask' }), {})
    await assert.rejects(() => t1.result)
    await waitForState(bot, 'IDLE_TIER1')
    assert.equal(server.getAllClients().length, 1, 'physical socket survives uncaught worker crash')

    // 2. Hard process.exit(1) inside Worker
    const h2 = await bot.hydrate({ trustedRoots: [process.cwd()], enablePhysics: false })
    const t2 = h2.runTask(moduleRef({ fileUrl: FAULT_TASKS_URL, exportName: 'exitWorkerTask' }), {})
    await assert.rejects(() => t2.result)
    await waitForState(bot, 'IDLE_TIER1')
    assert.equal(server.getAllClients().length, 1, 'physical socket survives worker exit(1)')

    // 3. Infinite CPU loop killed by parent heartbeat watchdog
    const h3 = await bot.hydrate({ trustedRoots: [process.cwd()], enablePhysics: false })
    const t3 = h3.runTask(moduleRef({ fileUrl: FAULT_TASKS_URL, exportName: 'infiniteLoopTask' }), {})
    await assert.rejects(() => t3.result)
    await waitForState(bot, 'IDLE_TIER1', 8000)
    assert.equal(server.getAllClients().length, 1, 'physical socket survives watchdog kill')
  } finally {
    await bot.disconnect('done')
    await server.close()
    restore()
  }
})

test('G4 (C05/C07/C08/I10/I11): Movement crash recovery sends single position_look; click-in-flight crash quarantines until window_items resync; reconfiguration preserves exact 1 ack', async () => {
  const restore = installEgressGuard()
  const server = new LoopbackMcServer({ version: '1.21.4' })
  const port = await server.start()

  ;(server.server as unknown as NodeJS.EventEmitter).once('playerJoin', (sc: mc.ServerClient) => {
    server.sendStandardSpawn(sc, { chunkRadius: 0 })
  })

  const bot = await createLiteBot({
    host: '127.0.0.1',
    port,
    username: 'recovbot',
    version: '1.21.4',
    auth: 'offline',
    workerLaunchSpec: COMPILED_WORKER_SPEC,
  })

  try {
    await new Promise((r) => setTimeout(r, 120))
    const sc = server.getClient('recovbot')!

    // 1. Movement crash recovery (C07 / I10): send authoritative position while Worker holds lease, then kill Worker
    const h1 = await bot.hydrate({ trustedRoots: [process.cwd()], enablePhysics: false })
    const posLookBefore = server.getServerbound('position_look').length
    const tpConfirmBefore = server.getServerbound('teleport_confirm').length

    sc.write('position', buildPositionParams('1.21.4', { x: 12, y: 70, z: 12, teleportId: 99 }))
    await new Promise((r) => setTimeout(r, 60))
    // Tier 0 MUST have sent teleport_confirm immediately even while Worker held movement lease
    assert.equal(server.getServerbound('teleport_confirm').length, tpConfirmBefore + 1)

    const t1 = h1.runTask(moduleRef({ fileUrl: FAULT_TASKS_URL, exportName: 'exitWorkerTask' }), {})
    await assert.rejects(() => t1.result)
    await waitForState(bot, 'IDLE_TIER1')
    await new Promise((r) => setTimeout(r, 60))
    // Crash recovery MUST complete ONE authoritative position_look since Worker never answered
    assert.equal(server.getServerbound('position_look').length, posLookBefore + 1)

    // 2. Click-in-flight crash quarantine (C08 / I11)
    const h2 = await bot.hydrate({ trustedRoots: [process.cwd()], enablePhysics: false })
    const t2 = h2.runTask(moduleRef({ fileUrl: FAULT_TASKS_URL, exportName: 'clickThenCrashTask' }), {})
    await assert.rejects(() => t2.result)
    await waitForState(bot, 'IDLE_TIER1')
    assert.equal(bot.quarantineReason, 'needsInventoryResync')
    await assert.rejects(() => bot.hydrate({ trustedRoots: [process.cwd()] }), HydrationError)

    // Authoritative window_items resync clears quarantine cleanly
    const empty = buildEmptySlot('1.21.4')
    sc.write('window_items', {
      windowId: 0,
      stateId: 2,
      items: Array.from({ length: 46 }, () => empty),
      carriedItem: empty,
    })
    await new Promise((r) => setTimeout(r, 60))
    assert.equal(bot.quarantineReason, null)

    // 3. Reconfiguration during ACTIVE_TIER2 (C05 / Review Focus #4)
    const h3 = await bot.hydrate({ trustedRoots: [process.cwd()], enablePhysics: false })
    const cfgAckBefore = server.getServerbound('configuration_acknowledged').length
    await server.triggerReconfiguration(sc)
    assert.equal(server.getServerbound('configuration_acknowledged').length, cfgAckBefore + 1)
    await h3.dehydrate()
  } finally {
    await bot.disconnect('done')
    await server.close()
    restore()
  }
})
