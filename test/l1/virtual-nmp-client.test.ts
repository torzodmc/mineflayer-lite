import test from 'node:test'
import assert from 'node:assert/strict'
import mc from 'minecraft-protocol'
import mineflayer from 'mineflayer'
import { VirtualNmpClient, type VirtualOutboundWrite } from '../../src/tier2/virtual-nmp-client.js'

function encodeServerPacket(version: string, state: string, name: string, params: Record<string, unknown>): Uint8Array {
  const ser = mc.createSerializer({ state: state as mc.States, isServer: true, version, customPackets: {} })
  const buf = ser.createPacketBuffer({ name, params })
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
}

test('G3 (C01/C15): VirtualNmpClient initializes real Mineflayer Bot, preserves event/STATE ordering, 32-entry bundle overflow, channels, and mute/local-end', async () => {
  const writes: VirtualOutboundWrite[] = []
  const chatRpcs: string[] = []
  const vclient = new VirtualNmpClient({
    epoch: 'ep-v1',
    generation: 1n,
    version: '1.21.4',
    protocolVersion: 769,
    username: 'vbot',
    uuid: '00000000-0000-3000-8000-000000000001',
    initialState: 'play',
    onOutboundWrite: (w) => writes.push(w),
    onChatRpc: (m) => chatRpcs.push(m),
  })

  // 1. Construct real Mineflayer Bot on VirtualNmpClient with physics disabled
  const bot = mineflayer.createBot({
    client: vclient as unknown as mc.Client,
    username: 'vbot',
    version: '1.21.4',
    hideErrors: true,
    physicsEnabled: false,
    checkTimeoutInterval: 0,
  })
  await new Promise<void>((resolve) => bot.once('inject_allowed', resolve))
  assert.ok(bot.registry, 'bot.registry must be initialized')

  // 2. Exact event order: packet -> start_configuration -> STATE -> raw.start_configuration -> raw
  const trace: string[] = []
  vclient.on('packet', (_d, meta: { name: string }) => {
    if (meta.name === 'start_configuration') trace.push('packet')
  })
  vclient.on('start_configuration', () => trace.push('named'))
  vclient.on('state', (next: string) => trace.push(`state:${next}`))
  vclient.on('raw.start_configuration', () => trace.push('raw.named'))
  vclient.on('raw', (_b, meta: { name: string }) => {
    if (meta.name === 'start_configuration') trace.push('raw')
  })

  const startCfgRaw = encodeServerPacket('1.21.4', 'play', 'start_configuration', {})
  vclient.deliverPacketBody('1', 'play', startCfgRaw)
  vclient.applyStateRecord('play', 'configuration')
  vclient.finishPacket('1')
  assert.deepEqual(trace, ['packet', 'named', 'state:configuration', 'raw.named', 'raw'])
  vclient.applyStateRecord('configuration', 'play')

  // 3. 32-entry bundle_delimiter queue + overflow disabling _hasBundlePacket
  const seenPings: number[] = []
  vclient.on('ping', (p: { id: number }) => seenPings.push(p.id))
  const delim = encodeServerPacket('1.21.4', 'play', 'bundle_delimiter', {})
  vclient.deliverPacketBody('10', 'play', delim)
  vclient.finishPacket('10')
  for (let i = 1; i <= 32; i++) {
    vclient.deliverPacketBody(String(10 + i), 'play', encodeServerPacket('1.21.4', 'play', 'ping', { id: i }))
    vclient.finishPacket(String(10 + i))
  }
  // 33rd packet (delim + 32 pings = 33 entries -> >32 overflow!) flushed immediately and disabled bundle mode
  assert.equal(seenPings.length, 32)
  assert.equal(vclient._hasBundlePacket, false)

  // 4. Muted writes produce 0 outbound posts while advancing mutedWatermark
  vclient.setMuted(true)
  vclient.write('arm_animation', { hand: 0 })
  vclient.chat('muted hello')
  assert.equal(writes.length, 0)
  assert.equal(chatRpcs.length, 0)
  assert.ok(vclient.getMutedWatermark() >= 2n)

  // 5. Unmuted writes & channels & chat RPC
  vclient.setMuted(false)
  const brands: string[] = []
  vclient.registerChannel('minecraft:brand', ['string', []], true)
  vclient.on('minecraft:brand', (b: string) => brands.push(b))
  const brandPayload = Buffer.concat([Buffer.from([7]), Buffer.from('vanilla', 'utf8')])
  const cpRaw = encodeServerPacket('1.21.4', 'play', 'custom_payload', {
    channel: 'minecraft:brand',
    data: brandPayload,
  })
  vclient.deliverPacketBody('100', 'play', cpRaw)
  vclient.finishPacket('100')
  assert.deepEqual(brands, ['vanilla'])

  vclient.writeChannel('minecraft:brand', 'lite')
  vclient.chat('hello live')
  assert.equal(writes.length, 1)
  assert.equal(writes[0]!.name, 'custom_payload')
  assert.deepEqual(chatRpcs, ['hello live'])

  // 6. Local end() emits local 'end' and posts 0 physical writes
  let localEnded = false
  vclient.once('end', () => {
    localEnded = true
  })
  const writesBeforeEnd = writes.length
  vclient.end('dehydrate')
  assert.equal(localEnded, true)
  assert.equal(writes.length, writesBeforeEnd)
})
