import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import net from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { createBotPool, MetricsRegistry, ProtocolCapabilityError } from '../../src/index.js'
import { DaemonServer } from '../../src/daemon/server.js'
import { LoopbackMcServer } from '../helpers/loopback-server.js'
import { installEgressGuard } from '../helpers/egress-guard.js'

function connectMinimalWs(port: number, token: string): Promise<{
  messages: string[]
  sendText(text: string): void
  close(): void
}> {
  return new Promise((resolve, reject) => {
    const key = randomBytes(16).toString('base64')
    const expectedAccept = createHash('sha1')
      .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64')

    const sock = net.connect({ host: '127.0.0.1', port }, () => {
      sock.write(
        `GET /ws HTTP/1.1\r\n` +
          `Host: 127.0.0.1:${port}\r\n` +
          `Upgrade: websocket\r\n` +
          `Connection: Upgrade\r\n` +
          `Sec-WebSocket-Key: ${key}\r\n` +
          `Sec-WebSocket-Version: 13\r\n` +
          `Authorization: Bearer ${token}\r\n\r\n`,
      )
    })

    const messages: string[] = []
    let upgraded = false
    let buf = Buffer.alloc(0)

    const sendText = (text: string) => {
      const payload = Buffer.from(text, 'utf8')
      const mask = randomBytes(4)
      const header =
        payload.length < 126
          ? Buffer.from([0x81, 0x80 | payload.length])
          : Buffer.from([0x81, 0x80 | 126, (payload.length >> 8) & 0xff, payload.length & 0xff])
      const masked = Buffer.alloc(payload.length)
      for (let i = 0; i < payload.length; i++) masked[i] = payload[i]! ^ mask[i % 4]!
      sock.write(Buffer.concat([header, mask, masked]))
    }

    sock.on('data', (chunk: Buffer) => {
      buf = Buffer.concat([buf, chunk])
      if (!upgraded) {
        const idx = buf.indexOf('\r\n\r\n')
        if (idx < 0) return
        const head = buf.subarray(0, idx).toString('utf8')
        buf = buf.subarray(idx + 4)
        if (!head.includes('101') || !head.includes(expectedAccept)) {
          reject(new Error(`WS handshake rejected: ${head}`))
          return
        }
        upgraded = true
        resolve({ messages, sendText, close: () => sock.destroy() })
      }
      // Decode unmasked server-to-client RFC 6455 text frames
      while (buf.length >= 2) {
        const opcode = buf[0]! & 0x0f
        let len = buf[1]! & 0x7f
        let offset = 2
        if (len === 126) {
          if (buf.length < 4) break
          len = buf.readUInt16BE(2)
          offset = 4
        } else if (len === 127) {
          if (buf.length < 10) break
          len = Number(buf.readBigUInt64BE(2))
          offset = 10
        }
        if (buf.length < offset + len) break
        const payload = buf.subarray(offset, offset + len)
        buf = buf.subarray(offset + len)
        if (opcode === 0x01) {
          messages.push(payload.toString('utf8'))
        }
      }
    })
    sock.on('error', reject)
  })
}

test('V13 L2: DaemonServer blocks unauthenticated non-loopback bind, enforces Bearer auth, drives live bots via REST + RFC 6455 WS, and exposes /metrics (V2-G13)', async () => {
  const restoreEgress = installEgressGuard()
  const pool = createBotPool({ maxConcurrentWorkers: 1 })
  const metrics = new MetricsRegistry()
  const server = new LoopbackMcServer({ version: '1.21.4' })

  // Review Focus #10: Non-loopback bind without 32+ char token MUST throw synchronously!
  assert.throws(() => new DaemonServer({ host: '0.0.0.0', pool }), ProtocolCapabilityError)
  assert.throws(() => new DaemonServer({ host: '0.0.0.0', authToken: 'short-token', pool }), ProtocolCapabilityError)

  const token = 'super-secret-daemon-token-32-chars-minimum!'
  const daemon = new DaemonServer({
    host: '127.0.0.1',
    port: 0,
    authToken: token,
    pool,
    metrics,
  })

  try {
    const mcPort = await server.start()
    server.server.on('playerJoin', (client) => {
      server.sendStandardSpawn(client, { chunkRadius: 0 })
    })
    const daemonPort = await daemon.start()
    const base = `http://127.0.0.1:${daemonPort}`
    const authHeaders = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }

    // Unauthenticated API call -> 401
    const unauth = await fetch(`${base}/api/v1/bots`)
    assert.equal(unauth.status, 401)

    // Health check -> 200
    const healthRes = await fetch(`${base}/health`)
    assert.equal(healthRes.status, 200)

    // Open real RFC 6455 WebSocket subscriber
    const ws = await connectMinimalWs(daemonPort, token)
    try {
      ws.sendText(JSON.stringify({ type: 'subscribe', topics: ['bot.state', 'bot.chat'] }))
      await delay(20)

      // Connect bot via REST
      const connectRes = await fetch(`${base}/api/v1/bots`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          botId: 'api-bot-1',
          host: '127.0.0.1',
          port: mcPort,
          username: 'ApiBot1',
          version: '1.21.4',
          auth: 'offline',
        }),
      })
      assert.equal(connectRes.status, 201)
      const connectJson = (await connectRes.json()) as { botId: string; state: string }
      assert.equal(connectJson.botId, 'api-bot-1')

      // Verify zero authToken leakage in responses
      assert.equal(JSON.stringify(connectJson).includes(token), false)

      // Send chat command via REST -> verified on LoopbackMcServer!
      const chatRes = await fetch(`${base}/api/v1/bots/api-bot-1/chat`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ message: '/ping' }),
      })
      assert.equal(chatRes.status, 200)
      await delay(60)
      assert.ok(server.getServerbound('chat_command').length >= 1)

      // Server emits system_chat -> WS subscriber receives bot.chat event!
      const sClient = server.getClient('ApiBot1')!
      sClient.write('system_chat', { content: { type: 'string', value: 'Hello WS' }, isActionBar: false })
      await delay(80)
      assert.ok(ws.messages.some((m) => m.includes('Hello WS')), `Expected WS event with 'Hello WS', got ${JSON.stringify(ws.messages)}`)

      // Prometheus /metrics endpoint
      const metricsRes = await fetch(`${base}/metrics`, { headers: { Authorization: `Bearer ${token}` } })
      assert.equal(metricsRes.status, 200)
      const metricsText = await metricsRes.text()
      assert.ok(metricsText.includes('mflite_process_rss_bytes'))

      // Disconnect via REST
      const delRes = await fetch(`${base}/api/v1/bots/api-bot-1`, { method: 'DELETE', headers: authHeaders })
      assert.equal(delRes.status, 200)
    } finally {
      ws.close()
    }
  } finally {
    await daemon.close()
    await pool.close()
    await server.close()
    restoreEgress()
  }
})
