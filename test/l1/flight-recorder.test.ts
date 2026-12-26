import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'
import { FlightRecorder } from '../../src/diagnostics/flight-recorder.js'
import { loadFlightDump, replayFlightIntoVirtualClient } from '../../src/diagnostics/flight-replay.js'
import { ManifestCorruptionError } from '../../src/core/errors.js'
import { VirtualNmpClient } from '../../src/tier2/virtual-nmp-client.js'
import { serializeServerPacket } from '../helpers/goldens.js'

test('FlightRecorder enforces hard byte/entry caps, redacts secrets, verifies SHA-256, and replays cleanly offline (V2-G03)', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'mflite-flight-'))
  try {
    let now = 1000
    const rec = new FlightRecorder({
      botId: 'bot-flight',
      epoch: 'e-flight-1',
      version: '1.21.4',
      protocolVersion: 769,
      maxBytes: 4096,
      maxEntries: 50,
      dumpDir: dir,
      clock: () => now,
    })

    // Push 200 packets of 256 bytes each -> hard cap 4096 bytes & 50 entries must hold!
    for (let i = 1; i <= 200; i++) {
      now += 10
      const payload = new Uint8Array(255)
      payload.fill(i & 0xff)
      rec.recordInbound({
        kind: 'PACKET',
        frame: {
          epoch: 'e-flight-1',
          seq: String(i),
          observedMonoMs: now,
          observedWallMs: 1700000000000 + now,
          state: 'play',
          phase: 'play',
          name: 'keep_alive',
          numericId: 0x26,
          idBytes: new Uint8Array([0x26]),
          payload,
          fullBody: new Uint8Array([0x26, ...payload]),
          bypassed: false,
        },
        params: { keepAliveId: BigInt(i) },
      })
    }

    // Diagnostic containing a proxy password secret -> MUST be redacted everywhere
    rec.recordDiagnostic('proxy-fault', {
      proxy: 'socks5h://user:SUPERSECRET99@proxy.test:1080',
      note: 'Authorization: Bearer SECRET_BEARER_TOKEN_123',
    })

    const snap = rec.exportDump('kick')
    assert.equal(snap.format, 'mflite-flight-v1')
    assert.ok(snap.droppedEntries > 0, 'Expected dropped entries under tight byte cap')
    assert.ok(rec.retainedBytes <= 4096, `Retained bytes ${rec.retainedBytes} exceeded hard cap 4096`)
    assert.ok(snap.entries.length <= 50, `Retained entries ${snap.entries.length} exceeded 50`)

    // Write atomic gzipped .mflite file
    const filePath = await rec.writeDumpFile('kick')
    const rawGz = await readFile(filePath)
    const rawJsonText = gunzipSync(rawGz).toString('utf8')
    assert.equal(rawJsonText.includes('SUPERSECRET99'), false, 'Proxy secret MUST NOT leak into .mflite dump')
    assert.equal(rawJsonText.includes('SECRET_BEARER_TOKEN_123'), false, 'Bearer token MUST NOT leak into .mflite dump')
    assert.ok(rawJsonText.includes('[REDACTED]'))

    // Reload and verify SHA-256 integrity
    const loaded = await loadFlightDump(filePath)
    assert.equal(loaded.sha256.length, 64)
    assert.deepEqual(loaded.entries, snap.entries)
    assert.equal(loaded.botId, 'bot-flight')

    // Tamper with 1 byte -> MUST throw ManifestCorruptionError
    const tampered = Buffer.from(rawGz)
    tampered[tampered.length - 10] ^= 0xff
    const tamperedPath = path.join(dir, 'tampered.mflite')
    await writeFile(tamperedPath, tampered)
    await assert.rejects(() => loadFlightDump(tamperedPath), ManifestCorruptionError)

    // Replay real 1.21.4 packets offline into VirtualNmpClient
    const replayRec = new FlightRecorder({
      botId: 'bot-replay',
      epoch: 'e-replay-1',
      version: '1.21.4',
      protocolVersion: 769,
      maxBytes: 1024 * 1024,
      maxEntries: 500,
    })
    replayRec.recordInbound({ kind: 'STATE', epoch: 'e-replay-1', seq: '1', from: 'login', to: 'configuration' })
    replayRec.recordInbound({ kind: 'STATE', epoch: 'e-replay-1', seq: '2', from: 'configuration', to: 'play' })
    const healthBuf = serializeServerPacket('1.21.4', 'play', 'update_health', {
      health: 18.5,
      food: 16,
      foodSaturation: 4.5,
    })
    replayRec.recordInbound({
      kind: 'PACKET',
      frame: {
        epoch: 'e-replay-1',
        seq: '3',
        observedMonoMs: 10,
        observedWallMs: 1700000000010,
        state: 'play',
        phase: 'play',
        name: 'update_health',
        numericId: healthBuf[0]!,
        idBytes: new Uint8Array(healthBuf.subarray(0, 1)),
        payload: new Uint8Array(healthBuf.subarray(1)),
        fullBody: new Uint8Array(healthBuf),
        bypassed: false,
      },
    })

    const dump = replayRec.exportDump('manual')
    const vc = new VirtualNmpClient({
      epoch: 'e-replay-1',
      generation: 1n,
      version: '1.21.4',
      protocolVersion: 769,
      username: 'ReplayBot',
      uuid: '00000000-0000-0000-0000-000000000001',
      initialState: 'login',
      onOutboundWrite: () => {},
      onChatRpc: () => {},
    })

    const observedHealth: number[] = []
    vc.on('update_health', (p: { health: number }) => observedHealth.push(p.health))
    const rep = replayFlightIntoVirtualClient(dump, vc)
    assert.equal(rep.stateTransitions, 2)
    assert.equal(rep.replayedPackets, 1)
    assert.equal(vc.state, 'play')
    assert.deepEqual(observedHealth, [18.5])
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
