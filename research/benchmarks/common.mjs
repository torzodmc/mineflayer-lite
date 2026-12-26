import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'
import fs from 'node:fs'

export const BENCH_DIR = path.dirname(fileURLToPath(import.meta.url))
export const PROBE_ROOT = path.resolve(BENCH_DIR, '..', '_probe')
export const probeRequire = createRequire(path.join(PROBE_ROOT, 'package.json'))
export const VERSION = '1.20.4'
export const CHUNK_COUNT = 49
export const METRICS = ['rss', 'heapUsed', 'heapTotal', 'external', 'arrayBuffers']

export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
export const nowMs = () => Number(process.hrtime.bigint()) / 1e6
export const sha256 = buffer => crypto.createHash('sha256').update(buffer).digest('hex')

export function memorySample (label = '') {
  const usage = process.memoryUsage()
  const sample = { label, atMs: nowMs() }
  for (const key of METRICS) sample[key] = usage[key]
  return sample
}

function median (values) {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

/** Run real global.gc(), retain every raw sample, and use the median of the last three. */
export async function stabilizedMemory (label, { cycles = 5, intervalMs = 75 } = {}) {
  if (typeof global.gc !== 'function') throw new Error('global.gc is unavailable; run Node with --expose-gc')
  const started = nowMs()
  const samples = []
  for (let i = 0; i < cycles; i++) {
    global.gc()
    await sleep(intervalMs)
    samples.push(memorySample(`${label}:gc-${i + 1}`))
  }
  const tail = samples.slice(-3)
  const stable = { label, aggregation: 'component-wise median of final 3 post-gc samples' }
  for (const key of METRICS) stable[key] = median(tail.map(sample => sample[key]))
  return { label, stable, samples, elapsedMs: nowMs() - started }
}

export function deltaMemory (later, earlier) {
  const delta = {}
  for (const key of METRICS) delta[key] = later[key] - earlier[key]
  return delta
}

export function packageEnvironment () {
  const readManifest = name => {
    const manifest = path.join(PROBE_ROOT, 'node_modules', name, 'package.json')
    return JSON.parse(fs.readFileSync(manifest, 'utf8')).version
  }
  const names = ['minecraft-protocol', 'mineflayer', 'minecraft-data', 'prismarine-auth', 'prismarine-chunk', 'prismarine-world', 'protodef', 'socks', 'proxy-agent', 'socks-proxy-agent']
  const packages = Object.fromEntries(names.map(name => [name, readManifest(name)]))
  return {
    capturedAt: new Date().toISOString(),
    node: process.version,
    execPath: process.execPath,
    execArgv: [...process.execArgv],
    platform: process.platform,
    arch: process.arch,
    osType: os.type(),
    osRelease: os.release(),
    cpuModel: os.cpus()[0]?.model,
    logicalCPUs: os.cpus().length,
    totalMemoryBytes: os.totalmem(),
    freeMemoryBytes: os.freemem(),
    pid: process.pid,
    cwd: process.cwd(),
    packages
  }
}

export function mapChunkPacketId (mcData) {
  const packet = mcData.protocol.play.toClient.types.packet
  const fields = packet[1]
  const nameField = fields.find(field => field.name === 'name')
  const mappings = nameField.type[1].mappings
  const entry = Object.entries(mappings).find(([, name]) => name === 'map_chunk')
  if (!entry) throw new Error('map_chunk packet id not found')
  return Number(entry[0])
}

/** Decode only the packet-ID VarInt; this does not invoke ProtoDef packet parsing. */
export function readVarInt (buffer) {
  let value = 0
  let size = 0
  let byte
  do {
    if (size >= buffer.length || size >= 5) throw new Error('Invalid or truncated packet-ID VarInt')
    byte = buffer[size]
    value |= (byte & 0x7f) << (7 * size)
    size++
  } while ((byte & 0x80) !== 0)
  return { value: value >>> 0, size }
}

export function waitForIpc (processLike, predicate, description, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    let timer
    const onMessage = message => {
      let matches = false
      try { matches = predicate(message) } catch (error) { cleanup(); reject(error); return }
      if (!matches) return
      cleanup()
      resolve(message)
    }
    const onExit = (code, signal) => {
      cleanup()
      reject(new Error(`${description}: process exited before message (code=${code}, signal=${signal})`))
    }
    const cleanup = () => {
      clearTimeout(timer)
      processLike.off('message', onMessage)
      processLike.off('exit', onExit)
    }
    timer = setTimeout(() => {
      cleanup()
      reject(new Error(`${description}: timed out after ${timeoutMs}ms`))
    }, timeoutMs)
    processLike.on('message', onMessage)
    processLike.on('exit', onExit)
  })
}

export function jsonReplacer (key, value) {
  if (typeof value === 'bigint') return `${value}n`
  if (Buffer.isBuffer(value)) return { type: 'Buffer', length: value.length, sha256: sha256(value) }
  return value
}
