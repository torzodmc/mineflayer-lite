import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { renderTopView, type FleetTopSnapshot } from '../../src/cli/top-view.js'
import { FlightRecorder } from '../../src/diagnostics/flight-recorder.js'

test('V13 CLI: renderTopView formats fleet tiers, quarantine, shard memory, and mflite CLI runs --version, --help, and replay --summary (V2-G13)', async () => {
  const snap: FleetTopSnapshot = {
    timestampIso: '2026-12-27T00:00:00.000Z',
    shards: [
      { shardId: 'shard-1', pid: 4242, rssBytes: 120 * 1024 * 1024, heapUsedBytes: 42 * 1024 * 1024, botCount: 2, activeWorkers: 1 },
    ],
    bots: [
      { botId: 'bot-a', username: 'Alpha', tier: 'T1', state: 'IDLE_TIER1', health: 20, quarantined: false, version: '1.21.4' },
      { botId: 'bot-b', username: 'Bravo', tier: 'T2', state: 'ACTIVE_TIER2', health: 14.5, quarantined: true, version: '26.1' },
    ],
    recentLogs: ['[kick] bot-c: Timed out'],
  }

  const rendered = renderTopView(snap, { cols: 100, color: false })
  assert.ok(rendered.includes('mineflayer-lite'))
  assert.ok(rendered.includes('shard-1'))
  assert.ok(rendered.includes('120.0 MB'))
  assert.ok(rendered.includes('Alpha'))
  assert.ok(rendered.includes('T2'))
  assert.ok(rendered.includes('QUARANTINE'))
  assert.ok(rendered.includes('[kick] bot-c: Timed out'))

  // Spawn compiled CLI binary directly
  const cliPath = path.resolve('dist/cli/index.js')
  const verOut = execFileSync(process.execPath, [cliPath, '--version'], { encoding: 'utf8' }).trim()
  assert.match(verOut, /^\d+\.\d+\.\d+$/)

  const helpOut = execFileSync(process.execPath, [cliPath, '--help'], { encoding: 'utf8' })
  assert.ok(helpOut.includes('daemon'))
  assert.ok(helpOut.includes('replay'))
  assert.ok(helpOut.includes('top'))

  // Replay --summary on a real .mflite archive
  const dir = await mkdtemp(path.join(os.tmpdir(), 'mflite-cli-'))
  try {
    const rec = new FlightRecorder({ botId: 'cli-bot', epoch: 'e-cli', version: '1.21.4', dumpDir: dir })
    rec.recordDiagnostic('test-event', { info: 'ok' })
    const fp = await rec.writeDumpFile('manual')
    const repOut = execFileSync(process.execPath, [cliPath, 'replay', fp, '--summary'], { encoding: 'utf8' })
    const summary = JSON.parse(repOut) as { botId: string; format: string; entries: number }
    assert.equal(summary.botId, 'cli-bot')
    assert.equal(summary.format, 'mflite-flight-v1')
    assert.equal(summary.entries, 1)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
