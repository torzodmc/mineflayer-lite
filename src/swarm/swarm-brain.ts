import { TaskCancelledError } from '../core/errors.js'
import type { BotPool } from '../bot/bot-pool.js'
import type { ModuleRef } from '../tasks.js'
import type { SpatialBox } from './spatial-partitioner.js'
import type { SpatialWorldDb } from './world-db.js'

export interface SwarmJobUnit {
  readonly unitId: string
  readonly region: SpatialBox
  readonly dependsOn?: readonly string[]
  readonly taskRef: ModuleRef<unknown>
  readonly extraArgs?: Readonly<Record<string, unknown>>
}

export interface SwarmUnitOutcome {
  readonly botId: string
  readonly status: 'completed' | 'failed'
  readonly attempts: number
  readonly error?: string
}

export interface SwarmJobReport {
  readonly jobId: string
  readonly completedUnits: number
  readonly failedUnits: number
  readonly stolenUnits: number
  readonly unitOutcomes: Readonly<Record<string, SwarmUnitOutcome>>
}

export interface SwarmBrainOptions {
  readonly pool: BotPool
  readonly worldDb: SpatialWorldDb
  readonly maxAttemptsPerUnit?: number
  readonly leaseTtlMs?: number
  readonly onUnitStart?: (unitId: string, botId: string, attempt: number) => void
  readonly onUnitComplete?: (unitId: string, botId: string) => void
  readonly onUnitStolen?: (unitId: string, failedBotId: string, error: string) => void
}

interface UnitRuntimeState {
  readonly unit: SwarmJobUnit
  status: 'pending' | 'running' | 'completed' | 'failed'
  attempts: number
  lastBotId: string
  lastError?: string
  failedBots: Set<string>
}

/**
 * Multi-bot work-stealing spatial Task DAG coordinator (`V2-G12`).
 * - Enforces DAG `dependsOn` edges strictly.
 * - Acquires atomic `SpatialWorldDb` resource locks before dispatching each region unit.
 * - Automatically steals & reassigns units when an assigned bot disconnects, enters quarantine,
 *   or suffers a worker fault up to `maxAttemptsPerUnit`.
 */
export class SwarmBrain {
  private readonly pool: BotPool
  private readonly worldDb: SpatialWorldDb
  private readonly maxAttemptsPerUnit: number
  private readonly leaseTtlMs: number
  private readonly onUnitStart?: (unitId: string, botId: string, attempt: number) => void
  private readonly onUnitComplete?: (unitId: string, botId: string) => void
  private readonly onUnitStolen?: (unitId: string, failedBotId: string, error: string) => void

  constructor(opts: SwarmBrainOptions) {
    this.pool = opts.pool
    this.worldDb = opts.worldDb
    this.maxAttemptsPerUnit = Math.max(1, opts.maxAttemptsPerUnit ?? 3)
    this.leaseTtlMs = Math.max(1000, opts.leaseTtlMs ?? 30_000)
    this.onUnitStart = opts.onUnitStart
    this.onUnitComplete = opts.onUnitComplete
    this.onUnitStolen = opts.onUnitStolen
  }

  async runDag(
    jobId: string,
    botIds: readonly string[],
    units: readonly SwarmJobUnit[],
    signal?: AbortSignal,
  ): Promise<SwarmJobReport> {
    if (signal?.aborted) {
      throw new TaskCancelledError(`Swarm job '${jobId}' aborted before start`)
    }

    const states = new Map<string, UnitRuntimeState>()
    for (const unit of units) {
      states.set(unit.unitId, {
        unit,
        status: 'pending',
        attempts: 0,
        lastBotId: '',
        failedBots: new Set(),
      })
    }

    const busyBots = new Set<string>()
    let stolenUnits = 0
    let runningPromises = new Set<Promise<void>>()

    const isBotAvailable = (botId: string): boolean => {
      if (busyBots.has(botId)) return false
      const bot = this.pool.get(botId)
      if (!bot) return false
      if (bot.state === 'DISCONNECTED' || bot.state === 'DISCONNECTING') return false
      if (bot.quarantineReason !== null) return false
      return true
    }

    const pickBot = (st: UnitRuntimeState): string | null => {
      // Prefer an available bot that hasn't failed this unit yet
      for (const id of botIds) {
        if (isBotAvailable(id) && !st.failedBots.has(id)) return id
      }
      for (const id of botIds) {
        if (isBotAvailable(id)) return id
      }
      return null
    }

    const depsSatisfied = (st: UnitRuntimeState): boolean => {
      for (const dep of st.unit.dependsOn ?? []) {
        const depSt = states.get(dep)
        if (!depSt || depSt.status !== 'completed') return false
      }
      return true
    }

    const depsFailed = (st: UnitRuntimeState): boolean => {
      for (const dep of st.unit.dependsOn ?? []) {
        const depSt = states.get(dep)
        if (depSt && depSt.status === 'failed') return true
      }
      return false
    }

    while (true) {
      if (signal?.aborted) {
        throw new TaskCancelledError(`Swarm job '${jobId}' aborted`)
      }

      // Mark units whose upstream dependencies permanently failed
      for (const st of states.values()) {
        if (st.status === 'pending' && depsFailed(st)) {
          st.status = 'failed'
          st.lastError = 'Upstream DAG dependency failed'
        }
      }

      // Dispatch all ready pending units onto available bots
      for (const st of states.values()) {
        if (st.status !== 'pending' || !depsSatisfied(st)) continue
        const botId = pickBot(st)
        if (!botId) continue

        const lockKey = `swarm:${jobId}:${st.unit.unitId}`
        if (!this.worldDb.acquireSpatialLock(lockKey, botId, this.leaseTtlMs)) {
          continue
        }

        busyBots.add(botId)
        st.status = 'running'
        st.attempts++
        st.lastBotId = botId
        this.onUnitStart?.(st.unit.unitId, botId, st.attempts)

        const p = (async () => {
          try {
            const handle = this.pool.submitTask({
              botId,
              ref: st.unit.taskRef,
              args: {
                ...(st.unit.extraArgs ?? {}),
                region: st.unit.region,
                unitId: st.unit.unitId,
              },
              signal,
            })
            await handle.result
            st.status = 'completed'
            this.onUnitComplete?.(st.unit.unitId, botId)
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err)
            st.lastError = msg
            st.failedBots.add(botId)
            if (st.attempts < this.maxAttemptsPerUnit) {
              stolenUnits++
              st.status = 'pending'
              this.onUnitStolen?.(st.unit.unitId, botId, msg)
            } else {
              st.status = 'failed'
            }
          } finally {
            this.worldDb.releaseSpatialLock(lockKey, botId)
            busyBots.delete(botId)
          }
        })()

        runningPromises.add(p)
        void p.finally(() => runningPromises.delete(p))
      }

      const anyPending = Array.from(states.values()).some((s) => s.status === 'pending')
      if (runningPromises.size === 0) {
        if (!anyPending) break
        // Deadlock or zero healthy bots left -> fail remaining pending units
        for (const st of states.values()) {
          if (st.status === 'pending') {
            st.status = 'failed'
            st.lastError = 'No healthy bots available to execute remaining DAG units'
          }
        }
        break
      }

      await Promise.race(runningPromises)
    }

    const unitOutcomes: Record<string, SwarmUnitOutcome> = {}
    let completedUnits = 0
    let failedUnits = 0
    for (const [id, st] of states.entries()) {
      if (st.status === 'completed') completedUnits++
      else failedUnits++
      unitOutcomes[id] = {
        botId: st.lastBotId,
        status: st.status === 'completed' ? 'completed' : 'failed',
        attempts: st.attempts,
        ...(st.lastError ? { error: st.lastError } : {}),
      }
    }

    return {
      jobId,
      completedUnits,
      failedUnits,
      stolenUnits,
      unitOutcomes,
    }
  }
}
