import { ProtocolCapabilityError } from '../../core/errors.js'
import type { Tier1Module, WriteReceipt } from '../../core/types.js'
import { createComponentParser, type ComponentParserOptions } from '../component-parser.js'
import type { LiteItemStack } from '../hashed-slot.js'

export interface SignEditorState {
  readonly location: { readonly x: number; readonly y: number; readonly z: number }
  readonly isFrontText: boolean
}

export interface SignBookCapability {
  readonly activeSign: SignEditorState | null
  writeSign(
    lines: readonly [string, string, string, string],
    opts?: { readonly isFrontText?: boolean },
  ): Promise<WriteReceipt>
  extractBookPages(slot: LiteItemStack): readonly string[]
}

/**
 * Extracts plain-text pages from either a `1.20.5+` component-based book (`written_book_content` /
 * `writable_book_content`) or a `1.20.2–1.20.4` legacy NBT book (`nbtData.value.pages`) using
 * the standalone zero-Mineflayer `ComponentParser`.
 */
export function extractBookPages(
  slot: LiteItemStack,
  parserOptions?: ComponentParserOptions,
): readonly string[] {
  const parser = createComponentParser(parserOptions)
  const parsePage = (raw: unknown): string => {
    if (typeof raw === 'string') {
      const trimmed = raw.trim()
      if (trimmed.startsWith('{') || trimmed.startsWith('[') || trimmed.startsWith('"')) {
        return parser.parseJson(raw).text
      }
      return raw
    }
    return parser.parseAnonymousNbt(raw).text
  }

  // 1. Modern 1.20.5+ data components
  if (Array.isArray(slot.components)) {
    for (const comp of slot.components as Array<{ type?: string; data?: Record<string, unknown> }>) {
      if (comp?.type === 'written_book_content' || comp?.type === 'writable_book_content') {
        const rawPages = Array.isArray(comp.data?.pages) ? comp.data!.pages : []
        return rawPages.map((p) => {
          if (p && typeof p === 'object' && 'raw' in (p as Record<string, unknown>)) {
            return parsePage((p as { raw: unknown }).raw)
          }
          return parsePage(p)
        })
      }
    }
  }

  // 2. Legacy 1.20.2–1.20.4 NBT compound
  if (slot.nbtData && typeof slot.nbtData === 'object') {
    const root = slot.nbtData as { type?: string; value?: Record<string, unknown> }
    const compound = root.type === 'compound' ? root.value : (root as Record<string, unknown>)
    const pagesTag = compound?.pages as { type?: string; value?: { value?: unknown[] } | unknown[] } | undefined
    if (pagesTag) {
      const arr = Array.isArray(pagesTag.value)
        ? pagesTag.value
        : Array.isArray((pagesTag.value as { value?: unknown[] } | undefined)?.value)
          ? (pagesTag.value as { value: unknown[] }).value
          : []
      return arr.map(parsePage)
    }
  }

  return []
}

/**
 * Zero-Mineflayer Tier 1 Sign & Book protocol module (`V2-G04`).
 */
export function createSignBookModule(
  opts: { readonly parserOptions?: ComponentParserOptions } = {},
): Tier1Module<SignBookCapability> {
  return {
    id: 'sign-book',
    capabilities: ['sign:write', 'book:read'],
    defaultCoexistence: 'suspend',
    create(ctx) {
      let activeSign: SignEditorState | null = null

      ctx.client.on('open_sign_editor', (raw: unknown) => {
        const p = (raw ?? {}) as { location?: { x: number; y: number; z: number }; isFrontText?: boolean }
        if (p.location) {
          activeSign = {
            location: { x: Number(p.location.x), y: Number(p.location.y), z: Number(p.location.z) },
            isFrontText: p.isFrontText ?? true,
          }
        }
      })

      return {
        get activeSign() {
          return activeSign
        },
        async writeSign(
          lines: readonly [string, string, string, string],
          writeOpts?: { readonly isFrontText?: boolean },
        ): Promise<WriteReceipt> {
          if (!activeSign) {
            throw new ProtocolCapabilityError('No sign editor is currently open', { epoch: ctx.epoch })
          }
          const target = activeSign
          activeSign = null
          return ctx.client.write('update_sign', {
            location: target.location,
            isFrontText: writeOpts?.isFrontText ?? target.isFrontText,
            text1: lines[0] ?? '',
            text2: lines[1] ?? '',
            text3: lines[2] ?? '',
            text4: lines[3] ?? '',
          })
        },
        extractBookPages: (slot) => extractBookPages(slot, opts.parserOptions),
      }
    },
  }
}
