import { createHash } from 'node:crypto'
import { mkdir, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { redactSecrets } from '../core/errors.js'
import type { EpochId, ProtocolState, Seq } from '../core/types.js'
import type { Tier0Record } from '../tier0/lite-nmp-client.js'
import type { OutboundJournalEntry } from '../tier0/write-arbiter.js'

export type FlightTrigger = 'kick' | 'quarantine' | 'worker-crash' | 'disconnect' | (string & {})

export interface FlightRecorderOptions {
  readonly botId?: string
  readonly epoch?: EpochId
  readonly version?: string
  readonly protocolVersion?: number
  readonly maxEntries?: number
  readonly maxBytes?: number
  readonly windowMs?: number
  readonly dumpDir?: string
  readonly autoDumpOn?: readonly ('kick' | 'quarantine' | 'worker-crash' | 'disconnect')[]
  readonly onDumpWritten?: (filePath: string, dump: FlightDumpFile) => void
  readonly clock?: () => number
}

export interface FlightEntry {
  readonly tsMonoMs: number
  readonly tsWallMs: number
  readonly dir: 's2c' | 'c2s' | 'state' | 'lifecycle' | 'diagnostic'
  readonly seq: Seq
  readonly protocolState: ProtocolState
  readonly name: string
  readonly rawBase64?: string
  readonly summary?: Record<string, unknown>
}

export interface FlightDumpFile {
  readonly format: 'mflite-flight-v1'
  readonly botId: string
  readonly epoch: EpochId
  readonly version: string
  readonly protocolVersion: number
  readonly trigger: string
  readonly createdAtIso: string
  readonly droppedEntries: number
  readonly entries: readonly FlightEntry[]
  readonly sha256: string
}

interface StoredRingItem {
  readonly entry: FlightEntry
  readonly approxBytes: number
}

const SENSITIVE_KEY_RE = /(password|secret|privatekey|accesstoken|refreshtoken|authorization|cookie)/i

function sanitizeValue(val: unknown, depth = 0): unknown {
  if (depth > 6) return '[TRUNCATED]'
  if (val === null || val === undefined) return val
  if (typeof val === 'string') return redactSecrets(val)
  if (typeof val === 'bigint') return val.toString()
  if (typeof val === 'number' || typeof val === 'boolean') return val
  if (val instanceof Uint8Array) return `<bytes:${val.byteLength}>`
  if (Array.isArray(val)) return val.slice(0, 64).map((v) => sanitizeValue(v, depth + 1))
  if (typeof val === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = '[REDACTED]'
      } else {
        out[k] = sanitizeValue(v, depth + 1)
      }
    }
    return out
  }
  return redactSecrets(String(val))
}

function sanitizeSummary(summary?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!summary) return undefined
  return sanitizeValue(summary, 0) as Record<string, unknown>
}

export function computeFlightDumpSha256(dumpWithoutHash: Omit<FlightDumpFile, 'sha256'>): string {
  const canonical = JSON.stringify(dumpWithoutHash)
  return createHash('sha256').update(canonical, 'utf8').digest('hex')
}

/**
 * Bounded post-mortem ring-buffer flight recorder capturing S2C/C2S packets,
 * state transitions, lifecycle milestones, and sanitized diagnostics into atomic
 * SHA-256 verified gzipped `.mflite` archives.
 */
export class FlightRecorder {
  readonly botId: string
  readonly epoch: EpochId
  readonly version: string
  readonly protocolVersion: number
  readonly dumpDir?: string
  readonly autoDumpOn: ReadonlySet<string>

  private readonly maxEntries: number
  private readonly maxBytes: number
  private readonly windowMs?: number
  private readonly clock: () => number
  private readonly onDumpWritten?: (filePath: string, dump: FlightDumpFile) => void

  private ring: StoredRingItem[] = []
  private head = 0
  private currentBytes = 0
  private droppedEntries = 0
  private currentState: ProtocolState = 'login'
  private lastSeq: Seq = '0'
  private dumpCounter = 0
  private lastDumpPath?: string

  constructor(opts: FlightRecorderOptions = {}) {
    this.botId = opts.botId ?? 'unknown-bot'
    this.epoch = opts.epoch ?? 'unknown-epoch'
    this.version = opts.version ?? '1.21.4'
    this.protocolVersion = opts.protocolVersion ?? 769
    this.maxEntries = Math.max(1, opts.maxEntries ?? 4096)
    this.maxBytes = Math.max(256, opts.maxBytes ?? 2 * 1024 * 1024)
    this.windowMs = opts.windowMs
    this.dumpDir = opts.dumpDir
    this.autoDumpOn = new Set(opts.autoDumpOn ?? ['kick', 'quarantine', 'worker-crash'])
    this.onDumpWritten = opts.onDumpWritten
    this.clock = opts.clock ?? (() => performance.now())
  }

  get retainedBytes(): number {
    return this.currentBytes
  }

  get entryCount(): number {
    return this.ring.length - this.head
  }

  get lastWrittenDumpPath(): string | undefined {
    return this.lastDumpPath
  }

  recordInbound(rec: Tier0Record): void {
    const nowMono = this.clock()
    const nowWall = Date.now()
    if (rec.kind === 'STATE') {
      this.currentState = rec.to
      this.lastSeq = rec.seq
      this.push({
        tsMonoMs: nowMono,
        tsWallMs: nowWall,
        dir: 'state',
        seq: rec.seq,
        protocolState: rec.to,
        name: 'state_transition',
        summary: { from: rec.from ?? null, to: rec.to },
      })
      return
    }
    if (rec.kind === 'LIFECYCLE') {
      this.lastSeq = rec.seq
      this.push({
        tsMonoMs: nowMono,
        tsWallMs: nowWall,
        dir: 'lifecycle',
        seq: rec.seq,
        protocolState: this.currentState,
        name: rec.event,
      })
      return
    }
    if (rec.kind !== 'PACKET') return

    const f = rec.frame
    this.lastSeq = f.seq
    const protocolState: ProtocolState = f.phase
    const combinedLen = f.idBytes.byteLength + f.payload.byteLength
    let rawBase64: string | undefined
    if (combinedLen <= this.maxBytes) {
      const combined = Buffer.allocUnsafe(combinedLen)
      combined.set(f.idBytes, 0)
      combined.set(f.payload, f.idBytes.byteLength)
      rawBase64 = combined.toString('base64')
    }
    this.push(
      {
        tsMonoMs: f.observedMonoMs || nowMono,
        tsWallMs: f.observedWallMs || nowWall,
        dir: 's2c',
        seq: f.seq,
        protocolState,
        name: f.name,
        ...(rawBase64 !== undefined ? { rawBase64 } : {}),
        ...(rawBase64 === undefined ? { summary: { truncatedBytes: combinedLen } } : {}),
      },
      combinedLen,
    )
  }

  recordOutbound(entry: OutboundJournalEntry): void {
    const nowMono = this.clock()
    const nowWall = Date.now()
    const rawBytes = entry.rawBody?.byteLength ?? 0
    const rawBase64 =
      entry.rawBody && rawBytes <= this.maxBytes
        ? Buffer.from(entry.rawBody.buffer, entry.rawBody.byteOffset, entry.rawBody.byteLength).toString('base64')
        : undefined
    const summary = sanitizeSummary({
      ordinal: entry.ordinal.toString(),
      reserved: entry.reserved,
      owner: entry.owner.kind,
      ...(entry.recoverySummary ? { recoverySummary: entry.recoverySummary } : {}),
    })
    this.push(
      {
        tsMonoMs: entry.submittedMonoMs || nowMono,
        tsWallMs: nowWall,
        dir: 'c2s',
        seq: entry.afterIn,
        protocolState: entry.state,
        name: entry.name,
        ...(rawBase64 !== undefined ? { rawBase64 } : {}),
        ...(summary ? { summary } : {}),
      },
      rawBytes,
    )
  }

  recordDiagnostic(trigger: string, summary: Record<string, unknown>): void {
    this.push({
      tsMonoMs: this.clock(),
      tsWallMs: Date.now(),
      dir: 'diagnostic',
      seq: this.lastSeq,
      protocolState: this.currentState,
      name: redactSecrets(trigger),
      summary: sanitizeSummary(summary),
    })
  }

  exportDump(trigger: FlightTrigger): FlightDumpFile {
    const entries = this.ring.slice(this.head).map((item) => item.entry)
    const body: Omit<FlightDumpFile, 'sha256'> = {
      format: 'mflite-flight-v1',
      botId: this.botId,
      epoch: this.epoch,
      version: this.version,
      protocolVersion: this.protocolVersion,
      trigger: redactSecrets(trigger),
      createdAtIso: new Date().toISOString(),
      droppedEntries: this.droppedEntries,
      entries,
    }
    const sha256 = computeFlightDumpSha256(body)
    return { ...body, sha256 }
  }

  async writeDumpFile(trigger: FlightTrigger, targetPath?: string): Promise<string> {
    const dump = this.exportDump(trigger)
    const outPath =
      targetPath ??
      path.join(
        this.dumpDir ?? process.cwd(),
        `flight-${this.botId.replace(/[^a-zA-Z0-9_-]/g, '_')}-${trigger.replace(/[^a-zA-Z0-9_-]/g, '_')}-${++this.dumpCounter}.mflite`,
      )
    await mkdir(path.dirname(outPath), { recursive: true })
    const compressed = gzipSync(Buffer.from(JSON.stringify(dump), 'utf8'))
    const tmpPath = `${outPath}.tmp.${process.pid}.${Date.now()}`
    await writeFile(tmpPath, compressed)
    await rename(tmpPath, outPath)
    this.lastDumpPath = outPath
    try {
      this.onDumpWritten?.(outPath, dump)
    } catch {
      // isolate callback
    }
    return outPath
  }

  private push(entry: FlightEntry, rawByteHint = 0): void {
    const summaryBytes = entry.summary ? Buffer.byteLength(JSON.stringify(entry.summary), 'utf8') : 0
    const payloadBytes = rawByteHint > 0 ? rawByteHint : entry.rawBase64 ? Math.ceil((entry.rawBase64.length * 3) / 4) : 0
    const entryBytes = Math.max(16, payloadBytes + summaryBytes)

    // Never allow a single entry to exceed hard maxBytes cap
    let storedEntry = entry
    let storedBytes = entryBytes
    if (storedBytes > this.maxBytes) {
      storedEntry = {
        tsMonoMs: entry.tsMonoMs,
        tsWallMs: entry.tsWallMs,
        dir: entry.dir,
        seq: entry.seq,
        protocolState: entry.protocolState,
        name: entry.name,
        summary: { omittedBytes: storedBytes },
      }
      storedBytes = Math.min(this.maxBytes, 64)
    }

    this.ring.push({ entry: storedEntry, approxBytes: storedBytes })
    this.currentBytes += storedBytes

    // Evict oldest entries by windowMs, maxEntries, and maxBytes
    const nowMono = entry.tsMonoMs
    while (this.head < this.ring.length) {
      const count = this.ring.length - this.head
      const oldest = this.ring[this.head]!
      const expired = this.windowMs !== undefined && nowMono - oldest.entry.tsMonoMs > this.windowMs
      const overCount = count > this.maxEntries
      const overBytes = this.currentBytes > this.maxBytes && count > 1
      if (!expired && !overCount && !overBytes) break
      this.currentBytes = Math.max(0, this.currentBytes - oldest.approxBytes)
      this.head++
      this.droppedEntries++
    }

    // Periodic O(1) amortized compaction
    if (this.head > 1024 && this.head * 2 >= this.ring.length) {
      this.ring = this.ring.slice(this.head)
      this.head = 0
    }
  }
}
