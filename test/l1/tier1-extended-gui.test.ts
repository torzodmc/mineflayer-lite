import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { ScopeManager } from '../../src/tier1/scoped-client-proxy.js'
import { WriteArbiter } from '../../src/tier0/write-arbiter.js'
import { MemoryLedger } from '../../src/core/memory-accounting.js'
import {
  MissingHashAdapterError,
  PayloadBudgetError,
  ProtocolCapabilityError,
} from '../../src/core/errors.js'
import { Crc32cHashedSlotAdapter } from '../../src/tier1/hashed-slot.js'
import { createMerchantModule } from '../../src/tier1/modules/merchant.js'
import { createAnvilModule } from '../../src/tier1/modules/anvil.js'
import { createSignBookModule, extractBookPages } from '../../src/tier1/modules/sign-book.js'

function makeHarness(version = '1.21.4') {
  const raw = new EventEmitter()
  const writes: Array<{ name: string; params: unknown }> = []
  const arbiter = new WriteArbiter({
    epoch: 'e-gui',
    sink: {
      state: 'play',
      write(name, params) {
        writes.push({ name, params })
      },
      writeRawBody() {},
    },
  })
  const manager = new ScopeManager({
    rawClient: raw,
    arbiter,
    ledger: new MemoryLedger(),
    botId: 'b-gui',
    epoch: 'e-gui',
    getProtocolState: () => 'play',
    getCurrentSeq: () => '1',
  })
  return { raw, writes, manager, version }
}

test('Tier 1 merchant parses trade_list, rejects disabled trades, sends select_trade + window_click, and fails closed on 1.21.5+ unmapped outputs (V2-G04)', async () => {
  // 1.21.4 normal trade flow
  {
    const { raw, writes, manager } = makeHarness('1.21.4')
    const mod = createMerchantModule()
    const { proxy, makeHandle, reserve } = manager.createChildScope({
      moduleId: mod.id,
      coexistence: 'suspend',
      allowedPackets: new Set(['select_trade', 'window_click', 'close_window']),
      isReadOnly: false,
    })
    const cap = await mod.create({
      botId: 'b-gui',
      epoch: 'e-gui',
      version: '1.21.4',
      client: proxy,
      signal: proxy.mountSignal,
      reserveMemory: reserve,
    })
    const handle = makeHandle(cap)

    raw.emit('open_window', { windowId: 4, inventoryType: 19, windowTitle: { type: 'string', value: 'Librarian' } })
    raw.emit('trade_list', {
      windowId: 4,
      trades: [
        {
          inputItem1: { itemId: 100, itemCount: 16 },
          outputItem: { itemId: 200, itemCount: 1 },
          tradeDisabled: true,
          nbTradeUses: 12,
          maximumNbTradeUses: 12,
        },
        {
          inputItem1: { itemId: 100, itemCount: 8 },
          outputItem: { itemId: 201, itemCount: 1 },
          tradeDisabled: false,
          nbTradeUses: 0,
          maximumNbTradeUses: 12,
        },
      ],
    })

    assert.equal(cap.getOffers().length, 2)
    await assert.rejects(() => cap.executeTrade(0), ProtocolCapabilityError)

    await cap.executeTrade(1)
    assert.equal(writes.length, 2)
    assert.equal(writes[0]!.name, 'select_trade')
    assert.deepEqual(writes[0]!.params, { slot: 1 })
    assert.equal(writes[1]!.name, 'window_click')
    assert.equal((writes[1]!.params as { slot: number }).slot, 2)
    await handle.unmount('done')
  }

  // 1.21.5+ fail-closed on unmapped complex output component
  {
    const { raw, manager } = makeHarness('1.21.5')
    const mod = createMerchantModule({ hashAdapter: new Crc32cHashedSlotAdapter('1.21.5') })
    const { proxy, makeHandle, reserve } = manager.createChildScope({
      moduleId: mod.id,
      coexistence: 'suspend',
      allowedPackets: new Set(['select_trade', 'window_click', 'close_window']),
      isReadOnly: false,
    })
    const cap = await mod.create({
      botId: 'b-gui',
      epoch: 'e-gui',
      version: '1.21.5',
      client: proxy,
      signal: proxy.mountSignal,
      reserveMemory: reserve,
    })
    const handle = makeHandle(cap)

    raw.emit('open_window', { windowId: 5, inventoryType: 19, windowTitle: { type: 'string', value: 'Librarian' } })
    raw.emit('trade_list', {
      windowId: 5,
      trades: [
        {
          inputItem1: { itemId: 100, itemCount: 8 },
          outputItem: {
            itemId: 201,
            itemCount: 1,
            components: [{ type: 'unmapped_complex_enchant', data: { foo: 1 } }],
          },
          tradeDisabled: false,
          nbTradeUses: 0,
          maximumNbTradeUses: 12,
        },
      ],
    })

    await assert.rejects(() => cap.executeTrade(0), MissingHashAdapterError)
    await handle.unmount('done')
  }
})

test('Tier 1 anvil tracks repair cost, enforces 50-char rename limit, and takes output through SlotHashAdapter (V2-G04)', async () => {
  const { raw, writes, manager } = makeHarness('1.21.4')
  const mod = createAnvilModule()
  const { proxy, makeHandle, reserve } = manager.createChildScope({
    moduleId: mod.id,
    coexistence: 'suspend',
    allowedPackets: new Set(['name_item', 'window_click', 'close_window']),
    isReadOnly: false,
  })
  const cap = await mod.create({
    botId: 'b-gui',
    epoch: 'e-gui',
    version: '1.21.4',
    client: proxy,
    signal: proxy.mountSignal,
    reserveMemory: reserve,
  })
  const handle = makeHandle(cap)

  raw.emit('open_window', { windowId: 6, inventoryType: 8, windowTitle: { type: 'string', value: 'Repair & Name' } })
  raw.emit('craft_progress_bar', { windowId: 6, property: 0, value: 7 })
  assert.equal(cap.getRepairCost(), 7)

  await assert.rejects(() => cap.rename('x'.repeat(51)), PayloadBudgetError)
  await cap.rename('Sharp V')
  await cap.takeOutput()

  assert.equal(writes.length, 2)
  assert.equal(writes[0]!.name, 'name_item')
  assert.deepEqual(writes[0]!.params, { name: 'Sharp V' })
  assert.equal(writes[1]!.name, 'window_click')
  assert.equal((writes[1]!.params as { slot: number }).slot, 2)
  await handle.unmount('done')
})

test('Tier 1 sign-book writes update_sign on open_sign_editor and extracts 1.20.2 legacy + 1.21.4 component book pages (V2-G04)', async () => {
  const { raw, writes, manager } = makeHarness('1.21.4')
  const mod = createSignBookModule()
  const { proxy, makeHandle, reserve } = manager.createChildScope({
    moduleId: mod.id,
    coexistence: 'suspend',
    allowedPackets: new Set(['update_sign']),
    isReadOnly: false,
  })
  const cap = await mod.create({
    botId: 'b-gui',
    epoch: 'e-gui',
    version: '1.21.4',
    client: proxy,
    signal: proxy.mountSignal,
    reserveMemory: reserve,
  })
  const handle = makeHandle(cap)

  raw.emit('open_sign_editor', { location: { x: 1, y: 64, z: 2 }, isFrontText: true })
  await cap.writeSign(['Line1', 'Line2', '', ''])

  assert.equal(writes.length, 1)
  assert.equal(writes[0]!.name, 'update_sign')
  const p = writes[0]!.params as Record<string, unknown>
  assert.deepEqual(p.location, { x: 1, y: 64, z: 2 })
  assert.equal(p.isFrontText, true)
  assert.equal(p.text1, 'Line1')
  assert.equal(p.text2, 'Line2')

  // Legacy 1.20.2 NBT pages (JSON strings)
  const legacyPages = extractBookPages({
    itemId: 900,
    itemCount: 1,
    nbtData: {
      type: 'compound',
      value: {
        pages: {
          type: 'list',
          value: { type: 'string', value: ['{"text":"Page One"}', '{"text":"Page Two"}'] },
        },
      },
    },
  })
  assert.deepEqual(legacyPages, ['Page One', 'Page Two'])

  // Modern 1.21.4 written_book_content component
  const modernPages = extractBookPages({
    itemId: 900,
    itemCount: 1,
    components: [
      {
        type: 'written_book_content',
        data: {
          pages: [
            { raw: { type: 'string', value: 'Modern P1' } },
            { raw: '{"text":"Modern P2"}' },
          ],
        },
      },
    ],
  })
  assert.deepEqual(modernPages, ['Modern P1', 'Modern P2'])
  await handle.unmount('done')
})
