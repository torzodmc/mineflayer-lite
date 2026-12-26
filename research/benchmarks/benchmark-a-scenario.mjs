import { probeRequire, VERSION, CHUNK_COUNT, stabilizedMemory, deltaMemory, packageEnvironment, mapChunkPacketId, readVarInt, sha256, waitForIpc, nowMs, sleep } from './common.mjs'

const startedAt = nowMs()
const environment = packageEnvironment()
const init = await waitForIpc(process, message => message?.type === 'init', 'scenario init', 10000)
const { scenario, count = 0, port, fixture } = init
const connected = count > 0
const retained = []
const connections = []
let watchdog = setTimeout(() => {
  console.error(`FATAL scenario watchdog: ${scenario} exceeded 240000ms`)
  process.exit(70)
}, 240000)

function installZeroParseShim (client, mapChunkId, stats) {
  const patchCurrentDeserializer = () => {
    const deserializer = client.deserializer
    if (!deserializer || deserializer.__benchmarkZeroParsePatched) return
    const originalParsePacketBuffer = deserializer.parsePacketBuffer
    Object.defineProperty(deserializer, '__benchmarkZeroParsePatched', { value: true })
    // Benchmark-only private-method instrumentation. FullPacketParser._transform
    // calls this method dynamically; returning here prevents ProtoDef parsing.
    deserializer.parsePacketBuffer = function (buffer) {
      if (client.state === 'play') {
        const { value: packetId } = readVarInt(buffer)
        if (packetId === mapChunkId) {
          stats.zeroParseBypasses++
          const raw = Buffer.from(buffer)
          return {
            data: { name: 'map_chunk', params: { __benchmarkRawPacket: raw } },
            metadata: { size: buffer.length, benchmarkZeroParse: true },
            buffer: raw,
            fullBuffer: raw
          }
        }
      }
      stats.normalParserCalls++
      return originalParsePacketBuffer.call(this, buffer)
    }
  }
  client.on('state', patchCurrentDeserializer)
  patchCurrentDeserializer()
}

async function connectOne (index, mc, mineflayer, mcData) {
  const loadStarted = nowMs()
  // The default baseline deliberately has no packet/buffer retention arrays.
  // Only the original parsed-retention and zero-raw scenarios allocate them.
  const parsedPackets = scenario === 'nmp-parsed-default' ? null : []
  const rawPackets = scenario === 'nmp-parsed-default' ? null : []
  const hashes = []
  const seen = { login: 0, position: 0, window_items: 0 }
  const errors = []
  const zeroStats = { zeroParseBypasses: 0, normalParserCalls: 0 }
  let resolveLoaded
  let rejectLoaded
  const loaded = new Promise((resolve, reject) => { resolveLoaded = resolve; rejectLoaded = reject })
  const username = `${scenario === 'mineflayer' ? 'm' : scenario === 'nmp-zero' ? 'z' : 'n'}${process.pid.toString(36)}x${index}`
  const options = {
    host: '127.0.0.1',
    port,
    username,
    version: VERSION,
    auth: 'offline',
    checkTimeoutInterval: 60000,
    logErrors: false,
    hideErrors: false
  }
  const bot = scenario === 'mineflayer' ? mineflayer.createBot(options) : null
  const client = bot ? bot._client : mc.createClient(options)
  if (scenario === 'nmp-zero') installZeroParseShim(client, mapChunkPacketId(mcData), zeroStats)

  let settled = false
  const fail = error => {
    if (settled) return
    settled = true
    rejectLoaded(error instanceof Error ? error : new Error(String(error)))
  }
  const timeout = setTimeout(() => fail(new Error(`Client ${username} failed to receive/apply ${CHUNK_COUNT} chunks within 45000ms`)), 45000)
  client.on('error', error => {
    errors.push({ message: error.message, stack: error.stack })
    fail(error)
  })
  client.on('end', reason => {
    if (!settled) fail(new Error(`Client ${username} ended before hydration: ${reason}`))
  })
  client.on('packet', (data, metadata, buffer) => {
    if (Object.hasOwn(seen, metadata.name)) seen[metadata.name]++
    if (metadata.name !== 'map_chunk') return
    try {
      const index = hashes.length
      if (index >= CHUNK_COUNT) throw new Error(`Received extra map_chunk ${index + 1}`)
      const hash = sha256(buffer)
      if (hash !== fixture.chunkHashes[index]) {
        throw new Error(`Chunk ${index} raw SHA-256 mismatch: received ${hash}, expected ${fixture.chunkHashes[index]}`)
      }
      if (buffer.length !== fixture.chunkBodyBytes[index]) {
        throw new Error(`Chunk ${index} raw length mismatch: ${buffer.length} != ${fixture.chunkBodyBytes[index]}`)
      }
      hashes.push(hash)
      if (scenario === 'nmp-zero') {
        if (!metadata.benchmarkZeroParse || !Buffer.isBuffer(data.__benchmarkRawPacket)) {
          throw new Error('Zero-parse shim did not produce its raw-only sentinel')
        }
        if (Object.keys(data).length !== 1) throw new Error(`Zero-parse params unexpectedly had fields: ${Object.keys(data)}`)
        rawPackets.push(data.__benchmarkRawPacket)
      } else if (scenario === 'nmp-parsed' || scenario === 'nmp-parsed-default') {
        if (!Buffer.isBuffer(data.chunkData) || data.x !== (index % 7) || data.z !== Math.floor(index / 7)) {
          throw new Error(`Full parser produced invalid chunk fields at index ${index}`)
        }
        if (scenario === 'nmp-parsed') {
          // Original ablation only: deliberately retain every parsed params object.
          parsedPackets.push(data)
        }
        // nmp-parsed-default: data and buffer go out of scope after this callback.
        // Only the SHA-256 string and scalar verification state are retained.
      }
      if (hashes.length === CHUNK_COUNT) resolveLoaded()
    } catch (error) { fail(error) }
  })

  await loaded
  settled = true
  clearTimeout(timeout)
  if (bot) {
    const worldDeadline = nowMs() + 10000
    while (nowMs() < worldDeadline) {
      let loadedColumns = 0
      for (let i = 0; i < CHUNK_COUNT; i++) if (bot.world?.getColumn(i % 7, Math.floor(i / 7))) loadedColumns++
      if (loadedColumns === CHUNK_COUNT) break
      await sleep(10)
    }
  }
  let loadedColumns = null
  if (bot) {
    loadedColumns = 0
    for (let i = 0; i < CHUNK_COUNT; i++) if (bot.world?.getColumn(i % 7, Math.floor(i / 7))) loadedColumns++
    if (loadedColumns !== CHUNK_COUNT) throw new Error(`Mineflayer hydrated ${loadedColumns}/${CHUNK_COUNT} columns`)
    if (!bot.inventory?.slots?.[36] || bot.inventory.slots[36].name !== 'stone') throw new Error('Mineflayer window_items was not applied to inventory slot 36')
  }
  if (errors.length) throw new Error(`Client errors: ${JSON.stringify(errors)}`)
  for (const [name, occurrences] of Object.entries(seen)) {
    if (occurrences !== 1) throw new Error(`${username} saw ${name} ${occurrences} times, expected once`)
  }
  if (scenario === 'nmp-zero' && (zeroStats.zeroParseBypasses !== CHUNK_COUNT || rawPackets.length !== CHUNK_COUNT)) {
    throw new Error(`Zero-parse validation failed: ${JSON.stringify(zeroStats)}, retained=${rawPackets.length}`)
  }
  if (scenario === 'nmp-parsed' && parsedPackets.length !== CHUNK_COUNT) throw new Error('Parsed retention count mismatch')
  if (scenario === 'nmp-parsed-default' && (parsedPackets !== null || rawPackets !== null)) {
    throw new Error('Default NMP scenario unexpectedly allocated a parsed-packet or raw-chunk retention array')
  }

  const connection = { bot, client, parsedPackets, rawPackets, hashes, zeroStats }
  connections.push(connection)
  retained.push(connection)
  return {
    index: index + 1,
    username,
    loadMs: nowMs() - loadStarted,
    loadedColumns,
    parsedPacketsRetained: parsedPackets?.length ?? 0,
    rawPacketsRetained: rawPackets?.length ?? 0,
    rawBytesRetained: rawPackets?.reduce((sum, buffer) => sum + buffer.length, 0) ?? 0,
    rawHashesVerified: hashes.length,
    seen,
    zeroStats
  }
}

async function cleanupConnections () {
  const endWaiters = connections.map(({ client }) => new Promise(resolve => {
    if (client.ended) return resolve()
    client.once('end', resolve)
    setTimeout(resolve, 1500)
  }))
  for (const { bot, client } of connections) {
    try { bot ? bot.end('BenchmarkComplete') : client.end('BenchmarkComplete') } catch {}
  }
  await Promise.race([Promise.all(endWaiters), sleep(1800)])
  for (const { client } of connections) {
    try { client.socket?.destroy() } catch {}
    try { client.removeAllListeners() } catch {}
  }
  await sleep(100)
}

async function run () {
  const result = {
    type: 'scenario-result',
    status: 'pass',
    scenario,
    count,
    version: connected ? VERSION : null,
    chunkCountPerClient: connected ? CHUNK_COUNT : 0,
    environment,
    startedAt: new Date().toISOString(),
    methodology: {
      processIsolation: 'one client scenario process; connected scenarios also have one separate mc.createServer process',
      memory: 'process.memoryUsage after global.gc; all samples retained; stable value is component-wise median of final three samples',
      rawValidation: 'every map_chunk post-decompression packet body matched the server serializer SHA-256 and byte length in TCP order',
      retention: scenario === 'nmp-parsed'
        ? 'all 49 parsed map_chunk params objects retained per client'
        : scenario === 'nmp-parsed-default'
          ? 'ordinary full ProtoDef parsing; no parsed-packet array and no raw-chunk Buffer array; only 49 SHA-256 strings and scalar verification state retained per client'
          : scenario === 'nmp-zero'
            ? 'only raw packet-body Buffer copies retained per client; no map_chunk ProtoDef result created'
            : scenario === 'mineflayer'
              ? 'stock Mineflayer world/plugin state retained; packet objects not separately retained by benchmark'
              : 'no connected-client workload'
    }
  }

  if (!connected) {
    result.baseline = await stabilizedMemory('before-require', { cycles: 5, intervalMs: 75 })
    const requireStarted = nowMs()
    if (scenario === 'require-nmp') probeRequire('minecraft-protocol')
    if (scenario === 'require-mineflayer') probeRequire('mineflayer')
    if (scenario === 'empty-node') await sleep(200)
    result.workloadMs = nowMs() - requireStarted
    result.final = await stabilizedMemory('after-workload', { cycles: 5, intervalMs: 75 })
    result.deltaFromBaseline = deltaMemory(result.final.stable, result.baseline.stable)
  } else {
    const mc = probeRequire('minecraft-protocol')
    const mineflayer = scenario === 'mineflayer' ? probeRequire('mineflayer') : null
    const mcData = probeRequire('minecraft-data')(VERSION)
    result.baseline = await stabilizedMemory('modules-loaded-before-clients', { cycles: 5, intervalMs: 75 })
    result.perClient = []
    let previous = result.baseline.stable
    for (let index = 0; index < count; index++) {
      const clientResult = await connectOne(index, mc, mineflayer, mcData)
      const memory = await stabilizedMemory(`after-client-${index + 1}`, { cycles: 4, intervalMs: 50 })
      clientResult.memory = memory
      clientResult.deltaFromPrevious = deltaMemory(memory.stable, previous)
      clientResult.deltaFromBaseline = deltaMemory(memory.stable, result.baseline.stable)
      clientResult.cumulativeElapsedMs = nowMs() - startedAt
      result.perClient.push(clientResult)
      previous = memory.stable
    }
    result.final = result.perClient.at(-1).memory
    result.deltaFromBaseline = deltaMemory(result.final.stable, result.baseline.stable)
    result.averageProcessDeltaPerClient = Object.fromEntries(Object.entries(result.deltaFromBaseline).map(([key, value]) => [key, value / count]))
    result.totalConnectedLoadMs = result.perClient.reduce((sum, client) => sum + client.loadMs, 0)
    await cleanupConnections()
    result.cleanup = { clientsEndedAndSocketsDestroyed: true, note: 'client.end awaited up to 1.8s, then socket.destroy as guarded fallback' }
  }
  result.totalScenarioMs = nowMs() - startedAt
  result.completedAt = new Date().toISOString()
  return result
}

try {
  const result = await run()
  clearTimeout(watchdog)
  process.send?.(result, () => process.exit(0))
} catch (error) {
  clearTimeout(watchdog)
  try { await cleanupConnections() } catch {}
  const failure = {
    type: 'scenario-result',
    status: 'failed',
    scenario,
    count,
    environment,
    error: { name: error.name, message: error.message, stack: error.stack },
    totalScenarioMs: nowMs() - startedAt
  }
  process.send?.(failure, () => process.exit(1))
  setTimeout(() => process.exit(1), 1000).unref()
}
