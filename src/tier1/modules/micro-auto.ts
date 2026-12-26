import { PayloadBudgetError, ScopeUnmountedError, TaskTimeoutError } from '../../core/errors.js'
import { getProtocolCapabilities } from '../../core/version-matrix.js'
import type { Tier1Module, WriteReceipt } from '../../core/types.js'
import type { AuthoritativePose } from '../../tier0/control-plane.js'

export interface MicroAutoCapability {
  selectHotbarSlot(slot: number): Promise<WriteReceipt>
  useHeldItem(hand?: 0 | 1): Promise<WriteReceipt>
  startAutoFish(opts?: { readonly recastDelayMs?: number; readonly maxWaitMs?: number }): void
  stopAutoFish(): void
  eatHeldFood(opts?: { readonly timeoutMs?: number; readonly signal?: AbortSignal }): Promise<{
    readonly completed: boolean
    readonly foodAfter: number
  }>
}

export interface MicroAutoModuleOptions {
  readonly getNextUseSequence: () => number
  readonly getSelfPose: () => AuthoritativePose | undefined
}

/**
 * Zero-Mineflayer physics-free Tier 1 micro-automation module (`V2-G04`):
 * hotbar selection, version-accurate `use_item`, pause-safe auto-fishing, and food consumption.
 */
export function createMicroAutoModule(opts: MicroAutoModuleOptions): Tier1Module<MicroAutoCapability> {
  return {
    id: 'micro-auto',
    capabilities: ['micro-auto:write'],
    defaultCoexistence: 'suspend',
    create(ctx) {
      const caps = getProtocolCapabilities(ctx.version)
      let currentFood = 20
      let fishingActive = false
      let bobberEntityId: number | null = null
      let recastTimer: NodeJS.Timeout | null = null
      let maxWaitTimer: NodeJS.Timeout | null = null
      let recastDelayMs = 400
      let maxWaitMs = 45000

      const clearFishTimers = () => {
        if (recastTimer !== null) {
          ctx.client.clearTimeout(recastTimer)
          recastTimer = null
        }
        if (maxWaitTimer !== null) {
          ctx.client.clearTimeout(maxWaitTimer)
          maxWaitTimer = null
        }
      }

      const selectHotbarSlot = async (slot: number): Promise<WriteReceipt> => {
        if (!Number.isInteger(slot) || slot < 0 || slot > 8) {
          throw new PayloadBudgetError(`Hotbar slot must be integer in 0..8, got ${slot}`, {
            epoch: ctx.epoch,
          })
        }
        return ctx.client.write('held_item_slot', { slotId: slot })
      }

      const useHeldItem = async (hand: 0 | 1 = 0): Promise<WriteReceipt> => {
        const sequence = opts.getNextUseSequence()
        const pose = opts.getSelfPose()
        // 1.21.1+ adds rotation: { x: yaw, y: pitch } on use_item
        const needsRotation = caps.protocolVersion >= 767
        return ctx.client.write(
          'use_item',
          needsRotation
            ? {
                hand,
                sequence,
                rotation: { x: pose?.yaw ?? 0, y: pose?.pitch ?? 0 },
              }
            : { hand, sequence },
        )
      }

      const castLine = () => {
        if (!fishingActive || ctx.client.state !== 'MOUNTED') return
        clearFishTimers()
        bobberEntityId = null
        void useHeldItem(0).catch(() => {})
        maxWaitTimer = ctx.client.setTimeout(() => {
          if (fishingActive && ctx.client.state === 'MOUNTED') {
            reelAndRecast()
          }
        }, maxWaitMs)
      }

      const reelAndRecast = () => {
        if (!fishingActive || ctx.client.state !== 'MOUNTED') return
        clearFishTimers()
        bobberEntityId = null
        void useHeldItem(0).catch(() => {})
        recastTimer = ctx.client.setTimeout(() => {
          castLine()
        }, recastDelayMs)
      }

      ctx.client.on('spawn_entity', (raw: unknown) => {
        if (!fishingActive || ctx.client.state !== 'MOUNTED') return
        const p = (raw ?? {}) as { entityId?: number }
        if (typeof p.entityId === 'number' && bobberEntityId === null) {
          bobberEntityId = p.entityId
        }
      })

      ctx.client.on('entity_velocity', (raw: unknown) => {
        if (!fishingActive || ctx.client.state !== 'MOUNTED' || bobberEntityId === null) return
        const p = (raw ?? {}) as { entityId?: number; velocityY?: number; velocity?: { y?: number } }
        if (p.entityId !== bobberEntityId) return
        const vy = typeof p.velocityY === 'number' ? p.velocityY : Number(p.velocity?.y ?? 0)
        if (vy <= -1500) {
          reelAndRecast()
        }
      })

      ctx.client.on('sound_effect', (raw: unknown) => {
        if (!fishingActive || ctx.client.state !== 'MOUNTED' || bobberEntityId === null) return
        const p = (raw ?? {}) as { soundName?: string }
        if (typeof p.soundName === 'string' && p.soundName.includes('fishing_bobber.splash')) {
          reelAndRecast()
        }
      })

      const healthWaiters = new Set<(food: number) => void>()
      ctx.client.on('update_health', (raw: unknown) => {
        const p = (raw ?? {}) as { food?: number }
        if (typeof p.food === 'number') {
          currentFood = p.food
          for (const fn of [...healthWaiters]) fn(currentFood)
        }
      })

      const startAutoFish = (fishOpts?: { readonly recastDelayMs?: number; readonly maxWaitMs?: number }): void => {
        recastDelayMs = Math.max(10, fishOpts?.recastDelayMs ?? 400)
        maxWaitMs = Math.max(100, fishOpts?.maxWaitMs ?? 45000)
        fishingActive = true
        castLine()
      }

      const stopAutoFish = (): void => {
        fishingActive = false
        bobberEntityId = null
        clearFishTimers()
      }

      const eatHeldFood = async (
        eatOpts: { readonly timeoutMs?: number; readonly signal?: AbortSignal } = {},
      ): Promise<{ readonly completed: boolean; readonly foodAfter: number }> => {
        const startFood = currentFood
        await useHeldItem(0)
        const timeoutMs = eatOpts.timeoutMs ?? 5000

        return new Promise((resolve, reject) => {
          if (ctx.signal.aborted) {
            reject(new ScopeUnmountedError('micro-auto scope unmounted', { epoch: ctx.epoch }))
            return
          }
          if (eatOpts.signal?.aborted) {
            reject(new TaskTimeoutError('eatHeldFood aborted', { epoch: ctx.epoch }))
            return
          }
          let settled = false
          let timer: NodeJS.Timeout | null = null
          const cleanup = () => {
            healthWaiters.delete(onFood)
            if (timer !== null) ctx.client.clearTimeout(timer)
            ctx.signal.removeEventListener('abort', onScopeAbort)
            eatOpts.signal?.removeEventListener('abort', onCallerAbort)
          }
          const onFood = (food: number) => {
            if (settled) return
            if (food > startFood) {
              settled = true
              cleanup()
              resolve({ completed: true, foodAfter: food })
            }
          }
          const onScopeAbort = () => {
            if (settled) return
            settled = true
            cleanup()
            reject(new ScopeUnmountedError('micro-auto scope unmounted', { epoch: ctx.epoch }))
          }
          const onCallerAbort = () => {
            if (settled) return
            settled = true
            cleanup()
            reject(new TaskTimeoutError('eatHeldFood aborted', { epoch: ctx.epoch }))
          }

          healthWaiters.add(onFood)
          ctx.signal.addEventListener('abort', onScopeAbort, { once: true })
          eatOpts.signal?.addEventListener('abort', onCallerAbort, { once: true })
          timer = ctx.client.setTimeout(() => {
            if (settled) return
            settled = true
            cleanup()
            reject(new TaskTimeoutError(`eatHeldFood timed out after ${timeoutMs}ms`, { epoch: ctx.epoch }))
          }, timeoutMs)
        })
      }

      return {
        selectHotbarSlot,
        useHeldItem,
        startAutoFish,
        stopAutoFish,
        eatHeldFood,
      }
    },
  }
}
