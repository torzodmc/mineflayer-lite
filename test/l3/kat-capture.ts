import { writeFile } from 'node:fs/promises'
import type { LiteItemStack } from '../../src/tier1/hashed-slot.js'
import { Crc32cHashedSlotAdapter } from '../../src/tier1/hashed-slot.js'

export interface CapturedKatVector {
  readonly version: string
  readonly componentType: string
  readonly sampleItem: LiteItemStack
  readonly computedHash: number
  readonly serverAccepted: boolean
  readonly capturedAtIso: string
}

export interface KatFixtureDocument {
  readonly format: 'mflite-hashed-slot-kat-v1'
  readonly version: string
  readonly serverBrand: string
  readonly vectors: readonly CapturedKatVector[]
}

/**
 * Diagnostic Known-Answer Test (KAT) fixture builder for user-provisioned vanilla 1.21.5–26.1 servers (`V2-G08`).
 * Evaluates candidate complex components with `Crc32cHashedSlotAdapter({ allowSpecDerivedComplexCodecs: true })`,
 * records server acceptance results, and saves a version-tagged JSON KAT table.
 */
export async function writeCapturedKatFixture(
  outPath: string,
  version: string,
  serverBrand: string,
  samples: ReadonlyArray<{ componentType: string; item: LiteItemStack; serverAccepted: boolean }>,
): Promise<KatFixtureDocument> {
  const adapter = new Crc32cHashedSlotAdapter(version, { allowSpecDerivedComplexCodecs: true })
  const vectors: CapturedKatVector[] = samples.map((s) => {
    const wire = adapter.toWireClickSlot(s.item) as { components?: Array<{ type: string; hash: number }> } | undefined
    const matched = wire?.components?.find((c) => c.type === s.componentType)
    return {
      version,
      componentType: s.componentType,
      sampleItem: s.item,
      computedHash: matched?.hash ?? 0,
      serverAccepted: s.serverAccepted,
      capturedAtIso: new Date().toISOString(),
    }
  })

  const doc: KatFixtureDocument = {
    format: 'mflite-hashed-slot-kat-v1',
    version,
    serverBrand,
    vectors,
  }
  await writeFile(outPath, JSON.stringify(doc, null, 2) + '\n', 'utf8')
  return doc
}
