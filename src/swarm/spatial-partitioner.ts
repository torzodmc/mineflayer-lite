export interface SpatialBox {
  readonly minX: number
  readonly minY: number
  readonly minZ: number
  readonly maxX: number
  readonly maxY: number
  readonly maxZ: number
}

export interface PartitionOptions {
  readonly tileSizeX: number
  readonly tileSizeZ: number
  readonly tileSizeY?: number
}

/**
 * Deterministically partitions a 3D bounding box into non-overlapping quarry/strip/scout tiles.
 */
export function partitionBoundingBox(box: SpatialBox, opts: PartitionOptions): SpatialBox[] {
  const sx = Math.max(1, Math.floor(opts.tileSizeX))
  const sz = Math.max(1, Math.floor(opts.tileSizeZ))
  const minX = Math.min(box.minX, box.maxX)
  const maxX = Math.max(box.minX, box.maxX)
  const minY = Math.min(box.minY, box.maxY)
  const maxY = Math.max(box.minY, box.maxY)
  const minZ = Math.min(box.minZ, box.maxZ)
  const maxZ = Math.max(box.minZ, box.maxZ)
  const sy = opts.tileSizeY ? Math.max(1, Math.floor(opts.tileSizeY)) : maxY - minY + 1

  const tiles: SpatialBox[] = []
  for (let y = minY; y <= maxY; y += sy) {
    const y2 = Math.min(maxY, y + sy - 1)
    for (let z = minZ; z <= maxZ; z += sz) {
      const z2 = Math.min(maxZ, z + sz - 1)
      for (let x = minX; x <= maxX; x += sx) {
        const x2 = Math.min(maxX, x + sx - 1)
        tiles.push({ minX: x, minY: y, minZ: z, maxX: x2, maxY: y2, maxZ: z2 })
      }
    }
  }
  return tiles
}
