import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { BENCH_DIR, METRICS } from './common.mjs'

const assert = (condition, message) => { if (!condition) throw new Error(message) }
const read = name => fs.readFileSync(path.join(BENCH_DIR, name), 'utf8')
const readJson = name => JSON.parse(read(name))
const sha256 = name => crypto.createHash('sha256').update(fs.readFileSync(path.join(BENCH_DIR, name))).digest('hex')
const originalEvidenceSha256 = {
  'benchmark-a-results.json': '86b1d407d5cd6ce08791ed236be471400f2ea91e404ddb0eb07e6b38838a2856',
  'benchmark-a.stdout.txt': '45dd22d994a97b3e52eae9819e3a2708d614d32befe3f66a3439550eec693520',
  'benchmark-a.stdout.utf8.txt': 'a745136c75824f9ca4d4f73417751ab542c1f890e1161bfc2bfecc52495335a8',
  'benchmark-a-per-client.csv': '6f28c1b34321f4ce3c5790a7be592a1f6491bbeae5041148aea6d9fed295575f',
  'benchmark-a-scenario-summary.csv': 'd70eed64cced815e87a415da7a424143387eda8be631611c1c38eb2524585a03',
  'artifact-validation.stdout.txt': 'e38c8fd7bac98e7d8b5c3d6d776d96df02bb187563cff987ca835f7cdf33894d',
  'benchmark-summary.json': 'd860bc7ddc6bd8c39f14ac6c9159385fac8d45f1ea5746287161bc0719792a97',
  'benchmark-summary.stdout.txt': '398541b267f59df64615f6f9b2e0a5c1796a3267e4d3c83ea9d9d872196fed19',
  'benchmark-b-results.json': '52f15babb69066c85b03761fa749753578cef9e8f3f40a04725fda9161f56f4b',
  'benchmark-b.stdout.txt': '19252afb51823ddafd2148dad5ccaa3bdf4e0a5e6bd0a4326c6fdc2f7f597544',
  'benchmark-b-cycle-summary.csv': 'cedf4a58b4952d01274e4d10ee93e7e00c3fd1e1b254a8f6c943bc9a171b0441'
}
for (const [name, expected] of Object.entries(originalEvidenceSha256)) {
  assert(sha256(name) === expected, `Original evidence changed: ${name}`)
}

const a = readJson('benchmark-a-parsed-default-results.json')
assert(a.benchmark === 'A-parsed-default-addendum', 'Wrong addendum benchmark label')
assert(a.status === 'pass' && a.results.length === 3, 'Addendum is not a passing three-scenario run')
assert(a.results.map(result => result.count).join(',') === '1,10,25', 'Scenario sizes/order invalid')
let connectedClients = 0
let verifiedChunks = 0
const usernames = new Set()
for (const result of a.results) {
  assert(result.scenario === 'nmp-parsed-default' && result.status === 'pass', `${result.scenario}:${result.count} invalid status/family`)
  assert(result.scenarioExit.code === 0 && result.server.serverExit.code === 0, `${result.scenario}:${result.count} nonzero child exit`)
  assert(result.methodology.retention.includes('no parsed-packet array and no raw-chunk Buffer array'), 'No-extra-retention methodology missing')
  assert(result.perClient.length === result.count, `${result.scenario}:${result.count} client record count invalid`)
  assert(result.baseline.samples.length === 5, `${result.scenario}:${result.count} baseline sample count invalid`)
  assert(result.server.memory.samples.length === 5, `${result.scenario}:${result.count} server sample count invalid`)
  assert(result.server.joins === result.count && result.server.disconnects === result.count, `${result.scenario}:${result.count} join/disconnect mismatch`)
  assert(result.server.serverErrors.length === 0, `${result.scenario}:${result.count} server errors`)
  connectedClients += result.count
  let previous = result.baseline.stable
  for (const client of result.perClient) {
    assert(!usernames.has(client.username), `Duplicate username ${client.username}`)
    usernames.add(client.username)
    verifiedChunks += client.rawHashesVerified
    assert(client.rawHashesVerified === 49, `${client.username} chunk hash count invalid`)
    assert(client.parsedPacketsRetained === 0, `${client.username} retained parsed params`)
    assert(client.rawPacketsRetained === 0 && client.rawBytesRetained === 0, `${client.username} retained raw chunk buffers`)
    assert(client.zeroStats.zeroParseBypasses === 0, `${client.username} unexpectedly used zero-parse shim`)
    assert(client.loadedColumns === null, `${client.username} unexpectedly hydrated a Mineflayer world`)
    assert(Object.values(client.seen).every(value => value === 1), `${client.username} packet counts invalid`)
    assert(client.memory.samples.length === 4, `${client.username} post-GC sample count invalid`)
    for (const metric of METRICS) {
      assert(Number.isFinite(client.memory.stable[metric]), `${client.username} ${metric} not finite`)
      assert(client.memory.stable[metric] - previous[metric] === client.deltaFromPrevious[metric], `${client.username} previous delta ${metric} inconsistent`)
      assert(client.memory.stable[metric] - result.baseline.stable[metric] === client.deltaFromBaseline[metric], `${client.username} baseline delta ${metric} inconsistent`)
      assert(result.final.stable[metric] - result.baseline.stable[metric] === result.deltaFromBaseline[metric], `${result.scenario}:${result.count} final delta ${metric} inconsistent`)
      assert(result.deltaFromBaseline[metric] / result.count === result.averageProcessDeltaPerClient[metric], `${result.scenario}:${result.count} average ${metric} inconsistent`)
    }
    previous = client.memory.stable
  }
}
assert(connectedClients === 36 && verifiedChunks === 1764 && usernames.size === 36, 'Addendum totals invalid')
const scenarioCsvRows = read('benchmark-a-parsed-default-scenario-summary.csv').trim().split(/\r?\n/).length - 1
const perClientCsvRows = read('benchmark-a-parsed-default-per-client.csv').trim().split(/\r?\n/).length - 1
assert(scenarioCsvRows === 3 && perClientCsvRows === 36, 'Addendum CSV row counts invalid')
const stdout = read('benchmark-a-parsed-default.stdout.txt')
assert(stdout.includes('BENCHMARK_A_PARSED_DEFAULT_COMPLETE {"status":"pass"'), 'Addendum stdout completion missing')
assert((stdout.match(/SCENARIO_RESULT nmp-parsed-default:/g) || []).length === 3, 'Addendum stdout scenario records invalid')
const scenarioSource = read('benchmark-a-scenario.mjs')
assert(scenarioSource.includes("scenario === 'nmp-parsed-default' ? null : []"), 'Default no-array implementation missing')
assert(scenarioSource.includes("scenario === 'nmp-parsed' || scenario === 'nmp-parsed-default'"), 'Shared full-parser field validation missing')

const report = fs.readFileSync(path.resolve(BENCH_DIR, '..', '07-proxy-transport-and-benchmarks.md'), 'utf8')
const comma = value => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
assert(report.includes('Coverage warning') && report.includes('not a default bare-NMP/no-extra-retention memory baseline'), 'Report retention warning missing')
for (const result of a.results) {
  assert(report.includes(comma(result.baseline.stable.rss)), `Report missing baseline RSS for N=${result.count}`)
  assert(report.includes(comma(result.final.stable.rss)), `Report missing final RSS for N=${result.count}`)
  for (const metric of METRICS) assert(report.includes(comma(result.deltaFromBaseline[metric])), `Report missing ${metric} delta for N=${result.count}`)
  const roundedLoad = comma(result.totalConnectedLoadMs.toFixed(3))
  assert(report.includes(roundedLoad), `Report missing rounded load time ${roundedLoad} for N=${result.count}`)
}

console.log(JSON.stringify({
  status: 'pass',
  validatedAt: new Date().toISOString(),
  scenarioFamily: 'nmp-parsed-default',
  scenarios: a.results.map(result => ({ count: result.count, status: result.status })),
  connectedClients,
  verifiedChunks,
  parsedPacketsRetained: 0,
  rawPacketsRetained: 0,
  rawBytesRetained: 0,
  csvRows: { scenarioCsvRows, perClientCsvRows },
  originalEvidenceUnchanged: true,
  reportCrossCheck: 'all baseline/final RSS, five memory deltas per scenario, and rounded load times match benchmark-a-parsed-default-results.json',
  originalEvidenceSha256
}, null, 2))
