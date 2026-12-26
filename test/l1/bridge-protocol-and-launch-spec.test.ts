import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import {
  assertCloneablePayload,
  createWorkerLaunchSpec,
  sanitizeWorkerEnv,
} from '../../src/tier2/launch-spec.js'
import { assertValidEnvelope, createEnvelope } from '../../src/tier2/protocol.js'
import { ProtocolCapabilityError, SerializationError } from '../../src/core/errors.js'

test('WorkerLaunchSpec sanitizes execArgv (never inherits --expose-gc) and env (strips NODE_OPTIONS & secrets)', () => {
  const compiled = createWorkerLaunchSpec('compiled')
  assert.equal(compiled.mode, 'compiled')
  assert.ok(compiled.entryUrl.href.endsWith('/worker-entry.js'))
  assert.ok(!compiled.execArgv.includes('--expose-gc'))

  const tsxDev = createWorkerLaunchSpec('tsx-dev')
  assert.deepEqual(tsxDev.execArgv, ['--import', 'tsx'])
  assert.ok(tsxDev.entryUrl.href.endsWith('/worker-entry.ts'))

  const tsNodeDev = createWorkerLaunchSpec('ts-node-dev')
  assert.deepEqual(tsNodeDev.execArgv, ['--loader', 'ts-node/esm'])

  const cleanEnv = sanitizeWorkerEnv({
    PATH: '/usr/bin',
    NODE_OPTIONS: '--import ./evil.js',
    MINEFLAYER_PROXY_PASSWORD: 'secret',
    API_TOKEN: 'tok123',
    SAFE_VAR: 'hello',
  })
  assert.equal(cleanEnv.PATH, '/usr/bin')
  assert.equal(cleanEnv.SAFE_VAR, 'hello')
  assert.equal(cleanEnv.NODE_OPTIONS, undefined)
  assert.equal(cleanEnv.MINEFLAYER_PROXY_PASSWORD, undefined)
  assert.equal(cleanEnv.API_TOKEN, undefined)
})

test('assertCloneablePayload rejects functions, EventEmitters, and AbortSignal before Worker spawn', () => {
  assert.doesNotThrow(() =>
    assertCloneablePayload({ a: 1, b: 2n, c: new Uint8Array([1, 2]), nested: { ok: true } }),
  )
  assert.throws(() => assertCloneablePayload({ fn: () => {} }), SerializationError)
  assert.throws(() => assertCloneablePayload({ sig: new AbortController().signal }), SerializationError)
  assert.throws(() => assertCloneablePayload({ ee: new EventEmitter() }), SerializationError)
})

test('BridgeEnvelope validator enforces version, epoch, generation, and monotonic seq', () => {
  const env = createEnvelope('ep-1', 2n, 5n, 'play', 'HEARTBEAT', { ok: true })
  assert.equal(assertValidEnvelope(env, { epoch: 'ep-1', generation: 2n, minSeq: 5n }).type, 'HEARTBEAT')

  assert.throws(() => assertValidEnvelope({ ...env, v: 2 }, {}), SerializationError)
  assert.throws(() => assertValidEnvelope(env, { epoch: 'ep-other' }), ProtocolCapabilityError)
  assert.throws(() => assertValidEnvelope(env, { epoch: 'ep-1', generation: 3n }), ProtocolCapabilityError)
  assert.throws(() => assertValidEnvelope(env, { epoch: 'ep-1', generation: 2n, minSeq: 6n }), ProtocolCapabilityError)
})
