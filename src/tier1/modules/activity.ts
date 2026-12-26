import { getProtocolCapabilities } from '../../core/version-matrix.js'
import type { Tier1Module } from '../../core/types.js'

export interface ActivityOptions {
  readonly look?: boolean
  readonly arm?: boolean
  readonly microSneak?: boolean
  readonly intervalMs?: number
}

export interface ActivityCapability {
  readonly enabled: boolean
  start(options?: ActivityOptions): Promise<void>
  stop(): Promise<void>
}

export interface ActivityModuleInit {
  readonly getAuthoritativePose?: () => { yaw: number; pitch: number; onGround: boolean } | undefined
  readonly getSelfEntityId?: () => number
  readonly getCurrentInputs?: () => {
    forward: boolean
    backward: boolean
    left: boolean
    right: boolean
    jump: boolean
    shift: boolean
    sprint: boolean
  }
}

/**
 * Protocol-level activity module (`research/06 §5.3–5.4`).
 * Disabled by default; respects 1.21.3+ MovementFlags, 1.21.6+ player_input.shift, and 26.1 named arm hand mapper.
 * Never claims anti-cheat bypass or idle-kick immunity.
 */
export function createActivityModule(init: ActivityModuleInit = {}): Tier1Module<ActivityCapability> {
  return {
    id: 'activity',
    capabilities: ['activity:write'],
    defaultCoexistence: 'suspend',
    create(ctx) {
      const caps = getProtocolCapabilities(ctx.version)
      let enabled = false
      let timer: NodeJS.Timeout | null = null
      let ownedSneaking = false
      let tickFlip = false
      let activeOpts: Required<ActivityOptions> = {
        look: false,
        arm: false,
        microSneak: false,
        intervalMs: 1000,
      }

      const sendSneak = async (sneaking: boolean) => {
        if (caps.sneakUsesPlayerInput) {
          // 1.21.6–26.1: preserve all other current player_input bits!
          const cur = init.getCurrentInputs?.() ?? {
            forward: false,
            backward: false,
            left: false,
            right: false,
            jump: false,
            shift: false,
            sprint: false,
          }
          await ctx.client.write('player_input', {
            inputs: { ...cur, shift: sneaking },
          })
        } else {
          // 1.19.3–1.21.5: entity_action 0 = start sneaking, 1 = stop sneaking
          await ctx.client.write('entity_action', {
            entityId: init.getSelfEntityId?.() ?? 0,
            actionId: sneaking ? 0 : 1,
            jumpBoost: 0,
          })
        }
      }

      const restoreOwnedSneak = async () => {
        if (!ownedSneaking) return
        ownedSneaking = false
        if (ctx.client.state === 'MOUNTED') {
          await sendSneak(false).catch(() => {})
        }
      }

      const pulse = async () => {
        if (!enabled || ctx.client.state !== 'MOUNTED') return
        tickFlip = !tickFlip

        if (activeOpts.look) {
          const pose = init.getAuthoritativePose?.() ?? { yaw: 0, pitch: 0, onGround: false }
          const yaw = pose.yaw + (tickFlip ? 1 : -1)
          if (caps.usesMovementFlags) {
            await ctx.client.write('look', {
              yaw,
              pitch: pose.pitch,
              flags: { onGround: pose.onGround, hasHorizontalCollision: false },
            })
          } else {
            await ctx.client.write('look', {
              yaw,
              pitch: pose.pitch,
              onGround: pose.onGround,
            })
          }
        }

        if (activeOpts.arm) {
          await ctx.client.write('arm_animation', {
            hand: caps.armHandIsNamedMapper ? 'main_hand' : 0,
          })
        }

        if (activeOpts.microSneak) {
          const nextSneak = !ownedSneaking
          ownedSneaking = nextSneak
          await sendSneak(nextSneak)
        }
      }

      const stopInternal = async () => {
        enabled = false
        if (timer !== null) {
          ctx.client.clearInterval(timer)
          timer = null
        }
        await restoreOwnedSneak()
      }

      ctx.signal.addEventListener('abort', () => {
        if (ctx.signal.reason !== 'disconnected') {
          void stopInternal()
        } else {
          enabled = false
          ownedSneaking = false
          if (timer !== null) {
            ctx.client.clearInterval(timer)
            timer = null
          }
        }
      })

      return {
        get enabled() {
          return enabled
        },
        async start(opts: ActivityOptions = {}): Promise<void> {
          await stopInternal()
          activeOpts = {
            look: opts.look ?? false,
            arm: opts.arm ?? false,
            microSneak: opts.microSneak ?? false,
            intervalMs: Math.max(50, opts.intervalMs ?? 1000),
          }
          enabled = true
          timer = ctx.client.setInterval(() => {
            void pulse().catch(() => {})
          }, activeOpts.intervalMs)
        },
        async stop(): Promise<void> {
          await stopInternal()
        },
      }
    },
  }
}
