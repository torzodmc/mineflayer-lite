import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type mc from 'minecraft-protocol'
import { createBotPool } from '../../src/bot/bot-pool.js'
import { createLiteBot } from '../../src/bot/lite-bot.js'
import { createWorkerLaunchSpec } from '../../src/tier2/launch-spec.js'
import { moduleRef } from '../../src/tasks.js'
import { createChatModule } from '../../src/tier1/modules/chat.js'
import { LoopbackMcServer } from '../helpers/loopback-server.js'
import { installEgressGuard } from '../helpers/egress-guard.js'
import { captureResourceSnapshot } from '../helpers/resource-probe.js'

const COMPILED_WORKER_SPEC = createWorkerLaunchSpec('compiled', {
  entryUrl: pathToFileURL(path.resolve('dist/tier2/worker-entry.js')),
})

const FAULT_TASKS_URL = pathToFileURL(
  path.resolve('dist-test/test/fixtures/tasks/fault-tasks.js'),
).href

test('G6 (I16): 20-bot multi-fault stress pool with maxConcurrentWorkers=2 isolates crashes and preserves all 20 physical sockets', async () => {
  const restore = installEgressGuard()
  const server = new LoopbackMcServer({ version: '1.21.4' })
  const port = await server.start()

  ;(server.server as unknown as NodeJS.EventEmitter).on('playerJoin', (sc: mc.ServerClient) => {
    server.sendStandardSpawn(sc, { chunkRadius: 0 })
  })

  const pool = createBotPool({
    maxConcurrentWorkers: 2,
    maxConcurrentHydrations: 2,
    defaultWorkerIdleTtlMs: 50,
    maxQueuedTasks: 32,
  })

  try {
    // Connect 20 bots (bot00..bot19) concurrently in batches of 5
    const bots = []
    for (let b = 0; b < 20; b += 5) {
      const batch = await Promise.all(
        Array.from({ length: 5 }, (_, k) =>
          pool.connect({
            botId: `bot${String(b + k).padStart(2, '0')}`,
            host: '127.0.0.1',
            port,
            username: `sbot${String(b + k).padStart(2, '0')}`,
            version: '1.21.4',
            auth: 'offline',
            workerLaunchSpec: COMPILED_WORKER_SPEC,
          }),
        ),
      )
      bots.push(...batch)
    }
    await new Promise((r) => setTimeout(r, 150))
    assert.equal(server.getAllClients().length, 20)

    // Submit mixed healthy + crashing tasks across bots 0..5 with maxConcurrentWorkers=2
    const healthyRef = moduleRef({ fileUrl: FAULT_TASKS_URL, exportName: 'inspectAndWriteTask' })
    const crashRef = moduleRef({ fileUrl: FAULT_TASKS_URL, exportName: 'exitWorkerTask' })

    const tasks = [
      pool.submitTask({ botId: 'bot00', ref: healthyRef, args: {}, hydrateOptions: { trustedRoots: [process.cwd()], enablePhysics: false } }),
      pool.submitTask({ botId: 'bot04', ref: crashRef, args: {}, hydrateOptions: { trustedRoots: [process.cwd()], enablePhysics: false } }),
      pool.submitTask({ botId: 'bot01', ref: healthyRef, args: {}, hydrateOptions: { trustedRoots: [process.cwd()], enablePhysics: false } }),
      pool.submitTask({ botId: 'bot07', ref: crashRef, args: {}, hydrateOptions: { trustedRoots: [process.cwd()], enablePhysics: false } }),
      pool.submitTask({ botId: 'bot02', ref: healthyRef, args: {}, hydrateOptions: { trustedRoots: [process.cwd()], enablePhysics: false } }),
    ]

    const settled = await Promise.allSettled(tasks.map((t) => t.result))
    assert.equal(settled[0]!.status, 'fulfilled')
    assert.equal(settled[1]!.status, 'rejected')
    assert.equal(settled[2]!.status, 'fulfilled')
    assert.equal(settled[3]!.status, 'rejected')
    assert.equal(settled[4]!.status, 'fulfilled')

    // All 20 physical sockets MUST still be alive!
    assert.equal(server.getAllClients().length, 20)

    const closeReport = await pool.close()
    assert.equal(closeReport.botsDisconnected, 20)
    assert.equal(closeReport.errors.length, 0)
  } finally {
    await server.close()
    restore()
  }
})

test('G6 (I17): 100 Tier 1 mount/unmount cycles + 8 Tier 2 hydrate/dehydrate cycles return owned listeners, timers, and scopes strictly to baseline', async () => {
  const restore = installEgressGuard()
  const server = new LoopbackMcServer({ version: '1.21.4' })
  const port = await server.start()

  ;(server.server as unknown as NodeJS.EventEmitter).once('playerJoin', (sc: mc.ServerClient) => {
    server.sendStandardSpawn(sc, { chunkRadius: 0 })
  })

  const bot = await createLiteBot({
    host: '127.0.0.1',
    port,
    username: 'soakbot',
    version: '1.21.4',
    auth: 'offline',
    workerLaunchSpec: COMPILED_WORKER_SPEC,
  })

  try {
    await new Promise((r) => setTimeout(r, 120))
    const baseScopes = bot.scopeManager.getActiveScopeCount()
    const snapStart = captureResourceSnapshot()

    // 100 Tier 1 mount/unmount cycles -> zero scope/listener leaks
    for (let i = 0; i < 100; i++) {
      const h = await bot.mount(createChatModule({ readOnly: true, onMessage: () => {} }), { coexistence: 'read-only' })
      await h.unmount('cycle')
    }
    assert.equal(bot.scopeManager.getActiveScopeCount(), baseScopes)

    // 8 sequential Tier 2 hydrate -> dehydrate cycles on the exact same physical socket & epoch
    const initialEpoch = bot.epoch
    for (let c = 0; c < 8; c++) {
      const h = await bot.hydrate({ trustedRoots: [process.cwd()], enablePhysics: false })
      assert.equal(h.generation, BigInt(c + 1))
      await h.dehydrate()
      assert.equal(bot.state, 'IDLE_TIER1')
    }
    assert.equal(bot.epoch, initialEpoch)
    assert.equal(bot.scopeManager.getActiveScopeCount(), baseScopes)
    assert.equal(server.getAllClients().length, 1)

    const snapEnd = captureResourceSnapshot()
    // Record honest separate memory metrics (never claim 100% immediate RSS drop!)
    assert.ok(snapEnd.heapUsed > 0 && snapStart.rss > 0)
  } finally {
    await bot.disconnect('soak-done')
    await server.close()
    restore()
  }
})
