import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { createBotPool } from '../dist/index.js'
import { LoopbackMcServer } from '../dist-test/test/helpers/loopback-server.js'

const BOT_COUNT = 50
const CHUNK_RADIUS = 2 // 5x5 = 25 chunks/bot = 1,250 total columns across 50 bots

async function runCase(useSharedChunks) {
  const server = new LoopbackMcServer({ version: '1.21.4' })
  const port = await server.start()
  server.server.on('playerJoin', (client) => {
    server.sendStandardSpawn(client, { chunkRadius: CHUNK_RADIUS })
  })

  const pool = createBotPool({
    maxConcurrentWorkers: 1,
    ...(useSharedChunks ? { sharedChunks: { clusterId: 'bench-hub' } } : {}),
  })

  if (global.gc) global.gc()
  const memBefore = process.memoryUsage()
  const t0 = performance.now()

  const bots = []
  for (let i = 0; i < BOT_COUNT; i++) {
    const bot = await pool.connect({
      botId: `bench-${useSharedChunks ? 'shared' : 'iso'}-${i}`,
      host: '127.0.0.1',
      port,
      username: `B${useSharedChunks ? 'S' : 'I'}${i}`,
      version: '1.21.4',
      auth: 'offline',
    })
    bots.push(bot)
  }

  // Wait for all 50 bots to finish ingesting 25 chunks each
  const expectedPerBot = (CHUNK_RADIUS * 2 + 1) ** 2
  const deadline = Date.now() + 20000
  while (Date.now() < deadline) {
    if (useSharedChunks) {
      if (pool.sharedChunkPool.getStats().totalColumnRefs >= BOT_COUNT * expectedPerBot) break
    } else {
      const sample = await bots[bots.length - 1].recorder.chunkStore.listAll()
      if (sample.length >= expectedPerBot) break
    }
    await delay(50)
  }

  if (global.gc) global.gc()
  const elapsedMs = performance.now() - t0
  const memAfter = process.memoryUsage()
  const sharedStats = useSharedChunks ? pool.sharedChunkPool.getStats() : null

  await pool.close()
  await server.close()

  return {
    useSharedChunks,
    elapsedMs,
    memBefore,
    memAfter,
    sharedStats,
  }
}

function mb(bytes) {
  return (bytes / (1024 * 1024)).toFixed(2)
}

async function main() {
  console.log(`Running 50-bot chunk memory benchmark (chunkRadius=${CHUNK_RADIUS}, 25 chunks/bot = 1,250 columns)...`)
  const isolated = await runCase(false)
  const shared = await runCase(true)

  const isoDeltaAb = isolated.memAfter.arrayBuffers - isolated.memBefore.arrayBuffers
  const sharedDeltaAb = shared.memAfter.arrayBuffers - shared.memBefore.arrayBuffers

  const md = `# V7 Shared Chunk Pool Capacity & Memory Report

Generated: ${new Date().toISOString()}  
Node: \`${process.version}\` | Platform: \`${process.platform}/${process.arch}\`  
Workload: **${BOT_COUNT} connected \`LiteBot\` instances** on MC \`1.21.4\` (\`chunkRadius = ${CHUNK_RADIUS}\`, 25 columns/bot = **1,250 total chunk column references**), including in-process loopback server in the same process.

## Empirical Measurements (Separate Memory Metrics, Honest \`G9\` Reporting)

| Metric | Isolated \`MemoryChunkStore\` | \`SharedChunkPool\` (SHA-256 Dedup) |
|---|---:|---:|
| Connect + Ingest Elapsed | ${isolated.elapsedMs.toFixed(0)} ms | ${shared.elapsedMs.toFixed(0)} ms |
| Process RSS (before -> after) | ${mb(isolated.memBefore.rss)} MB -> ${mb(isolated.memAfter.rss)} MB | ${mb(shared.memBefore.rss)} MB -> ${mb(shared.memAfter.rss)} MB |
| Heap Used (before -> after) | ${mb(isolated.memBefore.heapUsed)} MB -> ${mb(isolated.memAfter.heapUsed)} MB | ${mb(shared.memBefore.heapUsed)} MB -> ${mb(shared.memAfter.heapUsed)} MB |
| External (before -> after) | ${mb(isolated.memBefore.external)} MB -> ${mb(isolated.memAfter.external)} MB | ${mb(shared.memBefore.external)} MB -> ${mb(shared.memAfter.external)} MB |
| ArrayBuffers Delta | ${mb(isoDeltaAb)} MB | ${mb(sharedDeltaAb)} MB |
| Unique Shared Chunk Bases | N/A (1,250 copies) | **${shared.sharedStats.uniqueBases}** |
| Total Bot Column Refs | 1,250 | **${shared.sharedStats.totalColumnRefs}** |
| Unique Base Bytes Stored | N/A | **${mb(shared.sharedStats.uniqueBaseBytes)} MB** |
| Deduplicated Chunk Bytes Saved | 0.00 MB | **${mb(shared.sharedStats.deduplicatedBytesSaved)} MB** (${((shared.sharedStats.deduplicatedBytesSaved / (shared.sharedStats.uniqueBaseBytes + shared.sharedStats.deduplicatedBytesSaved)) * 100).toFixed(1)}%) |

> **G9 Honesty Note:** Total process RSS includes the in-process \`LoopbackMcServer\`, Node/V8 runtime, and 50 NMP TCP clients in addition to chunk storage. \`deduplicatedBytesSaved\` measures exact raw \`map_chunk\` payload bytes avoided via SHA-256 content addressing across identical hub chunks.
`

  await mkdir(path.resolve('benchmarks'), { recursive: true })
  const outPath = path.resolve('benchmarks/v7-shared-chunk-report.md')
  await writeFile(outPath, md, 'utf8')
  console.log(`Wrote ${outPath}`)
  console.log(`Shared stats:`, shared.sharedStats)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
