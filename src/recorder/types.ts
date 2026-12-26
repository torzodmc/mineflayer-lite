import type { Bytes, DimensionKey, EntityId, EpochId, Phase, Seq, WindowId } from '../core/types.js'

export interface PacketRef {
  readonly epoch: EpochId
  readonly seq: Seq
  readonly observedMonoMs: number
  readonly observedWallMs: number
  readonly phase: Phase
  readonly name: string
  readonly numericId: number
  readonly idBytes: Bytes
  readonly payload: Bytes
  readonly params?: unknown
  readonly bundleDepth: number
}

export interface BlobRef {
  readonly codec: 'none' | 'gzip' | 'brotli'
  readonly segment: string
  readonly offset: string
  readonly compressedLength: string
  readonly uncompressedLength: string
  readonly sha256: string
}

export interface StoredPacket extends Omit<PacketRef, 'payload' | 'idBytes'> {
  readonly blob: BlobRef
  readonly idByteLength: number
}

export interface Completeness {
  configuration: boolean
  world: boolean
  entities: boolean
  inventory: boolean
  keyedServerState: boolean
  applicationTransients: boolean
  transientVisuals: boolean
  notes: string[]
}

export interface ConfigurationState {
  generation: number
  ordered: PacketRef[]
  playTags?: PacketRef
  featureFlags?: PacketRef
  knownPacks?: { request: PacketRef; responseName?: string; responsePacks: unknown }
  commandTree?: PacketRef
  recipeDeclaration?: PacketRef
  recipeJournal: PacketRef[]
  brand?: PacketRef
  opaqueChannels: PacketRef[]
  serverMetadata: Partial<Record<string, PacketRef>>
  resourcePacks: Record<string, PacketRef>
  cookies: Record<string, { value: Bytes; sourceSeq: Seq }>
  cookieJournal: PacketRef[]
  finishBarrier?: PacketRef
}

export interface Vec3State {
  x: number
  y: number
  z: number
}

export interface ResolvedLocalPose {
  position: Vec3State
  velocity: Vec3State
  yawRad: number
  pitchRad: number
  onGround: boolean
  teleportId?: number
  source?: PacketRef
  absolute: boolean
}

export interface MetadataEntry {
  key: number
  type: string | number
  value: unknown
}

export interface EquipmentEntry {
  slot: number
  item: unknown
}

export interface AttributeState {
  key: string
  value: number
  modifiers: unknown[]
}

export interface EffectState {
  effectId: number
  amplifier: number
  duration: number
  flags?: number
  sourceSeq: Seq
}

export interface SingletonState {
  values: Partial<Record<string, PacketRef>>
  gameEvents: Partial<Record<string, PacketRef>>
  worldBorder: Partial<Record<string, PacketRef>>
  localPose: ResolvedLocalPose
  selfMetadata: MetadataEntry[]
  selfEquipment: Record<string, EquipmentEntry>
  selfAttributes: Record<string, AttributeState>
  selfEffects: Record<string, EffectState>
  selfRelations: PacketRef[]
}

export interface ChunkColumnState {
  dimension: DimensionKey
  x: number
  z: number
  baseKind: 'map_chunk' | 'light-only'
  base?: PacketRef
  orderedDeltas: PacketRef[]
  syntheticDeltas?: PacketRef[]
  firstSeq: Seq
  lastSeq: Seq
  lastAccessSeq: Seq
  storedBytes: string
  complete: boolean
}

export interface ChunkStoreOptions {
  maxColumns: number
  maxUncompressedBytes: string
  maxCompressedBytes: string
  maxDeltasPerColumn: number
  pinLocalPlayerColumn: boolean
  persistence: 'memory' | 'append-only-file'
  compression: 'none' | 'gzip' | 'brotli'
  storageDir?: string
}

export interface ChunkStore {
  get(dimension: DimensionKey, x: number, z: number): Promise<ChunkColumnState | undefined>
  put(column: ChunkColumnState): Promise<void>
  delete(dimension: DimensionKey, x: number, z: number): Promise<void>
  resetDimension(dimension: DimensionKey): Promise<void>
  touch(dimension: DimensionKey, x: number, z: number, seq: Seq): Promise<void>
  listAll(): Promise<ChunkColumnState[]>
  evictToLimits(
    options: ChunkStoreOptions,
    pinnedCoord?: { dimension: DimensionKey; x: number; z: number },
  ): Promise<{ complete: boolean; evicted: number }>
}

export interface EntityPose {
  position: Vec3State
  velocity: Vec3State
  yawRad: number
  pitchRad: number
  headYawRad: number
  onGround: boolean
  absolute: boolean
  source?: PacketRef
}

export interface EntityState {
  id: EntityId
  incarnation: number
  kind: 'player' | 'non-player' | 'unknown'
  spawn: PacketRef
  pose: EntityPose
  metadata: Record<string, MetadataEntry>
  equipment: Record<string, EquipmentEntry>
  attributes: Record<string, AttributeState>
  effects: Record<string, EffectState>
  passengers?: PacketRef
  attach?: PacketRef
  projectilePower?: PacketRef
  rawFallback: PacketRef[]
  lastSeq: Seq
}

export interface PlayerInfoState {
  uuid: string
  addPlayer?: PacketRef
  actions: Partial<Record<string, PacketRef>>
  lastSeq: Seq
}

export interface ClickIntent {
  outboundOrdinal: Seq
  windowId: WindowId
  sentStateId: number
  slot: number
  mouseButton: number
  mode: number
  changedSlots?: unknown
  cursorItem?: unknown
}

export interface InteractionIntent {
  outboundOrdinal: Seq
  action: 'use_item' | 'block_place' | 'block_dig'
  sequence: number
  hand?: number
  location?: Vec3State
}

export interface WindowState {
  id: WindowId
  open?: PacketRef
  fullBase?: PacketRef
  orderedDeltas: PacketRef[]
  slots: Record<string, unknown>
  cursor: unknown
  stateId: number
  properties: Record<string, number>
  trades?: PacketRef
  active: boolean
  closeInitiator?: 'client' | 'server'
}

export interface InventoryState {
  playerWindow: WindowState
  activeWindow?: WindowState
  lastClosedWindow?: WindowState
  globalStateId: number
  useItemSequence: number
  effectiveSelectedSlot: number | null
  lastServerSelectedSlot: number | null
  pendingClicks: ClickIntent[]
  pendingInteractions: InteractionIntent[]
  cooldowns: Record<string, { ticks: number; sourceSeq: Seq }>
  predictionOverlay: PacketRef[]
}

export interface KeyedServerState {
  objectives: Record<string, PacketRef[]>
  scoreJournal: PacketRef[]
  displayObjectives: Record<string, PacketRef>
  teams: Record<string, PacketRef[]>
  bossBars: Record<string, PacketRef[]>
  advancements: PacketRef[]
  selectedAdvancementTab?: PacketRef
  title: Partial<Record<'text' | 'subtitle' | 'times' | 'clear', PacketRef>>
  titleReceivedMonoMs?: number
  playerListHeader?: PacketRef
  statistics?: PacketRef
  maps: Record<string, PacketRef[]>
  waypoints: Record<string, PacketRef>
  dialog?: PacketRef
  camera?: PacketRef
  combat: PacketRef[]
  chatJournal: PacketRef[]
}

export interface ChatProtocolState {
  authContextRef?: string
  session?: { uuid: string; index: number }
  lastChatSignature?: Bytes
  lastRejectedMessage?: unknown
  players: Record<
    string,
    {
      publicKeyDER: Bytes
      sessionUuid?: string
      lastSignature?: Bytes
      sessionIndex?: number | boolean
      hasChainIntegrity: boolean
    }
  >
  lastSeen: {
    kind: 'invalidation-20' | 'unique-sender-5'
    offset?: number
    pending: number
    entries: Array<Record<string, unknown> | null>
  }
  signatureCache: { capacity: 128; index: number; entries: Array<Bytes | undefined> }
  history: { capacity: 1024; entries: Array<Record<string, unknown>> }
  pendingPreview?: { id: number; message: string; options: Record<string, unknown> }
  lastPreviewRequestId: number
}

export interface ProtocolLocalState {
  chat: ChatProtocolState
  bundleParserEnabled: boolean
  chunkBatch: { weightedAverage: number; oldSampleWeight: number; startMonoMs?: number }
  firework: { durationTicks: number; knownEntityIds: number[] }
  pendingRespawnMove?: { dueMonoMs: number; pose: ResolvedLocalPose }
  physics?: { lastSentMonoMs: number; deadTicks: number }
  nextQuickBarSlot?: number
}

export interface ResetMarker {
  seq: Seq
  kind:
    | 'connection'
    | 'start-configuration'
    | 'finish-configuration'
    | 'play-login'
    | 'respawn'
    | 'transfer'
    | 'death'
    | 'end'
  connectionEpoch: EpochId
  configurationGeneration: number
  playGeneration: number
  dimensionGeneration: number
  packet?: PacketRef
}

export interface ReplaySnapshotBase {
  formatVersion: 1
  mineflayerVersion: '4.39.0'
  protocolLibraryVersion: '1.68.0'
  minecraftDataVersion: '3.119.0'
  minecraftVersion: string
  protocolVersion: number
  schemaPath: string
  registryDigest?: string
  connectionEpoch: EpochId
  boundarySeq: Seq
  phase: Phase
  playGeneration: number
  dimensionGeneration: number
  configuration: ConfigurationState
  loginSuccess?: PacketRef
  login?: PacketRef
  clientOptions: {
    username: string
    settings: Record<string, unknown>
    physicsEnabled: boolean
    respawn: boolean
  }
}

export interface ReplaySnapshot extends ReplaySnapshotBase {
  applicationTransientState?: Record<string, unknown>
  protocolLocal: ProtocolLocalState
  respawnJournal: PacketRef[]
  singletons: SingletonState
  worldCrossDeltas: PacketRef[]
  chunks: ChunkStore
  entities: Record<string, EntityState>
  players: Record<string, PlayerInfoState>
  inventory: InventoryState
  keyed: KeyedServerState
  resets: ResetMarker[]
  completeness: Completeness
  liveTail: PacketRef[]
}

export interface ReplayManifest {
  readonly snapshot: Record<string, unknown>
  readonly columns: Record<string, unknown>[]
  readonly liveTail: StoredPacket[]
  readonly manifestSha256: string
}
