import test from 'node:test'
import assert from 'node:assert/strict'
import mc from 'minecraft-protocol'
import {
  Crc32cHashedSlotAdapter,
  crc32cSignedInt32,
  crc32cUnsigned,
  hashOpsCrc32c,
  nbtToHashOpsValue,
} from '../../src/tier1/hashed-slot.js'
import { MissingHashAdapterError } from '../../src/core/errors.js'

test('Task 31: Castagnoli CRC32C matches RFC 3720 check vector and HashOps produces deterministic map-order-independent i32 hashes', () => {
  // RFC 3720 iSCSI CRC32C standard check value for ASCII "123456789" === 0xE3069283 (-486108541 signed i32)
  assert.equal(crc32cUnsigned(Buffer.from('123456789', 'ascii')), 0xe3069283)
  assert.equal(crc32cSignedInt32(Buffer.from('123456789', 'ascii')), -486108541)

  // Distinct types MUST NOT hash identically (HashOps tag separation)
  const hInt1 = hashOpsCrc32c({ tag: 'int', value: 1 })
  const hByte1 = hashOpsCrc32c({ tag: 'byte', value: 1 })
  const hBoolTrue = hashOpsCrc32c({ tag: 'boolean', value: true })
  const hStr1 = hashOpsCrc32c({ tag: 'string', value: '1' })
  assert.notEqual(hInt1, hByte1)
  assert.notEqual(hInt1, hBoolTrue)
  assert.notEqual(hInt1, hStr1)

  // Map hashing MUST be independent of insertion order (Mojang MAP_ENTRY_ORDER sorting!)
  const mapA = hashOpsCrc32c({
    tag: 'map',
    value: [
      [{ tag: 'string', value: 'alpha' }, { tag: 'int', value: 10 }],
      [{ tag: 'string', value: 'beta' }, { tag: 'int', value: 20 }],
    ],
  })
  const mapB = hashOpsCrc32c({
    tag: 'map',
    value: [
      [{ tag: 'string', value: 'beta' }, { tag: 'int', value: 20 }],
      [{ tag: 'string', value: 'alpha' }, { tag: 'int', value: 10 }],
    ],
  })
  assert.equal(mapA, mapB)

  // NBT compound conversion matches direct HashOps map
  const fromNbt = hashOpsCrc32c(
    nbtToHashOpsValue({
      type: 'compound',
      value: {
        beta: { type: 'int', value: 20 },
        alpha: { type: 'int', value: 10 },
      },
    }),
  )
  assert.equal(fromNbt, mapA)
})

test('Task 31: Crc32cHashedSlotAdapter round-trips window_click cleanly across 1.21.5, 1.21.11, and 26.1 and fails closed on unmapped complex components', () => {
  for (const version of ['1.21.5', '1.21.11', '26.1'] as const) {
    const adapter = new Crc32cHashedSlotAdapter(version)

    // 1. Empty/null cursor MUST encode as undefined (absent option<HashedSlot>)
    assert.equal(adapter.toWireClickSlot(null), undefined)
    assert.equal(adapter.toWireClickSlot({ itemId: 1, itemCount: 0 }), undefined)

    // 2. Plain stack + primitive/unit components + pre-hashed component + removeComponents
    const wireSlot = adapter.toWireClickSlot({
      itemId: 1,
      itemCount: 1,
      components: [
        { type: 'max_damage', data: 100 },
        { type: 'damage', data: 5 },
        { type: 'unbreakable', data: {} },
        { type: 'custom_name', data: { type: 'string', value: 'Excalibur' } },
      ],
      removeComponents: ['attribute_modifiers'],
    })

    // 3. Round-trip through real NMP serializer (client->server) and deserializer (server<-client)!
    const ser = mc.createSerializer({ state: mc.states.PLAY, isServer: false, version, customPackets: {} })
    const des = mc.createDeserializer({ state: mc.states.PLAY, isServer: true, version, customPackets: {} })
    const buf = ser.createPacketBuffer({
      name: 'window_click',
      params: {
        windowId: 0,
        stateId: 7,
        slot: 36,
        mouseButton: 0,
        mode: 0,
        changedSlots: [{ location: 36, item: wireSlot }],
        cursorItem: undefined,
      },
    })
    const parsed = (des as unknown as { parsePacketBuffer(b: Buffer): { data: { name: string; params: Record<string, unknown> } } }).parsePacketBuffer(buf)
    assert.equal(parsed.data.name, 'window_click')
    assert.equal(parsed.data.params.cursorItem, undefined)
    const changed = parsed.data.params.changedSlots as Array<{ location: number; item: { components: Array<{ type: string; hash: number }> } }>
    assert.equal(changed.length, 1)
    assert.equal(changed[0]!.item.components.length, 4)

    // 4. Unmapped complex component MUST still fail closed with MissingHashAdapterError (zero guessing!)
    assert.throws(
      () =>
        adapter.toWireClickSlot({
          itemId: 1,
          itemCount: 1,
          components: [{ type: 'unmapped_custom_codec_xyz', data: { foo: 1 } }],
        }),
      MissingHashAdapterError,
    )
  }
})
