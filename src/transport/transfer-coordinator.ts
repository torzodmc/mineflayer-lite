import { ConnectError } from '../core/errors.js'
import type { EpochId } from '../core/types.js'

export interface TransferTarget {
  readonly host: string
  readonly port: number
}

export interface TransferEvent {
  readonly fromEpoch: EpochId
  readonly toEpoch: EpochId
  readonly targetHost: string
  readonly targetPort: number
  readonly rehydrated: boolean
}

export interface TransferCoordinatorCallbacks {
  readonly getEpoch: () => EpochId
  readonly isTier2Active: () => boolean
  readonly teardownTier2: (reason: string) => Promise<void>
  readonly performTransportTransfer: (target: TransferTarget) => Promise<EpochId>
  readonly rehydrateTier2?: () => Promise<void>
  readonly onTransferComplete?: (ev: TransferEvent) => void
}

/**
 * Serialized end-to-end Minecraft 1.20.5+ `transfer` (`U9`) coordinator (`V2-G05`).
 * Ensures:
 * 1. Only one transfer executes at a time (rejects concurrent duplicate transfer triggers).
 * 2. Active Tier 2 Workers are synchronously revoked & terminated BEFORE reconnecting (Review Focus #6).
 * 3. Old world/entity/inventory state is discarded while `TransferCookieStore` is preserved across intent 3.
 */
export class TransferCoordinator {
  private readonly cb: TransferCoordinatorCallbacks
  private inFlight: Promise<TransferEvent> | null = null

  constructor(callbacks: TransferCoordinatorCallbacks) {
    this.cb = callbacks
  }

  get isTransferring(): boolean {
    return this.inFlight !== null
  }

  async executeTransfer(
    target: TransferTarget,
    opts: { readonly rehydrateAfter?: boolean } = {},
  ): Promise<TransferEvent> {
    if (this.inFlight) {
      throw new ConnectError('A server transfer is already in flight', {
        code: 'TRANSFER_IN_FLIGHT',
        retryable: false,
      })
    }

    const task = (async (): Promise<TransferEvent> => {
      const fromEpoch = this.cb.getEpoch()
      const wasTier2 = this.cb.isTier2Active()

      if (wasTier2) {
        await this.cb.teardownTier2('transfer')
      }

      const toEpoch = await this.cb.performTransportTransfer(target)

      let rehydrated = false
      if (opts.rehydrateAfter && wasTier2 && this.cb.rehydrateTier2) {
        await this.cb.rehydrateTier2()
        rehydrated = true
      }

      const ev: TransferEvent = {
        fromEpoch,
        toEpoch,
        targetHost: target.host,
        targetPort: target.port,
        rehydrated,
      }
      this.cb.onTransferComplete?.(ev)
      return ev
    })()

    this.inFlight = task
    try {
      return await task
    } finally {
      this.inFlight = null
    }
  }
}
