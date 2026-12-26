import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import http, { type IncomingMessage, type ServerResponse } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { BotPool } from '../bot/bot-pool.js'
import type { ConnectOptions, LiteBot } from '../bot/lite-bot.js'
import type { ClusterPool } from '../cluster/cluster-pool.js'
import { loadFlightDump } from '../diagnostics/flight-replay.js'
import { MetricsRegistry } from '../observability/metrics.js'
import type { PoiCategory, SpatialWorldDb } from '../swarm/world-db.js'
import { moduleRef } from '../tasks.js'
import { assertSafeDaemonBind, verifyBearerToken } from './auth.js'
import { createGrpcServiceHandlers } from './grpc-bridge.js'
import { WsHub } from './ws-hub.js'

export interface DaemonServerOptions {
  readonly host?: string
  readonly port?: number
  readonly authToken?: string
  readonly pool: BotPool
  readonly cluster?: ClusterPool
  readonly metrics?: MetricsRegistry
  readonly worldDb?: SpatialWorldDb
  readonly enableDashboard?: boolean
  readonly dashboardDir?: string
  readonly flightDumpDir?: string
  readonly packageVersion?: string
}

const MIME_TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
}

async function readJsonBody(req: IncomingMessage, maxBytes = 1024 * 1024): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buf.byteLength
    if (total > maxBytes) throw new Error('Request body exceeds max size')
    chunks.push(buf)
  }
  if (total === 0) return {}
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(text),
  })
  res.end(text)
}

function summarizeBot(bot: LiteBot) {
  const pose = bot.controlPlane.getAuthoritativePose()
  return {
    botId: bot.botId,
    epoch: bot.epoch,
    version: bot.version,
    state: bot.state,
    protocolState: bot.protocolState,
    quarantined: bot.quarantineReason !== null,
    quarantineReason: bot.quarantineReason,
    pose: pose ? { x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw, pitch: pose.pitch } : null,
  }
}

function resolveDefaultDashboardDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url))
  const candidates = [
    path.resolve(here, '../assets/dashboard'),
    path.resolve(here, '../../assets/dashboard'),
    path.resolve(process.cwd(), 'assets/dashboard'),
  ]
  for (const dir of candidates) {
    if (existsSync(path.join(dir, 'index.html'))) return dir
  }
  return candidates[0]!
}

/**
 * Authenticated HTTP REST + RFC 6455 WebSocket + gRPC-ready Fleet Daemon (`V2-G13`, `V2-G14`).
 * Refuses any non-loopback bind without an explicit >= 32-char `authToken`.
 */
export class DaemonServer {
  readonly host: string
  readonly requestedPort: number
  readonly wsHub = new WsHub()
  readonly grpcHandlers: ReturnType<typeof createGrpcServiceHandlers>

  private readonly authToken?: string
  private readonly pool: BotPool
  private readonly cluster?: ClusterPool
  private readonly metrics: MetricsRegistry
  private readonly worldDb?: SpatialWorldDb
  private readonly enableDashboard: boolean
  private readonly dashboardDir: string
  private readonly flightDumpDir?: string
  private readonly packageVersion: string

  private readonly server: http.Server
  private listeningPort = 0
  private readonly observedBots = new WeakSet<LiteBot>()

  constructor(options: DaemonServerOptions) {
    this.host = options.host ?? '127.0.0.1'
    this.requestedPort = options.port ?? 8787
    this.authToken = options.authToken
    assertSafeDaemonBind(this.host, this.authToken)

    this.pool = options.pool
    this.cluster = options.cluster
    this.metrics = options.metrics ?? new MetricsRegistry()
    this.worldDb = options.worldDb
    this.enableDashboard = options.enableDashboard ?? false
    this.dashboardDir = path.resolve(options.dashboardDir ?? resolveDefaultDashboardDir())
    this.flightDumpDir = options.flightDumpDir
    this.packageVersion = options.packageVersion ?? '2.0.0'

    this.grpcHandlers = createGrpcServiceHandlers({
      pool: this.pool,
      cluster: this.cluster,
      metrics: this.metrics,
      packageVersion: this.packageVersion,
    })

    this.server = http.createServer((req, res) => {
      void this.handleHttpRequest(req, res)
    })

    this.server.on('upgrade', (req, socket, head) => {
      const urlPath = (req.url ?? '').split('?')[0]
      if (urlPath !== '/ws') {
        socket.write('HTTP/1.1 404 Not Found\r\n\r\n')
        socket.destroy()
        return
      }
      if (!verifyBearerToken(req, this.authToken)) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n')
        socket.destroy()
        return
      }
      this.wsHub.handleUpgrade(req, socket, head)
    })
  }

  get port(): number {
    return this.listeningPort
  }

  async start(): Promise<number> {
    await new Promise<void>((resolve, reject) => {
      this.server.once('error', reject)
      this.server.listen(this.requestedPort, this.host, () => {
        this.server.removeListener('error', reject)
        const addr = this.server.address()
        this.listeningPort = typeof addr === 'object' && addr ? addr.port : this.requestedPort
        resolve()
      })
    })
    return this.listeningPort
  }

  async close(): Promise<void> {
    this.wsHub.closeAll()
    await new Promise<void>((resolve) => {
      this.server.close(() => resolve())
    })
  }

  private wireBotEvents(bot: LiteBot): void {
    if (this.observedBots.has(bot)) return
    this.observedBots.add(bot)
    bot.events.on('state', (ev) => {
      this.wsHub.broadcast('bot.state', { botId: bot.botId, from: ev.from, to: ev.to })
    })
    bot.events.on('disconnected', (ev) => {
      this.wsHub.broadcast('bot.state', {
        botId: bot.botId,
        from: 'IDLE_TIER1',
        to: 'DISCONNECTED',
        reason: String(ev.reason ?? 'disconnected'),
      })
    })
  }

  private async handleHttpRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const method = req.method ?? 'GET'
    const parsedUrl = new URL(req.url ?? '/', `http://${this.host}`)
    const pathname = parsedUrl.pathname

    try {
      // Unauthenticated public endpoints: /health and static /dashboard/* (when enabled)
      if (method === 'GET' && pathname === '/health') {
        sendJson(res, 200, {
          ok: true,
          version: this.packageVersion,
          activeBots: this.pool.list().length,
          wsClients: this.wsHub.clientCount,
        })
        return
      }

      if (this.enableDashboard && method === 'GET' && (pathname === '/dashboard' || pathname.startsWith('/dashboard/'))) {
        await this.serveDashboardAsset(pathname, res)
        return
      }

      // All /api/* and /metrics routes require Bearer authentication when authToken is set
      if (!verifyBearerToken(req, this.authToken)) {
        sendJson(res, 401, { error: 'Unauthorized' })
        return
      }

      if (method === 'GET' && pathname === '/metrics') {
        this.metrics.collectProcessMetrics('daemon')
        this.metrics.setGauge('mflite_bots_active', this.pool.list().length)
        const text = this.cluster
          ? this.cluster.renderClusterPrometheusMetrics()
          : this.metrics.renderPrometheusText()
        res.writeHead(200, { 'content-type': 'text/plain; version=0.0.4; charset=utf-8' })
        res.end(text)
        return
      }

      // Fleet bots endpoints
      if (method === 'GET' && pathname === '/api/v1/bots') {
        sendJson(res, 200, this.pool.list().map(summarizeBot))
        return
      }

      if (method === 'POST' && pathname === '/api/v1/bots') {
        const body = await readJsonBody(req)
        const connectOpts: ConnectOptions = {
          botId: typeof body.botId === 'string' ? body.botId : undefined,
          host: String(body.host ?? '127.0.0.1'),
          port: typeof body.port === 'number' ? body.port : 25565,
          username: String(body.username ?? 'LiteBot'),
          version: String(body.version ?? '1.21.4'),
          auth: (body.auth as 'offline' | 'microsoft' | 'mojang') ?? 'offline',
          ...(typeof body.proxyUri === 'string' ? { proxyUri: body.proxyUri } : {}),
          onChat: (ev) => {
            this.wsHub.broadcast('bot.chat', {
              botId: connectOpts.botId ?? String(body.username ?? ''),
              kind: ev.kind,
              text: ev.component?.text ?? ev.plainMessage ?? '',
            })
          },
        }
        const bot = await this.pool.connect(connectOpts)
        this.wireBotEvents(bot)
        this.wsHub.broadcast('bot.state', { botId: bot.botId, from: 'CONNECTING', to: bot.state })
        sendJson(res, 201, summarizeBot(bot))
        return
      }

      const botMatch = pathname.match(/^\/api\/v1\/bots\/([^/]+)(?:\/([^/]+))?$/)
      if (botMatch) {
        const botId = decodeURIComponent(botMatch[1]!)
        const sub = botMatch[2]
        const bot = this.pool.get(botId)
        if (!bot) {
          sendJson(res, 404, { error: `Bot '${botId}' not found` })
          return
        }

        if (!sub && method === 'DELETE') {
          await this.pool.disconnect(botId, 'api-disconnect')
          sendJson(res, 200, { ok: true, botId })
          return
        }
        if (sub === 'chat' && method === 'POST') {
          const body = await readJsonBody(req)
          const message = String(body.message ?? '')
          if (message.startsWith('/')) {
            await bot.chat.runCommand(message)
          } else {
            await bot.chat.sendChat(message)
          }
          sendJson(res, 200, { ok: true })
          return
        }
        if (sub === 'ui' && method === 'GET') {
          sendJson(res, 200, bot.ui.getSnapshot())
          return
        }
        if (sub === 'radar' && method === 'GET') {
          const radius = parsedUrl.searchParams.get('radius')
          sendJson(res, 200, bot.radar.getContacts(radius ? Number(radius) : undefined))
          return
        }
        if (sub === 'inventory' && method === 'GET') {
          sendJson(res, 200, {
            playerSlots: bot.chest.playerSlots,
            cursor: bot.chest.cursor,
            currentWindow: bot.chest.current,
          })
          return
        }
        if (sub === 'tasks' && method === 'POST') {
          const body = await readJsonBody(req)
          const refObj = body.ref as { fileUrl: string; exportName?: string } | undefined
          if (!refObj?.fileUrl) {
            sendJson(res, 400, { error: 'Missing ref.fileUrl' })
            return
          }
          const handle = this.pool.submitTask({
            botId,
            ref: moduleRef({ fileUrl: refObj.fileUrl, exportName: refObj.exportName }),
            args: body.args ?? {},
          })
          const result = await handle.result
          sendJson(res, 200, { ok: true, taskId: handle.taskId, result })
          return
        }
      }

      // WorldDB POI query
      if (method === 'GET' && pathname === '/api/v1/world/pois') {
        if (!this.worldDb) {
          sendJson(res, 200, [])
          return
        }
        const dim = parsedUrl.searchParams.get('dimension') ?? 'minecraft:overworld'
        const cat = (parsedUrl.searchParams.get('category') as PoiCategory | null) ?? undefined
        const x = Number(parsedUrl.searchParams.get('x') ?? 0)
        const y = Number(parsedUrl.searchParams.get('y') ?? 64)
        const z = Number(parsedUrl.searchParams.get('z') ?? 0)
        const limit = Number(parsedUrl.searchParams.get('limit') ?? 50)
        sendJson(res, 200, this.worldDb.findNearestPoi(dim, { x, y, z }, cat, limit))
        return
      }

      // Flight dump list & timeline JSON for visual replay UI
      if (method === 'GET' && pathname === '/api/v1/flights') {
        if (!this.flightDumpDir) {
          sendJson(res, 200, [])
          return
        }
        const files = (await readdir(this.flightDumpDir)).filter((f) => f.endsWith('.mflite')).sort()
        sendJson(res, 200, files)
        return
      }

      const flightMatch = pathname.match(/^\/api\/v1\/flights\/([^/]+)$/)
      if (method === 'GET' && flightMatch) {
        if (!this.flightDumpDir) {
          sendJson(res, 404, { error: 'Flight dump directory not configured' })
          return
        }
        const filename = decodeURIComponent(flightMatch[1]!)
        if (filename.includes('..') || filename.includes('/') || filename.includes('\\') || !filename.endsWith('.mflite')) {
          sendJson(res, 403, { error: 'Invalid flight dump filename' })
          return
        }
        const dump = await loadFlightDump(path.join(this.flightDumpDir, filename))
        sendJson(res, 200, dump)
        return
      }

      sendJson(res, 404, { error: `Not found: ${method} ${pathname}` })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      sendJson(res, 500, { error: msg })
    }
  }

  private async serveDashboardAsset(pathname: string, res: ServerResponse): Promise<void> {
    const rawRel = pathname === '/dashboard' || pathname === '/dashboard/' ? 'index.html' : pathname.slice('/dashboard/'.length)
    let decoded: string
    try {
      decoded = decodeURIComponent(rawRel)
    } catch {
      sendJson(res, 403, { error: 'Forbidden path' })
      return
    }
    if (decoded.includes('..') || decoded.includes('\\') || path.isAbsolute(decoded)) {
      sendJson(res, 403, { error: 'Path traversal blocked' })
      return
    }
    const target = path.resolve(this.dashboardDir, decoded)
    const rootWithSep = this.dashboardDir.endsWith(path.sep) ? this.dashboardDir : this.dashboardDir + path.sep
    if (target !== this.dashboardDir && !target.startsWith(rootWithSep)) {
      sendJson(res, 403, { error: 'Path traversal blocked' })
      return
    }
    try {
      const bytes = await readFile(target)
      const ext = path.extname(target).toLowerCase()
      res.writeHead(200, {
        'content-type': MIME_TYPES[ext] ?? 'application/octet-stream',
        'content-length': bytes.byteLength,
      })
      res.end(bytes)
    } catch {
      sendJson(res, 404, { error: 'Dashboard asset not found' })
    }
  }
}
