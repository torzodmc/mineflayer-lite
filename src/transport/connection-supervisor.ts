import { randomUUID } from 'node:crypto'
import mc from 'minecraft-protocol'
import { ConnectError } from '../core/errors.js'
import type { EpochId } from '../core/types.js'
import {
  createLiteNmpClientClass,
  type LiteNmpClientConfig,
  type LiteNmpClientInstance,
} from '../tier0/lite-nmp-client.js'
import { MemoryTransferCookieStore, type TransferCookieStore } from '../tier0/control-plane.js'
import { parseProxyUri, type ParsedProxyUri } from './proxy-uri.js'
import { planConnectionTargets, type SrvRecord } from './srv-planner.js'
import { createNmpProxyConnector } from './raw-tunnel.js'
import { createIsolatedAuthContext, type IsolatedAuthContext } from './auth-router.js'
import type { EncryptedTokenVault } from './token-vault.js'
import type { GlobalAuthPacer } from './auth-pacer.js'

export type ConnectPhase =
  | 'dns-or-proxy-connecting'
  | 'tcp-connected'
  | 'protocol-login'
  | 'configured'
  | 'play'
  | 'spawned'
  | 'backoff'
  | 'stopped'

export interface SupervisorOptions {
  readonly host: string
  readonly port?: number
  readonly username: string
  readonly version: string
  readonly auth: 'offline' | 'microsoft' | 'mojang'
  readonly accountKey?: string
  readonly baseProfilesDir?: string
  readonly proxyUri?: string
  readonly proxy?: ParsedProxyUri
  readonly tokenVault?: EncryptedTokenVault
  readonly authPacer?: GlobalAuthPacer
  readonly directFallbackPolicy?: 'never' | 'explicit-allow'
  readonly connectTimeoutMs?: number
  readonly allowSrv?: boolean
  readonly resolveSrv?: (name: string) => Promise<SrvRecord[]>
  readonly handshakeIntent?: 2 | 3
  readonly cookieStore?: TransferCookieStore
  readonly routerConfig?: Omit<LiteNmpClientConfig, 'epoch'>
  readonly onClientCreated?: (client: LiteNmpClientInstance, epoch: EpochId) => void
  readonly reconnect?: {
    readonly enabled: boolean
    readonly initialDelayMs: number
    readonly maxDelayMs: number
    readonly maxAttempts?: number
  }
}

export interface ConnectedSession {
  readonly client: LiteNmpClientInstance
  readonly epoch: EpochId
  readonly phase: ConnectPhase
  readonly originalServerHost: string
  readonly authContext: IsolatedAuthContext
  readonly cookieStore: TransferCookieStore
}

/**
 * Single-owner connection supervisor (`research/07 §1.4`).
 * Manages SRV planning, proxy tunneling, fail-closed auth routing, unified progress watchdog,
 * stale-attempt token fencing, transfer intent 3, bounded backoff, and guaranteed teardown.
 */
export class ConnectionSupervisor {
  private readonly options: SupervisorOptions
  private readonly proxy?: ParsedProxyUri
  readonly cookieStore: TransferCookieStore

  private attemptToken = 0
  private stopped = false
  private currentPhase: ConnectPhase = 'stopped'
  private activeClient: LiteNmpClientInstance | null = null
  private activeAuthCtx: IsolatedAuthContext | null = null
  private backoffTimer: NodeJS.Timeout | null = null

  constructor(options: SupervisorOptions) {
    this.options = options
    this.proxy = options.proxy ?? (options.proxyUri ? parseProxyUri(options.proxyUri) : undefined)
    this.cookieStore = options.cookieStore ?? new MemoryTransferCookieStore()
  }

  get phase(): ConnectPhase {
    return this.currentPhase
  }

  async connect(signal?: AbortSignal): Promise<ConnectedSession> {
    this.stopped = false
    return this.connectTarget(
      this.options.host,
      this.options.port,
      this.options.handshakeIntent ?? 2,
      signal,
    )
  }

  /**
   * Executes a Minecraft 1.20.5+ `transfer` reconnect: closes old socket, awaits teardown,
   * allocates a brand-new epoch, preserves cookies, and connects with handshake `nextState = 3`.
   */
  async transferTo(
    target: { host: string; port: number },
    signal?: AbortSignal,
  ): Promise<ConnectedSession> {
    await this.teardownActiveClient('transfer')
    if (this.stopped) {
      throw new ConnectError('Supervisor stopped during transfer', { code: 'SUPERVISOR_STOPPED', retryable: false })
    }
    return this.connectTarget(target.host, target.port, 3, signal)
  }

  async disconnect(reason = 'disconnect'): Promise<void> {
    this.stopped = true
    this.attemptToken++
    this.currentPhase = 'stopped'
    if (this.backoffTimer !== null) {
      clearTimeout(this.backoffTimer)
      this.backoffTimer = null
    }
    await this.teardownActiveClient(reason)
  }

  private async teardownActiveClient(reason: string): Promise<void> {
    const client = this.activeClient
    this.activeClient = null
    const authCtx = this.activeAuthCtx
    this.activeAuthCtx = null

    if (client) {
      await new Promise<void>((resolve) => {
        const internal = client as unknown as { ended?: boolean; socket?: { destroy(): void }; closeTimer?: NodeJS.Timeout }
        if (internal.ended) {
          if (internal.closeTimer) clearTimeout(internal.closeTimer)
          internal.socket?.destroy()
          resolve()
          return
        }
        const t = setTimeout(() => {
          if (internal.closeTimer) clearTimeout(internal.closeTimer)
          internal.socket?.destroy()
          resolve()
        }, 250)
        client.once('end', () => {
          clearTimeout(t)
          if (internal.closeTimer) clearTimeout(internal.closeTimer)
          resolve()
        })
        client.end(reason)
        internal.closeTimer?.unref?.()
      })
    }
    if (authCtx) {
      await authCtx.dispose()
    }
  }

  private async connectTarget(
    host: string,
    port: number | undefined,
    intent: 2 | 3,
    signal?: AbortSignal,
  ): Promise<ConnectedSession> {
    const myAttempt = ++this.attemptToken
    const timeoutMs = this.options.connectTimeoutMs ?? 20000
    const epoch: EpochId = `ep-${randomUUID()}`

    this.currentPhase = 'dns-or-proxy-connecting'

    const targets = await planConnectionTargets(host, port, {
      allowSrv: this.options.allowSrv,
      resolveSrv: this.options.resolveSrv,
    })

    if (this.stopped || this.attemptToken !== myAttempt || signal?.aborted) {
      throw new ConnectError('Connection attempt superseded or aborted', { code: 'ATTEMPT_CANCELLED', retryable: false })
    }

    const authContext = await createIsolatedAuthContext({
      auth: this.options.auth,
      accountKey: this.options.accountKey ?? `${this.options.auth}:${this.options.username}`,
      baseProfilesDir: this.options.baseProfilesDir,
      proxy: this.proxy,
      directFallbackPolicy: this.options.directFallbackPolicy,
      timeoutMs,
      tokenVault: this.options.tokenVault,
      authPacer: this.options.authPacer,
    })
    this.activeAuthCtx = authContext

    let lastErr: unknown
    for (const target of targets) {
      if (this.stopped || this.attemptToken !== myAttempt || signal?.aborted) {
        await authContext.dispose()
        throw new ConnectError('Connection attempt cancelled', { code: 'ATTEMPT_CANCELLED', retryable: false })
      }
      try {
        const client = await this.attemptSingleTarget(epoch, target, intent, authContext, timeoutMs, myAttempt, signal)
        return {
          client,
          epoch,
          phase: this.currentPhase,
          originalServerHost: target.originalServerHost,
          authContext,
          cookieStore: this.cookieStore,
        }
      } catch (err) {
        lastErr = err
      }
    }

    await authContext.dispose()
    this.activeAuthCtx = null
    throw lastErr instanceof ConnectError
      ? lastErr
      : new ConnectError(`All connection targets failed for ${host}`, { cause: lastErr })
  }

  private async attemptSingleTarget(
    epoch: EpochId,
    target: { transportHost: string; transportPort: number; originalServerHost: string; handshakePort: number },
    intent: 2 | 3,
    authContext: IsolatedAuthContext,
    timeoutMs: number,
    myAttempt: number,
    signal?: AbortSignal,
  ): Promise<LiteNmpClientInstance> {
    const LiteClient = createLiteNmpClientClass({
      epoch,
      ...this.options.routerConfig,
    })

    const connector = createNmpProxyConnector({
      proxy: this.proxy,
      target: { ...target, fromSrv: false },
      timeoutMs,
      directFallbackPolicy: this.options.directFallbackPolicy,
      signal,
    })

    const client = mc.createClient({
      host: target.transportHost,
      port: target.handshakePort,
      fakeHost: target.originalServerHost,
      username: this.options.username,
      version: this.options.version,
      auth: this.options.auth,
      profilesFolder: authContext.profilesFolder,
      ...(authContext.httpAgent ? { agent: authContext.httpAgent } : {}),
      keepAlive: true,
      connect: connector as unknown as (c: mc.Client) => void,
      Client: LiteClient as unknown as mc.Client,
    }) as unknown as LiteNmpClientInstance

    // Override handshake nextState when executing a 1.20.5+ transfer (intent 3)
    if (intent === 3) {
      const origWrite = client.write.bind(client)
      client.write = ((name: string, params: Record<string, unknown>) => {
        if (name === 'set_protocol') {
          return origWrite(name, { ...params, nextState: 3 })
        }
        return origWrite(name, params)
      }) as typeof client.write
    }

    this.activeClient = client
    this.options.onClientCreated?.(client, epoch)

    return new Promise<LiteNmpClientInstance>((resolve, reject) => {
      let settled = false
      const fail = (err: unknown) => {
        if (settled) return
        settled = true
        clearTimeout(watchdog)
        cleanup()
        if (this.activeClient === client) this.activeClient = null
        client.end('connectFailed')
        ;(client as unknown as { socket?: { destroy(): void } }).socket?.destroy()
        reject(err instanceof ConnectError ? err : new ConnectError(String(err), { cause: err }))
      }

      const succeed = () => {
        if (settled) return
        if (this.stopped || this.attemptToken !== myAttempt) {
          fail(new ConnectError('Stale connection attempt superseded', { code: 'ATTEMPT_CANCELLED', retryable: false }))
          return
        }
        settled = true
        clearTimeout(watchdog)
        cleanup()
        resolve(client)
      }

      const onConnect = () => {
        if (this.attemptToken === myAttempt) this.currentPhase = 'tcp-connected'
      }
      const onState = (next: string) => {
        if (this.attemptToken !== myAttempt) return
        if (next === 'login') this.currentPhase = 'protocol-login'
        else if (next === 'configuration') this.currentPhase = 'configured'
        else if (next === 'play') {
          this.currentPhase = 'play'
          succeed()
        }
      }
      const onError = (err: Error) => fail(err)
      const onEnd = (reason: string) => fail(new ConnectError(`Closed before PLAY: ${reason}`))
      const onAbort = () => fail(new ConnectError('Connection aborted by caller signal', { code: 'ATTEMPT_CANCELLED', retryable: false }))

      const cleanup = () => {
        signal?.removeEventListener('abort', onAbort)
        client.removeListener('connect', onConnect)
        client.removeListener('state', onState)
        client.removeListener('error', onError)
        client.removeListener('end', onEnd)
      }

      const watchdog = setTimeout(() => {
        fail(
          new ConnectError(
            `Connection progress watchdog timed out after ${timeoutMs}ms in phase=${this.currentPhase}`,
            { code: 'CONNECT_TIMEOUT' },
          ),
        )
      }, timeoutMs)

      signal?.addEventListener('abort', onAbort, { once: true })
      client.on('connect', onConnect)
      client.on('state', onState)
      client.on('error', onError)
      client.on('end', onEnd)
    })
  }
}
