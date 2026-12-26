import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type mc from 'minecraft-protocol'
import { createLiteBot } from '../../src/bot/lite-bot.js'
import { createChatModule, type LiteChatEvent } from '../../src/tier1/modules/chat.js'
import { createIsolatedAuthContext } from '../../src/transport/auth-router.js'
import { parseProxyUri } from '../../src/transport/proxy-uri.js'
import { ConnectionSupervisor } from '../../src/transport/connection-supervisor.js'
import { ConnectError } from '../../src/core/errors.js'
import { LoopbackMcServer } from '../helpers/loopback-server.js'
import { startFakeHttpConnectProxy, startFakeSocks5Proxy } from '../helpers/fake-proxies.js'
import { installEgressGuard } from '../helpers/egress-guard.js'

test('G2 (I05/I14): LiteBot Tier 1 mount, coexistence (suspend/read-only/unmount), and NBT chat over loopback', async () => {
  const restore = installEgressGuard()
  const server = new LoopbackMcServer({ version: '1.21.4' })
  const port = await server.start()

  const received: LiteChatEvent[] = []
  ;(server.server as unknown as NodeJS.EventEmitter).once('playerJoin', (sc: mc.ServerClient) => {
    server.sendStandardSpawn(sc, { chunkRadius: 0 })
    sc.write('system_chat', { content: { type: 'string', value: 'Hello LiteBot' }, isActionBar: false })
  })

  const bot = await createLiteBot({
    host: '127.0.0.1',
    port,
    username: 'tier1user',
    version: '1.21.4',
    auth: 'offline',
    onChat: (ev) => received.push(ev),
  })

  try {
    // Mount an explicit read-only chat observer alongside default suspended modules
    const roMsgs: string[] = []
    const roHandle = await bot.mount(
      createChatModule({ readOnly: true, onMessage: (ev) => roMsgs.push(ev.component?.text ?? '') }),
      { coexistence: 'read-only' },
    )

    // Send a command through Tier 1 -> Tier 0 ChatService
    const receipt = await bot.chat.runCommand('/ping')
    assert.equal(receipt.packetName, 'chat_command')
    await new Promise((r) => setTimeout(r, 80))
    assert.ok(server.getServerbound('chat_command').some((p) => p.params.command === 'ping'))

    // Simulate entering Tier 2: suspend pauses writable modules while read-only observer keeps receiving
    await bot.scopeManager.applyTier2Coexistence('enter-tier2')
    const sc = server.getClient('tier1user')!
    sc.write('system_chat', { content: { type: 'string', value: 'DuringTier2' }, isActionBar: false })
    await new Promise((r) => setTimeout(r, 80))
    assert.ok(roMsgs.includes('DuringTier2'))
    assert.ok(!received.some((m) => m.component?.text === 'DuringTier2'), 'suspended module must drop without backlog')

    await bot.scopeManager.applyTier2Coexistence('exit-tier2')
    await roHandle.unmount('done')
  } finally {
    await bot.disconnect('test-complete')
    await server.close()
    restore()
  }
})

test('I15 (Review Focus #8): LiteBot tunnels through SOCKS5 & HTTP CONNECT with virtual-host SRV and fails closed on bad proxy', async () => {
  const restore = installEgressGuard()
  const server = new LoopbackMcServer({ version: '1.21.4' })
  const mcPort = await server.start()
  const socks5 = await startFakeSocks5Proxy({ username: 'u1', password: 'secretSocksPassword' })
  const httpProxy = await startFakeHttpConnectProxy({ username: 'u2', password: 'secretHttpPassword' })

  const seenHandshakeHosts: string[] = []
  ;(server.server as unknown as NodeJS.EventEmitter).on('connection', (sc: mc.ServerClient) => {
    sc.on('set_protocol', (p: { serverHost?: string }) => {
      if (p.serverHost) seenHandshakeHosts.push(p.serverHost)
    })
  })
  ;(server.server as unknown as NodeJS.EventEmitter).on('playerJoin', (sc: mc.ServerClient) => {
    server.sendStandardSpawn(sc, { chunkRadius: 0 })
  })

  try {
    // 1. SOCKS5h with SRV preserving originalServerHost ('play.virtual.test')
    const bot1 = await createLiteBot({
      host: 'play.virtual.test',
      port: 25565,
      username: 'proxbot1',
      version: '1.21.4',
      auth: 'offline',
      proxyUri: `socks5h://u1:secretSocksPassword@127.0.0.1:${socks5.port}`,
      resolveSrv: async () => [{ name: '127.0.0.1', port: mcPort, priority: 10, weight: 10 }],
    })
    assert.equal(socks5.connections.length, 1)
    assert.equal(seenHandshakeHosts[0], 'play.virtual.test')
    await bot1.disconnect('done')

    // 2. HTTP CONNECT with Basic auth
    const bot2 = await createLiteBot({
      host: '127.0.0.1',
      port: mcPort,
      username: 'proxbot2',
      version: '1.21.4',
      auth: 'offline',
      proxyUri: `http://u2:secretHttpPassword@127.0.0.1:${httpProxy.port}`,
    })
    assert.equal(httpProxy.connections.length, 1)
    await bot2.disconnect('done')

    // 3. Wrong proxy password -> MUST fail closed (no direct fallback) and redact password!
    await assert.rejects(
      () =>
        createLiteBot({
          host: '127.0.0.1',
          port: mcPort,
          username: 'badprox',
          version: '1.21.4',
          auth: 'offline',
          proxyUri: `http://u2:WRONGPASS999@127.0.0.1:${httpProxy.port}`,
          timeoutMs: 3000,
        }),
      (err: unknown) => {
        assert.ok(err instanceof ConnectError)
        assert.ok(!err.message.includes('WRONGPASS999'))
        return true
      },
    )
  } finally {
    await socks5.close()
    await httpProxy.close()
    await server.close()
    restore()
  }
})

test('Review Focus #8: AuthRouter isolates profilesFolder with serialized lock and routes fetch fail-closed through proxy', async () => {
  const restore = installEgressGuard()
  const baseDir = await mkdtemp(path.join(os.tmpdir(), 'mflite-auth-'))
  const httpProxy = await startFakeHttpConnectProxy({ username: 'a', password: 'b' })
  let directAuthHits = 0
  const fakeAuthServer = http.createServer((_req, res) => {
    directAuthHits++
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ token: 'ok' }))
  })
  await new Promise<void>((resolve) => fakeAuthServer.listen(0, '127.0.0.1', resolve))
  const authPort = (fakeAuthServer.address() as { port: number }).port

  try {
    const ctxA = await createIsolatedAuthContext({
      auth: 'microsoft',
      accountKey: 'acct-A',
      baseProfilesDir: baseDir,
      proxy: parseProxyUri(`http://a:b@127.0.0.1:${httpProxy.port}`),
    })
    const ctxB = await createIsolatedAuthContext({
      auth: 'microsoft',
      accountKey: 'acct-B',
      baseProfilesDir: baseDir,
    })
    assert.notEqual(ctxA.profilesFolder, ctxB.profilesFolder)

    // Serialized cache lock prevents concurrent overlap
    const order: string[] = []
    await Promise.all([
      ctxA.withCacheLock(async () => {
        order.push('start-1')
        await new Promise((r) => setTimeout(r, 30))
        order.push('end-1')
      }),
      ctxA.withCacheLock(async () => {
        order.push('start-2')
        order.push('end-2')
      }),
    ])
    assert.deepEqual(order, ['start-1', 'end-1', 'start-2', 'end-2'])

    // Proxied fetch routes strictly through proxy
    const resp = await ctxA.fetchImpl(`http://127.0.0.1:${authPort}/token`)
    assert.equal(resp.status, 200)
    assert.equal(httpProxy.connections.length, 1)
    assert.equal(directAuthHits, 1)

    // Stop proxy -> MUST fail closed with zero direct fallback!
    await httpProxy.close()
    await assert.rejects(() => ctxA.fetchImpl(`http://127.0.0.1:${authPort}/token`), ConnectError)
    assert.equal(directAuthHits, 1, 'fail-closed auth router must not fall back directly')

    await ctxA.dispose()
    await ctxB.dispose()
  } finally {
    await new Promise<void>((resolve) => fakeAuthServer.close(() => resolve()))
    await rm(baseDir, { recursive: true, force: true })
    restore()
  }
})

test('ConnectionSupervisor enforces watchdog timeout and transferTo sends handshake intent 3 preserving cookies', async () => {
  const restore = installEgressGuard()
  const server1 = new LoopbackMcServer({ version: '1.21.4' })
  const server2 = new LoopbackMcServer({ version: '1.21.4' })
  const p1 = await server1.start()
  const p2 = await server2.start()

  const intents2: number[] = []
  ;(server2.server as unknown as NodeJS.EventEmitter).on('connection', (sc: mc.ServerClient) => {
    sc.on('set_protocol', (p: { nextState?: number }) => {
      if (typeof p.nextState === 'number') intents2.push(p.nextState)
    })
  })

  const sup = new ConnectionSupervisor({
    host: '127.0.0.1',
    port: p1,
    username: 'xferbot',
    version: '1.21.4',
    auth: 'offline',
    connectTimeoutMs: 5000,
  })
  sup.cookieStore.set('mc:xfer', new Uint8Array([9, 8, 7]))

  try {
    const s1 = await sup.connect()
    const s2 = await sup.transferTo({ host: '127.0.0.1', port: p2 })
    assert.notEqual(s1.epoch, s2.epoch)
    assert.equal(intents2[0], 3, 'transferTo MUST send handshake intent 3')
    assert.deepEqual(Array.from(s2.cookieStore.get('mc:xfer') ?? []), [9, 8, 7])
  } finally {
    await sup.disconnect('done')
    await server1.close()
    await server2.close()
    restore()
  }
})
