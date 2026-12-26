import fs from 'node:fs'
import path from 'node:path'
import { BENCH_DIR, METRICS } from './common.mjs'

const a = JSON.parse(fs.readFileSync(path.join(BENCH_DIR, 'benchmark-a-parsed-default-results.json'), 'utf8'))
if (a.status !== 'pass' || a.results.length !== 3) throw new Error('Parsed-default addendum is not a complete passing three-scenario run')
if (!a.results.every(result => result.scenario === 'nmp-parsed-default')) throw new Error('Unexpected scenario in parsed-default addendum')

const csv = value => {
  if (value === null || value === undefined) return ''
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}
const writeCsv = (name, rows) => {
  const columns = [...new Set(rows.flatMap(row => Object.keys(row)))]
  const text = [columns.join(','), ...rows.map(row => columns.map(column => csv(row[column])).join(','))].join('\n') + '\n'
  fs.writeFileSync(path.join(BENCH_DIR, name), text)
  return { file: name, rows: rows.length, columns }
}

const scenarioRows = []
const clientRows = []
let verifiedChunks = 0
for (const result of a.results) {
  const row = {
    scenario: result.scenario,
    count: result.count,
    status: result.status,
    retention: result.methodology.retention,
    totalConnectedLoadMs: result.totalConnectedLoadMs,
    totalScenarioMs: result.totalScenarioMs,
    serverJoins: result.server.joins,
    serverDisconnects: result.server.disconnects,
    serverErrorCount: result.server.serverErrors.length,
    serverFinalRss: result.server.memory.stable.rss
  }
  for (const metric of METRICS) {
    row[`baseline_${metric}`] = result.baseline.stable[metric]
    row[`final_${metric}`] = result.final.stable[metric]
    row[`delta_${metric}`] = result.deltaFromBaseline[metric]
    row[`averagePerClientDelta_${metric}`] = result.averageProcessDeltaPerClient[metric]
  }
  scenarioRows.push(row)
  for (const client of result.perClient) {
    verifiedChunks += client.rawHashesVerified
    const clientRow = {
      scenario: result.scenario,
      scenarioCount: result.count,
      clientIndex: client.index,
      username: client.username,
      loadMs: client.loadMs,
      cumulativeElapsedMs: client.cumulativeElapsedMs,
      rawHashesVerified: client.rawHashesVerified,
      parsedPacketsRetained: client.parsedPacketsRetained,
      rawPacketsRetained: client.rawPacketsRetained,
      rawBytesRetained: client.rawBytesRetained,
      noExtraPacketOrRawBufferRetention: client.parsedPacketsRetained === 0 && client.rawPacketsRetained === 0 && client.rawBytesRetained === 0,
      zeroParseBypasses: client.zeroStats.zeroParseBypasses,
      normalParserCalls: client.zeroStats.normalParserCalls
    }
    for (const metric of METRICS) {
      clientRow[`stable_${metric}`] = client.memory.stable[metric]
      clientRow[`deltaPrevious_${metric}`] = client.deltaFromPrevious[metric]
      clientRow[`deltaBaseline_${metric}`] = client.deltaFromBaseline[metric]
    }
    clientRows.push(clientRow)
  }
}

const summary = {
  generatedAt: new Date().toISOString(),
  sourceRun: { capturedAt: a.environment.capturedAt, status: a.status, scenarios: a.results.length },
  scenarioFamily: 'nmp-parsed-default',
  connectedClients: clientRows.length,
  verifiedChunks,
  retention: a.methodology.retention,
  files: [
    writeCsv('benchmark-a-parsed-default-scenario-summary.csv', scenarioRows),
    writeCsv('benchmark-a-parsed-default-per-client.csv', clientRows)
  ]
}
fs.writeFileSync(path.join(BENCH_DIR, 'benchmark-a-parsed-default-summary.json'), JSON.stringify(summary, null, 2))
console.log(JSON.stringify(summary, null, 2))
