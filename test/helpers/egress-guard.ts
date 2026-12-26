import net from 'node:net'
import tls from 'node:tls'
import dns from 'node:dns'
import http from 'node:http'
import https from 'node:https'

export class EgressBlockedError extends Error {
  readonly code = 'EGRESS_BLOCKED'
  constructor(target: string) {
    super(`EgressBlockedError: outbound network access forbidden in offline test: ${target}`)
    this.name = 'EgressBlockedError'
  }
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', '::1', 'localhost', '::ffff:127.0.0.1', ''])

function isLoopbackHost(host: string | undefined): boolean {
  if (!host) return true
  const normalized = host.trim().toLowerCase().replace(/^\[|\]$/g, '')
  return LOOPBACK_HOSTS.has(normalized)
}

function extractHost(args: unknown[]): string | undefined {
  const first = args[0]
  if (typeof first === 'object' && first !== null) {
    const o = first as Record<string, unknown>
    if (typeof o.host === 'string') return o.host
    if (typeof o.hostname === 'string') return o.hostname
    if (typeof o.path === 'string') return ''
  }
  if (typeof first === 'string') {
    if (first.startsWith('http://') || first.startsWith('https://')) {
      try {
        return new URL(first).hostname
      } catch {
        return first
      }
    }
    return ''
  }
  if (typeof args[1] === 'string') return args[1]
  return undefined
}

export function installEgressGuard(): () => void {
  const origSocketConnect = net.Socket.prototype.connect
  const origTlsConnect = tls.connect
  const origHttpRequest = http.request
  const origHttpsRequest = https.request
  const origDnsLookup = dns.lookup
  const origResolveSrv = dns.promises.resolveSrv
  const origFetch = globalThis.fetch

  // Patch net.Socket.prototype.connect
  net.Socket.prototype.connect = function patchedConnect(this: net.Socket, ...args: unknown[]) {
    let opts: Record<string, unknown> | undefined
    const first = args[0]
    if (Array.isArray(first) && typeof first[0] === 'object' && first[0] !== null) {
      opts = first[0] as Record<string, unknown>
    } else if (typeof first === 'object' && first !== null) {
      opts = first as Record<string, unknown>
    } else {
      const normalized = (net as unknown as { _normalizeArgs: (a: unknown[]) => [Record<string, unknown>, ...unknown[]] })._normalizeArgs(args)
      opts = normalized[0]
    }
    const host = typeof opts?.host === 'string' ? opts.host : undefined
    if (!opts?.path && !isLoopbackHost(host)) {
      throw new EgressBlockedError(`tcp://${host}:${String(opts?.port ?? '')}`)
    }
    return (origSocketConnect as (...a: unknown[]) => net.Socket).apply(this, args)
  } as typeof net.Socket.prototype.connect

  // Patch tls.connect
  ;(tls as { connect: unknown }).connect = function patchedTlsConnect(...args: unknown[]) {
    const host = extractHost(args)
    if (!isLoopbackHost(host)) {
      throw new EgressBlockedError(`tls://${host ?? 'unknown'}`)
    }
    return (origTlsConnect as (...a: unknown[]) => tls.TLSSocket)(...args)
  }

  // Patch http.request / https.request
  ;(http as { request: unknown }).request = function patchedHttpRequest(...args: unknown[]) {
    const host = extractHost(args)
    if (!isLoopbackHost(host)) {
      throw new EgressBlockedError(`http://${host ?? 'unknown'}`)
    }
    return (origHttpRequest as (...a: unknown[]) => http.ClientRequest)(...args)
  }
  ;(https as { request: unknown }).request = function patchedHttpsRequest(...args: unknown[]) {
    const host = extractHost(args)
    if (!isLoopbackHost(host)) {
      throw new EgressBlockedError(`https://${host ?? 'unknown'}`)
    }
    return (origHttpsRequest as (...a: unknown[]) => http.ClientRequest)(...args)
  }

  // Patch dns.lookup & dns.promises.resolveSrv
  ;(dns as { lookup: unknown }).lookup = function patchedLookup(hostname: string, ...rest: unknown[]) {
    if (!isLoopbackHost(hostname)) {
      throw new EgressBlockedError(`dns://${hostname}`)
    }
    return (origDnsLookup as (...a: unknown[]) => void)(hostname, ...rest)
  }
  dns.promises.resolveSrv = async function patchedResolveSrv(hostname: string) {
    throw new EgressBlockedError(`dns-srv://${hostname}`)
  }

  // Patch globalThis.fetch
  globalThis.fetch = async function patchedFetch(input: RequestInfo | URL, init?: RequestInit) {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    let hostname = urlStr
    try {
      hostname = new URL(urlStr).hostname
    } catch {
      // keep raw string
    }
    if (!isLoopbackHost(hostname)) {
      throw new EgressBlockedError(`fetch://${urlStr}`)
    }
    return origFetch(input, init)
  }

  let restored = false
  return () => {
    if (restored) return
    restored = true
    net.Socket.prototype.connect = origSocketConnect
    ;(tls as { connect: unknown }).connect = origTlsConnect
    ;(http as { request: unknown }).request = origHttpRequest
    ;(https as { request: unknown }).request = origHttpsRequest
    ;(dns as { lookup: unknown }).lookup = origDnsLookup
    dns.promises.resolveSrv = origResolveSrv
    globalThis.fetch = origFetch
  }
}
