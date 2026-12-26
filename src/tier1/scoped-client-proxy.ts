import type { EventEmitter } from 'node:events'
import {
  DisconnectedError,
  LeaseRevokedError,
  ProtocolCapabilityError,
  RateLimitError,
  ScopePausedError,
  ScopeStateError,
  ScopeUnmountedError,
  SharedMutationError,
} from '../core/errors.js'
import type { MemoryLedger } from '../core/memory-accounting.js'
import type {
  Coexistence,
  EpochId,
  EventKey,
  Listener,
  MemoryReservation,
  MountHandle,
  MountReport,
  ProtocolState,
  RemoteDisposition,
  ScopedClientProxy,
  ScopeState,
  Seq,
  WriteReceipt,
} from '../core/types.js'
import { RESERVED_PACKETS, type WriteArbiter } from '../tier0/write-arbiter.js'

interface ListenerRecord {
  readonly event: EventKey
  readonly original: Listener
  readonly wrapper: Listener & { listener?: Listener }
  readonly once: boolean
  active: boolean
}

export interface ScopeConfig {
  readonly mountId: string
  readonly moduleId: string
  readonly epoch: EpochId
  readonly coexistence: Coexistence
  readonly allowedPackets?: ReadonlySet<string>
  readonly allowRawWrite?: boolean
  readonly allowedChannels?: ReadonlySet<string>
  readonly isReadOnly?: boolean
  readonly onError?: (err: Error) => void
  readonly onUnmounted?: () => void
  readonly getProtocolState: () => ProtocolState
  readonly getCurrentSeq: () => Seq
  readonly writeChannelImpl?: (channel: string, params: unknown) => void
}

/**
 * Leak-proof, lease-fenced client facade for Tier 1 modules.
 * Tracks strictly its own listeners, once wrappers, timers, immediates, AbortControllers,
 * child scopes, and memory reservations. Never mutates foreign listeners or closes physical sockets.
 */
export class ScopedClientProxyImpl implements ScopedClientProxy {
  readonly mountId: string
  readonly moduleId: string
  readonly epoch: EpochId
  readonly coexistence: Coexistence
  readonly isReadOnly: boolean

  private readonly rawClient: EventEmitter
  private readonly arbiter: WriteArbiter
  private readonly config: ScopeConfig
  private readonly children = new Set<ScopedClientProxyImpl>()
  private readonly listenerMap = new Map<EventKey, ListenerRecord[]>()
  private readonly timeouts = new Map<NodeJS.Timeout, { raw: NodeJS.Timeout; active: boolean }>()
  private readonly intervals = new Map<NodeJS.Timeout, { raw: NodeJS.Timeout; active: boolean }>()
  private readonly immediates = new Map<NodeJS.Immediate, { raw: NodeJS.Immediate; active: boolean }>()
  private readonly reservations = new Set<MemoryReservation>()
  private readonly errors: Error[] = []

  private currentState: ScopeState = 'MOUNTED'
  private generation = 1n
  private mountAbort = new AbortController()
  private genAbort = new AbortController()
  private doneResolve!: (report: MountReport) => void
  readonly done: Promise<MountReport>
  private cachedReport: MountReport | null = null
  private reqCounter = 0

  constructor(rawClient: EventEmitter, arbiter: WriteArbiter, config: ScopeConfig) {
    this.rawClient = rawClient
    this.arbiter = arbiter
    this.config = config
    this.mountId = config.mountId
    this.moduleId = config.moduleId
    this.epoch = config.epoch
    this.coexistence = config.coexistence
    this.isReadOnly = config.isReadOnly ?? config.coexistence === 'read-only'
    this.done = new Promise<MountReport>((resolve) => {
      this.doneResolve = resolve
    })
  }

  get state(): ScopeState {
    return this.currentState
  }

  get activeGeneration(): bigint {
    return this.generation
  }

  get signal(): AbortSignal {
    return this.genAbort.signal
  }

  get mountSignal(): AbortSignal {
    return this.mountAbort.signal
  }

  get ownedListenerCount(): number {
    let total = 0
    for (const arr of this.listenerMap.values()) total += arr.length
    return total
  }

  get ownedTimerCount(): number {
    return this.timeouts.size + this.intervals.size + this.immediates.size
  }

  attachChild(child: ScopedClientProxyImpl): void {
    this.children.add(child)
  }

  detachChild(child: ScopedClientProxyImpl): void {
    this.children.delete(child)
  }

  trackReservation(res: MemoryReservation): void {
    this.reservations.add(res)
  }

  private assertCanRegister(): void {
    if (this.currentState !== 'MOUNTED') {
      throw new ScopeStateError(
        `Cannot register listeners or timers while scope ${this.mountId} is ${this.currentState}`,
        { epoch: this.epoch, mountId: this.mountId },
      )
    }
  }

  private invokeContained(fn: Listener, args: unknown[], expectedGen: bigint): void {
    if (this.currentState !== 'MOUNTED' || this.generation !== expectedGen) {
      return
    }
    try {
      const res = fn(...args)
      if (res !== null && (typeof res === 'object' || typeof res === 'function')) {
        let thenFn: unknown
        try {
          thenFn = (res as { then?: unknown }).then
        } catch (hostileErr) {
          this.recordContainedError(hostileErr)
          return
        }
        if (typeof thenFn === 'function') {
          try {
            ;(thenFn as (onOk: () => void, onErr: (e: unknown) => void) => void).call(
              res,
              () => {
                // ignore fulfillment
              },
              (err: unknown) => {
                if (this.currentState === 'MOUNTED' && this.generation === expectedGen) {
                  this.recordContainedError(err)
                }
              },
            )
          } catch (hostileCallErr) {
            this.recordContainedError(hostileCallErr)
          }
        }
      }
    } catch (syncErr) {
      this.recordContainedError(syncErr)
    }
  }

  private recordContainedError(err: unknown): void {
    const e = err instanceof Error ? err : new Error(String(err))
    this.errors.push(e)
    try {
      this.config.onError?.(e)
    } catch {
      // Never allow error handler to unwind NMP deserializer
    }
  }

  private registerListener(event: EventKey, fn: Listener, once: boolean, prepend: boolean): this {
    this.assertCanRegister()
    const capturedGen = this.generation
    const record: ListenerRecord = {
      event,
      original: fn,
      once,
      active: true,
      wrapper: Object.assign(
        (...args: unknown[]) => {
          // Guard against Node's copied listener array invoking a removed/unmounted sibling mid-emit (Review Focus #7 / U02)
          if (!record.active || this.currentState !== 'MOUNTED' || this.generation !== capturedGen) {
            return
          }
          if (once) {
            this.removeRecord(record)
          }
          this.invokeContained(fn, args, capturedGen)
        },
        { listener: fn },
      ),
    }

    let arr = this.listenerMap.get(event)
    if (!arr) {
      arr = []
      this.listenerMap.set(event, arr)
    }
    if (prepend) {
      arr.unshift(record)
      this.rawClient.prependListener(event, record.wrapper)
    } else {
      arr.push(record)
      this.rawClient.on(event, record.wrapper)
    }
    return this
  }

  private removeRecord(record: ListenerRecord): void {
    if (!record.active) return
    record.active = false
    this.rawClient.removeListener(record.event, record.wrapper)
    const arr = this.listenerMap.get(record.event)
    if (arr) {
      const idx = arr.indexOf(record)
      if (idx >= 0) arr.splice(idx, 1)
      if (arr.length === 0) this.listenerMap.delete(record.event)
    }
  }

  on(event: EventKey, fn: Listener): this {
    return this.registerListener(event, fn, false, false)
  }

  addListener(event: EventKey, fn: Listener): this {
    return this.registerListener(event, fn, false, false)
  }

  once(event: EventKey, fn: Listener): this {
    return this.registerListener(event, fn, true, false)
  }

  prependListener(event: EventKey, fn: Listener): this {
    return this.registerListener(event, fn, false, true)
  }

  prependOnceListener(event: EventKey, fn: Listener): this {
    return this.registerListener(event, fn, true, true)
  }

  off(event: EventKey, fn: Listener): this {
    return this.removeListener(event, fn)
  }

  removeListener(event: EventKey, fn: Listener): this {
    const arr = this.listenerMap.get(event)
    if (!arr || arr.length === 0) return this
    // U01: remove ONLY the scope's most recent matching registration
    for (let i = arr.length - 1; i >= 0; i--) {
      if (arr[i]!.original === fn) {
        this.removeRecord(arr[i]!)
        break
      }
    }
    return this
  }

  removeAllListeners(event?: EventKey): this {
    if (event !== undefined) {
      const arr = this.listenerMap.get(event)
      if (arr) {
        for (const rec of [...arr]) {
          this.removeRecord(rec)
        }
      }
      return this
    }
    for (const arr of [...this.listenerMap.values()]) {
      for (const rec of [...arr]) {
        this.removeRecord(rec)
      }
    }
    return this
  }

  listeners(event: EventKey): Listener[] {
    const arr = this.listenerMap.get(event)
    return arr ? arr.map((r) => r.original) : []
  }

  rawListeners(event: EventKey): Listener[] {
    const arr = this.listenerMap.get(event)
    return arr ? arr.map((r) => r.wrapper) : []
  }

  listenerCount(event: EventKey, fn?: Listener): number {
    const arr = this.listenerMap.get(event)
    if (!arr) return 0
    if (!fn) return arr.length
    let count = 0
    for (const rec of arr) {
      if (rec.original === fn) count++
    }
    return count
  }

  eventNames(): EventKey[] {
    return Array.from(this.listenerMap.keys())
  }

  // Explicitly reject shared-emitter mutation methods (U03)
  setMaxListeners(): never {
    throw new SharedMutationError('setMaxListeners is forbidden on ScopedClientProxy', {
      epoch: this.epoch,
      mountId: this.mountId,
    })
  }

  emit(): never {
    throw new SharedMutationError('Direct emit() on shared client is forbidden on ScopedClientProxy', {
      epoch: this.epoch,
      mountId: this.mountId,
    })
  }

  // --- Owned timers (U04) ---
  setTimeout(fn: Listener, ms?: number, ...args: unknown[]): NodeJS.Timeout {
    this.assertCanRegister()
    const capturedGen = this.generation
    const entry = { raw: null as unknown as NodeJS.Timeout, active: true }
    const opaqueHandle = {
      ref() {
        if (entry.active) entry.raw.ref()
        return opaqueHandle
      },
      unref() {
        if (entry.active) entry.raw.unref()
        return opaqueHandle
      },
      refresh() {
        // Prevent resurrecting a cleared/unmounted timer (U04)
        if (entry.active) entry.raw.refresh()
        return opaqueHandle
      },
      hasRef() {
        return entry.active ? entry.raw.hasRef() : false
      },
      [Symbol.dispose]() {
        if (entry.active) {
          entry.active = false
          clearTimeout(entry.raw)
        }
      },
    } as unknown as NodeJS.Timeout

    entry.raw = setTimeout(() => {
      if (!entry.active) return
      entry.active = false
      this.timeouts.delete(opaqueHandle)
      this.invokeContained(fn, args, capturedGen)
    }, ms)
    this.timeouts.set(opaqueHandle, entry)
    return opaqueHandle
  }

  clearTimeout(handle: NodeJS.Timeout): void {
    const entry = this.timeouts.get(handle)
    if (!entry) return // unknown handle is a safe no-op (U04)
    entry.active = false
    clearTimeout(entry.raw)
    this.timeouts.delete(handle)
  }

  setInterval(fn: Listener, ms?: number, ...args: unknown[]): NodeJS.Timeout {
    this.assertCanRegister()
    const capturedGen = this.generation
    const entry = { raw: null as unknown as NodeJS.Timeout, active: true }
    const opaqueHandle = {
      ref() {
        if (entry.active) entry.raw.ref()
        return opaqueHandle
      },
      unref() {
        if (entry.active) entry.raw.unref()
        return opaqueHandle
      },
      refresh() {
        if (entry.active) entry.raw.refresh()
        return opaqueHandle
      },
      hasRef() {
        return entry.active ? entry.raw.hasRef() : false
      },
      [Symbol.dispose]() {
        if (entry.active) {
          entry.active = false
          clearInterval(entry.raw)
        }
      },
    } as unknown as NodeJS.Timeout

    entry.raw = setInterval(() => {
      if (!entry.active || this.currentState !== 'MOUNTED' || this.generation !== capturedGen) return
      this.invokeContained(fn, args, capturedGen)
    }, ms)
    this.intervals.set(opaqueHandle, entry)
    return opaqueHandle
  }

  clearInterval(handle: NodeJS.Timeout): void {
    const entry = this.intervals.get(handle)
    if (!entry) return
    entry.active = false
    clearInterval(entry.raw)
    this.intervals.delete(handle)
  }

  setImmediate(fn: Listener, ...args: unknown[]): NodeJS.Immediate {
    this.assertCanRegister()
    const capturedGen = this.generation
    const entry = { raw: null as unknown as NodeJS.Immediate, active: true }
    const opaqueHandle = {
      ref() {
        if (entry.active) entry.raw.ref()
        return opaqueHandle
      },
      unref() {
        if (entry.active) entry.raw.unref()
        return opaqueHandle
      },
      hasRef() {
        return entry.active ? entry.raw.hasRef() : false
      },
      [Symbol.dispose]() {
        if (entry.active) {
          entry.active = false
          clearImmediate(entry.raw)
        }
      },
    } as unknown as NodeJS.Immediate

    entry.raw = setImmediate(() => {
      if (!entry.active) return
      entry.active = false
      this.immediates.delete(opaqueHandle)
      this.invokeContained(fn, args, capturedGen)
    })
    this.immediates.set(opaqueHandle, entry)
    return opaqueHandle
  }

  clearImmediate(handle: NodeJS.Immediate): void {
    const entry = this.immediates.get(handle)
    if (!entry) return
    entry.active = false
    clearImmediate(entry.raw)
    this.immediates.delete(handle)
  }

  private clearAllOwnedTimers(): void {
    for (const entry of this.timeouts.values()) {
      entry.active = false
      clearTimeout(entry.raw)
    }
    this.timeouts.clear()
    for (const entry of this.intervals.values()) {
      entry.active = false
      clearInterval(entry.raw)
    }
    this.intervals.clear()
    for (const entry of this.immediates.values()) {
      entry.active = false
      clearImmediate(entry.raw)
    }
    this.immediates.clear()
  }

  // --- Outbound guarded writes ---
  private checkOutboundLifecycle(): void {
    if (this.currentState === 'UNMOUNTED' || this.currentState === 'UNMOUNTING') {
      throw new ScopeUnmountedError(`Scope ${this.mountId} is ${this.currentState}`, {
        epoch: this.epoch,
        mountId: this.mountId,
      })
    }
    if (this.currentState === 'PAUSED') {
      throw new ScopePausedError(`Scope ${this.mountId} is PAUSED`, {
        epoch: this.epoch,
        mountId: this.mountId,
      })
    }
    if (this.isReadOnly) {
      throw new ProtocolCapabilityError(`Scope ${this.mountId} is read-only and has zero outbound capabilities`, {
        epoch: this.epoch,
        mountId: this.mountId,
      })
    }
  }

  async write(name: string, params: unknown): Promise<WriteReceipt> {
    this.checkOutboundLifecycle()
    if (RESERVED_PACKETS.has(name)) {
      throw new ProtocolCapabilityError(`Packet '${name}' is permanently reserved to Tier 0`, {
        epoch: this.epoch,
        mountId: this.mountId,
      })
    }
    if (this.config.allowedPackets && !this.config.allowedPackets.has(name)) {
      throw new ProtocolCapabilityError(`Packet '${name}' is not permitted for scope ${this.moduleId}`, {
        epoch: this.epoch,
        mountId: this.mountId,
      })
    }
    const disp = this.arbiter.submitApplication(
      {
        epoch: this.epoch,
        mountId: this.mountId,
        state: this.config.getProtocolState(),
        requestId: `${this.mountId}-w-${++this.reqCounter}`,
        name,
        params,
      },
      this.config.getCurrentSeq(),
    )
    if (disp.status !== 'accepted' || disp.ordinal === undefined) {
      if (disp.reasonCode === 'DISCONNECTED') {
        throw new DisconnectedError('Physical connection closed', { epoch: this.epoch, mountId: this.mountId })
      }
      if (disp.reasonCode === 'LEASE_REVOKED') {
        throw new LeaseRevokedError('Application lease is held by another tier', {
          epoch: this.epoch,
          mountId: this.mountId,
        })
      }
      if (disp.reasonCode === 'RATE_LIMITED') {
        throw new RateLimitError(`Outbound packet '${name}' rate-limited (retry after ${disp.retryAfterMs ?? 0}ms)`, {
          epoch: this.epoch,
          mountId: this.mountId,
          details: {
            packetName: name,
            retryAfterMs: disp.retryAfterMs ?? 0,
            bucket: disp.rateBucket ?? 'global',
          },
        })
      }
      throw new ProtocolCapabilityError(`Arbiter rejected '${name}': ${disp.reasonCode ?? 'unknown'}`, {
        epoch: this.epoch,
        mountId: this.mountId,
      })
    }
    return {
      epoch: this.epoch,
      sequence: disp.ordinal,
      packetName: name,
      signed: 'no',
      remoteDisposition: 'accepted',
    }
  }

  async writeRaw(body: Uint8Array): Promise<WriteReceipt> {
    this.checkOutboundLifecycle()
    if (!this.config.allowRawWrite) {
      throw new ProtocolCapabilityError(`Raw packet writes are forbidden on scope ${this.moduleId}`, {
        epoch: this.epoch,
        mountId: this.mountId,
      })
    }
    const disp = this.arbiter.submitApplication(
      {
        epoch: this.epoch,
        mountId: this.mountId,
        state: this.config.getProtocolState(),
        requestId: `${this.mountId}-raw-${++this.reqCounter}`,
        name: '__raw__',
        rawBody: body,
      },
      this.config.getCurrentSeq(),
    )
    if (disp.status !== 'accepted' || disp.ordinal === undefined) {
      throw new LeaseRevokedError(`Raw write rejected: ${disp.reasonCode ?? 'unknown'}`, {
        epoch: this.epoch,
        mountId: this.mountId,
      })
    }
    return {
      epoch: this.epoch,
      sequence: disp.ordinal,
      packetName: '__raw__',
      signed: 'no',
      remoteDisposition: 'accepted',
    }
  }

  async writeChannel(channel: string, params: unknown): Promise<WriteReceipt> {
    this.checkOutboundLifecycle()
    if (!this.config.allowedChannels || !this.config.allowedChannels.has(channel)) {
      throw new ProtocolCapabilityError(`Channel '${channel}' is not owned by scope ${this.moduleId}`, {
        epoch: this.epoch,
        mountId: this.mountId,
      })
    }
    if (!this.config.writeChannelImpl) {
      throw new ProtocolCapabilityError(`Channel writer unavailable for '${channel}'`, {
        epoch: this.epoch,
        mountId: this.mountId,
      })
    }
    this.config.writeChannelImpl(channel, params)
    return {
      epoch: this.epoch,
      sequence: BigInt(++this.reqCounter),
      packetName: `channel:${channel}`,
      signed: 'no',
      remoteDisposition: 'accepted',
    }
  }

  /**
   * Local scope unmount ONLY — NEVER calls physical client.end().
   */
  async end(reason?: unknown): Promise<MountReport> {
    return this.unmount(reason)
  }

  async pause(reason?: unknown): Promise<void> {
    if (this.currentState !== 'MOUNTED') return
    this.currentState = 'PAUSED'
    this.clearAllOwnedTimers()
    this.genAbort.abort(reason ?? 'paused')
    for (const child of [...this.children]) {
      await child.pause(reason)
    }
  }

  async resume(): Promise<void> {
    if (this.currentState !== 'PAUSED') return
    this.generation++
    this.genAbort = new AbortController()
    this.currentState = 'MOUNTED'
    // Re-bind active listener wrappers to new generation so listeners registered before pause continue cleanly
    // while stale closures captured from previous generations stay suppressed (U02).
    const snapshotEntries = Array.from(this.listenerMap.entries(), ([ev, recs]) => [ev, [...recs]] as const)
    this.removeAllListeners()
    for (const [ev, records] of snapshotEntries) {
      for (const rec of records) {
        this.registerListener(ev, rec.original, rec.once, false)
      }
    }
    for (const child of [...this.children]) {
      await child.resume()
    }
  }

  async unmount(reason?: unknown): Promise<MountReport> {
    if (this.cachedReport) return this.cachedReport
    if (this.currentState === 'UNMOUNTING') return this.done
    this.currentState = 'UNMOUNTING'

    // 1. Recursively unmount children first (U03)
    for (const child of [...this.children]) {
      await child.unmount(reason)
    }
    this.children.clear()

    // 2. Clear all owned timers & listeners, abort signals
    this.clearAllOwnedTimers()
    this.removeAllListeners()
    this.genAbort.abort(reason ?? 'unmounted')
    this.mountAbort.abort(reason ?? 'unmounted')

    // 3. Release memory reservations last (idempotent)
    for (const res of [...this.reservations]) {
      await res.release()
    }
    this.reservations.clear()

    this.currentState = 'UNMOUNTED'
    this.config.onUnmounted?.()
    const remoteDisposition: RemoteDisposition = 'not-submitted'
    const report: MountReport = Object.freeze({
      mountId: this.mountId,
      state: 'UNMOUNTED',
      reason,
      errors: [...this.errors],
      remoteDisposition,
    })
    this.cachedReport = report
    this.doneResolve(report)
    return report
  }
}

export class ScopeManager {
  private readonly rawClient: EventEmitter
  private readonly arbiter: WriteArbiter
  private readonly ledger: MemoryLedger
  private readonly botId: string
  private readonly epoch: EpochId
  private readonly getProtocolState: () => ProtocolState
  private readonly getCurrentSeq: () => Seq
  private readonly onModuleError?: (mountId: string, err: Error) => void

  private mountCounter = 0
  private rootProxy: ScopedClientProxyImpl | null = null
  private readonly scopes = new Map<string, ScopedClientProxyImpl>()

  constructor(opts: {
    rawClient: EventEmitter
    arbiter: WriteArbiter
    ledger: MemoryLedger
    botId: string
    epoch: EpochId
    getProtocolState: () => ProtocolState
    getCurrentSeq: () => Seq
    onModuleError?: (mountId: string, err: Error) => void
  }) {
    this.rawClient = opts.rawClient
    this.arbiter = opts.arbiter
    this.ledger = opts.ledger
    this.botId = opts.botId
    this.epoch = opts.epoch
    this.getProtocolState = opts.getProtocolState
    this.getCurrentSeq = opts.getCurrentSeq
    this.onModuleError = opts.onModuleError
  }

  createRootScope(): MountHandle<ScopedClientProxyImpl> {
    const mountId = `scope-root-${++this.mountCounter}`
    const proxy = new ScopedClientProxyImpl(this.rawClient, this.arbiter, {
      mountId,
      moduleId: 'root',
      epoch: this.epoch,
      coexistence: 'suspend',
      getProtocolState: this.getProtocolState,
      getCurrentSeq: this.getCurrentSeq,
      onError: (err) => this.onModuleError?.(mountId, err),
      onUnmounted: () => {
        this.scopes.delete(mountId)
        if (this.rootProxy === proxy) this.rootProxy = null
      },
    })
    this.rootProxy = proxy
    this.scopes.set(mountId, proxy)
    return this.wrapHandle(proxy, proxy)
  }

  createChildScope<M>(opts: {
    parentMountId?: string
    moduleId: string
    coexistence: Coexistence
    allowedPackets?: ReadonlySet<string>
    allowRawWrite?: boolean
    allowedChannels?: ReadonlySet<string>
    isReadOnly?: boolean
  }): { proxy: ScopedClientProxyImpl; makeHandle: (mod: M) => MountHandle<M>; reserve: (cost: Partial<import('../core/types.js').MemoryCost>) => MemoryReservation } {
    const mountId = `scope-${opts.moduleId}-${++this.mountCounter}`
    const isReadOnly = opts.isReadOnly ?? opts.coexistence === 'read-only'
    if (opts.coexistence === 'read-only' && (opts.allowedPackets?.size || opts.allowRawWrite)) {
      throw new ProtocolCapabilityError(
        `read-only coexistence requires zero outbound capabilities (module: ${opts.moduleId})`,
        { epoch: this.epoch, mountId },
      )
    }

    const parent = opts.parentMountId ? this.scopes.get(opts.parentMountId) : this.rootProxy
    const proxy = new ScopedClientProxyImpl(this.rawClient, this.arbiter, {
      mountId,
      moduleId: opts.moduleId,
      epoch: this.epoch,
      coexistence: opts.coexistence,
      allowedPackets: isReadOnly ? new Set() : opts.allowedPackets,
      allowRawWrite: isReadOnly ? false : opts.allowRawWrite,
      allowedChannels: isReadOnly ? new Set() : opts.allowedChannels,
      isReadOnly,
      getProtocolState: this.getProtocolState,
      getCurrentSeq: this.getCurrentSeq,
      onError: (err) => this.onModuleError?.(mountId, err),
      onUnmounted: () => {
        parent?.detachChild(proxy)
        this.scopes.delete(mountId)
      },
    })

    parent?.attachChild(proxy)
    this.scopes.set(mountId, proxy)

    return {
      proxy,
      makeHandle: (mod: M) => this.wrapHandle(proxy, mod),
      reserve: (cost) => {
        const res = this.ledger.reserve(this.botId, cost)
        proxy.trackReservation(res)
        return res
      },
    }
  }

  async applyTier2Coexistence(mode: 'enter-tier2' | 'exit-tier2'): Promise<void> {
    for (const scope of [...this.scopes.values()]) {
      if (scope === this.rootProxy) continue
      if (mode === 'enter-tier2') {
        if (scope.coexistence === 'unmount') {
          await scope.unmount('tier2-activation')
        } else if (scope.coexistence === 'suspend') {
          await scope.pause('tier2-activation')
        }
        // 'read-only' remains MOUNTED with zero outbound capability
      } else {
        if (scope.coexistence === 'suspend' && scope.state === 'PAUSED') {
          await scope.resume()
        }
      }
    }
  }

  async teardownAll(reason?: unknown): Promise<MountReport[]> {
    const reports: MountReport[] = []
    if (this.rootProxy) {
      reports.push(await this.rootProxy.unmount(reason))
    }
    for (const scope of [...this.scopes.values()]) {
      reports.push(await scope.unmount(reason))
    }
    this.scopes.clear()
    return reports
  }

  getActiveScopeCount(): number {
    return this.scopes.size
  }

  private wrapHandle<M>(proxy: ScopedClientProxyImpl, mod: M): MountHandle<M> {
    return {
      module: mod,
      mountId: proxy.mountId,
      epoch: proxy.epoch,
      get activeGeneration() {
        return proxy.activeGeneration
      },
      get state() {
        return proxy.state
      },
      get signal() {
        return proxy.mountSignal
      },
      done: proxy.done,
      pause: (reason?: unknown) => proxy.pause(reason),
      resume: () => proxy.resume(),
      unmount: (reason?: unknown) => proxy.unmount(reason),
    }
  }
}
