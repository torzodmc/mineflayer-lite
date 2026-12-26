import test from 'node:test'
import assert from 'node:assert/strict'
import { WriteArbiter } from '../../src/tier0/write-arbiter.js'
import { OutboundRateLimiter } from '../../src/tier0/rate-limiter.js'
import { planSmoothLookPath, samplePacedDelayMs } from '../../src/tier1/pacing.js'
import type { ProtocolState } from '../../src/core/types.js'

function makeSink(initialState: ProtocolState = 'play') {
  const writes: Array<{ kind: 'write' | 'raw'; name?: string; params?: unknown; raw?: Uint8Array }> = []
  const sink = {
    state: initialState,
    write(name: string, params: unknown) {
      writes.push({ kind: 'write', name, params })
    },
    writeRawBody(raw: Uint8Array) {
      writes.push({ kind: 'raw', raw })
    },
  }
  return { sink, writes }
}

test('OutboundRateLimiter enforces class & global buckets, refills with monotonic clock, and NEVER throttles Tier 0 reserved liveness packets (V2-G01)', () => {
  let now = 1000
  const limiter = new OutboundRateLimiter({
    enabled: true,
    mode: 'reject',
    global: { capacity: 5, refillPerSec: 10 },
    classes: {
      window_click: { capacity: 2, refillPerSec: 1 },
    },
    clock: () => now,
  })

  const { sink, writes } = makeSink('play')
  const arbiter = new WriteArbiter({ epoch: 'e1', sink, rateLimiter: limiter })
  arbiter.setLease({ kind: 'tier1', mountId: 'm1' })

  // 2 window_click writes succeed
  const d1 = arbiter.submitApplication(
    { epoch: 'e1', mountId: 'm1', state: 'play', requestId: 'wc-1', name: 'window_click', params: { slot: 0 } },
    '1',
  )
  const d2 = arbiter.submitApplication(
    { epoch: 'e1', mountId: 'm1', state: 'play', requestId: 'wc-2', name: 'window_click', params: { slot: 1 } },
    '2',
  )
  assert.equal(d1.status, 'accepted')
  assert.equal(d2.status, 'accepted')
  assert.equal(writes.length, 2)

  // 3rd window_click exceeds class bucket -> rejected with RATE_LIMITED and deterministic retryAfterMs
  const d3 = arbiter.submitApplication(
    { epoch: 'e1', mountId: 'm1', state: 'play', requestId: 'wc-3', name: 'window_click', params: { slot: 2 } },
    '3',
  )
  assert.equal(d3.status, 'rejected')
  assert.equal(d3.reasonCode, 'RATE_LIMITED')
  assert.equal(d3.retryAfterMs, 1000)
  assert.equal(writes.length, 2)

  // Exhaust remaining global tokens (3 left of 5) with arm_animation
  for (let i = 0; i < 3; i++) {
    const ok = arbiter.submitApplication(
      { epoch: 'e1', mountId: 'm1', state: 'play', requestId: `arm-${i}`, name: 'arm_animation', params: { hand: 0 } },
      String(10 + i),
    )
    assert.equal(ok.status, 'accepted')
  }
  const throttledArm = arbiter.submitApplication(
    { epoch: 'e1', mountId: 'm1', state: 'play', requestId: 'arm-over', name: 'arm_animation', params: { hand: 0 } },
    '15',
  )
  assert.equal(throttledArm.status, 'rejected')
  assert.equal(throttledArm.reasonCode, 'RATE_LIMITED')
  assert.equal(throttledArm.retryAfterMs, 100)
  assert.equal(writes.length, 5)

  // Review Focus #1: Tier 0 reserved liveness packets MUST bypass limiter 100% even when global bucket is 0!
  const ka = arbiter.submitReserved('keep_alive', { keepAliveId: 42n }, '16')
  const tp = arbiter.submitReserved('teleport_confirm', { teleportId: 7 }, '17')
  const te = arbiter.submitReserved('tick_end', {}, '18')
  const cb = arbiter.submitReserved('chunk_batch_received', { chunksPerTick: 2 }, '19')
  assert.equal(ka.status, 'accepted')
  assert.equal(tp.status, 'accepted')
  assert.equal(te.status, 'accepted')
  assert.equal(cb.status, 'accepted')
  assert.equal(writes.length, 9)

  // Defense-in-depth: direct limiter.tryConsume on reserved packets always allows
  assert.deepEqual(limiter.tryConsume('keep_alive'), { allowed: true })
  assert.deepEqual(limiter.tryConsume('pong'), { allowed: true })

  // Invalid/stale lease requests MUST NOT burn legitimate tokens
  now += 1000 // Refills global to 5 (capped), window_click to 1
  const stale = arbiter.submitApplication(
    { epoch: 'e1', mountId: 'wrong-mount', state: 'play', requestId: 'stale-1', name: 'window_click', params: {} },
    '20',
  )
  assert.equal(stale.status, 'rejected')
  assert.equal(stale.reasonCode, 'LEASE_REVOKED')

  // The refilled window_click token is still intact!
  const d4 = arbiter.submitApplication(
    { epoch: 'e1', mountId: 'm1', state: 'play', requestId: 'wc-4', name: 'window_click', params: { slot: 3 } },
    '21',
  )
  assert.equal(d4.status, 'accepted')
  const stats = limiter.getStats()
  assert.equal(stats.consumed, 6)
  assert.equal(stats.rejected, 2)
  assert.equal(stats.byClass.window_click, 3)
  assert.equal(stats.byClass.action, 3)
})

test('planSmoothLookPath wraps yaw across shortest +180/-180 arc, clamps pitch, and samplePacedDelayMs stays bounded', () => {
  const path = planSmoothLookPath(
    { yaw: 170, pitch: 0 },
    { yaw: -170, pitch: 45 },
    { maxDegPerStep: 10, stepMs: 50, rng: () => 0.5, jitterDeg: 0 },
  )
  assert.ok(path.length >= 2)
  // Every intermediate step must stay within shortest arc around ±180 (not sweeping through 0!)
  for (const step of path) {
    assert.ok(step.pitch >= -90 && step.pitch <= 90)
    assert.ok(Math.abs(step.yaw) >= 169.9, `Expected yaw near ±180 shortest arc, got ${step.yaw}`)
  }
  const last = path[path.length - 1]!
  assert.equal(last.yaw, -170)
  assert.equal(last.pitch, 45)

  // Pitch clamping
  const clamped = planSmoothLookPath({ yaw: 0, pitch: 0 }, { yaw: 0, pitch: 150 }, { rng: () => 0.5 })
  assert.equal(clamped[clamped.length - 1]!.pitch, 90)

  // Bounded triangular delay sampling
  for (let i = 0; i <= 10; i++) {
    const d = samplePacedDelayMs(100, 30, () => i / 10)
    assert.ok(d >= 70 && d <= 130, `Delay ${d} out of [70, 130]`)
  }
  assert.equal(samplePacedDelayMs(10, 50, () => 0), 0)
})
