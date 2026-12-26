import test from 'node:test'
import assert from 'node:assert/strict'
import { parseProxyUri } from '../../src/transport/proxy-uri.js'
import { planConnectionTargets } from '../../src/transport/srv-planner.js'
import { ConnectError } from '../../src/core/errors.js'

test('U11: Proxy URI parser normalizes schemes, decodes userinfo once, sets remoteDns, and redacts credentials', () => {
  const s5 = parseProxyUri('socks5://alice%40co:p%3A%2F%3F%23ss@127.0.0.1:1080')
  assert.equal(s5.scheme, 'socks5')
  assert.equal(s5.username, 'alice@co')
  assert.equal(s5.password, 'p:/?#ss')
  assert.equal(s5.remoteDns, false)
  assert.ok(!s5.redactedUrl.includes('p:/?#ss'))

  const s5h = parseProxyUri('socks5h://[::1]:1081')
  assert.equal(s5h.host, '::1')
  assert.equal(s5h.port, 1081)
  assert.equal(s5h.remoteDns, true)

  const bareSocks = parseProxyUri('socks://proxy.local')
  assert.equal(bareSocks.port, 1080)
  assert.equal(bareSocks.remoteDns, true)

  const httpP = parseProxyUri('http://u:p@127.0.0.1:8080')
  assert.equal(httpP.remoteDns, true)
  assert.ok(!httpP.redactedUrl.includes(':p@'))

  const s4 = parseProxyUri('socks4://userOnly@127.0.0.1:1080')
  assert.equal(s4.username, 'userOnly')
  assert.equal(s4.remoteDns, false)

  // SOCKS4 with password rejected
  assert.throws(() => parseProxyUri('socks4://user:secretPass@127.0.0.1:1080'), (err: unknown) => {
    assert.ok(err instanceof ConnectError)
    assert.ok(!err.message.includes('secretPass'))
    return true
  })

  // Unsupported scheme, malformed percent escape, query/fragment rejected
  assert.throws(() => parseProxyUri('ftp://127.0.0.1:21'), ConnectError)
  assert.throws(() => parseProxyUri('socks5://u:%ZZ@127.0.0.1:1080'), ConnectError)
  assert.throws(() => parseProxyUri('http://127.0.0.1:8080?foo=bar'), ConnectError)
})

test('U10: RFC 2782 SRV planner sorts by priority/weight, rejects ".", skips explicit port/IP/localhost, and preserves originalServerHost', async () => {
  let srvCalled = false
  const spyResolver = async () => {
    srvCalled = true
    return []
  }

  // Skip SRV for explicit port, IP, localhost
  await planConnectionTargets('play.example.com', 25566, { resolveSrv: spyResolver })
  await planConnectionTargets('127.0.0.1', 25565, { resolveSrv: spyResolver })
  await planConnectionTargets('localhost', 25565, { resolveSrv: spyResolver })
  assert.equal(srvCalled, false)

  // Priority ascending + weighted ordering + preserved originalServerHost
  const targets = await planConnectionTargets('play.example.com', undefined, {
    rng: () => 0.9,
    resolveSrv: async (name) => {
      assert.equal(name, '_minecraft._tcp.play.example.com')
      return [
        { name: 'backup.mc.example.', port: 25570, priority: 20, weight: 10 },
        { name: 'zero.mc.example.', port: 25571, priority: 10, weight: 0 },
        { name: 'heavy.mc.example.', port: 25572, priority: 10, weight: 90 },
        { name: 'light.mc.example.', port: 25573, priority: 10, weight: 10 },
      ]
    },
  })
  assert.equal(targets.length, 4)
  // Priority 10 entries precede priority 20
  assert.equal(targets[3]!.transportHost, 'backup.mc.example')
  // With rng=0.9, heavy (weight 90) is selected first among priority 10
  assert.equal(targets[0]!.transportHost, 'heavy.mc.example')
  assert.equal(targets[0]!.transportPort, 25572)
  assert.equal(targets[0]!.originalServerHost, 'play.example.com')

  // Target "." means explicitly unavailable (RFC 2782)
  await assert.rejects(
    () =>
      planConnectionTargets('dead.example.com', 25565, {
        resolveSrv: async () => [{ name: '.', port: 0, priority: 0, weight: 0 }],
      }),
    (err: unknown) => err instanceof ConnectError && err.code === 'SRV_UNAVAILABLE',
  )
})
