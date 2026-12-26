import dns from 'node:dns/promises'
import net from 'node:net'
import { ConnectError } from '../core/errors.js'

export interface SrvRecord {
  readonly name: string
  readonly port: number
  readonly priority: number
  readonly weight: number
}

export interface SrvTarget {
  readonly transportHost: string
  readonly transportPort: number
  readonly originalServerHost: string
  readonly handshakePort: number
  readonly fromSrv: boolean
}

export interface PlanTargetsOptions {
  readonly resolveSrv?: (name: string) => Promise<SrvRecord[]>
  readonly rng?: () => number
  readonly allowSrv?: boolean
}

/**
 * RFC 2782 weighted ordering within a single priority bucket:
 * zero-weight records first, running sums, uniform random draw in [0..sum], remove chosen record and repeat.
 */
function orderPriorityGroup(records: readonly SrvRecord[], rng: () => number): SrvRecord[] {
  const remaining = [...records].sort((a, b) => (a.weight === 0 ? -1 : b.weight === 0 ? 1 : 0))
  const ordered: SrvRecord[] = []

  while (remaining.length > 0) {
    let totalWeight = 0
    for (const r of remaining) totalWeight += Math.max(0, r.weight)

    if (totalWeight === 0) {
      ordered.push(...remaining)
      break
    }

    const pick = Math.floor(rng() * (totalWeight + 1))
    let running = 0
    let chosenIdx = 0
    for (let i = 0; i < remaining.length; i++) {
      running += Math.max(0, remaining[i]!.weight)
      if (running >= pick) {
        chosenIdx = i
        break
      }
    }
    ordered.push(remaining.splice(chosenIdx, 1)[0]!)
  }

  return ordered
}

/**
 * RFC 2782 `_minecraft._tcp.<host>` planner (`U10`).
 * Preserves `originalServerHost` separately from selected SRV target so Bungee/Velocity/TCPShield virtual hosts work.
 * Rejects `.` SRV target as service unavailable instead of falling back to direct TCP.
 */
export async function planConnectionTargets(
  host: string,
  port: number | undefined,
  options: PlanTargetsOptions = {},
): Promise<SrvTarget[]> {
  const logicalPort = port ?? 25565
  const direct: SrvTarget = {
    transportHost: host,
    transportPort: logicalPort,
    originalServerHost: host,
    handshakePort: logicalPort,
    fromSrv: false,
  }

  const allowSrv = options.allowSrv ?? true
  const shouldLookupSrv =
    allowSrv &&
    logicalPort === 25565 &&
    net.isIP(host) === 0 &&
    host.toLowerCase() !== 'localhost'

  if (!shouldLookupSrv) {
    return [direct]
  }

  const resolver = options.resolveSrv ?? ((name: string) => dns.resolveSrv(name))
  const rng = options.rng ?? Math.random

  let records: SrvRecord[]
  try {
    records = await resolver(`_minecraft._tcp.${host}`)
  } catch {
    return [direct]
  }

  if (!records || records.length === 0) {
    return [direct]
  }

  // RFC 2782: a single target of "." means the service is decidedly NOT available at this domain
  if (records.some((r) => r.name.trim() === '.')) {
    throw new ConnectError(`SRV record for ${host} explicitly indicates service unavailable (target=".")`, {
      code: 'SRV_UNAVAILABLE',
      retryable: false,
    })
  }

  // Group by ascending priority
  const byPriority = new Map<number, SrvRecord[]>()
  for (const rec of records) {
    const bucket = byPriority.get(rec.priority) ?? []
    bucket.push(rec)
    byPriority.set(rec.priority, bucket)
  }

  const sortedPriorities = Array.from(byPriority.keys()).sort((a, b) => a - b)
  const targets: SrvTarget[] = []
  for (const prio of sortedPriorities) {
    const group = orderPriorityGroup(byPriority.get(prio)!, rng)
    for (const r of group) {
      const cleanHost = r.name.replace(/\.$/, '')
      targets.push({
        transportHost: cleanHost,
        transportPort: r.port,
        originalServerHost: host,
        handshakePort: r.port,
        fromSrv: true,
      })
    }
  }

  return targets
}
