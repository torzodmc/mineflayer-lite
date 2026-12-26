import type { ProtocolState, Seq } from '../core/types.js'

const DATA_OFFSET = 64
const HEADER_SIZE = 20
const WRAP_SENTINEL = 0xffffffff

const CTRL_WRITE_POS = 0
const CTRL_READ_POS = 1
const CTRL_CLOSED = 2
const CTRL_NOTIFY_SEQ = 3

const KIND_PACKET = 1
const KIND_STATE = 2
const KIND_LIFECYCLE = 3

const STATE_TO_CODE: Readonly<Record<ProtocolState, number>> = {
  handshaking: 0,
  status: 1,
  login: 2,
  configuration: 3,
  play: 4,
}

const CODE_TO_STATE: readonly ProtocolState[] = [
  'handshaking',
  'status',
  'login',
  'configuration',
  'play',
]

export type SabFrameKind = 'PACKET' | 'STATE' | 'LIFECYCLE'

export interface SabRingDescriptor {
  readonly buffer: SharedArrayBuffer
  readonly dataOffset: number
  readonly capacity: number
}

export interface SabFrameInput {
  readonly kind: SabFrameKind
  readonly state: ProtocolState
  readonly seq: Seq
  readonly isSnapshot: boolean
  readonly payload: Uint8Array
  readonly nameIdOrLen?: number
}

export interface SabFrameOutput {
  readonly kind: SabFrameKind
  readonly state: ProtocolState
  readonly seq: Seq
  readonly isSnapshot: boolean
  readonly payload: Uint8Array
  readonly nameIdOrLen: number
}

export type SabWriteResult = 'written' | 'full' | 'oversize' | 'closed'

function nextPowerOfTwo(n: number): number {
  let p = 65536
  while (p < n && p < 64 * 1024 * 1024) p <<= 1
  return p
}

function align4(n: number): number {
  return (n + 3) & ~3
}

function parseSeqToU64(seq: Seq): bigint {
  try {
    const v = BigInt(seq)
    return v >= 0n ? v : 0n
  } catch {
    return 0n
  }
}

/**
 * Lock-free Single-Producer Single-Consumer (SPSC) ring buffer over SharedArrayBuffer (`Option A**`, `V2-G06`).
 * Guarantees zero torn headers at wrap boundaries, explicit oversize fallback (`> capacity / 4`),
 * and immediate crash-safe wakeup on `close()`.
 */
export class SabRingProducer {
  readonly descriptor: SabRingDescriptor
  private readonly ctrl: Int32Array
  private readonly data: Uint8Array
  private readonly view: DataView
  private readonly capacity: number
  private readonly maxFramePayload: number

  private constructor(descriptor: SabRingDescriptor) {
    this.descriptor = descriptor
    this.ctrl = new Int32Array(descriptor.buffer, 0, 4)
    this.data = new Uint8Array(descriptor.buffer, descriptor.dataOffset, descriptor.capacity)
    this.view = new DataView(descriptor.buffer, descriptor.dataOffset, descriptor.capacity)
    this.capacity = descriptor.capacity
    this.maxFramePayload = Math.floor(descriptor.capacity / 4)
  }

  static allocate(capacityBytes = 2 * 1024 * 1024): {
    producer: SabRingProducer
    descriptor: SabRingDescriptor
  } {
    const capacity = nextPowerOfTwo(Math.max(65536, capacityBytes))
    const buffer = new SharedArrayBuffer(DATA_OFFSET + capacity)
    const descriptor: SabRingDescriptor = {
      buffer,
      dataOffset: DATA_OFFSET,
      capacity,
    }
    return { producer: new SabRingProducer(descriptor), descriptor }
  }

  get isClosed(): boolean {
    return Atomics.load(this.ctrl, CTRL_CLOSED) === 1
  }

  tryWriteFrame(frame: SabFrameInput): SabWriteResult {
    if (Atomics.load(this.ctrl, CTRL_CLOSED) === 1) return 'closed'
    const payloadLen = frame.payload.byteLength
    if (payloadLen > this.maxFramePayload) return 'oversize'

    const recordBytes = HEADER_SIZE + align4(payloadLen)
    const writePos = Atomics.load(this.ctrl, CTRL_WRITE_POS)
    const readPos = Atomics.load(this.ctrl, CTRL_READ_POS)

    let targetPos: number
    let nextWritePos: number

    if (writePos >= readPos) {
      const tailSpace = this.capacity - writePos
      if (recordBytes < tailSpace || (recordBytes === tailSpace && readPos > 0)) {
        targetPos = writePos
        nextWritePos = writePos + recordBytes === this.capacity ? 0 : writePos + recordBytes
      } else {
        // Wrap around to 0: write WRAP_SENTINEL at tail (if tailSpace >= 4, always true for 4-byte aligned pos < capacity)
        if (readPos <= recordBytes) return 'full'
        this.view.setUint32(writePos, WRAP_SENTINEL, true)
        targetPos = 0
        nextWritePos = recordBytes
      }
    } else {
      // writePos < readPos: must keep at least 1 byte (4-byte aligned -> strictly < readPos) gap
      if (writePos + recordBytes >= readPos) return 'full'
      targetPos = writePos
      nextWritePos = writePos + recordBytes
    }

    const kindCode = frame.kind === 'PACKET' ? KIND_PACKET : frame.kind === 'STATE' ? KIND_STATE : KIND_LIFECYCLE
    const stateCode = STATE_TO_CODE[frame.state] ?? 4
    const flags = frame.isSnapshot ? 1 : 0

    this.view.setUint32(targetPos, payloadLen, true)
    this.view.setUint8(targetPos + 4, kindCode)
    this.view.setUint8(targetPos + 5, stateCode)
    this.view.setUint16(targetPos + 6, flags, true)
    this.view.setBigUint64(targetPos + 8, parseSeqToU64(frame.seq), true)
    this.view.setUint32(targetPos + 16, frame.nameIdOrLen ?? 0, true)
    if (payloadLen > 0) {
      this.data.set(frame.payload, targetPos + HEADER_SIZE)
    }

    // Publish writePos with atomic store release, then increment notify sequence & wake waiters
    Atomics.store(this.ctrl, CTRL_WRITE_POS, nextWritePos)
    Atomics.add(this.ctrl, CTRL_NOTIFY_SEQ, 1)
    Atomics.notify(this.ctrl, CTRL_NOTIFY_SEQ)
    return 'written'
  }

  close(): void {
    Atomics.store(this.ctrl, CTRL_CLOSED, 1)
    Atomics.add(this.ctrl, CTRL_NOTIFY_SEQ, 1)
    Atomics.notify(this.ctrl, CTRL_NOTIFY_SEQ)
  }
}

export class SabRingConsumer {
  readonly descriptor: SabRingDescriptor
  private readonly ctrl: Int32Array
  private readonly data: Uint8Array
  private readonly view: DataView
  private readonly capacity: number
  private loopRunning = false
  private closedResolvers: Array<() => void> = []

  constructor(descriptor: SabRingDescriptor) {
    this.descriptor = descriptor
    this.ctrl = new Int32Array(descriptor.buffer, 0, 4)
    this.data = new Uint8Array(descriptor.buffer, descriptor.dataOffset, descriptor.capacity)
    this.view = new DataView(descriptor.buffer, descriptor.dataOffset, descriptor.capacity)
    this.capacity = descriptor.capacity
  }

  get isClosed(): boolean {
    return Atomics.load(this.ctrl, CTRL_CLOSED) === 1
  }

  drainAvailable(
    onFrame: (frame: SabFrameOutput) => void,
    maxFrames = Number.MAX_SAFE_INTEGER,
    maxFenceSeqExclusive?: number,
  ): number {
    let count = 0
    while (count < maxFrames) {
      let readPos = Atomics.load(this.ctrl, CTRL_READ_POS)
      const writePos = Atomics.load(this.ctrl, CTRL_WRITE_POS)
      if (readPos === writePos) break

      const payloadLen = this.view.getUint32(readPos, true)
      if (payloadLen === WRAP_SENTINEL) {
        readPos = 0
        Atomics.store(this.ctrl, CTRL_READ_POS, 0)
        continue
      }

      const nameIdOrLen = this.view.getUint32(readPos + 16, true)
      if (maxFenceSeqExclusive !== undefined && nameIdOrLen >= maxFenceSeqExclusive) {
        // Frame was written AFTER the current MessagePort fence sequence; stop so strict FIFO is preserved!
        break
      }

      const kindCode = this.view.getUint8(readPos + 4)
      const stateCode = this.view.getUint8(readPos + 5)
      const flags = this.view.getUint16(readPos + 6, true)
      const seq = this.view.getBigUint64(readPos + 8, true).toString()

      const payload = new Uint8Array(payloadLen)
      if (payloadLen > 0) {
        payload.set(this.data.subarray(readPos + HEADER_SIZE, readPos + HEADER_SIZE + payloadLen))
      }

      const recordBytes = HEADER_SIZE + align4(payloadLen)
      const nextReadPos = readPos + recordBytes === this.capacity ? 0 : readPos + recordBytes
      Atomics.store(this.ctrl, CTRL_READ_POS, nextReadPos)

      const kind: SabFrameKind =
        kindCode === KIND_PACKET ? 'PACKET' : kindCode === KIND_STATE ? 'STATE' : 'LIFECYCLE'
      const state: ProtocolState = CODE_TO_STATE[stateCode] ?? 'play'

      onFrame({
        kind,
        state,
        seq,
        isSnapshot: (flags & 1) !== 0,
        payload,
        nameIdOrLen,
      })
      count++
    }
    return count
  }

  startAsyncLoop(onFrame: (frame: SabFrameOutput) => void): () => void {
    let stopped = false
    this.loopRunning = true

    const waitAsyncFn = (
      Atomics as unknown as {
        waitAsync?: (
          typedArray: Int32Array,
          index: number,
          value: number,
          timeout?: number,
        ) => { async: true; value: Promise<string> } | { async: false; value: string }
      }
    ).waitAsync

    const pump = async () => {
      while (!stopped) {
        const seqBefore = Atomics.load(this.ctrl, CTRL_NOTIFY_SEQ)
        this.drainAvailable(onFrame)
        if (Atomics.load(this.ctrl, CTRL_CLOSED) === 1) {
          // Final drain after closed
          this.drainAvailable(onFrame)
          break
        }
        if (typeof waitAsyncFn === 'function') {
          const waitRes = waitAsyncFn(this.ctrl, CTRL_NOTIFY_SEQ, seqBefore, 50)
          if (waitRes.async) {
            await waitRes.value
          }
        } else {
          await new Promise((r) => setTimeout(r, 5))
        }
      }
      this.loopRunning = false
      for (const r of this.closedResolvers.splice(0)) r()
    }

    void pump()
    return () => {
      stopped = true
    }
  }

  async waitUntilClosed(timeoutMs = 1000): Promise<void> {
    if (!this.loopRunning && this.isClosed) return
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`SabRingConsumer close wait timed out after ${timeoutMs}ms`)), timeoutMs)
      this.closedResolvers.push(() => {
        clearTimeout(timer)
        resolve()
      })
    })
  }
}
