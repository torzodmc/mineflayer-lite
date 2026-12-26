import { ProtocolCapabilityError } from '../../core/errors.js'
import type { Tier1Module, WriteReceipt } from '../../core/types.js'

export type RespawnStatus = 'UNKNOWN' | 'ALIVE' | 'DEAD_REQUESTED' | 'AWAITING_POSITIVE_HEALTH'

export interface RespawnCapability {
  readonly status: RespawnStatus
  respawn(options?: { signal?: AbortSignal }): Promise<WriteReceipt>
}

export interface RespawnModuleOptions {
  readonly auto?: boolean
}

/**
 * Edge-triggered single-flight auto-respawn module (`research/06 §5.2`).
 * Repeated health <= 0 packets NEVER spam client_command; NaN is ignored; positive health rearms.
 */
export function createRespawnModule(options: RespawnModuleOptions = {}): Tier1Module<RespawnCapability> {
  const auto = options.auto ?? true

  return {
    id: 'respawn',
    capabilities: ['respawn:write'],
    defaultCoexistence: 'suspend',
    create(ctx) {
      let status: RespawnStatus = 'UNKNOWN'
      let inFlight = false

      const sendPerformRespawn = async (): Promise<WriteReceipt> => {
        if (inFlight) {
          throw new ProtocolCapabilityError('Respawn request already in flight', { epoch: ctx.epoch })
        }
        inFlight = true
        try {
          status = 'DEAD_REQUESTED'
          return await ctx.client.write('client_command', { actionId: 0 })
        } finally {
          inFlight = false
        }
      }

      ctx.client.on('update_health', (raw: unknown) => {
        const p = (raw ?? {}) as { health?: number }
        if (typeof p.health !== 'number' || Number.isNaN(p.health) || !Number.isFinite(p.health)) {
          return
        }
        if (p.health > 0) {
          status = 'ALIVE'
          return
        }
        // Only a transition from UNKNOWN or ALIVE into <= 0 triggers one automatic request
        if (auto && (status === 'UNKNOWN' || status === 'ALIVE') && !inFlight) {
          void sendPerformRespawn().catch(() => {
            // contained by scoped proxy / arbiter
          })
        }
      })

      ctx.client.on('respawn', () => {
        if (status === 'DEAD_REQUESTED') {
          status = 'AWAITING_POSITIVE_HEALTH'
        }
      })

      ctx.client.on('login', () => {
        status = 'UNKNOWN'
      })

      return {
        get status() {
          return status
        },
        async respawn(callOpts?: { signal?: AbortSignal }): Promise<WriteReceipt> {
          if (callOpts?.signal?.aborted) {
            throw new ProtocolCapabilityError('Respawn call aborted before submission', { epoch: ctx.epoch })
          }
          return sendPerformRespawn()
        },
      }
    },
  }
}
