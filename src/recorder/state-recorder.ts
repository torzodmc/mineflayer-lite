import { HydrationError, MemoryBudgetError } from '../core/errors.js'
import { PINNED_STACK } from '../core/version-matrix.js'
import type { DimensionKey, EpochId, Phase, ProtocolState, Seq } from '../core/types.js'
import type { MemoryLedger } from '../core/memory-accounting.js'
import type { SchemaIdentity } from '../tier0/schema-cache.js'
import type { OutboundJournalEntry } from '../tier0/write-arbiter.js'
import { applyChunkPacket, MemoryChunkStore } from './chunk-store.js'
import { EntityRecorder, type EntityRecordMode } from './entity-store.js'
import { InventoryRecorder } from './inventory-store.js'
import type {
  ChatProtocolState,
  ChunkColumnState,
  ChunkStore,
  ChunkStoreOptions,
  Completeness,
  ConfigurationState,
  KeyedServerState,
  PacketRef,
  ProtocolLocalState,
  ReplaySnapshot,
  ResetMarker,
  SingletonState,
} from './types.js'

export interface RecorderOptions {
  readonly epoch: EpochId
  readonly username: string
  readonly schema: SchemaIdentity
  readonly chunkStore?: ChunkStore
  readonly chunkOptions?: Partial<ChunkStoreOptions>
  readonly entityMode?: EntityRecordMode
  readonly enableCompactAll?: boolean
  readonly maxTailRecords?: number
  readonly maxTailBytes?: number
  readonly checkpointIntervalRecords?: number
  readonly memoryLedger?: MemoryLedger
  readonly botId?: string
  readonly mandatoryChannels?: ReadonlySet<string>
}

export interface LiveTailRecord {
  readonly kind: 'PACKET' | 'STATE' | 'LIFECYCLE'
  readonly seq: Seq
  readonly packet?: PacketRef
  readonly fromState?: ProtocolState
  readonly toState?: ProtocolState
  readonly lifecycle?: 'connect' | 'playerJoin' | 'end'
}

export interface FrozenSnapshotBoundary {
  readonly boundarySeq: Seq
  readonly snapshot: ReplaySnapshot
  readonly columns: ChunkColumnState[]
  readonly liveFifo: LiveTailRecord[]
  releaseFifo(): void
}

const DEFAULT_CHUNK_OPTIONS: ChunkStoreOptions = {
  maxColumns: 512,
  maxUncompressedBytes: (64 * 1024 * 1024).toString(),
  maxCompressedBytes: (32 * 1024 * 1024).toString(),
  maxDeltasPerColumn: 256,
  pinLocalPlayerColumn: true,
  persistence: 'memory',
  compression: 'none',
}

function emptyChatState(): ChatProtocolState {
  return {
    players: {},
    lastSeen: { kind: 'invalidation-20', pending: 0, entries: [] },
    signatureCache: { capacity: 128, index: 0, entries: [] },
    history: { capacity: 1024, entries: [] },
    lastPreviewRequestId: 0,
  }
}

const SINGLETON_PACKETS = new Set([
  'update_health',
  'experience',
  'difficulty',
  'abilities',
  'update_view_position',
  'update_view_distance',
  'simulation_distance',
  'update_time',
  'spawn_position',
  'statistics',
  'server_data',
  'ticking_state',
  'ticking_step',
])

const WORLD_BORDER_PACKETS = new Set([
  'initialize_world_border',
  'world_border_center',
  'world_border_lerp_size',
  'world_border_size',
  'world_border_warning_delay',
  'world_border_warning_reach',
])

export class PassiveStateRecorder {
  readonly epoch: EpochId
  readonly username: string
  readonly schema: SchemaIdentity
  readonly chunkStore: ChunkStore
  readonly chunkOptions: ChunkStoreOptions
  readonly entityRecorder: EntityRecorder
  readonly inventoryRecorder: InventoryRecorder

  private readonly maxTailRecords: number
  private readonly maxTailBytes: number
  private readonly mandatoryChannels: ReadonlySet<string>

  private currentSeq: Seq = '0'
  private phase: Phase = 'login'
  private configurationGeneration = 0
  private playGeneration = 0
  private dimensionGeneration = 0
  private currentDimension: DimensionKey = 'minecraft:overworld'
  private bundleDepth = 0
  private selfEntityId: number | undefined

  private loginSuccess?: PacketRef
  private loginPacket?: PacketRef
  private configuration: ConfigurationState = this.freshConfig(0)
  private singletons: SingletonState = this.freshSingletons()
  private keyed: KeyedServerState = this.freshKeyed()
  private protocolLocal: ProtocolLocalState = {
    chat: emptyChatState(),
    bundleParserEnabled: true,
    chunkBatch: { weightedAverage: 2, oldSampleWeight: 1 },
    firework: { durationTicks: 0, knownEntityIds: [] },
  }
  private respawnJournal: PacketRef[] = []
  private worldCrossDeltas: PacketRef[] = []
  private resets: ResetMarker[] = []
  private completeness: Completeness = {
    configuration: true,
    world: true,
    entities: true,
    inventory: true,
    keyedServerState: true,
    applicationTransients: false,
    transientVisuals: false,
    notes: [],
  }

  private activeFifo: { records: LiveTailRecord[]; bytes: number } | null = null
  private pendingChunkMutations: Promise<void> = Promise.resolve()

  constructor(options: RecorderOptions) {
    this.epoch = options.epoch
    this.username = options.username
    this.schema = options.schema
    this.chunkStore = options.chunkStore ?? new MemoryChunkStore()
    this.chunkOptions = { ...DEFAULT_CHUNK_OPTIONS, ...options.chunkOptions }
    this.entityRecorder = new EntityRecorder(options.entityMode ?? 'players-only', {
      enableCompactAll: options.enableCompactAll,
    })
    this.inventoryRecorder = new InventoryRecorder()
    this.maxTailRecords = options.maxTailRecords ?? 16384
    this.maxTailBytes = options.maxTailBytes ?? 32 * 1024 * 1024
    this.mandatoryChannels = options.mandatoryChannels ?? new Set()
  }

  private freshConfig(gen: number): ConfigurationState {
    return {
      generation: gen,
      ordered: [],
      recipeJournal: [],
      opaqueChannels: [],
      serverMetadata: {},
      resourcePacks: {},
      cookies: {},
      cookieJournal: [],
    }
  }

  private freshSingletons(): SingletonState {
    return {
      values: {},
      gameEvents: {},
      worldBorder: {},
      localPose: {
        position: { x: 0, y: 0, z: 0 },
        velocity: { x: 0, y: 0, z: 0 },
        yawRad: 0,
        pitchRad: 0,
        onGround: false,
        absolute: false,
      },
      selfMetadata: [],
      selfEquipment: {},
      selfAttributes: {},
      selfEffects: {},
      selfRelations: [],
    }
  }

  private freshKeyed(): KeyedServerState {
    return {
      objectives: {},
      scoreJournal: [],
      displayObjectives: {},
      teams: {},
      bossBars: {},
      advancements: [],
      title: {},
      maps: {},
      waypoints: {},
      combat: [],
      chatJournal: [],
    }
  }

  get lastSeq(): Seq {
    return this.currentSeq
  }

  get currentBundleDepth(): number {
    return this.bundleDepth
  }

  getCompleteness(): Completeness {
    const entSnap = this.entityRecorder.snapshot()
    return {
      ...this.completeness,
      entities: this.completeness.entities && entSnap.complete,
      notes: [...this.completeness.notes, ...entSnap.notes],
    }
  }

  updateProtocolLocal(patch: Partial<ProtocolLocalState>): void {
    this.protocolLocal = { ...this.protocolLocal, ...patch }
  }

  async dispose(): Promise<void> {
    await this.pendingChunkMutations.catch(() => {})
    const maybeDisposable = this.chunkStore as ChunkStore & { dispose?: () => Promise<void> }
    if (typeof maybeDisposable.dispose === 'function') {
      await maybeDisposable.dispose()
    }
  }

  /**
   * Wipes world chunks, entities, inventory, and keyed state for a server transfer (`U9`)
   * while preserving stored cookies across the epoch transition.
   */
  async resetForTransfer(newEpoch: EpochId): Promise<void> {
    await this.pendingChunkMutations.catch(() => {})
    const preservedCookies = { ...this.configuration.cookies }
    const preservedCookieJournal = [...this.configuration.cookieJournal]
    await this.chunkStore.resetDimension(this.currentDimension)
    this.entityRecorder.resetAll()
    this.inventoryRecorder.reset()
    this.singletons = this.freshSingletons()
    this.keyed = this.freshKeyed()
    this.configuration = this.freshConfig(0)
    this.configuration.cookies = preservedCookies
    this.configuration.cookieJournal = preservedCookieJournal
    this.respawnJournal = []
    this.worldCrossDeltas = []
    this.resets.push({
      seq: this.currentSeq,
      kind: 'transfer',
      connectionEpoch: newEpoch,
      configurationGeneration: 0,
      playGeneration: 0,
      dimensionGeneration: 0,
    })
  }

  recordStateTransition(from: ProtocolState | undefined, to: ProtocolState, seq: Seq): void {
    this.currentSeq = seq
    if (to === 'login' || to === 'configuration' || to === 'play') {
      this.phase = to
    }
    if (to === 'configuration') {
      this.configurationGeneration++
      const preservedCookies = { ...this.configuration.cookies }
      const preservedCookieJournal = [...this.configuration.cookieJournal]
      this.configuration = this.freshConfig(this.configurationGeneration)
      this.configuration.cookies = preservedCookies
      this.configuration.cookieJournal = preservedCookieJournal
      this.resets.push({
        seq,
        kind: 'start-configuration',
        connectionEpoch: this.epoch,
        configurationGeneration: this.configurationGeneration,
        playGeneration: this.playGeneration,
        dimensionGeneration: this.dimensionGeneration,
      })
    } else if (from === 'configuration' && to === 'play') {
      this.resets.push({
        seq,
        kind: 'finish-configuration',
        connectionEpoch: this.epoch,
        configurationGeneration: this.configurationGeneration,
        playGeneration: this.playGeneration,
        dimensionGeneration: this.dimensionGeneration,
      })
    }
    this.pushTail({ kind: 'STATE', seq, fromState: from, toState: to }, 64)
  }

  recordLifecycle(event: 'connect' | 'playerJoin' | 'end', seq: Seq): void {
    this.currentSeq = seq
    if (event === 'end') {
      this.resets.push({
        seq,
        kind: 'end',
        connectionEpoch: this.epoch,
        configurationGeneration: this.configurationGeneration,
        playGeneration: this.playGeneration,
        dimensionGeneration: this.dimensionGeneration,
      })
    }
    this.pushTail({ kind: 'LIFECYCLE', seq, lifecycle: event }, 32)
  }

  recordInbound(packet: PacketRef, parsedParams?: unknown): void {
    this.currentSeq = packet.seq
    const p = (parsedParams ?? packet.params ?? {}) as Record<string, unknown>

    if (packet.name === 'bundle_delimiter') {
      this.bundleDepth = this.bundleDepth === 0 ? 1 : 0
    }

    // Tail buffering happens synchronously with strict overflow check (no silent drop!)
    const bytes = packet.idBytes.byteLength + packet.payload.byteLength
    this.pushTail({ kind: 'PACKET', seq: packet.seq, packet }, bytes)

    // 1. LOGIN & CONFIGURATION phase packets
    if (packet.phase === 'login') {
      if (packet.name === 'success') this.loginSuccess = packet
      if (packet.name === 'cookie_request') this.configuration.cookieJournal.push(packet)
      return
    }

    if (packet.phase === 'configuration') {
      if (
        packet.name === 'registry_data' ||
        packet.name === 'tags' ||
        packet.name === 'feature_flags' ||
        packet.name === 'update_enabled_features' ||
        packet.name === 'select_known_packs'
      ) {
        this.configuration.ordered.push(packet)
        if (packet.name === 'feature_flags' || packet.name === 'update_enabled_features') {
          this.configuration.featureFlags = packet
        }
        if (packet.name === 'select_known_packs') {
          this.configuration.knownPacks = { request: packet, responseName: 'select_known_packs', responsePacks: [] }
        }
      } else if (packet.name === 'finish_configuration') {
        this.configuration.finishBarrier = packet
      } else if (packet.name === 'store_cookie') {
        if (typeof p.key === 'string' && p.value instanceof Uint8Array) {
          this.configuration.cookies[p.key] = { value: new Uint8Array(p.value), sourceSeq: packet.seq }
        }
        this.configuration.cookieJournal.push(packet)
      } else if (packet.name === 'cookie_request') {
        this.configuration.cookieJournal.push(packet)
      } else if (packet.name === 'add_resource_pack' || packet.name === 'resource_pack_send') {
        const key = typeof p.uuid === 'string' ? p.uuid : 'legacy'
        this.configuration.resourcePacks[key] = packet
      } else if (packet.name === 'custom_payload') {
        this.handleCustomPayload(packet, p)
      }
      return
    }

    // 2. PLAY phase resets: login & respawn
    if (packet.name === 'login') {
      this.playGeneration++
      this.dimensionGeneration++
      this.loginPacket = packet
      this.respawnJournal = []
      this.worldCrossDeltas = []
      if (typeof p.entityId === 'number') this.selfEntityId = p.entityId
      if (typeof p.worldName === 'string') this.currentDimension = p.worldName
      this.entityRecorder.resetWorld()
      this.inventoryRecorder.applyInbound(packet, p)
      this.enqueueChunkWork(async () => {
        await this.chunkStore.resetDimension(this.currentDimension)
      })
      this.resets.push({
        seq: packet.seq,
        kind: 'play-login',
        connectionEpoch: this.epoch,
        configurationGeneration: this.configurationGeneration,
        playGeneration: this.playGeneration,
        dimensionGeneration: this.dimensionGeneration,
        packet,
      })
      return
    }

    if (packet.name === 'respawn') {
      this.dimensionGeneration++
      this.respawnJournal.push(packet)
      const prevDim = this.currentDimension
      const nextDim =
        typeof p.worldName === 'string'
          ? p.worldName
          : typeof p.dimension === 'string'
            ? p.dimension
            : prevDim
      this.currentDimension = nextDim
      this.worldCrossDeltas = []
      this.entityRecorder.resetWorld()
      this.inventoryRecorder.applyInbound(packet, p)
      this.enqueueChunkWork(async () => {
        await this.chunkStore.resetDimension(prevDim)
        if (nextDim !== prevDim) await this.chunkStore.resetDimension(nextDim)
      })
      this.resets.push({
        seq: packet.seq,
        kind: 'respawn',
        connectionEpoch: this.epoch,
        configurationGeneration: this.configurationGeneration,
        playGeneration: this.playGeneration,
        dimensionGeneration: this.dimensionGeneration,
        packet,
      })
      return
    }

    if (packet.name === 'start_configuration') {
      this.worldCrossDeltas = []
      this.entityRecorder.resetWorld()
      return
    }

    if (packet.name === 'transfer') {
      this.resets.push({
        seq: packet.seq,
        kind: 'transfer',
        connectionEpoch: this.epoch,
        configurationGeneration: this.configurationGeneration,
        playGeneration: this.playGeneration,
        dimensionGeneration: this.dimensionGeneration,
        packet,
      })
      return
    }

    // 3. PLAY singletons & local pose
    if (packet.name === 'position') {
      this.applyLocalPosition(packet, p)
      return
    }
    if (packet.name === 'player_rotation') {
      this.singletons.localPose.yawRad = Number(p.yaw ?? this.singletons.localPose.yawRad)
      this.singletons.localPose.pitchRad = Number(p.pitch ?? this.singletons.localPose.pitchRad)
      return
    }
    if (packet.name === 'game_state_change') {
      const reason = String(p.reason ?? 'unknown')
      this.singletons.gameEvents[reason] = packet
      return
    }
    if (SINGLETON_PACKETS.has(packet.name)) {
      this.singletons.values[packet.name] = packet
      if (packet.name === 'update_health' && typeof p.health === 'number' && p.health <= 0) {
        this.resets.push({
          seq: packet.seq,
          kind: 'death',
          connectionEpoch: this.epoch,
          configurationGeneration: this.configurationGeneration,
          playGeneration: this.playGeneration,
          dimensionGeneration: this.dimensionGeneration,
          packet,
        })
      }
      return
    }
    if (WORLD_BORDER_PACKETS.has(packet.name)) {
      this.singletons.worldBorder[packet.name] = packet
      return
    }

    // 4. PLAY chunks & world deltas
    if (
      packet.name === 'map_chunk' ||
      packet.name === 'unload_chunk' ||
      packet.name === 'update_light' ||
      packet.name === 'block_change' ||
      packet.name === 'multi_block_change' ||
      packet.name === 'tile_entity_data' ||
      packet.name === 'explosion' ||
      packet.name === 'chunk_biomes'
    ) {
      const dim = this.currentDimension
      const playerChunk = this.singletons.localPose.absolute
        ? {
            dimension: dim,
            x: Math.floor(this.singletons.localPose.position.x / 16),
            z: Math.floor(this.singletons.localPose.position.z / 16),
          }
        : undefined
      this.enqueueChunkWork(async () => {
        const res = await applyChunkPacket(
          this.chunkStore,
          packet,
          this.schema.version,
          dim,
          this.chunkOptions,
          playerChunk,
        )
        if (!res.complete) {
          this.completeness.world = false
          if (!this.completeness.notes.includes('chunk-evicted-or-delta-overflow')) {
            this.completeness.notes.push('chunk-evicted-or-delta-overflow')
          }
        }
        if (res.crossDelta) {
          this.worldCrossDeltas.push(res.crossDelta)
        }
      })
      return
    }

    // 5. Inventory & windows
    if (
      packet.name === 'open_window' ||
      packet.name === 'open_horse_window' ||
      packet.name === 'window_items' ||
      packet.name === 'set_slot' ||
      packet.name === 'set_cursor_item' ||
      packet.name === 'set_player_inventory' ||
      packet.name === 'close_window' ||
      packet.name === 'held_item_slot' ||
      packet.name === 'craft_progress_bar' ||
      packet.name === 'window_property' ||
      packet.name === 'trade_list' ||
      packet.name === 'set_cooldown'
    ) {
      this.inventoryRecorder.applyInbound(packet, p)
      return
    }

    // 6. Self entity updates vs remote entity updates
    if (
      this.selfEntityId !== undefined &&
      typeof p.entityId === 'number' &&
      p.entityId === this.selfEntityId
    ) {
      if (packet.name === 'entity_velocity') {
        this.singletons.localPose.velocity = {
          x: Number(p.velocityX ?? 0),
          y: Number(p.velocityY ?? 0),
          z: Number(p.velocityZ ?? 0),
        }
        return
      }
      if (packet.name === 'entity_metadata' && Array.isArray(p.metadata)) {
        for (const entry of p.metadata as Array<{ key?: number; type?: string | number; value?: unknown }>) {
          if (typeof entry?.key === 'number') {
            const idx = this.singletons.selfMetadata.findIndex((m) => m.key === entry.key)
            const item = { key: entry.key, type: entry.type ?? 0, value: entry.value }
            if (idx >= 0) this.singletons.selfMetadata[idx] = item
            else this.singletons.selfMetadata.push(item)
          }
        }
        return
      }
      if (packet.name === 'entity_effect' && typeof p.effectId === 'number') {
        this.singletons.selfEffects[String(p.effectId)] = {
          effectId: p.effectId,
          amplifier: Number(p.amplifier ?? 0),
          duration: Number(p.duration ?? 0),
          sourceSeq: packet.seq,
        }
        return
      }
      if (packet.name === 'remove_entity_effect' && typeof p.effectId === 'number') {
        delete this.singletons.selfEffects[String(p.effectId)]
        return
      }
    }

    // 7. Keyed server / UI state
    if (this.recordKeyedServerPacket(packet, p)) {
      return
    }

    // 8. PLAY configuration-like metadata & custom channels
    if (packet.name === 'tags') {
      this.configuration.playTags = packet
      return
    }
    if (packet.name === 'declare_commands') {
      this.configuration.commandTree = packet
      return
    }
    if (packet.name === 'declare_recipes') {
      this.configuration.recipeDeclaration = packet
      return
    }
    if (packet.name === 'unlock_recipes' || packet.name.startsWith('recipe_book_')) {
      this.configuration.recipeJournal.push(packet)
      return
    }
    if (packet.name === 'custom_payload') {
      this.handleCustomPayload(packet, p)
      return
    }
    if (packet.name === 'store_cookie') {
      if (typeof p.key === 'string' && p.value instanceof Uint8Array) {
        this.configuration.cookies[p.key] = { value: new Uint8Array(p.value), sourceSeq: packet.seq }
      }
      this.configuration.cookieJournal.push(packet)
      return
    }

    // 9. Remote entities & players
    this.entityRecorder.applyInbound(packet, p)
  }

  recordOutboundAccepted(entry: OutboundJournalEntry): void {
    const p = (entry.params ?? {}) as Record<string, unknown>
    if (entry.name === 'position' || entry.name === 'position_look') {
      if (typeof p.x === 'number') this.singletons.localPose.position.x = p.x
      if (typeof p.y === 'number') this.singletons.localPose.position.y = p.y
      if (typeof p.z === 'number') this.singletons.localPose.position.z = p.z
      if (typeof p.yaw === 'number') this.singletons.localPose.yawRad = p.yaw
      if (typeof p.pitch === 'number') this.singletons.localPose.pitchRad = p.pitch
      const flags = p.flags as { onGround?: boolean } | undefined
      if (typeof flags?.onGround === 'boolean') this.singletons.localPose.onGround = flags.onGround
      else if (typeof p.onGround === 'boolean') this.singletons.localPose.onGround = p.onGround
      this.singletons.localPose.absolute = true
    } else if (entry.name === 'look') {
      if (typeof p.yaw === 'number') this.singletons.localPose.yawRad = p.yaw
      if (typeof p.pitch === 'number') this.singletons.localPose.pitchRad = p.pitch
    } else if (entry.name === 'held_item_slot') {
      if (typeof p.slot === 'number') {
        this.inventoryRecorder.recordOutbound({ kind: 'held_item_slot', slot: p.slot })
      }
    } else if (entry.name === 'close_window') {
      if (typeof p.windowId === 'number') {
        this.inventoryRecorder.recordOutbound({ kind: 'close_window', windowId: p.windowId })
      }
    } else if (entry.name === 'use_item' || entry.name === 'block_place' || entry.name === 'block_dig') {
      if (typeof p.sequence === 'number') {
        this.inventoryRecorder.recordOutbound({
          kind: 'interaction',
          interaction: {
            outboundOrdinal: entry.ordinal.toString(),
            action: entry.name as 'use_item' | 'block_place' | 'block_dig',
            sequence: p.sequence,
            hand: typeof p.hand === 'number' ? p.hand : undefined,
          },
        })
      }
    } else if (entry.name === 'window_click') {
      this.inventoryRecorder.recordOutbound({
        kind: 'click',
        click: {
          outboundOrdinal: entry.ordinal.toString(),
          windowId: Number(p.windowId ?? 0),
          sentStateId: Number(p.stateId ?? 0),
          slot: Number(p.slot ?? 0),
          mouseButton: Number(p.mouseButton ?? 0),
          mode: Number(p.mode ?? 0),
        },
      })
    }
  }

  /**
   * Synchronously selects boundary S and opens the live FIFO BEFORE any async worker/disk work.
   * Waits for queued chunk-store promises to settle so `columns` matches exact `seq <= S`.
   */
  async freezeBoundary(): Promise<FrozenSnapshotBoundary> {
    if (this.bundleDepth !== 0) {
      throw new HydrationError('Cannot freeze snapshot boundary inside an open bundle_delimiter')
    }

    // Drain any in-flight chunk mutations up to currentSeq before taking the frozen snapshot
    await this.pendingChunkMutations

    const boundarySeq = this.currentSeq
    const fifoState: { records: LiveTailRecord[]; bytes: number } = { records: [], bytes: 0 }
    this.activeFifo = fifoState

    const entSnap = this.entityRecorder.snapshot()
    const columns = await this.chunkStore.listAll()

    const snapshot: ReplaySnapshot = {
      formatVersion: 1,
      mineflayerVersion: PINNED_STACK.mineflayer,
      protocolLibraryVersion: PINNED_STACK.minecraftProtocol,
      minecraftDataVersion: PINNED_STACK.minecraftData,
      minecraftVersion: this.schema.version,
      protocolVersion: this.schema.protocolVersion,
      schemaPath: this.schema.schemaPath,
      connectionEpoch: this.epoch,
      boundarySeq,
      phase: this.phase,
      playGeneration: this.playGeneration,
      dimensionGeneration: this.dimensionGeneration,
      configuration: {
        ...this.configuration,
        ordered: [...this.configuration.ordered],
        recipeJournal: [...this.configuration.recipeJournal],
        opaqueChannels: [...this.configuration.opaqueChannels],
        serverMetadata: { ...this.configuration.serverMetadata },
        resourcePacks: { ...this.configuration.resourcePacks },
        cookies: { ...this.configuration.cookies },
        cookieJournal: [...this.configuration.cookieJournal],
      },
      loginSuccess: this.loginSuccess,
      login: this.loginPacket,
      clientOptions: {
        username: this.username,
        settings: {},
        physicsEnabled: false,
        respawn: true,
      },
      protocolLocal: {
        ...this.protocolLocal,
        chunkBatch: { ...this.protocolLocal.chunkBatch },
        firework: {
          durationTicks: this.protocolLocal.firework.durationTicks,
          knownEntityIds: [...this.protocolLocal.firework.knownEntityIds],
        },
      },
      respawnJournal: [...this.respawnJournal],
      singletons: {
        values: { ...this.singletons.values },
        gameEvents: { ...this.singletons.gameEvents },
        worldBorder: { ...this.singletons.worldBorder },
        localPose: {
          ...this.singletons.localPose,
          position: { ...this.singletons.localPose.position },
          velocity: { ...this.singletons.localPose.velocity },
        },
        selfMetadata: [...this.singletons.selfMetadata],
        selfEquipment: { ...this.singletons.selfEquipment },
        selfAttributes: { ...this.singletons.selfAttributes },
        selfEffects: { ...this.singletons.selfEffects },
        selfRelations: [...this.singletons.selfRelations],
      },
      worldCrossDeltas: [...this.worldCrossDeltas],
      chunks: this.chunkStore,
      entities: entSnap.entities,
      players: entSnap.players,
      inventory: this.inventoryRecorder.snapshot(),
      keyed: {
        ...this.keyed,
        scoreJournal: [...this.keyed.scoreJournal],
        advancements: [...this.keyed.advancements],
        combat: [...this.keyed.combat],
        chatJournal: [...this.keyed.chatJournal],
      },
      resets: [...this.resets],
      completeness: this.getCompleteness(),
      liveTail: [],
    }

    return {
      boundarySeq,
      snapshot,
      columns,
      liveFifo: fifoState.records,
      releaseFifo: () => {
        if (this.activeFifo === fifoState) {
          this.activeFifo = null
        }
      },
    }
  }

  async flushPending(): Promise<void> {
    await this.pendingChunkMutations
  }

  private enqueueChunkWork(fn: () => Promise<void>): void {
    this.pendingChunkMutations = this.pendingChunkMutations.then(fn)
  }

  private pushTail(record: LiveTailRecord, byteSize: number): void {
    if (!this.activeFifo) return
    if (
      this.activeFifo.records.length + 1 > this.maxTailRecords ||
      this.activeFifo.bytes + byteSize > this.maxTailBytes
    ) {
      throw new MemoryBudgetError(
        `Recorder live tail overflow: records=${this.activeFifo.records.length + 1}/${this.maxTailRecords}, bytes=${this.activeFifo.bytes + byteSize}/${this.maxTailBytes}`,
        { epoch: this.epoch },
      )
    }
    this.activeFifo.records.push(record)
    this.activeFifo.bytes += byteSize
  }

  private handleCustomPayload(packet: PacketRef, p: Record<string, unknown>): void {
    const channel = typeof p.channel === 'string' ? p.channel : ''
    if (channel === 'minecraft:brand' || channel === 'MC|Brand') {
      this.configuration.brand = packet
      return
    }
    this.configuration.opaqueChannels.push(packet)
    if (channel && this.mandatoryChannels.size > 0 && !this.mandatoryChannels.has(channel)) {
      this.completeness.keyedServerState = false
      const note = `unknown-channel:${channel}`
      if (!this.completeness.notes.includes(note)) this.completeness.notes.push(note)
    }
  }

  private applyLocalPosition(packet: PacketRef, p: Record<string, unknown>): void {
    const pose = this.singletons.localPose
    const flags = p.flags
    const isObj = typeof flags === 'object' && flags !== null
    const bits = typeof flags === 'number' ? flags : 0

    const relX = isObj ? Boolean((flags as Record<string, unknown>).x) : (bits & 0x01) !== 0
    const relY = isObj ? Boolean((flags as Record<string, unknown>).y) : (bits & 0x02) !== 0
    const relZ = isObj ? Boolean((flags as Record<string, unknown>).z) : (bits & 0x04) !== 0
    const relYaw = isObj
      ? Boolean((flags as Record<string, unknown>).yRot ?? (flags as Record<string, unknown>).yaw)
      : (bits & 0x08) !== 0
    const relPitch = isObj
      ? Boolean((flags as Record<string, unknown>).xRot ?? (flags as Record<string, unknown>).pitch)
      : (bits & 0x10) !== 0

    pose.position.x = relX ? pose.position.x + Number(p.x ?? 0) : Number(p.x ?? 0)
    pose.position.y = relY ? pose.position.y + Number(p.y ?? 0) : Number(p.y ?? 0)
    pose.position.z = relZ ? pose.position.z + Number(p.z ?? 0) : Number(p.z ?? 0)
    pose.yawRad = relYaw ? pose.yawRad + Number(p.yaw ?? 0) : Number(p.yaw ?? 0)
    pose.pitchRad = relPitch ? pose.pitchRad + Number(p.pitch ?? 0) : Number(p.pitch ?? 0)
    if (typeof p.teleportId === 'number') pose.teleportId = p.teleportId
    pose.source = packet
    if (!relX && !relY && !relZ) pose.absolute = true
  }

  private recordKeyedServerPacket(packet: PacketRef, p: Record<string, unknown>): boolean {
    switch (packet.name) {
      case 'scoreboard_objective': {
        const key = String(p.name ?? 'default')
        ;(this.keyed.objectives[key] ??= []).push(packet)
        return true
      }
      case 'scoreboard_score':
      case 'reset_score': {
        this.keyed.scoreJournal.push(packet)
        return true
      }
      case 'scoreboard_display_objective': {
        this.keyed.displayObjectives[String(p.position ?? '0')] = packet
        return true
      }
      case 'teams':
      case 'scoreboard_team': {
        const key = String(p.team ?? 'default')
        ;(this.keyed.teams[key] ??= []).push(packet)
        return true
      }
      case 'boss_bar':
      case 'bossbar':
      case 'boss_bar_update': {
        const key = String(p.entityUUID ?? 'default')
        ;(this.keyed.bossBars[key] ??= []).push(packet)
        return true
      }
      case 'advancements': {
        this.keyed.advancements.push(packet)
        return true
      }
      case 'select_advancement_tab': {
        this.keyed.selectedAdvancementTab = packet
        return true
      }
      case 'set_title_text':
        this.keyed.title.text = packet
        this.keyed.titleReceivedMonoMs = packet.observedMonoMs
        return true
      case 'set_title_subtitle':
        this.keyed.title.subtitle = packet
        return true
      case 'set_title_time':
        this.keyed.title.times = packet
        return true
      case 'clear_titles':
        this.keyed.title = { clear: packet }
        return true
      case 'playerlist_header':
        this.keyed.playerListHeader = packet
        return true
      case 'map': {
        const key = String(p.itemDamage ?? '0')
        ;(this.keyed.maps[key] ??= []).push(packet)
        return true
      }
      case 'camera':
        this.keyed.camera = packet
        return true
      default:
        return false
    }
  }
}
