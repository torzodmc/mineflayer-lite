import { MissingHashAdapterError } from '../core/errors.js'
import { getProtocolCapabilities } from '../core/version-matrix.js'
import { getNativeAccelerator } from '../native/accelerator.js'
import type { ComponentView } from './component-parser.js'
import { buildComplexHashOpsCodecRegistry } from './hashed-slot-codecs.js'

export interface LiteItemStack {
  readonly itemId: number
  readonly itemCount: number
  readonly nbtData?: unknown
  readonly components?: readonly unknown[]
  readonly removeComponents?: readonly unknown[]
  readonly display?: ComponentView
}

export interface SlotHashAdapter {
  readonly version: string
  readonly verifiedComponentHashing: boolean
  toWireClickSlot(slot: LiteItemStack | null): unknown
}

/**
 * Computes Castagnoli CRC32C as an unsigned 32-bit integer (delegating to optional native accelerator or pure-JS fallback).
 * Standard check vector: crc32cUnsigned(Buffer.from('123456789')) === 0xE3069283.
 */
export function crc32cUnsigned(bytes: Uint8Array): number {
  return getNativeAccelerator().crc32cUnsigned(bytes)
}

/**
 * Computes Castagnoli CRC32C as a signed 32-bit integer (matching Minecraft `HashedSlot` `i32` hash field).
 */
export function crc32cSignedInt32(bytes: Uint8Array): number {
  return crc32cUnsigned(bytes) | 0
}

/**
 * Mojang `net.minecraft.util.HashOps` structural tag markers (`1.21.5+`, Guava CRC32C little-endian encoding).
 */
export const HASH_OPS_TAGS = Object.freeze({
  EMPTY: 1,
  MAP_START: 2,
  MAP_END: 3,
  LIST_START: 4,
  LIST_END: 5,
  BYTE: 6,
  SHORT: 7,
  INT: 8,
  LONG: 9,
  FLOAT: 10,
  DOUBLE: 11,
  STRING: 12,
  BOOLEAN: 13,
  BYTE_ARRAY_START: 14,
  BYTE_ARRAY_END: 15,
  INT_ARRAY_START: 16,
  INT_ARRAY_END: 17,
  LONG_ARRAY_START: 18,
  LONG_ARRAY_END: 19,
} as const)

export type HashOpsValue =
  | { readonly tag: 'empty' }
  | { readonly tag: 'boolean'; readonly value: boolean }
  | { readonly tag: 'byte'; readonly value: number }
  | { readonly tag: 'short'; readonly value: number }
  | { readonly tag: 'int'; readonly value: number }
  | { readonly tag: 'long'; readonly value: bigint }
  | { readonly tag: 'float'; readonly value: number }
  | { readonly tag: 'double'; readonly value: number }
  | { readonly tag: 'string'; readonly value: string }
  | { readonly tag: 'byte_array'; readonly value: Int8Array | Uint8Array }
  | { readonly tag: 'int_array'; readonly value: Int32Array | readonly number[] }
  | { readonly tag: 'long_array'; readonly value: readonly bigint[] }
  | { readonly tag: 'list'; readonly value: readonly HashOpsValue[] }
  | { readonly tag: 'map'; readonly value: ReadonlyArray<readonly [HashOpsValue, HashOpsValue]> }

function hashToLeBytes(hashUnsigned: number): Uint8Array {
  const b = new Uint8Array(4)
  const dv = new DataView(b.buffer)
  dv.setUint32(0, hashUnsigned >>> 0, true)
  return b
}

function compareUnsignedBytes(a: Uint8Array, b: Uint8Array): number {
  const len = Math.min(a.byteLength, b.byteLength)
  for (let i = 0; i < len; i++) {
    if (a[i]! !== b[i]!) return a[i]! - b[i]!
  }
  return a.byteLength - b.byteLength
}

/**
 * Encodes a canonical `HashOpsValue` using Guava's little-endian primitive layout and computes
 * its deterministic Mojang `HashOps` CRC32C hash (`i32`).
 */
export function hashOpsCrc32c(node: HashOpsValue): number {
  switch (node.tag) {
    case 'empty':
      return crc32cSignedInt32(new Uint8Array([HASH_OPS_TAGS.EMPTY]))
    case 'boolean':
      return crc32cSignedInt32(new Uint8Array([HASH_OPS_TAGS.BOOLEAN, node.value ? 1 : 0]))
    case 'byte': {
      const b = new Uint8Array(2)
      b[0] = HASH_OPS_TAGS.BYTE
      b[1] = node.value & 0xff
      return crc32cSignedInt32(b)
    }
    case 'short': {
      const b = new Uint8Array(3)
      b[0] = HASH_OPS_TAGS.SHORT
      new DataView(b.buffer).setInt16(1, node.value, true)
      return crc32cSignedInt32(b)
    }
    case 'int': {
      const b = new Uint8Array(5)
      b[0] = HASH_OPS_TAGS.INT
      new DataView(b.buffer).setInt32(1, node.value, true)
      return crc32cSignedInt32(b)
    }
    case 'long': {
      const b = new Uint8Array(9)
      b[0] = HASH_OPS_TAGS.LONG
      new DataView(b.buffer).setBigInt64(1, node.value, true)
      return crc32cSignedInt32(b)
    }
    case 'float': {
      const b = new Uint8Array(5)
      b[0] = HASH_OPS_TAGS.FLOAT
      new DataView(b.buffer).setFloat32(1, node.value, true)
      return crc32cSignedInt32(b)
    }
    case 'double': {
      const b = new Uint8Array(9)
      b[0] = HASH_OPS_TAGS.DOUBLE
      new DataView(b.buffer).setFloat64(1, node.value, true)
      return crc32cSignedInt32(b)
    }
    case 'string': {
      // Guava Hasher.putInt(len) + putUnencodedChars(str): little-endian UTF-16 code units
      const len = node.value.length
      const b = new Uint8Array(1 + 4 + len * 2)
      const dv = new DataView(b.buffer)
      b[0] = HASH_OPS_TAGS.STRING
      dv.setInt32(1, len, true)
      for (let i = 0; i < len; i++) {
        dv.setUint16(5 + i * 2, node.value.charCodeAt(i), true)
      }
      return crc32cSignedInt32(b)
    }
    case 'byte_array': {
      const b = new Uint8Array(2 + node.value.byteLength)
      b[0] = HASH_OPS_TAGS.BYTE_ARRAY_START
      b.set(new Uint8Array(node.value.buffer, node.value.byteOffset, node.value.byteLength), 1)
      b[b.byteLength - 1] = HASH_OPS_TAGS.BYTE_ARRAY_END
      return crc32cSignedInt32(b)
    }
    case 'int_array': {
      const b = new Uint8Array(2 + node.value.length * 4)
      const dv = new DataView(b.buffer)
      b[0] = HASH_OPS_TAGS.INT_ARRAY_START
      for (let i = 0; i < node.value.length; i++) dv.setInt32(1 + i * 4, node.value[i]!, true)
      b[b.byteLength - 1] = HASH_OPS_TAGS.INT_ARRAY_END
      return crc32cSignedInt32(b)
    }
    case 'long_array': {
      const b = new Uint8Array(2 + node.value.length * 8)
      const dv = new DataView(b.buffer)
      b[0] = HASH_OPS_TAGS.LONG_ARRAY_START
      for (let i = 0; i < node.value.length; i++) dv.setBigInt64(1 + i * 8, node.value[i]!, true)
      b[b.byteLength - 1] = HASH_OPS_TAGS.LONG_ARRAY_END
      return crc32cSignedInt32(b)
    }
    case 'list': {
      const b = new Uint8Array(2 + node.value.length * 4)
      b[0] = HASH_OPS_TAGS.LIST_START
      for (let i = 0; i < node.value.length; i++) {
        b.set(hashToLeBytes(hashOpsCrc32c(node.value[i]!) >>> 0), 1 + i * 4)
      }
      b[b.byteLength - 1] = HASH_OPS_TAGS.LIST_END
      return crc32cSignedInt32(b)
    }
    case 'map': {
      // Mojang MAP_ENTRY_ORDER sorts entries lexicographically by unsigned key hash bytes, then value hash bytes
      const hashedPairs = node.value.map(([k, v]) => ({
        kb: hashToLeBytes(hashOpsCrc32c(k) >>> 0),
        vb: hashToLeBytes(hashOpsCrc32c(v) >>> 0),
      }))
      hashedPairs.sort((a, b) => {
        const cmpK = compareUnsignedBytes(a.kb, b.kb)
        return cmpK !== 0 ? cmpK : compareUnsignedBytes(a.vb, b.vb)
      })
      const b = new Uint8Array(2 + hashedPairs.length * 8)
      b[0] = HASH_OPS_TAGS.MAP_START
      let off = 1
      for (const pair of hashedPairs) {
        b.set(pair.kb, off)
        off += 4
        b.set(pair.vb, off)
        off += 4
      }
      b[off] = HASH_OPS_TAGS.MAP_END
      return crc32cSignedInt32(b)
    }
  }
}

export type ComponentHashCodec = (data: unknown) => number

export interface Crc32cHashedSlotAdapterOptions {
  /**
   * Custom per-component-type hash codecs (e.g. from version-tagged vanilla KATs).
   */
  readonly componentCodecs?: Readonly<Record<string, ComponentHashCodec>>
  /**
   * When true, permits canonical HashOps CRC32C hashing of primitive/unit/map components
   * (max_damage, damage, max_stack_size, repair_cost, unbreakable, enchantments, custom_data).
   * Defaults to true for primitive/unit components and strictly rejects unmapped complex components
   * with MissingHashAdapterError so we never fabricate an unverified hash!
   */
  readonly enablePrimitiveCodecs?: boolean
  /**
   * Opt-in switch enabling spec-derived Mojang DFU HashOps codecs for complex components
   * (lore, custom_data, enchantments, stored_enchantments, dyed_color, potion_contents,
   * attribute_modifiers). Defaults to `false` so un-KAT'd complex components stay fail-closed!
   */
  readonly allowSpecDerivedComplexCodecs?: boolean
}

const DEFAULT_PRIMITIVE_CODECS: Readonly<Record<string, ComponentHashCodec>> = {
  max_damage: (d) => hashOpsCrc32c({ tag: 'int', value: Number(d) }),
  damage: (d) => hashOpsCrc32c({ tag: 'int', value: Number(d) }),
  max_stack_size: (d) => hashOpsCrc32c({ tag: 'int', value: Number(d) }),
  repair_cost: (d) => hashOpsCrc32c({ tag: 'int', value: Number(d) }),
  enchantment_glint_override: (d) => hashOpsCrc32c({ tag: 'boolean', value: Boolean(d) }),
  unbreakable: () => hashOpsCrc32c({ tag: 'map', value: [] }),
  intangible_projectile: () => hashOpsCrc32c({ tag: 'map', value: [] }),
  glider: () => hashOpsCrc32c({ tag: 'map', value: [] }),
  custom_name: (d) =>
    typeof d === 'string'
      ? hashOpsCrc32c({ tag: 'string', value: d })
      : hashOpsCrc32c(nbtToHashOpsValue(d)),
  item_name: (d) =>
    typeof d === 'string'
      ? hashOpsCrc32c({ tag: 'string', value: d })
      : hashOpsCrc32c(nbtToHashOpsValue(d)),
}

/**
 * Converts prismarine-nbt style objects into canonical `HashOpsValue` trees.
 */
export function nbtToHashOpsValue(nbt: unknown): HashOpsValue {
  if (nbt === null || nbt === undefined) return { tag: 'empty' }
  if (typeof nbt === 'boolean') return { tag: 'boolean', value: nbt }
  if (typeof nbt === 'number') return Number.isInteger(nbt) ? { tag: 'int', value: nbt } : { tag: 'double', value: nbt }
  if (typeof nbt === 'bigint') return { tag: 'long', value: nbt }
  if (typeof nbt === 'string') return { tag: 'string', value: nbt }
  if (typeof nbt === 'object') {
    const obj = nbt as { type?: string; value?: unknown }
    if (typeof obj.type === 'string' && 'value' in obj) {
      switch (obj.type) {
        case 'string': return { tag: 'string', value: String(obj.value ?? '') }
        case 'byte': return { tag: 'byte', value: Number(obj.value ?? 0) }
        case 'short': return { tag: 'short', value: Number(obj.value ?? 0) }
        case 'int': return { tag: 'int', value: Number(obj.value ?? 0) }
        case 'long': {
          const v = obj.value
          if (typeof v === 'bigint') return { tag: 'long', value: v }
          if (Array.isArray(v) && v.length === 2) {
            return { tag: 'long', value: (BigInt(v[0] as number) << 32n) | BigInt((v[1] as number) >>> 0) }
          }
          return { tag: 'long', value: BigInt(Number(v ?? 0)) }
        }
        case 'float': return { tag: 'float', value: Number(obj.value ?? 0) }
        case 'double': return { tag: 'double', value: Number(obj.value ?? 0) }
        case 'byteArray': return { tag: 'byte_array', value: Int8Array.from((obj.value as number[]) ?? []) }
        case 'intArray': return { tag: 'int_array', value: Int32Array.from((obj.value as number[]) ?? []) }
        case 'longArray': return { tag: 'long_array', value: ((obj.value as bigint[]) ?? []).map((x) => BigInt(x)) }
        case 'list': {
          const lv = obj.value as { type?: string; value?: unknown[] } | unknown[]
          const arr = Array.isArray(lv) ? lv : Array.isArray(lv?.value) ? lv.value : []
          const elemType = !Array.isArray(lv) ? lv?.type : undefined
          return {
            tag: 'list',
            value: arr.map((el) =>
              elemType && (typeof el !== 'object' || el === null || !('type' in el))
                ? nbtToHashOpsValue({ type: elemType, value: el })
                : nbtToHashOpsValue(el),
            ),
          }
        }
        case 'compound': {
          const rec = (obj.value ?? {}) as Record<string, unknown>
          const entries: Array<[HashOpsValue, HashOpsValue]> = []
          for (const [k, v] of Object.entries(rec)) {
            entries.push([{ tag: 'string', value: k }, nbtToHashOpsValue(v)])
          }
          return { tag: 'map', value: entries }
        }
      }
    }
    if (Array.isArray(nbt)) {
      return { tag: 'list', value: nbt.map(nbtToHashOpsValue) }
    }
    const entries: Array<[HashOpsValue, HashOpsValue]> = []
    for (const [k, v] of Object.entries(nbt as Record<string, unknown>)) {
      entries.push([{ tag: 'string', value: k }, nbtToHashOpsValue(v)])
    }
    return { tag: 'map', value: entries }
  }
  return { tag: 'empty' }
}

/**
 * Default V3/V4 fail-closed adapter for 1.21.5–26.1 HashedSlot wire format.
 * Permits absent/empty slots (`undefined`) and plain zero-component stacks, and throws
 * `MissingHashAdapterError` on any component-bearing stack unless `Crc32cHashedSlotAdapter` is wired.
 */
export class UnverifiedHashSlotAdapter implements SlotHashAdapter {
  readonly version: string
  readonly verifiedComponentHashing = false
  private readonly usesHashedSlots: boolean
  private readonly usesComponents: boolean

  constructor(version: string) {
    this.version = version
    const caps = getProtocolCapabilities(version)
    this.usesHashedSlots = caps.usesHashedSlots
    this.usesComponents = caps.itemUsesDataComponents
  }

  toWireClickSlot(slot: LiteItemStack | null): unknown {
    if (!this.usesHashedSlots) {
      if (!slot || slot.itemCount <= 0) {
        return this.usesComponents ? { itemCount: 0 } : { present: false }
      }
      if (this.usesComponents) {
        return {
          itemCount: slot.itemCount,
          itemId: slot.itemId,
          components: slot.components ?? [],
          removeComponents: slot.removeComponents ?? [],
        }
      }
      return {
        present: true,
        itemId: slot.itemId,
        itemCount: slot.itemCount,
        nbtData: slot.nbtData,
      }
    }

    if (!slot || slot.itemCount <= 0) {
      return undefined // absent optional HashedSlot
    }
    const hasAdded = Array.isArray(slot.components) && slot.components.length > 0
    if (hasAdded) {
      throw new MissingHashAdapterError(
        `General component-bearing clicks on ${this.version} require a verified CRC32C SlotHashAdapter`,
      )
    }
    return {
      itemId: slot.itemId,
      itemCount: slot.itemCount,
      components: [],
      removeComponents: slot.removeComponents ?? [],
    }
  }
}

/**
 * V5 CRC32C `HashedSlot` adapter (`1.21.5–26.1`, Task 31).
 * - Always encodes empty/absent slots as `undefined` (option<HashedSlot> absent).
 * - Hashes supported primitive/unit/text components via canonical Mojang `HashOps` CRC32C,
 *   accepts pre-hashed `{ type, hash: i32 }` components, and strictly rejects unmapped complex
 *   components with `MissingHashAdapterError` rather than fabricating unverified hashes!
 */
export class Crc32cHashedSlotAdapter implements SlotHashAdapter {
  readonly version: string
  readonly verifiedComponentHashing = true
  private readonly usesHashedSlots: boolean
  private readonly usesComponents: boolean
  private readonly codecs: Readonly<Record<string, ComponentHashCodec>>

  constructor(version: string, opts: Crc32cHashedSlotAdapterOptions = {}) {
    this.version = version
    const caps = getProtocolCapabilities(version)
    this.usesHashedSlots = caps.usesHashedSlots
    this.usesComponents = caps.itemUsesDataComponents
    const base = opts.enablePrimitiveCodecs === false ? {} : DEFAULT_PRIMITIVE_CODECS
    const complex = opts.allowSpecDerivedComplexCodecs
      ? buildComplexHashOpsCodecRegistry(version, 'hashops-spec').codecs
      : {}
    this.codecs = { ...base, ...complex, ...(opts.componentCodecs ?? {}) }
  }

  toWireClickSlot(slot: LiteItemStack | null): unknown {
    if (!this.usesHashedSlots) {
      return new UnverifiedHashSlotAdapter(this.version).toWireClickSlot(slot)
    }
    if (!slot || slot.itemCount <= 0) {
      return undefined
    }
    const hashedComponents: Array<{ type: string; hash: number }> = []
    for (const comp of slot.components ?? []) {
      const c = comp as { type?: string; hash?: number; data?: unknown }
      if (!c || typeof c.type !== 'string') {
        throw new MissingHashAdapterError(`Malformed component entry on ${this.version}`)
      }
      if (typeof c.hash === 'number' && Number.isInteger(c.hash)) {
        hashedComponents.push({ type: c.type, hash: c.hash | 0 })
        continue
      }
      const codec = this.codecs[c.type]
      if (!codec) {
        throw new MissingHashAdapterError(
          `No verified CRC32C HashOps codec registered for component '${c.type}' on ${this.version}`,
        )
      }
      hashedComponents.push({ type: c.type, hash: codec(c.data) | 0 })
    }
    return {
      itemId: slot.itemId,
      itemCount: slot.itemCount,
      components: hashedComponents,
      removeComponents: slot.removeComponents ?? [],
    }
  }
}
