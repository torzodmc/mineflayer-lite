import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { ScopeManager } from '../../src/tier1/scoped-client-proxy.js'
import { WriteArbiter } from '../../src/tier0/write-arbiter.js'
import { MemoryLedger } from '../../src/core/memory-accounting.js'
import { createUiStateModule } from '../../src/tier1/modules/ui-state.js'
import { createRadarModule, type RadarEvent } from '../../src/tier1/modules/radar.js'
import type { EntityState, PlayerInfoState } from '../../src/recorder/types.js'
import type { AuthoritativePose } from '../../src/tier0/control-plane.js'

function makeHarness() {
  const raw = new EventEmitter()
  const writes: Array<{ name: string; params: unknown }> = []
  const arbiter = new WriteArbiter({
    epoch: 'e-ui',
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
    botId: 'b-ui',
    epoch: 'e-ui',
    getProtocolState: () => 'play',
    getCurrentSeq: () => '1',
  })
  return { raw, writes, arbiter, manager }
}

test('Tier 1 ui-state tracks scoreboards (legacy + modern no-action), teams, tab, bossbars, titles, actionBar, and waitForSidebarMatch (V2-G04)', async () => {
  const { raw, manager } = makeHarness()
  const mod = createUiStateModule()
  assert.equal(mod.defaultCoexistence, 'read-only')

  const { proxy, makeHandle, reserve } = manager.createChildScope({
    moduleId: mod.id,
    coexistence: 'read-only',
    allowedPackets: new Set(),
    isReadOnly: true,
  })
  const cap = await mod.create({
    botId: 'b-ui',
    epoch: 'e-ui',
    version: '1.21.4',
    client: proxy,
    signal: proxy.mountSignal,
    reserveMemory: reserve,
  })
  const handle = makeHandle(cap)

  // Create objective & assign to sidebar (position 1)
  raw.emit('scoreboard_objective', {
    name: 'sb_main',
    action: 0,
    displayText: { type: 'string', value: 'SkyBlock' },
  })
  raw.emit('scoreboard_display_objective', { position: 1, name: 'sb_main' })

  // Team applying prefix/suffix to entry 'line_bal'
  raw.emit('teams', {
    team: 't_bal',
    mode: 0,
    prefix: { type: 'string', value: 'Balance: ' },
    suffix: { type: 'string', value: '$500' },
    players: ['line_bal'],
  })

  // Modern 1.20.3+ no-action scoreboard_score + legacy action=0 score
  raw.emit('scoreboard_score', { scoreName: 'line_bal', itemName: 'line_bal', value: 10, score: 10 })
  raw.emit('scoreboard_score', { scoreName: 'sb_main', itemName: 'line_bal', value: 10 })
  raw.emit('scoreboard_score', { scoreName: 'sb_main', itemName: 'Header', action: 0, value: 20 })

  // Tab header/footer, boss_bar, titles, actionBar (anonymous NBT)
  raw.emit('playerlist_header', {
    header: { type: 'string', value: 'Welcome Hub' },
    footer: { type: 'string', value: 'Online: 42' },
  })
  raw.emit('boss_bar', {
    entityUUID: 'bb-1',
    action: 0,
    title: { type: 'string', value: 'Event Boss' },
    health: 0.75,
    color: 1,
    dividers: 0,
  })
  raw.emit('boss_bar', { entityUUID: 'bb-1', action: 2, health: 0.5 })
  raw.emit('set_title_text', { text: { type: 'string', value: 'Victory' } })
  raw.emit('set_title_subtitle', { text: { type: 'string', value: 'Stage 1' } })
  raw.emit('system_chat', { content: { type: 'string', value: 'Mana: 100/100' }, isActionBar: true })

  const snap = cap.getSnapshot()
  assert.ok(snap.sidebar)
  assert.equal(snap.sidebar.title, 'SkyBlock')
  assert.equal(snap.sidebar.lines.length, 2)
  assert.equal(snap.sidebar.lines[0]!.score, 20)
  assert.equal(snap.sidebar.lines[0]!.displayText, 'Header')
  assert.equal(snap.sidebar.lines[1]!.displayText, 'Balance: line_bal$500')
  assert.equal(snap.tabHeader, 'Welcome Hub')
  assert.equal(snap.tabFooter, 'Online: 42')
  assert.equal(snap.bossBars['bb-1']?.health, 0.5)
  assert.equal(snap.title, 'Victory')
  assert.equal(snap.subtitle, 'Stage 1')
  assert.equal(snap.actionBar, 'Mana: 100/100')

  // Live waitForSidebarMatch resolves when team suffix updates balance to $900
  const waitP = cap.waitForSidebarMatch(/\$900/, { timeoutMs: 2000 })
  raw.emit('teams', {
    team: 't_bal',
    mode: 2,
    prefix: { type: 'string', value: 'Balance: ' },
    suffix: { type: 'string', value: '$900' },
  })
  const matched = await waitP
  assert.ok(matched.displayText.includes('$900'))

  // Reset score removes line cleanly
  raw.emit('reset_score', { entity_name: 'Header', objective_name: 'sb_main' })
  assert.equal(cap.getSnapshot().sidebar!.lines.length, 1)

  // Unmount rejects pending waiters cleanly with zero leaked listeners
  const danglingWait = cap.waitForSidebarMatch(/NEVER_MATCHES/, { timeoutMs: 5000 })
  await handle.unmount('done')
  await assert.rejects(() => danglingWait)
  assert.equal(raw.eventNames().length, 0)
})

test('Tier 1 radar fires enter/exit zone events, respects ignore list, and clears poll timer on unmount (V2-G04)', async () => {
  const { raw, manager } = makeHarness()
  const selfPose: AuthoritativePose = {
    x: 0,
    y: 64,
    z: 0,
    dx: 0,
    dy: 0,
    dz: 0,
    yaw: 0,
    pitch: 0,
    onGround: true,
    absolute: true,
  }
  let strangerX = 24
  let friendX = 3

  const makeEnt = (id: number, x: number, uuid: string): EntityState => ({
    id,
    incarnation: 1,
    kind: 'player',
    spawn: {
      epoch: 'e-ui',
      seq: '1',
      observedMonoMs: 1,
      observedWallMs: 1,
      phase: 'play',
      name: 'spawn_entity',
      numericId: 1,
      idBytes: new Uint8Array([1]),
      payload: new Uint8Array([1]),
      params: { objectUUID: uuid },
      bundleDepth: 0,
    },
    pose: {
      position: { x, y: 64, z: 0 },
      velocity: { x: 0, y: 0, z: 0 },
      yawRad: 0,
      pitchRad: 0,
      headYawRad: 0,
      onGround: true,
      absolute: true,
    },
    metadata: {},
    equipment: {},
    attributes: {},
    effects: {},
    rawFallback: [],
    lastSeq: '1',
  })

  const players: Record<string, PlayerInfoState> = {
    'friend-1': {
      uuid: 'friend-1',
      addPlayer: {
        epoch: 'e-ui',
        seq: '1',
        observedMonoMs: 1,
        observedWallMs: 1,
        phase: 'play',
        name: 'player_info',
        numericId: 1,
        idBytes: new Uint8Array([1]),
        payload: new Uint8Array([1]),
        params: { data: [{ uuid: 'friend-1', player: { name: 'FriendAlice' } }] },
        bundleDepth: 0,
      },
      actions: {},
      lastSeq: '1',
    },
    'stranger-1': {
      uuid: 'stranger-1',
      addPlayer: {
        epoch: 'e-ui',
        seq: '2',
        observedMonoMs: 1,
        observedWallMs: 1,
        phase: 'play',
        name: 'player_info',
        numericId: 1,
        idBytes: new Uint8Array([1]),
        payload: new Uint8Array([1]),
        params: { data: [{ uuid: 'stranger-1', player: { name: 'StrangerBob' } }] },
        bundleDepth: 0,
      },
      actions: {},
      lastSeq: '2',
    },
  }

  const mod = createRadarModule({
    getEntitySnapshot: () => ({
      entities: {
        '10': makeEnt(10, friendX, 'friend-1'),
        '11': makeEnt(11, strangerX, 'stranger-1'),
      },
      players,
      complete: true,
      notes: [],
    }),
    getSelfPose: () => selfPose,
    pollIntervalMs: 15,
  })
  assert.equal(mod.defaultCoexistence, 'read-only')

  const { proxy, makeHandle, reserve } = manager.createChildScope({
    moduleId: mod.id,
    coexistence: 'read-only',
    allowedPackets: new Set(),
    isReadOnly: true,
  })
  const cap = await mod.create({
    botId: 'b-ui',
    epoch: 'e-ui',
    version: '1.21.4',
    client: proxy,
    signal: proxy.mountSignal,
    reserveMemory: reserve,
  })
  const handle = makeHandle(cap)

  const events: RadarEvent[] = []
  cap.addZone(
    { id: 'alert-16', radius: 16, kindFilter: 'player', ignoreUuids: new Set(['friend-1']) },
    (ev) => events.push(ev),
  )

  await new Promise((r) => setTimeout(r, 40))
  assert.equal(events.length, 0, 'Friend inside 16m must be ignored and stranger at 24m is outside')

  // Stranger moves to 10m -> exactly 1 enter event
  strangerX = 10
  await new Promise((r) => setTimeout(r, 50))
  assert.equal(events.length, 1)
  assert.equal(events[0]!.type, 'enter')
  assert.equal(events[0]!.contact.username, 'StrangerBob')

  // Stranger moves back out to 20m -> exactly 1 exit event
  strangerX = 20
  await new Promise((r) => setTimeout(r, 50))
  assert.equal(events.length, 2)
  assert.equal(events[1]!.type, 'exit')

  await handle.unmount('done')
  // Moving back after unmount fires zero events
  strangerX = 2
  await new Promise((r) => setTimeout(r, 40))
  assert.equal(events.length, 2)
})
