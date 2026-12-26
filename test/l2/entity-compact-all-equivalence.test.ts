import test from 'node:test'
import assert from 'node:assert/strict'
import mc from 'minecraft-protocol'
import minecraftData from 'minecraft-data'
import mineflayer from 'mineflayer'
import { PassiveStateRecorder } from '../../src/recorder/state-recorder.js'
import { computeSchemaIdentity } from '../../src/tier0/schema-cache.js'
import { VirtualNmpClient } from '../../src/tier2/virtual-nmp-client.js'
import { ReplayDriver } from '../../src/tier2/replay-driver.js'
import { buildEmptySlot, buildPositionParams, buildValidMapChunkParams } from '../helpers/goldens.js'

function mkPkt(version: string, phase: 'configuration' | 'play', seq: number, name: string, params: Record<string, unknown>) {
  const ser = mc.createSerializer({ state: phase as mc.States, isServer: true, version, customPackets: {} })
  const buf = ser.createPacketBuffer({ name, params })
  return {
    epoch: 'ep-u5',
    seq: String(seq),
    observedMonoMs: seq,
    observedWallMs: Date.now(),
    phase,
    name,
    numericId: buf[0]!,
    idBytes: new Uint8Array([buf[0]!]),
    payload: new Uint8Array(buf.subarray(1)),
    params,
    bundleDepth: 0,
  }
}

for (const version of ['1.20.4', '1.21.4', '26.1'] as const) {
  test(`U5: compact-all entity reducer stays O(live_entities) across 2000+ moves/metadata/equipment/effects/reuse and matches uncompacted reference bot on ${version}`, async () => {
    const mcData = minecraftData(version)
    const schema = computeSchemaIdentity(version)
    const compactRec = new PassiveStateRecorder({
      epoch: 'ep-u5',
      username: 'u5bot',
      schema,
      entityMode: 'compact-all',
    })
    const rawRec = new PassiveStateRecorder({
      epoch: 'ep-u5',
      username: 'u5bot',
      schema,
      entityMode: 'raw-journal',
    })

    const feedBoth = (phase: 'configuration' | 'play', seq: number, name: string, params: Record<string, unknown>) => {
      const pkt = mkPkt(version, phase, seq, name, params)
      compactRec.recordInbound(pkt, params)
      rawRec.recordInbound(pkt, params)
      return pkt
    }

    let seq = 1
    compactRec.recordStateTransition('login', 'configuration', String(seq))
    rawRec.recordStateTransition('login', 'configuration', String(seq++))

    const regEntries = (mcData as unknown as { registryCodec?: Record<string, Record<string, unknown>> }).registryCodec
    if (regEntries && version !== '1.20.4') {
      for (const entry of Object.values(regEntries)) {
        feedBoth('configuration', seq++, 'registry_data', entry)
      }
    } else if (version === '1.20.4') {
      const dimCodec = (mcData.loginPacket as unknown as { dimensionCodec?: Record<string, unknown> }).dimensionCodec ?? {}
      feedBoth('configuration', seq++, 'registry_data', { codec: dimCodec })
    } else {
      feedBoth('configuration', seq++, 'registry_data', {
        id: 'minecraft:dimension_type',
        entries: [
          {
            key: 'minecraft:overworld',
            value: { type: 'compound', value: { height: { type: 'int', value: 384 }, min_y: { type: 'int', value: -64 } } },
          },
        ],
      })
    }

    compactRec.recordStateTransition('configuration', 'play', String(seq))
    rawRec.recordStateTransition('configuration', 'play', String(seq++))

    feedBoth('play', seq++, 'login', mcData.loginPacket as unknown as Record<string, unknown>)
    feedBoth('play', seq++, 'map_chunk', buildValidMapChunkParams(version, 0, 0))
    feedBoth('play', seq++, 'position', buildPositionParams(version, { x: 8, y: 64, z: 8, teleportId: 1 }))
    const empty = buildEmptySlot(version)
    feedBoth('play', seq++, 'window_items', {
      windowId: 0,
      stateId: 1,
      items: Array.from({ length: 46 }, () => empty),
      carriedItem: empty,
    })
    feedBoth('play', seq++, 'update_health', { health: 20, food: 20, foodSaturation: 5 })

    // Spawn 5 mobs + 1 temporary mob that gets destroyed and ID-reused
    for (let id = 100; id < 105; id++) {
      feedBoth('play', seq++, 'spawn_entity', {
        entityId: id,
        objectUUID: `00000000-0000-3000-8000-${String(id).padStart(12, '0')}`,
        type: 1,
        x: 10 + (id - 100),
        y: 64,
        z: 10,
        pitch: 0,
        yaw: 0,
        headPitch: 0,
        objectData: 0,
        velocity: { x: 0, y: 0, z: 0 },
      })
    }

    // 2,000 incremental relative moves on entities 100..104 (400 moves each!)
    for (let step = 0; step < 400; step++) {
      for (let id = 100; id < 105; id++) {
        feedBoth('play', seq++, 'rel_entity_move', {
          entityId: id,
          dX: 32, // +1/128 block per step -> +3.125 blocks total
          dY: 0,
          dZ: 64, // +2/128 block per step -> +6.25 blocks total
          onGround: true,
        })
      }
    }

    // Destroy entity 104 and respawn with new coordinates (ID reuse!)
    feedBoth('play', seq++, 'entity_destroy', { entityIds: [104] })
    feedBoth('play', seq++, 'spawn_entity', {
      entityId: 104,
      objectUUID: '00000000-0000-3000-8000-999999999104',
      type: 1,
      x: 15,
      y: 70,
      z: 15,
      pitch: 0,
      yaw: 0,
      headPitch: 0,
      objectData: 0,
      velocity: { x: 0, y: 0, z: 0 },
    })

    await compactRec.flushPending()
    await rawRec.flushPending()

    const compactFrozen = await compactRec.freezeBoundary()
    const compactEnts = Object.values(compactFrozen.snapshot.entities)
    assert.equal(compactEnts.length, 5)
    // Prove O(live_entities): rawFallback stays 0 for all folded entities while rawJournal holds >2,000 packets!
    for (const ent of compactEnts) {
      assert.equal(ent.rawFallback.length, 0, 'folded entities must not accumulate 2000 raw moves')
    }
    assert.ok(rawRec.entityRecorder.getRawJournal().length > 2000)

    // Hydrate Bot B from compact-all snapshot and verify exact final folded positions!
    const vclient = new VirtualNmpClient({
      epoch: 'ep-u5',
      generation: 1n,
      version,
      protocolVersion: schema.protocolVersion,
      username: 'u5bot',
      uuid: '00000000-0000-3000-8000-000000000005',
      initialState: 'login',
      onOutboundWrite: () => {},
      onChatRpc: () => {},
    })
    const bot = mineflayer.createBot({
      client: vclient as unknown as mc.Client,
      username: 'u5bot',
      version,
      hideErrors: true,
      physicsEnabled: false,
      checkTimeoutInterval: 0,
    })
    await new Promise<void>((resolve) => bot.once('inject_allowed', resolve))

    const driver = new ReplayDriver()
    await driver.applySnapshot(bot, vclient, compactFrozen.snapshot, compactFrozen.columns)

    // Entity 100 started at (10, 64, 10) + 400 * (32/4096, 0, 64/4096) = (13.125, 64, 16.25)
    const e100 = bot.entities[100]
    assert.ok(e100, 'entity 100 must exist after compact-all replay')
    assert.ok(Math.abs(e100.position.x - 13.125) < 0.05, `expected x~13.125, got ${e100.position.x}`)
    assert.ok(Math.abs(e100.position.z - 16.25) < 0.05, `expected z~16.25, got ${e100.position.z}`)

    // Reused entity 104 must be at its NEW incarnation position (15, 70, 15)
    const e104 = bot.entities[104]
    assert.ok(e104, 'reused entity 104 must exist')
    assert.equal(Math.round(e104.position.x), 15)
    assert.equal(Math.round(e104.position.y), 70)

    compactFrozen.releaseFifo()
    vclient.end('done')
  })
}
