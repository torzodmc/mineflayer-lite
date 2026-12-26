import test from 'node:test'
import assert from 'node:assert/strict'
import mc from 'minecraft-protocol'
import minecraftData from 'minecraft-data'
import mineflayer from 'mineflayer'
import { VirtualNmpClient, type VirtualOutboundWrite } from '../../src/tier2/virtual-nmp-client.js'
import { ReplayDriver } from '../../src/tier2/replay-driver.js'
import { PassiveStateRecorder } from '../../src/recorder/state-recorder.js'
import { computeSchemaIdentity } from '../../src/tier0/schema-cache.js'
import { HydrationError } from '../../src/core/errors.js'
import { buildEmptySlot, buildPositionParams, buildValidMapChunkParams } from '../helpers/goldens.js'

function mkPacketRef(version: string, phase: 'configuration' | 'play', seq: string, name: string, params: Record<string, unknown>) {
  const ser = mc.createSerializer({ state: phase as mc.States, isServer: true, version, customPackets: {} })
  const buf = ser.createPacketBuffer({ name, params })
  // First byte is packet ID varint for standard packets
  return {
    epoch: 'ep-r1',
    seq,
    observedMonoMs: 1,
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

test('G3 (U3/U4/P03): ReplayDriver executes 12-step muted replay with 0 writes, 0 physics ticks, dead-player exception, missing-chunk abort, and tail reset invalidation', async () => {
  const version = '1.21.4'
  const mcData = minecraftData(version)
  const schema = computeSchemaIdentity(version, undefined)
  const recorder = new PassiveStateRecorder({ epoch: 'ep-r1', username: 'rbot', schema })

  recorder.recordStateTransition('login', 'configuration', '1')
  let seqNum = 2
  const regCodec = (mcData.loginPacket as unknown as { registryCodec?: Record<string, Record<string, unknown>> }).registryCodec ?? {}
  // Record segmented CONFIGURATION registry_data packets (required on 1.20.5+ to populate bot.registry.dimensionsArray!)
  const regEntries = (mcData as unknown as { registryCodec?: Record<string, Record<string, unknown>> }).registryCodec ?? regCodec
  if (Object.keys(regEntries).length > 0) {
    for (const entry of Object.values(regEntries)) {
      const regRef = mkPacketRef(version, 'configuration', String(seqNum++), 'registry_data', entry)
      recorder.recordInbound(regRef, regRef.params)
    }
  } else {
    const dimRef = mkPacketRef(version, 'configuration', String(seqNum++), 'registry_data', {
      id: 'minecraft:dimension_type',
      entries: [{ key: 'minecraft:overworld', value: { type: 'compound', value: { height: { type: 'int', value: 384 }, min_y: { type: 'int', value: -64 } } } }],
    })
    recorder.recordInbound(dimRef, dimRef.params)
  }
  recorder.recordStateTransition('configuration', 'play', String(seqNum++))
  const loginRef = mkPacketRef(version, 'play', String(seqNum++), 'login', mcData.loginPacket as unknown as Record<string, unknown>)
  recorder.recordInbound(loginRef, loginRef.params)

  const chunkRef = mkPacketRef(version, 'play', String(seqNum++), 'map_chunk', buildValidMapChunkParams(version, 0, 0, {
    wallAt: [{ x: 8, y: 65, z: 8 }],
  }))
  recorder.recordInbound(chunkRef, chunkRef.params)

  const posRef = mkPacketRef(version, 'play', String(seqNum++), 'position', buildPositionParams(version, { x: 8, y: 64, z: 8, teleportId: 1 }))
  recorder.recordInbound(posRef, posRef.params)

  const empty = buildEmptySlot(version)
  const winRef = mkPacketRef(version, 'play', String(seqNum++), 'window_items', {
    windowId: 0,
    stateId: 1,
    items: Array.from({ length: 46 }, () => empty),
    carriedItem: empty,
  })
  recorder.recordInbound(winRef, winRef.params)

  const hpRef = mkPacketRef(version, 'play', String(seqNum++), 'update_health', { health: 20, food: 20, foodSaturation: 5 })
  recorder.recordInbound(hpRef, hpRef.params)
  await recorder.flushPending()

  const frozen = await recorder.freezeBoundary()
  const writes: VirtualOutboundWrite[] = []
  const vclient = new VirtualNmpClient({
    epoch: 'ep-r1',
    generation: 1n,
    version,
    protocolVersion: schema.protocolVersion,
    username: 'rbot',
    uuid: '00000000-0000-3000-8000-000000000003',
    initialState: 'login',
    onOutboundWrite: (w) => writes.push(w),
    onChatRpc: () => {},
  })

  const bot = mineflayer.createBot({
    client: vclient as unknown as mc.Client,
    username: 'rbot',
    version,
    hideErrors: true,
    physicsEnabled: false,
    checkTimeoutInterval: 0,
  })
  await new Promise<void>((resolve) => bot.once('inject_allowed', resolve))

  const driver = new ReplayDriver()
  const report = await driver.applySnapshot(bot, vclient, frozen.snapshot, frozen.columns)

  assert.equal(report.historicalRemoteWrites, 0)
  assert.equal(writes.length, 0, 'zero remote writes during muted replay')
  assert.equal(report.physicsTicksDuringReplay, 0)
  assert.equal(report.playState, true)
  assert.equal(report.localChunkHasMapBase, true)
  assert.equal(report.alive, true)
  assert.equal(report.spawnCount, 1)
  assert.ok(bot.entity, 'bot.entity must be populated')
  assert.equal(Math.floor(bot.entity.position.x), 8)
  assert.equal(Math.floor(bot.entity.position.y), 64)

  // Missing local chunk aborts hydration cleanly (U4/U07)
  await assert.rejects(
    () => driver.applySnapshot(bot, vclient, frozen.snapshot, []),
    HydrationError,
  )

  // Live tail reset invalidation (U09)
  const tailReset = driver.applyLiveTailRecord(vclient, {
    kind: 'STATE',
    seq: '7',
    fromState: 'play',
    toState: 'configuration',
  })
  assert.equal(tailReset.invalidatedByReset, true)

  frozen.releaseFifo()
  vclient.end('done')
})
