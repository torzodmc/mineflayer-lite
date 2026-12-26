import test from 'node:test'
import assert from 'node:assert/strict'
import mc from 'minecraft-protocol'
import mineflayer from 'mineflayer'
import { VirtualNmpClient, type VirtualOutboundWrite } from '../../src/tier2/virtual-nmp-client.js'
import { buildReplayAdapterPlugins } from '../../src/tier2/mineflayer-adapters.js'

function encodeServerPacket(version: string, name: string, params: Record<string, unknown>): Uint8Array {
  const ser = mc.createSerializer({ state: mc.states.PLAY, isServer: true, version, customPackets: {} })
  const buf = ser.createPacketBuffer({ name, params })
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
}

test('Review Focus #6 & U6/U7/U8: Mineflayer adapters restore set_cursor_item, no-action scoreboard_score, numeric copyMetadata, and useItemSequence', async () => {
  const writes: VirtualOutboundWrite[] = []
  let replaying = true
  const vclient = new VirtualNmpClient({
    epoch: 'ep-adapt',
    generation: 1n,
    version: '1.21.4',
    protocolVersion: 769,
    username: 'adaptbot',
    uuid: '00000000-0000-3000-8000-000000000002',
    initialState: 'play',
    onOutboundWrite: (w) => writes.push(w),
    onChatRpc: () => {},
  })

  const adapters = buildReplayAdapterPlugins({
    version: '1.21.4',
    initialUseItemSequence: 9,
    initialSelectedSlot: 3,
    isReplaying: () => replaying,
  })

  const bot = mineflayer.createBot({
    client: vclient as unknown as mc.Client,
    username: 'adaptbot',
    version: '1.21.4',
    hideErrors: true,
    physicsEnabled: false,
    checkTimeoutInterval: 0,
    plugins: adapters as unknown as Record<string, boolean>,
  } as Parameters<typeof mineflayer.createBot>[0])

  await new Promise<void>((resolve) => bot.once('inject_allowed', resolve))

  // 1. set_cursor_item updates bot.inventory.selectedItem on 1.21.4 (which stock 4.39.0 misses!)
  vclient.deliverPacketBody(
    '1',
    'play',
    encodeServerPacket('1.21.4', 'set_cursor_item', {
      contents: { itemCount: 4, itemId: 1, addedComponentCount: 0, removedComponentCount: 0, components: [], removeComponents: [] },
    }),
  )
  vclient.finishPacket('1')
  assert.ok(bot.inventory.selectedItem, 'set_cursor_item adapter must populate bot.inventory.selectedItem')
  assert.equal(bot.inventory.selectedItem.count, 4)

  // 2. scoreboard_score without legacy `action` field updates bot.scoreboards
  vclient.deliverPacketBody(
    '2',
    'play',
    encodeServerPacket('1.21.4', 'scoreboard_objective', {
      name: 'kills',
      action: 0,
      displayText: { type: 'string', value: 'Kills' },
      type: 0,
    }),
  )
  vclient.finishPacket('2')
  vclient.deliverPacketBody(
    '3',
    'play',
    encodeServerPacket('1.21.4', 'scoreboard_score', {
      itemName: 'Steve',
      scoreName: 'kills',
      value: 42,
    }),
  )
  vclient.finishPacket('3')
  assert.equal(bot.scoreboards.kills?.itemsMap?.Steve?.value, 42)

  // 3. respawn numeric copyMetadata normalized cleanly (seed dimension_type registry first)
  vclient.applyStateRecord('play', 'configuration')
  vclient.deliverPacketBody(
    '3b',
    'configuration',
    mc.createSerializer({ state: mc.states.CONFIGURATION, isServer: true, version: '1.21.4', customPackets: {} }).createPacketBuffer({
      name: 'registry_data',
      params: {
        id: 'minecraft:dimension_type',
        entries: [{ key: 'minecraft:overworld', value: { type: 'compound', value: { height: { type: 'int', value: 384 }, min_y: { type: 'int', value: -64 } } } }],
      },
    }),
  )
  vclient.finishPacket('3b')
  vclient.applyStateRecord('configuration', 'play')

  let observedCopyMeta: unknown
  vclient.on('respawn', (p: { copyMetadata?: unknown }) => {
    observedCopyMeta = p.copyMetadata
  })
  vclient.emit('respawn', {
    worldState: {
      dimension: 'minecraft:overworld',
      name: 'minecraft:overworld',
      hashedSeed: 0n,
      gamemode: 'survival',
      previousGamemode: -1,
      isDebug: false,
      isFlat: false,
      portalCooldown: 0,
      seaLevel: 63,
    },
    copyMetadata: 1,
  })
  assert.equal(observedCopyMeta, true)

  // 4. Restored useItemSequence: 9 -> next post-replay use_item emits sequence 10
  replaying = false
  vclient.setMuted(false)
  bot._client.write('use_item', { hand: 0, sequence: 1, rotation: { x: 0, y: 0 } })
  assert.equal(writes.length, 1)
  assert.equal((writes[0]!.recoverySummary as { sequence?: number })?.sequence, 10)

  vclient.end('done')
})
