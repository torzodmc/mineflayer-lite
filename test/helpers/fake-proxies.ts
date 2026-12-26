import net from 'node:net'
import http from 'node:http'

export interface FakeProxyHandle {
  readonly port: number
  readonly connections: Array<{ targetHost: string; targetPort: number }>
  close(): Promise<void>
}

/**
 * Minimal loopback RFC 1928 / 1929 SOCKS5 proxy supporting optional username/password auth and IPv4/domain CONNECT.
 */
export async function startFakeSocks5Proxy(auth?: { username: string; password: string }): Promise<FakeProxyHandle> {
  const connections: Array<{ targetHost: string; targetPort: number }> = []
  const sockets = new Set<net.Socket>()

  const server = net.createServer((client) => {
    sockets.add(client)
    client.on('close', () => sockets.delete(client))
    let stage: 'greeting' | 'auth' | 'request' | 'tunnel' = 'greeting'
    let buf = Buffer.alloc(0)
    let upstream: net.Socket | null = null

    client.on('data', (chunk: Buffer) => {
      if (stage === 'tunnel') {
        upstream?.write(chunk)
        return
      }
      buf = Buffer.concat([buf, chunk])

      while (true) {
        if (stage === 'greeting') {
          if (buf.length < 2) return
          const nMethods = buf[1]!
          if (buf.length < 2 + nMethods) return
          const methods = buf.subarray(2, 2 + nMethods)
          buf = buf.subarray(2 + nMethods)
          if (auth) {
            if (!methods.includes(0x02)) {
              client.end(Buffer.from([0x05, 0xff]))
              return
            }
            client.write(Buffer.from([0x05, 0x02]))
            stage = 'auth'
          } else {
            client.write(Buffer.from([0x05, 0x00]))
            stage = 'request'
          }
        } else if (stage === 'auth') {
          if (buf.length < 2) return
          const uLen = buf[1]!
          if (buf.length < 2 + uLen + 1) return
          const pLen = buf[2 + uLen]!
          if (buf.length < 3 + uLen + pLen) return
          const u = buf.subarray(2, 2 + uLen).toString('utf8')
          const p = buf.subarray(3 + uLen, 3 + uLen + pLen).toString('utf8')
          buf = buf.subarray(3 + uLen + pLen)
          if (u !== auth!.username || p !== auth!.password) {
            client.end(Buffer.from([0x01, 0x01]))
            return
          }
          client.write(Buffer.from([0x01, 0x00]))
          stage = 'request'
        } else if (stage === 'request') {
          if (buf.length < 5) return
          const atyp = buf[3]!
          let host = ''
          let offset = 4
          if (atyp === 0x01) {
            if (buf.length < 10) return
            host = `${buf[4]}.${buf[5]}.${buf[6]}.${buf[7]}`
            offset = 8
          } else if (atyp === 0x03) {
            const len = buf[4]!
            if (buf.length < 5 + len + 2) return
            host = buf.subarray(5, 5 + len).toString('utf8')
            offset = 5 + len
          } else {
            client.end(Buffer.from([0x05, 0x08, 0x00, 0x01, 0, 0, 0, 0, 0, 0]))
            return
          }
          const port = buf.readUInt16BE(offset)
          const leftover = buf.subarray(offset + 2)
          buf = Buffer.alloc(0)

          connections.push({ targetHost: host, targetPort: port })
          // Route virtual hostnames to 127.0.0.1 in loopback test proxy
          const connectHost = net.isIP(host) !== 0 ? host : '127.0.0.1'
          upstream = net.connect({ host: connectHost, port }, () => {
            stage = 'tunnel'
            client.write(Buffer.from([0x05, 0x00, 0x00, 0x01, 127, 0, 0, 1, 0, 0]))
            if (leftover.length > 0) upstream!.write(leftover)
          })
          upstream.on('data', (d) => client.write(d))
          upstream.on('error', () => client.destroy())
          upstream.on('close', () => client.end())
          client.on('close', () => upstream?.destroy())
          return
        } else {
          return
        }
      }
    })
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = (server.address() as net.AddressInfo).port
  return {
    port,
    connections,
    async close() {
      for (const s of sockets) s.destroy()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    },
  }
}

/**
 * Minimal loopback HTTP CONNECT proxy supporting Basic auth.
 */
export async function startFakeHttpConnectProxy(auth?: { username: string; password: string }): Promise<FakeProxyHandle> {
  const connections: Array<{ targetHost: string; targetPort: number }> = []
  const expectedAuth = auth
    ? `Basic ${Buffer.from(`${auth.username}:${auth.password}`).toString('base64')}`
    : undefined

  const server = http.createServer((_req, res) => {
    res.writeHead(405).end()
  })

  const openSockets = new Set<net.Socket>()
  server.on('connect', (req, clientSocket, head) => {
    const sock = clientSocket as net.Socket
    openSockets.add(sock)
    sock.on('close', () => openSockets.delete(sock))

    if (expectedAuth && req.headers['proxy-authorization'] !== expectedAuth) {
      sock.end('HTTP/1.1 407 Proxy Authentication Required\r\n\r\n')
      return
    }
    const [host, portStr] = (req.url ?? '').split(':')
    const port = Number.parseInt(portStr ?? '80', 10)
    connections.push({ targetHost: host!, targetPort: port })
    const connectHost = net.isIP(host!) !== 0 ? host! : '127.0.0.1'
    const upstream = net.connect({ host: connectHost, port }, () => {
      sock.write('HTTP/1.1 200 Connection Established\r\n\r\n')
      if (head.length > 0) upstream.write(head)
      upstream.pipe(sock)
      sock.pipe(upstream)
    })
    upstream.on('error', () => sock.destroy())
    sock.on('error', () => upstream.destroy())
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = (server.address() as net.AddressInfo).port
  return {
    port,
    connections,
    async close() {
      for (const s of openSockets) s.destroy()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    },
  }
}
