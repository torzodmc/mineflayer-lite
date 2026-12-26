import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { deflateSync as nodeDeflateSync, inflateSync as nodeInflateSync } from 'node:zlib'

export interface NativeAccelerator {
  readonly backend: 'pure-js' | 'rust-napi'
  readonly version: string
  crc32cUnsigned(bytes: Uint8Array): number
  sha256Hex(bytes: Uint8Array): string
  inflateSync(bytes: Uint8Array): Uint8Array
  deflateSync(bytes: Uint8Array): Uint8Array
  peekLeadingVarInt(bytes: Uint8Array): { readonly value: number; readonly size: number } | null
}

// Castagnoli CRC32C table (polynomial 0x82F63B78, RFC 3720 / Mojang HashOps CRC32C)
const CRC32C_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let crc = i
    for (let j = 0; j < 8; j++) {
      crc = (crc & 1) !== 0 ? (crc >>> 1) ^ 0x82f63b78 : crc >>> 1
    }
    table[i] = crc >>> 0
  }
  return table
})()

export function pureJsCrc32cUnsigned(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < bytes.byteLength; i++) {
    crc = CRC32C_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

export function pureJsPeekLeadingVarInt(
  bytes: Uint8Array,
): { readonly value: number; readonly size: number } | null {
  let value = 0
  let position = 0
  const maxLen = Math.min(bytes.byteLength, 5)
  for (let i = 0; i < maxLen; i++) {
    const b = bytes[i]!
    value |= (b & 0x7f) << position
    if ((b & 0x80) === 0) {
      return { value: value | 0, size: i + 1 }
    }
    position += 7
  }
  // Either truncated or >5-byte continuation bomb
  return null
}

export function createPureJsAccelerator(): NativeAccelerator {
  return {
    backend: 'pure-js',
    version: '1.0.0',
    crc32cUnsigned: pureJsCrc32cUnsigned,
    sha256Hex(bytes: Uint8Array): string {
      return createHash('sha256').update(bytes).digest('hex')
    },
    inflateSync(bytes: Uint8Array): Uint8Array {
      const out = nodeInflateSync(bytes)
      return new Uint8Array(out.buffer, out.byteOffset, out.byteLength)
    },
    deflateSync(bytes: Uint8Array): Uint8Array {
      const out = nodeDeflateSync(bytes)
      return new Uint8Array(out.buffer, out.byteOffset, out.byteLength)
    },
    peekLeadingVarInt: pureJsPeekLeadingVarInt,
  }
}

let cachedAccelerator: NativeAccelerator | null = null
let testOverride: NativeAccelerator | null = null

interface NativeAddonExports {
  crc32cUnsigned?: (buf: Buffer | Uint8Array) => number
  sha256Hex?: (buf: Buffer | Uint8Array) => string
  inflateSync?: (buf: Buffer | Uint8Array) => Buffer
  deflateSync?: (buf: Buffer | Uint8Array) => Buffer
  peekLeadingVarInt?: (buf: Buffer | Uint8Array) => { value: number; size: number } | null
  version?: string
}

function tryLoadRustNapiAccelerator(): NativeAccelerator | null {
  if (process.env.MFLITE_DISABLE_NATIVE === '1') return null
  try {
    const req = createRequire(import.meta.url)
    const mod = req('@mineflayer-lite/native') as NativeAddonExports
    if (
      typeof mod?.crc32cUnsigned === 'function' &&
      typeof mod?.sha256Hex === 'function' &&
      typeof mod?.inflateSync === 'function' &&
      typeof mod?.deflateSync === 'function' &&
      typeof mod?.peekLeadingVarInt === 'function'
    ) {
      // Quick self-check against RFC 3720 check vector before trusting native binary
      if (mod.crc32cUnsigned(Buffer.from('123456789', 'ascii')) !== 0xe3069283) {
        return null
      }
      return {
        backend: 'rust-napi',
        version: typeof mod.version === 'string' ? mod.version : '0.1.0',
        crc32cUnsigned: (b) => mod.crc32cUnsigned!(b) >>> 0,
        sha256Hex: (b) => mod.sha256Hex!(b),
        inflateSync: (b) => {
          const out = mod.inflateSync!(b)
          return new Uint8Array(out.buffer, out.byteOffset, out.byteLength)
        },
        deflateSync: (b) => {
          const out = mod.deflateSync!(b)
          return new Uint8Array(out.buffer, out.byteOffset, out.byteLength)
        },
        peekLeadingVarInt: (b) => mod.peekLeadingVarInt!(b),
      }
    }
  } catch {
    // Optional native binary absent or ABI-incompatible -> transparent pure-JS fallback
  }
  return null
}

export function getNativeAccelerator(): NativeAccelerator {
  if (testOverride) return testOverride
  if (process.env.MFLITE_DISABLE_NATIVE === '1') {
    return createPureJsAccelerator()
  }
  if (!cachedAccelerator) {
    cachedAccelerator = tryLoadRustNapiAccelerator() ?? createPureJsAccelerator()
  }
  return cachedAccelerator
}

export function setNativeAcceleratorForTesting(acc: NativeAccelerator | null): void {
  testOverride = acc
  if (acc === null) {
    cachedAccelerator = null
  }
}
