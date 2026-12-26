import type { EventEmitter } from 'node:events'
import { getProtocolCapabilities, type ProtocolCapabilities } from '../core/version-matrix.js'
import type { ProtocolState } from '../core/types.js'

export interface ResourcePackPolicy {
  readonly onConfiguration: 'accept' | 'decline' | 'ignore'
  readonly onPlay: 'accept' | 'decline' | 'manual'
}

export interface TransferCookieStore {
  get(key: string): Uint8Array | undefined
  set(key: string, value: Uint8Array): void
  entries(): IterableIterator<[string, Uint8Array]>
}

export class MemoryTransferCookieStore implements TransferCookieStore {
  private readonly store = new Map<string, Uint8Array>()
  get(key: string): Uint8Array | undefined {
    const v = this.store.get(key)
    return v ? new Uint8Array(v) : undefined
  }
  set(key: string, value: Uint8Array): void {
    this.store.set(key, new Uint8Array(value))
  }
  entries(): IterableIterator<[string, Uint8Array]> {
    return this.store.entries()
  }
}

export interface AuthoritativePose {
  x: number
  y: number
  z: number
  dx: number
  dy: number
  dz: number
  yaw: number
  pitch: number
  onGround: boolean
  teleportId?: number
  absolute: boolean
}

export interface ChunkBatchEstimatorState {
  weightedAverage: number
  oldSampleWeight: number
  batchOpen: boolean
  startMonoMs?: number
}

export interface ControlPlaneOptions {
  readonly version: string
  readonly resourcePackPolicy?: ResourcePackPolicy
  readonly cookieStore?: TransferCookieStore
  readonly maxChunksPerTick?: number
  readonly tickIntervalMs?: number
  readonly playerLoadedFallbackTicks?: number
  readonly clock?: () => number
  readonly onTransferRequest?: (target: { host: string; port: number }) => void
}

export type ReservedWriter = (name: string, params: Record<string, unknown>) => void

const DEFAULT_RESOURCE_PACK_POLICY: ResourcePackPolicy = {
  onConfiguration: 'accept',
  onPlay: 'manual',
}

/**
 * Permanent Tier 0 protocol control plane covering 1.20.2 through 26.1.
 * Owns: ping/pong, position -> teleport_confirm (+ forced position_look when Tier 0 holds movement lease),
 * NaN-safe chunk_batch_received, 1.21.2+ tick_end every PLAY tick, 1.21.4+ player_loaded,
 * 1.20.5+ cookies/transfer, and single-UUID resource pack policy.
 */
export class Tier0ControlPlane {
  readonly version: string
  readonly caps: ProtocolCapabilities
  private readonly rpPolicy: ResourcePackPolicy
  private readonly cookieStore: TransferCookieStore
  private readonly maxChunksPerTick: number
  private readonly tickIntervalMs: number
  private readonly playerLoadedFallbackTicks: number
  private readonly clock: () => number
  private readonly onTransferRequest?: (target: { host: string; port: number }) => void

  private client: (EventEmitter & { state: ProtocolState }) | null = null
  private writeReserved: ReservedWriter | null = null
  private movementLease: 'tier0' | 'worker' = 'tier0'

  private pose: AuthoritativePose | undefined
  private hasPlayEntity = false
  private playerLoadedSentForCurrentLife = false
  private ticksSinceLifeStart = 0

  // Exact Mineflayer chunk-batch estimator initial constants (mineflayer@4.39.0:lib/plugins/blocks.js:L277-L300)
  private chunkBatch: ChunkBatchEstimatorState = {
    weightedAverage: 2,
    oldSampleWeight: 1,
    batchOpen: false,
  }

  private tickTimer: NodeJS.Timeout | null = null
  private disposed = false
  private readonly boundHandlers: Array<[string, (...args: unknown[]) => void]> = []

  constructor(options: ControlPlaneOptions) {
    this.version = options.version
    this.caps = getProtocolCapabilities(options.version)
    this.rpPolicy = options.resourcePackPolicy ?? DEFAULT_RESOURCE_PACK_POLICY
    this.cookieStore = options.cookieStore ?? new MemoryTransferCookieStore()
    this.maxChunksPerTick = options.maxChunksPerTick ?? 64
    this.tickIntervalMs = options.tickIntervalMs ?? 50
    this.playerLoadedFallbackTicks = options.playerLoadedFallbackTicks ?? 60
    this.clock = options.clock ?? (() => performance.now())
    this.onTransferRequest = options.onTransferRequest
  }

  attach(client: EventEmitter & { state: ProtocolState }, writeReserved: ReservedWriter): void {
    if (this.disposed) return
    this.client = client
    this.writeReserved = writeReserved

    const listen = (event: string, fn: (...args: unknown[]) => void) => {
      client.on(event, fn)
      this.boundHandlers.push([event, fn])
    }

    // 1. Common ping -> pong in both CONFIGURATION and PLAY
    listen('ping', (raw: unknown) => {
      const p = raw as { id?: number }
      if (typeof p?.id === 'number') {
        this.send('pong', { id: p.id })
      }
    })

    // 2. PLAY login & respawn lifecycle
    listen('login', () => {
      this.hasPlayEntity = true
      this.playerLoadedSentForCurrentLife = false
      this.ticksSinceLifeStart = 0
      this.startTickSchedulerIfNeeded()
    })

    listen('respawn', () => {
      this.playerLoadedSentForCurrentLife = false
      this.ticksSinceLifeStart = 0
    })

    // 3. Reconfiguration suspends PLAY tick_end immediately
    listen('start_configuration', () => {
      this.stopTickScheduler()
      this.chunkBatch.batchOpen = false
    })

    listen('state', (nextState: unknown) => {
      if (nextState !== 'play') {
        this.stopTickScheduler()
      } else if (this.hasPlayEntity) {
        this.startTickSchedulerIfNeeded()
      }
    })

    // 4. Authoritative position -> ALWAYS teleport_confirm; echo position_look when Tier 0 holds movement lease
    listen('position', (raw: unknown) => {
      this.handlePosition(raw as Record<string, unknown>)
    })

    // 5. Chunk batch start/finished -> NaN-guarded chunk_batch_received
    if (this.caps.hasChunkBatch) {
      listen('chunk_batch_start', () => {
        this.chunkBatch.batchOpen = true
        this.chunkBatch.startMonoMs = this.clock()
      })
      listen('chunk_batch_finished', (raw: unknown) => {
        const p = raw as { batchSize?: number }
        this.handleChunkBatchFinished(typeof p?.batchSize === 'number' ? p.batchSize : 0)
      })
    }

    // 6. 1.21.4+ player_loaded on first positive health (or after respawn)
    if (this.caps.hasPlayerLoaded) {
      listen('update_health', (raw: unknown) => {
        const p = raw as { health?: number }
        if (typeof p?.health === 'number' && Number.isFinite(p.health) && p.health > 0 && !this.playerLoadedSentForCurrentLife) {
          this.playerLoadedSentForCurrentLife = true
          this.send('player_loaded', {})
        }
      })
    }

    // 7. 1.20.5+ Cookies & Transfer
    if (this.caps.hasTransferAndCookies) {
      listen('store_cookie', (raw: unknown) => {
        const p = raw as { key?: string; value?: Uint8Array | Buffer }
        if (typeof p?.key === 'string' && p.value instanceof Uint8Array) {
          this.cookieStore.set(p.key, p.value)
        }
      })
      listen('cookie_request', (raw: unknown) => {
        const p = raw as { cookie?: string }
        if (typeof p?.cookie === 'string') {
          const stored = this.cookieStore.get(p.cookie)
          this.send('cookie_response', {
            key: p.cookie,
            value: stored ? Buffer.from(stored) : undefined,
          })
        }
      })
      listen('transfer', (raw: unknown) => {
        const p = raw as { host?: string; port?: number }
        if (typeof p?.host === 'string' && typeof p?.port === 'number' && this.onTransferRequest) {
          this.onTransferRequest({ host: p.host, port: p.port })
        }
      })
    }

    // 8. Resource packs (single UUID reply on 1.20.3+, result-only on 1.20.2 — NEVER double-write denial bug)
    if (this.caps.resourcePackUsesUuid) {
      listen('add_resource_pack', (raw: unknown) => {
        const p = raw as { uuid?: string }
        this.handleResourcePack(p?.uuid)
      })
    } else {
      listen('resource_pack_send', () => {
        this.handleResourcePack(undefined)
      })
    }

    listen('end', () => {
      this.stopTickScheduler()
    })
  }

  setMovementLease(owner: 'tier0' | 'worker'): void {
    this.movementLease = owner
  }

  getMovementLease(): 'tier0' | 'worker' {
    return this.movementLease
  }

  getAuthoritativePose(): AuthoritativePose | undefined {
    return this.pose ? { ...this.pose } : undefined
  }

  getChunkBatchState(): ChunkBatchEstimatorState {
    return { ...this.chunkBatch }
  }

  /**
   * Builds a version-accurate Client Information (`settings`) packet including `particleStatus` on 1.21.2+.
   */
  buildClientSettings(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    const base: Record<string, unknown> = {
      locale: 'en_us',
      viewDistance: 10,
      chatFlags: 0,
      chatColors: true,
      skinParts: 127,
      mainHand: 1,
      enableTextFiltering: false,
      enableServerListing: true,
      ...overrides,
    }
    if (this.caps.settingsHasParticleStatus && base.particleStatus === undefined) {
      base.particleStatus = 'all'
    }
    return base
  }

  /**
   * Sends a single resolved position_look from the latest authoritative pose (used by crash recovery when needed).
   */
  sendAuthoritativePoseEcho(): void {
    if (!this.pose) return
    this.writePositionLook(this.pose)
  }

  /**
   * Executes one client tick (also exposed for deterministic unit testing).
   */
  runPlayTick(): void {
    if (this.disposed || !this.client || this.client.state !== 'play' || !this.hasPlayEntity) {
      return
    }
    this.ticksSinceLifeStart++
    if (
      this.caps.hasPlayerLoaded &&
      !this.playerLoadedSentForCurrentLife &&
      this.playerLoadedFallbackTicks > 0 &&
      this.ticksSinceLifeStart >= this.playerLoadedFallbackTicks
    ) {
      this.playerLoadedSentForCurrentLife = true
      this.send('player_loaded', {})
    }
    if (this.caps.hasTickEnd) {
      this.send('tick_end', {})
    }
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.stopTickScheduler()
    if (this.client) {
      for (const [event, fn] of this.boundHandlers) {
        this.client.removeListener(event, fn)
      }
    }
    this.boundHandlers.length = 0
    this.client = null
    this.writeReserved = null
  }

  private send(name: string, params: Record<string, unknown>): void {
    if (this.disposed || !this.writeReserved) return
    this.writeReserved(name, params)
  }

  private startTickSchedulerIfNeeded(): void {
    if (!this.caps.hasTickEnd && !this.caps.hasPlayerLoaded) return
    if (this.tickTimer !== null || this.disposed) return
    this.tickTimer = setInterval(() => {
      this.runPlayTick()
    }, this.tickIntervalMs)
    this.tickTimer.unref?.()
  }

  private stopTickScheduler(): void {
    if (this.tickTimer !== null) {
      clearInterval(this.tickTimer)
      this.tickTimer = null
    }
  }

  private handlePosition(packet: Record<string, unknown>): void {
    const prev = this.pose ?? {
      x: 0,
      y: 0,
      z: 0,
      dx: 0,
      dy: 0,
      dz: 0,
      yaw: 0,
      pitch: 0,
      onGround: false,
      absolute: false,
    }

    const flags = packet.flags
    const isBitObj = typeof flags === 'object' && flags !== null
    const bitNum = typeof flags === 'number' ? flags : 0

    const relX = isBitObj ? Boolean((flags as Record<string, unknown>).x) : (bitNum & 0x01) !== 0
    const relY = isBitObj ? Boolean((flags as Record<string, unknown>).y) : (bitNum & 0x02) !== 0
    const relZ = isBitObj ? Boolean((flags as Record<string, unknown>).z) : (bitNum & 0x04) !== 0
    const relYaw = isBitObj
      ? Boolean((flags as Record<string, unknown>).yRot ?? (flags as Record<string, unknown>).yaw)
      : (bitNum & 0x08) !== 0
    const relPitch = isBitObj
      ? Boolean((flags as Record<string, unknown>).xRot ?? (flags as Record<string, unknown>).pitch)
      : (bitNum & 0x10) !== 0
    const relDx = isBitObj ? Boolean((flags as Record<string, unknown>).dx) : false
    const relDy = isBitObj ? Boolean((flags as Record<string, unknown>).dy) : false
    const relDz = isBitObj ? Boolean((flags as Record<string, unknown>).dz) : false

    const px = Number(packet.x ?? 0)
    const py = Number(packet.y ?? 0)
    const pz = Number(packet.z ?? 0)
    const pyaw = Number(packet.yaw ?? 0)
    const ppitch = Number(packet.pitch ?? 0)
    const pdx = Number(packet.dx ?? 0)
    const pdy = Number(packet.dy ?? 0)
    const pdz = Number(packet.dz ?? 0)

    const next: AuthoritativePose = {
      x: relX ? prev.x + px : px,
      y: relY ? prev.y + py : py,
      z: relZ ? prev.z + pz : pz,
      dx: relDx ? prev.dx + pdx : pdx,
      dy: relDy ? prev.dy + pdy : pdy,
      dz: relDz ? prev.dz + pdz : pdz,
      yaw: relYaw ? prev.yaw + pyaw : pyaw,
      pitch: relPitch ? prev.pitch + ppitch : ppitch,
      onGround: false,
      teleportId: typeof packet.teleportId === 'number' ? packet.teleportId : undefined,
      absolute: !relX && !relY && !relZ ? true : prev.absolute,
    }
    this.pose = next

    // 1. ALWAYS send teleport_confirm immediately from Tier 0 (even when worker holds movement lease)
    if (next.teleportId !== undefined) {
      this.send('teleport_confirm', { teleportId: next.teleportId })
    }

    // 2. Echo resolved position_look when Tier 0 holds movement lease
    if (this.movementLease === 'tier0') {
      this.writePositionLook(next)
    }
  }

  private writePositionLook(pose: AuthoritativePose): void {
    if (this.caps.usesMovementFlags) {
      this.send('position_look', {
        x: pose.x,
        y: pose.y,
        z: pose.z,
        yaw: pose.yaw,
        pitch: pose.pitch,
        flags: { onGround: false, hasHorizontalCollision: false },
      })
    } else {
      this.send('position_look', {
        x: pose.x,
        y: pose.y,
        z: pose.z,
        yaw: pose.yaw,
        pitch: pose.pitch,
        onGround: false,
      })
    }
  }

  private handleChunkBatchFinished(batchSize: number): void {
    const now = this.clock()
    const A = this.chunkBatch.weightedAverage
    const w = this.chunkBatch.oldSampleWeight
    const wasOpen = this.chunkBatch.batchOpen
    const t0 = this.chunkBatch.startMonoMs
    this.chunkBatch.batchOpen = false
    this.chunkBatch.startMonoMs = undefined

    if (wasOpen && t0 !== undefined && Number.isFinite(batchSize) && batchSize > 0) {
      const elapsed = now - t0
      if (Number.isFinite(elapsed) && elapsed >= 0) {
        const m = elapsed / batchSize
        const c = Math.min(Math.max(m, A / 3), A * 3)
        const nextA = (A * w + c) / (w + 1)
        if (Number.isFinite(nextA) && nextA > 0) {
          this.chunkBatch.weightedAverage = nextA
          this.chunkBatch.oldSampleWeight = Math.min(49, w + 1)
        }
      }
    }

    const rawRate = 7 / this.chunkBatch.weightedAverage
    const safeRate = Number.isFinite(rawRate) && rawRate > 0 ? Math.min(rawRate, this.maxChunksPerTick) : 1
    this.send('chunk_batch_received', { chunksPerTick: Math.fround(safeRate) })
  }

  private handleResourcePack(uuid: string | undefined): void {
    if (!this.client) return
    const action =
      this.client.state === 'configuration' ? this.rpPolicy.onConfiguration : this.rpPolicy.onPlay
    if (action === 'ignore' || action === 'manual') return

    const sendResult = (result: number) => {
      if (this.caps.resourcePackUsesUuid) {
        if (!uuid) return
        this.send('resource_pack_receive', { uuid, result })
      } else {
        this.send('resource_pack_receive', { result })
      }
    }

    if (action === 'accept') {
      sendResult(3) // ACCEPTED
      sendResult(0) // SUCCESSFULLY_LOADED
    } else if (action === 'decline') {
      // Strictly ONE denial packet (with uuid on 1.20.3+, never Mineflayer's double-write bug)
      sendResult(1) // DECLINED
    }
  }
}
