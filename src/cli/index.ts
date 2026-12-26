#!/usr/bin/env node
import { createBotPool } from '../bot/bot-pool.js'
import { DaemonServer } from '../daemon/server.js'
import { loadFlightDump } from '../diagnostics/flight-replay.js'
import { PACKAGE_VERSION } from '../index.js'
import { MetricsRegistry } from '../observability/metrics.js'
import { renderTopView, type FleetTopSnapshot } from './top-view.js'

function getArg(args: readonly string[], flag: string): string | undefined {
  const idx = args.indexOf(flag)
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1]
  return undefined
}

function hasFlag(args: readonly string[], flag: string): boolean {
  return args.includes(flag)
}

function printHelp(): void {
  console.log(`mineflayer-lite CLI v${PACKAGE_VERSION}

Usage:
  mflite daemon start [--host 127.0.0.1] [--port 8787] [--token <32+chars>] [--dashboard] [--flight-dir <dir>]
  mflite bots list [--url http://127.0.0.1:8787] [--token <token>]
  mflite top [--url http://127.0.0.1:8787] [--token <token>] [--once]
  mflite replay <file.mflite> [--summary]
  mflite --version
  mflite --help
`)
}

async function cmdDaemonStart(args: readonly string[]): Promise<void> {
  const host = getArg(args, '--host') ?? '127.0.0.1'
  const port = Number.parseInt(getArg(args, '--port') ?? '8787', 10)
  const authToken = getArg(args, '--token') ?? process.env.MFLITE_DAEMON_TOKEN
  const enableDashboard = hasFlag(args, '--dashboard')
  const flightDumpDir = getArg(args, '--flight-dir')
  const metrics = new MetricsRegistry()
  const pool = createBotPool({ metrics })
  const daemon = new DaemonServer({
    host,
    port,
    authToken,
    pool,
    metrics,
    enableDashboard,
    flightDumpDir,
    packageVersion: PACKAGE_VERSION,
  })
  const boundPort = await daemon.start()
  console.log(`mineflayer-lite daemon listening on http://${host}:${boundPort}${enableDashboard ? ` (dashboard at /dashboard/)` : ''}`)

  const shutdown = async () => {
    await daemon.close()
    await pool.close()
    process.exit(0)
  }
  process.on('SIGINT', () => void shutdown())
  process.on('SIGTERM', () => void shutdown())
}

async function cmdBotsList(args: readonly string[]): Promise<void> {
  const baseUrl = (getArg(args, '--url') ?? 'http://127.0.0.1:8787').replace(/\/$/, '')
  const token = getArg(args, '--token') ?? process.env.MFLITE_DAEMON_TOKEN
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {}
  const res = await fetch(`${baseUrl}/api/v1/bots`, { headers })
  if (!res.ok) {
    console.error(`HTTP ${res.status}: ${await res.text()}`)
    process.exit(1)
  }
  console.log(JSON.stringify(await res.json(), null, 2))
}

async function cmdTop(args: readonly string[]): Promise<void> {
  const baseUrl = (getArg(args, '--url') ?? 'http://127.0.0.1:8787').replace(/\/$/, '')
  const token = getArg(args, '--token') ?? process.env.MFLITE_DAEMON_TOKEN
  const once = hasFlag(args, '--once')
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {}

  const renderOnce = async () => {
    const res = await fetch(`${baseUrl}/api/v1/bots`, { headers })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const bots = (await res.json()) as Array<{
      botId: string
      version: string
      state: string
      quarantined: boolean
    }>
    const mem = process.memoryUsage()
    const snap: FleetTopSnapshot = {
      timestampIso: new Date().toISOString(),
      shards: [
        {
          shardId: 'daemon',
          pid: process.pid,
          rssBytes: mem.rss,
          heapUsedBytes: mem.heapUsed,
          botCount: bots.length,
          activeWorkers: bots.filter((b) => b.state === 'ACTIVE_TIER2').length,
        },
      ],
      bots: bots.map((b) => ({
        botId: b.botId,
        username: b.botId,
        tier: b.state === 'ACTIVE_TIER2' ? 'T2' : 'T1',
        state: b.state,
        quarantined: b.quarantined,
        version: b.version,
      })),
      recentLogs: [],
    }
    if (!once) process.stdout.write('\x1b[2J\x1b[H')
    process.stdout.write(renderTopView(snap, { cols: process.stdout.columns || 100, color: process.stdout.isTTY }))
  }

  await renderOnce()
  if (!once) {
    setInterval(() => {
      void renderOnce().catch(() => {})
    }, 1000)
  }
}

async function cmdReplay(args: readonly string[]): Promise<void> {
  const filePath = args[0]
  if (!filePath) {
    console.error('Usage: mflite replay <file.mflite> [--summary]')
    process.exit(1)
  }
  const dump = await loadFlightDump(filePath)
  if (hasFlag(args, '--summary')) {
    console.log(
      JSON.stringify({
        format: dump.format,
        botId: dump.botId,
        epoch: dump.epoch,
        version: dump.version,
        protocolVersion: dump.protocolVersion,
        trigger: dump.trigger,
        createdAtIso: dump.createdAtIso,
        droppedEntries: dump.droppedEntries,
        entries: dump.entries.length,
        sha256: dump.sha256,
      }),
    )
    return
  }
  console.log(JSON.stringify(dump, null, 2))
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  if (args.length === 0 || hasFlag(args, '--help') || hasFlag(args, '-h')) {
    printHelp()
    return
  }
  if (hasFlag(args, '--version') || hasFlag(args, '-v')) {
    console.log(PACKAGE_VERSION)
    return
  }

  const [cmd, sub, ...rest] = args
  if (cmd === 'daemon' && sub === 'start') {
    await cmdDaemonStart(rest)
  } else if (cmd === 'bots' && sub === 'list') {
    await cmdBotsList(rest)
  } else if (cmd === 'top') {
    await cmdTop(args.slice(1))
  } else if (cmd === 'replay') {
    await cmdReplay(args.slice(1))
  } else {
    console.error(`Unknown command: ${args.join(' ')}`)
    printHelp()
    process.exit(1)
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err))
  process.exit(1)
})
