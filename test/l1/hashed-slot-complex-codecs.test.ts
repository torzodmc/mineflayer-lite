import test from 'node:test'
import assert from 'node:assert/strict'
import { Crc32cHashedSlotAdapter } from '../../src/tier1/hashed-slot.js'
import {
  buildComplexHashOpsCodecRegistry,
  encodeEnchantmentsHash,
  encodeLoreHash,
} from '../../src/tier1/hashed-slot-codecs.js'
import { MissingHashAdapterError } from '../../src/core/errors.js'
import { serializeClientPacket } from '../helpers/goldens.js'

test('V11 Complex HashedSlot codecs preserve provenance, map-order invariance, list-order sensitivity, and fail-closed strict default (V2-G08)', () => {
  const reg = buildComplexHashOpsCodecRegistry('1.21.5')
  assert.equal(reg.provenance, 'hashops-spec')
  assert.ok(reg.codecs.enchantments)
  assert.ok(reg.codecs.lore)
  assert.ok(reg.codecs.custom_data)
  assert.ok(reg.codecs.dyed_color)
  assert.ok(reg.codecs.potion_contents)
  assert.ok(reg.codecs.attribute_modifiers)

  // Enchantments map-order invariance via MAP_ENTRY_ORDER
  const hEnch1 = encodeEnchantmentsHash({ 'minecraft:sharpness': 5, 'minecraft:unbreaking': 3 })
  const hEnch2 = encodeEnchantmentsHash({ 'minecraft:unbreaking': 3, 'minecraft:sharpness': 5 })
  assert.equal(hEnch1, hEnch2)

  // Lore list-order sensitivity
  const hLore1 = encodeLoreHash(['Line A', 'Line B'])
  const hLore2 = encodeLoreHash(['Line B', 'Line A'])
  assert.notEqual(hLore1, hLore2)

  // Strict default (allowSpecDerivedComplexCodecs omitted/false) MUST stay fail-closed!
  const strictAdapter = new Crc32cHashedSlotAdapter('1.21.5')
  assert.throws(
    () =>
      strictAdapter.toWireClickSlot({
        itemId: 300,
        itemCount: 1,
        components: [{ type: 'enchantments', data: { 'minecraft:sharpness': 5 } }],
      }),
    MissingHashAdapterError,
  )

  // Opt-in spec-derived complex codecs round-trip cleanly across 1.21.5, 1.21.11, and 26.1
  for (const version of ['1.21.5', '1.21.11', '26.1'] as const) {
    const adapter = new Crc32cHashedSlotAdapter(version, { allowSpecDerivedComplexCodecs: true })
    const wireSlot = adapter.toWireClickSlot({
      itemId: 300,
      itemCount: 1,
      components: [
        { type: 'enchantments', data: { 'minecraft:sharpness': 5, 'minecraft:unbreaking': 3 } },
        { type: 'lore', data: ['Epic Blade', 'Tier 2'] },
        { type: 'custom_data', data: { type: 'compound', value: { owner: { type: 'string', value: 'bot1' } } } },
        { type: 'dyed_color', data: 0xff3366 },
        { type: 'potion_contents', data: { potion: 'minecraft:swiftness', custom_color: 0x33ccff } },
        {
          type: 'attribute_modifiers',
          data: [{ type: 'minecraft:attack_damage', id: 'base', amount: 7.5, operation: 'add_value', slot: 'mainhand' }],
        },
      ],
    })

    const clickBuf = serializeClientPacket(version, 'play', 'window_click', {
      windowId: 0,
      stateId: 1,
      slot: 36,
      mouseButton: 0,
      mode: 0,
      changedSlots: [],
      cursorItem: wireSlot,
    })
    assert.ok(clickBuf.byteLength > 10)

    // Still fails closed on unknown/modded component even when spec codecs are enabled!
    assert.throws(
      () =>
        adapter.toWireClickSlot({
          itemId: 300,
          itemCount: 1,
          components: [{ type: 'my_custom_mod:relic_power', data: { level: 9 } }],
        }),
      MissingHashAdapterError,
    )
  }
})
