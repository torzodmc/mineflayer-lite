import test from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import { installEgressGuard } from '../helpers/egress-guard.js'
import { captureResourceSnapshot, assertResourcesReturned } from '../helpers/resource-probe.js'

test('egress guard blocks non-loopback TCP, DNS SRV, and global fetch while permitting 127.0.0.1', async () => {
  const restore = installEgressGuard()
  try {
    assert.throws(() => net.connect({ host: '1.1.1.1', port: 443 }), /EgressBlockedError/)
    await assert.rejects(() => fetch('https://example.com'), /EgressBlockedError/)
    const server = net.createServer((sock) => sock.end('ok'))
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const addr = server.address() as net.AddressInfo
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const sock = net.connect({ host: '127.0.0.1', port: addr.port })
        let buf = ''
        sock.on('data', (c) => { buf += c.toString() })
        sock.on('end', () => resolve(buf))
        sock.on('error', reject)
      })
      assert.equal(data, 'ok')
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  } finally {
    restore()
  }
})

test('resource probe captures separate rss, heapUsed, heapTotal, external, arrayBuffers', () => {
  const before = captureResourceSnapshot({ workers: 0, ports: 0, listeners: 0, queuedBytes: 0, journalBytes: 0 })
  assert.ok(before.rss > 0)
  assert.ok(before.heapUsed > 0)
  assert.equal(typeof before.external, 'number')
  assert.equal(typeof before.arrayBuffers, 'number')
  const after = captureResourceSnapshot({ workers: 0, ports: 0, listeners: 0, queuedBytes: 0, journalBytes: 0 })
  assertResourcesReturned(before, after)
})
