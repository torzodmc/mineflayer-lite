import { EventEmitter } from 'node:events'
import mc from 'minecraft-protocol'
import minecraftData from 'minecraft-data'
import { ProtoDef } from 'protodef'
import { cloneExactView } from '../core/buffer-ownership.js'
import type { EpochId, ProtocolState, Seq } from '../core/types.js'

export interface VirtualOutboundWrite {
  readonly wseq: bigint
  readonly name: string
  readonly state: ProtocolState
  readonly rawBody: Uint8Array
  readonly afterIn: Seq
  readonly recoverySummary?: Readonly<Record<string, unknown>>
}

export interface VirtualNmpClientOptions {
  readonly epoch: EpochId
  readonly generation: bigint
  readonly version: string
  readonly protocolVersion: number
  readonly username: string
  readonly uuid: string
  readonly initialState?: ProtocolState
  readonly onOutboundWrite: (write: VirtualOutboundWrite) => void
  readonly onChatRpc: (message: string, afterIn: Seq) => void
}

interface ParsedPacket {
  readonly name: string
  readonly params: Record<string, unknown>
  readonly meta: { name: string; state: ProtocolState; size: number }
  readonly raw: Buffer
}

const CHANNEL_SEPARATOR = '\u0000'

/**
 * Full 219-site Mineflayer `bot._client` contract (`research/02 §5`, `research/04 §10.1`)
 * executing inside the isolated Option A* Tier 2 Worker.
 *
 * - Owns zero real sockets, zero encryption, zero compression, zero physical disconnect.
 * - Deserializes raw packet bodies once inside the Worker with exact NMP 32-entry bundle queue parity.
 * - Emits `packet -> <name>` synchronously on `deliverPacketBody`, and defers `raw.<name> -> raw`
 *   until `finishPacket(seq)` so `STATE` transitions fire at the exact protocol boundary.
 * - Suppresses all outbound writes (`write`, `writeRaw`, `writeChannel`, `chat`) while muted during replay.
 */
export class VirtualNmpClient extends EventEmitter {
  readonly epoch: EpochId
  readonly generation: bigint
  readonly version: string
  readonly protocolVersion: number
  readonly username: string
  readonly uuid: string
  readonly customPackets: Record<string, unknown> = {}
  readonly wait_connect = false
  readonly isServer = false
  readonly serverFeatures: Record<string, unknown> = {}

  latency = 0
  profile: { id: string; name: string; properties: unknown[] }
  ended = false
  session: undefined = undefined
  _hasBundlePacket: boolean
  _mcBundle: ParsedPacket[] = []
  _supportFeature: (feature: string) => boolean

  private protocolState: ProtocolState
  private deserializer!: { parsePacketBuffer(buf: Buffer): { data: { name: string; params: Record<string, unknown> }; metadata: { size: number } } }
  private serializer!: { createPacketBuffer(packet: { name: string; params: unknown }): Buffer }

  private muted = true
  private wseq = 0n
  private mutedWatermark = 0n
  private lastInSeq: Seq = '0'
  private readonly deferredRaw = new Map<Seq, ParsedPacket[]>()

  private readonly channelProto: ProtoDef
  private readonly channels = new Set<string>()
  private readonly registeredChannels = new Set<string>()
  private readonly onOutboundWrite: (write: VirtualOutboundWrite) => void
  private readonly onChatRpc: (message: string, afterIn: Seq) => void

  constructor(options: VirtualNmpClientOptions) {
    super()
    this.setMaxListeners(0)
    this.epoch = options.epoch
    this.generation = options.generation
    this.version = options.version
    this.protocolVersion = options.protocolVersion
    this.username = options.username
    this.uuid = options.uuid
    this.profile = { id: options.uuid.replace(/-/g, ''), name: options.username, properties: [] }
    this.onOutboundWrite = options.onOutboundWrite
    this.onChatRpc = options.onChatRpc

    const mcData = minecraftData(options.version)
    this._supportFeature = (feature: string) =>
      Boolean(mcData.supportFeature(feature as Parameters<typeof mcData.supportFeature>[0]))
    this._hasBundlePacket = mcData.supportFeature('hasBundlePacket')
    this.channelProto = new ProtoDef(false)
    this.channelProto.addTypes(mcData.protocol.types as Parameters<ProtoDef['addTypes']>[0])
    this.protocolState = options.initialState ?? 'play'
    this.rebuildTransforms(this.protocolState)

    // Decode inbound custom_payload into registered channel events (like NMP client/pluginChannels.js)
    this.on('custom_payload', (packet: { channel?: string; data?: Buffer }) => {
      if (!packet || typeof packet.channel !== 'string' || !Buffer.isBuffer(packet.data)) return
      if (!this.channels.has(packet.channel)) return
      try {
        const parsed = this.channelProto.parsePacketBuffer(packet.channel, packet.data)
        this.emit(packet.channel, parsed.data)
      } catch {
        // Ignore malformed plugin channel payloads on virtual client
      }
    })
  }

  get state(): ProtocolState {
    return this.protocolState
  }

  set state(_ignored: ProtocolState) {
    // External plugins must NOT silently desync VirtualNmpClient state; state transitions are driven
    // exclusively by Tier 0 `STATE` records via applyStateRecord().
  }

  get isMuted(): boolean {
    return this.muted
  }

  setMuted(muted: boolean): void {
    this.muted = muted
  }

  getMutedWatermark(): bigint {
    return this.mutedWatermark
  }

  getLastWseq(): bigint {
    return this.wseq
  }

  getLastInSeq(): Seq {
    return this.lastInSeq
  }

  /**
   * Transitions the worker-local serializer/deserializer strictly on Tier 0 `STATE` records.
   */
  applyStateRecord(from: ProtocolState | undefined, to: ProtocolState): void {
    const oldState = from ?? this.protocolState
    this.protocolState = to
    this._mcBundle = []
    this.rebuildTransforms(to)
    this.emit('state', to, oldState)
  }

  /**
   * Deserializes and delivers an inbound packet body (`idBytes + payload`).
   * Emits `packet -> <name>` now and defers `raw.<name> -> raw` until `finishPacket(seq)`.
   */
  deliverPacketBody(seq: Seq, packetState: ProtocolState, rawBody: Uint8Array): { name: string; params: Record<string, unknown> } {
    this.lastInSeq = seq
    if (packetState !== this.protocolState) {
      this.applyStateRecord(this.protocolState, packetState)
    }
    const buf = Buffer.from(rawBody.buffer, rawBody.byteOffset, rawBody.byteLength)
    const parsed = this.deserializer.parsePacketBuffer(buf)
    const name = parsed.data.name
    const params = parsed.data.params ?? {}
    const entry: ParsedPacket = {
      name,
      params,
      meta: { name, state: this.protocolState, size: buf.length },
      raw: buf,
    }

    const emitPrimary = (pkt: ParsedPacket) => {
      this.emit('packet', pkt.params, pkt.meta, pkt.raw, pkt.raw)
      this.emit(pkt.name, pkt.params, pkt.meta)
    }

    if (this._hasBundlePacket && name === 'bundle_delimiter') {
      if (this._mcBundle.length > 0) {
        const flushed = [...this._mcBundle, entry]
        this._mcBundle = []
        for (const pkt of flushed) emitPrimary(pkt)
        this.deferredRaw.set(seq, flushed)
      } else {
        this._mcBundle.push(entry)
        this.deferredRaw.set(seq, [])
      }
      return { name, params }
    }

    if (this._mcBundle.length > 0) {
      this._mcBundle.push(entry)
      if (this._mcBundle.length > 32) {
        // Exact NMP src/client.js:L97-L103 32-entry overflow parity
        const flushed = [...this._mcBundle]
        this._mcBundle = []
        this._hasBundlePacket = false
        for (const pkt of flushed) emitPrimary(pkt)
        this.deferredRaw.set(seq, flushed)
      } else {
        this.deferredRaw.set(seq, [])
      }
      return { name, params }
    }

    emitPrimary(entry)
    this.deferredRaw.set(seq, [entry])
    return { name, params }
  }

  /**
   * Flushes deferred `raw.<name>` and `raw` listeners after any interleaved `STATE` record.
   */
  finishPacket(seq: Seq): void {
    const entries = this.deferredRaw.get(seq)
    if (!entries) return
    this.deferredRaw.delete(seq)
    for (const pkt of entries) {
      this.emit(`raw.${pkt.name}`, pkt.raw, pkt.meta)
      this.emit('raw', pkt.raw, pkt.meta)
    }
  }

  deliverLifecycle(event: 'connect' | 'playerJoin' | 'end', reason?: string): void {
    if (event === 'end') {
      this.end(reason)
      return
    }
    this.emit(event)
  }

  write(name: string, params: unknown = {}): void {
    if (this.ended) return
    this.wseq++
    if (this.muted) {
      this.mutedWatermark = this.wseq
      return
    }
    const rawBuf = this.serializer.createPacketBuffer({ name, params })
    const summary = this.extractRecoverySummary(name, params)
    this.onOutboundWrite({
      wseq: this.wseq,
      name,
      state: this.protocolState,
      rawBody: cloneExactView(rawBuf),
      afterIn: this.lastInSeq,
      recoverySummary: summary,
    })
  }

  writeRaw(body: Buffer | Uint8Array): void {
    if (this.ended) return
    this.wseq++
    if (this.muted) {
      this.mutedWatermark = this.wseq
      return
    }
    this.onOutboundWrite({
      wseq: this.wseq,
      name: '__raw__',
      state: this.protocolState,
      rawBody: cloneExactView(body),
      afterIn: this.lastInSeq,
    })
  }

  registerChannel(name: string, typeDefinition: unknown, custom = false): void {
    if (typeDefinition) {
      this.channelProto.addType(name, typeDefinition as Parameters<ProtoDef['addType']>[1])
    }
    this.channels.add(name)
    if (!custom && !this.registeredChannels.has(name)) {
      this.registeredChannels.add(name)
      if (!this.muted && this.protocolState === 'play') {
        const channelName = this._supportFeature('channelsHaveNamespace') ? 'minecraft:register' : 'REGISTER'
        this.write('custom_payload', {
          channel: channelName,
          data: Buffer.from(name + CHANNEL_SEPARATOR, 'utf8'),
        })
      }
    }
  }

  unregisterChannel(name: string, custom = false): void {
    this.channels.delete(name)
    if (!custom && this.registeredChannels.has(name)) {
      this.registeredChannels.delete(name)
      if (!this.muted && this.protocolState === 'play') {
        const channelName = this._supportFeature('channelsHaveNamespace') ? 'minecraft:unregister' : 'UNREGISTER'
        this.write('custom_payload', {
          channel: channelName,
          data: Buffer.from(name + CHANNEL_SEPARATOR, 'utf8'),
        })
      }
    }
  }

  writeChannel(channel: string, params: unknown): void {
    if (!this.channels.has(channel)) {
      throw new Error(`Channel '${channel}' is not registered on VirtualNmpClient`)
    }
    const payload = this.channelProto.createPacketBuffer(channel, params)
    this.write('custom_payload', { channel, data: payload })
  }

  /**
   * Delegates chat strictly to Tier 0's singular ChatService over `CHAT_RPC` (never creates a second signing chain).
   */
  chat(message: string): void {
    if (this.ended) return
    this.wseq++
    if (this.muted) {
      this.mutedWatermark = this.wseq
      return
    }
    this.onChatRpc(message, this.lastInSeq)
  }

  /**
   * Worker-local shutdown ONLY — stops Mineflayer's physics interval and timers without touching the physical socket.
   */
  end(reason = 'dehydrate'): void {
    if (this.ended) return
    this.ended = true
    this.muted = true
    this.emit('end', reason)
  }

  private rebuildTransforms(state: ProtocolState): void {
    this.deserializer = mc.createDeserializer({
      state: state as mc.States,
      isServer: false,
      version: this.version,
      customPackets: {},
    }) as unknown as typeof this.deserializer
    this.serializer = mc.createSerializer({
      state: state as mc.States,
      isServer: false,
      version: this.version,
      customPackets: {},
    }) as unknown as typeof this.serializer
  }

  private extractRecoverySummary(name: string, params: unknown): Readonly<Record<string, unknown>> | undefined {
    if (typeof params !== 'object' || params === null) return undefined
    const p = params as Record<string, unknown>
    if (name === 'window_click') {
      return { windowId: p.windowId, stateId: p.stateId, slot: p.slot, mode: p.mode }
    }
    if (name === 'close_window') {
      return { windowId: p.windowId }
    }
    if (name === 'held_item_slot') {
      return { slotId: p.slotId }
    }
    if (name === 'position_look' || name === 'position') {
      return { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch }
    }
    if (name === 'use_item' || name === 'block_place') {
      return { sequence: p.sequence }
    }
    return undefined
  }
}
