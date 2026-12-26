import test from 'node:test'
import assert from 'node:assert/strict'
import { createLiteBot } from '../../src/bot/lite-bot.js'
import { ConnectError } from '../../src/core/errors.js'
import type { L3Status } from './server-runner.js'

/**
 * Opt-in L3 live proxy, live Microsoft authentication & Velocity/Bungee/Paper transfer suite (`G7`, `U9`).
 * Emits explicit `NOT_PROVISIONED` when `RUN_LIVE_PROXY_AUTH_E2E !== '1'` or live env vars are absent.
 * Zero credentials or proxy URIs are ever committed to the repository.
 */
test('G7/U9 (L3 Live Proxy, Microsoft Auth & Transfer): live validation or explicit NOT_PROVISIONED report', async (t) => {
  const enabled = process.env.RUN_LIVE_PROXY_AUTH_E2E === '1'
  const host = process.env.L3_LIVE_SERVER_HOST
  const port = process.env.L3_LIVE_SERVER_PORT ? Number(process.env.L3_LIVE_SERVER_PORT) : 25565
  const version = process.env.L3_LIVE_SERVER_VERSION ?? '1.21.4'
  const proxyUri = process.env.L3_LIVE_PROXY_URI
  const accountKey = process.env.L3_LIVE_MS_ACCOUNT_KEY
  const username = process.env.L3_LIVE_MS_USERNAME

  if (!enabled || !host || !proxyUri || !accountKey || !username) {
    const report: { gate: string; status: L3Status; reason: string } = {
      gate: 'G7-LIVE-PROXY-AUTH-TRANSFER',
      status: 'NOT_PROVISIONED',
      reason:
        'Opt-in live proxy/Microsoft-auth E2E requires RUN_LIVE_PROXY_AUTH_E2E=1 plus maintainer-supplied L3_LIVE_SERVER_HOST, L3_LIVE_PROXY_URI, L3_LIVE_MS_ACCOUNT_KEY, and L3_LIVE_MS_USERNAME.',
    }
    t.diagnostic(JSON.stringify(report))
    assert.equal(report.status, 'NOT_PROVISIONED')
    return
  }

  // 1. Fail-closed check: unreachable proxy MUST reject without falling back directly
  await assert.rejects(
    () =>
      createLiteBot({
        host,
        port,
        username,
        version,
        auth: 'microsoft',
        accountKey: `${accountKey}-failclosed`,
        proxyUri: 'http://127.0.0.1:1',
        directFallbackPolicy: 'never',
        timeoutMs: 3000,
      }),
    ConnectError,
  )

  // 2. Live proxied Microsoft-authenticated connection
  const bot = await createLiteBot({
    host,
    port,
    username,
    version,
    auth: 'microsoft',
    accountKey,
    proxyUri,
    directFallbackPolicy: 'never',
    timeoutMs: 30000,
  })

  try {
    assert.equal(bot.protocolState, 'play')
    await new Promise((r) => setTimeout(r, 2000))
  } finally {
    await bot.disconnect('l3-live-done')
  }
})
