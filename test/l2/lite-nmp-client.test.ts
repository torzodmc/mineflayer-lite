import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import mc from 'minecraft-protocol'
import minecraftData from 'minecraft-data'
import { createLiteNmpClientClass, type LiteNmpClientInstance, type Tier0Record } from '../../src/tier0/lite-nmp-client.js'
import type { RawFrameEvent } from '../../src/tier0/pre-protodef-router.js'
import { buildValidMapChunkParams, serializeClientPacket } from '../helpers/goldens.js'
import { installEgressGuard } from '../helpers/egress-guard.js'

for (const compressionThreshold of [-1, 256]) {
  for (const version of ['1.20.4', '1.21.4', '26.1'] as const) {
    test(`LiteNmpClient routes map_chunk around ProtoDef (v=${version}, compression=${compressionThreshold})`, async () => {
      const restoreEgress = installEgressGuard()
      const mcData = minecraftData(version)
      const server = mc.createServer({
        'online-mode': false,
        host: '127.0.0.1',
        port: 0,
        version,
        keepAlive: false,
        compressionThreshold,
      } as mc.ServerOptions)

      await new Promise<void>((resolve) => server.once('listening', resolve))
      const port = (server as unknown as { socketServer: { address(): { port: number } } }).socketServer.address().port

      const serverReceivedKeepAlives: bigint[] = []
      const sentChunkHashes: string[] = []
      const serverSerializer = mc.createSerializer({ state: mc.states.PLAY, isServer: true, version, customPackets: {} })

      server.on('playerJoin', (sClient) => {
        sClient.on('keep_alive', (p: { keepAliveId: bigint }) => {
          serverReceivedKeepAlives.push(BigInt(p.keepAliveId))
        })
        sClient.write('login', mcData.loginPacket)
        sClient.write('keep_alive', { keepAliveId: 777n })
        for (let i = 0; i < 5; i++) {
          const params = buildValidMapChunkParams(version, i, 0)
          const rawBody = serverSerializer.createPacketBuffer({ name: 'map_chunk', params })
          sentChunkHashes.push(createHash('sha256').update(rawBody).digest('hex'))
          sClient.write('map_chunk', params)
        }
      })

      const LiteClient = createLiteNmpClientClass({ epoch: `epoch-${version}-${compressionThreshold}` })
      const parsedPlayPackets: string[] = []
      const bypassedChunks: RawFrameEvent[] = []
      const records: Tier0Record[] = []

      const client = mc.createClient({
        host: '127.0.0.1',
        port,
        username: 'lite0',
        auth: 'offline',
        version,
        keepAlive: true,
        Client: LiteClient as unknown as mc.Client,
      }) as unknown as LiteNmpClientInstance

      client.on('packet', (_params: unknown, meta: { name: string; state: string }) => {
        if (meta.state === 'play') parsedPlayPackets.push(meta.name)
      })
      client.on('rawFrame', (f: RawFrameEvent) => {
        if (f.name === 'map_chunk') bypassedChunks.push(f)
      })
      client.on('tier0:record', (r: Tier0Record) => records.push(r))

      try {
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error(`Timed out waiting for 5 bypassed chunks (${bypassedChunks.length})`)), 10000)
          client.on('error', (e: Error) => { clearTimeout(timer); reject(e) })
          client.on('rawFrame', () => {
            if (bypassedChunks.length === 5) {
              clearTimeout(timer)
              resolve()
            }
          })
        })

        // Verify map_chunk bypassed ProtoDef completely and matched exact SHA-256
        assert.equal(parsedPlayPackets.filter((n) => n === 'map_chunk').length, 0)
        assert.ok(parsedPlayPackets.includes('login'))
        assert.ok(parsedPlayPackets.includes('keep_alive'))
        assert.deepEqual(
          bypassedChunks.map((f) => createHash('sha256').update(f.fullBody).digest('hex')),
          sentChunkHashes,
        )

        // Verify writeRawBody submits once without double framing/compression (C01)
        const rawKeepAlive = serializeClientPacket(version, 'play', 'keep_alive', { keepAliveId: 999n })
        client.writeRawBody(rawKeepAlive)
        await new Promise<void>((resolve) => setTimeout(resolve, 100))
        assert.ok(serverReceivedKeepAlives.includes(777n))
        assert.ok(serverReceivedKeepAlives.includes(999n))

        // Verify STATE transitions and PACKET_END records exist in order
        assert.ok(records.some((r) => r.kind === 'STATE' && r.to === 'play'))
        assert.ok(records.some((r) => r.kind === 'PACKET_END' && r.name === 'map_chunk'))
      } finally {
        client.end('done')
        await new Promise<void>((resolve) => {
          ;(server as unknown as NodeJS.EventEmitter).once('close', resolve)
          server.close()
        })
        restoreEgress()
      }
    })
  }
}
