import fs from 'node:fs'
import path from 'node:path'
import { BENCH_DIR, METRICS } from './common.mjs'

const a = JSON.parse(fs.readFileSync(path.join(BENCH_DIR, 'benchmark-a-results.json'), 'utf8'))
const b = JSON.parse(fs.readFileSync(path.join(BENCH_DIR, 'benchmark-b-results.json'), 'utf8'))
if (a.status !== 'pass' || a.results.length !== 12) throw new Error('Benchmark A is not a complete passing 12-scenario run')
if (b.status !== 'pass' || b.cycles.length !== 5) throw new Error('Benchmark B is not a complete passing five-cycle run')

const csv = value => {
  if (value === null || value === undefined) return ''
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}
const writeCsv = (name, rows) => {
  if (!rows.length) throw new Error(`No rows for ${name}`)
  const columns = [...new Set(rows.flatMap(row => Object.keys(row)))]
  const text = [columns.join(','), ...rows.map(row => columns.map(column => csv(row[column])).join(','))].join('\n') + '\n'
  fs.writeFileSync(path.join(BENCH_DIR, name), text)
  return { file: name, rows: rows.length, columns }
}

const scenarioRows = []
const clientRows = []
for (const result of a.results) {
  const row = {
    scenario: result.scenario,
    count: result.count,
    status: result.status,
    workloadMs: result.workloadMs,
    totalConnectedLoadMs: result.totalConnectedLoadMs,
    totalScenarioMs: result.totalScenarioMs,
    serverJoins: result.server?.joins,
    serverDisconnects: result.server?.disconnects,
    serverErrorCount: result.server?.serverErrors?.length,
    serverFinalRss: result.server?.memory?.stable?.rss
  }
  for (const metric of METRICS) {
    row[`baseline_${metric}`] = result.baseline?.stable?.[metric]
    row[`final_${metric}`] = result.final?.stable?.[metric]
    row[`delta_${metric}`] = result.deltaFromBaseline?.[metric]
    row[`averagePerClientDelta_${metric}`] = result.averageProcessDeltaPerClient?.[metric]
  }
  scenarioRows.push(row)
  for (const client of result.perClient || []) {
    const clientRow = {
      scenario: result.scenario,
      scenarioCount: result.count,
      clientIndex: client.index,
      username: client.username,
      loadMs: client.loadMs,
      cumulativeElapsedMs: client.cumulativeElapsedMs,
      loadedColumns: client.loadedColumns,
      rawHashesVerified: client.rawHashesVerified,
      parsedPacketsRetained: client.parsedPacketsRetained,
      rawPacketsRetained: client.rawPacketsRetained,
      rawBytesRetained: client.rawBytesRetained,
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

const workerRows = b.cycles.map(cycle => ({
  cycle: cycle.cycle,
  phase: cycle.phase,
  status: cycle.status,
  onlineBootMs: cycle.onlineBootMs,
  parentOnlineToHydratedMs: cycle.parentOnlineToHydratedMs,
  requireMs: cycle.required.requireMs,
  createBotMs: cycle.hydrated.timings.createBotMs,
  hydrationAfterCreateMs: cycle.hydrated.timings.hydrationAfterCreateMs,
  workerStartToHydratedMs: cycle.hydrated.timings.workerStartToHydratedMs,
  loadedColumns: cycle.hydrated.loadedColumns,
  workerUsedHeapDelta: cycle.workerIsolateHeapDelta.used_heap_size,
  workerTotalHeapDelta: cycle.workerIsolateHeapDelta.total_heap_size,
  workerExternalMemoryDelta: cycle.workerIsolateHeapDelta.external_memory,
  workerArrayBuffersDelta: cycle.workerIsolateHeapDelta.array_buffers,
  peakProcessRss: cycle.peakProcessMemoryThroughTerminate.rss,
  peakProcessRssIncrementFromPreCycle: cycle.peakProcessRssIncrementFromPreCycle,
  terminateMs: cycle.terminateMs,
  preRss: cycle.preCycle.stable.rss,
  afterTerminateGc200msRss: cycle.afterTerminateGc200ms.rss,
  postRss: cycle.postCycle.stable.rss,
  postHeapUsed: cycle.postCycle.stable.heapUsed,
  deltaPostRssFromInitialBaseline: cycle.deltaPostCycleFromInitialBaseline.rss,
  deltaPostHeapUsedFromInitialBaseline: cycle.deltaPostCycleFromInitialBaseline.heapUsed,
  rssExactlyEqualInitialBaseline: cycle.rssExactlyEqualInitialBaseline
}))

const summary = {
  generatedAt: new Date().toISOString(),
  sourceRuns: {
    a: { capturedAt: a.environment.capturedAt, status: a.status, scenarios: a.results.length },
    b: { capturedAt: b.environment.capturedAt, status: b.status, cycles: b.cycles.length }
  },
  files: [
    writeCsv('benchmark-a-scenario-summary.csv', scenarioRows),
    writeCsv('benchmark-a-per-client.csv', clientRows),
    writeCsv('benchmark-b-cycle-summary.csv', workerRows)
  ],
  benchmarkBReclamation: b.rssReclamationObservation
}
fs.writeFileSync(path.join(BENCH_DIR, 'benchmark-summary.json'), JSON.stringify(summary, null, 2))
console.log(JSON.stringify(summary, null, 2))
