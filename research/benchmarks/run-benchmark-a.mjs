import { fork } from 'node:child_process'
import path from 'node:path'
import fs from 'node:fs'
import { BENCH_DIR, packageEnvironment, waitForIpc, sleep } from './common.mjs'

const ALL_SCENARIOS = [
  { scenario: 'empty-node', count: 0 },
  { scenario: 'require-nmp', count: 0 },
  { scenario: 'require-mineflayer', count: 0 },
  ...[1, 10, 25].flatMap(count => [
    { scenario: 'mineflayer', count },
    { scenario: 'nmp-parsed', count },
    { scenario: 'nmp-zero', count }
  ])
]
const only = process.argv.find(arg => arg.startsWith('--only='))?.slice('--only='.length)
const continueOnError = process.argv.includes('--continue-on-error')
const scenarios = only
  ? ALL_SCENARIOS.filter(item => `${item.scenario}:${item.count}` === only || (item.scenario === only && item.count === 0))
  : ALL_SCENARIOS
if (!scenarios.length) throw new Error(`No scenario matched ${only}`)

const resultPath = path.join(BENCH_DIR, 'benchmark-a-results.json')
const run = {
  benchmark: 'A',
  status: 'running',
  environment: packageEnvironment(),
  methodology: {
    invocation: `node --expose-gc ${path.basename(import.meta.filename)}${only ? ` --only=${only}` : ''}`,
    scenarioOrder: scenarios.map(item => `${item.scenario}:${item.count}`),
    sequential: true,
    externalMinecraftNetwork: false,
    localServer: 'separate child process per connected scenario; minecraft-protocol createServer, offline auth, 127.0.0.1 ephemeral port',
    version: '1.20.4 (protocol 765; minecraft-data maps its protocol schema to pc/1.20.3)',
    packetsPerBot: '1 play login, 1 position, 1 window_items (46 slots plus carried item), 49 map_chunk bodies',
    memoryScope: 'client child process only; server child measured separately and never added to per-client deltas',
    stabilization: 'global.gc before every sample, 50-75ms between samples, component-wise median of final three; raw samples included'
  },
  results: []
}
fs.writeFileSync(resultPath, JSON.stringify(run, null, 2))
console.log(`BENCHMARK_A_ENVIRONMENT ${JSON.stringify({ environment: run.environment, methodology: run.methodology })}`)

function spawnNode (script, label) {
  const child = fork(path.join(BENCH_DIR, script), [], {
    execArgv: ['--expose-gc'],
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    windowsHide: true
  })
  let stdout = ''
  let stderr = ''
  child.stdout.on('data', chunk => {
    stdout += chunk
    process.stdout.write(`[${label} stdout] ${chunk}`)
  })
  child.stderr.on('data', chunk => {
    stderr += chunk
    process.stderr.write(`[${label} stderr] ${chunk}`)
  })
  return { child, getOutput: () => ({ stdout, stderr }) }
}

async function waitExit (child, timeoutMs = 5000) {
  if (child.exitCode !== null || child.signalCode !== null) return { code: child.exitCode, signal: child.signalCode }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { cleanup(); reject(new Error(`Child ${child.pid} did not exit within ${timeoutMs}ms`)) }, timeoutMs)
    const onExit = (code, signal) => { cleanup(); resolve({ code, signal }) }
    const cleanup = () => { clearTimeout(timer); child.off('exit', onExit) }
    child.on('exit', onExit)
  })
}

async function stopChild (child) {
  if (child.exitCode !== null || child.signalCode !== null) return
  try { child.disconnect() } catch {}
  await sleep(100)
  if (child.exitCode === null && child.signalCode === null) child.kill()
}

for (const item of scenarios) {
  const label = `${item.scenario}:${item.count}`
  console.log(`SCENARIO_BEGIN ${label} ${new Date().toISOString()}`)
  let serverHandle = null
  let scenarioHandle = null
  let record = null
  try {
    let ready = null
    if (item.count > 0) {
      serverHandle = spawnNode('local-server.mjs', `${label} server`)
      ready = await waitForIpc(serverHandle.child, message => message?.type === 'ready', `${label} server ready`, 60000)
      console.log(`SERVER_READY ${label} ${JSON.stringify({ port: ready.port, serverPid: ready.serverPid, chunkDataBytes: ready.chunkDataBytes, chunkBodyBytes: ready.chunkBodyBytes, fixtureGenerationMs: ready.fixtureGenerationMs })}`)
    }
    scenarioHandle = spawnNode('benchmark-a-scenario.mjs', label)
    const resultPromise = waitForIpc(scenarioHandle.child, message => message?.type === 'scenario-result', `${label} scenario result`, 245000)
    scenarioHandle.child.send({
      type: 'init',
      ...item,
      port: ready?.port,
      fixture: ready ? { chunkHashes: ready.chunkHashes, chunkBodyBytes: ready.chunkBodyBytes } : null
    })
    const scenarioResult = await resultPromise
    const scenarioExit = await waitExit(scenarioHandle.child, 5000)
    record = {
      ...scenarioResult,
      scenarioExit,
      scenarioOutput: scenarioHandle.getOutput(),
      server: null
    }
    if (scenarioResult.status !== 'pass' || scenarioExit.code !== 0) {
      record.status = 'failed'
      record.harnessError = `scenario status=${scenarioResult.status}, exit=${JSON.stringify(scenarioExit)}`
    }
  } catch (error) {
    record = {
      type: 'scenario-result',
      status: 'failed',
      ...item,
      error: { name: error.name, message: error.message, stack: error.stack },
      scenarioOutput: scenarioHandle?.getOutput() || null,
      server: null
    }
  }

  if (serverHandle) {
    try {
      const samplePromise = waitForIpc(serverHandle.child, message => message?.type === 'server-sample', `${label} server sample`, 20000)
      serverHandle.child.send({ type: 'sample' })
      const sample = await samplePromise
      const closePromise = waitForIpc(serverHandle.child, message => message?.type === 'closed', `${label} server close`, 10000)
      serverHandle.child.send({ type: 'close' })
      const closed = await closePromise
      const serverExit = await waitExit(serverHandle.child, 5000)
      record.server = { ...sample, closed, serverExit, output: serverHandle.getOutput(), isolation: 'memory belongs to separate local-server process; excluded from client deltas' }
    } catch (error) {
      record.status = 'failed'
      record.server = { error: { name: error.name, message: error.message, stack: error.stack }, output: serverHandle.getOutput() }
    }
  }
  if (scenarioHandle) await stopChild(scenarioHandle.child)
  if (serverHandle) await stopChild(serverHandle.child)
  run.results.push(record)
  fs.writeFileSync(resultPath, JSON.stringify(run, null, 2))
  console.log(`SCENARIO_RESULT ${label} ${JSON.stringify(record)}`)
  if (record.status !== 'pass' && !continueOnError) {
    run.status = 'failed'
    run.error = `Stopping after failed scenario ${label}; use --continue-on-error to override`
    fs.writeFileSync(resultPath, JSON.stringify(run, null, 2))
    console.log(`BENCHMARK_A_COMPLETE ${JSON.stringify({ status: run.status, error: run.error, resultPath })}`)
    process.exitCode = 1
    break
  }
}

if (run.status === 'running') {
  run.status = run.results.every(result => result.status === 'pass') ? 'pass' : 'failed'
  run.completedAt = new Date().toISOString()
  fs.writeFileSync(resultPath, JSON.stringify(run, null, 2))
  console.log(`BENCHMARK_A_COMPLETE ${JSON.stringify({ status: run.status, resultPath, scenarios: run.results.map(result => ({ scenario: result.scenario, count: result.count, status: result.status })) })}`)
  if (run.status !== 'pass') process.exitCode = 1
}
