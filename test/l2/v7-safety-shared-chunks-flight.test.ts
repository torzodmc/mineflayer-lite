import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import {
  createBotPool,
  createWorkerLaunchSpec,
  loadFlightDump,
  replayFlightIntoVirtualClient,
  RateLimitError,
  type LiteBot,
} from '../../src/index.js'
import { VirtualNmpClient } from '../../src/tier2/virtual-nmp-client.js'
import { LoopbackMcServer } from '../helpers/loopback-server.js'
import { installEgressGuard } from '../helpers/egress-guard.js'

const WORKER_SPEC = createWorkerLaunchSpec('compiled', {
  entryUrl: pathToFileURL(path.resolve('dist/tier2/worker-entry.js')),
})

test('V7 L2: 10-bot SharedChunkPool dedup + hydration after peer disconnect + rate-limiter liveness + auto .mflite kick dump (V2-G01/V2-G02/V2-G03)', async () => {
  const guard = installEgressGuard()
  const server = new LoopbackMcServer({ version: '1.21.4' })
  const dumpDir = await mkdtemp(path.join(os.tmpdir(), 'mflite-v7-l2-'))
  const pool = createBotPool({
    maxConcurrentWorkers: 1,
    sharedChunks: { clusterId: 'hub-v7' },
  })

  try {
    const port = await server.start()
    server.server.on('playerJoin', (client) => {
      server.sendStandardSpawn(client, { chunkRadius: 1 })
    })

    let kickDumpPromiseResolve!: (p: string) => void
    const kickDumpPromise = new Promise<string>((resolve) => {
      kickDumpPromiseResolve = resolve
    })

    const bots: LiteBot[] = []
    for (let i = 0; i < 10; i++) {
      const bot = await pool.connect({
        botId: `v7-bot-${i}`,
        host: '127.0.0.1',
        port,
        username: `V7Bot${i}`,
        version: '1.21.4',
        auth: 'offline',
        workerLaunchSpec: WORKER_SPEC,
        rateLimit:
          i === 0
            ? {
                enabled: true,
                mode: 'reject',
                global: { capacity: 2, refillPerSec: 0.1 },
              }
            : undefined,
        flightRecorder:
          i === 2
            ? {
                dumpDir,
                autoDumpOn: ['kick'],
                onDumpWritten: (fp) => kickDumpPromiseResolve(fp),
              }
            : undefined,
      })
      bots.push(bot)
    }

    // Wait for all 10 bots to process all 9 chunks
    const deadline = Date.now() + 8000
    while (Date.now() < deadline) {
      const st = pool.sharedChunkPool!.getStats()
      if (st.totalColumnRefs >= 90) break
      await delay(30)
    }

    const stats = pool.sharedChunkPool!.getStats()
    assert.equal(stats.activeBots, 10)
    assert.equal(stats.uniqueBases, 9, `Expected 9 unique chunk bases, got ${stats.uniqueBases}`)
    assert.equal(stats.totalColumnRefs, 90)
    assert.ok(stats.deduplicatedBytesSaved > 0)

    // Disconnect bot1 -> bot0 still hydrates cleanly with all 9 chunks intact!
    await pool.disconnect(bots[1]!.botId, 'test-disconnect')
    assert.equal(pool.sharedChunkPool!.getStats().activeBots, 9)
    assert.equal(pool.sharedChunkPool!.getStats().uniqueBases, 9)

    const h = await bots[0]!.hydrate()
    assert.equal(bots[0]!.state, 'ACTIVE_TIER2')
    await h.dehydrate()
    assert.equal(bots[0]!.state, 'IDLE_TIER1')

    // V2-G01: Flood arm_animation past bot0's global capacity (2) -> 3rd rejects with RateLimitError,
    // while server keep_alive STILL gets an immediate Tier 0 response!
    await bots[0]!.client.write('arm_animation', { hand: 0 })
    await bots[0]!.client.write('arm_animation', { hand: 0 })
    await assert.rejects(() => bots[0]!.client.write('arm_animation', { hand: 0 }), RateLimitError)

    const bot0Client = server.getClient('V7Bot0')!
    const kaReply = new Promise<bigint>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('keep_alive reply timed out under rate-limit')), 3000)
      bot0Client.once('keep_alive', (p: { keepAliveId: bigint }) => {
        clearTimeout(t)
        resolve(BigInt(p.keepAliveId))
      })
    })
    bot0Client.write('keep_alive', { keepAliveId: 7777n })
    assert.equal(await kaReply, 7777n)

    // V2-G03: Kick bot2 -> auto .mflite dump written, loads with SHA-256 verification, replays offline!
    const bot2Client = server.getClient('V7Bot2')!
    bot2Client.write('kick_disconnect', {
      reason: { type: 'string', value: 'Kicked for V7 flight test' },
    })

    const dumpPath = await Promise.race([
      kickDumpPromise,
      delay(5000).then(() => {
        throw new Error('Timed out waiting for automatic .mflite kick dump')
      }),
    ])
    const loaded = await loadFlightDump(dumpPath)
    assert.equal(loaded.format, 'mflite-flight-v1')
    assert.equal(loaded.botId, 'v7-bot-2')
    assert.ok(loaded.entries.some((e) => e.name === 'kick_disconnect'))

    const vc = new VirtualNmpClient({
      epoch: loaded.epoch,
      generation: 1n,
      version: '1.21.4',
      protocolVersion: loaded.protocolVersion,
      username: 'V7Bot2',
      uuid: '00000000-0000-3000-8000-000000000003',
      initialState: 'login',
      onOutboundWrite: () => {},
      onChatRpc: () => {},
    })
    const report = replayFlightIntoVirtualClient(loaded, vc)
    assert.ok(report.replayedPackets > 0)
    assert.ok(report.stateTransitions >= 1)
  } finally {
    await pool.close()
    await server.close()
    await rm(dumpDir, { recursive: true, force: true })
    guard()
  }
})
