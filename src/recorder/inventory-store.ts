import { PayloadBudgetError } from '../core/errors.js'
import type { WindowId } from '../core/types.js'
import type { ClickIntent, InteractionIntent, InventoryState, PacketRef, WindowState } from './types.js'

const MAX_SLOT_INDEX = 512

/**
 * Maps Minecraft 1.21.3+ `set_player_inventory` vanilla slot IDs to Window 0 container indices.
 * Verified against mineflayer@4.39.0:lib/plugins/inventory.js:L800-L814.
 */
export function mapDirectPlayerInventorySlot(slotId: number): number | undefined {
  if (!Number.isInteger(slotId) || slotId < 0 || slotId > 40) return undefined
  if (slotId <= 8) return 36 + slotId
  if (slotId <= 35) return slotId
  if (slotId <= 39) return 44 - slotId // 36->8 (boots), 37->7 (legs), 38->6 (chest), 39->5 (head)
  return 45 // offhand
}

function createEmptyWindow(id: WindowId): WindowState {
  return {
    id,
    orderedDeltas: [],
    slots: {},
    cursor: null,
    stateId: 0,
    properties: {},
    active: id === 0,
  }
}

export class InventoryRecorder {
  private playerWindow: WindowState = createEmptyWindow(0)
  private activeWindow: WindowState | undefined
  private lastClosedWindow: WindowState | undefined
  private readonly earlyWindowItems = new Map<WindowId, PacketRef>()
  private globalStateId = 0
  private useItemSequence = 0
  private effectiveSelectedSlot: number | null = null
  private lastServerSelectedSlot: number | null = null
  private readonly pendingClicks: ClickIntent[] = []
  private readonly pendingInteractions: InteractionIntent[] = []
  private readonly cooldowns: Record<string, { ticks: number; sourceSeq: string }> = {}
  private readonly predictionOverlay: PacketRef[] = []

  applyInbound(packet: PacketRef, parsedParams: unknown): void {
    const p = (parsedParams ?? {}) as Record<string, unknown>

    switch (packet.name) {
      case 'login':
      case 'respawn': {
        this.activeWindow = undefined
        this.lastClosedWindow = undefined
        this.earlyWindowItems.clear()
        this.pendingClicks.length = 0
        this.predictionOverlay.length = 0
        return
      }

      case 'held_item_slot': {
        const slot = Number(p.slot ?? 0)
        if (Number.isInteger(slot) && slot >= 0 && slot <= 8) {
          this.lastServerSelectedSlot = slot
          this.effectiveSelectedSlot = slot
        }
        return
      }

      case 'open_window':
      case 'open_horse_window': {
        const id = Number(p.windowId ?? 0)
        const win = createEmptyWindow(id)
        win.open = packet
        win.active = true
        const early = this.earlyWindowItems.get(id)
        if (early) {
          this.earlyWindowItems.delete(id)
          this.applyWindowItemsTo(win, early, (early.params ?? {}) as Record<string, unknown>)
        }
        this.activeWindow = win
        return
      }

      case 'window_items': {
        const id = Number(p.windowId ?? 0)
        if (typeof p.stateId === 'number') {
          this.globalStateId = p.stateId
        }
        // Authoritative full window update clears non-authoritative outbound prediction overlay
        this.predictionOverlay.length = 0

        if (id === 0) {
          this.applyWindowItemsTo(this.playerWindow, packet, p)
          return
        }
        if (this.activeWindow && this.activeWindow.id === id) {
          this.applyWindowItemsTo(this.activeWindow, packet, p)
          return
        }
        // Buffer early window_items arriving before open_window (mineflayer@4.39.0:lib/plugins/inventory.js:L717-L744)
        if (this.earlyWindowItems.size >= 16) {
          const oldest = this.earlyWindowItems.keys().next().value
          if (oldest !== undefined) this.earlyWindowItems.delete(oldest)
        }
        this.earlyWindowItems.set(id, { ...packet, params: p })
        return
      }

      case 'set_slot': {
        const id = Number(p.windowId ?? 0)
        const slot = Number(p.slot ?? -1)
        if (typeof p.stateId === 'number') {
          this.globalStateId = p.stateId
        }
        // Legacy/general cursor update via windowId = -1, slot = -1
        if (id === -1 && slot === -1) {
          this.playerWindow.cursor = p.item ?? null
          if (this.activeWindow) this.activeWindow.cursor = p.item ?? null
          this.playerWindow.orderedDeltas.push(packet)
          return
        }
        if (slot < 0 || slot > MAX_SLOT_INDEX) {
          throw new PayloadBudgetError(`Out-of-range set_slot index ${slot}`)
        }
        const target =
          id === 0
            ? this.playerWindow
            : this.activeWindow && this.activeWindow.id === id
              ? this.activeWindow
              : this.lastClosedWindow && this.lastClosedWindow.id === id
                ? this.lastClosedWindow
                : undefined
        if (target) {
          target.slots[String(slot)] = p.item ?? null
          if (typeof p.stateId === 'number') target.stateId = p.stateId
          target.orderedDeltas.push(packet)
        }
        return
      }

      case 'set_cursor_item': {
        // 1.21.3+ direct cursor update — does NOT modify globalStateId
        const item = p.contents ?? null
        this.playerWindow.cursor = item
        this.playerWindow.orderedDeltas.push(packet)
        if (this.activeWindow) {
          this.activeWindow.cursor = item
          this.activeWindow.orderedDeltas.push(packet)
        }
        return
      }

      case 'set_player_inventory': {
        // 1.21.3+ direct player inventory update — does NOT modify globalStateId
        const rawSlot = Number(p.slotId ?? -1)
        const mapped = mapDirectPlayerInventorySlot(rawSlot)
        if (mapped === undefined) {
          throw new PayloadBudgetError(`Out-of-range set_player_inventory slotId ${rawSlot}`)
        }
        this.playerWindow.slots[String(mapped)] = p.contents ?? null
        this.playerWindow.orderedDeltas.push(packet)
        return
      }

      case 'close_window': {
        if (this.activeWindow) {
          this.activeWindow.active = false
          this.activeWindow.closeInitiator = 'server'
          this.lastClosedWindow = this.activeWindow
          this.activeWindow = undefined
        }
        return
      }

      case 'craft_progress_bar':
      case 'window_property': {
        const id = Number(p.windowId ?? 0)
        const target = this.activeWindow && this.activeWindow.id === id ? this.activeWindow : undefined
        if (target && typeof p.property === 'number' && typeof p.value === 'number') {
          target.properties[String(p.property)] = p.value
          target.orderedDeltas.push(packet)
        }
        return
      }

      case 'trade_list': {
        if (this.activeWindow) {
          this.activeWindow.trades = packet
        }
        return
      }

      case 'set_cooldown': {
        const key = String(p.itemID ?? p.cooldownGroup ?? '')
        if (key) {
          const ticks = Number(p.cooldownTicks ?? 0)
          if (ticks <= 0) {
            delete this.cooldowns[key]
          } else {
            this.cooldowns[key] = { ticks, sourceSeq: packet.seq }
          }
        }
        return
      }
    }
  }

  recordOutbound(
    intent:
      | { readonly kind: 'click'; readonly click: ClickIntent; readonly packet?: PacketRef }
      | { readonly kind: 'interaction'; readonly interaction: InteractionIntent }
      | { readonly kind: 'held_item_slot'; readonly slot: number }
      | { readonly kind: 'close_window'; readonly windowId: WindowId },
  ): void {
    switch (intent.kind) {
      case 'click': {
        this.pendingClicks.push(intent.click)
        if (intent.packet) this.predictionOverlay.push(intent.packet)
        return
      }
      case 'interaction': {
        if (intent.interaction.sequence > this.useItemSequence) {
          this.useItemSequence = intent.interaction.sequence
        }
        this.pendingInteractions.push(intent.interaction)
        return
      }
      case 'held_item_slot': {
        if (Number.isInteger(intent.slot) && intent.slot >= 0 && intent.slot <= 8) {
          this.effectiveSelectedSlot = intent.slot
        }
        return
      }
      case 'close_window': {
        if (this.activeWindow && this.activeWindow.id === intent.windowId) {
          this.activeWindow.active = false
          this.activeWindow.closeInitiator = 'client'
          this.lastClosedWindow = this.activeWindow
          this.activeWindow = undefined
        }
        return
      }
    }
  }

  private applyWindowItemsTo(win: WindowState, packet: PacketRef, p: Record<string, unknown>): void {
    win.fullBase = packet
    win.orderedDeltas = []
    win.slots = {}
    if (Array.isArray(p.items)) {
      if (p.items.length > MAX_SLOT_INDEX) {
        throw new PayloadBudgetError(`window_items length ${p.items.length} exceeds cap ${MAX_SLOT_INDEX}`)
      }
      for (let i = 0; i < p.items.length; i++) {
        win.slots[String(i)] = p.items[i] ?? null
      }
    }
    if ('carriedItem' in p) {
      win.cursor = p.carriedItem ?? null
    }
    if (typeof p.stateId === 'number') {
      win.stateId = p.stateId
    }
  }

  reset(): void {
    this.playerWindow = createEmptyWindow(0)
    this.activeWindow = undefined
    this.lastClosedWindow = undefined
    this.earlyWindowItems.clear()
    this.globalStateId = 0
    this.useItemSequence = 0
    this.effectiveSelectedSlot = null
    this.lastServerSelectedSlot = null
    this.pendingClicks.length = 0
    this.pendingInteractions.length = 0
    for (const k of Object.keys(this.cooldowns)) delete this.cooldowns[k]
    this.predictionOverlay.length = 0
  }

  snapshot(): InventoryState {
    const cloneWin = (w: WindowState): WindowState => ({
      ...w,
      orderedDeltas: [...w.orderedDeltas],
      slots: { ...w.slots },
      properties: { ...w.properties },
    })
    return {
      playerWindow: cloneWin(this.playerWindow),
      activeWindow: this.activeWindow ? cloneWin(this.activeWindow) : undefined,
      lastClosedWindow: this.lastClosedWindow ? cloneWin(this.lastClosedWindow) : undefined,
      globalStateId: this.globalStateId,
      useItemSequence: this.useItemSequence,
      effectiveSelectedSlot: this.effectiveSelectedSlot,
      lastServerSelectedSlot: this.lastServerSelectedSlot,
      pendingClicks: [...this.pendingClicks],
      pendingInteractions: [...this.pendingInteractions],
      cooldowns: { ...this.cooldowns },
      predictionOverlay: [...this.predictionOverlay],
    }
  }
}
