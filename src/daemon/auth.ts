import { timingSafeEqual } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import { ProtocolCapabilityError } from '../core/errors.js'

const LOOPBACK_HOSTS = new Set(['127.0.0.1', '::1', 'localhost'])
const MIN_NON_LOOPBACK_TOKEN_LEN = 32

export function isLoopbackHost(host: string): boolean {
  return LOOPBACK_HOSTS.has(host.trim().toLowerCase())
}

/**
 * Enforces Review Focus #10 security invariant: binding any non-loopback interface
 * without a >= 32-char auth token MUST throw synchronously before `listen()`.
 */
export function assertSafeDaemonBind(host: string, authToken?: string): void {
  if (!isLoopbackHost(host)) {
    if (!authToken || authToken.length < MIN_NON_LOOPBACK_TOKEN_LEN) {
      throw new ProtocolCapabilityError(
        `DAEMON_AUTH_REQUIRED_FOR_NON_LOOPBACK: refusing to bind '${host}' without an authToken >= ${MIN_NON_LOOPBACK_TOKEN_LEN} characters`,
      )
    }
  }
}

export function verifyBearerToken(req: IncomingMessage, expectedToken?: string): boolean {
  if (!expectedToken) return true
  const header = req.headers.authorization
  let provided: string | undefined
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    provided = header.slice('Bearer '.length).trim()
  } else if (req.url) {
    try {
      const u = new URL(req.url, 'http://127.0.0.1')
      const qp = u.searchParams.get('token')
      if (qp) provided = qp
    } catch {
      // ignore invalid URL
    }
  }
  if (!provided) return false
  const a = Buffer.from(provided, 'utf8')
  const b = Buffer.from(expectedToken, 'utf8')
  if (a.byteLength !== b.byteLength) return false
  return timingSafeEqual(a, b)
}
