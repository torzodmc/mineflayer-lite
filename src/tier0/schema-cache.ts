import { createHash } from 'node:crypto'
import minecraftData from 'minecraft-data'
import { SchemaMismatchError } from '../core/errors.js'
import { getProtocolCapabilities } from '../core/version-matrix.js'

export interface SchemaIdentity {
  readonly version: string
  readonly protocolVersion: number
  readonly schemaPath: string
  readonly customPacketsDigest: string
  readonly cacheKey: string
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`
  }
  const obj = value as Record<string, unknown>
  const keys = Object.keys(obj).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`
}

/**
 * Computes a SchemaIdentity that explicitly hashes customPackets.
 * Guards against minecraft-protocol@1.68.0's protocol cache key omission (`state;direction;version;compiled`).
 */
export function computeSchemaIdentity(version: string, customPackets?: unknown): SchemaIdentity {
  const caps = getProtocolCapabilities(version)
  const customDigest = customPackets
    ? createHash('sha256').update(stableStringify(customPackets)).digest('hex')
    : 'none'
  const cacheKey = `${caps.version};${caps.protocolVersion};${caps.schemaPath};custom=${customDigest}`
  return Object.freeze({
    version: caps.version,
    protocolVersion: caps.protocolVersion,
    schemaPath: caps.schemaPath,
    customPacketsDigest: customDigest,
    cacheKey,
  })
}

const activeCustomOverlayByVersion = new Map<string, string>()

/**
 * Enforces that no two clients in the same Node isolate register conflicting customPackets overlays
 * for the same version (which would collide inside NMP's shared `protocols` cache).
 */
export function assertSchemaCacheIsolation(identity: SchemaIdentity): void {
  if (identity.customPacketsDigest === 'none') return
  const existing = activeCustomOverlayByVersion.get(identity.version)
  if (existing !== undefined && existing !== identity.customPacketsDigest) {
    throw new SchemaMismatchError(
      `Conflicting customPackets overlay for version ${identity.version} in same isolate (${existing.slice(0, 12)} vs ${identity.customPacketsDigest.slice(0, 12)}). NMP's protocol cache omits customPackets from its cache key.`,
    )
  }
  activeCustomOverlayByVersion.set(identity.version, identity.customPacketsDigest)
}

export function resetSchemaCacheRegistryForTest(): void {
  activeCustomOverlayByVersion.clear()
}

export function extractToClientPacketIdMap(
  version: string,
  state: 'handshaking' | 'status' | 'login' | 'configuration' | 'play',
): ReadonlyMap<number, string> {
  const mcData = minecraftData(version)
  const proto = mcData?.protocol as Record<string, { toClient?: { types?: { packet?: unknown } } }> | undefined
  const stateDef = proto?.[state]
  if (!stateDef?.toClient?.types?.packet) {
    return new Map()
  }
  const packetDef = stateDef.toClient.types.packet as [string, Array<{ name: string; type: [string, { mappings?: Record<string, string> }] }>]
  const nameField = packetDef[1]?.find((f) => f.name === 'name')
  const mappings = nameField?.type?.[1]?.mappings
  const map = new Map<number, string>()
  if (mappings) {
    for (const [hexOrDec, packetName] of Object.entries(mappings)) {
      const id = Number.parseInt(hexOrDec, hexOrDec.startsWith('0x') ? 16 : 10)
      if (!Number.isNaN(id)) {
        map.set(id, packetName)
      }
    }
  }
  return map
}
