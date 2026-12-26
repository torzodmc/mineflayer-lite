import { createHash } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import type { Duplex } from 'node:stream'

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
const MAX_SLOW_CLIENT_BUFFER_BYTES = 1024 * 1024

interface WsClient {
  readonly socket: Duplex
  topics: Set<string> | null // null = all topics
  buffer: Buffer
  closed: boolean
}

function encodeWsFrame(opcode: number, payload: Buffer): Buffer {
  const len = payload.byteLength
  let header: Buffer
  if (len < 126) {
    header = Buffer.from([0x80 | opcode, len])
  } else if (len < 65536) {
    header = Buffer.allocUnsafe(4)
    header[0] = 0x80 | opcode
    header[1] = 126
    header.writeUInt16BE(len, 2)
  } else {
    header = Buffer.allocUnsafe(10)
    header[0] = 0x80 | opcode
    header[1] = 127
    header.writeBigUInt64BE(BigInt(len), 2)
  }
  return Buffer.concat([header, payload])
}

/**
 * Minimal zero-dependency RFC 6455 WebSocket pub/sub hub (`V2-G13`).
 * Supports masked client frames, topic subscription filtering, ping/pong keepalive,
 * and automatic slow-client disconnect on backpressure.
 */
export class WsHub {
  private readonly clients = new Set<WsClient>()

  get clientCount(): number {
    return this.clients.size
  }

  handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): boolean {
    const key = req.headers['sec-websocket-key']
    if (typeof key !== 'string' || !key) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n')
      socket.destroy()
      return false
    }

    const accept = createHash('sha1')
      .update(key.trim() + WS_GUID)
      .digest('base64')

    socket.write(
      `HTTP/1.1 101 Switching Protocols\r\n` +
        `Upgrade: websocket\r\n` +
        `Connection: Upgrade\r\n` +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
    )

    const client: WsClient = {
      socket,
      topics: null,
      buffer: head.byteLength > 0 ? Buffer.from(head) : Buffer.alloc(0),
      closed: false,
    }
    this.clients.add(client)

    const cleanup = () => {
      if (client.closed) return
      client.closed = true
      this.clients.delete(client)
      socket.destroy()
    }

    socket.on('data', (chunk: Buffer) => {
      client.buffer = Buffer.concat([client.buffer, chunk])
      this.drainClientFrames(client, cleanup)
    })
    socket.on('close', cleanup)
    socket.on('error', cleanup)

    if (client.buffer.byteLength > 0) {
      this.drainClientFrames(client, cleanup)
    }
    return true
  }

  broadcast(topic: string, payload: Record<string, unknown>): void {
    if (this.clients.size === 0) return
    const text = JSON.stringify({ topic, ts: Date.now(), ...payload })
    const frame = encodeWsFrame(0x01, Buffer.from(text, 'utf8'))

    for (const client of [...this.clients]) {
      if (client.closed) continue
      if (client.topics !== null && !client.topics.has(topic)) continue
      if (client.socket.writableLength > MAX_SLOW_CLIENT_BUFFER_BYTES) {
        client.closed = true
        this.clients.delete(client)
        client.socket.destroy()
        continue
      }
      try {
        client.socket.write(frame)
      } catch {
        client.closed = true
        this.clients.delete(client)
        client.socket.destroy()
      }
    }
  }

  closeAll(): void {
    const closeFrame = encodeWsFrame(0x08, Buffer.alloc(0))
    for (const client of [...this.clients]) {
      client.closed = true
      try {
        client.socket.write(closeFrame)
      } catch {
        // ignore
      }
      client.socket.destroy()
    }
    this.clients.clear()
  }

  private drainClientFrames(client: WsClient, cleanup: () => void): void {
    while (client.buffer.byteLength >= 2) {
      const b0 = client.buffer[0]!
      const b1 = client.buffer[1]!
      const opcode = b0 & 0x0f
      const masked = (b1 & 0x80) !== 0
      let len = b1 & 0x7f
      let offset = 2
      if (len === 126) {
        if (client.buffer.byteLength < 4) return
        len = client.buffer.readUInt16BE(2)
        offset = 4
      } else if (len === 127) {
        if (client.buffer.byteLength < 10) return
        len = Number(client.buffer.readBigUInt64BE(2))
        offset = 10
      }
      const maskLen = masked ? 4 : 0
      if (client.buffer.byteLength < offset + maskLen + len) return

      let payload = client.buffer.subarray(offset + maskLen, offset + maskLen + len)
      if (masked) {
        const mask = client.buffer.subarray(offset, offset + 4)
        const unmasked = Buffer.allocUnsafe(len)
        for (let i = 0; i < len; i++) {
          unmasked[i] = payload[i]! ^ mask[i % 4]!
        }
        payload = unmasked
      }
      client.buffer = client.buffer.subarray(offset + maskLen + len)

      if (opcode === 0x08) {
        // Close frame
        try {
          client.socket.write(encodeWsFrame(0x08, Buffer.alloc(0)))
        } catch {
          // ignore
        }
        cleanup()
        return
      }
      if (opcode === 0x09) {
        // Ping -> Pong
        try {
          client.socket.write(encodeWsFrame(0x0a, payload))
        } catch {
          // ignore
        }
        continue
      }
      if (opcode === 0x01) {
        try {
          const msg = JSON.parse(payload.toString('utf8')) as { type?: string; topics?: unknown }
          if (msg.type === 'subscribe' && Array.isArray(msg.topics)) {
            client.topics = new Set(msg.topics.filter((t): t is string => typeof t === 'string'))
          } else if (msg.type === 'unsubscribe') {
            client.topics = null
          }
        } catch {
          // ignore invalid JSON control frames
        }
      }
    }
  }
}
