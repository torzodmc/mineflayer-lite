import mc from 'minecraft-protocol'
import minecraftData from 'minecraft-data'
import prismarineChunk from 'prismarine-chunk'
import prismarineRegistry from 'prismarine-registry'
import { Vec3 } from 'vec3'
import { getProtocolCapabilities } from '../../src/core/version-matrix.js'

export function serializeServerPacket(
  version: string,
  state: 'login' | 'configuration' | 'play',
  name: string,
  params: Record<string, unknown>,
): Buffer {
  const serializer = mc.createSerializer({ state: state as unknown as mc.States, isServer: true, version, customPackets: {} })
  return serializer.createPacketBuffer({ name, params })
}

export function serializeClientPacket(
  version: string,
  state: 'login' | 'configuration' | 'play',
  name: string,
  params: Record<string, unknown>,
): Buffer {
  const serializer = mc.createSerializer({ state: state as unknown as mc.States, isServer: false, version, customPackets: {} })
  return serializer.createPacketBuffer({ name, params })
}

export function buildValidMapChunkParams(
  version: string,
  x: number,
  z: number,
  opts: { floorY?: number; wallAt?: { x: number; y: number; z: number }[] } = {},
): Record<string, unknown> {
  const registry = prismarineRegistry(version)
  const chunkFactory = (prismarineChunk as unknown as { default?: (r: unknown) => new (o: unknown) => { setBlockStateId(p: Vec3, id: number): void; dump(): Buffer } }).default ?? (prismarineChunk as unknown as (r: unknown) => new (o: unknown) => { setBlockStateId(p: Vec3, id: number): void; dump(): Buffer })
  const Chunk = chunkFactory(registry)
  const chunk = new Chunk(null)
  const stoneId = registry.blocksByName.stone?.defaultState ?? 1
  const floorY = opts.floorY ?? 63
  for (let bx = 0; bx < 16; bx++) {
    for (let bz = 0; bz < 16; bz++) {
      chunk.setBlockStateId(new Vec3(bx, floorY, bz), stoneId)
    }
  }
  if (opts.wallAt) {
    for (const pos of opts.wallAt) {
      chunk.setBlockStateId(new Vec3(pos.x & 15, pos.y, pos.z & 15), stoneId)
    }
  }
  const chunkData = chunk.dump()
  const mcData = minecraftData(version)
  const pv = mcData.version.version ?? 0

  // Heightmaps schema changed in 1.21.5+ from NBT compound to array of { type, data }
  const heightmaps =
    pv >= 770
      ? []
      : { type: 'compound', name: '', value: {} }

  return {
    x,
    z,
    heightmaps,
    chunkData,
    blockEntities: [],
    skyLightMask: [],
    blockLightMask: [],
    emptySkyLightMask: [],
    emptyBlockLightMask: [],
    skyLight: [],
    blockLight: [],
  }
}

export function buildUnloadChunkParams(version: string, x: number, z: number): Record<string, unknown> {
  const caps = getProtocolCapabilities(version)
  return caps.unloadChunkIsZX ? { chunkZ: z, chunkX: x } : { chunkX: x, chunkZ: z }
}

export function buildUpdateLightParams(x: number, z: number): Record<string, unknown> {
  return {
    chunkX: x,
    chunkZ: z,
    skyLightMask: [],
    blockLightMask: [],
    emptySkyLightMask: [],
    emptyBlockLightMask: [],
    skyLight: [],
    blockLight: [],
  }
}

export function buildPositionParams(
  version: string,
  opts: { x: number; y: number; z: number; yaw?: number; pitch?: number; teleportId?: number; flags?: number | Record<string, boolean> },
): Record<string, unknown> {
  const caps = getProtocolCapabilities(version)
  if (caps.positionHasTeleportIdFirst) {
    return {
      teleportId: opts.teleportId ?? 1,
      x: opts.x,
      y: opts.y,
      z: opts.z,
      dx: 0,
      dy: 0,
      dz: 0,
      yaw: opts.yaw ?? 0,
      pitch: opts.pitch ?? 0,
      flags: typeof opts.flags === 'object' ? opts.flags : {
        x: false, y: false, z: false, yRot: false, xRot: false,
        dx: false, dy: false, dz: false, yawDelta: false,
      },
    }
  }
  if (caps.protocolVersion === 767) {
    return {
      x: opts.x,
      y: opts.y,
      z: opts.z,
      yaw: opts.yaw ?? 0,
      pitch: opts.pitch ?? 0,
      flags: typeof opts.flags === 'object' ? opts.flags : { x: false, y: false, z: false, yRot: false, xRot: false },
      teleportId: opts.teleportId ?? 1,
    }
  }
  return {
    x: opts.x,
    y: opts.y,
    z: opts.z,
    yaw: opts.yaw ?? 0,
    pitch: opts.pitch ?? 0,
    flags: typeof opts.flags === 'number' ? opts.flags : 0,
    teleportId: opts.teleportId ?? 1,
  }
}

export function buildEmptySlot(version: string): Record<string, unknown> {
  const caps = getProtocolCapabilities(version)
  if (caps.itemUsesDataComponents) {
    return { itemCount: 0 }
  }
  return { present: false }
}

export function buildSimpleItemSlot(version: string, itemId: number, itemCount = 1): Record<string, unknown> {
  const caps = getProtocolCapabilities(version)
  if (caps.itemUsesDataComponents) {
    return { itemCount, itemId, components: [], removeComponents: [] }
  }
  return { present: true, itemId, itemCount, nbtData: undefined }
}

export function buildMultiSlotEquipmentPacket(version: string, entityId: number): Buffer {
  const empty = buildEmptySlot(version)
  const item = buildSimpleItemSlot(version, 1, 1)
  return serializeServerPacket(version, 'play', 'entity_equipment', {
    entityId,
    equipments: [
      { slot: 0, item },
      { slot: 1, item: empty },
    ],
  })
}
