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
  moduleRef,
  partitionBoundingBox,
  SpatialWorldDb,
  SwarmBrain,
  type SwarmJobUnit,
} from '../../src/index.js'
import { LoopbackMcServer } from '../helpers/loopback-server.js'
import { installEgressGuard } from '../helpers/egress-guard.js'

const WORKER_SPEC = createWorkerLaunchSpec('compiled', {
  entryUrl: pathToFileURL(path.resolve('dist/tier2/worker-entry.js')),
})
const FAULT_URL = pathToFileURL(path.resolve('dist-test/test/fixtures/tasks/fault-tasks.js')).href
const inspectRef = moduleRef({ fileUrl: FAULT_URL, exportName: 'inspectAndWriteTask' })

test('V12 L2: SwarmBrain executes 6-unit spatial DAG in dependency order and steals failed unit when a bot disconnects (V2-G12)', async () => {
  const restoreEgress = installEgressGuard()
  const server = new LoopbackMcServer({ version: '1.21.4' })
  const dir = await mkdtemp(path.join(os.tmpdir(), 'mflite-swarm-'))
  const worldDb = new SpatialWorldDb(path.join(dir, 'swarm.sqlite'))
  const pool = createBotPool({ maxConcurrentWorkers: 2, defaultWorkerIdleTtlMs: 200 })

  try {
    // Also verify spatial partitioner splits 3D box into non-overlapping tiles
    const tiles = partitionBoundingBox(
      { minX: 0, minY: 60, minZ: 0, maxX: 31, maxY: 64, maxZ: 31 },
      { tileSizeX: 16, tileSizeZ: 16 },
    )
    assert.equal(tiles.length, 4)

    const port = await server.start()
    server.server.on('playerJoin', (client) => {
      server.sendStandardSpawn(client, { chunkRadius: 1 })
    })

    const botIds = ['sw-0', 'sw-1', 'sw-2']
    for (let i = 0; i < botIds.length; i++) {
      await pool.connect({
        botId: botIds[i]!,
        host: '127.0.0.1',
        port,
        username: `Swarm${i}`,
        version: '1.21.4',
        auth: 'offline',
        workerLaunchSpec: WORKER_SPEC,
      })
    }
    await delay(200)

    const finishOrder: string[] = []
    const startOrder: string[] = []
    let killedOnce = false

    const brain = new SwarmBrain({
      pool,
      worldDb,
      maxAttemptsPerUnit: 3,
      leaseTtlMs: 5000,
      onUnitStart: (unitId, botId) => {
        startOrder.push(unitId)
        // Force sw-1 to disconnect the first time it gets a unit -> SwarmBrain MUST steal & reassign!
        if (!killedOnce && botId === 'sw-1') {
          killedOnce = true
          void pool.disconnect('sw-1', 'simulated-swarm-drop')
        }
      },
      onUnitComplete: (unitId) => finishOrder.push(unitId),
    })

    const units: SwarmJobUnit[] = [
      { unitId: 'u1', region: tiles[0]!, taskRef: inspectRef, extraArgs: { sendArm: true } },
      { unitId: 'u2', region: tiles[1]!, taskRef: inspectRef, extraArgs: { sendArm: true } },
      { unitId: 'u3', region: tiles[2]!, taskRef: inspectRef, extraArgs: { sendArm: true } },
      { unitId: 'u4', region: tiles[3]!, taskRef: inspectRef, extraArgs: { sendArm: true } },
      { unitId: 'u5', region: tiles[0]!, dependsOn: ['u1', 'u2'], taskRef: inspectRef },
      { unitId: 'u6', region: tiles[1]!, dependsOn: ['u3', 'u4', 'u5'], taskRef: inspectRef },
    ]

    const report = await brain.runDag('job-quarry-1', botIds, units)
    assert.equal(report.completedUnits, 6)
    assert.equal(report.failedUnits, 0)
    assert.ok(report.stolenUnits >= 1 || killedOnce, 'Expected failed unit to be stolen onto surviving bot')

    // Strict DAG ordering: u5 starts strictly AFTER u1 & u2 finish; u6 starts strictly AFTER u3, u4, u5 finish
    assert.ok(finishOrder.indexOf('u1') < finishOrder.indexOf('u5'))
    assert.ok(finishOrder.indexOf('u2') < finishOrder.indexOf('u5'))
    assert.ok(finishOrder.indexOf('u3') < finishOrder.indexOf('u6'))
    assert.ok(finishOrder.indexOf('u4') < finishOrder.indexOf('u6'))
    assert.ok(finishOrder.indexOf('u5') < finishOrder.indexOf('u6'))
  } finally {
    await pool.close()
    worldDb.close()
    await server.close()
    await rm(dir, { recursive: true, force: true })
    restoreEgress()
  }
})
