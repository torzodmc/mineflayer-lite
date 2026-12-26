import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { ClusterPool, moduleRef } from '../../src/index.js'
import { LoopbackMcServer } from '../helpers/loopback-server.js'

const SHARD_ENTRY = path.resolve('dist/cluster/shard-host.js')
const WORKER_ENTRY = path.resolve('dist/tier2/worker-entry.js')
const FAULT_URL = pathToFileURL(path.resolve('dist-test/test/fixtures/tasks/fault-tasks.js')).href
const inspectRef = moduleRef({ fileUrl: FAULT_URL, exportName: 'inspectAndWriteTask' })

test('V12 L2: ClusterPool shards 4 bots across 2 child processes, executes Tier 2 task, recycles shard OS-RSS cleanly, and isolates SIGKILL (V2-G11)', async () => {
  const server = new LoopbackMcServer({ version: '1.21.4' })
  const cluster = new ClusterPool({
    maxBotsPerShard: 2,
    maxShards: 4,
    maxConcurrentWorkersPerShard: 1,
    shardEntryPath: SHARD_ENTRY,
    workerEntryPath: WORKER_ENTRY,
  })

  try {
    const port = await server.start()
    server.server.on('playerJoin', (client) => {
      server.sendStandardSpawn(client, { chunkRadius: 1, x: 8, y: 64, z: 8 })
    })

    const placements = []
    for (let i = 0; i < 4; i++) {
      placements.push(
        await cluster.connect({
          botId: `cbot${i}`,
          host: '127.0.0.1',
          port,
          username: `CBot${i}`,
          version: '1.21.4',
          auth: 'offline',
        }),
      )
    }

    const statuses = cluster.getShardStatuses()
    const active = statuses.filter((s) => s.state === 'active')
    assert.equal(active.length, 2, `Expected 2 active shards for 4 bots with maxBotsPerShard=2, got ${active.length}`)
    assert.notEqual(active[0]!.pid, active[1]!.pid)
    assert.equal(active[0]!.botIds.length, 2)
    assert.equal(active[1]!.botIds.length, 2)

    // Allow initial chunks/login to land on shard 0, then dispatch real Tier 2 task across IPC -> Shard -> Worker!
    await delay(250)
    const taskRes = (await cluster.submitTask({
      botId: 'cbot0',
      ref: inspectRef,
      args: { sendArm: true },
    })) as { posX: number }
    assert.equal(taskRes.posX, 8)

    // Prometheus cluster metrics output includes both shards
    const prom = cluster.renderClusterPrometheusMetrics()
    assert.ok(prom.includes('mflite_process_rss_bytes'))

    // Review Focus #9: Rolling OS-RSS recycle of shard 0 migrates its 2 bots to a fresh PID while shard 1 stays untouched!
    const shard0 = active[0]!
    const shard1 = active[1]!
    const recycleReport = await cluster.recycleShard(shard0.shardId, { reconnectOnFreshShard: true })
    assert.equal(recycleReport.migratedBots, 2)
    assert.equal(recycleReport.oldPid, shard0.pid)
    assert.ok(recycleReport.newShardId && recycleReport.newShardId !== shard0.shardId)

    const afterRecycle = cluster.getShardStatuses().filter((s) => s.state === 'active')
    assert.equal(afterRecycle.length, 2)
    assert.ok(afterRecycle.some((s) => s.shardId === shard1.shardId && s.pid === shard1.pid))
    const newShard = afterRecycle.find((s) => s.shardId === recycleReport.newShardId)!
    assert.notEqual(newShard.pid, shard0.pid)
    assert.equal(newShard.botIds.length, 2)

    // Review Focus #9: Abruptly SIGKILL shard 1 -> supervisor detects exit, cleans dead shard, newShard stays healthy!
    process.kill(shard1.pid, 'SIGKILL')
    const waitDead = Date.now() + 4000
    while (Date.now() < waitDead) {
      const s1 = cluster.getShardStatuses().find((s) => s.shardId === shard1.shardId)
      if (!s1 || s1.state === 'exited') break
      await delay(30)
    }
    const surviving = cluster.getShardStatuses().filter((s) => s.state === 'active')
    assert.equal(surviving.length, 1)
    assert.equal(surviving[0]!.shardId, newShard.shardId)
  } finally {
    await cluster.close()
    await server.close()
  }
})
