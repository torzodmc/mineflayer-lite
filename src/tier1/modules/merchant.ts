import { ProtocolCapabilityError } from '../../core/errors.js'
import { getProtocolCapabilities } from '../../core/version-matrix.js'
import type { Tier1Module, WriteReceipt } from '../../core/types.js'
import {
  UnverifiedHashSlotAdapter,
  type LiteItemStack,
  type SlotHashAdapter,
} from '../hashed-slot.js'

export interface LiteMerchantOffer {
  readonly index: number
  readonly inputItem1: LiteItemStack | null
  readonly inputItem2: LiteItemStack | null
  readonly outputItem: LiteItemStack | null
  readonly tradeDisabled: boolean
  readonly nbTradeUses: number
  readonly maximumNbTradeUses: number
}

export interface MerchantCapability {
  readonly windowId: number | null
  getOffers(): readonly LiteMerchantOffer[]
  selectTrade(slotIndex: number): Promise<WriteReceipt>
  executeTrade(index: number): Promise<WriteReceipt>
  close(): Promise<WriteReceipt | null>
}

export interface MerchantModuleOptions {
  readonly hashAdapter?: SlotHashAdapter
}

function normalizeOfferItem(raw: unknown, usesComponents: boolean): LiteItemStack | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const count = Number(r.itemCount ?? r.count ?? 0)
  if (count <= 0) return null
  if (!usesComponents && r.present === false) return null
  return Object.freeze({
    itemId: Number(r.itemId ?? r.id ?? 0),
    itemCount: count,
    ...(Array.isArray(r.components) ? { components: Object.freeze([...r.components]) } : {}),
    ...(Array.isArray(r.removeComponents) ? { removeComponents: Object.freeze([...r.removeComponents]) } : {}),
    ...(r.nbtData !== undefined ? { nbtData: r.nbtData } : {}),
  })
}

/**
 * Zero-Mineflayer Tier 1 Villager/Merchant protocol module (`V2-G04`).
 * Tracks `open_window` + `trade_list`, enforces disabled/exhausted checks,
 * and routes output clicks strictly through `SlotHashAdapter` (fail-closed on 1.21.5+ unmapped components).
 */
export function createMerchantModule(opts: MerchantModuleOptions = {}): Tier1Module<MerchantCapability> {
  return {
    id: 'merchant',
    capabilities: ['merchant:write'],
    defaultCoexistence: 'suspend',
    create(ctx) {
      const caps = getProtocolCapabilities(ctx.version)
      const hashAdapter: SlotHashAdapter = opts.hashAdapter ?? new UnverifiedHashSlotAdapter(ctx.version)
      let currentWindowId: number | null = null
      let stateId = 0
      let offers: LiteMerchantOffer[] = []

      ctx.client.on('open_window', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        currentWindowId = Number(p.windowId ?? 0)
        offers = []
      })

      ctx.client.on('window_items', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        if (currentWindowId !== null && Number(p.windowId) === currentWindowId && typeof p.stateId === 'number') {
          stateId = p.stateId
        }
      })

      ctx.client.on('set_slot', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        if (currentWindowId !== null && Number(p.windowId) === currentWindowId && typeof p.stateId === 'number') {
          stateId = p.stateId
        }
      })

      ctx.client.on('trade_list', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        if (typeof p.windowId === 'number') currentWindowId = p.windowId
        const rawTrades = Array.isArray(p.trades) ? p.trades : []
        offers = rawTrades.map((t, index) => {
          const tr = (t ?? {}) as Record<string, unknown>
          return Object.freeze({
            index,
            inputItem1: normalizeOfferItem(tr.inputItem1, caps.itemUsesDataComponents),
            inputItem2: normalizeOfferItem(tr.inputItem2, caps.itemUsesDataComponents),
            outputItem: normalizeOfferItem(tr.outputItem, caps.itemUsesDataComponents),
            tradeDisabled: Boolean(tr.tradeDisabled),
            nbTradeUses: Number(tr.nbTradeUses ?? 0),
            maximumNbTradeUses: Number(tr.maximumNbTradeUses ?? 0),
          })
        })
      })

      ctx.client.on('close_window', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        if (currentWindowId !== null && (p.windowId === undefined || Number(p.windowId) === currentWindowId)) {
          currentWindowId = null
          offers = []
        }
      })

      const selectTrade = async (slotIndex: number): Promise<WriteReceipt> => {
        if (currentWindowId === null) {
          throw new ProtocolCapabilityError('No merchant window is currently open', { epoch: ctx.epoch })
        }
        return ctx.client.write('select_trade', { slot: slotIndex })
      }

      const executeTrade = async (index: number): Promise<WriteReceipt> => {
        if (currentWindowId === null) {
          throw new ProtocolCapabilityError('No merchant window is currently open', { epoch: ctx.epoch })
        }
        const offer = offers[index]
        if (!offer) {
          throw new ProtocolCapabilityError(`Trade index ${index} out of range (0..${offers.length - 1})`, {
            epoch: ctx.epoch,
          })
        }
        if (offer.tradeDisabled || (offer.maximumNbTradeUses > 0 && offer.nbTradeUses >= offer.maximumNbTradeUses)) {
          throw new ProtocolCapabilityError(`Merchant trade #${index} is disabled or exhausted`, {
            epoch: ctx.epoch,
          })
        }
        // Validate & serialize output slot hash BEFORE emitting select_trade so 1.21.5+ fail-closed leaves zero side effects!
        const wireOutput = hashAdapter.toWireClickSlot(offer.outputItem)
        await selectTrade(index)
        return ctx.client.write('window_click', {
          windowId: currentWindowId,
          stateId,
          slot: 2,
          mouseButton: 0,
          mode: 0,
          changedSlots: [],
          ...(caps.usesHashedSlots ? { cursorItem: wireOutput } : { item: wireOutput }),
        })
      }

      const close = async (): Promise<WriteReceipt | null> => {
        if (currentWindowId === null) return null
        const wid = currentWindowId
        currentWindowId = null
        offers = []
        return ctx.client.write('close_window', { windowId: wid })
      }

      return {
        get windowId() {
          return currentWindowId
        },
        getOffers: () => offers,
        selectTrade,
        executeTrade,
        close,
      }
    },
  }
}
