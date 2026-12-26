import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import {
  createPureJsAccelerator,
  getNativeAccelerator,
  setNativeAcceleratorForTesting,
} from '../../src/native/accelerator.js'

test('NativeAccelerator loads transparently with pure-JS fallback, respects MFLITE_DISABLE_NATIVE=1, and passes 1,000 parity vectors (V2-G07)', () => {
  const prevEnv = process.env.MFLITE_DISABLE_NATIVE
  try {
    process.env.MFLITE_DISABLE_NATIVE = '1'
    setNativeAcceleratorForTesting(null)
    const acc = getNativeAccelerator()
    assert.equal(acc.backend, 'pure-js')

    // RFC 3720 Castagnoli CRC32C check vector: '123456789' -> 0xE3069283
    assert.equal(acc.crc32cUnsigned(Buffer.from('123456789', 'ascii')), 0xe3069283)

    // Deterministic LCG PRNG for 1,000 vectors across varied sizes
    let seed = 0x12345678
    const nextByte = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return (seed >>> 24) & 0xff
    }

    const sizes = [0, 1, 7, 16, 64, 257, 1024, 4096]
    const pure = createPureJsAccelerator()

    for (let i = 0; i < 1000; i++) {
      const len = i < sizes.length ? sizes[i]! : (nextByte() % 512)
      const buf = new Uint8Array(len)
      for (let j = 0; j < len; j++) buf[j] = nextByte()

      // CRC32C determinism
      const c1 = acc.crc32cUnsigned(buf)
      const c2 = pure.crc32cUnsigned(buf)
      assert.equal(c1, c2)

      // SHA-256 matches Node crypto directly
      const expectedSha = createHash('sha256').update(buf).digest('hex')
      assert.equal(acc.sha256Hex(buf), expectedSha)

      // Zlib deflate -> inflate round-trip (sample every 10th vector + boundary sizes)
      if (i < sizes.length || i % 10 === 0) {
        const comp = acc.deflateSync(buf)
        const restored = acc.inflateSync(comp)
        assert.deepEqual(Array.from(restored), Array.from(buf))
      }
    }

    // VarInt valid 1..5 byte values and >5-byte continuation bomb rejection
    assert.deepEqual(acc.peekLeadingVarInt(new Uint8Array([0x00])), { value: 0, size: 1 })
    assert.deepEqual(acc.peekLeadingVarInt(new Uint8Array([0x7f])), { value: 127, size: 1 })
    assert.deepEqual(acc.peekLeadingVarInt(new Uint8Array([0x80, 0x01])), { value: 128, size: 2 })
    assert.deepEqual(acc.peekLeadingVarInt(new Uint8Array([0xff, 0xff, 0xff, 0xff, 0x07])), {
      value: 2147483647,
      size: 5,
    })
    // >5-byte continuation bomb MUST return null
    assert.equal(acc.peekLeadingVarInt(new Uint8Array([0x80, 0x80, 0x80, 0x80, 0x80, 0x01])), null)
    // Truncated VarInt MUST return null
    assert.equal(acc.peekLeadingVarInt(new Uint8Array([0x80, 0x80])), null)
    assert.equal(acc.peekLeadingVarInt(new Uint8Array([])), null)
  } finally {
    if (prevEnv === undefined) delete process.env.MFLITE_DISABLE_NATIVE
    else process.env.MFLITE_DISABLE_NATIVE = prevEnv
    setNativeAcceleratorForTesting(null)
  }
})
