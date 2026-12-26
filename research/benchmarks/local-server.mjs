import { probeRequire, VERSION, CHUNK_COUNT, stabilizedMemory, packageEnvironment, sha256, nowMs, sleep } from './common.mjs'

const mc = probeRequire('minecraft-protocol')
const mcData = probeRequire('minecraft-data')(VERSION)
const Chunk = probeRequire('prismarine-chunk')(VERSION)
const Item = probeRequire('prismarine-item')(VERSION)

const serverErrors = []
const server = mc.createServer({
  host: '127.0.0.1',
  port: 0,
  version: VERSION,
  'online-mode': false,
  'max-players': 100,
  kickTimeout: 30000,
  hideErrors: true,
  errorHandler: (client, error) => {
    serverErrors.push({ atMs: nowMs(), username: client.username, message: error?.message || String(error), stack: error?.stack })
    try { client.end('BenchmarkServerError') } catch {}
  }
})

server.on('error', error => {
  serverErrors.push({ atMs: nowMs(), message: error.message, stack: error.stack })
  try { process.send?.({ type: 'server-error', error: { message: error.message, stack: error.stack } }) } catch {}
})

function makeFixtures () {
  const started = nowMs()
  const chunk = new Chunk({ minY: -64, worldHeight: 384 })
  const stone = mcData.blocksByName.stone.defaultState
  const dirt = mcData.blocksByName.dirt.defaultState
  const grass = mcData.blocksByName.grass_block.defaultState
  for (let x = 0; x < 16; x++) {
    for (let z = 0; z < 16; z++) {
      for (let y = -64; y <= -56; y++) chunk.setBlockStateId({ x, y, z }, stone)
      for (let y = -55; y <= -54; y++) chunk.setBlockStateId({ x, y, z }, dirt)
      chunk.setBlockStateId({ x, y: -53, z }, grass)
      // One valid 2048-byte light array per column; dumpLight constructs masks.
      chunk.setSkyLight({ x, y: 64, z }, 15)
    }
  }
  const chunkData = chunk.dump()
  const light = chunk.dumpLight()
  const chunkBodies = []
  const chunkParams = []
  for (let index = 0; index < CHUNK_COUNT; index++) {
    const params = {
      x: index % 7,
      z: Math.floor(index / 7),
      heightmaps: { type: 'compound', name: '', value: {} },
      chunkData,
      blockEntities: [],
      skyLightMask: light.skyLightMask,
      blockLightMask: light.blockLightMask,
      emptySkyLightMask: light.emptySkyLightMask,
      emptyBlockLightMask: light.emptyBlockLightMask,
      skyLight: light.skyLight,
      blockLight: light.blockLight
    }
    chunkParams.push(params)
    chunkBodies.push(server.serializer.createPacketBuffer({ name: 'map_chunk', params }))
  }

  const items = Array.from({ length: 46 }, () => Item.toNotch(null))
  items[36] = Item.toNotch(new Item(mcData.itemsByName.stone.id, 64))
  items[37] = Item.toNotch(new Item(mcData.itemsByName.dirt.id, 32))
  items[45] = Item.toNotch(new Item(mcData.itemsByName.shield.id, 1))
  const windowItemsBody = server.serializer.createPacketBuffer({
    name: 'window_items',
    params: { windowId: 0, stateId: 1, items, carriedItem: Item.toNotch(null) }
  })
  const positionBody = server.serializer.createPacketBuffer({
    name: 'position',
    params: { x: 8, y: -52, z: 8, yaw: 0, pitch: 0, flags: 0, teleportId: 1 }
  })
  return {
    fixtureGenerationMs: nowMs() - started,
    chunkDataBytes: chunkData.length,
    chunkBodies,
    chunkParams,
    chunkHashes: chunkBodies.map(sha256),
    chunkBodyBytes: chunkBodies.map(buffer => buffer.length),
    windowItemsBody,
    positionBody
  }
}

const fixtures = makeFixtures()
let joins = 0
let disconnects = 0
server.on('playerJoin', client => {
  joins++
  client.write('login', {
    ...mcData.loginPacket,
    entityId: client.id,
    isHardcore: false,
    gameMode: 0,
    previousGameMode: -1,
    maxPlayers: server.maxPlayers,
    viewDistance: 10,
    simulationDistance: 10,
    reducedDebugInfo: false,
    enableRespawnScreen: true,
    isDebug: false,
    isFlat: false
  })
  client.writeRaw(fixtures.positionBody)
  client.writeRaw(fixtures.windowItemsBody)
  for (const body of fixtures.chunkBodies) client.writeRaw(body)
  client.once('end', () => { disconnects++ })
})

let closing = false
async function closeServer () {
  if (closing) return
  closing = true
  for (const client of Object.values(server.clients)) {
    try { client.end('BenchmarkComplete') } catch {}
    try { client.socket.destroy() } catch {}
  }
  await sleep(50)
  await new Promise(resolve => {
    if (!server.socketServer?.listening) return resolve()
    server.socketServer.close(() => resolve())
    setTimeout(resolve, 2000).unref()
  })
  process.send?.({ type: 'closed', joins, disconnects, serverErrors })
  // Allow the IPC message to flush without leaving a listening server behind.
  setTimeout(() => process.exit(0), 20)
}

process.on('message', async message => {
  if (message?.type === 'sample') {
    const memory = await stabilizedMemory('server-final', { cycles: 5, intervalMs: 75 })
    process.send?.({ type: 'server-sample', joins, disconnects, memory, serverErrors })
  } else if (message?.type === 'close') {
    await closeServer()
  }
})

process.on('disconnect', () => { closeServer() })

await new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(new Error('Local server listen timeout')), 10000)
  server.once('listening', () => { clearTimeout(timeout); resolve() })
  server.once('error', error => { clearTimeout(timeout); reject(error) })
})

process.send?.({
  type: 'ready',
  environment: packageEnvironment(),
  version: VERSION,
  port: server.socketServer.address().port,
  chunkCount: CHUNK_COUNT,
  chunkDataBytes: fixtures.chunkDataBytes,
  chunkHashes: fixtures.chunkHashes,
  chunkBodyBytes: fixtures.chunkBodyBytes,
  fixtureGenerationMs: fixtures.fixtureGenerationMs,
  serverPid: process.pid
})
