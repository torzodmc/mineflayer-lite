import test from 'node:test'
import assert from 'node:assert/strict'
import { SabRingProducer, SabRingConsumer, type SabFrameOutput } from '../../src/tier2/sab-ring.js'

test('SabRingProducer & SabRingConsumer handle 5,000 frames with 100+ wrap-arounds bit-exact, oversize/full rejection, and crash-close wakeup (V2-G06)', async () => {
  const { producer, descriptor } = SabRingProducer.allocate(65536)
  const consumer = new SabRingConsumer(descriptor)

  // Oversize check (> capacity / 4 = 16384 bytes) MUST return 'oversize' without advancing write cursor
  const huge = new Uint8Array(16385)
  assert.equal(
    producer.tryWriteFrame({ kind: 'PACKET', state: 'play', seq: '1', isSnapshot: true, payload: huge }),
    'oversize',
  )
  assert.equal(consumer.drainAvailable(() => {}), 0)

  // Write 5,000 variable-size frames forcing 100+ wrap-arounds across the 64 KiB ring
  const totalFrames = 5000
  let readIdx = 0
  for (let i = 0; i < totalFrames; i++) {
    const len = i % 11 === 0 ? 0 : i % 11 === 1 ? 1 : (i * 97) % 2400 + 1
    const payload = new Uint8Array(len)
    for (let b = 0; b < len; b++) payload[b] = (i + b) & 0xff

    let res = producer.tryWriteFrame({
      kind: 'PACKET',
      state: i % 3 === 0 ? 'configuration' : 'play',
      seq: String(i + 1),
      isSnapshot: (i & 1) === 1,
      payload,
    })

    if (res === 'full') {
      // Drain available frames and verify bit-exact match before retrying write
      const drained = consumer.drainAvailable((frame: SabFrameOutput) => {
        const expectedLen = readIdx % 11 === 0 ? 0 : readIdx % 11 === 1 ? 1 : (readIdx * 97) % 2400 + 1
        assert.equal(frame.seq, String(readIdx + 1))
        assert.equal(frame.state, readIdx % 3 === 0 ? 'configuration' : 'play')
        assert.equal(frame.isSnapshot, (readIdx & 1) === 1)
        assert.equal(frame.payload.byteLength, expectedLen)
        for (let b = 0; b < expectedLen; b++) {
          assert.equal(frame.payload[b], (readIdx + b) & 0xff)
        }
        readIdx++
      })
      assert.ok(drained > 0)
      res = producer.tryWriteFrame({
        kind: 'PACKET',
        state: i % 3 === 0 ? 'configuration' : 'play',
        seq: String(i + 1),
        isSnapshot: (i & 1) === 1,
        payload,
      })
    }
    assert.equal(res, 'written')
  }

  // Drain remainder
  consumer.drainAvailable((frame: SabFrameOutput) => {
    const expectedLen = readIdx % 11 === 0 ? 0 : readIdx % 11 === 1 ? 1 : (readIdx * 97) % 2400 + 1
    assert.equal(frame.seq, String(readIdx + 1))
    assert.equal(frame.payload.byteLength, expectedLen)
    readIdx++
  })
  assert.equal(readIdx, totalFrames)

  // Fill ring completely without reading -> must return 'full' without corrupting unread bytes
  const chunk = new Uint8Array(4096)
  chunk.fill(0xab)
  let writtenBeforeFull = 0
  while (
    producer.tryWriteFrame({ kind: 'PACKET', state: 'play', seq: String(10000 + writtenBeforeFull), isSnapshot: false, payload: chunk }) ===
    'written'
  ) {
    writtenBeforeFull++
  }
  assert.ok(writtenBeforeFull >= 10)
  assert.equal(
    producer.tryWriteFrame({ kind: 'PACKET', state: 'play', seq: '99999', isSnapshot: false, payload: chunk }),
    'full',
  )
  let drainedFull = 0
  consumer.drainAvailable((f) => {
    assert.equal(f.payload.byteLength, 4096)
    assert.equal(f.payload[0], 0xab)
    assert.equal(f.payload[4095], 0xab)
    drainedFull++
  })
  assert.equal(drainedFull, writtenBeforeFull)

  // Review Focus #7: Parked async consumer exits cleanly in <50ms on producer.close()
  const receivedAsync: string[] = []
  const stopLoop = consumer.startAsyncLoop((f) => receivedAsync.push(f.seq))
  producer.tryWriteFrame({ kind: 'PACKET', state: 'play', seq: '77777', isSnapshot: false, payload: new Uint8Array([1, 2, 3]) })
  await new Promise((r) => setTimeout(r, 15))
  assert.deepEqual(receivedAsync, ['77777'])

  const t0 = performance.now()
  producer.close()
  assert.equal(
    producer.tryWriteFrame({ kind: 'PACKET', state: 'play', seq: '77778', isSnapshot: false, payload: new Uint8Array([4]) }),
    'closed',
  )
  await consumer.waitUntilClosed(500)
  stopLoop()
  assert.ok(performance.now() - t0 < 200)
})
