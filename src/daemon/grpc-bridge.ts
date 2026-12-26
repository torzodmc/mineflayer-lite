import type { BotPool } from '../bot/bot-pool.js'
import type { ClusterPool } from '../cluster/cluster-pool.js'
import type { MetricsRegistry } from '../observability/metrics.js'
import { moduleRef } from '../tasks.js'

export interface GrpcBridgeDependencies {
  readonly pool: BotPool
  readonly cluster?: ClusterPool
  readonly metrics?: MetricsRegistry
  readonly packageVersion: string
}

/**
 * Business-logic handler table matching `proto/mineflayer_lite.proto` (`MineflayerLiteService`).
 * Consumers integrating optional `@grpc/grpc-js` can bind these handlers directly without
 * duplicating REST/daemon orchestration logic.
 */
export function createGrpcServiceHandlers(deps: GrpcBridgeDependencies) {
  return {
    async Health() {
      return {
        ok: true,
        version: deps.packageVersion,
        active_bots: deps.pool.list().length,
      }
    },
    async ListBots() {
      return {
        bots: deps.pool.list().map((b) => ({
          bot_id: b.botId,
          epoch: b.epoch,
          version: b.version,
          state: b.state,
          protocol_state: b.protocolState,
          quarantined: b.quarantineReason !== null,
        })),
      }
    },
    async ConnectBot(req: {
      bot_id?: string
      host: string
      port?: number
      username: string
      version: string
      auth?: 'offline' | 'microsoft' | 'mojang'
      proxy_uri?: string
    }) {
      const bot = await deps.pool.connect({
        botId: req.bot_id || undefined,
        host: req.host,
        port: req.port || 25565,
        username: req.username,
        version: req.version,
        auth: req.auth ?? 'offline',
        ...(req.proxy_uri ? { proxyUri: req.proxy_uri } : {}),
      })
      return {
        bot_id: bot.botId,
        epoch: bot.epoch,
        version: bot.version,
        state: bot.state,
        protocol_state: bot.protocolState,
        quarantined: bot.quarantineReason !== null,
      }
    },
    async DisconnectBot(req: { bot_id: string }) {
      await deps.pool.disconnect(req.bot_id, 'grpc-disconnect')
      return { ok: true, detail: 'disconnected' }
    },
    async SendChat(req: { bot_id: string; message: string }) {
      const bot = deps.pool.get(req.bot_id)
      if (!bot) throw new Error(`Bot '${req.bot_id}' not found`)
      if (req.message.startsWith('/')) {
        await bot.chat.runCommand(req.message)
      } else {
        await bot.chat.sendChat(req.message)
      }
      return { ok: true, detail: 'sent' }
    },
    async GetUiSnapshot(req: { bot_id: string }) {
      const bot = deps.pool.get(req.bot_id)
      if (!bot) throw new Error(`Bot '${req.bot_id}' not found`)
      return { json: JSON.stringify(bot.ui.getSnapshot()) }
    },
    async GetRadar(req: { bot_id: string }) {
      const bot = deps.pool.get(req.bot_id)
      if (!bot) throw new Error(`Bot '${req.bot_id}' not found`)
      return { json: JSON.stringify(bot.radar.getContacts()) }
    },
    async SubmitTask(req: { bot_id: string; file_url: string; export_name?: string; args_json?: string }) {
      const args = req.args_json ? JSON.parse(req.args_json) : {}
      const handle = deps.pool.submitTask({
        botId: req.bot_id,
        ref: moduleRef({ fileUrl: req.file_url, exportName: req.export_name }),
        args,
      })
      const val = await handle.result
      return { json: JSON.stringify(val ?? null) }
    },
    async GetMetrics() {
      deps.metrics?.collectProcessMetrics('daemon')
      const text = deps.cluster
        ? deps.cluster.renderClusterPrometheusMetrics()
        : deps.metrics?.renderPrometheusText() ?? ''
      return { prometheus_text: text }
    },
  }
}
