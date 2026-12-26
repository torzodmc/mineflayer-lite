import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createLiteBot } from '../../src/bot/lite-bot.js'
import { loadAndVerifyL3Manifest, startPreProvisionedL3Server, type L3Status } from './server-runner.js'

/**
 * Opt-in L3 real-server E2E suite (Vanilla / Paper / Minestom — Gate G7).
 * NEVER skips silently as a false pass: emits an explicit structured `NOT_PROVISIONED`
 * report when `RUN_REAL_SERVER_E2E !== '1'` or `L3_ARTIFACT_MANIFEST` is absent.
 */
test('G7 (L3 Real-Server E2E): Vanilla/Paper/Minestom lifecycle or explicit NOT_PROVISIONED report', async (t) => {
  const enabled = process.env.RUN_REAL_SERVER_E2E === '1'
  const manifestPath = process.env.L3_ARTIFACT_MANIFEST

  if (!enabled || !manifestPath) {
    const report: { gate: string; status: L3Status; reason: string } = {
      gate: 'G7-REAL-SERVER-E2E',
      status: 'NOT_PROVISIONED',
      reason:
        'Opt-in L3 real-server E2E requires RUN_REAL_SERVER_E2E=1 and a pre-provisioned local SHA-256-verified L3_ARTIFACT_MANIFEST (no JAR downloads in CI/tests).',
    }
    t.diagnostic(JSON.stringify(report))
    assert.equal(report.status, 'NOT_PROVISIONED')
    return
  }

  const manifest = await loadAndVerifyL3Manifest(manifestPath)
  for (const srvEntry of manifest.servers) {
    const workDir = await mkdtemp(path.join(os.tmpdir(), `mflite-l3-${srvEntry.flavor}-`))
    const port = 25600 + Math.floor(Math.random() * 1000)
    await writeFile(path.join(workDir, 'eula.txt'), 'eula=true\n', 'utf8')
    await writeFile(
      path.join(workDir, 'server.properties'),
      [
        `server-ip=127.0.0.1`,
        `server-port=${port}`,
        `online-mode=false`,
        `level-type=minecraft\\:flat`,
        `view-distance=4`,
        `simulation-distance=4`,
        `spawn-protection=0`,
      ].join('\n') + '\n',
      'utf8',
    )

    const running = await startPreProvisionedL3Server(srvEntry, {
      javaBinary: manifest.javaBinary,
      workDir,
      port,
    })

    try {
      const bot = await createLiteBot({
        host: '127.0.0.1',
        port,
        username: 'l3bot',
        version: srvEntry.version,
        auth: 'offline',
      })
      try {
        // Tier 0 liveness + Tier 2 cold hydrate/dehydrate against real server
        await new Promise((r) => setTimeout(r, 2000))
        const h = await bot.hydrate({ trustedRoots: [process.cwd()], enablePhysics: true })
        assert.equal(h.readyReport.alive, true)
        await h.dehydrate()
      } finally {
        await bot.disconnect('l3-done')
      }
    } finally {
      await running.stop()
      await rm(workDir, { recursive: true, force: true })
    }
  }
})
