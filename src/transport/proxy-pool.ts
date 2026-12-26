import { ProxyPoolExhaustedError } from '../core/errors.js'
import { parseProxyUri, type ParsedProxyUri } from './proxy-uri.js'

export type ProxyHealthStatus = 'healthy' | 'degraded' | 'quarantined'
export type ProxyFailureKind = 'auth-407' | 'timeout' | 'refused' | 'banned'

export interface ProxyEndpointState {
  readonly id: string
  readonly uri: ParsedProxyUri
  readonly status: ProxyHealthStatus
  readonly ewmaLatencyMs: number
  readonly consecutiveFailures: number
  readonly quarantinedUntilMonoMs: number
  readonly activeAssignments: number
}

export interface ProxyPoolOptions {
  readonly proxies: readonly string[]
  readonly maxConsecutiveFailures?: number
  readonly quarantineCooldownMs?: number
  readonly maxBotsPerProxy?: number
  readonly stickyAffinity?: boolean
  readonly clock?: () => number
}

export interface ProxyLease {
  readonly proxyId: string
  readonly proxy: ParsedProxyUri
  release(): void
}

interface InternalProxyEntry {
  readonly id: string
  readonly uri: ParsedProxyUri
  status: ProxyHealthStatus
  ewmaLatencyMs: number
  consecutiveFailures: number
  quarantinedUntilMonoMs: number
  activeAssignments: number
}

/**
 * Health-scored, fail-closed proxy pool manager (`V2-G05`).
 * - Supports per-account sticky affinity, EWMA latency + load scoring, and automatic quarantine/cooldown.
 * - NEVER returns undefined or silently falls back to direct TCP; throws `ProxyPoolExhaustedError`
 *   with redacted credentials whenever zero healthy/eligible proxies remain.
 */
export class ProxyPoolManager {
  private readonly entries: InternalProxyEntry[]
  private readonly byId = new Map<string, InternalProxyEntry>()
  private readonly stickyByAccount = new Map<string, string>()
  private readonly maxConsecutiveFailures: number
  private readonly quarantineCooldownMs: number
  private readonly maxBotsPerProxy: number
  private readonly stickyAffinity: boolean
  private readonly clock: () => number

  constructor(options: ProxyPoolOptions) {
    this.maxConsecutiveFailures = Math.max(1, options.maxConsecutiveFailures ?? 3)
    this.quarantineCooldownMs = Math.max(100, options.quarantineCooldownMs ?? 60_000)
    this.maxBotsPerProxy = Math.max(1, options.maxBotsPerProxy ?? 100)
    this.stickyAffinity = options.stickyAffinity ?? true
    this.clock = options.clock ?? (() => performance.now())

    this.entries = options.proxies.map((raw, idx) => {
      const uri = parseProxyUri(raw)
      const entry: InternalProxyEntry = {
        id: `proxy-${idx}`,
        uri,
        status: 'healthy',
        ewmaLatencyMs: 50,
        consecutiveFailures: 0,
        quarantinedUntilMonoMs: 0,
        activeAssignments: 0,
      }
      this.byId.set(entry.id, entry)
      return entry
    })
  }

  acquire(accountKey: string, opts?: { readonly excludeProxyIds?: ReadonlySet<string> }): ProxyLease {
    const now = this.clock()
    const exclude = opts?.excludeProxyIds

    // Recover any quarantined entries whose cooldown has elapsed into half-open degraded state
    for (const entry of this.entries) {
      if (entry.status === 'quarantined' && now >= entry.quarantinedUntilMonoMs) {
        entry.status = 'degraded'
        entry.consecutiveFailures = 0
      }
    }

    const isEligible = (e: InternalProxyEntry): boolean =>
      e.status !== 'quarantined' &&
      e.activeAssignments < this.maxBotsPerProxy &&
      !(exclude?.has(e.id) ?? false)

    let chosen: InternalProxyEntry | undefined

    if (this.stickyAffinity) {
      const stickyId = this.stickyByAccount.get(accountKey)
      if (stickyId) {
        const candidate = this.byId.get(stickyId)
        if (candidate && isEligible(candidate)) {
          chosen = candidate
        }
      }
    }

    if (!chosen) {
      const eligible = this.entries.filter(isEligible)
      if (eligible.length === 0) {
        const summary = this.entries
          .map((e) => `${e.id}(${e.uri.redactedUrl}:${e.status},load=${e.activeAssignments})`)
          .join(', ')
        throw new ProxyPoolExhaustedError(
          `Fail-closed ProxyPool exhausted for account '${accountKey}' (${this.entries.length} proxies: ${summary})`,
        )
      }
      eligible.sort((a, b) => {
        // Prefer healthy over degraded, then lower activeAssignments, then lower EWMA latency
        if (a.status !== b.status) return a.status === 'healthy' ? -1 : 1
        if (a.activeAssignments !== b.activeAssignments) return a.activeAssignments - b.activeAssignments
        return a.ewmaLatencyMs - b.ewmaLatencyMs
      })
      chosen = eligible[0]!
    }

    chosen.activeAssignments++
    if (this.stickyAffinity) {
      this.stickyByAccount.set(accountKey, chosen.id)
    }

    let released = false
    return {
      proxyId: chosen.id,
      proxy: chosen.uri,
      release: () => {
        if (released) return
        released = true
        chosen!.activeAssignments = Math.max(0, chosen!.activeAssignments - 1)
      },
    }
  }

  reportSuccess(proxyId: string, latencyMs: number): void {
    const entry = this.byId.get(proxyId)
    if (!entry) return
    entry.consecutiveFailures = 0
    entry.status = 'healthy'
    const sample = Math.max(0, latencyMs)
    entry.ewmaLatencyMs = entry.ewmaLatencyMs * 0.7 + sample * 0.3
  }

  reportFailure(proxyId: string, kind: ProxyFailureKind): void {
    const entry = this.byId.get(proxyId)
    if (!entry) return
    entry.consecutiveFailures++
    const now = this.clock()
    if (kind === 'auth-407' || kind === 'banned' || entry.consecutiveFailures >= this.maxConsecutiveFailures) {
      entry.status = 'quarantined'
      entry.quarantinedUntilMonoMs = now + this.quarantineCooldownMs
    } else {
      entry.status = 'degraded'
    }
  }

  getHealthSnapshot(): readonly ProxyEndpointState[] {
    const now = this.clock()
    return this.entries.map((e) => ({
      id: e.id,
      uri: e.uri,
      status: e.status === 'quarantined' && now >= e.quarantinedUntilMonoMs ? 'degraded' : e.status,
      ewmaLatencyMs: e.ewmaLatencyMs,
      consecutiveFailures: e.consecutiveFailures,
      quarantinedUntilMonoMs: e.quarantinedUntilMonoMs,
      activeAssignments: e.activeAssignments,
    }))
  }
}
