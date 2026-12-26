import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createBotPool } from '../bot/bot-pool.js'
import { MetricsRegistry } from '../observability/metrics.js'
import { createWorkerLaunchSpec } from '../tier2/launch-spec.js'
import type { ParentToShardMessage, ShardToParentMessage } from './shard-protocol.js'

const shardId = process.env.MFLITE_SHARD_ID ?? `shard-${process.pid}`
const maxConcurrentWorkers = Math.max(1, Number.parseInt(process.env.MFLITE_SHARD_MAX_WORKERS ?? '2', 10))
const sharedChunksEnabled = process.env.MFLITE_SHARD_SHARED_CHUNKS !== '0'
const workerEntryPath = process.env.MFLITE_WORKER_ENTRY_PATH
  ? path.resolve(process.env.MFLITE_WORKER_ENTRY_PATH)
  : path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../tier2/worker-entry.js')

const workerLaunchSpec = createWorkerLaunchSpec('compiled', {
  entryUrl: pathToFileURL(workerEntryPath),
})

const metrics = new MetricsRegistry()
const pool = createBotPool({
  maxConcurrentWorkers,
  metrics,
  ...(sharedChunksEnabled ? { sharedChunks: { clusterId: shardId } } : {}),
})

function sendToParent(msg: ShardToParentMessage): void {
  if (typeof process.send === 'function' && process.connected) {
    process.send(msg)
  }
}

function publishStats(): void {
  const mem = process.memoryUsage()
  metrics.collectProcessMetrics(shardId)
  sendToParent({
    kind: 'SHARD_STATS',
    shardId,
    pid: process.pid,
    botIds: pool.list().map((b) => b.botId),
    rssBytes: mem.rss,
    heapUsedBytes: mem.heapUsed,
    activeWorkers: pool.activeWorkerCount,
    queuedTasks: pool.queuedTaskCount,
  })
}

const statsTimer = setInterval(publishStats, 1000)
statsTimer.unref?.()

process.on('message', (raw: unknown) => {
  const msg = raw as ParentToShardMessage
  if (!msg || typeof msg !== 'object' || typeof msg.kind !== 'string') return

  void (async () => {
    try {
      switch (msg.kind) {
        case 'SHARD_CONNECT_BOT': {
          const bot = await pool.connect({
            ...msg.spec,
            workerLaunchSpec,
          })
          bot.events.on('disconnected', (ev) => {
            sendToParent({
              kind: 'SHARD_BOT_EVENT',
              shardId,
              botId: bot.botId,
              eventType: 'disconnected',
              detail: String(ev.reason ?? 'disconnected'),
            })
            publishStats()
          })
          publishStats()
          sendToParent({
            kind: 'SHARD_RESPONSE',
            reqId: msg.reqId,
            ok: true,
            value: { botId: bot.botId, shardId, epoch: bot.epoch },
          })
          break
        }

        case 'SHARD_DISCONNECT_BOT': {
          await pool.disconnect(msg.botId, msg.reason ?? 'shard-disconnect')
          publishStats()
          sendToParent({ kind: 'SHARD_RESPONSE', reqId: msg.reqId, ok: true, value: true })
          break
        }

        case 'SHARD_SUBMIT_TASK': {
          const handle = pool.submitTask({
            botId: msg.botId,
            ref: msg.ref,
            args: msg.args,
          })
          const result = await handle.result
          sendToParent({ kind: 'SHARD_RESPONSE', reqId: msg.reqId, ok: true, value: result })
          break
        }

        case 'SHARD_GET_METRICS': {
          metrics.collectProcessMetrics(shardId)
          sendToParent({
            kind: 'SHARD_RESPONSE',
            reqId: msg.reqId,
            ok: true,
            value: metrics.renderPrometheusText(),
          })
          break
        }

        case 'SHARD_DRAIN': {
          clearInterval(statsTimer)
          await pool.close({ timeoutMs: msg.timeoutMs, reason: 'shard-drain' })
          sendToParent({ kind: 'SHARD_DRAINED', reqId: msg.reqId, shardId })
          setTimeout(() => process.exit(0), 20).unref?.()
          break
        }
      }
    } catch (err) {
      const e = err instanceof Error ? err : new Error(String(err))
      const code = (e as { code?: string }).code
      sendToParent({
        kind: 'SHARD_RESPONSE',
        reqId: msg.reqId,
        ok: false,
        error: { name: e.name, message: e.message, ...(code ? { code } : {}) },
      })
    }
  })()
})

// Self-terminate cleanly if supervisor IPC channel closes unexpectedly (prevents orphan shards!)
process.on('disconnect', () => {
  clearInterval(statsTimer)
  void pool.close({ timeoutMs: 1000, reason: 'parent-disconnect' }).finally(() => {
    process.exit(0)
  })
})

sendToParent({ kind: 'SHARD_HELLO', shardId, pid: process.pid })
publishStats()
