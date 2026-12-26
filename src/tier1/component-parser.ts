/**
 * Standalone bounded JSON + anonymous-NBT text component parser for Tier 1.
 * Deliberately imports ZERO prismarine-chat / prismarine-registry / minecraft-data dependencies.
 * Mirrors prismarine-chat@1.13.0 depth (8) & output (4096) caps as configurable safety limits.
 */

export interface ComponentIssue {
  readonly code:
    | 'depth-limit'
    | 'node-limit'
    | 'output-limit'
    | 'invalid'
    | 'translation'
    | 'dynamic-content'
    | 'style-or-event'
  readonly path: readonly (string | number)[]
}

export interface ComponentView {
  readonly rawComponent: unknown
  readonly text: string
  readonly complete: boolean
  readonly issues: readonly ComponentIssue[]
}

export interface ComponentParserOptions {
  readonly maxDepth?: number
  readonly maxNodes?: number
  readonly maxOutputCodeUnits?: number
  readonly stripLegacyFormatting?: boolean
  readonly requireStyleCompleteness?: boolean
  readonly translate?: (key: string, args: readonly ComponentView[]) => string | undefined
}

export interface ComponentParser {
  parseJson(text: string): ComponentView
  parseAnonymousNbt(value: unknown): ComponentView
  parseNormalized(value: unknown): ComponentView
}

const LEGACY_FORMAT_RE = /§[0-9a-fk-or]/gi

function stripLegacy(s: string, enabled: boolean): string {
  return enabled ? s.replace(LEGACY_FORMAT_RE, '') : s
}

function formatFallback(template: string, args: readonly string[]): string {
  let argIdx = 0
  return template.replace(/%(?:(\d+)\$)?([%s])/g, (match, pos, spec) => {
    if (spec === '%') return '%'
    if (pos !== undefined) {
      const idx = Number.parseInt(pos, 10) - 1
      return idx >= 0 && idx < args.length ? args[idx]! : match
    }
    const val = args[argIdx++]
    return val !== undefined ? val : match
  })
}

function isTypedNbtTag(v: unknown): v is { type: string; value: unknown } {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false
  const o = v as Record<string, unknown>
  return typeof o.type === 'string' && 'value' in o && Object.keys(o).length <= 3
}

export function createComponentParser(options: ComponentParserOptions = {}): ComponentParser {
  const maxDepth = options.maxDepth ?? 8
  const maxNodes = options.maxNodes ?? 4096
  const maxOutputCodeUnits = options.maxOutputCodeUnits ?? 4096
  const stripLegacyFormatting = options.stripLegacyFormatting ?? false
  const requireStyleCompleteness = options.requireStyleCompleteness ?? false
  const translate = options.translate

  function unwrapNbt(node: unknown, depth: number, path: (string | number)[], issues: ComponentIssue[]): unknown {
    if (node === null || node === undefined) return null
    if (depth > maxDepth) {
      issues.push({ code: 'depth-limit', path: [...path] })
      return null
    }
    if (typeof node === 'string' || typeof node === 'number' || typeof node === 'boolean') {
      return node
    }
    if (typeof node === 'bigint') {
      return node.toString()
    }
    if (isTypedNbtTag(node)) {
      switch (node.type) {
        case 'end':
          return null
        case 'string':
          return typeof node.value === 'string' ? node.value : String(node.value ?? '')
        case 'byte':
        case 'short':
        case 'int':
        case 'float':
        case 'double':
          return node.value
        case 'long': {
          if (typeof node.value === 'bigint') return node.value.toString()
          if (Array.isArray(node.value) && node.value.length === 2) {
            // prismarine-nbt [high, low] signed 64-bit pair
            const hi = BigInt(node.value[0] as number)
            const lo = BigInt((node.value[1] as number) >>> 0)
            return ((hi << 32n) | lo).toString()
          }
          return String(node.value)
        }
        case 'compound': {
          const val = node.value
          if (typeof val !== 'object' || val === null) {
            issues.push({ code: 'invalid', path: [...path] })
            return null
          }
          const out: Record<string, unknown> = {}
          for (const [k, child] of Object.entries(val as Record<string, unknown>)) {
            out[k] = unwrapNbt(child, depth + 1, [...path, k], issues)
          }
          return out
        }
        case 'list': {
          const val = node.value as { type?: string; value?: unknown[] } | undefined
          if (!val || !Array.isArray(val.value)) {
            issues.push({ code: 'invalid', path: [...path] })
            return []
          }
          if (val.type === 'end') return []
          return val.value.map((el, i) =>
            unwrapNbt({ type: val.type ?? 'compound', value: el }, depth + 1, [...path, i], issues),
          )
        }
        default: {
          issues.push({ code: 'invalid', path: [...path] })
          return null
        }
      }
    }
    if (Array.isArray(node)) {
      return node.map((el, i) => unwrapNbt(el, depth + 1, [...path, i], issues))
    }
    if (typeof node === 'object') {
      const out: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        out[k] = unwrapNbt(v, depth + 1, [...path, k], issues)
      }
      return out
    }
    return String(node)
  }

  function traverseComponent(raw: unknown, normalized: unknown, preIssues: ComponentIssue[] = []): ComponentView {
    const issues: ComponentIssue[] = [...preIssues]
    let nodesVisited = 0
    let output = ''

    const appendText = (chunk: string, path: readonly (string | number)[]) => {
      const cleaned = stripLegacy(chunk, stripLegacyFormatting)
      if (output.length + cleaned.length > maxOutputCodeUnits) {
        const remaining = Math.max(0, maxOutputCodeUnits - output.length)
        output += cleaned.slice(0, remaining)
        issues.push({ code: 'output-limit', path: [...path] })
        return
      }
      output += cleaned
    }

    const walk = (node: unknown, depth: number, path: readonly (string | number)[]) => {
      if (node === null || node === undefined) return
      if (depth > maxDepth) {
        issues.push({ code: 'depth-limit', path: [...path] })
        return
      }
      if (++nodesVisited > maxNodes) {
        issues.push({ code: 'node-limit', path: [...path] })
        return
      }

      if (typeof node === 'string') {
        appendText(node, path)
        return
      }
      if (typeof node === 'number' || typeof node === 'boolean' || typeof node === 'bigint') {
        appendText(String(node), path)
        return
      }
      if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) {
          walk(node[i], depth + 1, [...path, i])
        }
        return
      }
      if (typeof node !== 'object') {
        issues.push({ code: 'invalid', path: [...path] })
        return
      }

      const obj = node as Record<string, unknown>

      if (
        requireStyleCompleteness &&
        ('clickEvent' in obj || 'hoverEvent' in obj || 'click_event' in obj || 'hover_event' in obj || 'color' in obj)
      ) {
        issues.push({ code: 'style-or-event', path: [...path] })
      }

      if (typeof obj.text === 'string' || typeof obj.text === 'number' || typeof obj.text === 'boolean') {
        appendText(String(obj.text), [...path, 'text'])
      } else if (typeof obj[''] === 'string') {
        appendText(obj[''], [...path, ''])
      } else if (typeof obj.translate === 'string') {
        const withArr = Array.isArray(obj.with) ? obj.with : []
        const argViews = withArr.map((w) => traverseComponent(w, w))
        const translated = translate?.(obj.translate, argViews)
        if (translated !== undefined) {
          appendText(translated, [...path, 'translate'])
        } else if (typeof obj.fallback === 'string') {
          appendText(
            formatFallback(
              obj.fallback,
              argViews.map((a) => a.text),
            ),
            [...path, 'fallback'],
          )
        } else {
          issues.push({ code: 'translation', path: [...path, 'translate'] })
          const renderedArgs = argViews.length > 0 ? `(${argViews.map((a) => a.text).join(', ')})` : ''
          appendText(`[translate:${obj.translate}${renderedArgs}]`, [...path, 'translate'])
        }
      } else if (typeof obj.selector === 'string') {
        issues.push({ code: 'dynamic-content', path: [...path, 'selector'] })
        appendText(obj.selector, [...path, 'selector'])
      } else if (typeof obj.keybind === 'string') {
        issues.push({ code: 'dynamic-content', path: [...path, 'keybind'] })
        appendText(obj.keybind, [...path, 'keybind'])
      } else if (typeof obj.score === 'object' && obj.score !== null) {
        const sc = obj.score as Record<string, unknown>
        issues.push({ code: 'dynamic-content', path: [...path, 'score'] })
        appendText(`[score:${String(sc.name ?? '?')}:${String(sc.objective ?? '?')}]`, [...path, 'score'])
      } else if ('nbt' in obj || 'block' in obj || 'entity' in obj || 'storage' in obj) {
        issues.push({ code: 'dynamic-content', path: [...path, 'nbt'] })
        appendText('[nbt]', [...path, 'nbt'])
      }

      if ('extra' in obj && obj.extra !== undefined) {
        if (Array.isArray(obj.extra)) {
          for (let i = 0; i < obj.extra.length; i++) {
            walk(obj.extra[i], depth + 1, [...path, 'extra', i])
          }
        } else {
          issues.push({ code: 'invalid', path: [...path, 'extra'] })
        }
      }
    }

    walk(normalized, 0, [])
    return Object.freeze({
      rawComponent: raw,
      text: output,
      complete: issues.length === 0,
      issues: Object.freeze(issues),
    })
  }

  return {
    parseJson(text: string): ComponentView {
      try {
        const parsed: unknown = JSON.parse(text)
        return traverseComponent(text, parsed)
      } catch {
        const truncated = text.slice(0, maxOutputCodeUnits)
        const issues: ComponentIssue[] = [{ code: 'invalid', path: [] }]
        if (text.length > maxOutputCodeUnits) issues.push({ code: 'output-limit', path: [] })
        return Object.freeze({
          rawComponent: text,
          text: stripLegacy(truncated, stripLegacyFormatting),
          complete: false,
          issues: Object.freeze(issues),
        })
      }
    },

    parseAnonymousNbt(value: unknown): ComponentView {
      const preIssues: ComponentIssue[] = []
      const unwrapped = unwrapNbt(value, 0, [], preIssues)
      return traverseComponent(value, unwrapped, preIssues)
    },

    parseNormalized(value: unknown): ComponentView {
      if (typeof value === 'string') {
        const trimmed = value.trim()
        if (trimmed.startsWith('{') || trimmed.startsWith('[') || trimmed.startsWith('"')) {
          return this.parseJson(value)
        }
        return traverseComponent(value, value)
      }
      if (isTypedNbtTag(value)) {
        return this.parseAnonymousNbt(value)
      }
      return traverseComponent(value, value)
    },
  }
}
