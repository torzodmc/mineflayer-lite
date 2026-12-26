import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { ManifestCorruptionError } from '../core/errors.js'
import type { ProtocolState } from '../core/types.js'
import type { VirtualNmpClient } from '../tier2/virtual-nmp-client.js'
import {
  computeFlightDumpSha256,
  type FlightDumpFile,
  type FlightEntry,
} from './flight-recorder.js'

export interface FlightReplayOptions {
  readonly stopBeforeSeq?: string
  readonly onEntry?: (entry: FlightEntry) => void
}

export interface FlightReplayReport {
  readonly replayedPackets: number
  readonly stateTransitions: number
}

/**
 * Loads and verifies an `.mflite` gzipped flight archive.
 * Throws `ManifestCorruptionError` on any decompression, JSON, schema, or SHA-256 failure.
 */
export async function loadFlightDump(filePath: string): Promise<FlightDumpFile> {
  let rawGz: Buffer
  try {
    rawGz = await readFile(filePath)
  } catch (err) {
    throw new ManifestCorruptionError(`Failed to read flight dump '${filePath}'`, { cause: err })
  }

  let parsed: unknown
  try {
    const jsonText = gunzipSync(rawGz).toString('utf8')
    parsed = JSON.parse(jsonText)
  } catch (err) {
    throw new ManifestCorruptionError(`Failed to decompress/parse flight dump '${filePath}'`, { cause: err })
  }

  if (typeof parsed !== 'object' || parsed === null) {
    throw new ManifestCorruptionError('Flight dump root is not an object')
  }
  const obj = parsed as Record<string, unknown>
  if (obj.format !== 'mflite-flight-v1' || !Array.isArray(obj.entries) || typeof obj.sha256 !== 'string') {
    throw new ManifestCorruptionError('Flight dump missing required mflite-flight-v1 fields')
  }

  const { sha256, ...rest } = obj as unknown as FlightDumpFile
  const expected = computeFlightDumpSha256(rest)
  if (expected !== sha256) {
    throw new ManifestCorruptionError(
      `Flight dump SHA-256 mismatch: expected ${expected}, found ${sha256}`,
    )
  }
  return obj as unknown as FlightDumpFile
}

/**
 * Deterministically replays a captured `.mflite` flight dump into an isolated `VirtualNmpClient`
 * without opening any network socket.
 */
export function replayFlightIntoVirtualClient(
  dump: FlightDumpFile,
  client: VirtualNmpClient,
  opts: FlightReplayOptions = {},
): FlightReplayReport {
  let replayedPackets = 0
  let stateTransitions = 0
  const stopSeqBig = opts.stopBeforeSeq !== undefined ? BigInt(opts.stopBeforeSeq) : undefined

  for (const entry of dump.entries) {
    if (stopSeqBig !== undefined) {
      try {
        if (BigInt(entry.seq) >= stopSeqBig) break
      } catch {
        // ignore non-numeric seq
      }
    }

    opts.onEntry?.(entry)

    if (entry.dir === 'state' && entry.summary && typeof entry.summary.to === 'string') {
      const from = typeof entry.summary.from === 'string' ? (entry.summary.from as ProtocolState) : undefined
      const to = entry.summary.to as ProtocolState
      client.applyStateRecord(from, to)
      stateTransitions++
      continue
    }

    if (entry.dir === 's2c' && typeof entry.rawBase64 === 'string') {
      const rawBuf = Buffer.from(entry.rawBase64, 'base64')
      client.deliverPacketBody(entry.seq, entry.protocolState, rawBuf)
      client.finishPacket(entry.seq)
      replayedPackets++
    }
  }

  return { replayedPackets, stateTransitions }
}
