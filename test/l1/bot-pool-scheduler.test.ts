import test from 'node:test'
import assert from 'node:assert/strict'
import { BotPoolImpl } from '../../src/bot/bot-pool.js'
import type { LiteBot } from '../../src/bot/lite-bot.js'
import type { HydrationHandle } from '../../src/tier2/handoff-manager.js'
import { moduleRef } from '../../src/tasks.js'
import {
  AdmissionQueueFullError,
  ProtocolCapabilityError,
  QueueFullError,
  TaskCancelledError,
} from '../../src/core/errors.js'

function createFakeBot(
  botId: string,
  events: string[],
  opts: { taskDelayMs?: number } = {},
): LiteBot {
  let state: LiteBot['state'] = 'IDLE_TIER1'
  let dehydrateCount = 0
  let hydrateCount = 0

  const fakeBot = {
    botId,
    get state() {
      return state
    },
    epoch: `ep-${botId}`,
    version: '1.21.4',
    protocolState: 'play',
    async hydrate() {
      hydrateCount++
      state = 'ACTIVE_TIER2'
      events.push(`hydrate:${botId}:${hydrateCount}`)
      const handle: HydrationHandle = {
        epoch: `ep-${botId}`,
        generation: BigInt(hydrateCount),
        readyReport: {
          appliedSeq: '1',
          mutedWatermark: 0n,
          recoveryDigest: 'abc',
          spawnCount: 1,
          entityId: 1,
          alive: true,
          pluginsLoaded: [],
        },
        isActive: true,
        runTask<A, R>(_ref: unknown, args: A) {
          let cancelReject: ((e: Error) => void) | null = null
          let timer: NodeJS.Timeout | null = null
          const result = new Promise<R>((resolve, reject) => {
            cancelReject = reject
            events.push(`start:${botId}:${JSON.stringify(args)}`)
            timer = setTimeout(() => {
              events.push(`done:${botId}:${JSON.stringify(args)}`)
              resolve(args as unknown as R)
            }, opts.taskDelayMs ?? 35)
          })
          return {
            taskId: `t-${botId}`,
            result,
            onProgress: () => () => {},
            cancel: (reason?: string) => {
              if (timer) clearTimeout(timer)
              cancelReject?.(new TaskCancelledError(reason ?? 'cancelled'))
            },
          }
        },
        async dehydrate() {
          await fakeBot.dehydrate()
        },
      }
      return handle
    },
    async dehydrate() {
      if (state !== 'ACTIVE_TIER2') return
      dehydrateCount++
      state = 'IDLE_TIER1'
      events.push(`dehydrate:${botId}:${dehydrateCount}`)
    },
    async disconnect() {
      state = 'DISCONNECTED'
      events.push(`disconnect:${botId}`)
    },
  }
  return fakeBot as unknown as LiteBot
}

test('G6: BotPool enforces maxConcurrentWorkers=2 FIFO, rejects priority in fifo mode, honors priority mode, backpressure, cancellation phases, and idle TTL dehydration', async () => {
  const events: string[] = []
  const pool = new BotPoolImpl({
    maxConcurrentWorkers: 2,
    maxConcurrentHydrations: 2,
    discipline: 'fifo',
    maxQueuedTasks: 6,
    perBotMaxQueuedTasks: 4,
    maxAdmissionWaiters: 1,
    defaultBackpressure: 'reject',
    defaultWorkerIdleTtlMs: 60,
  })

  for (let i = 0; i < 4; i++) {
    pool.registerBot(createFakeBot(`b${i}`, events, { taskDelayMs: 40 }))
  }

  const ref = moduleRef({ fileUrl: 'file:///fake-task.js' })

  // 1. FIFO rejects priority option
  assert.throws(
    () => pool.submitTask({ botId: 'b0', ref, args: { k: 1 }, priority: 5 }),
    ProtocolCapabilityError,
  )

  // 2. Submit 4 tasks across 4 bots -> max 2 active concurrently, all settle cleanly
  const handles = [0, 1, 2, 3].map((i) =>
    pool.submitTask<{ i: number }, { i: number }>({ botId: `b${i}`, ref, args: { i } }),
  )
  assert.ok(pool.activeWorkerCount <= 2)
  const results = await Promise.all(handles.map((h) => h.result))
  assert.deepEqual(results, [{ i: 0 }, { i: 1 }, { i: 2 }, { i: 3 }])

  // 3. Wait for idle TTL -> graceful dehydration frees all slots
  await new Promise((r) => setTimeout(r, 140))
  assert.equal(pool.activeWorkerCount, 0)
  assert.ok(events.some((e) => e.startsWith('dehydrate:')))

  // 4. Priority discipline + backpressure reject/wait + admission & queued cancellation phases
  const pEvents: string[] = []
  const pPool = new BotPoolImpl({
    maxConcurrentWorkers: 1,
    discipline: 'priority',
    maxQueuedTasks: 2,
    perBotMaxQueuedTasks: 2,
    maxAdmissionWaiters: 1,
    defaultBackpressure: 'reject',
    defaultWorkerIdleTtlMs: 20,
  })
  pPool.registerBot(createFakeBot('p0', pEvents, { taskDelayMs: 80 }))

  const tRunning = pPool.submitTask({ botId: 'p0', ref, args: 'running', priority: 1 })
  await new Promise((r) => setTimeout(r, 10)) // let tRunning start hydrating/running
  const tLow = pPool.submitTask({ botId: 'p0', ref, args: 'low', priority: 1 })
  const tHigh = pPool.submitTask({ botId: 'p0', ref, args: 'high', priority: 10 })

  // Queue is now full (2/2): reject backpressure throws QueueFullError
  assert.throws(() => pPool.submitTask({ botId: 'p0', ref, args: 'overflow' }), QueueFullError)

  // Wait backpressure parks in admission (1/1); second waiter throws AdmissionQueueFullError
  const tWait = pPool.submitTask({ botId: 'p0', ref, args: 'waiter', priority: 2, backpressure: 'wait' })
  assert.equal(tWait.phase, 'admission')
  assert.throws(
    () => pPool.submitTask({ botId: 'p0', ref, args: 'waiter2', priority: 2, backpressure: 'wait' }),
    AdmissionQueueFullError,
  )

  // Cancel admission waiter -> phase='admission', remoteDisposition='not-submitted'
  const cWait = await tWait.cancel('nevermind')
  assert.equal(cWait.phase, 'admission')
  assert.equal(cWait.remoteDisposition, 'not-submitted')
  await assert.rejects(() => tWait.result, TaskCancelledError)

  // Cancel queued low-priority task -> phase='queued', remoteDisposition='not-submitted'
  const cLow = await tLow.cancel('drop-low')
  assert.equal(cLow.phase, 'queued')
  assert.equal(cLow.remoteDisposition, 'not-submitted')
  await assert.rejects(() => tLow.result, TaskCancelledError)

  assert.equal(await tRunning.result, 'running')
  assert.equal(await tHigh.result, 'high')

  const report = await pool.close()
  assert.equal(report.botsDisconnected, 4)
  await pPool.close()
})
