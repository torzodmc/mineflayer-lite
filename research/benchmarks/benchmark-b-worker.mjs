import { parentPort, workerData, threadId } from 'node:worker_threads'
import v8 from 'node:v8'
import { probeRequire, VERSION, CHUNK_COUNT, nowMs, sleep } from './common.mjs'

const workerStarted = nowMs()
const peaks = {}
const METRICS = ['rss', 'heapUsed', 'heapTotal', 'external', 'arrayBuffers']
for (const key of METRICS) peaks[key] = 0
let peakWorkerUsedHeapSize = 0
let peakWorkerTotalHeapSize = 0

function workerMemory (label) {
  const processMemoryUsage = process.memoryUsage()
  const heapStatistics = v8.getHeapStatistics()
  for (const key of METRICS) peaks[key] = Math.max(peaks[key], processMemoryUsage[key])
  peakWorkerUsedHeapSize = Math.max(peakWorkerUsedHeapSize, heapStatistics.used_heap_size)
  peakWorkerTotalHeapSize = Math.max(peakWorkerTotalHeapSize, heapStatistics.total_heap_size)
  return {
    label,
    atMs: nowMs(),
    processMemoryUsage,
    workerIsolateHeapStatistics: {
      used_heap_size: heapStatistics.used_heap_size,
      total_heap_size: heapStatistics.total_heap_size,
      heap_size_limit: heapStatistics.heap_size_limit,
      external_memory: heapStatistics.external_memory,
      array_buffers: heapStatistics.array_buffers
    }
  }
}

const sampler = setInterval(() => workerMemory('interval'), 10)
parentPort.postMessage({ type: 'worker-started', cycle: workerData.cycle, threadId, memory: workerMemory('worker-started') })
let bot
let client
let watchdog = setTimeout(() => {
  parentPort.postMessage({ type: 'worker-error', error: { message: 'Worker hydration watchdog exceeded 60000ms' } })
  process.exit(70)
}, 60000)

try {
  const requireStarted = nowMs()
  const mineflayer = probeRequire('mineflayer')
  const requireMs = nowMs() - requireStarted
  parentPort.postMessage({ type: 'worker-required', cycle: workerData.cycle, requireMs, memory: workerMemory('after-require-mineflayer') })

  const createStarted = nowMs()
  const username = `w${workerData.cycle}x${threadId}`
  bot = mineflayer.createBot({
    host: '127.0.0.1',
    port: workerData.port,
    username,
    version: VERSION,
    auth: 'offline',
    logErrors: false,
    hideErrors: false,
    checkTimeoutInterval: 60000
  })
  client = bot._client
  const createBotMs = nowMs() - createStarted
  const hydrationStarted = nowMs()
  let chunkPackets = 0
  let positionPackets = 0
  let windowItemPackets = 0
  let loginPackets = 0
  let resolveChunks
  let rejectChunks
  const allChunks = new Promise((resolve, reject) => { resolveChunks = resolve; rejectChunks = reject })
  let chunkSettled = false
  const chunkTimeout = setTimeout(() => {
    if (!chunkSettled) rejectChunks(new Error(`Worker received ${chunkPackets}/${CHUNK_COUNT} chunks before timeout`))
  }, 45000)
  client.on('error', error => rejectChunks(error))
  client.on('end', reason => {
    if (!chunkSettled) rejectChunks(new Error(`Worker bot ended before hydration: ${reason}`))
  })
  client.on('packet', (data, metadata) => {
    if (metadata.name === 'map_chunk') {
      chunkPackets++
      if (chunkPackets === CHUNK_COUNT) resolveChunks()
    } else if (metadata.name === 'position') positionPackets++
    else if (metadata.name === 'window_items') windowItemPackets++
    else if (metadata.name === 'login') loginPackets++
  })
  await allChunks
  chunkSettled = true
  clearTimeout(chunkTimeout)
  let loadedColumns = 0
  const deadline = nowMs() + 10000
  while (nowMs() < deadline) {
    loadedColumns = 0
    for (let i = 0; i < CHUNK_COUNT; i++) if (bot.world?.getColumn(i % 7, Math.floor(i / 7))) loadedColumns++
    if (loadedColumns === CHUNK_COUNT) break
    await sleep(10)
  }
  if (loadedColumns !== CHUNK_COUNT) throw new Error(`Worker hydrated ${loadedColumns}/${CHUNK_COUNT} columns`)
  if (positionPackets !== 1 || windowItemPackets !== 1 || loginPackets !== 1) {
    throw new Error(`Worker packet counts invalid: login=${loginPackets}, position=${positionPackets}, window_items=${windowItemPackets}`)
  }
  if (bot.inventory?.slots?.[36]?.name !== 'stone') throw new Error('Worker inventory hydration failed')
  clearInterval(sampler)
  const finalMemory = workerMemory('after-full-hydration')
  clearTimeout(watchdog)
  parentPort.postMessage({
    type: 'worker-hydrated',
    cycle: workerData.cycle,
    threadId,
    username,
    version: VERSION,
    chunkPackets,
    loadedColumns,
    positionPackets,
    windowItemPackets,
    loginPackets,
    timings: {
      workerStartedAtMs: workerStarted,
      requireMs,
      createBotMs,
      hydrationAfterCreateMs: nowMs() - hydrationStarted,
      workerStartToHydratedMs: nowMs() - workerStarted
    },
    memory: finalMemory,
    peaks: {
      processMemoryUsageMax: peaks,
      workerIsolateUsedHeapSizeMax: peakWorkerUsedHeapSize,
      workerIsolateTotalHeapSizeMax: peakWorkerTotalHeapSize,
      note: 'processMemoryUsage/RSS is not claimed to be worker-only; worker isolate heap statistics are reported separately'
    }
  })
  // Deliberately remain alive with the real bot/world allocated until parent terminate().
} catch (error) {
  clearInterval(sampler)
  clearTimeout(watchdog)
  try { bot?.end('BenchmarkWorkerFailure') } catch {}
  try { client?.socket?.destroy() } catch {}
  parentPort.postMessage({
    type: 'worker-error',
    cycle: workerData.cycle,
    error: { name: error.name, message: error.message, stack: error.stack },
    timings: { workerStartToFailureMs: nowMs() - workerStarted }
  })
}
