import { ConnectError } from '../core/errors.js'

export type ProxyScheme = 'http' | 'https' | 'socks' | 'socks4' | 'socks4a' | 'socks5' | 'socks5h'

export interface ParsedProxyUri {
  readonly scheme: ProxyScheme
  readonly host: string
  readonly port: number
  readonly username?: string
  readonly password?: string
  readonly remoteDns: boolean
  readonly redactedUrl: string
}

const VALID_SCHEMES = new Set<string>(['http', 'https', 'socks', 'socks4', 'socks4a', 'socks5', 'socks5h'])

const DEFAULT_PORTS: Record<ProxyScheme, number> = {
  http: 8080,
  https: 443,
  socks: 1080,
  socks4: 1080,
  socks4a: 1080,
  socks5: 1080,
  socks5h: 1080,
}

function decodeOnce(raw: string, label: string): string {
  try {
    return decodeURIComponent(raw)
  } catch {
    throw new ConnectError(`Malformed percent-encoding in proxy ${label}`, { code: 'INVALID_PROXY_URI', retryable: false })
  }
}

/**
 * Parses and normalizes proxy URIs (`U11`).
 * Never includes credentials in returned redactedUrl or thrown errors.
 * Matches installed socks-proxy-agent@10.1.0 DNS semantics:
 *   socks4:, socks5: -> local destination DNS (remoteDns = false)
 *   socks4a:, socks5h:, socks:, http:, https: -> proxy-side DNS (remoteDns = true)
 */
export function parseProxyUri(uri: string): ParsedProxyUri {
  if (typeof uri !== 'string' || uri.trim().length === 0) {
    throw new ConnectError('Proxy URI must be a non-empty string', { code: 'INVALID_PROXY_URI', retryable: false })
  }

  let parsed: URL
  try {
    parsed = new URL(uri.trim())
  } catch {
    throw new ConnectError('Invalid proxy URI syntax', { code: 'INVALID_PROXY_URI', retryable: false })
  }

  const schemeRaw = parsed.protocol.replace(/:$/, '').toLowerCase()
  if (!VALID_SCHEMES.has(schemeRaw)) {
    throw new ConnectError(`Unsupported proxy scheme: ${schemeRaw}`, { code: 'INVALID_PROXY_URI', retryable: false })
  }
  const scheme = schemeRaw as ProxyScheme

  if (parsed.search || parsed.hash) {
    throw new ConnectError('Proxy URI must not contain query or fragment components', {
      code: 'INVALID_PROXY_URI',
      retryable: false,
    })
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, '')
  if (!host) {
    throw new ConnectError('Proxy URI missing hostname', { code: 'INVALID_PROXY_URI', retryable: false })
  }

  let port = DEFAULT_PORTS[scheme]
  if (parsed.port) {
    const n = Number(parsed.port)
    if (!Number.isInteger(n) || n < 1 || n > 65535) {
      throw new ConnectError(`Invalid proxy port: ${parsed.port}`, { code: 'INVALID_PROXY_URI', retryable: false })
    }
    port = n
  }

  const username = parsed.username ? decodeOnce(parsed.username, 'username') : undefined
  const password = parsed.password ? decodeOnce(parsed.password, 'password') : undefined

  if ((scheme === 'socks4' || scheme === 'socks4a') && password !== undefined && password.length > 0) {
    throw new ConnectError(`${scheme} does not support password authentication`, {
      code: 'INVALID_PROXY_URI',
      retryable: false,
    })
  }

  const remoteDns = scheme !== 'socks4' && scheme !== 'socks5'
  const hostDisplay = host.includes(':') ? `[${host}]` : host
  const authDisplay = username !== undefined ? `${encodeURIComponent(username)}:[REDACTED]@` : ''
  const redactedUrl = `${scheme}://${authDisplay}${hostDisplay}:${port}`

  return Object.freeze({
    scheme,
    host,
    port,
    ...(username !== undefined ? { username } : {}),
    ...(password !== undefined ? { password } : {}),
    remoteDns,
    redactedUrl,
  })
}
