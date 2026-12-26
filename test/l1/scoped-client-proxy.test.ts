import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { ScopedClientProxyImpl, ScopeManager } from '../../src/tier1/scoped-client-proxy.js'
import { WriteArbiter } from '../../src/tier0/write-arbiter.js'
import { MemoryLedger } from '../../src/core/memory-accounting.js'
import {
  ProtocolCapabilityError,
  ScopePausedError,
  ScopeStateError,
  ScopeUnmountedError,
  SharedMutationError,
} from '../../src/core/errors.js'

function setupEnv() {
  const rawClient = new EventEmitter()
  let physicalEnded = false
  const writes: Array<{ name: string; params: unknown }> = []
  const sink = {
    state: 'play' as const,
    write(name: string, params: unknown) {
      writes.push({ name, params })
    },
    writeRawBody() {},
    end() {
      physicalEnded = true
    },
  }
  const arbiter = new WriteArbiter({ epoch: 'e-scope', sink })
  const ledger = new MemoryLedger()
  const errors: Error[] = []
  const mgr = new ScopeManager({
    rawClient,
    arbiter,
    ledger,
    botId: 'bot0',
    epoch: 'e-scope',
    getProtocolState: () => 'play',
    getCurrentSeq: () => '1',
    onModuleError: (_m, err) => errors.push(err),
  })
  return { rawClient, arbiter, ledger, mgr, writes, errors, getPhysicalEnded: () => physicalEnded }
}

test('U01: Scoped listener identity isolates off(), removeAllListeners(), symbols, duplicates, and foreign listeners', async () => {
  const { rawClient, mgr } = setupEnv()
  const tier0Hits: string[] = []
  const t0 = () => tier0Hits.push('t0')
  const sym = Symbol('packet')
  rawClient.on('x', t0)
  rawClient.on(sym, t0)

  const root = mgr.createRootScope()
  const scopeA = mgr.createChildScope({ moduleId: 'A', coexistence: 'suspend' }).proxy
  const scopeB = mgr.createChildScope({ moduleId: 'B', coexistence: 'suspend' }).proxy

  const log: string[] = []
  const fnA = () => log.push('A')
  const fnB = () => log.push('B')
  scopeA.on('x', fnA)
  scopeA.on('x', fnA) // duplicate
  scopeA.on('y', fnA)
  scopeA.prependListener('x', () => log.push('A-pre'))
  scopeA.on(sym, fnA)
  scopeB.on('x', fnB)

  assert.equal(scopeA.listenerCount('x', fnA), 2)
  assert.equal(scopeA.listeners('x').length, 3)
  assert.equal((scopeA.rawListeners('x')[1] as { listener?: unknown }).listener, fnA)

  // off('x', fnA) removes ONLY A's most recent matching registration
  scopeA.off('x', fnA)
  assert.equal(scopeA.listenerCount('x', fnA), 1)
  assert.equal(scopeB.listenerCount('x', fnB), 1)

  // removeAllListeners() on A leaves Tier0 and B untouched
  scopeA.removeAllListeners()
  assert.equal(scopeA.ownedListenerCount, 0)
  assert.equal(scopeB.listenerCount('x', fnB), 1)
  assert.equal(rawClient.listenerCount('x'), 2) // t0 + fnB
  assert.equal(rawClient.listenerCount(sym), 1) // t0 only

  rawClient.emit('x')
  assert.deepEqual(tier0Hits, ['t0'])
  assert.deepEqual(log, ['B'])
  await root.unmount('done')
  assert.equal(rawClient.listenerCount('x'), 1) // t0 survives root unmount!
})

test('U02 (Review Focus #7): unmount-during-emit suppresses sibling in Node copied array; pause/resume advances generation', async () => {
  const { rawClient, mgr } = setupEnv()
  const root = mgr.createRootScope()
  const s1 = mgr.createChildScope({ moduleId: 's1', coexistence: 'suspend' }).proxy
  const s2 = mgr.createChildScope({ moduleId: 's2', coexistence: 'suspend' }).proxy

  let s2Ran = false
  s1.on('tick', () => {
    void s2.unmount('killed-mid-emit')
  })
  s2.on('tick', () => {
    s2Ran = true
  })

  rawClient.emit('tick')
  assert.equal(s2Ran, false, 's2 must be suppressed synchronously even inside Node copied emit array')

  // Pause -> registering throws ScopeStateError; resume increments activeGeneration and replaces signal
  const gen1 = s1.activeGeneration
  const sig1 = s1.signal
  await s1.pause('tier2')
  assert.equal(sig1.aborted, true)
  assert.throws(() => s1.on('z', () => {}), ScopeStateError)
  await s1.resume()
  assert.equal(s1.activeGeneration, gen1 + 1n)
  assert.equal(s1.signal.aborted, false)

  await root.unmount('done')
})

test('U03/U04/U05: parent/child cleanup, timers cannot resurrect, hostile listeners contained, reserved writes & physical end blocked', async () => {
  const { rawClient, mgr, errors, writes, getPhysicalEnded } = setupEnv()
  const root = mgr.createRootScope()
  const childBundle = mgr.createChildScope({
    moduleId: 'c1',
    coexistence: 'suspend',
    allowedPackets: new Set(['arm_animation']),
  })
  const child = childBundle.proxy

  // U03: shared mutation forbidden
  assert.throws(() => (child as unknown as { setMaxListeners(): void }).setMaxListeners(), SharedMutationError)
  assert.throws(() => (child as unknown as { emit(): void }).emit(), SharedMutationError)

  // U04: timers cleared on unmount and refresh() cannot resurrect
  let timerFired = false
  const t = child.setTimeout(() => { timerFired = true }, 20)
  child.clearTimeout({} as NodeJS.Timeout) // unknown handle is a safe no-op

  // U05: sync throw, async rejection, and hostile thenable never unwind emitter
  child.on('evt', () => { throw new Error('sync-boom') })
  child.on('evt', async () => { throw new Error('async-boom') })
  child.on('evt', () => ({ get then() { throw new Error('hostile-then') } }))

  assert.doesNotThrow(() => rawClient.emit('evt'))
  await new Promise((r) => setTimeout(r, 15))
  assert.ok(errors.length >= 3)

  // Reserved packet rejected; allowed packet accepted
  await assert.rejects(() => child.write('keep_alive', { keepAliveId: 1n }), ProtocolCapabilityError)
  await child.write('arm_animation', { hand: 0 })
  assert.equal(writes.length, 1)

  // Pause rejects writes with ScopePausedError
  await child.pause('tier2')
  await assert.rejects(() => child.write('arm_animation', { hand: 0 }), ScopePausedError)
  await child.resume()

  // Local end() unmounts ONLY child, never closes physical client
  const report = await child.end('local-end')
  assert.equal(report.state, 'UNMOUNTED')
  assert.equal(getPhysicalEnded(), false)
  t.refresh() // must NOT resurrect
  await new Promise((r) => setTimeout(r, 40))
  assert.equal(timerFired, false)

  // Writes after unmount reject ScopeUnmountedError
  await assert.rejects(() => child.write('arm_animation', { hand: 0 }), ScopeUnmountedError)
  await assert.rejects(() => child.writeRaw(new Uint8Array([1])), ScopeUnmountedError)

  await root.unmount('done')
  assert.equal(mgr.getActiveScopeCount(), 0)
  assert.equal(child instanceof ScopedClientProxyImpl, true)
})
