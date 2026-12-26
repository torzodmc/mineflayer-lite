export interface TopShardRow {
  readonly shardId: string
  readonly pid: number
  readonly rssBytes: number
  readonly heapUsedBytes: number
  readonly botCount: number
  readonly activeWorkers: number
}

export interface TopBotRow {
  readonly botId: string
  readonly username: string
  readonly tier: 'T0' | 'T1' | 'T2'
  readonly state: string
  readonly health?: number
  readonly quarantined: boolean
  readonly version: string
  readonly proxy?: string
}

export interface FleetTopSnapshot {
  readonly timestampIso: string
  readonly shards: readonly TopShardRow[]
  readonly bots: readonly TopBotRow[]
  readonly recentLogs: readonly string[]
}

export interface TopViewRenderOptions {
  readonly cols?: number
  readonly color?: boolean
}

function fmtMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function pad(str: string, width: number): string {
  if (str.length >= width) return str.slice(0, width)
  return str + ' '.repeat(width - str.length)
}

/**
 * Pure deterministic ANSI renderer for `mflite top` live terminal fleet dashboard (`V2-G13`).
 */
export function renderTopView(
  snapshot: FleetTopSnapshot,
  opts: TopViewRenderOptions = {},
): string {
  const cols = Math.max(60, opts.cols ?? 100)
  const color = opts.color ?? true
  const bold = (s: string) => (color ? `\x1b[1m${s}\x1b[0m` : s)
  const warn = (s: string) => (color ? `\x1b[33m${s}\x1b[0m` : s)
  const err = (s: string) => (color ? `\x1b[31m${s}\x1b[0m` : s)
  const ok = (s: string) => (color ? `\x1b[32m${s}\x1b[0m` : s)

  const hr = '-'.repeat(cols)
  const lines: string[] = []
  lines.push(bold(`mineflayer-lite top  |  ${snapshot.timestampIso}  |  shards=${snapshot.shards.length} bots=${snapshot.bots.length}`))
  lines.push(hr)

  lines.push(bold('SHARDS'))
  lines.push(`${pad('SHARD', 14)} ${pad('PID', 8)} ${pad('RSS', 12)} ${pad('HEAP', 12)} ${pad('BOTS', 6)} ${pad('WORKERS', 8)}`)
  for (const s of snapshot.shards) {
    lines.push(
      `${pad(s.shardId, 14)} ${pad(String(s.pid), 8)} ${pad(fmtMb(s.rssBytes), 12)} ${pad(fmtMb(s.heapUsedBytes), 12)} ${pad(String(s.botCount), 6)} ${pad(String(s.activeWorkers), 8)}`,
    )
  }
  lines.push(hr)

  lines.push(bold('BOTS'))
  lines.push(`${pad('BOT_ID', 14)} ${pad('USER', 14)} ${pad('VER', 8)} ${pad('TIER', 6)} ${pad('HP', 6)} ${pad('STATE', 18)} FLAGS`)
  for (const b of snapshot.bots) {
    const tierTxt = b.tier === 'T2' ? warn(pad(b.tier, 6)) : ok(pad(b.tier, 6))
    const flagTxt = b.quarantined ? err('QUARANTINE') : 'OK'
    const hpTxt = b.health !== undefined ? b.health.toFixed(1) : '-'
    lines.push(
      `${pad(b.botId, 14)} ${pad(b.username, 14)} ${pad(b.version, 8)} ${tierTxt} ${pad(hpTxt, 6)} ${pad(b.state, 18)} ${flagTxt}`,
    )
  }

  if (snapshot.recentLogs.length > 0) {
    lines.push(hr)
    lines.push(bold('RECENT EVENTS'))
    for (const entry of snapshot.recentLogs.slice(-8)) {
      lines.push(entry.slice(0, cols))
    }
  }

  return lines.join('\n') + '\n'
}
