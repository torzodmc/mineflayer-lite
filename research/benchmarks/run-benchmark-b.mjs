import { Worker } from 'node:worker_threads'
import { fork } from 'node:child_process'
import path from 'node:path'
import fs from 'node:fs'
import { BENCH_DIR, METRICS, packageEnvironment, stabilizedMemory, memorySample, deltaMemory, waitForIpc, nowMs, sleep } from './common.mjs'

const resultPath = path.join(BENCH_DIR, 'benchmark-b-results.json')
const run = {
  benchmark: 'B',
  status: 'running',
  environment: packageEnvironment(),
  methodology: {
    invocation: 'node --expose-gc run-benchmark-b.mjs',
    cycles: 5,
    topology: 'one coordinator process, one separate local mc.createServer child for all cycles, one new worker_threads Worker per cycle',
    workload: 'Worker requires mineflayer, creates one genuine offline Mineflayer bot, performs local 1.20.4 login/configuration/play, receives login+position+window_items+49 map_chunk packets, and verifies 49 loaded world columns plus inventory',
    coldWarmDefinition: 'cycle 1 is first/cold worker in this coordinator; cycles 2-5 are repeated-process-warm observations but still new Workers/new isolates with fresh module caches, not same-isolate warm require',
    termination: 'await worker.terminate(), global.gc() in coordinator, await 200ms, then repeated post-gc samples',
    memoryScope: 'coordinator RSS samples include all Workers in the coordinator process but exclude the separate server process; Worker v8 heap statistics are reported separately as the best available worker-isolate increment',
    reclamationCaution: 'no 100% RSS reclamation guarantee; V8/Node/native allocators and the OS may retain pages'
  },
  cycles: []
}
fs.writeFileSync(resultPath, JSON.stringify(run, null, 2))
console.log(`BENCHMARK_B_ENVIRONMENT ${JSON.stringify({ environment: run.environment, methodology: run.methodology })}`)

function startServer () {
  const child = fork(path.join(BENCH_DIR, 'local-server.mjs'), [], {
    execArgv: ['--expose-gc'],
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    windowsHide: true
  })
  let stdout = ''
  let stderr = ''
  child.stdout.on('data', chunk => { stdout += chunk; process.stdout.write(`[server stdout] ${chunk}`) })
  child.stderr.on('data', chunk => { stderr += chunk; process.stderr.write(`[server stderr] ${chunk}`) })
  return { child, getOutput: () => ({ stdout, stderr }) }
}

const serverHandle = startServer()
let serverReady
try {
  serverReady = await waitForIpc(serverHandle.child, message => message?.type === 'ready', 'benchmark B server ready', 60000)
  console.log(`SERVER_READY ${JSON.stringify({ port: serverReady.port, serverPid: serverReady.serverPid, chunkDataBytes: serverReady.chunkDataBytes, chunkBodyBytes: serverReady.chunkBodyBytes })}`)
} catch (error) {
  serverHandle.child.kill()
  throw error
}

function workerMessageWaiter (worker, type, timeoutMs = 90000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup()
      reject(new Error(`Timed out waiting ${timeoutMs}ms for worker message ${type}`))
    }, timeoutMs)
    const onMessage = message => {
      if (message?.type === 'worker-error') {
        cleanup()
        const error = new Error(message.error?.message || 'Worker reported failure')
        error.stack = message.error?.stack || error.stack
        reject(error)
      } else if (message?.type === type) {
        cleanup()
        resolve(message)
      }
    }
    const onError = error => { cleanup(); reject(error) }
    const onExit = code => { cleanup(); reject(new Error(`Worker exited with ${code} before ${type}`)) }
    const cleanup = () => {
      clearTimeout(timer)
      worker.off('message', onMessage)
      worker.off('error', onError)
      worker.off('exit', onExit)
    }
    worker.on('message', onMessage)
    worker.on('error', onError)
    worker.on('exit', onExit)
  })
}

function createProcessPeakSampler () {
  const max = Object.fromEntries(METRICS.map(key => [key, 0]))
  const sample = () => {
    const current = memorySample('parent-peak-interval')
    for (const key of METRICS) max[key] = Math.max(max[key], current[key])
  }
  sample()
  const interval = setInterval(sample, 10)
  return { max, stop: () => { clearInterval(interval); sample(); return { ...max } } }
}

let initialBaseline = null
for (let cycle = 1; cycle <= 5; cycle++) {
  console.log(`WORKER_CYCLE_BEGIN ${cycle} ${new Date().toISOString()}`)
  let worker = null
  let record = { cycle, phase: cycle === 1 ? 'cold-first-worker' : 'warm-repeat-new-isolate', status: 'failed' }
  try {
    record.preCycle = await stabilizedMemory(`cycle-${cycle}-pre`, { cycles: 4, intervalMs: 60 })
    if (!initialBaseline) initialBaseline = record.preCycle
    const sampler = createProcessPeakSampler()
    const constructionStarted = nowMs()
    worker = new Worker(path.join(BENCH_DIR, 'benchmark-b-worker.mjs'), {
      workerData: { cycle, port: serverReady.port }
      // Workers reject a per-worker --expose-gc flag on Node 24. The coordinator
      // uses --expose-gc; this workload itself does not call gc inside Workers.
    })
    const onlinePromise = new Promise((resolve, reject) => {
      worker.once('online', () => resolve(nowMs()))
      worker.once('error', reject)
    })
    const startedPromise = workerMessageWaiter(worker, 'worker-started')
    const requiredPromise = workerMessageWaiter(worker, 'worker-required')
    const hydratedPromise = workerMessageWaiter(worker, 'worker-hydrated')
    const onlineAt = await onlinePromise
    const started = await startedPromise
    const required = await requiredPromise
    const hydrated = await hydratedPromise
    record.onlineBootMs = onlineAt - constructionStarted
    record.parentOnlineToHydratedMs = nowMs() - onlineAt
    record.started = started
    record.required = required
    record.hydrated = hydrated
    record.workerIsolateHeapDelta = {
      used_heap_size: hydrated.memory.workerIsolateHeapStatistics.used_heap_size - started.memory.workerIsolateHeapStatistics.used_heap_size,
      total_heap_size: hydrated.memory.workerIsolateHeapStatistics.total_heap_size - started.memory.workerIsolateHeapStatistics.total_heap_size,
      external_memory: hydrated.memory.workerIsolateHeapStatistics.external_memory - started.memory.workerIsolateHeapStatistics.external_memory,
      array_buffers: hydrated.memory.workerIsolateHeapStatistics.array_buffers - started.memory.workerIsolateHeapStatistics.array_buffers
    }
    record.parentMemoryAtHydrated = memorySample(`cycle-${cycle}-hydrated`)
    const terminateStarted = nowMs()
    const terminateExitCode = await worker.terminate()
    record.terminateMs = nowMs() - terminateStarted
    record.terminateExitCode = terminateExitCode
    record.peakProcessMemoryThroughTerminate = sampler.stop()
    record.peakProcessRssIncrementFromPreCycle = record.peakProcessMemoryThroughTerminate.rss - record.preCycle.stable.rss
    worker = null
    global.gc()
    await sleep(200)
    record.afterTerminateGc200ms = memorySample(`cycle-${cycle}-after-terminate-gc-200ms`)
    record.postCycle = await stabilizedMemory(`cycle-${cycle}-post`, { cycles: 4, intervalMs: 60 })
    record.deltaAfter200msFromPreCycle = deltaMemory(record.afterTerminateGc200ms, record.preCycle.stable)
    record.deltaPostCycleFromPreCycle = deltaMemory(record.postCycle.stable, record.preCycle.stable)
    record.deltaPostCycleFromInitialBaseline = deltaMemory(record.postCycle.stable, initialBaseline.stable)
    record.rssExactlyEqualInitialBaseline = record.postCycle.stable.rss === initialBaseline.stable.rss
    record.status = 'pass'
  } catch (error) {
    record.error = { name: error.name, message: error.message, stack: error.stack }
    if (worker) {
      try { record.terminateExitCode = await worker.terminate() } catch (terminateError) {
        record.terminateError = { message: terminateError.message, stack: terminateError.stack }
      }
      worker = null
      global.gc()
      await sleep(200)
    }
  }
  run.cycles.push(record)
  fs.writeFileSync(resultPath, JSON.stringify(run, null, 2))
  console.log(`WORKER_CYCLE_RESULT ${cycle} ${JSON.stringify(record)}`)
  if (record.status !== 'pass') {
    run.status = 'failed'
    run.error = `Worker cycle ${cycle} failed; subsequent cycles not run`
    break
  }
}

if (run.cycles.length === 5 && run.cycles.every(cycle => cycle.status === 'pass')) {
  const final = run.cycles.at(-1)
  run.rssReclamationObservation = {
    initialBaselineRss: initialBaseline.stable.rss,
    finalPostCycleRss: final.postCycle.stable.rss,
    deltaBytes: final.postCycle.stable.rss - initialBaseline.stable.rss,
    exactlyReturned: final.postCycle.stable.rss === initialBaseline.stable.rss,
    interpretation: 'exact numeric observation only; equality is not required for PASS and no full-reclamation guarantee is made'
  }
  run.status = 'pass'
} else if (run.status === 'running') run.status = 'failed'

try {
  const samplePromise = waitForIpc(serverHandle.child, message => message?.type === 'server-sample', 'benchmark B server sample', 20000)
  serverHandle.child.send({ type: 'sample' })
  const sample = await samplePromise
  const closePromise = waitForIpc(serverHandle.child, message => message?.type === 'closed', 'benchmark B server close', 10000)
  serverHandle.child.send({ type: 'close' })
  const closed = await closePromise
  run.server = { ...sample, closed, output: serverHandle.getOutput(), isolation: 'separate process; excluded from coordinator/worker memory deltas' }
} catch (error) {
  run.status = 'failed'
  run.server = { error: { name: error.name, message: error.message, stack: error.stack }, output: serverHandle.getOutput() }
  try { serverHandle.child.kill() } catch {}
}
run.completedAt = new Date().toISOString()
fs.writeFileSync(resultPath, JSON.stringify(run, null, 2))
console.log(`BENCHMARK_B_COMPLETE ${JSON.stringify({ status: run.status, resultPath, rssReclamationObservation: run.rssReclamationObservation, error: run.error, server: run.server ? { joins: run.server.joins, disconnects: run.server.disconnects, serverErrors: run.server.serverErrors } : null })}`)
try { if (serverHandle.child.connected) serverHandle.child.disconnect() } catch {}
// All network resources are closed; explicitly end the coordinator after IPC flushes.
setTimeout(() => process.exit(run.status === 'pass' ? 0 : 1), 25)
