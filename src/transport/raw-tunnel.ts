import dns from 'node:dns/promises'
import net from 'node:net'
import tls from 'node:tls'
import { SocksClient } from 'socks'
import { ConnectError } from '../core/errors.js'
import type { ParsedProxyUri } from './proxy-uri.js'
import type { SrvTarget } from './srv-planner.js'

export interface TunnelConnectOptions {
  readonly proxy: ParsedProxyUri
  readonly targetHost: string
  readonly targetPort: number
  readonly timeoutMs?: number
  readonly signal?: AbortSignal
  readonly tlsOptions?: tls.ConnectionOptions
}

async function resolveTargetIfLocalDns(host: string, remoteDns: boolean): Promise<string> {
  if (remoteDns || net.isIP(host) !== 0) return host
  const { address } = await dns.lookup(host)
  return address
}

/**
 * Establishes a raw TCP tunnel through SOCKS4/4a/5/5h or HTTP/HTTPS CONNECT.
 * Fails closed on any error/timeout/auth failure, destroys sockets cleanly, and never leaks credentials.
 */
export async function createRawTunnelSocket(opts: TunnelConnectOptions): Promise<net.Socket> {
  const timeoutMs = opts.timeoutMs ?? 15000
  if (opts.signal?.aborted) {
    throw new ConnectError(`Tunnel aborted before connecting via ${opts.proxy.redactedUrl}`, {
      code: 'TUNNEL_ABORTED',
      retryable: false,
    })
  }

  const destHost = await resolveTargetIfLocalDns(opts.targetHost, opts.proxy.remoteDns)

  if (
    opts.proxy.scheme === 'socks' ||
    opts.proxy.scheme === 'socks4' ||
    opts.proxy.scheme === 'socks4a' ||
    opts.proxy.scheme === 'socks5' ||
    opts.proxy.scheme === 'socks5h'
  ) {
    const type: 4 | 5 = opts.proxy.scheme === 'socks4' || opts.proxy.scheme === 'socks4a' ? 4 : 5
    let abortHandler: (() => void) | undefined
    try {
      const socksPromise = SocksClient.createConnection({
        proxy: {
          host: opts.proxy.host,
          port: opts.proxy.port,
          type,
          ...(opts.proxy.username !== undefined ? { userId: opts.proxy.username } : {}),
          ...(opts.proxy.password !== undefined ? { password: opts.proxy.password } : {}),
        },
        command: 'connect',
        destination: {
          host: destHost,
          port: opts.targetPort,
        },
        timeout: timeoutMs,
      })

      const result = await new Promise<{ socket: net.Socket }>((resolve, reject) => {
        if (opts.signal) {
          abortHandler = () =>
            reject(new ConnectError(`SOCKS tunnel aborted (${opts.proxy.redactedUrl})`, { code: 'TUNNEL_ABORTED' }))
          opts.signal.addEventListener('abort', abortHandler, { once: true })
        }
        socksPromise.then(resolve, reject)
      })
      return result.socket
    } catch (err) {
      throw new ConnectError(
        `SOCKS tunnel failed via ${opts.proxy.redactedUrl}: ${err instanceof Error ? err.message : String(err)}`,
        { code: 'PROXY_TUNNEL_FAILED', cause: err },
      )
    } finally {
      if (abortHandler && opts.signal) {
        opts.signal.removeEventListener('abort', abortHandler)
      }
    }
  }

  // HTTP / HTTPS CONNECT raw TCP tunnel
  return new Promise<net.Socket>((resolve, reject) => {
    let settled = false
    const socket: net.Socket =
      opts.proxy.scheme === 'https'
        ? tls.connect({
            host: opts.proxy.host,
            port: opts.proxy.port,
            servername: net.isIP(opts.proxy.host) === 0 ? opts.proxy.host : undefined,
            ...opts.tlsOptions,
          })
        : net.connect({ host: opts.proxy.host, port: opts.proxy.port })

    let headerBuf = Buffer.alloc(0)
    const MAX_HEADER_BYTES = 16 * 1024

    const fail = (msg: string, code = 'PROXY_TUNNEL_FAILED', cause?: unknown) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      cleanupListeners()
      socket.destroy()
      reject(new ConnectError(`${msg} (${opts.proxy.redactedUrl})`, { code, cause }))
    }

    const onAbort = () => fail('HTTP CONNECT tunnel aborted', 'TUNNEL_ABORTED')
    const timer = setTimeout(() => fail(`HTTP CONNECT timed out after ${timeoutMs}ms`, 'PROXY_TIMEOUT'), timeoutMs)

    const onError = (err: Error) => fail(`Proxy socket error: ${err.message}`, 'PROXY_TUNNEL_FAILED', err)
    const onClose = () => fail('Proxy socket closed before HTTP CONNECT completed')

    const onConnect = () => {
      const hostPort = destHost.includes(':') ? `[${destHost}]:${opts.targetPort}` : `${destHost}:${opts.targetPort}`
      const lines = [`CONNECT ${hostPort} HTTP/1.1`, `Host: ${hostPort}`, 'Proxy-Connection: Keep-Alive']
      if (opts.proxy.username !== undefined) {
        const creds = Buffer.from(`${opts.proxy.username}:${opts.proxy.password ?? ''}`, 'utf8').toString('base64')
        lines.push(`Proxy-Authorization: Basic ${creds}`)
      }
      lines.push('', '')
      socket.write(lines.join('\r\n'))
    }

    const onData = (chunk: Buffer) => {
      headerBuf = Buffer.concat([headerBuf, chunk])
      if (headerBuf.byteLength > MAX_HEADER_BYTES) {
        fail('Proxy HTTP CONNECT response header exceeded 16 KiB limit')
        return
      }
      const sep = headerBuf.indexOf('\r\n\r\n')
      if (sep === -1) return

      const headerText = headerBuf.subarray(0, sep).toString('latin1')
      const leftover = headerBuf.subarray(sep + 4)
      const statusLine = headerText.split('\r\n')[0] ?? ''
      const statusMatch = /^HTTP\/1\.[01]\s+(\d{3})/i.exec(statusLine)
      const statusCode = statusMatch ? Number.parseInt(statusMatch[1]!, 10) : 0
      if (statusCode !== 200) {
        fail(`HTTP CONNECT rejected with status ${statusCode || 'invalid'}`)
        return
      }

      settled = true
      clearTimeout(timer)
      cleanupListeners()
      if (leftover.byteLength > 0) {
        socket.unshift(leftover)
      }
      resolve(socket)
    }

    const cleanupListeners = () => {
      opts.signal?.removeEventListener('abort', onAbort)
      socket.removeListener('error', onError)
      socket.removeListener('close', onClose)
      socket.removeListener('connect', onConnect)
      socket.removeListener('secureConnect', onConnect)
      socket.removeListener('data', onData)
    }

    opts.signal?.addEventListener('abort', onAbort, { once: true })
    socket.on('error', onError)
    socket.on('close', onClose)
    socket.on(opts.proxy.scheme === 'https' ? 'secureConnect' : 'connect', onConnect)
    socket.on('data', onData)
  })
}

export interface NmpProxyConnectorOptions {
  readonly proxy?: ParsedProxyUri
  readonly target: SrvTarget
  readonly timeoutMs?: number
  readonly directFallbackPolicy?: 'never' | 'explicit-allow'
  readonly signal?: AbortSignal
}

/**
 * Returns an NMP `options.connect` callback that connects through the configured proxy
 * (or directly if no proxy is requested) and attaches the resulting socket via `client.setSocket()`.
 * NEVER silently falls back from a failed proxy to direct TCP unless `directFallbackPolicy === 'explicit-allow'`.
 */
export function createNmpProxyConnector(opts: NmpProxyConnectorOptions): (client: {
  setSocket(socket: net.Socket): void
  emit(event: string, ...args: unknown[]): boolean
}) => void {
  const directFallback = opts.directFallbackPolicy ?? 'never'

  return (client) => {
    if (!opts.proxy) {
      const sock = net.connect({ host: opts.target.transportHost, port: opts.target.transportPort })
      client.setSocket(sock)
      return
    }

    void createRawTunnelSocket({
      proxy: opts.proxy,
      targetHost: opts.target.transportHost,
      targetPort: opts.target.transportPort,
      timeoutMs: opts.timeoutMs,
      signal: opts.signal,
    }).then(
      (sock) => {
        client.setSocket(sock)
        // Socket is already TCP-connected when returned by SocksClient / HTTP CONNECT; emit 'connect' for NMP setProtocol
        client.emit('connect')
      },
      (err) => {
        if (directFallback === 'explicit-allow') {
          const sock = net.connect({ host: opts.target.transportHost, port: opts.target.transportPort })
          client.setSocket(sock)
          return
        }
        client.emit('error', err)
      },
    )
  }
}
