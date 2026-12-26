import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import mc from 'minecraft-protocol'
import { EntityRecorder } from '../../src/recorder/entity-store.js'
import { InventoryRecorder, mapDirectPlayerInventorySlot } from '../../src/recorder/inventory-store.js'
import { readUnsignedVarInt } from '../../src/core/varint.js'
import { ProtocolCapabilityError } from '../../src/core/errors.js'
import type { PacketRef } from '../../src/recorder/types.js'
import { buildMultiSlotEquipmentPacket } from '../helpers/goldens.js'

function pkt(seq: string, name: string, payload: Uint8Array = new Uint8Array([1]), idBytes: Uint8Array = new Uint8Array([1])): PacketRef {
  return {
    epoch: 'e-ent',
    seq,
    observedMonoMs: 1,
    observedWallMs: 1,
    phase: 'play',
    name,
    numericId: idBytes[0]!,
    idBytes,
    payload,
    bundleDepth: 0,
  }
}

test('Review Focus #1 (U1/U08): EntityRecorder clones entity_equipment bytes before mutating NMP parser clears continuation bit', () => {
  const version = '1.21.4'
  const wireBuf = buildMultiSlotEquipmentPacket(version, 42)
  const expectedSha = createHash('sha256').update(wireBuf).digest('hex')
  const { value: numId, size: idSize } = readUnsignedVarInt(wireBuf, 0)

  const rec = new EntityRecorder('raw-journal')
  const ref: PacketRef = {
    epoch: 'e-eq',
    seq: '1',
    observedMonoMs: 1,
    observedWallMs: 1,
    phase: 'play',
    name: 'entity_equipment',
    numericId: numId,
    idBytes: wireBuf.subarray(0, idSize),
    payload: wireBuf.subarray(idSize),
    bundleDepth: 0,
  }

  rec.applyInbound(ref)

  // Now deliberately run NMP's mutating deserializer directly on wireBuf (which clears bit 0x80 in-place!)
  const deserializer = mc.createDeserializer({ state: mc.states.PLAY, isServer: false, version, customPackets: {} })
  deserializer.parsePacketBuffer(wireBuf)

  const saved = rec.getRawJournal()[0]!
  const reconstructed = Buffer.concat([Buffer.from(saved.idBytes), Buffer.from(saved.payload)])
  assert.equal(createHash('sha256').update(reconstructed).digest('hex'), expectedSha)
})

test('EntityRecorder tracks incarnations across ID reuse, scopes players-only, and allows compact-all in V5 unless explicitly disabled', () => {
  assert.throws(() => new EntityRecorder('compact-all', { enableCompactAll: false }), ProtocolCapabilityError)
  assert.doesNotThrow(() => new EntityRecorder('compact-all'))

  const rec = new EntityRecorder('players-only')
  rec.applyInbound(pkt('1', 'player_info'), { data: [{ uuid: 'player-uuid-1' }] })
  rec.applyInbound(pkt('2', 'spawn_entity'), { entityId: 10, objectUUID: 'player-uuid-1', x: 1, y: 64, z: 2 })
  rec.applyInbound(pkt('3', 'spawn_entity'), { entityId: 11, objectUUID: 'mob-uuid-1', x: 5, y: 64, z: 5 })

  let snap = rec.snapshot()
  assert.ok(snap.entities['10'])
  assert.equal(snap.entities['10']!.incarnation, 1)
  assert.equal(snap.entities['11'], undefined, 'non-player mob must be omitted in players-only mode')

  // Destroy ID 10 and reuse ID 10 -> incarnation increments to 2
  rec.applyInbound(pkt('4', 'entity_destroy'), { entityIds: [10] })
  rec.applyInbound(pkt('5', 'spawn_entity'), { entityId: 10, objectUUID: 'player-uuid-1', x: 9, y: 64, z: 9 })
  snap = rec.snapshot()
  assert.equal(snap.entities['10']!.incarnation, 2)
  assert.equal(snap.entities['10']!.pose.position.x, 9)
})

test('U6: InventoryRecorder handles items-before-open, set_cursor_item, 1.21.3+ set_player_inventory, and useItemSequence', () => {
  assert.equal(mapDirectPlayerInventorySlot(0), 36)
  assert.equal(mapDirectPlayerInventorySlot(8), 44)
  assert.equal(mapDirectPlayerInventorySlot(9), 9)
  assert.equal(mapDirectPlayerInventorySlot(36), 8)
  assert.equal(mapDirectPlayerInventorySlot(39), 5)
  assert.equal(mapDirectPlayerInventorySlot(40), 45)

  const inv = new InventoryRecorder()
  // Early window_items arrives BEFORE open_window(id=3)
  inv.applyInbound(pkt('1', 'window_items'), { windowId: 3, stateId: 12, items: [{ itemId: 1, itemCount: 5 }], carriedItem: null })
  inv.applyInbound(pkt('2', 'open_window'), { windowId: 3, inventoryType: 2 })

  // 1.21.3+ direct cursor & player inventory updates must NOT alter globalStateId
  inv.applyInbound(pkt('3', 'set_cursor_item'), { contents: { itemId: 2, itemCount: 1 } })
  inv.applyInbound(pkt('4', 'set_player_inventory'), { slotId: 0, contents: { itemId: 3, itemCount: 64 } })

  // Outbound use_item sequence 7 recorded
  inv.recordOutbound({ kind: 'interaction', interaction: { outboundOrdinal: '1', action: 'use_item', sequence: 7 } })
  inv.recordOutbound({ kind: 'held_item_slot', slot: 4 })

  const snap = inv.snapshot()
  assert.equal(snap.globalStateId, 12)
  assert.equal(snap.activeWindow?.id, 3)
  assert.deepEqual(snap.activeWindow?.slots['0'], { itemId: 1, itemCount: 5 })
  assert.deepEqual(snap.playerWindow.cursor, { itemId: 2, itemCount: 1 })
  assert.deepEqual(snap.playerWindow.slots['36'], { itemId: 3, itemCount: 64 })
  assert.equal(snap.useItemSequence, 7)
  assert.equal(snap.effectiveSelectedSlot, 4)
})
