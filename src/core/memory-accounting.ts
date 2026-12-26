import { MemoryBudgetError, PayloadBudgetError } from './errors.js'
import type { MemoryBudget, MemoryCost, MemoryReservation } from './types.js'

const COST_KEYS: readonly (keyof MemoryCost)[] = [
  'isolateBytes',
  'modelBytes',
  'queuedBytes',
  'journalBytes',
  'externalBytes',
]

export function zeroMemoryCost(): MemoryCost {
  return {
    isolateBytes: 0,
    modelBytes: 0,
    queuedBytes: 0,
    journalBytes: 0,
    externalBytes: 0,
  }
}

export function validateMemoryCost(cost: Partial<MemoryCost>, label = 'cost'): void {
  for (const key of COST_KEYS) {
    const val = cost[key]
    if (val === undefined) continue
    if (typeof val !== 'number' || !Number.isFinite(val) || !Number.isInteger(val) || val < 0) {
      throw new PayloadBudgetError(`Invalid ${label}.${key}: expected finite non-negative integer, got ${String(val)}`)
    }
  }
}

export const DEFAULT_MEMORY_BUDGET: MemoryBudget = Object.freeze({
  poolLimits: Object.freeze({
    isolateBytes: 1024 * 1024 * 1024, // 1 GiB estimate cap
    modelBytes: 512 * 1024 * 1024,
    queuedBytes: 128 * 1024 * 1024,
    journalBytes: 512 * 1024 * 1024,
    externalBytes: 256 * 1024 * 1024,
  }),
  perBotLimits: Object.freeze({
    isolateBytes: 256 * 1024 * 1024,
    modelBytes: 128 * 1024 * 1024,
    queuedBytes: 32 * 1024 * 1024,
    journalBytes: 64 * 1024 * 1024,
    externalBytes: 64 * 1024 * 1024,
  }),
  queueOverflow: 'reject',
  journalOverflow: 'disconnect-bot',
})

interface MutableCost {
  isolateBytes: number
  modelBytes: number
  queuedBytes: number
  journalBytes: number
  externalBytes: number
}

export class MemoryLedger {
  readonly budget: MemoryBudget
  private readonly poolUsage: MutableCost = { ...zeroMemoryCost() }
  private readonly botUsage = new Map<string, MutableCost>()
  private nextReservationSeq = 0

  constructor(budget: MemoryBudget = DEFAULT_MEMORY_BUDGET) {
    validateMemoryCost(budget.poolLimits, 'poolLimits')
    validateMemoryCost(budget.perBotLimits, 'perBotLimits')
    this.budget = budget
  }

  reserve(botId: string, cost: Partial<MemoryCost>): MemoryReservation {
    validateMemoryCost(cost, 'reservation')
    const bot = this.botUsage.get(botId) ?? { ...zeroMemoryCost() }

    // Atomic check before any mutation
    for (const key of COST_KEYS) {
      const delta = cost[key] ?? 0
      if (delta === 0) continue
      const nextBot = bot[key] + delta
      if (nextBot > this.budget.perBotLimits[key]) {
        throw new MemoryBudgetError(
          `Per-bot ${key} budget exceeded for ${botId}: ${nextBot} > ${this.budget.perBotLimits[key]}`,
          { botId },
        )
      }
      const nextPool = this.poolUsage[key] + delta
      if (nextPool > this.budget.poolLimits[key]) {
        throw new MemoryBudgetError(
          `Pool ${key} budget exceeded: ${nextPool} > ${this.budget.poolLimits[key]}`,
          { botId },
        )
      }
    }

    if (!this.botUsage.has(botId)) {
      this.botUsage.set(botId, bot)
    }

    const frozenCost: Partial<MemoryCost> = {}
    for (const key of COST_KEYS) {
      const delta = cost[key] ?? 0
      if (delta > 0) {
        bot[key] += delta
        this.poolUsage[key] += delta
        ;(frozenCost as MutableCost)[key] = delta
      }
    }

    const reservationId = `mem-${++this.nextReservationSeq}`
    let released = false

    return {
      reservationId,
      botId,
      cost: Object.freeze(frozenCost),
      get released() {
        return released
      },
      release: async () => {
        if (released) return
        released = true
        const currentBot = this.botUsage.get(botId)
        for (const key of COST_KEYS) {
          const delta = frozenCost[key] ?? 0
          if (delta === 0) continue
          this.poolUsage[key] = Math.max(0, this.poolUsage[key] - delta)
          if (currentBot) {
            currentBot[key] = Math.max(0, currentBot[key] - delta)
          }
        }
        if (
          currentBot &&
          currentBot.isolateBytes === 0 &&
          currentBot.modelBytes === 0 &&
          currentBot.queuedBytes === 0 &&
          currentBot.journalBytes === 0 &&
          currentBot.externalBytes === 0
        ) {
          this.botUsage.delete(botId)
        }
      },
    }
  }

  getPoolUsage(): MemoryCost {
    return { ...this.poolUsage }
  }

  getBotUsage(botId: string): MemoryCost {
    const bot = this.botUsage.get(botId)
    return bot ? { ...bot } : zeroMemoryCost()
  }

  getProcessTelemetry(): {
    rss: number
    heapUsed: number
    heapTotal: number
    external: number
    arrayBuffers: number
    estimatedPool: MemoryCost
  } {
    const mem = process.memoryUsage()
    return {
      rss: mem.rss,
      heapUsed: mem.heapUsed,
      heapTotal: mem.heapTotal,
      external: mem.external,
      arrayBuffers: mem.arrayBuffers,
      estimatedPool: this.getPoolUsage(),
    }
  }
}
