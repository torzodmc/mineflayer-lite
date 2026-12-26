import type { Bot, BotOptions } from 'mineflayer'
import { wrapWebInventoryPlugin } from '../mineflayer-adapters.js'
import type { PluginFn } from '../plugin-loader.js'

export interface PluginQuiesceAdapter {
  readonly package: string
  wrap(rawFn: PluginFn, options?: Readonly<Record<string, unknown>>): PluginFn
  quiesce(bot: Bot): Promise<void> | void
}

function bindOptionsWrapper(rawFn: PluginFn, options?: Readonly<Record<string, unknown>>): PluginFn {
  if (!options) return rawFn
  return (bot: Bot, botOpts: BotOptions) => rawFn(bot, { ...botOpts, ...options })
}

export const ECOSYSTEM_PLUGIN_ADAPTERS: Readonly<Record<string, PluginQuiesceAdapter>> = Object.freeze({
  'mineflayer-tool': {
    package: 'mineflayer-tool',
    wrap: bindOptionsWrapper,
    quiesce(bot: Bot) {
      const tool = (bot as unknown as { tool?: { stop?: () => void } }).tool
      tool?.stop?.()
    },
  },
  'mineflayer-collectblock': {
    package: 'mineflayer-collectblock',
    wrap: bindOptionsWrapper,
    quiesce(bot: Bot) {
      const cb = (bot as unknown as { collectBlock?: { cancelTask?: () => void } }).collectBlock
      cb?.cancelTask?.()
      const pf = (bot as unknown as { pathfinder?: { stop?: () => void } }).pathfinder
      pf?.stop?.()
    },
  },
  'mineflayer-pvp': {
    package: 'mineflayer-pvp',
    wrap: bindOptionsWrapper,
    quiesce(bot: Bot) {
      const pvp = (bot as unknown as { pvp?: { stop?: () => void; forceStop?: () => void } }).pvp
      pvp?.stop?.()
      pvp?.forceStop?.()
    },
  },
  'mineflayer-auto-eat': {
    package: 'mineflayer-auto-eat',
    wrap: bindOptionsWrapper,
    quiesce(bot: Bot) {
      const ae = (bot as unknown as {
        autoEat?: { disableAuto?: () => void; disable?: () => void; cancelTask?: () => void }
      }).autoEat
      ae?.disableAuto?.()
      ae?.disable?.()
      ae?.cancelTask?.()
    },
  },
  'mineflayer-armor-manager': {
    package: 'mineflayer-armor-manager',
    wrap: bindOptionsWrapper,
    quiesce(bot: Bot) {
      const am = (bot as unknown as { armorManager?: { _cleanup?: () => void; stop?: () => void } }).armorManager
      am?._cleanup?.()
      am?.stop?.()
    },
  },
  'mineflayer-web-inventory': {
    package: 'mineflayer-web-inventory',
    wrap(rawFn: PluginFn, options?: Readonly<Record<string, unknown>>): PluginFn {
      return wrapWebInventoryPlugin(
        rawFn as unknown as (bot: Bot, opts?: Record<string, unknown>) => void,
        { ...(options ?? {}), startOnLoad: false },
      )
    },
    async quiesce(bot: Bot) {
      const wi = (bot as unknown as { webInventory?: { stop?: () => Promise<void> | void } }).webInventory
      if (wi?.stop) {
        await Promise.resolve(wi.stop()).catch(() => {})
      }
    },
  },
  minecrafthawkeye: {
    package: 'minecrafthawkeye',
    wrap: bindOptionsWrapper,
    quiesce(bot: Bot) {
      const he = (bot as unknown as { hawkEye?: { stop?: () => void } }).hawkEye
      he?.stop?.()
    },
  },
})

export function getEcosystemPluginAdapter(packageName: string): PluginQuiesceAdapter | undefined {
  return ECOSYSTEM_PLUGIN_ADAPTERS[packageName]
}
