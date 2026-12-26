import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type mc from 'minecraft-protocol'
import { createLiteBot } from '../../src/bot/lite-bot.js'
import { createWorkerLaunchSpec } from '../../src/tier2/launch-spec.js'
import { moduleRef, WORKFLOW_INTERPRETER_V1_REF } from '../../src/tasks.js'
import { LoopbackMcServer } from '../helpers/loopback-server.js'
import { installEgressGuard } from '../helpers/egress-guard.js'
import type { PathfinderInspectArgs, PathfinderInspectResult } from '../fixtures/tasks/pathfinder-walk.js'

const COMPILED_WORKER_SPEC = createWorkerLaunchSpec('compiled', {
  entryUrl: pathToFileURL(path.resolve('dist/tier2/worker-entry.js')),
})

const PF_TASK_URL = pathToFileURL(
  path.resolve('dist-test/test/fixtures/tasks/pathfinder-walk.js'),
).href

const PF_PLUGIN_URL = pathToFileURL(
  path.resolve('node_modules/mineflayer-pathfinder/index.js'),
).href

test('G5 (I06/I07/P03-P05/P10): Hydrated Worker loads mineflayer-pathfinder@2.4.5, sees recorded stone wall, computes A* path around it, respects missing chunk, and runs workflowInterpreterV1', async () => {
  const restore = installEgressGuard()
  const server = new LoopbackMcServer({ version: '1.21.4' })
  const port = await server.start()

  // Place a 2-high stone wall at x=10, z=8 (blocking direct walk from (8,64,8) to (12,64,8))
  // and skip chunk (1,0) at x=20 to prove missing chunks are NOT walkable air!
  ;(server.server as unknown as NodeJS.EventEmitter).once('playerJoin', (sc: mc.ServerClient) => {
    server.sendStandardSpawn(sc, {
      chunkRadius: 1,
      x: 8.5,
      y: 64,
      z: 8.5,
      wallAt: [
        { x: 10, y: 64, z: 8 },
        { x: 10, y: 65, z: 8 },
      ],
      skipChunks: [{ x: 1, z: 0 }],
    })
  })

  const bot = await createLiteBot({
    host: '127.0.0.1',
    port,
    username: 'pfbot',
    version: '1.21.4',
    auth: 'offline',
    workerLaunchSpec: COMPILED_WORKER_SPEC,
  })

  try {
    await new Promise((r) => setTimeout(r, 180))

    const handle = await bot.hydrate({
      trustedRoots: [process.cwd()],
      enablePhysics: false,
      plugins: [
        {
          package: 'mineflayer-pathfinder',
          version: '2.4.5',
          fileUrl: PF_PLUGIN_URL,
          export: 'pathfinder',
        },
      ],
    })

    assert.ok(handle.readyReport.pluginsLoaded.includes('mineflayer-pathfinder'))
    assert.equal(handle.readyReport.spawnCount, 1)

    // 1. Real mineflayer-pathfinder block awareness & A* around wall
    const pfHandle = handle.runTask<PathfinderInspectArgs, PathfinderInspectResult>(
      moduleRef({ fileUrl: PF_TASK_URL, exportName: 'pathfinderInspectTask' }),
      {
        wallPos: { x: 10, y: 64, z: 8 },
        goalPos: { x: 12, y: 64, z: 8 },
        missingChunkPos: { x: 20, y: 64, z: 8 },
      },
    )
    const pfResult = await pfHandle.result
    assert.equal(pfResult.hasPathfinder, true)
    assert.equal(pfResult.wallBlockName, 'stone', 'hydrated world must reflect recorded wall block')
    assert.equal(pfResult.missingChunkBlockIsNull, true, 'unloaded chunk must return null, not air')
    assert.equal(pfResult.pathStatus, 'success')
    assert.ok(pfResult.pathLength > 0)
    assert.equal(pfResult.avoidsWall, true, 'A* must route around the recorded stone wall')

    // 2. Built-in workflowInterpreterV1 inline DSL execution inside the same Worker
    const wfHandle = handle.runTask(WORKFLOW_INTERPRETER_V1_REF, {
      steps: [{ op: 'wait', ms: 20 }],
    })
    const wfRes = (await wfHandle.result) as { completedSteps: number }
    assert.equal(wfRes.completedSteps, 1)

    await handle.dehydrate()
    assert.equal(bot.state, 'IDLE_TIER1')
  } finally {
    await bot.disconnect('done')
    await server.close()
    restore()
  }
})
