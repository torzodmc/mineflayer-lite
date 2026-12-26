import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { WriteArbiter, RESERVED_PACKETS } from '../../src/tier0/write-arbiter.js'
import { Tier0ChatService, computeLastSeenChecksum } from '../../src/tier0/chat-service.js'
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

test('WriteArbiter fences reserved packets, stale generations, wrong state, and deduplicates requestId (I5/C03/C06)', () => {
  const { sink, writes } = makeSink('play')
  const arbiter = new WriteArbiter({ epoch: 'e1', sink })
  arbiter.setLease({ kind: 'worker', generation: 2n })

  // Reserved packet from worker MUST be rejected
  for (const reserved of ['keep_alive', 'teleport_confirm', 'tick_end', 'chunk_batch_received', 'configuration_acknowledged']) {
    assert.ok(RESERVED_PACKETS.has(reserved))
    const d = arbiter.submitApplication(
      { epoch: 'e1', generation: 2n, state: 'play', requestId: `r-${reserved}`, name: reserved, params: {} },
      '10',
    )
    assert.equal(d.status, 'rejected')
    assert.equal(d.reasonCode, 'PROTOCOL_CAPABILITY')
  }
  assert.equal(writes.length, 0)

  // Stale generation rejected
  const stale = arbiter.submitApplication(
    { epoch: 'e1', generation: 1n, state: 'play', requestId: 'stale-1', name: 'arm_animation', params: { hand: 0 } },
    '10',
  )
  assert.equal(stale.status, 'rejected')
  assert.equal(stale.reasonCode, 'LEASE_REVOKED')

  // Wrong protocol state rejected (PLAY write after real state became CONFIGURATION)
  sink.state = 'configuration'
  const wrongState = arbiter.submitApplication(
    { epoch: 'e1', generation: 2n, state: 'play', requestId: 'wrong-state', name: 'arm_animation', params: { hand: 0 } },
    '11',
  )
  assert.equal(wrongState.status, 'rejected')
  assert.equal(wrongState.reasonCode, 'SCOPE_STATE')

  // Valid request accepted once; duplicate requestId returns cached disposition with zero second write
  sink.state = 'play'
  const ok1 = arbiter.submitApplication(
    { epoch: 'e1', generation: 2n, state: 'play', requestId: 'idem-1', name: 'arm_animation', params: { hand: 0 } },
    '12',
  )
  const ok2 = arbiter.submitApplication(
    { epoch: 'e1', generation: 2n, state: 'play', requestId: 'idem-1', name: 'arm_animation', params: { hand: 0 } },
    '12',
  )
  assert.equal(ok1.status, 'accepted')
  assert.deepEqual(ok2, ok1)
  assert.equal(writes.length, 1)
})

test('Tier0ChatService serializes version-exact chat/command shapes across 1.20.4, 1.21.4, 1.21.5, and 26.1', async () => {
  // 1.20.4 full chat_command
  {
    const { sink, writes } = makeSink('play')
    const arbiter = new WriteArbiter({ epoch: 'e1', sink })
    const svc = new Tier0ChatService({ epoch: 'e1', version: '1.20.4', arbiter })
    const receipt = await svc.runCommand('/say hello', 'unsigned-raw', '5')
    assert.equal(receipt.packetName, 'chat_command')
    assert.equal(receipt.signed, 'no')
    const p = writes[0]!.params as Record<string, unknown>
    assert.equal(p.command, 'say hello')
    assert.ok('acknowledged' in p)
  }

  // 1.21.4 unsigned command has ONLY { command }
  {
    const { sink, writes } = makeSink('play')
    const arbiter = new WriteArbiter({ epoch: 'e1', sink })
    const svc = new Tier0ChatService({ epoch: 'e1', version: '1.21.4', arbiter })
    const receipt = await svc.runCommand('/tp 0 64 0', 'unsigned-raw', '6')
    assert.equal(receipt.packetName, 'chat_command')
    assert.deepEqual(writes[0]!.params, { command: 'tp 0 64 0' })
  }

  // 1.21.5 & 26.1 chat_message includes nonzero checksum byte (0 coerced to 1)
  for (const version of ['1.21.5', '26.1'] as const) {
    const { sink, writes } = makeSink('play')
    const arbiter = new WriteArbiter({ epoch: 'e1', sink })
    const svc = new Tier0ChatService({ epoch: 'e1', version, arbiter })
    const ee = new EventEmitter()
    svc.attach(ee)
    ee.emit('player_chat', { signature: Uint8Array.from([1, 2, 3, 4]), senderUuid: 'u1', plainMessage: 'yo' })
    const receipt = await svc.sendChat('hello world', 'unsigned-raw', '7')
    assert.equal(receipt.packetName, 'chat_message')
    const p = writes[0]!.params as Record<string, unknown>
    assert.equal(typeof p.checksum, 'number')
    assert.ok((p.checksum as number) >= 1 && (p.checksum as number) <= 255)
    assert.equal(p.checksum, computeLastSeenChecksum([Uint8Array.from([1, 2, 3, 4])]))
    svc.dispose()
  }
})
