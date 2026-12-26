import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import {
  createLiteBot,
  createWorkerLaunchSpec,
  moduleRef,
} from '../../src/index.js'
import { LoopbackMcServer } from '../helpers/loopback-server.js'
import { installEgressGuard } from '../helpers/egress-guard.js'

const WORKER_SPEC = createWorkerLaunchSpec('compiled', {
  entryUrl: pathToFileURL(path.resolve('dist/tier2/worker-entry.js')),
})
const FAULT_URL = pathToFileURL(path.resolve('dist-test/test/fixtures/tasks/fault-tasks.js')).href
const inspectAndWriteRef = moduleRef({ fileUrl: FAULT_URL, exportName: 'inspectAndWriteTask' })
const exitWorkerRef = moduleRef({ fileUrl: FAULT_URL, exportName: 'exitWorkerTask' })
const infiniteLoopRef = moduleRef({ fileUrl: FAULT_URL, exportName: 'infiniteLoopTask' })

for (const version of ['1.20.4', '1.21.4', '26.1'] as const) {
  test(`V10 L2 (${version}): Option A** sab-ring hydrate -> task -> dehydrate -> rehydrate with 64 KiB wrap-around ring (V2-G06)`, async () => {
    const restoreEgress = installEgressGuard()
    const server = new LoopbackMcServer({ version })

    try {
      const port = await server.start()
      server.server.on('playerJoin', (client) => {
        server.sendStandardSpawn(client, { chunkRadius: 1, x: 8, y: 64, z: 8 })
      })

      const bot = await createLiteBot({
        host: '127.0.0.1',
        port,
        username: `sab_${version.replace(/\./g, '')}`,
        version,
        auth: 'offline',
        workerLaunchSpec: WORKER_SPEC,
      })

      try {
        const spawnDeadline = Date.now() + 5000
        while (Date.now() < spawnDeadline && !bot.controlPlane.getAuthoritativePose()) {
          await delay(25)
        }
        // Generation 1 over tiny 64 KiB SAB ring (forces wrap-around + fallback!)
        const h1 = await bot.hydrate({
          transportMode: 'sab-ring',
          sabRingBytes: 65536,
          mainHandlers: { echo: (v: unknown) => Number(v) * 2 },
        })
        assert.equal(bot.state, 'ACTIVE_TIER2')
        const res1 = (await h1.runTask(inspectAndWriteRef, { sendArm: true, callMainVal: 21 }, { allowMainMethods: ['echo'] }).result) as {
          posX: number
          mainEcho: number
        }
        assert.equal(res1.posX, 8)
        assert.equal(res1.mainEcho, 42)
        await h1.dehydrate()
        assert.equal(bot.state, 'IDLE_TIER1')

        // Generation 2 re-hydration over SAB ring
        const h2 = await bot.hydrate({ transportMode: 'sab-ring', sabRingBytes: 65536 })
        assert.equal(h2.generation, 2n)
        await h2.dehydrate()
        assert.equal(bot.state, 'IDLE_TIER1')
      } finally {
        await bot.disconnect('sab-done')
      }
    } finally {
      await server.close()
      restoreEgress()
    }
  })
}

test('V10 L2 (Review Focus #7): Worker exit & infinite-loop crash during sab-ring closes ring cleanly without deadlock and preserves physical socket (V2-G06)', async () => {
  const restoreEgress = installEgressGuard()
  const server = new LoopbackMcServer({ version: '1.21.4' })

  try {
    const port = await server.start()
    server.server.on('playerJoin', (client) => {
      server.sendStandardSpawn(client, { chunkRadius: 1 })
    })

    const bot = await createLiteBot({
      host: '127.0.0.1',
      port,
      username: 'sabcrash',
      version: '1.21.4',
      auth: 'offline',
      workerLaunchSpec: WORKER_SPEC,
      heartbeatIntervalMs: 200,
      heartbeatMissLimit: 3,
    })

    try {
      const spawnDeadline = Date.now() + 5000
      while (Date.now() < spawnDeadline && !bot.controlPlane.getAuthoritativePose()) {
        await delay(25)
      }
      // 1. Sudden process.exit(1) while hydrated on sab-ring
      const h1 = await bot.hydrate({ transportMode: 'sab-ring', sabRingBytes: 65536 })
      await assert.rejects(() => h1.runTask(exitWorkerRef, {}).result)
      await delay(150)
      assert.equal(bot.state, 'IDLE_TIER1')

      // 2. Infinite loop caught by heartbeat watchdog while on sab-ring
      const h2 = await bot.hydrate({ transportMode: 'sab-ring', sabRingBytes: 65536 })
      await assert.rejects(() => h2.runTask(infiniteLoopRef, {}).result)
      await delay(150)
      assert.equal(bot.state, 'IDLE_TIER1')

      // Physical socket STILL alive: verify keep_alive round-trip!
      const sClient = server.getClient('sabcrash')!
      const kaReply = new Promise<bigint>((resolve, reject) => {
        const t = setTimeout(() => reject(new Error('keep_alive reply timed out')), 3000)
        sClient.once('keep_alive', (p: { keepAliveId: bigint }) => {
          clearTimeout(t)
          resolve(BigInt(p.keepAliveId))
        })
      })
      sClient.write('keep_alive', { keepAliveId: 9090n })
      assert.equal(await kaReply, 9090n)
    } finally {
      await bot.disconnect('done')
    }
  } finally {
    await server.close()
    restoreEgress()
  }
})
