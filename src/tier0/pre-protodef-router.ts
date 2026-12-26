import { Transform, type TransformCallback } from 'node:stream'
import { PayloadBudgetError, SchemaMismatchError } from '../core/errors.js'
import { cloneExactView } from '../core/buffer-ownership.js'
import { readUnsignedVarInt } from '../core/varint.js'
import type { EpochId, Phase, ProtocolState, Seq } from '../core/types.js'
import { extractToClientPacketIdMap } from './schema-cache.js'

export interface RawFrameEvent {
  readonly epoch: EpochId
  readonly seq: Seq
  readonly phase: Phase
  readonly state: ProtocolState
  readonly numericId: number
  readonly name: string
  readonly idBytes: Uint8Array
  readonly payload: Uint8Array
  readonly fullBody: Uint8Array
  readonly bypassed: boolean
  readonly observedMonoMs: number
  readonly observedWallMs: number
}

export const DEFAULT_TIER0_CONTROL_WHITELIST: Readonly<Record<ProtocolState, ReadonlySet<string>>> = Object.freeze({
  handshaking: new Set(['set_protocol', 'legacy_server_list_ping']),
  status: new Set(['server_info', 'ping']),
  login: new Set([
    'disconnect',
    'encryption_begin',
    'success',
    'compress',
    'login_plugin_request',
    'cookie_request',
  ]),
  configuration: new Set([
    'cookie_request',
    'custom_payload',
    'disconnect',
    'finish_configuration',
    'keep_alive',
    'ping',
    'reset_chat',
    'resource_pack_send',
    'add_resource_pack',
    'remove_resource_pack',
    'store_cookie',
    'transfer',
    'feature_flags',
    'select_known_packs',
    'code_of_conduct',
    'server_links',
    'report_details',
  ]),
  play: new Set([
    'bundle_delimiter',
    'keep_alive',
    'ping',
    'position',
    'player_rotation',
    'login',
    'respawn',
    'update_health',
    'chunk_batch_start',
    'chunk_batch_finished',
    'start_configuration',
    'transfer',
    'cookie_request',
    'store_cookie',
    'add_resource_pack',
    'remove_resource_pack',
    'resource_pack_send',
    'kick_disconnect',
    'disconnect',
    'player_chat',
    'system_chat',
    'profileless_chat',
    'declare_commands',
    'open_window',
    'close_window',
    'window_items',
    'set_slot',
    'set_cursor_item',
    'set_player_inventory',
    'held_item_slot',
    'game_state_change',
    'custom_payload',
    'scoreboard_objective',
    'scoreboard_display_objective',
    'scoreboard_score',
    'reset_score',
    'teams',
    'scoreboard_team',
    'boss_bar',
    'bossbar',
    'playerlist_header',
    'set_title_text',
    'set_title_subtitle',
    'clear_titles',
    'action_bar',
    'trade_list',
    'craft_progress_bar',
    'open_sign_editor',
    'player_info',
    'player_info_update',
    'player_remove',
    'player_info_remove',
    'spawn_entity',
    'named_entity_spawn',
    'entity_destroy',
  ]),
})

export interface PreProtodefRouterOptions {
  readonly epoch: EpochId
  readonly version: string
  readonly initialState?: ProtocolState
  readonly controlWhitelist?: Readonly<Partial<Record<ProtocolState, ReadonlySet<string>>>>
  readonly maxFrameBytes?: number
  readonly unknownPacketPolicy?: 'emit-raw' | 'error'
  readonly nextSeq?: () => Seq
  readonly onFrame?: (frame: RawFrameEvent) => void
}

const DEFAULT_MAX_FRAME_BYTES = 16 * 1024 * 1024 // 16 MiB decompressed frame safety cap

export class PreProtodefRouter extends Transform {
  readonly epoch: EpochId
  readonly version: string
  private currentState: ProtocolState
  private idMap: ReadonlyMap<number, string>
  private readonly whitelist: Record<ProtocolState, ReadonlySet<string>>
  private readonly maxFrameBytes: number
  private readonly unknownPacketPolicy: 'emit-raw' | 'error'
  private readonly nextSeqFn: () => Seq
  private readonly onFrame?: (frame: RawFrameEvent) => void
  private seqCounter = 0n

  bypassedCount = 0
  forwardedCount = 0

  constructor(options: PreProtodefRouterOptions) {
    super()
    this.epoch = options.epoch
    this.version = options.version
    this.currentState = options.initialState ?? 'handshaking'
    this.maxFrameBytes = options.maxFrameBytes ?? DEFAULT_MAX_FRAME_BYTES
    this.unknownPacketPolicy = options.unknownPacketPolicy ?? 'emit-raw'
    this.nextSeqFn = options.nextSeq ?? (() => (++this.seqCounter).toString())
    this.onFrame = options.onFrame
    this.whitelist = {
      handshaking: options.controlWhitelist?.handshaking ?? DEFAULT_TIER0_CONTROL_WHITELIST.handshaking,
      status: options.controlWhitelist?.status ?? DEFAULT_TIER0_CONTROL_WHITELIST.status,
      login: options.controlWhitelist?.login ?? DEFAULT_TIER0_CONTROL_WHITELIST.login,
      configuration: options.controlWhitelist?.configuration ?? DEFAULT_TIER0_CONTROL_WHITELIST.configuration,
      play: options.controlWhitelist?.play ?? DEFAULT_TIER0_CONTROL_WHITELIST.play,
    }
    this.idMap = extractToClientPacketIdMap(this.version, this.currentState)
  }

  get state(): ProtocolState {
    return this.currentState
  }

  setState(next: ProtocolState): void {
    this.currentState = next
    this.idMap = extractToClientPacketIdMap(this.version, next)
  }

  override _transform(chunk: Buffer, _encoding: BufferEncoding, callback: TransformCallback): void {
    try {
      if (chunk.byteLength > this.maxFrameBytes) {
        callback(
          new PayloadBudgetError(
            `Inbound frame size ${chunk.byteLength} exceeds maxFrameBytes ${this.maxFrameBytes}`,
            { epoch: this.epoch },
          ),
        )
        return
      }

      const { value: numericId, size: idSize } = readUnsignedVarInt(chunk, 0)
      const mappedName = this.idMap.get(numericId)

      if (!mappedName && this.unknownPacketPolicy === 'error') {
        callback(
          new SchemaMismatchError(
            `Unknown toClient packet ID 0x${numericId.toString(16)} in state=${this.currentState} version=${this.version}`,
            { epoch: this.epoch },
          ),
        )
        return
      }

      const name = mappedName ?? `unknown_0x${numericId.toString(16)}`
      const shouldForward = mappedName !== undefined && this.whitelist[this.currentState].has(mappedName)
      const seq = this.nextSeqFn()
      const observedMonoMs = performance.now()
      const observedWallMs = Date.now()

      // Clone exact bytes for journal/rawFrame isolation (never alias mutable/pooled buffers).
      const fullBody = cloneExactView(chunk)
      const idBytes = fullBody.subarray(0, idSize)
      const payload = fullBody.subarray(idSize)
      const phase: Phase =
        this.currentState === 'login' || this.currentState === 'configuration' || this.currentState === 'play'
          ? this.currentState
          : 'login'

      const frame: RawFrameEvent = {
        epoch: this.epoch,
        seq,
        phase,
        state: this.currentState,
        numericId,
        name,
        idBytes,
        payload,
        fullBody,
        bypassed: !shouldForward,
        observedMonoMs,
        observedWallMs,
      }

      if (this.onFrame) {
        this.onFrame(frame)
      }

      if (shouldForward) {
        this.forwardedCount++
        this.emit('controlFrame', frame)
        // Push an independent Buffer copy downstream so mutating parsers (e.g. entity_equipment) cannot mutate frame.fullBody
        this.push(Buffer.from(fullBody))
      } else {
        this.bypassedCount++
        this.emit('rawFrame', frame)
      }
      callback()
    } catch (err) {
      callback(err instanceof Error ? err : new Error(String(err)))
    }
  }
}
