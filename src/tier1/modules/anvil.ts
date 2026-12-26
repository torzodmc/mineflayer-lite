import { PayloadBudgetError, ProtocolCapabilityError } from '../../core/errors.js'
import { getProtocolCapabilities } from '../../core/version-matrix.js'
import type { Tier1Module, WriteReceipt } from '../../core/types.js'
import {
  UnverifiedHashSlotAdapter,
  type LiteItemStack,
  type SlotHashAdapter,
} from '../hashed-slot.js'

export interface AnvilCapability {
  readonly windowId: number | null
  getRepairCost(): number
  rename(text: string): Promise<WriteReceipt>
  takeOutput(): Promise<WriteReceipt>
  close(): Promise<WriteReceipt | null>
}

export interface AnvilModuleOptions {
  readonly hashAdapter?: SlotHashAdapter
}

const MAX_ANVIL_NAME_LEN = 50

/**
 * Zero-Mineflayer Tier 1 Anvil protocol module (`V2-G04`).
 * Tracks `open_window` + `craft_progress_bar` repair cost property `0`,
 * bounds item rename length to 50 chars, and takes output slot `2` through `SlotHashAdapter`.
 */
export function createAnvilModule(opts: AnvilModuleOptions = {}): Tier1Module<AnvilCapability> {
  return {
    id: 'anvil',
    capabilities: ['anvil:write'],
    defaultCoexistence: 'suspend',
    create(ctx) {
      const caps = getProtocolCapabilities(ctx.version)
      const hashAdapter: SlotHashAdapter = opts.hashAdapter ?? new UnverifiedHashSlotAdapter(ctx.version)
      let currentWindowId: number | null = null
      let stateId = 0
      let repairCost = 0
      let outputItem: LiteItemStack | null = null

      ctx.client.on('open_window', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        currentWindowId = Number(p.windowId ?? 0)
        repairCost = 0
        outputItem = null
      })

      ctx.client.on('craft_progress_bar', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        if (currentWindowId !== null && Number(p.windowId) === currentWindowId && Number(p.property) === 0) {
          repairCost = Number(p.value ?? 0)
        }
      })

      ctx.client.on('set_slot', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        if (currentWindowId === null || Number(p.windowId) !== currentWindowId) return
        if (typeof p.stateId === 'number') stateId = p.stateId
        if (Number(p.slot) === 2) {
          const item = p.item as Record<string, unknown> | undefined
          if (!item || Number(item.itemCount ?? 0) <= 0 || (!caps.itemUsesDataComponents && item.present === false)) {
            outputItem = null
          } else {
            outputItem = Object.freeze({
              itemId: Number(item.itemId ?? 0),
              itemCount: Number(item.itemCount ?? 1),
              ...(Array.isArray(item.components) ? { components: Object.freeze([...item.components]) } : {}),
              ...(Array.isArray(item.removeComponents) ? { removeComponents: Object.freeze([...item.removeComponents]) } : {}),
              ...(item.nbtData !== undefined ? { nbtData: item.nbtData } : {}),
            })
          }
        }
      })

      ctx.client.on('close_window', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        if (currentWindowId !== null && (p.windowId === undefined || Number(p.windowId) === currentWindowId)) {
          currentWindowId = null
          repairCost = 0
          outputItem = null
        }
      })

      return {
        get windowId() {
          return currentWindowId
        },
        getRepairCost: () => repairCost,
        async rename(text: string): Promise<WriteReceipt> {
          if (currentWindowId === null) {
            throw new ProtocolCapabilityError('No anvil window is currently open', { epoch: ctx.epoch })
          }
          if (text.length > MAX_ANVIL_NAME_LEN) {
            throw new PayloadBudgetError(`Anvil rename text exceeds ${MAX_ANVIL_NAME_LEN} chars (${text.length})`, {
              epoch: ctx.epoch,
            })
          }
          return ctx.client.write('name_item', { name: text })
        },
        async takeOutput(): Promise<WriteReceipt> {
          if (currentWindowId === null) {
            throw new ProtocolCapabilityError('No anvil window is currently open', { epoch: ctx.epoch })
          }
          const wireOutput = hashAdapter.toWireClickSlot(outputItem)
          return ctx.client.write('window_click', {
            windowId: currentWindowId,
            stateId,
            slot: 2,
            mouseButton: 0,
            mode: 0,
            changedSlots: [],
            ...(caps.usesHashedSlots ? { cursorItem: wireOutput } : { item: wireOutput }),
          })
        },
        async close(): Promise<WriteReceipt | null> {
          if (currentWindowId === null) return null
          const wid = currentWindowId
          currentWindowId = null
          repairCost = 0
          outputItem = null
          return ctx.client.write('close_window', { windowId: wid })
        },
      }
    },
  }
}
