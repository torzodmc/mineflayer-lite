import {
  hashOpsCrc32c,
  nbtToHashOpsValue,
  type ComponentHashCodec,
  type HashOpsValue,
} from './hashed-slot.js'

export type CodecProvenance = 'hashops-spec' | 'vanilla-kat'

export interface VersionedCodecRegistry {
  readonly version: string
  readonly provenance: CodecProvenance
  readonly codecs: Readonly<Record<string, ComponentHashCodec>>
}

function textOrNbtToHashOps(value: unknown): HashOpsValue {
  if (typeof value === 'string') return { tag: 'string', value }
  return nbtToHashOpsValue(value)
}

/**
 * Encodes Minecraft `lore` component (`list<Component>`) using canonical Mojang `HashOps`.
 */
export function encodeLoreHash(data: unknown): number {
  const lines = Array.isArray(data) ? data : []
  return hashOpsCrc32c({
    tag: 'list',
    value: lines.map((line) => textOrNbtToHashOps(line)),
  })
}

/**
 * Encodes Minecraft `custom_data` component (arbitrary NBT compound).
 */
export function encodeCustomDataHash(data: unknown): number {
  return hashOpsCrc32c(nbtToHashOpsValue(data))
}

/**
 * Encodes Minecraft `enchantments` / `stored_enchantments` (`map<EnchantmentId, int>`).
 * Order-independent due to `HashOps` `MAP_ENTRY_ORDER` sorting inside `hashOpsCrc32c`.
 */
export function encodeEnchantmentsHash(data: unknown): number {
  const levelsObj =
    data && typeof data === 'object' && 'levels' in (data as Record<string, unknown>)
      ? ((data as { levels: Record<string, number> }).levels ?? {})
      : ((data ?? {}) as Record<string, number>)

  const entries: Array<[HashOpsValue, HashOpsValue]> = []
  for (const [id, level] of Object.entries(levelsObj)) {
    entries.push([
      { tag: 'string', value: id },
      { tag: 'int', value: Number(level) | 0 },
    ])
  }
  return hashOpsCrc32c({ tag: 'map', value: entries })
}

/**
 * Encodes Minecraft `dyed_color` component (`int` RGB color).
 */
export function encodeDyedColorHash(data: unknown): number {
  const rgb =
    typeof data === 'number'
      ? data
      : typeof (data as { rgb?: number } | null)?.rgb === 'number'
        ? (data as { rgb: number }).rgb
        : 0
  return hashOpsCrc32c({ tag: 'int', value: rgb | 0 })
}

/**
 * Encodes Minecraft `potion_contents` component (`{ potion?, custom_color?, custom_effects? }`).
 */
export function encodePotionContentsHash(data: unknown): number {
  const p = (data ?? {}) as {
    potion?: string
    custom_color?: number
    custom_effects?: unknown[]
  }
  const entries: Array<[HashOpsValue, HashOpsValue]> = []
  if (typeof p.potion === 'string') {
    entries.push([{ tag: 'string', value: 'potion' }, { tag: 'string', value: p.potion }])
  }
  if (typeof p.custom_color === 'number') {
    entries.push([{ tag: 'string', value: 'custom_color' }, { tag: 'int', value: p.custom_color | 0 }])
  }
  if (Array.isArray(p.custom_effects) && p.custom_effects.length > 0) {
    entries.push([
      { tag: 'string', value: 'custom_effects' },
      { tag: 'list', value: p.custom_effects.map((e) => nbtToHashOpsValue(e)) },
    ])
  }
  return hashOpsCrc32c({ tag: 'map', value: entries })
}

/**
 * Encodes Minecraft `attribute_modifiers` component (`list<{ type, id, amount: double, operation, slot }>`).
 */
export function encodeAttributeModifiersHash(data: unknown): number {
  const rawList = Array.isArray(data)
    ? data
    : Array.isArray((data as { modifiers?: unknown[] } | null)?.modifiers)
      ? (data as { modifiers: unknown[] }).modifiers
      : []

  const items: HashOpsValue[] = rawList.map((m) => {
    const mod = (m ?? {}) as Record<string, unknown>
    const entries: Array<[HashOpsValue, HashOpsValue]> = []
    if (typeof mod.type === 'string') entries.push([{ tag: 'string', value: 'type' }, { tag: 'string', value: mod.type }])
    if (typeof mod.id === 'string') entries.push([{ tag: 'string', value: 'id' }, { tag: 'string', value: mod.id }])
    if (typeof mod.amount === 'number') entries.push([{ tag: 'string', value: 'amount' }, { tag: 'double', value: mod.amount }])
    if (typeof mod.operation === 'string') entries.push([{ tag: 'string', value: 'operation' }, { tag: 'string', value: mod.operation }])
    if (typeof mod.slot === 'string') entries.push([{ tag: 'string', value: 'slot' }, { tag: 'string', value: mod.slot }])
    return { tag: 'map', value: entries }
  })

  return hashOpsCrc32c({ tag: 'list', value: items })
}

/**
 * Builds the provenance-tagged complex `HashedSlot` codec registry (`V2-G08`).
 * Provenance defaults to `'hashops-spec'` until confirmed by a live vanilla server KAT fixture.
 */
export function buildComplexHashOpsCodecRegistry(
  version: string,
  provenance: CodecProvenance = 'hashops-spec',
): VersionedCodecRegistry {
  return Object.freeze({
    version,
    provenance,
    codecs: Object.freeze({
      lore: encodeLoreHash,
      custom_data: encodeCustomDataHash,
      enchantments: encodeEnchantmentsHash,
      stored_enchantments: encodeEnchantmentsHash,
      dyed_color: encodeDyedColorHash,
      potion_contents: encodePotionContentsHash,
      attribute_modifiers: encodeAttributeModifiersHash,
    }),
  })
}
