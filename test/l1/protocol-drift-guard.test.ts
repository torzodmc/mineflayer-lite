import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import path from 'node:path'

test('V11 Protocol Drift Guard CLI passes on pinned minecraft-data@3.119.0 and detects synthetic schema drift (V2-G09)', async () => {
  const scriptPath = path.resolve('scripts/protocol-drift-guard.mjs')
  const stdout = execFileSync(process.execPath, [scriptPath, '--json'], { encoding: 'utf8' })
  const report = JSON.parse(stdout) as {
    status: string
    versionsChecked: string[]
    diffs: unknown[]
  }
  assert.equal(report.status, 'PASS')
  assert.ok(report.versionsChecked.length >= 10)
  assert.equal(report.diffs.length, 0)

  // Verify programmatic drift detector flags missing tick_end / flipped unload_chunk cleanly
  const mod = (await import(pathToFileUrlStr(scriptPath))) as {
    checkVersionDrift: (
      version: string,
      overrideProtocol?: Record<string, unknown>,
    ) => { version: string; diffs: Array<{ field: string; message: string }> }
  }
  const fakeDrift = mod.checkVersionDrift('1.21.4', {
    play: {
      toClient: { types: { packet: ['container', [{ name: 'name', type: ['mapper', { mappings: {} }] }, { name: 'params', type: ['switch', { fields: {} }] }]] } },
      toServer: { types: { packet: ['container', [{ name: 'name', type: ['mapper', { mappings: {} }] }, { name: 'params', type: ['switch', { fields: {} }] }]] } },
    },
  })
  assert.ok(fakeDrift.diffs.length > 0, 'Expected synthetic empty protocol to report drift diffs')
  assert.ok(fakeDrift.diffs.some((d) => d.field.includes('tick_end')))
})

function pathToFileUrlStr(p: string): string {
  const normalized = p.replace(/\\/g, '/')
  return normalized.startsWith('/') ? `file://${normalized}` : `file:///${normalized}`
}
