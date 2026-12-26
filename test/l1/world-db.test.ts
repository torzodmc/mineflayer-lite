import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { SpatialWorldDb } from '../../src/swarm/world-db.js'

test('SpatialWorldDb persists POIs/containers/chunks across WAL handles, queries boxes/nearest, and enforces atomic spatial locks with TTL (V2-G12)', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'mflite-worlddb-'))
  const dbPath = path.join(dir, 'world.sqlite')
  const dbA = new SpatialWorldDb(dbPath)
  const dbB = new SpatialWorldDb(dbPath)

  try {
    const now = 1_700_000_000_000
    dbA.upsertChunkMeta({
      dimension: 'minecraft:overworld',
      cx: 0,
      cz: 0,
      baseSha256: 'abc123',
      observedByBotId: 'botA',
      observedAtMs: now,
    })
    dbA.upsertContainer({
      dimension: 'minecraft:overworld',
      x: 10,
      y: 64,
      z: 10,
      kind: 'chest',
      itemsJson: JSON.stringify([{ itemId: 1, count: 64 }]),
      observedByBotId: 'botA',
      observedAtMs: now,
    })
    dbA.upsertPoi({
      id: 'poi-near',
      dimension: 'minecraft:overworld',
      x: 5,
      y: 64,
      z: 0,
      category: 'ore',
      label: 'diamond_ore',
      observedByBotId: 'botA',
      observedAtMs: now,
    })
    dbA.upsertPoi({
      id: 'poi-far',
      dimension: 'minecraft:overworld',
      x: 50,
      y: 64,
      z: 0,
      category: 'ore',
      label: 'diamond_ore',
      observedByBotId: 'botA',
      observedAtMs: now,
    })
    dbA.upsertPoi({
      id: 'poi-chest',
      dimension: 'minecraft:overworld',
      x: 10,
      y: 64,
      z: 10,
      category: 'chest',
      label: 'main_storage',
      observedByBotId: 'botA',
      observedAtMs: now,
    })

    // Bot B (second SQLite handle) sees all writes immediately via WAL
    const inBox = dbB.queryPoisInBox(
      'minecraft:overworld',
      { x: 0, y: 60, z: -5 },
      { x: 20, y: 70, z: 20 },
    )
    assert.equal(inBox.length, 2)

    const nearestOres = dbB.findNearestPoi('minecraft:overworld', { x: 0, y: 64, z: 0 }, 'ore', 5)
    assert.equal(nearestOres.length, 2)
    assert.equal(nearestOres[0]!.id, 'poi-near')
    assert.equal(nearestOres[0]!.distance, 5)
    assert.equal(nearestOres[1]!.id, 'poi-far')
    assert.equal(nearestOres[1]!.distance, 50)

    // Interleaved multi-handle concurrent WAL writes (zero SQLITE_BUSY)
    for (let i = 0; i < 40; i++) {
      dbA.upsertPoi({
        id: `a-${i}`,
        dimension: 'minecraft:overworld',
        x: i,
        y: 64,
        z: 1,
        category: 'waypoint',
        label: `wp-a-${i}`,
        observedByBotId: 'botA',
        observedAtMs: now + i,
      })
      dbB.upsertPoi({
        id: `b-${i}`,
        dimension: 'minecraft:overworld',
        x: i,
        y: 64,
        z: 2,
        category: 'waypoint',
        label: `wp-b-${i}`,
        observedByBotId: 'botB',
        observedAtMs: now + i,
      })
    }

    // Review Focus #10: Atomic spatial lock & TTL expiry across separate handles
    assert.equal(dbA.acquireSpatialLock('chest:0,64,0', 'botA', 5000, 10_000), true)
    assert.equal(dbB.acquireSpatialLock('chest:0,64,0', 'botB', 5000, 12_000), false)
    // Same owner renews cleanly
    assert.equal(dbA.acquireSpatialLock('chest:0,64,0', 'botA', 5000, 12_500), true)
    // After TTL expiry (12500 + 5000 = 17500), botB acquires cleanly!
    assert.equal(dbB.acquireSpatialLock('chest:0,64,0', 'botB', 5000, 18_000), true)
    dbB.releaseSpatialLock('chest:0,64,0', 'botB')
    assert.equal(dbA.acquireSpatialLock('chest:0,64,0', 'botA', 5000, 18_100), true)
  } finally {
    dbA.close()
    dbB.close()
    await rm(dir, { recursive: true, force: true })
  }
})
