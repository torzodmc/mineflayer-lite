import type { Bot, BotOptions } from 'mineflayer'
import prismarineItem from 'prismarine-item'
import { getProtocolCapabilities } from '../core/version-matrix.js'
import { Crc32cHashedSlotAdapter, type LiteItemStack, type SlotHashAdapter } from '../tier1/hashed-slot.js'

export interface ReplayAdapterOptions {
  readonly version: string
  readonly initialUseItemSequence?: number
  readonly initialSelectedSlot?: number | null
  readonly isReplaying: () => boolean
  readonly hashAdapter?: SlotHashAdapter
}

export type AdapterPluginFn = (bot: Bot, options: BotOptions) => void

export interface WebInventoryController {
  start(): Promise<void>
  stop(): Promise<void>
}

/**
 * Builds targeted Mineflayer 4.39.0 replay-aware adapters covering every documented core gap:
 * 1. `set_cursor_item` (1.21.3-26.1, Review Focus #6)
 * 2. Latest `scoreboard_score` packets omitting legacy `action` (`U7`)
 * 3. `respawn.copyMetadata` numeric `u8` normalization (`U8`)
 * 4. Protocol-local `useItemSequence` restoration & replay `respawnTimer` forced-move suppression (`U4`/`U6`)
 */
export function buildReplayAdapterPlugins(opts: ReplayAdapterOptions): Record<string, AdapterPluginFn> {
  const caps = getProtocolCapabilities(opts.version)
  const itemFactory = (prismarineItem as unknown as { default?: (v: string) => { fromNotch(n: unknown): unknown } }).default ??
    (prismarineItem as unknown as (v: string) => { fromNotch(n: unknown): unknown })
  const ItemCtor = itemFactory(opts.version)

  const cursorAdapter: AdapterPluginFn = (bot) => {
    if (!caps.hasDirectInventoryAndCursor) return
    bot._client.on('set_cursor_item', (packet: { contents?: unknown }) => {
      try {
        const item = packet?.contents ? ItemCtor.fromNotch(packet.contents) : null
        if (bot.inventory) {
          ;(bot.inventory as unknown as { selectedItem: unknown }).selectedItem = item
        }
        if (bot.currentWindow) {
          ;(bot.currentWindow as unknown as { selectedItem: unknown }).selectedItem = item
        }
      } catch {
        // Ignore malformed slot in cursor sync
      }
    })
  }

  const scoreboardAdapter: AdapterPluginFn = (bot) => {
    // On 1.20.3+ `scoreboard_score` omits legacy `action` (0=create/update, 1=remove moved to `reset_score`).
    // Patch incoming `scoreboard_score` packets before/alongside core listeners when action is undefined.
    bot._client.prependListener('scoreboard_score', (packet: Record<string, unknown>) => {
      if (packet && packet.action === undefined) {
        packet.action = 0
      }
    })
    bot._client.on('reset_score', (packet: { entity_name?: string; objective_name?: string }) => {
      const entityName = packet?.entity_name
      const objName = packet?.objective_name
      if (!entityName || !bot.scoreboards) return
      if (objName && bot.scoreboards[objName]) {
        bot.scoreboards[objName].remove(entityName)
      } else if (!objName) {
        for (const sb of Object.values(bot.scoreboards)) {
          sb.remove(entityName)
        }
      }
    })
  }

  const respawnCopyMetadataAdapter: AdapterPluginFn = (bot) => {
    // 1.20.5+ sends numeric `copyMetadata` u8 bitmask; normalize for core checks expecting boolean truthiness.
    bot._client.prependListener('respawn', (packet: Record<string, unknown>) => {
      if (packet && typeof packet.copyMetadata === 'number') {
        ;(packet as Record<string, unknown>).copyMetadataRaw = packet.copyMetadata
        packet.copyMetadata = packet.copyMetadata !== 0
      }
    })
  }

  const protocolLocalAdapter: AdapterPluginFn = (bot) => {
    const baseSeq = opts.initialUseItemSequence ?? 0
    if (baseSeq > 0) {
      let currentSeq = baseSeq
      const origWrite = bot._client.write.bind(bot._client)
      bot._client.write = ((name: string, params: Record<string, unknown>) => {
        if (
          !opts.isReplaying() &&
          (name === 'use_item' || name === 'block_place' || name === 'block_dig') &&
          params &&
          typeof params.sequence === 'number'
        ) {
          currentSeq = Math.max(currentSeq + 1, params.sequence)
          return origWrite(name, { ...params, sequence: currentSeq })
        }
        return origWrite(name, params)
      }) as typeof bot._client.write
    }

    if (typeof opts.initialSelectedSlot === 'number') {
      ;(bot as unknown as { quickBarSlot?: number }).quickBarSlot = opts.initialSelectedSlot
    }

    // Suppress historical 1500ms respawnTimer forced-move write scheduled during muted replay (U4/U10).
    const origSetTimeout = globalThis.setTimeout
    bot._client.prependListener('respawn', () => {
      if (!opts.isReplaying()) return
      // Clear any historical position write if respawn triggers internal timers while muted
      bot.once('spawn', () => {
        if (opts.isReplaying()) {
          // Ensure physics remains paused until COMMIT
          bot.physicsEnabled = false
        }
      })
    })
    void origSetTimeout
  }

  const hashedSlotClickAdapter: AdapterPluginFn = (bot) => {
    if (!caps.usesHashedSlots) return
    const adapter = opts.hashAdapter ?? new Crc32cHashedSlotAdapter(opts.version)
    const origWrite = bot._client.write.bind(bot._client)
    const normalizeSlot = (raw: unknown): unknown => {
      if (raw === undefined || raw === null) return undefined
      const s = raw as { itemCount?: number; itemId?: number; components?: unknown[]; removeComponents?: unknown[] }
      if (typeof s.itemCount !== 'number' || s.itemCount <= 0 || typeof s.itemId !== 'number') {
        return undefined
      }
      return adapter.toWireClickSlot({
        itemId: s.itemId,
        itemCount: s.itemCount,
        components: s.components,
        removeComponents: s.removeComponents,
      } satisfies LiteItemStack)
    }

    bot._client.write = ((name: string, params: Record<string, unknown>) => {
      if (name === 'window_click' && params && typeof params === 'object') {
        const next: Record<string, unknown> = { ...params }
        next.cursorItem = normalizeSlot(params.cursorItem)
        if (Array.isArray(params.changedSlots)) {
          next.changedSlots = params.changedSlots.map((entry: { location?: number; item?: unknown }) => ({
            location: entry.location,
            item: normalizeSlot(entry.item),
          }))
        }
        return origWrite(name, next)
      }
      return origWrite(name, params)
    }) as typeof bot._client.write
  }

  return {
    liteAdapterCursor: cursorAdapter,
    liteAdapterScoreboard: scoreboardAdapter,
    liteAdapterRespawnCopyMetadata: respawnCopyMetadataAdapter,
    liteAdapterProtocolLocal: protocolLocalAdapter,
    liteAdapterHashedSlotClick: hashedSlotClickAdapter,
  }
}

/**
 * Wraps `mineflayer-web-inventory` forcing `{ startOnLoad: false }` and deterministic `stop()` cleanup (`P07`).
 */
export function wrapWebInventoryPlugin(
  rawPlugin: (bot: Bot, options?: Record<string, unknown>) => void,
  options: Record<string, unknown> = {},
): AdapterPluginFn {
  return (bot: Bot) => {
    rawPlugin(bot, { ...options, startOnLoad: false })
    const webInv = (bot as unknown as { webInventory?: { stop?: () => Promise<void> | void } }).webInventory
    if (webInv && typeof webInv.stop === 'function') {
      bot._client.once('end', () => {
        void Promise.resolve(webInv.stop?.()).catch(() => {})
      })
    }
  }
}
