import mc from 'minecraft-protocol'
import minecraftData from 'minecraft-data'
import { buildValidMapChunkParams, buildPositionParams, buildEmptySlot } from './goldens.js'

export interface RecordedServerPacket {
  readonly direction: 's2c' | 'c2s'
  readonly state: string
  readonly name: string
  readonly params: Record<string, unknown>
  readonly raw: Buffer
  readonly timestampMs: number
}

export interface LoopbackServerOptions {
  readonly version: string
  readonly compressionThreshold?: number
  readonly holdConfigurationFinish?: boolean
  readonly fixedUuidPrefix?: string
}

export class LoopbackMcServer {
  readonly version: string
  readonly server: mc.Server
  private port = 0
  private readonly clients = new Map<string, mc.ServerClient>()
  private readonly log: RecordedServerPacket[] = []
  private readonly holdConfig: boolean
  private configGateResolvers = new Map<string, () => void>()
  private joinCounter = 0
  private readonly listeningPromise: Promise<void>

  constructor(options: LoopbackServerOptions) {
    this.version = options.version
    this.holdConfig = options.holdConfigurationFinish ?? false
    const prefix = options.fixedUuidPrefix ?? '00000000-0000-3000-8000-'

    this.server = mc.createServer({
      'online-mode': false,
      host: '127.0.0.1',
      port: 0,
      version: options.version,
      keepAlive: false,
      hideErrors: true,
      errorHandler: (client: mc.Client) => {
        ;(client as unknown as { socket?: { destroy(): void } }).socket?.destroy()
      },
      compressionThreshold: options.compressionThreshold ?? 256,
      beforeLogin: (client) => {
        const idx = (++this.joinCounter).toString(16).padStart(12, '0')
        client.uuid = `${prefix}${idx}`
        this.instrumentClient(client as unknown as mc.ServerClient)
      },
    } as mc.ServerOptions)

    this.listeningPromise = new Promise<void>((resolve) => {
      this.server.once('listening', resolve)
    })

    ;(this.server as unknown as NodeJS.EventEmitter).on('connection', (client: mc.ServerClient) => {
      // Support 1.20.5+ transfer handshake intent 3 (stock NMP server handshake.js only checks nextState === 2!)
      client.once('set_protocol', (p: { nextState?: number }) => {
        if (p?.nextState === 3) {
          client.state = mc.states.LOGIN
        }
      })
    })

    this.server.on('playerJoin', (client) => {
      this.clients.set(client.username, client)
    })
  }

  private instrumentClient(client: mc.ServerClient): void {
    client.on('packet', (params: Record<string, unknown>, meta: { name: string; state: string }, buffer: Buffer) => {
      this.log.push({
        direction: 'c2s',
        state: meta.state,
        name: meta.name,
        params,
        raw: Buffer.from(buffer),
        timestampMs: performance.now(),
      })
    })
    const origWrite = client.write.bind(client)
    client.write = ((name: string, params: Record<string, unknown>) => {
      if (this.holdConfig && name === 'finish_configuration') {
        void new Promise<void>((resolve) => {
          this.configGateResolvers.set(client.username, () => {
            origWrite(name, params)
            resolve()
          })
        })
        return
      }
      this.log.push({
        direction: 's2c',
        state: client.state,
        name,
        params,
        raw: Buffer.alloc(0),
        timestampMs: performance.now(),
      })
      origWrite(name, params)
    }) as typeof client.write
  }

  async start(): Promise<number> {
    await this.listeningPromise
    const sockServer = (this.server as unknown as { socketServer: { address(): { port: number } } }).socketServer
    this.port = sockServer.address().port
    return this.port
  }

  get listenPort(): number {
    return this.port
  }

  getClient(username: string): mc.ServerClient | undefined {
    return this.clients.get(username)
  }

  getAllClients(): mc.ServerClient[] {
    return Array.from(this.clients.values())
  }

  releaseConfigurationFinish(username: string): void {
    const fn = this.configGateResolvers.get(username)
    if (fn) {
      this.configGateResolvers.delete(username)
      fn()
    }
  }

  sendStandardSpawn(
    client: mc.ServerClient,
    opts: {
      chunkRadius?: number
      x?: number
      y?: number
      z?: number
      health?: number
      wallAt?: { x: number; y: number; z: number }[]
      skipChunks?: Array<{ x: number; z: number }>
    } = {},
  ): void {
    const mcData = minecraftData(this.version)
    client.write('login', mcData.loginPacket)
    const r = opts.chunkRadius ?? 1
    const skip = new Set((opts.skipChunks ?? []).map((c) => `${c.x},${c.z}`))
    client.write('chunk_batch_start', {})
    let sentChunks = 0
    for (let cx = -r; cx <= r; cx++) {
      for (let cz = -r; cz <= r; cz++) {
        if (skip.has(`${cx},${cz}`)) continue
        const chunkWall = (opts.wallAt ?? []).filter((p) => Math.floor(p.x / 16) === cx && Math.floor(p.z / 16) === cz)
        client.write('map_chunk', buildValidMapChunkParams(this.version, cx, cz, { wallAt: chunkWall }))
        sentChunks++
      }
    }
    client.write('chunk_batch_finished', { batchSize: sentChunks })
    client.write(
      'position',
      buildPositionParams(this.version, { x: opts.x ?? 8, y: opts.y ?? 64, z: opts.z ?? 8, teleportId: 1 }),
    )
    const empty = buildEmptySlot(this.version)
    client.write('window_items', {
      windowId: 0,
      stateId: 1,
      items: Array.from({ length: 46 }, () => empty),
      carriedItem: empty,
    })
    client.write('update_health', { health: opts.health ?? 20, food: 20, foodSaturation: 5 })
  }

  async triggerReconfiguration(client: mc.ServerClient): Promise<void> {
    const ackPromise = new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Timed out waiting for configuration_acknowledged')), 5000)
      client.once('configuration_acknowledged', () => {
        clearTimeout(t)
        // Switch server deserializer SYNCHRONOUSLY before client's immediate CONFIGURATION settings arrive
        client.state = mc.states.CONFIGURATION
        resolve()
      })
    })
    client.write('start_configuration', {})
    await ackPromise
    const finishAck = new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Timed out waiting for finish_configuration ack')), 5000)
      client.once('finish_configuration', () => {
        clearTimeout(t)
        client.state = mc.states.PLAY
        resolve()
      })
    })
    client.write('finish_configuration', {})
    await finishAck
  }

  getServerbound(name?: string): RecordedServerPacket[] {
    return this.log.filter((r) => r.direction === 'c2s' && (!name || r.name === name))
  }

  getClientbound(name?: string): RecordedServerPacket[] {
    return this.log.filter((r) => r.direction === 's2c' && (!name || r.name === name))
  }

  async close(): Promise<void> {
    const rawClients = Object.values((this.server as unknown as { clients?: Record<string, { socket?: { destroy(): void }; closeTimer?: NodeJS.Timeout }> }).clients ?? {})
    for (const c of rawClients) {
      if (c.closeTimer) clearTimeout(c.closeTimer)
      c.socket?.destroy()
    }
    for (const c of this.clients.values()) {
      ;(c as unknown as { socket?: { destroy(): void } }).socket?.destroy()
    }
    this.clients.clear()
    await new Promise<void>((resolve) => {
      const sockServer = (this.server as unknown as { socketServer?: { close(cb: () => void): void } }).socketServer
      if (!sockServer) {
        resolve()
        return
      }
      sockServer.close(() => resolve())
    })
  }
}
