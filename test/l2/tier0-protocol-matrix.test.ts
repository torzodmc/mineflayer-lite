import test from 'node:test'
import assert from 'node:assert/strict'
import mc from 'minecraft-protocol'
import { createLiteNmpClientClass, type LiteNmpClientInstance, type Tier0Record } from '../../src/tier0/lite-nmp-client.js'
import { Tier0ControlPlane } from '../../src/tier0/control-plane.js'
import { WriteArbiter } from '../../src/tier0/write-arbiter.js'
import { PassiveStateRecorder } from '../../src/recorder/state-recorder.js'
import { getProtocolCapabilities } from '../../src/core/version-matrix.js'
import { LoopbackMcServer } from '../helpers/loopback-server.js'
import { installEgressGuard } from '../helpers/egress-guard.js'

const MATRIX_VERSIONS = ['1.20.2', '1.20.4', '1.21.1', '1.21.3', '1.21.4', '1.21.11', '26.1'] as const

for (const version of MATRIX_VERSIONS) {
  test(`G1 (I01-I04, C14): Tier 0 protocol compliance, zero-parse recording, chunk ACK, tick_end, and reconfiguration on ${version}`, async () => {
    const restoreEgress = installEgressGuard()
    const caps = getProtocolCapabilities(version)
    const server = new LoopbackMcServer({ version, compressionThreshold: 256 })
    const port = await server.start()

    const epoch = `e-matrix-${version}`
    const LiteClient = createLiteNmpClientClass({ epoch })
    const client = mc.createClient({
      host: '127.0.0.1',
      port,
      username: 'tier0bot',
      auth: 'offline',
      version,
      keepAlive: true,
      Client: LiteClient as unknown as mc.Client,
    }) as unknown as LiteNmpClientInstance

    const arbiter = new WriteArbiter({ epoch, sink: client })
    const controlPlane = new Tier0ControlPlane({ version, tickIntervalMs: 30 })
    const recorder = new PassiveStateRecorder({
      epoch,
      username: 'tier0bot',
      schema: client.schemaIdentity,
      entityMode: 'players-only',
    })

    controlPlane.attach(client, (name, params) => {
      arbiter.submitReserved(name, params, client.currentSeq)
    })

    client.on('tier0:record', (rec: Tier0Record) => {
      if (rec.kind === 'PACKET') {
        recorder.recordInbound(
          {
            epoch: rec.frame.epoch,
            seq: rec.frame.seq,
            observedMonoMs: rec.frame.observedMonoMs,
            observedWallMs: rec.frame.observedWallMs,
            phase: rec.frame.phase,
            name: rec.frame.name,
            numericId: rec.frame.numericId,
            idBytes: rec.frame.idBytes,
            payload: rec.frame.payload,
            params: rec.params,
            bundleDepth: 0,
          },
          rec.params,
        )
      } else if (rec.kind === 'STATE') {
        recorder.recordStateTransition(rec.from, rec.to, rec.seq)
      } else if (rec.kind === 'LIFECYCLE') {
        recorder.recordLifecycle(rec.event, rec.seq)
      }
    })

    const joinPromise = new Promise<mc.ServerClient>((resolve) => {
      ;(server.server as unknown as NodeJS.EventEmitter).once('playerJoin', (sc: mc.ServerClient) => {
        server.sendStandardSpawn(sc, { chunkRadius: 1 })
        resolve(sc)
      })
    })

    try {
      const sClient = await joinPromise
      // Send a manual keep_alive and common ping
      sClient.write('keep_alive', { keepAliveId: 4242n })
      sClient.write('ping', { id: 9001 })
      // Trigger chunk_batch_finished with batchSize=0 singularity (I03)
      sClient.write('chunk_batch_start', {})
      sClient.write('chunk_batch_finished', { batchSize: 0 })

      await new Promise<void>((resolve) => setTimeout(resolve, 150))

      // I01/I02 assertions
      assert.ok(server.getServerbound('login_acknowledged').length === 1)
      assert.ok(server.getServerbound('finish_configuration').length >= 1)
      assert.ok(server.getServerbound('keep_alive').some((p) => BigInt(p.params.keepAliveId as bigint) === 4242n))
      assert.ok(server.getServerbound('pong').some((p) => p.params.id === 9001))
      assert.ok(server.getServerbound('teleport_confirm').some((p) => p.params.teleportId === 1))
      assert.ok(server.getServerbound('position_look').length >= 1)

      // I03 chunk_batch_received: all sent rates must be finite positive floats
      const batchAcks = server.getServerbound('chunk_batch_received')
      assert.ok(batchAcks.length >= 2)
      for (const ack of batchAcks) {
        const rate = Number(ack.params.chunksPerTick)
        assert.ok(Number.isFinite(rate) && rate > 0, `Non-finite chunksPerTick on ${version}: ${rate}`)
      }

      // tick_end & player_loaded exact version cutoffs
      const tickEnds = server.getServerbound('tick_end')
      if (caps.hasTickEnd) {
        assert.ok(tickEnds.length >= 1, `Expected tick_end on ${version}`)
      } else {
        assert.equal(tickEnds.length, 0, `Unexpected tick_end on ${version}`)
      }

      const playerLoaded = server.getServerbound('player_loaded')
      if (caps.hasPlayerLoaded) {
        assert.equal(playerLoaded.length, 1, `Expected single player_loaded on ${version}`)
      } else {
        assert.equal(playerLoaded.length, 0, `Unexpected player_loaded on ${version}`)
      }

      // Recorder captured all 9 chunks without ProtoDef parsing
      assert.equal(client.router.bypassedCount >= 9, true)
      const frozen1 = await recorder.freezeBoundary()
      assert.equal(frozen1.columns.length, 9)
      frozen1.releaseFifo()

      // I04: Mid-session PLAY -> CONFIGURATION -> PLAY reconfiguration
      await server.triggerReconfiguration(sClient)
      assert.equal(server.getServerbound('configuration_acknowledged').length, 1)
      assert.equal(server.getServerbound('finish_configuration').length, 2)
      const frozen2 = await recorder.freezeBoundary()
      assert.ok(frozen2.snapshot.configuration.generation >= 2)
      frozen2.releaseFifo()
    } finally {
      controlPlane.dispose()
      client.end('done')
      await server.close()
      restoreEgress()
    }
  })
}
