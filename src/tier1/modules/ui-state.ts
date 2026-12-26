import { ScopeUnmountedError, TaskTimeoutError } from '../../core/errors.js'
import type { Tier1Module } from '../../core/types.js'
import { createComponentParser, type ComponentParser, type ComponentParserOptions } from '../component-parser.js'

export interface LiteScoreboardLine {
  readonly entry: string
  readonly displayText: string
  readonly score: number
}

export interface LiteScoreboardSnapshot {
  readonly name: string
  readonly title: string
  readonly lines: readonly LiteScoreboardLine[]
}

export interface LiteBossBarSnapshot {
  readonly uuid: string
  readonly title: string
  readonly health: number
  readonly color: number
  readonly dividers: number
}

export interface LiteUiSnapshot {
  readonly sidebar: LiteScoreboardSnapshot | null
  readonly scoreboards: Readonly<Record<string, LiteScoreboardSnapshot>>
  readonly tabHeader: string
  readonly tabFooter: string
  readonly bossBars: Readonly<Record<string, LiteBossBarSnapshot>>
  readonly title: string
  readonly subtitle: string
  readonly actionBar: string
}

export interface UiStateCapability {
  getSnapshot(): LiteUiSnapshot
  waitForSidebarMatch(
    pattern: RegExp,
    opts?: { readonly timeoutMs?: number; readonly signal?: AbortSignal },
  ): Promise<LiteScoreboardLine>
  onUpdate(fn: (snap: LiteUiSnapshot) => void): () => void
}

export interface UiStateModuleOptions {
  readonly parserOptions?: ComponentParserOptions
}

interface InternalObjective {
  name: string
  title: string
  scores: Map<string, { score: number; displayName?: string }>
}

interface InternalTeam {
  name: string
  prefix: string
  suffix: string
  members: Set<string>
}

interface InternalBossBar {
  uuid: string
  title: string
  health: number
  color: number
  dividers: number
}

function parseComponentText(parser: ComponentParser, raw: unknown): string {
  if (raw === null || raw === undefined) return ''
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (trimmed.startsWith('{') || trimmed.startsWith('[') || trimmed.startsWith('"')) {
      return parser.parseJson(raw).text
    }
    return raw
  }
  return parser.parseAnonymousNbt(raw).text
}

/**
 * Zero-Mineflayer read-only Tier 1 Server-UI State module (`V2-G04`).
 * Tracks scoreboards (legacy action=0/1 & modern no-action + reset_score), teams prefix/suffix,
 * tab header/footer, boss bars, titles, and action bar with `defaultCoexistence: 'read-only'`.
 */
export function createUiStateModule(opts: UiStateModuleOptions = {}): Tier1Module<UiStateCapability> {
  return {
    id: 'ui-state',
    capabilities: ['ui:read'],
    defaultCoexistence: 'read-only',
    create(ctx) {
      const parser = createComponentParser(opts.parserOptions)
      const objectives = new Map<string, InternalObjective>()
      const teams = new Map<string, InternalTeam>()
      const memberToTeam = new Map<string, string>()
      const bossBars = new Map<string, InternalBossBar>()
      let sidebarObjectiveName: string | null = null
      let tabHeader = ''
      let tabFooter = ''
      let title = ''
      let subtitle = ''
      let actionBar = ''

      const updateListeners = new Set<(snap: LiteUiSnapshot) => void>()

      const buildObjectiveSnap = (obj: InternalObjective): LiteScoreboardSnapshot => {
        const lines: LiteScoreboardLine[] = []
        for (const [entry, info] of obj.scores.entries()) {
          const teamName = memberToTeam.get(entry)
          const team = teamName ? teams.get(teamName) : undefined
          const displayText =
            info.displayName !== undefined
              ? info.displayName
              : team
                ? `${team.prefix}${entry}${team.suffix}`
                : entry
          lines.push({ entry, displayText, score: info.score })
        }
        lines.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.entry.localeCompare(b.entry)))
        return { name: obj.name, title: obj.title, lines }
      }

      const getSnapshot = (): LiteUiSnapshot => {
        const scoreboards: Record<string, LiteScoreboardSnapshot> = {}
        for (const [name, obj] of objectives.entries()) {
          scoreboards[name] = buildObjectiveSnap(obj)
        }
        const sidebar = sidebarObjectiveName ? (scoreboards[sidebarObjectiveName] ?? null) : null
        const bbOut: Record<string, LiteBossBarSnapshot> = {}
        for (const [uuid, bb] of bossBars.entries()) {
          bbOut[uuid] = { ...bb }
        }
        return {
          sidebar,
          scoreboards,
          tabHeader,
          tabFooter,
          bossBars: bbOut,
          title,
          subtitle,
          actionBar,
        }
      }

      const notify = () => {
        if (updateListeners.size === 0) return
        const snap = getSnapshot()
        for (const fn of [...updateListeners]) {
          try {
            fn(snap)
          } catch {
            // isolate observer errors
          }
        }
      }

      ctx.client.on('scoreboard_objective', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        const name = typeof p.name === 'string' ? p.name : ''
        if (!name) return
        const action = Number(p.action ?? 0)
        if (action === 1) {
          objectives.delete(name)
          if (sidebarObjectiveName === name) sidebarObjectiveName = null
        } else {
          const parsedTitle = parseComponentText(parser, p.displayText ?? p.display_text ?? '')
          const existing = objectives.get(name)
          if (existing) {
            existing.title = parsedTitle
          } else {
            objectives.set(name, { name, title: parsedTitle, scores: new Map() })
          }
        }
        notify()
      })

      ctx.client.on('scoreboard_display_objective', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        const pos = Number(p.position ?? -1)
        const name = typeof p.name === 'string' ? p.name : ''
        if (pos === 1) {
          sidebarObjectiveName = name || null
        }
        notify()
      })

      ctx.client.on('scoreboard_score', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        const objectiveName = String(p.scoreName ?? p.objectiveName ?? p.objective_name ?? '')
        const entry = String(p.itemName ?? p.entityName ?? p.entity_name ?? '')
        if (!objectiveName || !entry) return
        const obj = objectives.get(objectiveName)
        if (!obj) return
        // Legacy 1.20.2 has explicit action: 0 = upsert, 1 = remove; modern 1.20.3+ omits action
        if (p.action === 1) {
          obj.scores.delete(entry)
        } else {
          const score = Number(p.value ?? p.score ?? 0)
          const displayName =
            p.display_name !== undefined && p.display_name !== null
              ? parseComponentText(parser, p.display_name)
              : undefined
          obj.scores.set(entry, { score, displayName })
        }
        notify()
      })

      ctx.client.on('reset_score', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        const entry = String(p.entity_name ?? p.entityName ?? p.itemName ?? '')
        if (!entry) return
        const objName = typeof p.objective_name === 'string'
          ? p.objective_name
          : typeof p.objectiveName === 'string'
            ? p.objectiveName
            : undefined
        if (objName) {
          objectives.get(objName)?.scores.delete(entry)
        } else {
          for (const obj of objectives.values()) obj.scores.delete(entry)
        }
        notify()
      })

      const handleTeam = (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        const teamName = String(p.team ?? p.name ?? '')
        if (!teamName) return
        const mode = Number(p.mode ?? 0)
        if (mode === 1) {
          const old = teams.get(teamName)
          if (old) {
            for (const m of old.members) {
              if (memberToTeam.get(m) === teamName) memberToTeam.delete(m)
            }
            teams.delete(teamName)
          }
        } else if (mode === 0) {
          const prefix = parseComponentText(parser, p.prefix)
          const suffix = parseComponentText(parser, p.suffix)
          const members = new Set<string>()
          if (Array.isArray(p.players)) {
            for (const m of p.players) {
              const s = String(m)
              members.add(s)
              memberToTeam.set(s, teamName)
            }
          }
          teams.set(teamName, { name: teamName, prefix, suffix, members })
        } else if (mode === 2) {
          const existing = teams.get(teamName)
          if (existing) {
            existing.prefix = parseComponentText(parser, p.prefix)
            existing.suffix = parseComponentText(parser, p.suffix)
          }
        } else if (mode === 3) {
          const existing = teams.get(teamName)
          if (existing && Array.isArray(p.players)) {
            for (const m of p.players) {
              const s = String(m)
              existing.members.add(s)
              memberToTeam.set(s, teamName)
            }
          }
        } else if (mode === 4) {
          const existing = teams.get(teamName)
          if (existing && Array.isArray(p.players)) {
            for (const m of p.players) {
              const s = String(m)
              existing.members.delete(s)
              if (memberToTeam.get(s) === teamName) memberToTeam.delete(s)
            }
          }
        }
        notify()
      }
      ctx.client.on('teams', handleTeam)
      ctx.client.on('scoreboard_team', handleTeam)

      ctx.client.on('playerlist_header', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        tabHeader = parseComponentText(parser, p.header)
        tabFooter = parseComponentText(parser, p.footer)
        notify()
      })

      const handleBossBar = (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        const uuid = String(p.entityUUID ?? p.uuid ?? '')
        if (!uuid) return
        const action = Number(p.action ?? 0)
        if (action === 0) {
          bossBars.set(uuid, {
            uuid,
            title: parseComponentText(parser, p.title),
            health: Number(p.health ?? 0),
            color: Number(p.color ?? 0),
            dividers: Number(p.dividers ?? 0),
          })
        } else if (action === 1) {
          bossBars.delete(uuid)
        } else if (action === 2) {
          const bb = bossBars.get(uuid)
          if (bb) bb.health = Number(p.health ?? bb.health)
        } else if (action === 3) {
          const bb = bossBars.get(uuid)
          if (bb) bb.title = parseComponentText(parser, p.title)
        } else if (action === 4) {
          const bb = bossBars.get(uuid)
          if (bb) {
            bb.color = Number(p.color ?? bb.color)
            bb.dividers = Number(p.dividers ?? bb.dividers)
          }
        }
        notify()
      }
      ctx.client.on('boss_bar', handleBossBar)
      ctx.client.on('bossbar', handleBossBar)

      ctx.client.on('set_title_text', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        title = parseComponentText(parser, p.text)
        notify()
      })

      ctx.client.on('set_title_subtitle', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        subtitle = parseComponentText(parser, p.text)
        notify()
      })

      ctx.client.on('clear_titles', () => {
        title = ''
        subtitle = ''
        notify()
      })

      ctx.client.on('action_bar', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        actionBar = parseComponentText(parser, p.text ?? p.content)
        notify()
      })

      ctx.client.on('system_chat', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        if (p.isActionBar) {
          actionBar = parseComponentText(parser, p.content)
          notify()
        }
      })

      const onUpdate = (fn: (snap: LiteUiSnapshot) => void): (() => void) => {
        updateListeners.add(fn)
        return () => {
          updateListeners.delete(fn)
        }
      }

      const waitForSidebarMatch = (
        pattern: RegExp,
        waitOpts: { readonly timeoutMs?: number; readonly signal?: AbortSignal } = {},
      ): Promise<LiteScoreboardLine> => {
        const initial = getSnapshot().sidebar
        if (initial) {
          const hit = initial.lines.find((l) => pattern.test(l.displayText))
          if (hit) return Promise.resolve(hit)
        }

        return new Promise<LiteScoreboardLine>((resolve, reject) => {
          if (ctx.signal.aborted) {
            reject(new ScopeUnmountedError('ui-state scope unmounted', { epoch: ctx.epoch }))
            return
          }
          if (waitOpts.signal?.aborted) {
            reject(new TaskTimeoutError('waitForSidebarMatch aborted', { epoch: ctx.epoch }))
            return
          }

          let settled = false
          let timer: NodeJS.Timeout | null = null
          const cleanup = () => {
            unsub()
            if (timer !== null) ctx.client.clearTimeout(timer)
            ctx.signal.removeEventListener('abort', onScopeAbort)
            waitOpts.signal?.removeEventListener('abort', onCallerAbort)
          }
          const onScopeAbort = () => {
            if (settled) return
            settled = true
            cleanup()
            reject(new ScopeUnmountedError('ui-state scope unmounted', { epoch: ctx.epoch }))
          }
          const onCallerAbort = () => {
            if (settled) return
            settled = true
            cleanup()
            reject(new TaskTimeoutError('waitForSidebarMatch aborted', { epoch: ctx.epoch }))
          }

          const unsub = onUpdate((snap) => {
            if (settled || !snap.sidebar) return
            const hit = snap.sidebar.lines.find((l) => pattern.test(l.displayText))
            if (hit) {
              settled = true
              cleanup()
              resolve(hit)
            }
          })

          ctx.signal.addEventListener('abort', onScopeAbort, { once: true })
          waitOpts.signal?.addEventListener('abort', onCallerAbort, { once: true })

          if (waitOpts.timeoutMs !== undefined && waitOpts.timeoutMs > 0) {
            timer = ctx.client.setTimeout(() => {
              if (settled) return
              settled = true
              cleanup()
              reject(new TaskTimeoutError(`waitForSidebarMatch timed out after ${waitOpts.timeoutMs}ms`, { epoch: ctx.epoch }))
            }, waitOpts.timeoutMs)
          }
        })
      }

      return {
        getSnapshot,
        waitForSidebarMatch,
        onUpdate,
      }
    },
  }
}
