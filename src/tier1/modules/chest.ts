import {
  ProtocolCapabilityError,
  TaskTimeoutError,
  UnsupportedClickModeError,
} from '../../core/errors.js'
import { getProtocolCapabilities } from '../../core/version-matrix.js'
import type { EpochId, Tier1Module, WriteReceipt } from '../../core/types.js'
import { mapDirectPlayerInventorySlot } from '../../recorder/inventory-store.js'
import { createComponentParser, type ComponentParser, type ComponentView } from '../component-parser.js'
import { UnverifiedHashSlotAdapter, type LiteItemStack, type SlotHashAdapter } from '../hashed-slot.js'

/**
 * Verified generic chest table from prismarine-windows@2.10.0:index.js:L6-L18.
 */
export const GENERIC_CHEST_LAYOUTS: Readonly<Record<number, { kind: string; containerSlots: number; totalSlots: number }>> =
  Object.freeze({
    0: { kind: 'minecraft:generic_9x1', containerSlots: 9, totalSlots: 45 },
    1: { kind: 'minecraft:generic_9x2', containerSlots: 18, totalSlots: 54 },
    2: { kind: 'minecraft:generic_9x3', containerSlots: 27, totalSlots: 63 },
    3: { kind: 'minecraft:generic_9x4', containerSlots: 36, totalSlots: 72 },
    4: { kind: 'minecraft:generic_9x5', containerSlots: 45, totalSlots: 81 },
    5: { kind: 'minecraft:generic_9x6', containerSlots: 54, totalSlots: 90 },
  })

export interface LiteWindow {
  readonly epoch: EpochId
  readonly windowId: number
  readonly inventoryType: number
  readonly title: ComponentView
  readonly stateId: number
  readonly slots: readonly (LiteItemStack | null)[]
  readonly carriedItem: LiteItemStack | null
  readonly playerInventoryStart: number
}

export interface ClickRequest {
  readonly slot: number
  readonly mouseButton: number
  readonly mode: number
  readonly timeoutMs?: number
  readonly signal?: AbortSignal
}

export interface ChestCapability {
  readonly current: LiteWindow | null
  readonly playerSlots: readonly (LiteItemStack | null)[]
  readonly cursor: LiteItemStack | null
  click(request: ClickRequest): Promise<WriteReceipt>
  close(options?: { timeoutMs?: number; signal?: AbortSignal }): Promise<void>
  sync(options?: { timeoutMs?: number; signal?: AbortSignal }): Promise<void>
}

export interface ChestModuleOptions {
  readonly readOnly?: boolean
  readonly unmountPolicy?: 'discard' | 'close-if-owned'
  readonly clickTimeoutMs?: number
  readonly hashAdapter?: SlotHashAdapter
  readonly onWindowReady?: (win: LiteWindow) => void
  readonly onWindowClose?: (windowId: number, initiator: 'server' | 'client') => void
}

function normalizeInboundSlot(raw: unknown, usesComponents: boolean, parser: ComponentParser): LiteItemStack | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (usesComponents) {
    const count = Number(r.itemCount ?? 0)
    if (count <= 0) return null
    const components = Array.isArray(r.components) ? r.components : []
    const removeComponents = Array.isArray(r.removeComponents) ? r.removeComponents : []
    let display: ComponentView | undefined
    for (const c of components as Array<{ type?: string; data?: unknown }>) {
      if (c?.type === 'custom_name' && c.data !== undefined) {
        display = parser.parseAnonymousNbt(c.data)
        break
      }
      if (c?.type === 'item_name' && c.data !== undefined && !display) {
        display = parser.parseAnonymousNbt(c.data)
      }
    }
    return Object.freeze({
      itemId: Number(r.itemId ?? 0),
      itemCount: count,
      components: Object.freeze([...components]),
      removeComponents: Object.freeze([...removeComponents]),
      display,
    })
  }
  if (!r.present) return null
  const count = Number(r.itemCount ?? 0)
  if (count <= 0) return null
  return Object.freeze({
    itemId: Number(r.itemId ?? 0),
    itemCount: count,
    nbtData: r.nbtData,
  })
}

export function createChestModule(options: ChestModuleOptions = {}): Tier1Module<ChestCapability> {
  const defaultTimeoutMs = options.clickTimeoutMs ?? 5000
  const unmountPolicy = options.unmountPolicy ?? 'discard'

  return {
    id: 'chest',
    capabilities: options.readOnly ? ['chest:read'] : ['chest:read', 'chest:write'],
    defaultCoexistence: options.readOnly ? 'read-only' : 'suspend',
    create(ctx) {
      const caps = getProtocolCapabilities(ctx.version)
      const parser = createComponentParser()
      const hashAdapter: SlotHashAdapter = options.hashAdapter ?? new UnverifiedHashSlotAdapter(ctx.version)

      const playerSlots: (LiteItemStack | null)[] = new Array(46).fill(null)
      let cursor: LiteItemStack | null = null
      let currentWindow: LiteWindow | null = null
      let ownedOpen = false
      let windowGeneration = 0

      // Buffer early window_items arriving before open_window (research/06 §4.3)
      const earlyItems = new Map<number, { stateId: number; items: (LiteItemStack | null)[]; carried: LiteItemStack | null }>()
      let pendingOpen: { windowId: number; inventoryType: number; title: ComponentView; containerSlots: number } | null = null
      const syncWaiters: Array<() => void> = []

      const notifySync = () => {
        while (syncWaiters.length > 0) {
          syncWaiters.shift()!()
        }
      }

      const publishWindow = (
        windowId: number,
        inventoryType: number,
        title: ComponentView,
        containerSlots: number,
        stateId: number,
        items: (LiteItemStack | null)[],
        carried: LiteItemStack | null,
      ) => {
        cursor = carried
        currentWindow = Object.freeze({
          epoch: ctx.epoch,
          windowId,
          inventoryType,
          title,
          stateId,
          slots: Object.freeze([...items]),
          carriedItem: carried,
          playerInventoryStart: containerSlots,
        })
        ownedOpen = true
        windowGeneration++
        options.onWindowReady?.(currentWindow)
        notifySync()
      }

      ctx.client.on('open_window', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        const windowId = Number(p.windowId ?? 0)
        const invType = Number(p.inventoryType ?? -1)
        const layout = GENERIC_CHEST_LAYOUTS[invType]
        if (!layout) {
          // Reject unsupported window types instead of guessing slot counts
          pendingOpen = null
          return
        }
        const title = caps.chatComponentsAreNbt
          ? parser.parseAnonymousNbt(p.windowTitle)
          : parser.parseNormalized(p.windowTitle)

        const early = earlyItems.get(windowId)
        if (early) {
          earlyItems.delete(windowId)
          pendingOpen = null
          publishWindow(windowId, invType, title, layout.containerSlots, early.stateId, early.items, early.carried)
        } else {
          pendingOpen = { windowId, inventoryType: invType, title, containerSlots: layout.containerSlots }
        }
      })

      ctx.client.on('window_items', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        const windowId = Number(p.windowId ?? 0)
        const stateId = Number(p.stateId ?? 0)
        const rawItems = Array.isArray(p.items) ? p.items : []
        const items = rawItems.map((s) => normalizeInboundSlot(s, caps.itemUsesDataComponents, parser))
        const carried = normalizeInboundSlot(p.carriedItem, caps.itemUsesDataComponents, parser)

        if (windowId === 0) {
          for (let i = 0; i < Math.min(46, items.length); i++) playerSlots[i] = items[i] ?? null
          cursor = carried
          notifySync()
          return
        }
        if (pendingOpen && pendingOpen.windowId === windowId) {
          const open = pendingOpen
          pendingOpen = null
          publishWindow(windowId, open.inventoryType, open.title, open.containerSlots, stateId, items, carried)
          return
        }
        if (currentWindow && currentWindow.windowId === windowId) {
          publishWindow(
            windowId,
            currentWindow.inventoryType,
            currentWindow.title,
            currentWindow.playerInventoryStart,
            stateId,
            items,
            carried,
          )
          return
        }
        if (earlyItems.size >= 8) {
          const oldest = earlyItems.keys().next().value
          if (oldest !== undefined) earlyItems.delete(oldest)
        }
        earlyItems.set(windowId, { stateId, items, carried })
      })

      ctx.client.on('set_slot', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        const windowId = Number(p.windowId ?? 0)
        const slot = Number(p.slot ?? -1)
        const stateId = typeof p.stateId === 'number' ? p.stateId : undefined
        const item = normalizeInboundSlot(p.item, caps.itemUsesDataComponents, parser)

        if (windowId === -1 && slot === -1) {
          cursor = item
          notifySync()
          return
        }
        if (windowId === 0 && slot >= 0 && slot < playerSlots.length) {
          playerSlots[slot] = item
          notifySync()
          return
        }
        if (currentWindow && currentWindow.windowId === windowId && slot >= 0 && slot < currentWindow.slots.length) {
          const nextSlots = [...currentWindow.slots]
          nextSlots[slot] = item
          currentWindow = Object.freeze({
            ...currentWindow,
            stateId: stateId ?? currentWindow.stateId,
            slots: Object.freeze(nextSlots),
          })
          notifySync()
        }
      })

      ctx.client.on('set_cursor_item', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        cursor = normalizeInboundSlot(p.contents, caps.itemUsesDataComponents, parser)
        if (currentWindow) {
          currentWindow = Object.freeze({ ...currentWindow, carriedItem: cursor })
        }
        notifySync()
      })

      ctx.client.on('set_player_inventory', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        const mapped = mapDirectPlayerInventorySlot(Number(p.slotId ?? -1))
        if (mapped !== undefined && mapped < playerSlots.length) {
          playerSlots[mapped] = normalizeInboundSlot(p.contents, caps.itemUsesDataComponents, parser)
          notifySync()
        }
      })

      const clearActiveWindow = (initiator: 'server' | 'client') => {
        if (!currentWindow) return
        const closedId = currentWindow.windowId
        // Mirror container's player-inventory region back into window 0
        const start = currentWindow.playerInventoryStart
        for (let i = 0; i < 36 && start + i < currentWindow.slots.length; i++) {
          playerSlots[9 + i] = currentWindow.slots[start + i] ?? null
        }
        currentWindow = null
        ownedOpen = false
        windowGeneration++
        options.onWindowClose?.(closedId, initiator)
      }

      ctx.client.on('close_window', () => clearActiveWindow('server'))
      ctx.client.on('login', () => {
        currentWindow = null
        pendingOpen = null
        earlyItems.clear()
        ownedOpen = false
      })
      ctx.client.on('respawn', () => {
        currentWindow = null
        pendingOpen = null
        earlyItems.clear()
        ownedOpen = false
      })

      // Optional single cleanup close on unmount (never on physical disconnect)
      ctx.signal.addEventListener('abort', () => {
        const reason = ctx.signal.reason
        if (
          unmountPolicy === 'close-if-owned' &&
          ownedOpen &&
          currentWindow &&
          reason !== 'disconnected' &&
          !options.readOnly &&
          ctx.client.state === 'MOUNTED'
        ) {
          const id = currentWindow.windowId
          ownedOpen = false
          void ctx.client.write('close_window', { windowId: id }).catch(() => {})
        }
      })

      let clickQueue: Promise<unknown> = Promise.resolve()

      return {
        get current() {
          return currentWindow
        },
        get playerSlots() {
          return Object.freeze([...playerSlots])
        },
        get cursor() {
          return cursor
        },

        async click(request: ClickRequest): Promise<WriteReceipt> {
          if (options.readOnly) {
            throw new ProtocolCapabilityError('Chest module is read-only', { epoch: ctx.epoch })
          }
          if (request.mode !== 0 && request.mode !== 1) {
            throw new UnsupportedClickModeError(request.mode, { epoch: ctx.epoch })
          }
          const runClick = async (): Promise<WriteReceipt> => {
            const win = currentWindow
            if (!win) {
              throw new ProtocolCapabilityError('No active generic chest window open', { epoch: ctx.epoch })
            }
            const genAtStart = windowGeneration
            const targetItem = request.slot >= 0 && request.slot < win.slots.length ? win.slots[request.slot] ?? null : null
            const predictedCursor = request.mode === 0 && request.mouseButton === 0 ? targetItem : cursor
            const predictedSlot = request.mode === 0 && request.mouseButton === 0 ? cursor : null

            // Validate & serialize changedSlots and cursorItem via SlotHashAdapter
            // On 1.21.5–26.1 with UnverifiedHashSlotAdapter, any component-bearing stack throws MissingHashAdapterError!
            const wireCursor = hashAdapter.toWireClickSlot(predictedCursor)
            const changedSlots: Array<{ location: number; item: unknown }> = []
            if (request.slot >= 0 && request.slot < win.slots.length) {
              changedSlots.push({
                location: request.slot,
                item: hashAdapter.toWireClickSlot(predictedSlot),
              })
            }

            if (windowGeneration !== genAtStart) {
              throw new ProtocolCapabilityError('Window generation changed before click submission', { epoch: ctx.epoch })
            }

            const receipt = await ctx.client.write('window_click', {
              windowId: win.windowId,
              stateId: win.stateId,
              slot: request.slot,
              mouseButton: request.mouseButton,
              mode: request.mode,
              changedSlots,
              cursorItem: wireCursor,
            })

            const timeoutMs = request.timeoutMs ?? defaultTimeoutMs
            if (timeoutMs > 0) {
              await new Promise<void>((resolve, reject) => {
                const onAbort = () => {
                  clearTimeout(timer)
                  reject(
                    new TaskTimeoutError('Chest click cancelled after local acceptance', {
                      epoch: ctx.epoch,
                      remoteDisposition: 'unknown',
                    }),
                  )
                }
                const timer = setTimeout(() => {
                  request.signal?.removeEventListener('abort', onAbort)
                  reject(
                    new TaskTimeoutError(`Chest click settlement timed out after ${timeoutMs}ms`, {
                      epoch: ctx.epoch,
                      remoteDisposition: 'unknown',
                    }),
                  )
                }, timeoutMs)
                request.signal?.addEventListener('abort', onAbort, { once: true })
                syncWaiters.push(() => {
                  clearTimeout(timer)
                  request.signal?.removeEventListener('abort', onAbort)
                  resolve()
                })
              })
            }

            return receipt
          }

          const chained = clickQueue.then(runClick, runClick)
          clickQueue = chained.catch(() => {})
          return chained
        },

        async close(): Promise<void> {
          if (!currentWindow) return
          const id = currentWindow.windowId
          clearActiveWindow('client')
          await ctx.client.write('close_window', { windowId: id })
        },

        async sync(syncOpts?: { timeoutMs?: number }): Promise<void> {
          const win = currentWindow
          const windowId = win ? win.windowId : 0
          await ctx.client.write('window_click', {
            windowId,
            stateId: -1,
            slot: -999,
            mouseButton: 2,
            mode: 5,
            changedSlots: [],
            cursorItem: hashAdapter.toWireClickSlot(null),
          })
          const timeoutMs = syncOpts?.timeoutMs ?? defaultTimeoutMs
          if (timeoutMs > 0) {
            await new Promise<void>((resolve, reject) => {
              const timer = setTimeout(() => reject(new TaskTimeoutError('Window sync timed out')), timeoutMs)
              syncWaiters.push(() => {
                clearTimeout(timer)
                resolve()
              })
            })
          }
        },
      }
    },
  }
}
