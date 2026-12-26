import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { performance } from 'node:perf_hooks'
import { createBotPool, createWorkerLaunchSpec } from '../dist/index.js'
import { LoopbackMcServer } from '../dist-test/test/helpers/loopback-server.js'

const VERSION = '1.21.4'
const COUNTS = [1, 10, 25, 50]
const COMPILED_SPEC = createWorkerLaunchSpec('compiled', {
  entryUrl: pathToFileURL(path.resolve('dist/tier2/worker-entry.js')),
})

function memMb() {
  const m = process.memoryUsage()
  return {
    rssMb: Number((m.rss / 1048576).toFixed(2)),
    heapUsedMb: Number((m.heapUsed / 1048576).toFixed(2)),
    heapTotalMb: Number((m.heapTotal / 1048576).toFixed(2)),
    externalMb: Number((m.external / 1048576).toFixed(2)),
    arrayBuffersMb: Number((m.arrayBuffers / 1048576).toFixed(2)),
  }
}

async function runScenario(botCount) {
  const server = new LoopbackMcServer({ version: VERSION })
  const port = await server.start()
  server.server.on('playerJoin', (sc) => {
    // Send 9 schema-valid chunks (radius 1) + standard login/position/inventory/health
    server.sendStandardSpawn(sc, { chunkRadius: 1 })
  })

  const before = memMb()
  const pool = createBotPool({
    maxConcurrentWorkers: 2,
    maxConcurrentHydrations: 2,
    defaultWorkerIdleTtlMs: 100,
    memoryBudget: {
      poolLimits: {
        isolateBytes: 512 * 1024 * 1024,
        modelBytes: 512 * 1024 * 1024,
        queuedBytes: 256 * 1024 * 1024,
        journalBytes: 256 * 1024 * 1024,
        externalBytes: 256 * 1024 * 1024,
      },
      perBotLimits: {
        isolateBytes: 256 * 1024 * 1024,
        modelBytes: 64 * 1024 * 1024,
        queuedBytes: 64 * 1024 * 1024,
        journalBytes: 64 * 1024 * 1024,
        externalBytes: 64 * 1024 * 1024,
      },
      queueOverflow: 'reject',
      journalOverflow: 'disconnect-bot',
    },
  })

  const t0 = performance.now()
  for (let i = 0; i < botCount; i += 5) {
    const end = Math.min(botCount, i + 5)
    await Promise.all(
      Array.from({ length: end - i }, (_, k) =>
        pool.connect({
          botId: `bench-${i + k}`,
          host: '127.0.0.1',
          port,
          username: `bench${i + k}`,
          version: VERSION,
          auth: 'offline',
          workerLaunchSpec: COMPILED_SPEC,
        }),
      ),
    )
  }
  await new Promise((r) => setTimeout(r, 250))
  const connectElapsedMs = Number((performance.now() - t0).toFixed(1))
  const afterIdle = memMb()

  // Measure 2 sequential cold Worker hydrations + dehydrations on the live fleet
  const hydrateLatencies = []
  const sampleBots = pool.list().slice(0, Math.min(2, botCount))
  for (const bot of sampleBots) {
    const ht0 = performance.now()
    const h = await bot.hydrate({ trustedRoots: [process.cwd()], enablePhysics: false })
    hydrateLatencies.push(Number((performance.now() - ht0).toFixed(1)))
    await h.dehydrate()
  }
  const afterHydrate = memMb()

  await pool.close()
  await server.close()
  await new Promise((r) => setTimeout(r, 100))
  const afterClose = memMb()

  return {
    botCount,
    connectElapsedMs,
    deltaRssIdleMb: Number((afterIdle.rssMb - before.rssMb).toFixed(2)),
    deltaHeapIdleMb: Number((afterIdle.heapUsedMb - before.heapUsedMb).toFixed(2)),
    deltaRssPerBotMb: Number(((afterIdle.rssMb - before.rssMb) / botCount).toFixed(2)),
    hydrateLatenciesMs: hydrateLatencies,
    before,
    afterIdle,
    afterHydrate,
    afterClose,
  }
}

const rows = []
for (const n of COUNTS) {
  rows.push(await runScenario(n))
}

const reportMd = [
  '# V5 Production-Router Capacity Report (`C16`, Gate `G6`)',
  '',
  `- **Date:** ${new Date().toISOString()}`,
  `- **Node:** ${process.version} (${process.platform}/${process.arch})`,
  `- **Protocol Version:** Minecraft ${VERSION} (real \`PreProtodefRouter\` + \`PassiveStateRecorder\` + 9 schema-valid chunks/bot + real \`Tier0ControlPlane\` + \`BotPool\`)`,
  '- **Honesty Note:** Loopback `LoopbackMcServer` runs in-process in this single-process benchmark, so RSS includes both server and client buffers plus retained native allocator pages after Worker termination (100% immediate OS RSS reclamation is NOT claimed).',
  '',
  '| Bots (N) | Connect Time (ms) | Idle ΔRSS (MB) | Idle ΔRSS/Bot (MB) | Idle ΔHeapUsed (MB) | Post-Hydrate RSS (MB) | Post-Close RSS (MB) | Cold Hydrate Latency (ms) |',
  '|---:|---:|---:|---:|---:|---:|---:|---|',
  ...rows.map(
    (r) =>
      `| ${r.botCount} | ${r.connectElapsedMs} | ${r.deltaRssIdleMb} | ${r.deltaRssPerBotMb} | ${r.deltaHeapIdleMb} | ${r.afterHydrate.rssMb} | ${r.afterClose.rssMb} | ${r.hydrateLatenciesMs.join(', ')} |`,
  ),
  '',
  '## Raw Measurements (JSON)',
  '',
  '```json',
  JSON.stringify(rows, null, 2),
  '```',
  '',
].join('\n')

await mkdir(path.resolve('benchmarks'), { recursive: true })
await writeFile(path.resolve('benchmarks/v5-capacity-report.md'), reportMd, 'utf8')
console.log(reportMd)
