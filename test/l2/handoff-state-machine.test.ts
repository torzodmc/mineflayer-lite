import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type mc from 'minecraft-protocol'
import { createLiteBot } from '../../src/bot/lite-bot.js'
import { createWorkerLaunchSpec } from '../../src/tier2/launch-spec.js'
import { moduleRef } from '../../src/tasks.js'
import { LoopbackMcServer } from '../helpers/loopback-server.js'
import { installEgressGuard } from '../helpers/egress-guard.js'

const COMPILED_WORKER_SPEC = createWorkerLaunchSpec('compiled', {
  entryUrl: pathToFileURL(path.resolve('dist/tier2/worker-entry.js')),
})

const FAULT_TASKS_URL = pathToFileURL(
  path.resolve('dist-test/test/fixtures/tasks/fault-tasks.js'),
).href

for (const version of ['1.20.4', '1.21.4', '26.1'] as const) {
  test(`G3 (C02/C03/C04/C06/C13): Option A* hydrate -> task -> dehydrate -> rehydrate on ${version}`, async () => {
    const restore = installEgressGuard()
    const server = new LoopbackMcServer({ version })
    const port = await server.start()

    ;(server.server as unknown as NodeJS.EventEmitter).once('playerJoin', (sc: mc.ServerClient) => {
      server.sendStandardSpawn(sc, { chunkRadius: 0, x: 8, y: 64, z: 8 })
    })

    const bot = await createLiteBot({
      host: '127.0.0.1',
      port,
      username: 'optabot',
      version,
      auth: 'offline',
      workerLaunchSpec: COMPILED_WORKER_SPEC,
    })

    try {
      await new Promise((r) => setTimeout(r, 120))
      const initialEpoch = bot.epoch
      const initialKeepAlives = server.getServerbound('keep_alive').length

      // Hydrate generation 1
      const handle1 = await bot.hydrate({
        trustedRoots: [process.cwd()],
        enablePhysics: false,
        mainHandlers: {
          echo: (val: unknown) => ({ echoed: val }),
        },
      })
      assert.equal(bot.state, 'ACTIVE_TIER2')
      assert.equal(handle1.generation, 1n)
      assert.equal(handle1.readyReport.spawnCount, 1)

      // Execute task sending an allowed write, attempting a forbidden reserved write, and calling main RPC
      const progress: unknown[] = []
      const taskHandle = handle1.runTask<
        { sendArm?: boolean; tryReserved?: boolean; callMainVal?: number },
        { entityId: number | null; posX: number; posY: number; posZ: number; mainEcho?: unknown }
      >(
        moduleRef({ fileUrl: FAULT_TASKS_URL, exportName: 'inspectAndWriteTask' }),
        { sendArm: version !== '26.1', tryReserved: true, callMainVal: 77 },
      )
      taskHandle.onProgress((p) => progress.push(p))
      const res = await taskHandle.result

      assert.equal(Math.floor(res.posX), 8)
      assert.equal(Math.floor(res.posY), 64)
      assert.deepEqual(res.mainEcho, { echoed: 77 })
      assert.equal(progress.length, 1)

      await new Promise((r) => setTimeout(r, 80))
      // C03/C06: reserved keep_alive from Worker MUST be filtered (never reaches server!)
      assert.equal(server.getServerbound('keep_alive').length, initialKeepAlives)
      if (version !== '26.1') {
        assert.ok(server.getServerbound('arm_animation').length >= 1, 'ordinary post-COMMIT write must reach server')
      }

      // C04/C13: Dehydrate returns cleanly to IDLE_TIER1 on the EXACT same physical socket & epoch
      await handle1.dehydrate()
      assert.equal(bot.state, 'IDLE_TIER1')
      assert.equal(bot.epoch, initialEpoch)
      assert.equal(server.getAllClients().length, 1, 'physical socket must stay connected')

      // Re-hydrate generation 2 on same epoch (I6)
      const handle2 = await bot.hydrate({
        trustedRoots: [process.cwd()],
        enablePhysics: false,
      })
      assert.equal(handle2.generation, 2n)
      assert.equal(bot.epoch, initialEpoch)
      await handle2.dehydrate()
      assert.equal(bot.state, 'IDLE_TIER1')
    } finally {
      await bot.disconnect('test-done')
      await server.close()
      restore()
    }
  })
}
