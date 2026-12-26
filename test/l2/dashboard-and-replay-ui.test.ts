import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createBotPool, FlightRecorder } from '../../src/index.js'
import { DaemonServer } from '../../src/daemon/server.js'

test('V13 L2: Dashboard serves HTML/CSS/valid ESM JS, blocks path traversal, and serves parsed .mflite replay timeline JSON (V2-G14)', async () => {
  const pool = createBotPool({ maxConcurrentWorkers: 1 })
  const flightDir = await mkdtemp(path.join(os.tmpdir(), 'mflite-dash-flights-'))
  const token = 'dashboard-test-token-at-least-32-chars!!'

  try {
    const rec = new FlightRecorder({ botId: 'dash-bot', epoch: 'ep-dash', version: '1.21.4', dumpDir: flightDir })
    rec.recordDiagnostic('spawn', { x: 10, y: 64, z: -5 })
    const dumpPath = await rec.writeDumpFile('manual')
    const dumpName = path.basename(dumpPath)

    const daemon = new DaemonServer({
      host: '127.0.0.1',
      port: 0,
      authToken: token,
      pool,
      enableDashboard: true,
      flightDumpDir: flightDir,
    })

    try {
      const port = await daemon.start()
      const base = `http://127.0.0.1:${port}`

      const htmlRes = await fetch(`${base}/dashboard/`)
      assert.equal(htmlRes.status, 200)
      const html = await htmlRes.text()
      assert.ok(html.includes('<canvas'))

      const jsRes = await fetch(`${base}/dashboard/app.js`)
      assert.equal(jsRes.status, 200)
      assert.ok((jsRes.headers.get('content-type') ?? '').includes('javascript'))

      // Verify dashboard ESM JS syntax with node --check!
      execFileSync(process.execPath, ['--check', path.resolve('assets/dashboard/app.js')])

      // Path traversal MUST be blocked (403 or 404)
      const travRes = await fetch(`${base}/dashboard/..%2f..%2fpackage.json`)
      assert.ok(travRes.status === 403 || travRes.status === 404, `Expected 403/404 for traversal, got ${travRes.status}`)

      // Flight list & replay timeline JSON endpoints
      const listRes = await fetch(`${base}/api/v1/flights`, { headers: { Authorization: `Bearer ${token}` } })
      assert.equal(listRes.status, 200)
      const files = (await listRes.json()) as string[]
      assert.ok(files.includes(dumpName))

      const replayRes = await fetch(`${base}/api/v1/flights/${encodeURIComponent(dumpName)}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      assert.equal(replayRes.status, 200)
      const dump = (await replayRes.json()) as { format: string; botId: string; entries: unknown[] }
      assert.equal(dump.format, 'mflite-flight-v1')
      assert.equal(dump.botId, 'dash-bot')
      assert.equal(dump.entries.length, 1)
    } finally {
      await daemon.close()
    }
  } finally {
    await pool.close()
    await rm(flightDir, { recursive: true, force: true })
  }
})
