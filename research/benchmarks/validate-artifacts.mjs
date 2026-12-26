import fs from 'node:fs'
import path from 'node:path'
import { BENCH_DIR, METRICS } from './common.mjs'

const assert = (condition, message) => { if (!condition) throw new Error(message) }
const readJson = name => JSON.parse(fs.readFileSync(path.join(BENCH_DIR, name), 'utf8'))
const a = readJson('benchmark-a-results.json')
const b = readJson('benchmark-b-results.json')
assert(a.status === 'pass' && a.results.length === 12, 'A status/scenario count invalid')
assert(b.status === 'pass' && b.cycles.length === 5, 'B status/cycle count invalid')
let connectedClients = 0
let verifiedChunks = 0
let zeroParseClients = 0
let zeroParseBypasses = 0
for (const result of a.results) {
  assert(result.status === 'pass', `${result.scenario}:${result.count} not passing`)
  assert(result.scenarioExit.code === 0, `${result.scenario}:${result.count} client exit nonzero`)
  for (const metric of METRICS) {
    assert(Number.isFinite(result.baseline.stable[metric]), `${result.scenario} baseline ${metric} invalid`)
    assert(Number.isFinite(result.final.stable[metric]), `${result.scenario} final ${metric} invalid`)
    assert(result.final.stable[metric] - result.baseline.stable[metric] === result.deltaFromBaseline[metric], `${result.scenario} delta ${metric} inconsistent`)
  }
  if (!result.count) continue
  connectedClients += result.count
  assert(result.perClient.length === result.count, `${result.scenario}:${result.count} per-client count invalid`)
  assert(result.server.joins === result.count && result.server.disconnects === result.count, `${result.scenario}:${result.count} join/disconnect mismatch`)
  assert(result.server.serverErrors.length === 0, `${result.scenario}:${result.count} server errors`)
  assert(result.server.serverExit.code === 0, `${result.scenario}:${result.count} server exit nonzero`)
  for (const client of result.perClient) {
    assert(client.rawHashesVerified === 49, `${client.username} raw hash count invalid`)
    verifiedChunks += client.rawHashesVerified
    assert(Object.values(client.seen).every(value => value === 1), `${client.username} packet counts invalid`)
    if (result.scenario === 'mineflayer') assert(client.loadedColumns === 49, `${client.username} world hydration invalid`)
    if (result.scenario === 'nmp-parsed') assert(client.parsedPacketsRetained === 49, `${client.username} parsed retention invalid`)
    if (result.scenario === 'nmp-zero') {
      zeroParseClients++
      zeroParseBypasses += client.zeroStats.zeroParseBypasses
      assert(client.zeroStats.zeroParseBypasses === 49 && client.rawPacketsRetained === 49, `${client.username} zero-parse invalid`)
      assert(client.rawBytesRetained === 213003, `${client.username} raw bytes invalid`)
    }
    for (const metric of METRICS) {
      assert(client.memory.stable[metric] - result.baseline.stable[metric] === client.deltaFromBaseline[metric], `${client.username} baseline delta ${metric} invalid`)
    }
  }
}
assert(connectedClients === 108 && verifiedChunks === 5292, 'A totals invalid')
assert(zeroParseClients === 36 && zeroParseBypasses === 1764, 'Zero-parse totals invalid')
for (const cycle of b.cycles) {
  assert(cycle.status === 'pass', `B cycle ${cycle.cycle} not passing`)
  assert(cycle.hydrated.chunkPackets === 49 && cycle.hydrated.loadedColumns === 49, `B cycle ${cycle.cycle} hydration invalid`)
  assert(cycle.hydrated.positionPackets === 1 && cycle.hydrated.windowItemPackets === 1 && cycle.hydrated.loginPackets === 1, `B cycle ${cycle.cycle} packet counts invalid`)
  assert(cycle.terminateExitCode === 1, `B cycle ${cycle.cycle} terminate did not complete as expected`)
  assert(cycle.postCycle.stable.rss - b.cycles[0].preCycle.stable.rss === cycle.deltaPostCycleFromInitialBaseline.rss, `B cycle ${cycle.cycle} RSS delta invalid`)
}
assert(b.rssReclamationObservation.initialBaselineRss === b.cycles[0].preCycle.stable.rss, 'B initial baseline mismatch')
assert(b.rssReclamationObservation.finalPostCycleRss === b.cycles.at(-1).postCycle.stable.rss, 'B final RSS mismatch')
assert(b.rssReclamationObservation.deltaBytes === b.cycles.at(-1).postCycle.stable.rss - b.cycles[0].preCycle.stable.rss, 'B final delta mismatch')
assert(b.rssReclamationObservation.exactlyReturned === false, 'B reclamation flag mismatch')
assert(b.server.joins === 5 && b.server.disconnects === 5 && b.server.serverErrors.length === 0, 'B server cleanup mismatch')
const perClientCsvLines = fs.readFileSync(path.join(BENCH_DIR, 'benchmark-a-per-client.csv'), 'utf8').trim().split(/\r?\n/).length - 1
const scenarioCsvLines = fs.readFileSync(path.join(BENCH_DIR, 'benchmark-a-scenario-summary.csv'), 'utf8').trim().split(/\r?\n/).length - 1
const workerCsvLines = fs.readFileSync(path.join(BENCH_DIR, 'benchmark-b-cycle-summary.csv'), 'utf8').trim().split(/\r?\n/).length - 1
assert(perClientCsvLines === 108 && scenarioCsvLines === 12 && workerCsvLines === 5, 'CSV row counts invalid')
const requiredFiles = [
  'benchmark-a-results.json', 'benchmark-a.stdout.txt', 'benchmark-a.stdout.utf8.txt',
  'benchmark-b-results.json', 'benchmark-b.stdout.txt', 'proxy-api-probe.stdout.txt',
  'benchmark-b-preflight-invalid-execargv.json', 'benchmark-b-preflight-invalid-execargv.stdout.txt'
]
for (const name of requiredFiles) assert(fs.statSync(path.join(BENCH_DIR, name)).size > 0, `${name} missing/empty`)
console.log(JSON.stringify({
  status: 'pass',
  validatedAt: new Date().toISOString(),
  scenarioCount: a.results.length,
  connectedClients,
  verifiedChunks,
  zeroParseClients,
  zeroParseBypasses,
  workerCycles: b.cycles.length,
  csvRows: { perClientCsvLines, scenarioCsvLines, workerCsvLines },
  benchmarkAFinalStatus: a.status,
  benchmarkBFinalStatus: b.status,
  benchmarkBFinalRssDelta: b.rssReclamationObservation.deltaBytes,
  benchmarkBRssExactlyReturned: b.rssReclamationObservation.exactlyReturned
}, null, 2))
