import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { ProxyPoolManager } from '../../src/transport/proxy-pool.js'
import { EncryptedTokenVault } from '../../src/transport/token-vault.js'
import { GlobalAuthPacer } from '../../src/transport/auth-pacer.js'
import { ProxyPoolExhaustedError, VaultError } from '../../src/core/errors.js'

test('ProxyPoolManager maintains sticky affinity, quarantines on auth-407/failures, recovers after cooldown, and fails closed with redacted errors (V2-G05)', () => {
  let now = 1000
  const pool = new ProxyPoolManager({
    proxies: [
      'http://u1:PASS_ONE_99@127.0.0.1:8001',
      'http://u2:PASS_TWO_88@127.0.0.1:8002',
      'http://u3:PASS_THREE_77@127.0.0.1:8003',
    ],
    stickyAffinity: true,
    maxConsecutiveFailures: 2,
    quarantineCooldownMs: 5000,
    clock: () => now,
  })

  // Sticky affinity: acct-A gets the same proxy across releases while healthy
  const l1 = pool.acquire('acct-A')
  pool.reportSuccess(l1.proxyId, 20)
  l1.release()
  const l2 = pool.acquire('acct-A')
  assert.equal(l2.proxyId, l1.proxyId)

  // auth-407 immediately quarantines that proxy; next acquire rotates to a different healthy proxy
  pool.reportFailure(l2.proxyId, 'auth-407')
  l2.release()
  const l3 = pool.acquire('acct-A')
  assert.notEqual(l3.proxyId, l1.proxyId)

  // Quarantine remaining two proxies (timeout x2 and banned x1)
  pool.reportFailure(l3.proxyId, 'timeout')
  pool.reportFailure(l3.proxyId, 'timeout')
  l3.release()
  const l4 = pool.acquire('acct-A')
  pool.reportFailure(l4.proxyId, 'banned')
  l4.release()

  // Review Focus #5: All 3 proxies quarantined -> MUST throw ProxyPoolExhaustedError with ZERO passwords leaked!
  assert.throws(
    () => pool.acquire('acct-A'),
    (err: unknown) => {
      assert.ok(err instanceof ProxyPoolExhaustedError)
      assert.equal(err.message.includes('PASS_ONE_99'), false)
      assert.equal(err.message.includes('PASS_TWO_88'), false)
      assert.equal(err.message.includes('PASS_THREE_77'), false)
      return true
    },
  )

  // Advance clock past quarantineCooldownMs -> proxies become eligible for half-open probe again
  now += 5001
  const recovered = pool.acquire('acct-A')
  assert.ok(recovered.proxyId)
  recovered.release()
})

test('EncryptedTokenVault encrypts with AES-256-GCM at rest, rejects wrong key / tamper, and GlobalAuthPacer enforces concurrency & spacing (V2-G05)', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'mflite-vault-'))
  try {
    const vault = new EncryptedTokenVault({
      vaultDir: dir,
      masterSecret: 'correct-horse-battery-staple-secret-32chars!',
    })
    const secretPayload = { msaToken: 'TOP_SECRET_MSA_XYZ', xsts: 'XSTS_999', expiresAt: 999999 }
    await vault.put('player@example.com', secretPayload)

    // Inspect raw bytes on disk: plaintext secret MUST NEVER appear!
    const files = await readdir(dir)
    assert.equal(files.length, 1)
    const rawDisk = await readFile(path.join(dir, files[0]!), 'utf8')
    assert.equal(rawDisk.includes('TOP_SECRET_MSA_XYZ'), false)
    assert.equal(rawDisk.includes('XSTS_999'), false)

    // Round-trip read with correct key
    const restored = await vault.get('player@example.com')
    assert.deepEqual(restored, secretPayload)
    assert.equal(await vault.get('nonexistent@example.com'), null)

    // Wrong master secret -> MUST throw VaultError
    const wrongVault = new EncryptedTokenVault({
      vaultDir: dir,
      masterSecret: 'wrong-secret-key-completely-different-value!',
    })
    await assert.rejects(() => wrongVault.get('player@example.com'), VaultError)

    // Flip 1 byte in ciphertext -> GCM auth tag rejects with VaultError
    const diskBuf = await readFile(path.join(dir, files[0]!))
    diskBuf[diskBuf.length - 5] ^= 0xff
    await writeFile(path.join(dir, files[0]!), diskBuf)
    await assert.rejects(() => vault.get('player@example.com'), VaultError)

    await vault.delete('player@example.com')
    assert.equal((await vault.listAccountHashes()).length, 0)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }

  // GlobalAuthPacer: peak concurrency <= 2 and spacing >= 25ms
  const pacer = new GlobalAuthPacer({ maxConcurrent: 2, minSpacingMs: 30, jitterMs: 0 })
  let active = 0
  let maxObserved = 0
  const starts: number[] = []
  await Promise.all(
    Array.from({ length: 6 }, (_, i) =>
      pacer.schedule(`acct-${i}`, async () => {
        active++
        maxObserved = Math.max(maxObserved, active)
        starts.push(performance.now())
        await new Promise((r) => setTimeout(r, 45))
        active--
        return i
      }),
    ),
  )
  assert.ok(maxObserved <= 2, `Expected peak concurrency <= 2, got ${maxObserved}`)
  for (let i = 1; i < starts.length; i++) {
    const gap = starts[i]! - starts[i - 1]!
    assert.ok(gap >= 24, `Expected start spacing >= 24ms between auth ${i - 1} and ${i}, got ${gap.toFixed(1)}ms`)
  }
})
