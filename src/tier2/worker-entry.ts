import { createHash } from 'node:crypto'
import { parentPort, workerData, type MessagePort } from 'node:worker_threads'
import mineflayer, { type Bot } from 'mineflayer'
import { serializeWireError } from '../core/errors.js'
import type { EpochId, ProtocolState, Seq } from '../core/types.js'
import {
  assertValidEnvelope,
  createEnvelope,
  type BridgeEnvelope,
  type CommitPayload,
  type HelloPayload,
  type LifecyclePayload,
  type MainErrorPayload,
  type MainResponsePayload,
  type PacketEndPayload,
  type PacketPayload,
  type RevokePayload,
  type SnapshotBeginPayload,
  type SnapshotEndPayload,
  type StatePayload,
  type TaskCancelPayload,
  type TaskRunPayload,
  type WorkerToParentKind,
} from './protocol.js'
import { VirtualNmpClient } from './virtual-nmp-client.js'
import { buildReplayAdapterPlugins } from './mineflayer-adapters.js'
import {
  awaitInjectionAndAssertProviders,
  buildCreateBotPluginsMap,
  resolveAndOrderPlugins,
  type ResolvedPluginPlan,
} from './plugin-loader.js'
import { WorkerTaskRunner } from './task-runner.js'
import { SabRingConsumer, type SabRingDescriptor } from './sab-ring.js'

interface WorkerBootstrapData {
  readonly epoch: EpochId
  readonly generation: bigint
  readonly bridgePort?: MessagePort
  readonly sabRing?: SabRingDescriptor
  readonly heartbeatIntervalMs?: number
}

const data = (workerData ?? {}) as WorkerBootstrapData
const port: MessagePort | null = data.bridgePort ?? parentPort

if (!port) {
  throw new Error('worker-entry.ts must run inside a Node worker_threads Worker with a MessagePort')
}

const epoch: EpochId = data.epoch
const generation: bigint = typeof data.generation === 'bigint' ? data.generation : BigInt(data.generation ?? 1)
let outSeq = 0n
let writeReqCounter = 0
let chatRpcCounter = 0

let client: VirtualNmpClient | null = null
let bot: Bot | null = null
let taskRunner: WorkerTaskRunner | null = null
let pluginPlan: ResolvedPluginPlan | null = null

let replaying = true
let snapshotDigest = createHash('sha256')
let spawnCount = 0
let lastAppliedSeq: Seq = '0'
let heartbeatTimer: NodeJS.Timeout | null = null
let disposing = false
const sabConsumer: SabRingConsumer | null = data.sabRing ? new SabRingConsumer(data.sabRing) : null

function drainSabRing(maxFenceSeqExclusive?: number): void {
  if (!sabConsumer || !client) return
  sabConsumer.drainAvailable((frame) => {
    if (frame.kind === 'PACKET') {
      lastAppliedSeq = frame.seq
      const res = client!.deliverPacketBody(frame.seq, frame.state, frame.payload)
      client!.finishPacket(frame.seq)
      if (frame.isSnapshot) {
        snapshotDigest.update(`PKT:${res.name}:${frame.seq};`)
      }
      send('CREDITS', { packets: 1, bytes: frame.payload.byteLength })
    }
  }, Number.MAX_SAFE_INTEGER, maxFenceSeqExclusive)
}

function send<K extends WorkerToParentKind, P>(type: K, payload: P): void {
  if (!port) return
  const state: ProtocolState = client?.state ?? 'play'
  const env = createEnvelope(epoch, generation, ++outSeq, state, type, payload)
  port.postMessage(env)
}

function startHeartbeat(intervalMs: number): void {
  if (heartbeatTimer) clearInterval(heartbeatTimer)
  heartbeatTimer = setInterval(() => {
    send('HEARTBEAT', { tsMonoMs: performance.now(), appliedSeq: lastAppliedSeq })
  }, intervalMs)
  heartbeatTimer.unref?.()
}

async function handleHello(payload: HelloPayload): Promise<void> {
  pluginPlan = await resolveAndOrderPlugins(payload.plugins, {
    trustedRoots: payload.trustedRoots,
    dedicatedIsolate: payload.dedicatedIsolate,
  })

  client = new VirtualNmpClient({
    epoch,
    generation,
    version: payload.version,
    protocolVersion: payload.protocolVersion,
    username: payload.username,
    uuid: payload.uuid,
    initialState: 'login',
    onOutboundWrite: (w) => {
      send('WRITE', {
        wseq: w.wseq,
        requestId: `w-${generation.toString()}-${++writeReqCounter}`,
        name: w.name,
        state: w.state,
        rawBody: w.rawBody,
        afterIn: w.afterIn,
        recoverySummary: w.recoverySummary,
      })
    },
    onChatRpc: (message, afterIn) => {
      send('CHAT_RPC', {
        rpcId: `chat-${generation.toString()}-${++chatRpcCounter}`,
        message,
        afterIn,
      })
    },
  })
  client.setMuted(true)

  const adapterPlugins = buildReplayAdapterPlugins({
    version: payload.version,
    initialUseItemSequence: payload.protocolLocal?.useItemSequence,
    initialSelectedSlot: payload.protocolLocal?.effectiveSelectedSlot,
    isReplaying: () => replaying,
  })
  const pluginsMap = buildCreateBotPluginsMap(pluginPlan, adapterPlugins)

  // Construct real Mineflayer Bot bound to VirtualNmpClient with physics disabled until COMMIT!
  bot = mineflayer.createBot({
    client: client as unknown as import('minecraft-protocol').Client,
    username: payload.username,
    version: payload.version,
    hideErrors: true,
    physicsEnabled: false,
    checkTimeoutInterval: 0,
    plugins: pluginsMap as unknown as Record<string, boolean>,
  } as Parameters<typeof mineflayer.createBot>[0])

  bot.on('spawn', () => {
    if (replaying) spawnCount++
  })

  await awaitInjectionAndAssertProviders(bot, pluginPlan, 10000)

  taskRunner = new WorkerTaskRunner({
    bot,
    trustedRoots: payload.trustedRoots,
    sink: {
      sendProgress: (taskId, progress) => send('TASK_PROGRESS', { taskId, progress }),
      sendResult: (taskId, value) => send('TASK_RESULT', { taskId, value }),
      sendError: (taskId, error) => send('TASK_ERROR', { taskId, error }),
      sendCancelled: (taskId, reason) => send('TASK_CANCELLED', { taskId, reason }),
      sendCancelAck: (taskId) => send('TASK_CANCEL_ACK', { taskId }),
      sendMainRequest: (req) => send('MAIN_REQUEST', req),
    },
  })

  startHeartbeat(data.heartbeatIntervalMs ?? 1000)
  send('BOOTSTRAPPED', {
    pluginsLoaded: pluginPlan.entries.map((e) => e.spec.package),
  })
}

async function handleDispose(reason?: string): Promise<void> {
  if (disposing) return
  disposing = true
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer)
    heartbeatTimer = null
  }
  taskRunner?.cancelAll(reason ?? 'dehydrate')

  if (bot) {
    try {
      bot.physicsEnabled = false
      bot.clearControlStates?.()
      if (pluginPlan) {
        await pluginPlan.quiesceAll(bot)
      }
      const pf = (bot as unknown as { pathfinder?: { stop?: () => void } }).pathfinder
      pf?.stop?.()
      const webInv = (bot as unknown as { webInventory?: { stop?: () => Promise<void> | void } }).webInventory
      if (webInv?.stop) await Promise.resolve(webInv.stop()).catch(() => {})
    } catch {
      // Best-effort plugin quiesce
    }
  }

  const wMax = client?.getLastWseq() ?? 0n
  client?.setMuted(true)
  client?.end(reason ?? 'dehydrate')

  send('QUIESCED', {
    drainSeq: lastAppliedSeq,
    wMax,
  })
}

// Serialize inbound message handling so async HELLO finishes before snapshot packets run
let queue = Promise.resolve()

port.on('message', (raw: unknown) => {
  queue = queue
    .then(async () => {
      const env: BridgeEnvelope = assertValidEnvelope(raw, { epoch, generation })
      // Drain ONLY SAB ring frames written prior to this MessagePort envelope's seq (fence) so SAB never overtakes MessagePort!
      if (env.type !== 'HELLO' && env.type !== 'SNAPSHOT_BEGIN') {
        drainSabRing(Number(env.seq))
      }
      switch (env.type) {
        case 'HELLO':
          await handleHello(env.payload as HelloPayload)
          break

        case 'SNAPSHOT_BEGIN': {
          const p = env.payload as SnapshotBeginPayload
          replaying = true
          spawnCount = 0
          snapshotDigest = createHash('sha256')
          snapshotDigest.update(`SNAP:${p.boundarySeq};`)
          client?.setMuted(true)
          if (bot) bot.physicsEnabled = false
          break
        }

        case 'STATE': {
          const p = env.payload as StatePayload
          client?.applyStateRecord(p.from, p.to)
          snapshotDigest.update(`STATE:${p.to};`)
          break
        }

        case 'PACKET': {
          const p = env.payload as PacketPayload
          lastAppliedSeq = p.inSeq
          if (client) {
            client.deliverPacketBody(p.inSeq, p.packetState, p.rawBody)
          }
          if (p.isSnapshot) {
            snapshotDigest.update(`PKT:${p.name}:${p.inSeq};`)
          }
          // Replenish inbound flow-control credit
          send('CREDITS', { packets: 1, bytes: p.rawBody.byteLength })
          break
        }

        case 'PACKET_END': {
          const p = env.payload as PacketEndPayload
          client?.finishPacket(p.inSeq)
          break
        }

        case 'LIFECYCLE': {
          const p = env.payload as LifecyclePayload
          client?.deliverLifecycle(p.event, p.reason)
          break
        }

        case 'SNAPSHOT_END': {
          const p = env.payload as SnapshotEndPayload
          send('APPLIED', { boundarySeq: p.boundarySeq, appliedSeq: lastAppliedSeq })
          send('READY', {
            appliedSeq: lastAppliedSeq,
            mutedWatermark: client?.getMutedWatermark() ?? 0n,
            recoveryDigest: snapshotDigest.digest('hex').slice(0, 24),
            spawnCount,
            entityId: bot?.entity?.id ?? null,
            alive: typeof bot?.health === 'number' ? bot.health > 0 : false,
            pluginsLoaded: pluginPlan?.entries.map((e) => e.spec.package) ?? [],
          })
          break
        }

        case 'COMMIT': {
          const p = env.payload as CommitPayload
          replaying = false
          client?.setMuted(false)
          if (bot && p.enablePhysics) {
            bot.physicsEnabled = true
          }
          break
        }

        case 'REVOKE': {
          const p = env.payload as RevokePayload
          client?.setMuted(true)
          if (bot) bot.physicsEnabled = false
          await handleDispose(p.reason ?? 'revoked')
          break
        }

        case 'TASK_RUN': {
          const p = env.payload as TaskRunPayload
          // Do not block the bridge message loop while task executes!
          void taskRunner?.startTask(p)
          break
        }

        case 'TASK_CANCEL': {
          const p = env.payload as TaskCancelPayload
          taskRunner?.cancelTask(p.taskId, p.reason)
          break
        }

        case 'MAIN_RESPONSE': {
          const p = env.payload as MainResponsePayload
          taskRunner?.handleMainResponse(p.callId, p.value)
          break
        }

        case 'MAIN_ERROR': {
          const p = env.payload as MainErrorPayload
          taskRunner?.handleMainError(p.callId, p.error)
          break
        }

        case 'DISPOSE': {
          const p = (env.payload ?? {}) as { reason?: string }
          await handleDispose(p.reason)
          break
        }

        case 'DISPOSITION':
        case 'CHAT_RPC_RESULT':
        case 'CREDITS':
        case 'MAIN_PROGRESS':
        case 'SAB_NOTIFY':
          break
      }
    })
    .catch((err) => {
      send('ERROR', { error: serializeWireError(err) })
    })
})

process.on('uncaughtException', (err) => {
  try {
    send('ERROR', { error: serializeWireError(err), fatal: true })
  } catch {
    // ignore
  }
  process.exit(1)
})

process.on('unhandledRejection', (reason) => {
  try {
    send('ERROR', { error: serializeWireError(reason), fatal: true })
  } catch {
    // ignore
  }
  process.exit(1)
})
