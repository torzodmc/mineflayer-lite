import { MissingHashAdapterError } from '../core/errors.js'
import { getProtocolCapabilities } from '../core/version-matrix.js'
import type { ComponentView } from './component-parser.js'

export interface LiteItemStack {
  readonly itemId: number
  readonly itemCount: number
  readonly nbtData?: unknown
  readonly components?: readonly unknown[]
  readonly removeComponents?: readonly unknown[]
  readonly display?: ComponentView
}

export interface SlotHashAdapter {
  readonly version: string
  readonly verifiedComponentHashing: boolean
  toWireClickSlot(slot: LiteItemStack | null): unknown
}

/**
 * Default V3/V4 adapter for 1.21.5–26.1 HashedSlot wire format.
 * Permits absent/empty slots (`undefined`, NOT `{ itemId: 0, itemCount: 0 }`) and plain zero-component stacks,
 * and explicitly fails closed with MissingHashAdapterError on any component-bearing stack until V5 Task 31
 * supplies CRC32C known-answer verification.
 */
export class UnverifiedHashSlotAdapter implements SlotHashAdapter {
  readonly version: string
  readonly verifiedComponentHashing = false
  private readonly usesHashedSlots: boolean
  private readonly usesComponents: boolean

  constructor(version: string) {
    this.version = version
    const caps = getProtocolCapabilities(version)
    this.usesHashedSlots = caps.usesHashedSlots
    this.usesComponents = caps.itemUsesDataComponents
  }

  toWireClickSlot(slot: LiteItemStack | null): unknown {
    if (!this.usesHashedSlots) {
      if (!slot || slot.itemCount <= 0) {
        return this.usesComponents ? { itemCount: 0 } : { present: false }
      }
      if (this.usesComponents) {
        return {
          itemCount: slot.itemCount,
          itemId: slot.itemId,
          components: slot.components ?? [],
          removeComponents: slot.removeComponents ?? [],
        }
      }
      return {
        present: true,
        itemId: slot.itemId,
        itemCount: slot.itemCount,
        nbtData: slot.nbtData,
      }
    }

    // 1.21.5–26.1: option<HashedSlot>
    if (!slot || slot.itemCount <= 0) {
      return undefined // absent optional HashedSlot
    }
    const hasAdded = Array.isArray(slot.components) && slot.components.length > 0
    if (hasAdded) {
      throw new MissingHashAdapterError(
        `General component-bearing clicks on ${this.version} require a verified CRC32C SlotHashAdapter`,
      )
    }
    return {
      itemId: slot.itemId,
      itemCount: slot.itemCount,
      components: [],
      removeComponents: slot.removeComponents ?? [],
    }
  }
}
