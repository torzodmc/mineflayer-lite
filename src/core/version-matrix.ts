import minecraftData from 'minecraft-data'
import { UnsupportedVersionError } from './errors.js'

export const PINNED_STACK = Object.freeze({
  mineflayer: '4.39.0',
  minecraftProtocol: '1.68.0',
  minecraftData: '3.119.0',
  prismarineWorld: '3.7.0',
  prismarineChunk: '1.41.0',
  prismarineRegistry: '1.12.0',
  prismarineChat: '1.13.0',
  prismarineItem: '1.18.0',
  mineflayerPathfinder: '2.4.5',
  socks: '2.8.11',
  proxyAgent: '8.0.3',
} as const)

export const TARGET_VERSIONS = ['1.20.4', '1.21.1', '1.21.4', '1.21.11', '26.1'] as const
export const BOUNDARY_VERSIONS = ['1.20.2', '1.21.3'] as const
export const SUPPORTED_PROTOCOL_VERSIONS = [
  '1.20.2',
  '1.20.4',
  '1.20.6',
  '1.21.1',
  '1.21.3',
  '1.21.4',
  '1.21.5',
  '1.21.6',
  '1.21.8',
  '1.21.9',
  '1.21.11',
  '26.1',
] as const

export type TargetVersion = (typeof TARGET_VERSIONS)[number]
export type SupportedProtocolVersion = (typeof SUPPORTED_PROTOCOL_VERSIONS)[number]

export interface ProtocolCapabilities {
  readonly version: string
  readonly protocolVersion: number
  readonly schemaPath: string
  readonly hasConfigurationState: boolean
  readonly hasChunkBatch: boolean
  readonly unloadChunkIsZX: boolean
  readonly resourcePackUsesUuid: boolean
  readonly chatComponentsAreNbt: boolean
  readonly hasTransferAndCookies: boolean
  readonly segmentedRegistryCodecData: boolean
  readonly signedCommandSplit: boolean
  readonly itemUsesDataComponents: boolean
  readonly chatTypeIsHolder: boolean
  readonly hasTickEnd: boolean
  readonly usesMovementFlags: boolean
  readonly hasDirectInventoryAndCursor: boolean
  readonly positionHasTeleportIdFirst: boolean
  readonly settingsHasParticleStatus: boolean
  readonly hasPlayerLoaded: boolean
  readonly usesHashedSlots: boolean
  readonly chatHasChecksum: boolean
  readonly playerChatHasGlobalIndex: boolean
  readonly sneakUsesPlayerInput: boolean
  readonly hasCodeOfConduct: boolean
  readonly armHandIsNamedMapper: boolean
}

const SCHEMA_ALIASES: Readonly<Record<string, string>> = {
  '1.20.2': 'pc/1.20.2',
  '1.20.3': 'pc/1.20.3',
  '1.20.4': 'pc/1.20.3',
  '1.20.5': 'pc/1.20.5',
  '1.20.6': 'pc/1.20.5',
  '1.21.1': 'pc/1.21.1',
  '1.21.2': 'pc/1.21.3',
  '1.21.3': 'pc/1.21.3',
  '1.21.4': 'pc/1.21.4',
  '1.21.5': 'pc/1.21.5',
  '1.21.6': 'pc/1.21.6',
  '1.21.8': 'pc/1.21.8',
  '1.21.9': 'pc/1.21.9',
  '1.21.11': 'pc/1.21.11',
  '26.1': 'pc/26.1',
}

const SUPPORTED_SET = new Set<string>(SUPPORTED_PROTOCOL_VERSIONS)

export function assertSupportedVersion(version: string): void {
  if (!SUPPORTED_SET.has(version)) {
    throw new UnsupportedVersionError(version)
  }
}

export function getProtocolCapabilities(version: string): ProtocolCapabilities {
  const mcData = minecraftData(version)
  if (!mcData || !mcData.version || typeof mcData.version.version !== 'number') {
    throw new UnsupportedVersionError(version)
  }
  const pv: number = mcData.version.version
  // Verified protocol version boundaries from research/01-nmp-pipeline-and-protocol.md §2.1 & 06 §13.1:
  // 764 = 1.20.2, 765 = 1.20.3/1.20.4, 766 = 1.20.5/1.20.6, 767 = 1.21/1.21.1,
  // 768 = 1.21.2/1.21.3, 769 = 1.21.4, 770 = 1.21.5, 771 = 1.21.6, 772 = 1.21.7/1.21.8,
  // 773 = 1.21.9/1.21.10, 774 = 1.21.11, 775 = 26.1
  const schemaPath = SCHEMA_ALIASES[version] ?? `pc/${mcData.version.minecraftVersion}`

  return Object.freeze({
    version,
    protocolVersion: pv,
    schemaPath,
    hasConfigurationState: pv >= 764,
    hasChunkBatch: pv >= 764,
    unloadChunkIsZX: pv >= 764,
    resourcePackUsesUuid: pv >= 765,
    chatComponentsAreNbt: pv >= 765,
    hasTransferAndCookies: pv >= 766,
    segmentedRegistryCodecData: pv >= 766,
    signedCommandSplit: pv >= 766,
    itemUsesDataComponents: pv >= 766,
    chatTypeIsHolder: pv >= 767,
    hasTickEnd: pv >= 768,
    usesMovementFlags: pv >= 768,
    hasDirectInventoryAndCursor: pv >= 768,
    positionHasTeleportIdFirst: pv >= 768,
    settingsHasParticleStatus: pv >= 768,
    hasPlayerLoaded: pv >= 769,
    usesHashedSlots: pv >= 770,
    chatHasChecksum: pv >= 770,
    playerChatHasGlobalIndex: pv >= 770,
    sneakUsesPlayerInput: pv >= 771,
    hasCodeOfConduct: pv >= 773,
    armHandIsNamedMapper: pv >= 775,
  })
}
