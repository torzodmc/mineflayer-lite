import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Bot, BotOptions } from 'mineflayer'
import { PluginBootstrapError } from '../core/errors.js'
import { getEcosystemPluginAdapter, type PluginQuiesceAdapter } from './plugin-adapters/index.js'

export interface PluginSpec {
  readonly package: string
  readonly version: string
  readonly fileUrl: string
  readonly export?: string
  readonly options?: Readonly<Record<string, unknown>>
  readonly integrity?: string
  readonly after?: readonly string[]
}

export type PluginFn = (bot: Bot, options: BotOptions) => void

export const KNOWN_PLUGIN_ORDER: readonly string[] = [
  'mineflayer-pathfinder',
  'mineflayer-tool',
  'mineflayer-collectblock',
  'mineflayer-pvp',
  '@nxg-org/mineflayer-util-plugin',
  'mineflayer-auto-eat',
  'mineflayer-armor-manager',
  'mineflayer-web-inventory',
  'minecrafthawkeye',
]

const REQUIRED_DEPENDENCIES: Readonly<Record<string, readonly string[]>> = {
  'mineflayer-collectblock': ['mineflayer-pathfinder', 'mineflayer-tool'],
  'mineflayer-pvp': ['mineflayer-pathfinder'],
  'mineflayer-auto-eat': ['@nxg-org/mineflayer-util-plugin'],
}

const EXPECTED_PROVIDERS: Readonly<Record<string, string>> = {
  'mineflayer-pathfinder': 'pathfinder',
  'mineflayer-tool': 'tool',
  'mineflayer-collectblock': 'collectBlock',
  'mineflayer-pvp': 'pvp',
  'mineflayer-auto-eat': 'autoEat',
  'mineflayer-armor-manager': 'armorManager',
}

export interface ResolvedPluginEntry {
  readonly spec: PluginSpec
  readonly key: string
  readonly fn: PluginFn
  readonly expectedProvider?: string
  readonly adapter?: PluginQuiesceAdapter
}

export interface ResolvedPluginPlan {
  readonly entries: readonly ResolvedPluginEntry[]
  quiesceAll(bot: Bot): Promise<void>
}

const EXACT_SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/

function normalizePath(p: string): string {
  const resolved = path.resolve(p)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

function isWithinTrustedRoots(filePath: string, trustedRoots: readonly string[]): boolean {
  if (trustedRoots.length === 0) return false
  const target = normalizePath(filePath)
  for (const root of trustedRoots) {
    const normRoot = normalizePath(root)
    const prefix = normRoot.endsWith(path.sep) ? normRoot : normRoot + path.sep
    if (target === normRoot || target.startsWith(prefix)) {
      return true
    }
  }
  return false
}

async function verifyPackageVersionIfPresent(filePath: string, spec: PluginSpec): Promise<void> {
  // Walk up at most 4 parent directories looking for the package's own package.json
  let dir = path.dirname(filePath)
  for (let i = 0; i < 4; i++) {
    const pkgPath = path.join(dir, 'package.json')
    try {
      const raw = await readFile(pkgPath, 'utf8')
      const parsed = JSON.parse(raw) as { name?: string; version?: string }
      if (parsed.name === spec.package) {
        if (parsed.version !== spec.version) {
          throw new PluginBootstrapError(
            `Plugin ${spec.package} version mismatch: expected ${spec.version}, found ${parsed.version ?? 'unknown'}`,
            { code: 'PLUGIN_VERSION_MISMATCH' },
          )
        }
        return
      }
    } catch (err) {
      if (err instanceof PluginBootstrapError) throw err
    }
    const parent = path.dirname(dir)
    if (parent === dir) break
    dir = parent
  }
}

async function verifyIntegrity(filePath: string, integrity: string, pkgName: string): Promise<void> {
  const bytes = await readFile(filePath)
  if (integrity.startsWith('sha256-')) {
    const actual = `sha256-${createHash('sha256').update(bytes).digest('base64')}`
    if (actual !== integrity) {
      throw new PluginBootstrapError(`Integrity mismatch for plugin ${pkgName}`, { code: 'PLUGIN_INTEGRITY_MISMATCH' })
    }
  } else if (integrity.startsWith('sha256:')) {
    const actual = `sha256:${createHash('sha256').update(bytes).digest('hex')}`
    if (actual !== integrity) {
      throw new PluginBootstrapError(`Integrity mismatch for plugin ${pkgName}`, { code: 'PLUGIN_INTEGRITY_MISMATCH' })
    }
  } else {
    throw new PluginBootstrapError(`Unsupported integrity algorithm for plugin ${pkgName}: ${integrity}`, {
      code: 'PLUGIN_INTEGRITY_MISMATCH',
    })
  }
}

function orderPluginSpecs(specs: readonly PluginSpec[]): PluginSpec[] {
  const byPkg = new Map<string, PluginSpec>()
  for (const s of specs) {
    if (byPkg.has(s.package)) {
      throw new PluginBootstrapError(`Duplicate plugin specification: ${s.package}`, { code: 'PLUGIN_DUPLICATE' })
    }
    byPkg.set(s.package, s)
  }

  // Validate required dependencies & HawkEye constraints upfront
  for (const s of specs) {
    const reqs = REQUIRED_DEPENDENCIES[s.package] ?? []
    for (const dep of reqs) {
      if (!byPkg.has(dep)) {
        throw new PluginBootstrapError(
          `Plugin ${s.package} requires dependency ${dep} to be queued in options.plugins before replay`,
          { code: 'PLUGIN_DEPENDENCY_MISSING' },
        )
      }
    }
  }

  // Topological sort combining KNOWN_PLUGIN_ORDER + explicit `after` edges
  const inDegree = new Map<string, number>()
  const adj = new Map<string, Set<string>>()
  for (const s of specs) {
    inDegree.set(s.package, 0)
    adj.set(s.package, new Set())
  }

  const addEdge = (before: string, after: string) => {
    if (!byPkg.has(before) || !byPkg.has(after) || before === after) return
    const set = adj.get(before)!
    if (!set.has(after)) {
      set.add(after)
      inDegree.set(after, (inDegree.get(after) ?? 0) + 1)
    }
  }

  for (const s of specs) {
    for (const dep of REQUIRED_DEPENDENCIES[s.package] ?? []) addEdge(dep, s.package)
    for (const dep of s.after ?? []) {
      if (!byPkg.has(dep)) {
        throw new PluginBootstrapError(`Plugin ${s.package} declares after='${dep}' which is not queued`, {
          code: 'PLUGIN_DEPENDENCY_MISSING',
        })
      }
      addEdge(dep, s.package)
    }
  }

  const knownRank = (pkg: string): number => {
    const idx = KNOWN_PLUGIN_ORDER.indexOf(pkg)
    return idx >= 0 ? idx : KNOWN_PLUGIN_ORDER.length + 1
  }

  const ready = specs
    .filter((s) => (inDegree.get(s.package) ?? 0) === 0)
    .sort((a, b) => knownRank(a.package) - knownRank(b.package))

  const ordered: PluginSpec[] = []
  while (ready.length > 0) {
    const next = ready.shift()!
    ordered.push(next)
    for (const neighbor of adj.get(next.package) ?? []) {
      const deg = (inDegree.get(neighbor) ?? 1) - 1
      inDegree.set(neighbor, deg)
      if (deg === 0) {
        ready.push(byPkg.get(neighbor)!)
        ready.sort((a, b) => knownRank(a.package) - knownRank(b.package))
      }
    }
  }

  if (ordered.length !== specs.length) {
    throw new PluginBootstrapError('Circular dependency detected in plugin specifications', {
      code: 'PLUGIN_CYCLE',
    })
  }
  return ordered
}

function extractPluginFn(mod: Record<string, unknown>, spec: PluginSpec): PluginFn {
  const def = mod.default
  if (spec.export) {
    const named = mod[spec.export] ?? (typeof def === 'object' && def !== null ? (def as Record<string, unknown>)[spec.export] : undefined)
    if (typeof named === 'function') return named as PluginFn
  }
  if (typeof def === 'function') return def as PluginFn
  if (typeof def === 'object' && def !== null) {
    const inner = def as Record<string, unknown>
    if (typeof inner.plugin === 'function') return inner.plugin as PluginFn
    if (typeof inner.pathfinder === 'function') return inner.pathfinder as PluginFn
    if (typeof inner.default === 'function') return inner.default as PluginFn
  }
  if (typeof mod.plugin === 'function') return mod.plugin as PluginFn
  if (typeof mod.pathfinder === 'function') return mod.pathfinder as PluginFn
  throw new PluginBootstrapError(
    `Plugin ${spec.package} (${spec.fileUrl}) did not export a callable plugin function (export=${spec.export ?? 'default'})`,
    { code: 'PLUGIN_EXPORT_INVALID' },
  )
}

/**
 * Validates, orders, and imports trusted pre-replay plugins (`research/05 §4`).
 */
export async function resolveAndOrderPlugins(
  specs: readonly PluginSpec[],
  opts: { readonly trustedRoots: readonly string[]; readonly dedicatedIsolate: boolean },
): Promise<ResolvedPluginPlan> {
  // 1. Validate specs before any filesystem or import activity
  for (const spec of specs) {
    if (!EXACT_SEMVER_RE.test(spec.version)) {
      throw new PluginBootstrapError(
        `Plugin ${spec.package} must pin an exact semver version (got '${spec.version}')`,
        { code: 'PLUGIN_VERSION_UNPINNED' },
      )
    }
    if (spec.package === 'minecrafthawkeye' && !opts.dedicatedIsolate) {
      throw new PluginBootstrapError(
        'minecrafthawkeye requires a dedicated single-bot Worker isolate (dedicatedIsolate=true)',
        { code: 'DEDICATED_ISOLATE_REQUIRED' },
      )
    }
    let parsedUrl: URL
    try {
      parsedUrl = new URL(spec.fileUrl)
    } catch {
      throw new PluginBootstrapError(`Invalid plugin fileUrl for ${spec.package}: ${spec.fileUrl}`, {
        code: 'PLUGIN_UNTRUSTED_URL',
      })
    }
    if (parsedUrl.protocol !== 'file:') {
      throw new PluginBootstrapError(`Only file:// URLs are permitted for trusted plugins (${spec.package})`, {
        code: 'PLUGIN_UNTRUSTED_URL',
      })
    }
    const filePath = fileURLToPath(parsedUrl)
    if (!isWithinTrustedRoots(filePath, opts.trustedRoots)) {
      throw new PluginBootstrapError(
        `Plugin ${spec.package} path escapes trustedRoots: ${filePath}`,
        { code: 'PLUGIN_UNTRUSTED_URL' },
      )
    }
    await verifyPackageVersionIfPresent(filePath, spec)
    if (spec.integrity) {
      await verifyIntegrity(filePath, spec.integrity, spec.package)
    }
  }

  // 2. Order topologically
  const ordered = orderPluginSpecs(specs)

  // 3. Import & normalize CJS / ESM / dual exports
  const entries: ResolvedPluginEntry[] = []
  for (let i = 0; i < ordered.length; i++) {
    const spec = ordered[i]!
    const mod = (await import(spec.fileUrl)) as Record<string, unknown>
    const rawFn = extractPluginFn(mod, spec)
    const adapter = getEcosystemPluginAdapter(spec.package)
    let fn: PluginFn
    if (adapter) {
      fn = adapter.wrap(rawFn, spec.options)
    } else if (spec.options) {
      const boundOptions = spec.options
      fn = (bot: Bot, botOpts: BotOptions) => rawFn(bot, { ...botOpts, ...boundOptions })
    } else {
      fn = rawFn
    }

    const safeKey = `liteExt_${i}_${spec.package.replace(/[^a-zA-Z0-9_]/g, '_')}`
    entries.push({
      spec,
      key: safeKey,
      fn,
      expectedProvider: EXPECTED_PROVIDERS[spec.package],
      adapter,
    })
  }

  return {
    entries,
    async quiesceAll(bot: Bot): Promise<void> {
      // Quiesce in reverse load order so dependents stop before providers (e.g. pvp/collectblock before pathfinder)
      for (let i = entries.length - 1; i >= 0; i--) {
        const adapter = entries[i]!.adapter
        if (adapter) {
          try {
            await Promise.resolve(adapter.quiesce(bot))
          } catch {
            // Isolate individual plugin teardown errors
          }
        }
      }
    },
  }
}

/**
 * Builds the `options.plugins` map passed into `mineflayer.createBot()` using non-numeric,
 * non-internal keys in exact topological order (adapters first, then external plugins).
 */
export function buildCreateBotPluginsMap(
  plan: ResolvedPluginPlan,
  adapterPlugins: Record<string, PluginFn>,
): Record<string, PluginFn> {
  const map: Record<string, PluginFn> = {}
  for (const [k, fn] of Object.entries(adapterPlugins)) {
    map[k] = fn
  }
  for (const entry of plan.entries) {
    map[entry.key] = entry.fn
  }
  return map
}

/**
 * Waits for Mineflayer's zero-delay `inject_allowed` pass to complete and asserts every queued
 * plugin registered its expected provider on `bot` (`P01`, `P02`).
 */
export async function awaitInjectionAndAssertProviders(
  bot: Bot,
  plan: ResolvedPluginPlan,
  timeoutMs = 5000,
): Promise<void> {
  const alreadyInjected =
    plan.entries.every((e) => !e.expectedProvider || (bot as unknown as Record<string, unknown>)[e.expectedProvider] !== undefined) &&
    Boolean((bot as unknown as { _client?: unknown; registry?: unknown }).registry) &&
    (bot as unknown as { hasPlugin?: (fn: PluginFn) => boolean }).hasPlugin !== undefined

  await new Promise<void>((resolve, reject) => {
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      reject(new PluginBootstrapError(`Timed out waiting for Mineflayer inject_allowed after ${timeoutMs}ms`, { code: 'PLUGIN_INJECT_TIMEOUT' }))
    }, timeoutMs)

    const done = () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve()
    }

    // Mineflayer emits `inject_allowed` via setTimeout(0) inside createBot; wait one tick AFTER inject_allowed
    // finishes so synchronous external plugin injection loops have completed.
    bot.once('inject_allowed', () => {
      queueMicrotask(done)
    })

    // Safety fallback if inject_allowed already fired synchronously before this await
    if (alreadyInjected && plan.entries.length > 0 && plan.entries.every((e) => bot.hasPlugin(e.fn))) {
      done()
    }
  })

  for (const entry of plan.entries) {
    if (entry.expectedProvider) {
      const provider = (bot as unknown as Record<string, unknown>)[entry.expectedProvider]
      if (provider === undefined || provider === null) {
        throw new PluginBootstrapError(
          `Plugin ${entry.spec.package}@${entry.spec.version} failed to register provider 'bot.${entry.expectedProvider}'`,
          { code: 'PLUGIN_PROVIDER_MISSING' },
        )
      }
    }
  }
}

/**
 * Enforces the V1/V4 late-loading invariant (`P06`): late plugin loading is new-work-only and
 * NEVER allowed when event/state continuity is required (never emits duplicate login/spawn).
 */
export function guardLatePluginLoad(spec: PluginSpec, requiresContinuity: boolean): void {
  if (requiresContinuity) {
    throw new PluginBootstrapError(
      `Cannot late-load ${spec.package}@${spec.version} when continuity is required: prior login/spawn/world/inventory events are not re-emitted`,
      { code: 'PLUGIN_LATE_LOAD_FORBIDDEN' },
    )
  }
}
