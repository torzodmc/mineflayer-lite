import test from 'node:test'
import assert from 'node:assert/strict'
import { getProtocolCapabilities, assertSupportedVersion, PINNED_STACK } from '../../src/core/version-matrix.js'
import { MemoryLedger } from '../../src/core/memory-accounting.js'
import {
  MemoryBudgetError,
  PayloadBudgetError,
  UnsupportedVersionError,
  ConnectError,
  serializeWireError,
} from '../../src/core/errors.js'

test('version capability matrix enforces verified protocol cutoffs across 1.20.2 through 26.1', () => {
  assert.equal(PINNED_STACK.mineflayer, '4.39.0')
  assert.equal(PINNED_STACK.minecraftProtocol, '1.68.0')
  assert.equal(PINNED_STACK.minecraftData, '3.119.0')

  const v1202 = getProtocolCapabilities('1.20.2')
  assert.equal(v1202.protocolVersion, 764)
  assert.equal(v1202.hasConfigurationState, true)
  assert.equal(v1202.unloadChunkIsZX, true)
  assert.equal(v1202.resourcePackUsesUuid, false)
  assert.equal(v1202.hasTickEnd, false)

  const v1204 = getProtocolCapabilities('1.20.4')
  assert.equal(v1204.protocolVersion, 765)
  assert.equal(v1204.schemaPath, 'pc/1.20.3')
  assert.equal(v1204.resourcePackUsesUuid, true)
  assert.equal(v1204.chatComponentsAreNbt, true)
  assert.equal(v1204.hasTransferAndCookies, false)

  const v1211 = getProtocolCapabilities('1.21.1')
  assert.equal(v1211.protocolVersion, 767)
  assert.equal(v1211.hasTransferAndCookies, true)
  assert.equal(v1211.chatTypeIsHolder, true)
  assert.equal(v1211.hasTickEnd, false)
  assert.equal(v1211.usesMovementFlags, false)

  const v1213 = getProtocolCapabilities('1.21.3')
  assert.equal(v1213.protocolVersion, 768)
  assert.equal(v1213.hasTickEnd, true)
  assert.equal(v1213.usesMovementFlags, true)
  assert.equal(v1213.hasDirectInventoryAndCursor, true)
  assert.equal(v1213.hasPlayerLoaded, false)

  const v1214 = getProtocolCapabilities('1.21.4')
  assert.equal(v1214.protocolVersion, 769)
  assert.equal(v1214.hasPlayerLoaded, true)
  assert.equal(v1214.usesHashedSlots, false)

  const v1215 = getProtocolCapabilities('1.21.5')
  assert.equal(v1215.protocolVersion, 770)
  assert.equal(v1215.usesHashedSlots, true)
  assert.equal(v1215.chatHasChecksum, true)
  assert.equal(v1215.sneakUsesPlayerInput, false)

  const v1216 = getProtocolCapabilities('1.21.6')
  assert.equal(v1216.sneakUsesPlayerInput, true)

  const v1219 = getProtocolCapabilities('1.21.9')
  assert.equal(v1219.hasCodeOfConduct, true)

  const v261 = getProtocolCapabilities('26.1')
  assert.equal(v261.protocolVersion, 775)
  assert.equal(v261.armHandIsNamedMapper, true)
  assert.equal(v261.hasCodeOfConduct, true)
  assert.equal(v261.usesHashedSlots, true)

  assert.throws(() => assertSupportedVersion('1.12.2'), UnsupportedVersionError)
})

test('MemoryLedger enforces 5 exclusive categories, atomic checks, and idempotent release', async () => {
  const ledger = new MemoryLedger({
    poolLimits: { isolateBytes: 100, modelBytes: 100, queuedBytes: 100, journalBytes: 100, externalBytes: 100 },
    perBotLimits: { isolateBytes: 60, modelBytes: 60, queuedBytes: 60, journalBytes: 60, externalBytes: 60 },
    queueOverflow: 'reject',
    journalOverflow: 'disconnect-bot',
  })

  const r1 = ledger.reserve('bot1', { isolateBytes: 40, journalBytes: 30 })
  assert.equal(ledger.getBotUsage('bot1').isolateBytes, 40)
  assert.equal(ledger.getPoolUsage().journalBytes, 30)

  // Reject per-bot overflow without partial mutation
  assert.throws(() => ledger.reserve('bot1', { isolateBytes: 25, queuedBytes: 10 }), MemoryBudgetError)
  assert.equal(ledger.getBotUsage('bot1').queuedBytes, 0)

  // Reject pool overflow across bots
  const r2 = ledger.reserve('bot2', { isolateBytes: 50 })
  assert.throws(() => ledger.reserve('bot3', { isolateBytes: 20 }), MemoryBudgetError)

  // Reject invalid negative / non-integer values
  assert.throws(() => ledger.reserve('bot1', { externalBytes: -5 }), PayloadBudgetError)
  assert.throws(() => ledger.reserve('bot1', { externalBytes: 1.5 }), PayloadBudgetError)

  // Release is strictly idempotent
  await r1.release()
  await r1.release()
  assert.equal(r1.released, true)
  assert.equal(ledger.getBotUsage('bot1').isolateBytes, 0)
  assert.equal(ledger.getPoolUsage().isolateBytes, 50)
  await r2.release()
  assert.equal(ledger.getPoolUsage().isolateBytes, 0)
})

test('serializeWireError redacts credentials and preserves OperationalError metadata', () => {
  const err = new ConnectError('Failed proxy socks5h://alice:superSecret123@10.0.0.1:1080', {
    botId: 'b1',
    remoteDisposition: 'not-submitted',
  })
  const wire = serializeWireError(err)
  assert.equal(wire.code, 'CONNECT_ERROR')
  assert.equal(wire.remoteDisposition, 'not-submitted')
  assert.ok(!wire.message.includes('superSecret123'))
  assert.ok(wire.message.includes('[REDACTED]'))
})
