import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import {
  createLiteBot,
  createWorkerLaunchSpec,
  moduleRef,
  type TransferEvent,
} from '../../src/index.js'
import type { InspectBlockArgs, InspectBlockResult } from '../fixtures/tasks/inspect-block.js'
import { LoopbackMcServer } from '../helpers/loopback-server.js'
import { installEgressGuard } from '../helpers/egress-guard.js'

const WORKER_SPEC = createWorkerLaunchSpec('compiled', {
  entryUrl: pathToFileURL(path.resolve('dist/tier2/worker-entry.js')),
})
const INSPECT_TASK_URL = pathToFileURL(path.resolve('dist-test/test/fixtures/tasks/inspect-block.js')).href
const inspectTask = moduleRef({ fileUrl: INSPECT_TASK_URL, exportName: 'inspectBlockTask' })

test('V9 L2 (U9): automatic transfer during ACTIVE_TIER2 revokes old Worker, preserves TransferCookieStore with intent 3, and wipes old world state (V2-G05)', async () => {
  const restoreEgress = installEgressGuard()
  const server1 = new LoopbackMcServer({ version: '1.21.4' })
  const server2 = new LoopbackMcServer({ version: '1.21.4' })

  try {
    const [port1, port2] = await Promise.all([server1.start(), server2.start()])

    // Server 1 has a stone wall at (10, 64, 8)
    server1.server.on('playerJoin', (client) => {
      server1.sendStandardSpawn(client, {
        chunkRadius: 1,
        x: 8,
        y: 64,
        z: 8,
        wallAt: [{ x: 10, y: 64, z: 8 }],
      })
    })

    // Server 2 tracks nextState === 3 and requests cookie 'mc:xfer-token'
    let server2NextState = 0
    let server2CookieResolve!: (payload: Uint8Array | null) => void
    const server2CookiePromise = new Promise<Uint8Array | null>((r) => {
      server2CookieResolve = r
    })
    ;(server2.server as unknown as NodeJS.EventEmitter).on('connection', (c: { once(ev: string, fn: (p: { nextState?: number }) => void): void }) => {
      c.once('set_protocol', (p) => {
        server2NextState = p?.nextState ?? 0
      })
    })
    server2.server.on('playerJoin', (client) => {
      // Clean flat world on server 2 (NO stone wall at 10, 64, 8!)
      server2.sendStandardSpawn(client, { chunkRadius: 1, x: 8, y: 64, z: 8 })
      client.once('cookie_response', (p: { key?: string; value?: Buffer | null }) => {
        if (p?.key === 'mc:xfer-token') {
          server2CookieResolve(p.value ? new Uint8Array(p.value) : null)
        }
      })
      client.write('cookie_request', { cookie: 'mc:xfer-token' })
    })

    let transferResolve!: (ev: TransferEvent) => void
    const transferDone = new Promise<TransferEvent>((r) => {
      transferResolve = r
    })

    const bot = await createLiteBot({
      host: '127.0.0.1',
      port: port1,
      username: 'u9bot',
      version: '1.21.4',
      auth: 'offline',
      autoTransfer: true,
      onTransfer: (ev) => transferResolve(ev),
      workerLaunchSpec: WORKER_SPEC,
    })

    try {
      await delay(150)
      const epochBefore = bot.epoch
      const s1Client = server1.getClient('u9bot')!

      // Store transfer cookie on server 1
      s1Client.write('store_cookie', { key: 'mc:xfer-token', value: Buffer.from([1, 2, 3, 4]) })
      await delay(40)

      // Hydrate live Tier 2 Worker on server 1 and verify stone wall exists on server 1
      const h1 = await bot.hydrate()
      assert.equal(bot.state, 'ACTIVE_TIER2')
      const s1Block = await h1.runTask<InspectBlockArgs, InspectBlockResult>(inspectTask, { x: 10, y: 64, z: 8 }).result
      assert.equal(s1Block.blockName, 'stone')

      // Trigger server 1 transfer packet WHILE bot is in ACTIVE_TIER2!
      s1Client.write('transfer', { host: '127.0.0.1', port: port2 })

      const xferEv = await Promise.race([
        transferDone,
        delay(8000).then(() => {
          throw new Error('Timed out waiting for automatic U9 transfer')
        }),
      ])

      assert.equal(xferEv.fromEpoch, epochBefore)
      assert.notEqual(xferEv.toEpoch, epochBefore)
      assert.equal(bot.epoch, xferEv.toEpoch)
      assert.equal(server2NextState, 3, 'Destination server MUST receive handshake intent 3')

      const cookieBytes = await Promise.race([
        server2CookiePromise,
        delay(3000).then(() => {
          throw new Error('Timed out waiting for cookie_response on server 2')
        }),
      ])
      assert.deepEqual(Array.from(cookieBytes ?? []), [1, 2, 3, 4])

      // Wait briefly for server 2 chunks then hydrate fresh Worker on server 2 -> NO leftover stone wall!
      await delay(150)
      const h2 = await bot.hydrate()
      const s2Block = await h2.runTask<InspectBlockArgs, InspectBlockResult>(inspectTask, { x: 10, y: 64, z: 8 }).result
      assert.notEqual(s2Block.blockName, 'stone', 'Old server 1 stone wall MUST be wiped after transfer')
      await h2.dehydrate()
    } finally {
      await bot.disconnect('u9-done')
    }
  } finally {
    await Promise.all([server1.close(), server2.close()])
    restoreEgress()
  }
})
