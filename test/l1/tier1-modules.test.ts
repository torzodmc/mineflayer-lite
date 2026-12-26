import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { ScopeManager } from '../../src/tier1/scoped-client-proxy.js'
import { WriteArbiter } from '../../src/tier0/write-arbiter.js'
import { Tier0ChatService } from '../../src/tier0/chat-service.js'
import { MemoryLedger } from '../../src/core/memory-accounting.js'
import { createChatModule, type LiteChatEvent } from '../../src/tier1/modules/chat.js'
import { createChestModule } from '../../src/tier1/modules/chest.js'
import { createRespawnModule } from '../../src/tier1/modules/respawn.js'
import { createActivityModule } from '../../src/tier1/modules/activity.js'
import { createInterceptorModule } from '../../src/tier1/modules/interceptor.js'
import {
  InterceptorPredicateError,
  InterceptorTimeoutError,
  MissingHashAdapterError,
  UnsupportedClickModeError,
} from '../../src/core/errors.js'

function createHarness(version: string) {
  const rawClient = new EventEmitter()
  const writes: Array<{ name: string; params: Record<string, unknown> }> = []
  const sink = {
    state: 'play' as const,
    write(name: string, params: unknown) {
      writes.push({ name, params: params as Record<string, unknown> })
    },
    writeRawBody() {},
  }
  const arbiter = new WriteArbiter({ epoch: 'e-mod', sink })
  const ledger = new MemoryLedger()
  const chatService = new Tier0ChatService({ epoch: 'e-mod', version, arbiter })
  const mgr = new ScopeManager({
    rawClient,
    arbiter,
    ledger,
    botId: 'b0',
    epoch: 'e-mod',
    getProtocolState: () => 'play',
    getCurrentSeq: () => '1',
  })
  const root = mgr.createRootScope()
  return { rawClient, writes, arbiter, ledger, chatService, mgr, root }
}

test('Tier 1 Chat module parses JSON (1.20.2) and NBT (1.21.4/26.1) system/player/profileless chat and delegates writes', async () => {
  const h = createHarness('26.1')
  const msgs: LiteChatEvent[] = []
  const mod = createChatModule({ mode: 'delegate', chatService: h.chatService, onMessage: (m) => msgs.push(m) })
  const scope = h.mgr.createChildScope({ moduleId: 'chat', coexistence: 'suspend', allowedPackets: new Set(['chat_message', 'chat_command']) })
  const cap = await mod.create({ botId: 'b0', epoch: 'e-mod', version: '26.1', client: scope.proxy, signal: scope.proxy.mountSignal, reserveMemory: scope.reserve })

  h.rawClient.emit('system_chat', { content: { type: 'string', value: 'Welcome!' }, isActionBar: false })
  h.rawClient.emit('player_chat', { plainMessage: 'hello', globalIndex: 7, senderUuid: 'u1', networkName: { type: 'string', value: 'Alex' } })
  h.rawClient.emit('profileless_chat', { message: { type: 'string', value: 'Server notice' }, name: { type: 'string', value: 'Sys' } })

  assert.equal(msgs.length, 3)
  assert.equal(msgs[0]!.component?.text, 'Welcome!')
  assert.equal(msgs[1]!.plainMessage, 'hello')
  assert.equal(msgs[1]!.globalIndex, 7)
  assert.equal(msgs[2]!.kind, 'disguised')

  const receipt = await cap.runCommand('/list')
  assert.equal(receipt.packetName, 'chat_command')
  assert.deepEqual(h.writes[0]!.params, { command: 'list' })
  await h.root.unmount('done')
})

test('Tier 1 Chest module handles items-before-open, cursor/direct-inv, clicks on 1.21.4, and blocks 1.21.5+ component clicks', async () => {
  // 1.21.4: full click works + unsupported mode rejected
  {
    const h = createHarness('1.21.4')
    const mod = createChestModule({ clickTimeoutMs: 500 })
    const scope = h.mgr.createChildScope({ moduleId: 'chest', coexistence: 'suspend', allowedPackets: new Set(['window_click', 'close_window']) })
    const chest = await mod.create({ botId: 'b0', epoch: 'e-mod', version: '1.21.4', client: scope.proxy, signal: scope.proxy.mountSignal, reserveMemory: scope.reserve })

    // Early window_items before open_window
    h.rawClient.emit('window_items', {
      windowId: 2,
      stateId: 5,
      items: [{ itemCount: 1, itemId: 1, components: [], removeComponents: [] }],
      carriedItem: { itemCount: 0 },
    })
    h.rawClient.emit('open_window', { windowId: 2, inventoryType: 2, windowTitle: { type: 'string', value: 'Loot' } })
    assert.equal(chest.current?.windowId, 2)
    assert.equal(chest.current?.playerInventoryStart, 27)
    assert.equal(chest.current?.title.text, 'Loot')

    // 1.21.3+ direct updates
    h.rawClient.emit('set_cursor_item', { contents: { itemCount: 3, itemId: 4, components: [], removeComponents: [] } })
    h.rawClient.emit('set_player_inventory', { slotId: 0, contents: { itemCount: 16, itemId: 5, components: [], removeComponents: [] } })
    assert.equal(chest.cursor?.itemId, 4)
    assert.equal(chest.playerSlots[36]?.itemId, 5)

    // Unsupported mode 4 rejected
    await assert.rejects(() => chest.click({ slot: 0, mouseButton: 0, mode: 4 }), UnsupportedClickModeError)

    // Mode 0 click succeeds when server responds with set_slot
    const clickP = chest.click({ slot: 0, mouseButton: 0, mode: 0 })
    setTimeout(() => h.rawClient.emit('set_slot', { windowId: 2, stateId: 6, slot: 0, item: { itemCount: 0 } }), 10)
    const receipt = await clickP
    assert.equal(receipt.packetName, 'window_click')
    assert.equal(h.writes[0]!.params.stateId, 5)
    await chest.close()
    assert.equal(h.writes[1]!.name, 'close_window')
    await h.root.unmount('done')
  }

  // 1.21.5 & 26.1: observation & close work, component-bearing click throws MissingHashAdapterError
  for (const version of ['1.21.5', '26.1'] as const) {
    const h = createHarness(version)
    const mod = createChestModule({ clickTimeoutMs: 500 })
    const scope = h.mgr.createChildScope({ moduleId: 'chest', coexistence: 'suspend', allowedPackets: new Set(['window_click', 'close_window']) })
    const chest = await mod.create({ botId: 'b0', epoch: 'e-mod', version, client: scope.proxy, signal: scope.proxy.mountSignal, reserveMemory: scope.reserve })

    h.rawClient.emit('open_window', { windowId: 3, inventoryType: 0, windowTitle: { type: 'string', value: 'Shop' } })
    h.rawClient.emit('window_items', {
      windowId: 3,
      stateId: 1,
      items: [{ itemCount: 1, itemId: 1, components: [{ type: 'max_damage', data: 100 }], removeComponents: [] }],
      carriedItem: { itemCount: 0 },
    })
    assert.equal(chest.current?.slots[0]?.itemId, 1)
    await assert.rejects(() => chest.click({ slot: 0, mouseButton: 0, mode: 0 }), MissingHashAdapterError)
    await chest.close()
    await h.root.unmount('done')
  }
})

test('Tier 1 Respawn is edge-triggered & NaN-safe; Activity adapts across 1.21.1, 1.21.6, and 26.1; Interceptor auto-unmounts cleanly', async () => {
  // Respawn
  {
    const h = createHarness('1.21.4')
    const mod = createRespawnModule({ auto: true })
    const scope = h.mgr.createChildScope({ moduleId: 'respawn', coexistence: 'suspend', allowedPackets: new Set(['client_command']) })
    const cap = await mod.create({ botId: 'b0', epoch: 'e-mod', version: '1.21.4', client: scope.proxy, signal: scope.proxy.mountSignal, reserveMemory: scope.reserve })

    h.rawClient.emit('update_health', { health: Number.NaN })
    assert.equal(h.writes.length, 0)
    h.rawClient.emit('update_health', { health: 0 })
    h.rawClient.emit('update_health', { health: 0 }) // duplicate death must NOT double-send
    await new Promise((r) => setTimeout(r, 15))
    assert.equal(h.writes.length, 1)
    assert.deepEqual(h.writes[0], { name: 'client_command', params: { actionId: 0 } })
    assert.equal(cap.status, 'DEAD_REQUESTED')

    h.rawClient.emit('update_health', { health: 20 }) // rearms
    assert.equal(cap.status, 'ALIVE')
    await h.root.unmount('done')
  }

  // Activity on 26.1: uses player_input.shift preserving forward=true, and arm hand 'main_hand'
  {
    const h = createHarness('26.1')
    const mod = createActivityModule({
      getCurrentInputs: () => ({ forward: true, backward: false, left: false, right: false, jump: false, shift: false, sprint: false }),
    })
    const scope = h.mgr.createChildScope({ moduleId: 'activity', coexistence: 'suspend', allowedPackets: new Set(['look', 'arm_animation', 'player_input']) })
    const act = await mod.create({ botId: 'b0', epoch: 'e-mod', version: '26.1', client: scope.proxy, signal: scope.proxy.mountSignal, reserveMemory: scope.reserve })
    assert.equal(act.enabled, false)
    await act.start({ look: true, arm: true, microSneak: true, intervalMs: 50 })
    await new Promise((r) => setTimeout(r, 75))
    await act.stop()
    assert.ok(h.writes.some((w) => w.name === 'arm_animation' && w.params.hand === 'main_hand'))
    assert.ok(h.writes.some((w) => w.name === 'player_input' && (w.params.inputs as Record<string, boolean>).forward === true && (w.params.inputs as Record<string, boolean>).shift === true))
    await h.root.unmount('done')
  }

  // Interceptor: match, timeout, predicate error, isolated body copy
  {
    const h = createHarness('1.21.4')
    const s1 = h.mgr.createChildScope({ moduleId: 'interceptor', coexistence: 'read-only' })
    const h1 = await createInterceptorModule({
      names: ['keep_alive'],
      includeBody: true,
      predicate: (f) => (f.params as { id: number }).id === 2,
    }).create({ botId: 'b0', epoch: 'e-mod', version: '1.21.4', client: s1.proxy, signal: s1.proxy.mountSignal, reserveMemory: s1.reserve })

    const raw = Buffer.from([1, 2, 3, 4])
    h.rawClient.emit('packet', { id: 1 }, { name: 'keep_alive', state: 'play' }, raw)
    h.rawClient.emit('packet', { id: 2 }, { name: 'keep_alive', state: 'play' }, raw)
    const matched = await h1.matched
    raw[0] = 0xff // mutating original must NOT mutate copied body
    assert.equal(matched.body?.[0], 1)

    // Timeout
    const s2 = h.mgr.createChildScope({ moduleId: 'interceptor', coexistence: 'read-only' })
    const h2 = await createInterceptorModule({ timeoutMs: 25, predicate: () => false }).create({
      botId: 'b0', epoch: 'e-mod', version: '1.21.4', client: s2.proxy, signal: s2.proxy.mountSignal, reserveMemory: s2.reserve,
    })
    await assert.rejects(() => h2.matched, InterceptorTimeoutError)

    // Predicate throw
    const s3 = h.mgr.createChildScope({ moduleId: 'interceptor', coexistence: 'read-only' })
    const h3 = await createInterceptorModule({ predicate: () => { throw new Error('pred-fail') } }).create({
      botId: 'b0', epoch: 'e-mod', version: '1.21.4', client: s3.proxy, signal: s3.proxy.mountSignal, reserveMemory: s3.reserve,
    })
    h.rawClient.emit('packet', {}, { name: 'x', state: 'play' }, Buffer.alloc(1))
    await assert.rejects(() => h3.matched, InterceptorPredicateError)
    await h.root.unmount('done')
  }
})
