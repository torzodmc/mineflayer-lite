import { createHash } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import http from 'node:http'
import https from 'node:https'
import os from 'node:os'
import path from 'node:path'
import tls from 'node:tls'
import { ProxyAgent } from 'proxy-agent'
import { ConnectError } from '../core/errors.js'
import type { ParsedProxyUri } from './proxy-uri.js'
import { createRawTunnelSocket } from './raw-tunnel.js'
import type { EncryptedTokenVault } from './token-vault.js'
import type { GlobalAuthPacer } from './auth-pacer.js'

export interface AuthRouteConfig {
  readonly auth: 'offline' | 'microsoft' | 'mojang'
  readonly accountKey: string
  readonly baseProfilesDir?: string
  readonly proxy?: ParsedProxyUri
  readonly directFallbackPolicy?: 'never' | 'explicit-allow'
  readonly timeoutMs?: number
  readonly tokenVault?: EncryptedTokenVault
  readonly authPacer?: GlobalAuthPacer
}

export interface IsolatedAuthContext {
  readonly profilesFolder: string
  readonly httpAgent?: ProxyAgent
  readonly fetchImpl: typeof fetch
  readonly tokenVault?: EncryptedTokenVault
  readonly authPacer?: GlobalAuthPacer
  withCacheLock<T>(fn: () => Promise<T>): Promise<T>
  scheduleAuthRefresh<T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T>
  dispose(): Promise<void>
}

// Per-account in-process async mutex preventing concurrent prismarine-auth FileCache corruption
const accountLocks = new Map<string, Promise<unknown>>()

async function runWithAccountLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = accountLocks.get(key) ?? Promise.resolve()
  let release!: () => void
  const next = new Promise<void>((resolve) => {
    release = resolve
  })
  const chained = prev.then(() => next)
  accountLocks.set(key, chained)
  await prev
  try {
    return await fn()
  } finally {
    release()
    if (accountLocks.get(key) === chained) {
      accountLocks.delete(key)
    }
  }
}

function buildProxiedFetch(
  proxy: ParsedProxyUri,
  timeoutMs: number,
  directFallbackPolicy: 'never' | 'explicit-allow',
): typeof fetch {
  return async function proxiedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
    const isHttps = url.protocol === 'https:'
    const targetPort = url.port ? Number.parseInt(url.port, 10) : isHttps ? 443 : 80

    let tunnelSocket
    try {
      tunnelSocket = await createRawTunnelSocket({
        proxy,
        targetHost: url.hostname,
        targetPort,
        timeoutMs,
        signal: init?.signal ?? undefined,
      })
    } catch (err) {
      if (directFallbackPolicy === 'explicit-allow') {
        return globalThis.fetch(input, init)
      }
      throw new ConnectError(
        `Fail-closed auth proxy routing failed for ${url.origin} via ${proxy.redactedUrl}`,
        { code: 'AUTH_PROXY_UNROUTABLE', cause: err },
      )
    }

    const transportSocket = isHttps
      ? tls.connect({ socket: tunnelSocket, servername: url.hostname })
      : tunnelSocket

    const reqHeaders: Record<string, string> = {}
    if (init?.headers) {
      const h = new Headers(init.headers)
      h.forEach((v, k) => {
        reqHeaders[k] = v
      })
    }

    const bodyBuf =
      init?.body !== undefined && init.body !== null
        ? typeof init.body === 'string'
          ? Buffer.from(init.body, 'utf8')
          : init.body instanceof Uint8Array
            ? Buffer.from(init.body)
            : Buffer.from(String(init.body), 'utf8')
        : undefined
    if (bodyBuf && !reqHeaders['content-length']) {
      reqHeaders['content-length'] = String(bodyBuf.byteLength)
    }

    return new Promise<Response>((resolve, reject) => {
      const reqFn = isHttps ? https.request : http.request
      const req = reqFn(
        {
          host: url.hostname,
          port: targetPort,
          path: `${url.pathname}${url.search}`,
          method: init?.method ?? 'GET',
          headers: reqHeaders,
          createConnection: () => transportSocket,
        },
        (res) => {
          const chunks: Buffer[] = []
          res.on('data', (c: Buffer) => chunks.push(c))
          res.on('end', () => {
            const responseHeaders = new Headers()
            for (const [k, v] of Object.entries(res.headers)) {
              if (Array.isArray(v)) {
                for (const item of v) responseHeaders.append(k, item)
              } else if (v !== undefined) {
                responseHeaders.set(k, v)
              }
            }
            resolve(
              new Response(Buffer.concat(chunks), {
                status: res.statusCode ?? 502,
                statusText: res.statusMessage ?? '',
                headers: responseHeaders,
              }),
            )
          })
          res.on('error', reject)
        },
      )
      req.setTimeout(timeoutMs, () => {
        req.destroy(new ConnectError(`Auth HTTP request timed out after ${timeoutMs}ms`, { code: 'AUTH_TIMEOUT' }))
      })
      req.on('error', (err) => {
        transportSocket.destroy()
        reject(new ConnectError(`Auth HTTP request failed via ${proxy.redactedUrl}`, { code: 'AUTH_PROXY_UNROUTABLE', cause: err }))
      })
      if (bodyBuf) req.write(bodyBuf)
      req.end()
    })
  }
}

/**
 * Creates a per-account isolated auth context (`research/07 §1.3`).
 * - Unique hashed `profilesFolder` (never NMP's shared default cache) + serialized async cache lock.
 * - Named `ProxyAgent` from `proxy-agent@8.0.3` for Yggdrasil + fail-closed proxied `fetchImpl`
 *   routing every Live/Xbox/Minecraft Java HTTP request through the configured proxy.
 */
export async function createIsolatedAuthContext(config: AuthRouteConfig): Promise<IsolatedAuthContext> {
  const baseDir = config.baseProfilesDir ?? path.join(os.tmpdir(), 'mineflayer-lite-auth-profiles')
  const accountHash = createHash('sha256').update(config.accountKey).digest('hex').slice(0, 24)
  const profilesFolder = path.join(baseDir, accountHash)
  await mkdir(profilesFolder, { recursive: true, mode: 0o700 })

  const directFallback = config.directFallbackPolicy ?? 'never'
  const timeoutMs = config.timeoutMs ?? 15000

  let httpAgent: ProxyAgent | undefined
  let fetchImpl: typeof fetch = globalThis.fetch

  if (config.proxy) {
    const authPart =
      config.proxy.username !== undefined
        ? `${encodeURIComponent(config.proxy.username)}:${encodeURIComponent(config.proxy.password ?? '')}@`
        : ''
    const hostPart = config.proxy.host.includes(':') ? `[${config.proxy.host}]` : config.proxy.host
    const rawProxyUrl = `${config.proxy.scheme}://${authPart}${hostPart}:${config.proxy.port}`
    httpAgent = new ProxyAgent({ getProxyForUrl: () => rawProxyUrl })
    fetchImpl = buildProxiedFetch(config.proxy, timeoutMs, directFallback)
  }

  return {
    profilesFolder,
    httpAgent,
    fetchImpl,
    tokenVault: config.tokenVault,
    authPacer: config.authPacer,
    withCacheLock: <T>(fn: () => Promise<T>) => runWithAccountLock(profilesFolder, fn),
    scheduleAuthRefresh: <T>(fn: () => Promise<T>, signal?: AbortSignal) =>
      config.authPacer ? config.authPacer.schedule(config.accountKey, fn, signal) : fn(),
    async dispose(): Promise<void> {
      httpAgent?.destroy()
    },
  }
}
