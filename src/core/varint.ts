import { PayloadBudgetError } from './errors.js'
import { getProtocolCapabilities } from './version-matrix.js'

export interface DecodedVarInt {
  readonly value: number
  readonly size: number
}

/**
 * Reads an unsigned Minecraft VarInt (1..5 bytes). Rejects >5-byte continuation bombs and truncated buffers.
 */
export function readUnsignedVarInt(buf: Uint8Array, offset = 0): DecodedVarInt {
  let value = 0
  let position = 0
  let idx = offset

  while (true) {
    if (idx >= buf.byteLength) {
      throw new PayloadBudgetError(`Truncated VarInt at offset ${offset} (length ${buf.byteLength})`)
    }
    const currentByte = buf[idx++]!
    value |= (currentByte & 0x7f) << position
    if ((currentByte & 0x80) === 0) {
      return { value: value >>> 0, size: idx - offset }
    }
    position += 7
    if (position >= 35) {
      throw new PayloadBudgetError(`VarInt exceeds 5-byte maximum at offset ${offset}`)
    }
  }
}

/**
 * Reads a signed 32-bit Minecraft VarInt (two's complement).
 */
export function readSignedVarInt(buf: Uint8Array, offset = 0): DecodedVarInt {
  const { value, size } = readUnsignedVarInt(buf, offset)
  return { value: value | 0, size }
}

/**
 * Encodes a 32-bit integer as a Minecraft VarInt (1..5 bytes).
 */
export function writeVarInt(input: number): Uint8Array {
  let value = input >>> 0
  const bytes: number[] = []
  while (true) {
    if ((value & ~0x7f) === 0) {
      bytes.push(value)
      return new Uint8Array(bytes)
    }
    bytes.push((value & 0x7f) | 0x80)
    value >>>= 7
  }
}

function readInt32BE(buf: Uint8Array, offset: number): number {
  if (offset + 4 > buf.byteLength) {
    throw new PayloadBudgetError(`Truncated Int32BE at offset ${offset} (length ${buf.byteLength})`)
  }
  const view = new DataView(buf.buffer, buf.byteOffset + offset, 4)
  return view.getInt32(0, false)
}

/**
 * Extracts (x, z) from map_chunk payload (bytes immediately after packet-ID VarInt).
 * Layout: x: i32, z: i32 across all audited versions.
 */
export function readMapChunkCoords(bodyAfterId: Uint8Array): { x: number; z: number } {
  return {
    x: readInt32BE(bodyAfterId, 0),
    z: readInt32BE(bodyAfterId, 4),
  }
}

/**
 * Extracts (x, z) from unload_chunk payload (bytes immediately after packet-ID VarInt).
 * CRITICAL VERSION CUTOFF (research/03 §C):
 * - Pre-1.20.2: x: i32, z: i32
 * - 1.20.2+:    z: i32, x: i32 (ChunkPos long packed as z first, x second in minecraft-data!)
 */
export function readUnloadChunkCoords(bodyAfterId: Uint8Array, version: string): { x: number; z: number } {
  const caps = getProtocolCapabilities(version)
  const first = readInt32BE(bodyAfterId, 0)
  const second = readInt32BE(bodyAfterId, 4)
  return caps.unloadChunkIsZX ? { x: second, z: first } : { x: first, z: second }
}

/**
 * Extracts (x, z) from update_light payload (bytes immediately after packet-ID VarInt).
 * Layout: chunkX: varint, chunkZ: varint (NOT Int32BE).
 */
export function readUpdateLightCoords(bodyAfterId: Uint8Array): { x: number; z: number } {
  const first = readSignedVarInt(bodyAfterId, 0)
  const second = readSignedVarInt(bodyAfterId, first.size)
  return { x: first.value, z: second.value }
}

/**
 * Extracts leading VarInt entity ID from entity_metadata / spawn_entity / rel_entity_move / etc.
 */
export function readLeadingVarIntEntityId(bodyAfterId: Uint8Array): number {
  return readSignedVarInt(bodyAfterId, 0).value
}
