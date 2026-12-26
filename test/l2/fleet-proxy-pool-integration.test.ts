import test from 'node:test'
import assert from 'node:assert/strict'
import { createLiteBot, ProxyPoolManager, ProxyPoolExhaustedError } from '../../src/index.js'
import { LoopbackMcServer } from '../helpers/loopback-server.js'
import { startFakeHttpConnectProxy } from '../helpers/fake-proxies.js'
import { installEgressGuard } from '../helpers/egress-guard.js'

test('V9 L2: LiteBot rotates past broken 407 proxy via ProxyPoolManager and fails closed when all proxies die (V2-G05)', async () => {
  const restoreEgress = installEgressGuard()
  const server = new LoopbackMcServer({ version: '1.21.4' })
  // Proxy A expects good:pass, but pool gives bad:wrong -> HTTP 407 -> immediate quarantine
  const proxyA = await startFakeHttpConnectProxy({ username: 'expected', password: 'secret' })
  const proxyB = await startFakeHttpConnectProxy({ username: 'okuser', password: 'okpass' })

  try {
    const mcPort = await server.start()
    server.server.on('playerJoin', (client) => {
      server.sendStandardSpawn(client, { chunkRadius: 0 })
    })

    const proxyPool = new ProxyPoolManager({
      proxies: [
        `http://wrong:creds@127.0.0.1:${proxyA.port}`,
        `http://okuser:okpass@127.0.0.1:${proxyB.port}`,
      ],
      maxConsecutiveFailures: 1,
      quarantineCooldownMs: 60000,
    })

    // First bot: tries Proxy A -> gets 407 -> quarantines Proxy A -> automatically rotates to Proxy B -> succeeds!
    const bot = await createLiteBot({
      host: '127.0.0.1',
      port: mcPort,
      username: 'poolbot1',
      version: '1.21.4',
      auth: 'offline',
      proxyPool,
    })
    assert.equal(proxyB.connections.length, 1)
    const health = proxyPool.getHealthSnapshot()
    assert.equal(health[0]!.status, 'quarantined')
    assert.equal(health[1]!.status, 'healthy')
    await bot.disconnect('done')

    // Now stop Proxy B -> next connect MUST fail closed with ProxyPoolExhaustedError (zero direct connections!)
    await proxyB.close()
    await assert.rejects(
      () =>
        createLiteBot({
          host: '127.0.0.1',
          port: mcPort,
          username: 'poolbot2',
          version: '1.21.4',
          auth: 'offline',
          proxyPool,
        }),
      ProxyPoolExhaustedError,
    )
  } finally {
    await proxyA.close()
    await proxyB.close().catch(() => {})
    await server.close()
    restoreEgress()
  }
})
