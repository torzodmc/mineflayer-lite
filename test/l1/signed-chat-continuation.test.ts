import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { generateKeyPairSync, randomBytes } from 'node:crypto'
import { WriteArbiter } from '../../src/tier0/write-arbiter.js'
import { Tier0ChatService, computeLastSeenChecksum } from '../../src/tier0/chat-service.js'
import { ProtocolCapabilityError } from '../../src/core/errors.js'

test('U13/U16: Tier0ChatService exports/restores ChatProtocolState across 25 signed messages with strict session index continuation, last-seen checksum, and zero duplicate ACKs', async () => {
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 1024,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  })

  for (const version of ['1.20.4', '1.21.4', '1.21.5', '26.1'] as const) {
    const writes: Array<{ name: string; params: Record<string, unknown> }> = []
    const sink = {
      state: 'play' as const,
      write(name: string, params: unknown) {
        writes.push({ name, params: params as Record<string, unknown> })
      },
      writeRawBody() {},
    }
    const arbiter = new WriteArbiter({ epoch: `ep-chat-${version}`, sink })
    const signingContext = {
      profileUuid: '00000000-0000-3000-8000-0000000000aa',
      sessionUuid: '11111111-2222-3333-4444-555555555555',
      privateKeyPem: privateKey,
    }
    const rawClient = new EventEmitter()
    const svc1 = new Tier0ChatService({
      epoch: `ep-chat-${version}`,
      version,
      arbiter,
      signingContext,
    })
    svc1.attach(rawClient)

    // Feed 25 inbound signed player_chat packets to saturate the 20-entry last-seen ring
    const sigs: Buffer[] = []
    for (let i = 0; i < 25; i++) {
      const sig = randomBytes(256)
      sigs.push(sig)
      rawClient.emit('player_chat', {
        senderUuid: '00000000-0000-3000-8000-0000000000bb',
        index: i,
        signature: sig,
        plainMessage: `in-${i}`,
      })
    }

    // Send 25 signed outbound messages -> advances sessionIndex 0..24 -> 25
    for (let i = 0; i < 25; i++) {
      const receipt = await svc1.sendChat(`msg-${i}`, 'delegate', String(i + 1), { requireSigned: true })
      assert.equal(receipt.signed, 'yes')
    }

    const exported = svc1.exportState()
    assert.equal(exported.session?.uuid, signingContext.sessionUuid)
    assert.equal(exported.session?.index, 25)
    assert.ok(exported.lastChatSignature instanceof Uint8Array)

    // Restore into fresh Tier0ChatService instance (simulating continuation) -> 0 historical ACK writes emitted
    const writesBeforeRestore = writes.length
    const svc2 = new Tier0ChatService({
      epoch: `ep-chat-${version}`,
      version,
      arbiter,
      signingContext,
    })
    svc2.restoreState(exported)
    assert.equal(writes.length, writesBeforeRestore, 'restoring ChatProtocolState must emit 0 historical ACKs')

    // Send message #26 -> strictly increments sessionIndex 25 -> 26 and preserves 1.21.5+ checksum
    const r26 = await svc2.sendChat('msg-26', 'delegate', '26', { requireSigned: true })
    assert.equal(r26.signed, 'yes')
    assert.equal(svc2.exportState().session?.index, 26)

    const lastWrite = writes[writes.length - 1]!
    assert.equal(lastWrite.name, 'chat_message')
    if (version === '1.21.5' || version === '26.1') {
      const expectedChecksum = computeLastSeenChecksum(sigs.slice(-20).reverse())
      assert.equal(lastWrite.params.checksum, expectedChecksum)
    }

    // Missing signing keys -> requireSigned rejects with explicit ProtocolCapabilityError (never fakes signature!)
    const unsignedSvc = new Tier0ChatService({ epoch: `ep-chat-${version}`, version, arbiter })
    await assert.rejects(
      () => unsignedSvc.sendChat('must-sign', 'delegate', '27', { requireSigned: true }),
      ProtocolCapabilityError,
    )

    svc1.dispose()
  }
})
