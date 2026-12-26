import test from 'node:test'
import assert from 'node:assert/strict'
import { createPureJsAccelerator, getNativeAccelerator } from '../../src/native/accelerator.js'

test('V2-G07 Rust napi-rs differential parity (10,000 vectors when provisioned, explicit NOT_PROVISIONED otherwise)', () => {
  const acc = getNativeAccelerator()
  if (acc.backend !== 'rust-napi') {
    console.log(
      JSON.stringify({
        gate: 'V2-G07-RUST-NAPI',
        status: 'NOT_PROVISIONED',
        reason: 'Optional @mineflayer-lite/native binary not compiled/installed; pure-JS fallback active',
      }),
    )
    return
  }

  const pure = createPureJsAccelerator()
  let seed = 0xdeadbeef
  const nextByte = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return (seed >>> 24) & 0xff
  }

  for (let i = 0; i < 10_000; i++) {
    const len = i < 16 ? i : nextByte()
    const buf = new Uint8Array(len)
    for (let j = 0; j < len; j++) buf[j] = nextByte()

    assert.equal(acc.crc32cUnsigned(buf), pure.crc32cUnsigned(buf))
    assert.equal(acc.sha256Hex(buf), pure.sha256Hex(buf))
    assert.deepEqual(acc.peekLeadingVarInt(buf), pure.peekLeadingVarInt(buf))
    if (i % 25 === 0) {
      const deflated = acc.deflateSync(buf)
      assert.deepEqual(Array.from(pure.inflateSync(deflated)), Array.from(buf))
      assert.deepEqual(Array.from(acc.inflateSync(pure.deflateSync(buf))), Array.from(buf))
    }
  }
  // >5-byte continuation bomb parity
  const bomb = new Uint8Array([0x80, 0x80, 0x80, 0x80, 0x80, 0x01])
  assert.equal(acc.peekLeadingVarInt(bomb), null)
})
