import mc from 'minecraft-protocol'
import type { Writable } from 'node:stream'
import type { EpochId, ProtocolState, Seq } from '../core/types.js'
import { PreProtodefRouter, type RawFrameEvent } from './pre-protodef-router.js'
import {
  assertSchemaCacheIsolation,
  computeSchemaIdentity,
  type SchemaIdentity,
} from './schema-cache.js'

export type Tier0Record =
  | { readonly kind: 'PACKET'; readonly frame: RawFrameEvent; readonly params?: unknown }
  | { readonly kind: 'STATE'; readonly epoch: EpochId; readonly seq: Seq; readonly from: ProtocolState | undefined; readonly to: ProtocolState }
  | { readonly kind: 'LIFECYCLE'; readonly epoch: EpochId; readonly seq: Seq; readonly event: 'connect' | 'playerJoin' | 'end'; readonly reason?: string }
  | { readonly kind: 'PACKET_END'; readonly epoch: EpochId; readonly seq: Seq; readonly name: string }

export interface LiteNmpClientConfig {
  readonly epoch: EpochId
  readonly controlWhitelist?: Readonly<Partial<Record<ProtocolState, ReadonlySet<string>>>>
  readonly maxFrameBytes?: number
  readonly unknownPacketPolicy?: 'emit-raw' | 'error'
}

// Internal NMP Client shape accessed by our pinned subclass against minecraft-protocol@1.68.0
interface NmpClientInternals {
  protocolState: ProtocolState
  serializer: Writable & { unpipe(dest?: unknown): void; removeAllListeners(): void; pipe<T>(dest: T): T; writable: boolean; end(): void }
  deserializer: NodeJS.ReadWriteStream & { removeAllListeners(): void; on(e: string, fn: (...a: unknown[]) => void): unknown }
  splitter: NodeJS.ReadWriteStream & { unpipe(dest?: unknown): void; pipe<T>(dest: T): T; recognizeLegacyPing: boolean }
  framer: NodeJS.ReadWriteStream & { unpipe(dest?: unknown): void; pipe<T>(dest: T): T; writable: boolean; write(b: Buffer): boolean }
  compressor: (NodeJS.ReadWriteStream & { threshold: number; writable: boolean; write(b: Buffer): boolean; unpipe(dest?: unknown): void; pipe<T>(dest: T): T }) | null
  decompressor: (NodeJS.ReadWriteStream & { threshold: number; unpipe(dest?: unknown): void; pipe<T>(dest: T): T }) | null
  setSerializer(state: ProtocolState): void
  setCompressionThreshold(threshold: number): void
  writeRaw(buffer: Buffer): void
}

const BaseClient = mc.Client as unknown as {
  new (isServer: boolean, version: string, customPackets?: unknown, hideErrors?: boolean): Omit<mc.Client, 'state'> & NmpClientInternals
  prototype: Omit<mc.Client, 'state'> & NmpClientInternals
}

const baseStateDescriptor = Object.getOwnPropertyDescriptor(mc.Client.prototype, 'state')

export interface LiteNmpClientInstance extends Omit<mc.Client, 'state' | 'on' | 'once' | 'removeListener'> {
  readonly physicalEpoch: EpochId
  readonly schemaIdentity: SchemaIdentity
  readonly router: PreProtodefRouter
  state: ProtocolState
  readonly currentSeq: Seq
  nextRecordSeq(): Seq
  writeRawBody(body: Uint8Array): void
  on(event: string | symbol, listener: (...args: any[]) => void): this
  once(event: string | symbol, listener: (...args: any[]) => void): this
  removeListener(event: string | symbol, listener: (...args: any[]) => void): this
}

export type LiteNmpClientConstructor = new (
  isServer: boolean,
  version: string,
  customPackets?: unknown,
  hideErrors?: boolean,
) => LiteNmpClientInstance

/**
 * Factory creating a pinned LiteNmpClient constructor bound to a specific epoch & router configuration,
 * suitable for passing as `options.Client` into `minecraft-protocol`'s `createClient()`.
 */
export function createLiteNmpClientClass(config: LiteNmpClientConfig): LiteNmpClientConstructor {
  return class LiteNmpClient extends BaseClient {
    readonly physicalEpoch: EpochId = config.epoch
    readonly schemaIdentity: SchemaIdentity
    readonly router: PreProtodefRouter
    private seqCounter = 0n
    private pendingControlFrames: RawFrameEvent[] = []
    private routerBound = false

    constructor(isServer: boolean, version: string, customPackets?: unknown, hideErrors = false) {
      // Base constructor sets `this.state = states.HANDSHAKING` before subclass fields exist.
      super(isServer, version, customPackets, hideErrors)

      this.schemaIdentity = computeSchemaIdentity(version, customPackets)
      assertSchemaCacheIsolation(this.schemaIdentity)

      this.router = new PreProtodefRouter({
        epoch: config.epoch,
        version,
        initialState: (this.protocolState ?? 'handshaking') as ProtocolState,
        controlWhitelist: config.controlWhitelist,
        maxFrameBytes: config.maxFrameBytes,
        unknownPacketPolicy: config.unknownPacketPolicy,
        nextSeq: () => this.nextRecordSeq(),
      })

      this.router.on('error', (err: Error) => {
        this.emit('error', err)
      })

      this.router.on('controlFrame', (frame: RawFrameEvent) => {
        this.pendingControlFrames.push(frame)
      })

      this.router.on('rawFrame', (frame: RawFrameEvent) => {
        this.emit('rawFrame', frame)
        this.emit('tier0:record', { kind: 'PACKET', frame } satisfies Tier0Record)
        this.emit('tier0:record', {
          kind: 'PACKET_END',
          epoch: this.physicalEpoch,
          seq: frame.seq,
          name: frame.name,
        } satisfies Tier0Record)
      })

      // Rewire initial HANDSHAKING pipeline: splitter -> router -> deserializer
      this.rewireInboundThroughRouter()
      this.attachControlRecordHooks()

      this.on('connect', () => {
        this.emit('tier0:record', {
          kind: 'LIFECYCLE',
          epoch: this.physicalEpoch,
          seq: this.nextRecordSeq(),
          event: 'connect',
        } satisfies Tier0Record)
      })

      this.on('end', (reason?: string) => {
        this.emit('tier0:record', {
          kind: 'LIFECYCLE',
          epoch: this.physicalEpoch,
          seq: this.nextRecordSeq(),
          event: 'end',
          reason: typeof reason === 'string' ? reason : undefined,
        } satisfies Tier0Record)
      })
    }

    nextRecordSeq(): Seq {
      return (++this.seqCounter).toString()
    }

    get currentSeq(): Seq {
      return this.seqCounter.toString()
    }

    private getInboundSource() {
      return this.decompressor ?? this.splitter
    }

    private rewireInboundThroughRouter(): void {
      if (!this.router || !this.deserializer) return
      const source = this.getInboundSource()
      // Detach direct source -> deserializer pipe installed by BaseClient
      source.unpipe(this.deserializer)
      this.router.unpipe()
      if (!this.routerBound) {
        source.pipe(this.router)
        this.routerBound = true
      }
      this.router.pipe(this.deserializer)
    }

    private attachControlRecordHooks(): void {
      // BaseClient emits: 'packet' -> '<name>' -> 'raw.<name>' -> 'raw'.
      // Hook 'packet' to emit PACKET record with parsed params, and 'raw' to emit PACKET_END after all listeners finish.
      // Because BaseClient replaces deserializer on every state change, we attach once on `this` in constructor.
      this.prependListener('packet', (params: unknown, metadata: { name?: string }) => {
        const frame = this.pendingControlFrames[0]
        if (frame && (!metadata?.name || frame.name === metadata.name)) {
          this.emit('tier0:record', { kind: 'PACKET', frame, params } satisfies Tier0Record)
        }
      })
      this.on('raw', (_buffer: Buffer, metadata: { name?: string }) => {
        const frame = this.pendingControlFrames.shift()
        if (frame) {
          this.emit('tier0:record', {
            kind: 'PACKET_END',
            epoch: this.physicalEpoch,
            seq: frame.seq,
            name: metadata?.name ?? frame.name,
          } satisfies Tier0Record)
        }
      })
    }

    get state(): ProtocolState {
      return this.protocolState
    }

    set state(newProperty: ProtocolState) {
      const oldProperty = this.protocolState
      if (!this.router) {
        // Still inside BaseClient super() constructor
        baseStateDescriptor?.set?.call(this, newProperty)
        return
      }

      // Unpipe router -> old deserializer before BaseClient swaps serializers
      this.router.unpipe(this.deserializer)
      const source = this.getInboundSource()
      source.unpipe(this.router)
      this.routerBound = false

      // Update router state mapping before any new packets enter
      this.router.setState(newProperty)

      // Perform BaseClient serializer swap without emitting 'state' prematurely
      this.protocolState = newProperty
      if (this.serializer) {
        if (!this.compressor) {
          this.serializer.unpipe()
        } else {
          this.serializer.unpipe(this.compressor)
        }
        this.serializer.removeAllListeners()
        this.deserializer.removeAllListeners()
      }
      this.setSerializer(newProperty)

      if (!this.compressor) {
        this.serializer.pipe(this.framer)
      } else {
        this.serializer.pipe(this.compressor)
      }

      this.rewireInboundThroughRouter()

      // Record STATE transition at exact journal boundary (may occur between PACKET and PACKET_END)
      this.emit('tier0:record', {
        kind: 'STATE',
        epoch: this.physicalEpoch,
        seq: this.nextRecordSeq(),
        from: oldProperty,
        to: newProperty,
      } satisfies Tier0Record)

      this.emit('state', newProperty, oldProperty)
    }

    override setCompressionThreshold(threshold: number): void {
      if (!this.router) {
        super.setCompressionThreshold(threshold)
        return
      }
      const hadCompressor = this.compressor !== null
      if (!hadCompressor) {
        // Detach splitter -> router before BaseClient installs decompressor
        this.splitter.unpipe(this.router)
        this.router.unpipe(this.deserializer)
        this.routerBound = false
      }
      super.setCompressionThreshold(threshold)
      if (!hadCompressor && this.decompressor) {
        // BaseClient piped splitter -> decompressor -> deserializer; insert router before deserializer
        this.decompressor.unpipe(this.deserializer)
        this.decompressor.pipe(this.router)
        this.routerBound = true
        this.router.pipe(this.deserializer)
      }
    }

    /**
     * Submits a raw packet body (packet ID + params, NO outer length/compression framing)
     * directly to NMP's real writeRaw, which applies current compression, framing, and encryption once.
     */
    writeRawBody(body: Uint8Array): void {
      const buf = Buffer.isBuffer(body) ? body : Buffer.from(body.buffer, body.byteOffset, body.byteLength)
      this.writeRaw(buf)
    }
  } as unknown as LiteNmpClientConstructor
}
