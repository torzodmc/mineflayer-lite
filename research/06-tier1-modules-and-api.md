# Tier1 Raw Modules, Scoped Resource Ownership, and LiteBot/BotPool API Research

**Research date:** 2026-12-15  
**Status:** source/probe-grounded design research; **not library code and not a compatibility claim**.  
**Installed snapshot:** `minecraft-protocol@1.68.0`, `minecraft-data@3.119.0`, `mineflayer@4.39.0`; the probe host is Node `v24.22.3` on Windows. Exact package and host provenance is in `research/00-ENV-AND-VERSIONS.md:L11-L38`.

## 0. Evidence rules and decisions at a glance

- **[V]** = directly verified in an installed source/schema, cited as `package@version:path:Lx-Ly`.
- **[E]** = a local experiment described here; no live-server acceptance is inferred.
- **[I]** = inference or **proposed API/lifecycle design**, not an upstream API fact.
- **[U]** = unresolved version-sensitive behavior requiring a version-tagged source or live conformance test.
- Web citations use a stable URL and access date. Node's fetched `latest-v24.x` pages reported **v24.24.0**, newer than the probe's `v24.22.3`; this report relies on long-established EventEmitter/timer behavior, not a newly added 24.24-only API.
- All quoted source blocks and probe snippets are at most 30 lines. TypeScript below is an **API research sketch**, not implementation or upstream declarations.

| Decision | Result |
|---|---|
| Scoped cleanup | **[I]** Use per-mount listener/timer/abort registries and a closed outbound arbiter. Never delegate scoped `removeAllListeners`, `end`, or unrestricted writes to the real client. |
| Tier1 during Tier2 | **[I]** Default is **quiesce then suspend**. Explicit observers may opt into `read-only` coexistence. Outbound modules cannot coexist as independent writers. |
| Chat | **[V/I]** Version-gated raw packets are feasible, but signing and last-seen acknowledgements are stateful. Delegate full chat to one Tier0 chat owner or implement the entire chain; a stateless `chat_message` writer is insufficient. |
| Tiny inbound component parser | **[I]** Useful for bounded plain-text extraction from JSON or decoded anonymous NBT. It is not vanilla-equivalent formatting, translation, secure-chat verification, or dynamic `chat_type` decoration. |
| Chest GUI | **[V/I]** Track open/full-snapshot/slot/cursor/state-ID/close as one state machine. A generic chest-only implementation can avoid full windows/registry libraries, but click prediction and reconciliation must be explicit. |
| Hashed slots | **[V/E]** `HashedSlot` is real from **1.21.5 through 26.1** for `window_click`. Installed `Item.toNotch` does not compute it; an adapter is mandatory. |
| Respawn/activity | **[V/I]** Respawn uses `client_command.actionId=0`; activity pulses have exact versioned look/arm/sneak shapes but **no anti-cheat or “never kicked” guarantee**. |
| Pool/memory | **[I]** `maxConcurrentWorkers` limits resident Tier2 workers, not sockets. Every queue and byte class is bounded; estimates are not hard RSS limits and cancelled remote effects are not rolled back. |

### 0.1 Version scope

**[V]** NMP 1.68.0 declares default `26.1` and supports, within this report's range, `1.19.3`, `1.19.4`, `1.20`, `1.20.1`, `1.20.2`, `1.20.4`, `1.20.6`, `1.21.1`, `1.21.3`, `1.21.4`, `1.21.5`, `1.21.6`, `1.21.8`, `1.21.9`, `1.21.11`, and `26.1` (`minecraft-protocol@1.68.0:src/version.js:L3-L5`). **`1.20.3` and `1.20.5` have schemas but are not in that NMP whitelist**; they are used below to establish cutoffs inherited by 1.20.4 and 1.20.6, not advertised as tested NMP connection targets (`minecraft-data@3.119.0:minecraft-data/data/dataPaths.json:L1346-L1370,L1399-L1424`; `minecraft-protocol@1.68.0:src/version.js:L3-L5`).

**[I]** “Supported” in the final matrix means **schema implementable in this snapshot**, subdivided into (a) NMP-whitelisted, (b) source/probe-checked, and (c) still requiring live tests. It never means every vanilla/plugin server accepts the behavior.

### 0.2 Validation actually performed

- **[E]** Combined all TypeScript blocks into a temporary research file and ran `typescript@5.9.3` with `--strict --noEmit --skipLibCheck`; all 27 blocks/405 lines passed. No declaration was emitted and no project dependency/manifest was changed.
- **[E]** Ran the installed-package 1.21.5 serializer/deserializer probes described in §4.6, including explicit null/undefined and supplied-hash controls.
- **[E]** Mechanically resolved every `package@version:path:Lx-Ly` citation to an installed file and checked every cited range against its file length; 125 citations had no missing file or invalid range. Semantic version/cutoff claims were then manually reviewed against the cited regions.

## 1. Real-client facts that constrain a scoped proxy

### 1.1 Event and packet delivery

**[V]** The concrete NMP client extends `EventEmitter` (`minecraft-protocol@1.68.0:src/client.js:L1-L3,L16-L18`). For each decoded packet it synchronously emits, in order:

1. `'packet'` with `(params, metadata, body, fullBody)`;
2. the named packet with `(params, metadata)`;
3. `'raw.<name>'` with `(body, metadata)`;
4. `'raw'` with `(body, metadata)` (`minecraft-protocol@1.68.0:src/client.js:L83-L88`).

Bundle delimiters can delay contained packet emission until the end delimiter (`minecraft-protocol@1.68.0:src/client.js:L98-L115`). **[I]** An interceptor attached after the `'packet'` stage cannot retroactively observe that packet's earlier named listeners, and a read-only observer cannot cancel other listeners. Sequence numbers should be assigned at Tier0's single recording point rather than inferred independently by every module.

**[V]** Node calls ordinary EventEmitter listeners synchronously in registration order; returned values are ignored. `once` removes before invocation, duplicate registrations are allowed, `removeListener` removes at most one matching instance by scanning backward through the actual listener array, and removals during an active emit do not alter the listener array already being invoked. `listeners()` returns a copy while `rawListeners()` includes once wrappers. Node explicitly warns that `removeAllListeners` removes other components' listeners (Node Events, sections “Asynchronous vs. synchronous,” “Handling events only once,” `removeListener`, `listeners`, `rawListeners`, and `removeAllListeners`, https://nodejs.org/docs/latest-v24.x/api/events.html, accessed 2026-12-15; the backward loop in the host-tagged `removeListener` implementation, https://github.com/nodejs/node/blob/v24.22.3/lib/events.js, accessed 2026-12-15).

### 1.2 Outbound and physical lifecycle hazards

| Real NMP behavior [V] | Scoped consequence [I] |
|---|---|
| `write(name,params)` silently returns when the serializer is not writable; otherwise it writes `{name,params}` to the serializer. It does not return server acknowledgement (`minecraft-protocol@1.68.0:src/client.js:L240-L247`). | Return an explicit local disposition (`rejected`, `accepted`, or `unknown`), never a fabricated remote success. Guard epoch, mount state, protocol state, packet ownership, and validation before reaching this method. |
| `writeRaw(buffer)` writes into the compressor or framer and silently returns if not writable (`minecraft-protocol@1.68.0:src/client.js:L255-L259`). | Disabled for ordinary Tier1 scopes: a name filter cannot make unrestricted bodies safe. A trusted raw capability must validate the body against the current state/direction and reserved-packet policy. |
| `end(reason)` ends the serializer/socket and starts a 30-second forced-destroy timer (`minecraft-protocol@1.68.0:src/client.js:L14-L15,L195-L209`). | Never exposed as module-local `end`. Only application-wide `LiteBot.disconnect` may invoke it. Scoped `end` means local unmount and cannot touch the socket. |
| Socket close/end/timeout marks `ended` and emits `'end'`; fatal socket errors emit `'error'` then close (`minecraft-protocol@1.68.0:src/client.js:L157-L193`). | Physical `'end'` auto-revokes every scope and rejects pending work; no cleanup packet is attempted afterward. |
| `writeChannel` serializes then calls **the real client's** `write('custom_payload',...)` (`minecraft-protocol@1.68.0:src/client/pluginChannels.js:L75-L81`). | Calling raw `writeChannel` would bypass a proxy's own `write` guard. Route through the same arbiter and channel ownership check. |
| `registerChannel` mutates one shared channel list/codec registry, optionally emits a registration payload, and installs the shared `custom_payload` listener (`minecraft-protocol@1.68.0:src/client/pluginChannels.js:L28-L35,L51-L67`). | Tier0 owns registration and reference counts. Unmounting one scope must not unregister a same-named Tier0 or sibling channel. |
| High-level `client.chat` is assigned only after login setup and points to `_signedChat` or legacy unsigned chat (`minecraft-protocol@1.68.0:src/client/play.js:L89-L110`). `_signedChat` itself calls real `client.write` (`minecraft-protocol@1.68.0:src/client/chat.js:L407-L485`). | Guard chat through a Tier0 `ChatService`, not by blindly binding `client.chat`; preserve one signing/acknowledgement owner. |
| NMP creates setup plugins in `createClient`, including play and channels (`minecraft-protocol@1.68.0:src/createClient.js:L68-L77`). | A facade around only `on`/`write` is not enough. Internal setup and Tier0 listeners remain on the hidden raw client. |

**[V]** NMP channel `unregisterChannel` has a fragile index test (`if (index)`), so index zero is not removed and an absent channel (`-1`) can splice the final entry (`minecraft-protocol@1.68.0:src/client/pluginChannels.js:L37-L49`). **[I]** The scoped design should not expose this method to modules at all; a central channel manager avoids relying on per-module unregister calls.

### 1.3 Threat model and non-negotiable boundary

**[I]** “Leak-proof” here means **correct cleanup and fail-closed isolation against accidental misuse by a module using only the scoped facade**. It is not a security sandbox against hostile JavaScript. Code with the raw client, `client.socket`, serializers, global timers, direct `require('node:events')` plus the raw emitter, or `EventEmitter.prototype` calls deliberately bound to the raw object can bypass it. Arbitrary plugin code using global `setTimeout`, external streams, or a captured raw reference cannot be cleaned by this proxy. No drop-in arbitrary-Mineflayer-plugin isolation promise is made.

The raw object must therefore be closed over, not exposed through `_client`, `target`, `socket`, serializer properties, listener `this`, method return values, or mutable metadata. Returned packet objects/buffers must be read-only views or copies with an explicit memory cost; listeners return the scoped facade for chaining. Scoped `emit` is not delegated: emitting `error`, `end`, a packet name, or `newListener` on the real emitter could invoke Tier0 listeners. Module-local events use a separate emitter.

## 2. ScopedClientProxy contract [I]

### 2.1 Listener registration and identity matrix

Each scope owns records `{event, original, attached, sequence, generation, once, active}` in insertion order. `attached.listener = original` preserves removal-by-original behavior without handing out the raw emitter. Every registration vector goes through the same `register(event, original, {once, prepend})` function. String and symbol event keys are supported. Registrations after `PAUSED`, `UNMOUNTING`, or `UNMOUNTED` throw `ScopeStateError` rather than becoming orphan listeners.

| Facade operation | Exact proposed behavior |
|---|---|
| `on(event,fn)` / `addListener(event,fn)` | Append one tracked wrapper to the real emitter. Duplicate `(event,fn)` calls create distinct records/wrappers. |
| `once(event,fn)` | Append a tracked wrapper; remove its record and detach **before** invoking `fn`, matching Node's once ordering. |
| `prependListener(event,fn)` | Same as `on`, but prepend in both the real listener array and the scope's order model. |
| `prependOnceListener(event,fn)` | Same as `once`, but prepend. |
| `off(event,fn)` / `removeListener(event,fn)` | Find only this scope's **last matching record in actual per-event listener-array order**, using `fn === original` or `fn === attached`; detach that one. With prepends, this need not be the latest call chronologically. Unknown/Tier0/sibling listeners are untouched and return the facade as a no-op. Never call raw removal with an unowned function. |
| `removeAllListeners(event?)` | Iterate only this scope's records for the specified event, or all its records when omitted. **Never call raw `removeAllListeners`.** Tier0 and siblings are unchanged. |
| `listeners(event)` | Return a fresh array of this scope's original functions in actual registration order, excluding detached/fired records. No Tier0 identities leak. |
| `rawListeners(event)` | Return a fresh array of this scope's attached wrappers, including once wrappers. Each wrapper has `.listener === original`; no foreign wrappers leak. |
| `listenerCount(event,fn?)` | Count only this scope's records; when `fn` is supplied count matches by original/attached identity. |
| `eventNames()` | Return only events with active records owned by this scope. |
| `newListener` / `removeListener` meta-events | Emit on a scope-local meta-emitter with original identities. Do not forward the real client's meta-events, which would expose Tier0 registrations and wrappers. |
| Static `events.once` / `events.on` | Not part of the compatibility surface: use `intercept` or pass the scope signal explicitly and test the helper. Parent unmount removes scoped listeners but cannot be assumed to settle arbitrary helper-created Promises/iterators without that signal. |
| `setMaxListeners` | Reject `SharedMutationError`: it changes shared emitter policy. A scope-local advisory cap may be offered separately. `getMaxListeners` does not authorize mutation. |
| `emit` | Not delegated to the real client. Module-local events are emitted only on the mount handle's separate event interface. |

**Event-vs-listener identity rule:** an event name identifies a channel; a function object identifies a registration only when paired with that event and a distinct record. The same function may be registered repeatedly and on multiple events. `off('x',fn)` must not remove `fn` from `'y'`, all `'x'` registrations, or a Tier0 `'x'` registration. `rawListeners` identity is not `listeners` identity for one-shot registrations.

**Unmount-during-emit rule:** Node's copied emit array can still invoke a listener removed earlier in that same emit (Node Events, `removeListener`, URL above, accessed 2026-12-15). **[I]** The scoped wrapper additionally checks `record.active && scope === MOUNTED && record.generation === scope.activeGeneration` at invocation, so an unmount/pause earlier in the emit suppresses the scoped callback and an old generation cannot run after resume. This deliberate stronger isolation differs from raw Node timing and requires a conformance test.

### 2.2 Error containment for listeners and async work

**[V]** Node's default `captureRejections` is false; an async listener's rejection is problematic without an attached handler, and unhandled `'error'` events can terminate the process (Node Events, “Capture rejections of promises” and “Error events,” https://nodejs.org/docs/latest-v24.x/api/events.html, accessed 2026-12-15). Mineflayer's own wait helper catches predicate exceptions because a throw inside client emission can unwind packet receiving (`mineflayer@4.39.0:lib/promise_utils.js:L51-L67`).

**[I]** Scoped wrappers:

1. invoke `original.call(facade,...args)` so `this` never reveals the raw client;
2. catch synchronous exceptions and route them to the mount's `moduleError` settlement policy instead of throwing through NMP's deserializer;
3. if the return value is thenable, attach a rejection handler without changing the caller-visible promise;
4. default to `UNMOUNTING` for a failed module, while designated fatal errors request bot-wide recovery/disconnect;
5. suppress post-unmount fulfillment side effects. Arbitrary already-running user promises cannot be forcibly cancelled or have their remote effects undone.

### 2.3 Timer, immediate, next-tick, and AbortController ownership

**[V]** Node `setTimeout` and `setInterval` return `Timeout`; `setImmediate` returns `Immediate`; corresponding clear methods cancel future callbacks. `Timeout` supports `ref`, `unref`, `refresh`, `close`, and `Symbol.dispose`; `Immediate` supports `ref`, `unref`, and `Symbol.dispose`. Promisified timers accept an `AbortSignal` and reject with `AbortError` when cancelled (Node Timers, class sections, “Scheduling timers,” “Cancelling timers,” and “Timers Promises API,” https://nodejs.org/docs/latest-v24.x/api/timers.html, accessed 2026-12-15). `AbortController.abort(reason)` emits one abort event, and Node recommends `{once:true}` abort listeners to avoid leaks (Node Globals, `AbortController` and `AbortSignal`, https://nodejs.org/docs/latest-v24.x/api/globals.html, accessed 2026-12-15).

| Resource | Proposed ownership semantics [I] |
|---|---|
| `setTimeout` | Track handle. Remove it from the registry before its one-shot callback; callback checks active state. Unmount clears it. |
| `setInterval` | Track until explicitly cleared/unmounted. Pause clears future ticks and does not enqueue a catch-up burst on resume. |
| `setImmediate` | Track and clear on unmount. If already executing, its active guard prevents new writes/listeners. |
| `ref/unref/refresh/close` | Return a scoped handle facade wrapping a hidden raw handle; every method checks ownership/active state. `refresh` after unmount throws instead of resurrecting it. Raw handles never escape. |
| Numeric timeout IDs | Not accepted by scoped clear methods: Node permits primitive IDs, but accepting guessed integers could clear Tier0's timers. This is a documented compatibility restriction. |
| `clearTimeout/clearInterval/clearImmediate` | Cancel only if the supplied handle belongs to this scope; otherwise no-op. No delegation with unknown handles. |
| `process.nextTick` / microtasks | Cannot be cancelled; scoped wrappers capture the active generation and suppress stale callbacks even if a later generation has resumed. Account for pending callbacks rather than pretending they have timer handles. |
| `timers/promises` | Compose caller and scope signals; abort on unmount. Async interval iterators are closed on unmount. |
| Scope `AbortController` | Two levels: a mount-lifetime controller aborted only by unmount/disconnect, and an active-generation controller aborted on pause. Resume creates a new active generation/controller; stale async work cannot revive. External abort listeners use `{once:true}` and are removed on settlement. |
| External `AbortSignal` | Link with an owned, removable abort listener or `AbortSignal.any`; do not monkey-patch the caller's signal. Abort reason becomes the waiter's rejection reason. |
| `AsyncResource`/diagnostics | Optional diagnostics only. They are not proof that all resources are destroyed and are not the ownership mechanism. |

**[I]** Every listener, timer, immediate, and microtask wrapper captures its registration generation, not just a mounted Boolean. Timer return types are structural: facades expose the allowed `NodeJS.Timeout`/`Immediate` methods while raw handles remain closed over. `Symbol.dispose` and primitive-ID conversion are either guarded or unsupported; they cannot bypass the active-state check. For aborts, prefer the tracked `scope.onAbort` helper. A caller that directly uses `signal.addEventListener` must use `{once:true}` as Node recommends; the scope cannot introspect/remove arbitrary EventTarget registrations, but aborts its signals once and releases its own references.

**[V]** `AsyncLocalStorage` propagates context through normal async operations but can lose context with custom thenables/callback APIs; `AsyncResource` can associate such operations, and `AsyncLocalStorage.disable()` is required for collection of the instance (Node Asynchronous Context Tracking, introduction, `run`, “Troubleshooting: Context loss,” and `disable`, https://nodejs.org/docs/latest-v24.x/api/async_context.html, accessed 2026-12-15). Low-level `async_hooks` is experimental and carries safety/performance warnings (Node Async Hooks, overview and error handling, https://nodejs.org/docs/latest-v24.x/api/async_hooks.html, accessed 2026-12-15).

**[I]** Use `AsyncLocalStorage` only to label diagnostics and reinforce attribution around module callbacks. The actual write guard uses a closure-held, unforgeable scope token plus `(botEpoch,mountId,activeGeneration)` checked synchronously at the arbiter. Context loss must never turn into an unowned write. No global async-hook tracking is needed for correctness.

### 2.4 Pause, resume, unmount, and async settlement

| State | Inbound callbacks | Outbound calls | Timers/waiters | Resources retained |
|---|---|---|---|---|
| `MOUNTED` | Delivered | Allowed only for granted packet/channel capabilities and current epoch/PLAY state | Active | Scope registries and module state |
| `PAUSED` | Dropped, not buffered | `LeaseRevokedError` | Cleared/aborted | Deliberately retained module state only; resume requires same epoch |
| `UNMOUNTING` | Stopped/detached | New calls fail; only explicit cleanup packets through arbiter | Aborted and rejected | Held until bounded quiescence and detach complete |
| `UNMOUNTED` | None | `ScopeUnmountedError` | None | Registries/references released; handle retains only terminal report |
| physical `DISCONNECTED` | None | `DisconnectedError`; no restoration packets | Rejected with disconnect reason | All scopes terminal; raw Tier0 close handler remains its owner |

**[I]** `pause()` is reversible only within the same physical epoch; it aborts the current active-generation signal, increments the generation on resume, and installs a fresh active signal while preserving the mount-lifetime signal. It never queues inbound events for later replay. `unmount()` is idempotent and permanent. Its sequence is:

1. synchronously revoke the outbound lease and reject new work;
2. abort active and mount-lifetime signals, clear timers/immediates, and detach ordinary listeners;
3. stop/reject interceptors and admission waiters;
4. let the module perform **bounded, capability-restricted cleanup** (for example restore an owned sneak state), while Tier0—not the removed listener—continues any required correlation;
5. release logical channel registrations and memory reservations only after cleanup, then mark `UNMOUNTED` and resolve `done` with a report containing all cleanup errors.

A disconnect skips step 4's network writes. An accepted remote operation whose outcome is not observed is reported `unknown`, not automatically retried. `done` always settles; `unmount()` returns the report and does not hang indefinitely behind an arbitrary user promise.

### 2.5 Outbound ownership and channel rules

**[I]** The arbiter evaluates every semantic/raw/chat/channel request in one synchronous main-thread turn:

`live facade epoch` → `mount state` → `current application lease` → `current protocol state` → `capability/packet allowlist` → `reserved-packet denylist` → `payload and memory validation` → `single local acceptance sequence` → real NMP write.

Reserved Tier0 traffic (keepalive, configuration acknowledgements, teleport confirmation, tick cadence, chunk-batch replies, signing/last-seen acknowledgements, and physical end) is never module-writable; report 04's reserved set remains authoritative. `writeRaw` is absent from the default facade. Channel registration is logical and reference-counted by Tier0; a channel write must be within the current application lease and an owned channel, and still passes the `custom_payload` guard. Accepted means submitted to the real client only—not processed by the server.

### 2.6 Scoped facade TypeScript sketch [I]

These declarations describe semantics above; they are not NMP types.

```ts
type EventKey = string | symbol
type Listener = (...args: any[]) => unknown
type ScopeState = 'MOUNTED' | 'PAUSED' | 'UNMOUNTING' | 'UNMOUNTED'
type RemoteDisposition = 'not-submitted' | 'accepted' | 'unknown'

interface ScopeError extends Error {
  code: 'SCOPE_UNMOUNTED' | 'SCOPE_PAUSED' | 'DISCONNECTED' |
    'LEASE_REVOKED' | 'SHARED_MUTATION' | 'PROTOCOL_CAPABILITY'
  epoch?: bigint
  mountId?: string
  remoteDisposition: RemoteDisposition
}
```

```ts
interface MountReport {
  mountId: string
  state: 'UNMOUNTED'
  reason: unknown
  errors: readonly Error[]
  remoteDisposition: RemoteDisposition
}

interface MountHandle<M = unknown> {
  readonly module: M
  readonly mountId: string
  readonly epoch: bigint
  readonly activeGeneration: bigint // increments after every pause/resume cycle
  readonly state: ScopeState
  readonly signal: AbortSignal // mount lifetime; aborted only on unmount/disconnect
  readonly done: Promise<MountReport>
  pause(reason?: unknown): Promise<void>
  resume(): Promise<void>
  unmount(reason?: unknown): Promise<MountReport>
}
```

```ts
interface ScopedTimerApi {
  setTimeout(fn: Listener, ms?: number, ...args: any[]): NodeJS.Timeout
  setInterval(fn: Listener, ms?: number, ...args: any[]): NodeJS.Timeout
  setImmediate(fn: Listener, ...args: any[]): NodeJS.Immediate
  clearTimeout(handle: NodeJS.Timeout): void
  clearInterval(handle: NodeJS.Timeout): void
  clearImmediate(handle: NodeJS.Immediate): void
}
```

```ts
interface OutboundCapability {
  write(name: string, params: unknown): Promise<WriteReceipt>
  writeRaw(body: Uint8Array): Promise<WriteReceipt>
  writeChannel(channel: string, params: unknown): Promise<WriteReceipt>
  end(reason?: unknown): Promise<MountReport>
}

interface ScopedClientProxy extends ScopedTimerApi, OutboundCapability {
  on(event: EventKey, fn: Listener): this
  addListener(event: EventKey, fn: Listener): this
  once(event: EventKey, fn: Listener): this
  prependListener(event: EventKey, fn: Listener): this
  prependOnceListener(event: EventKey, fn: Listener): this
  off(event: EventKey, fn: Listener): this
  removeListener(event: EventKey, fn: Listener): this
  removeAllListeners(event?: EventKey): this
  listeners(event: EventKey): Listener[]
  rawListeners(event: EventKey): Listener[]
  listenerCount(event: EventKey, fn?: Listener): number
  eventNames(): EventKey[]
  readonly state: ScopeState
  readonly activeGeneration: bigint
  readonly signal: AbortSignal // current active generation; replaced on resume
}
```

**[I]** Deliberately absent: raw `emit`, unrestricted socket/serializer access, and raw `unregisterChannel`. `OutboundCapability.write` accepts only arbiter-allowed packet names. `writeRaw` rejects `ProtocolCapabilityError` by default; after unmount it rejects `ScopeUnmountedError` before inspecting bytes. `writeChannel` requires an owned logical channel and current lease. `end` invokes only the owning mount's idempotent local unmount and returns `MountReport`; it never calls real `client.end`. After unmount, `write`, `writeRaw`, and `writeChannel` return rejected Promises with the lifecycle error and perform no I/O, while `end` returns the cached terminal report without any physical action.

## 3. Raw chat and commands

### 3.1 What stock NMP already owns

**[V]** For signed-chat versions NMP's play setup imports and installs `src/client/chat.js`; that module imports `processNbtMessage` from `prismarine-chat` at module load (`minecraft-protocol@1.68.0:src/client/play.js:L1-L3,L89-L110`; `minecraft-protocol@1.68.0:src/client/chat.js:L1-L5`). Mineflayer separately constructs `prismarine-chat` with its full bot registry (`mineflayer@4.39.0:lib/plugins/chat.js:L8-L13`). Therefore:

- **[I]** A raw module can avoid **new** `prismarine-registry`/`prismarine-chat` imports by consuming decoded packet fields and exposing only IDs/plain text.
- **[V/I]** A process using stock NMP `createClient` on signed-chat versions has **already loaded `prismarine-chat`** through NMP. “Zero prismarine-chat loaded” requires the custom Tier0 setup discussed in report 01, not merely deleting an import from the raw module.
- **[I]** Full signed chat should delegate to the existing Tier0 chat owner. A second independent raw chain is forbidden because signature sessions, seen-message state, and automatic acknowledgement writes would diverge.

**[V]** NMP creates a chat session only when profile keys and a cipher exist and the selected profile matches the client UUID; it then sends `chat_session_update` (`minecraft-protocol@1.68.0:src/client/play.js:L14-L29`). Its `canSign` tests both `profileKeys` and `_session` for commands, and message signatures use the same condition (`minecraft-protocol@1.68.0:src/client/chat.js:L413-L425,L446-L456`). `disableChatSigning` is rejected when the server enforces secure chat (`minecraft-protocol@1.68.0:src/client/play.js:L89-L95`). **[I]** Lack of keys/session produces unsigned packets; it does not prove that a particular server will accept them.

### 3.2 Outbound packet matrix, 1.19.3–26.1 [V]

All commands below have **no leading slash on the wire**; NMP strips the first `/` (`minecraft-protocol@1.68.0:src/client/chat.js:L407-L413`). `acknowledged` is a three-byte bitset and `timestamp`/`salt` are `i64` in the cited schemas.

| Minecraft schema range | Unsigned command | Signed-capable command | Ordinary chat message | Primary schema evidence |
|---|---|---|---|---|
| 1.19.3–1.20.2 | `chat_command {command,timestamp,salt,argumentSignatures:[],messageCount,acknowledged}` | Same packet, with argument signatures when available | `chat_message {message,timestamp,salt,signature?,offset,acknowledged}` | `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L5264-L5361`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L5732-L5829` for outbound continuity |
| 1.20.3–1.20.4 | Same full `chat_command` shape | Same packet | Same `chat_message` shape | `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L6010-L6107` |
| 1.20.5–1.21.4 | **`chat_command {command}` only** | `chat_command_signed {command,timestamp,salt,argumentSignatures,messageCount,acknowledged}` | Same optional-signature `chat_message`; no checksum yet | `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L7473-L7579`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L8220-L8326` |
| 1.21.5–26.1 | `chat_command {command}` only | `chat_command_signed` as above **plus `checksum:u8`** | `chat_message` as above **plus `checksum:u8`** | `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L8609-L8723`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10578-L10692` |

**[V]** The feature data independently marks the signed-command packet split from 1.20.5 and chat global-index/checksum from 1.21.5 (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L160-L165,L1011-L1016`). NMP chooses `chat_command_signed` only when that feature exists **and** `canSign`; otherwise it chooses `chat_command`, while constructing a superset object that the active serializer reduces to the schema (`minecraft-protocol@1.68.0:src/client/chat.js:L413-L426`). **[I]** A raw module should construct only the exact fields for its version rather than depend on extra fields being ignored.

**[V]** NMP's unsigned ordinary message writes `signature:undefined`; its acknowledgements and pending count are still included, and pending is reset after sending (`minecraft-protocol@1.68.0:src/client/chat.js:L446-L457`). Unsigned inbound signatures are not added to the 20-entry invalidation ring because its `push` returns false for a missing signature (`minecraft-protocol@1.68.0:src/client/chat.js:L598-L610`). Signed `player_chat` handling can also emit `message_acknowledgement` automatically (`minecraft-protocol@1.68.0:src/client/chat.js:L195-L233`).

**[V]** `getAcknowledgements` walks the last-seen ring, builds a three-byte bitset, and returns signatures for signing; 1.21.5's checksum uses Java `Arrays.hashCode`-style 31-multiplication over signature bytes and the last-seen set, coercing a zero final byte to 1 (`minecraft-protocol@1.68.0:src/client/chat.js:L382-L405`; `minecraft-protocol@1.68.0:src/datatypes/checksums.js:L1-L20`). **[I]** Zero-filled acknowledgements/checksum are valid only when they describe the actual state, not as universal placeholders.

### 3.3 Signed commands are not just another packet shape

**[V]** NMP learns which argument to sign by walking `declare_commands` and recording only nodes whose parser is `minecraft:message`; `signaturesForCommand` splits the command on spaces and signs that argument slice (`minecraft-protocol@1.68.0:src/client/chat.js:L334-L375`). Session signing includes the sender/session UUIDs, monotonically incremented session index, salt, timestamp, UTF-8 length, message, and previous-message signatures (`minecraft-protocol@1.68.0:src/client/chat.js:L494-L535`). Incoming `player_chat` verification also uses session state and a seven-minute expiry check (`minecraft-protocol@1.68.0:src/client/chat.js:L5-L5,L195-L225`).

| Proposed mode [I] | Permitted behavior | Forbidden overclaim |
|---|---|---|
| `delegate` (default) | Call the singular Tier0 `ChatService`; it owns profile/session keys, command-tree metadata, last-seen chain, checksums, and write ordering. | Do not create a second `_signedChat` chain in Tier1/Tier2. |
| `unsigned-raw` | Emit only the version-correct unsigned forms above, with acknowledgements derived from the same Tier0 inbound chain. | Do not claim compatibility with `enforcesSecureChat`, do not invent signatures, and do not assume acceptance from a successful local serialization. |
| disabled | Reject chat/command calls with `ProtocolCapabilityError`. | No fallback to legacy `chat` on 1.19.3+. |

**[I]** `sendChat` and `runCommand` return a local `WriteReceipt` containing the acceptance sequence, actual packet name, and `signed:'yes'|'no'|'unknown'`. They never retry automatically after an uncertain disconnect. A raw command API rejects an empty command and strips exactly one caller-supplied leading `/`; chat splitting is opt-in policy, not silently copied from Mineflayer. Mineflayer itself uses a configurable/default 256-code-unit modern limit and splits strings (`mineflayer@4.39.0:lib/plugins/chat.js:L8-L10,L164-L185`), which is implementation behavior rather than proof every server has identical limits.

### 3.4 Inbound packet and component matrix [V]

NMP/minecraft-data calls the disguised-chat packet **`profileless_chat`**; the wiki calls the corresponding display section “Disguised Chat Message” (stable protocol revision, https://minecraft.wiki/w/Java_Edition_protocol/Packets?oldid=3488593#Disguised_Chat_Message, accessed 2026-12-15). There is no literal `packet_disguised_chat` in the installed target schemas; for example 1.19.3 and 26.1 define `packet_profileless_chat` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L2506-L2528`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6843-L6865`).

| Range | `system_chat` | `player_chat` component fields | `profileless_chat` | Chat type |
|---|---|---|---|---|
| 1.19.3–1.20.2 | `content:string` JSON text component + `isActionBar:bool` | `plainMessage:string`; optional `unsignedChatContent:string`; `networkName:string`; optional target string | `message`, `name`, optional `target` are strings | `type:varint` |
| 1.20.3–1.20.6 | `content:anonymousNbt` + action-bar bool | `plainMessage` stays string; unsigned content, sender, target become `anonymousNbt` | Message/name/target become `anonymousNbt` | `type:varint` |
| 1.21–1.21.4 | NBT as above | NBT as above | NBT as above | `type:ChatTypesHolder`, either registry reference or inline chat-type data |
| 1.21.5–26.1 | NBT as above | Adds leading `globalIndex:varint`; other component fields stay NBT | NBT as above | `ChatTypesHolder` |

Evidence: 1.19.3 system/player/profileless definitions at `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L3392-L3476,L4423-L4434,L2506-L2528`; 1.20.2 JSON continuity at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L3757-L3841`; 1.20.3 NBT conversion at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L3000-L3022,L3904-L3988,L5028-L5039`; holder shape at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L4391-L4436,L5475-L5489`; global index and latest NBT shapes at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L5233-L5265,L6283-L6371,L7698-L7709` and `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7977-L8065,L9461-L9472`. The feature cutoffs are also explicit (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L168-L181`).

**[V]** NMP normalizes NBT fields back to JSON strings by calling `processNbtMessage`; that helper simplifies typed NBT, JSON-stringifies it, and special-cases `id` integer arrays into UUID hex (`minecraft-protocol@1.68.0:src/client/chat.js:L30-L34`; `prismarine-chat@1.13.0:index.js:L553-L570`). It emits `systemChat` and `playerChat`; profileless chat is emitted as unsigned `playerChat` (`minecraft-protocol@1.68.0:src/client/chat.js:L143-L175,L195-L210`). Mineflayer then uses registry-backed `ChatMessage.fromNetwork` for client-side chat decoration and `fromNotch` for system messages (`mineflayer@4.39.0:lib/plugins/chat.js:L111-L143`). **[I]** A parser consuming raw packet events sees typed anonymous NBT; a parser consuming NMP's high-level events sees normalized JSON strings. The adapter must not JSON-parse the former blindly or NBT-simplify the latter twice.

### 3.5 Tiny component parser: useful subset and exact limits [I]

The raw module should always retain `rawComponent` and return a `ComponentView` with explicit completeness/issues. Plain text is best-effort presentation, never a lossless round trip.

```ts
interface ComponentIssue {
  code: 'depth-limit' | 'node-limit' | 'output-limit' | 'invalid' |
    'translation' | 'dynamic-content' | 'style-or-event'
  path: readonly (string | number)[]
}

interface ComponentView {
  readonly rawComponent: unknown
  readonly text: string
  readonly complete: boolean
  readonly issues: readonly ComponentIssue[]
}
```

```ts
interface ComponentParserOptions {
  maxDepth?: number       // proposed default 8, not a protocol limit
  maxNodes?: number       // proposed default 4096
  maxOutputCodeUnits?: number // proposed default 4096
  stripLegacyFormatting?: boolean
  translate?: (key: string, args: readonly ComponentView[]) => string | undefined
}

interface ComponentParser {
  parseJson(text: string): ComponentView
  parseAnonymousNbt(value: unknown): ComponentView
  parseNormalized(value: unknown): ComponentView
}
```

**[V]** The proposed defaults mirror `prismarine-chat`'s depth 8/output 4096 caps, but those are library limits, not protocol guarantees (`prismarine-chat@1.13.0:index.js:L6-L7,L338-L369`). **[I]** The parser's bounded traversal supports:

1. JSON `null`, booleans/numbers/strings, root arrays, and objects; invalid JSON becomes an issue plus the original string rather than a throw in the packet path.
2. Anonymous-NBT `string` as literal text, `compound` as an object, `list` as an array, and primitive numeric/boolean tags as their values. `end`/null maps to no component. Typed arrays and unexpected list element types remain raw and produce `invalid` when they cannot be rendered safely.
3. `text` (including the empty-key compatibility form), concatenated `extra`, and nested components. No recursive `JSON.stringify` of unbounded server objects is required.
4. `selector` and `keybind` as their literal selector/key names and `score` as a marked placeholder. These strings are **not** resolved entity/key/score values.
5. Optional stripping of legacy `§` color/style codes; click/hover/style data remains only in `rawComponent` and raises `style-or-event` if the caller asks for semantic completeness.

| Input | Best-effort output | Why `complete` can be false |
|---|---|---|
| Plain `text`/`extra` tree | Concatenated text | None, if limits are not hit and no other semantics are requested |
| `translate` + `with` + caller dictionary | Caller-supplied translation | Without a dictionary, emit a marked key/argument placeholder; no built-in locale is loaded |
| `fallback` translatable | Only a small documented `%s`/`%n$s`/`%%` formatter may be used | Otherwise preserve a marked placeholder; do not imitate Java `String.format` incompletely |
| `selector`, `keybind`, `score` | Literal/placeholder | No world entity, client key mapping, or scoreboard is queried |
| `nbt`, `block`, `entity`, `storage` content | Marked unsupported placeholder | Requires storage/world/NBT resolution |
| Dynamic `player_chat.type` | Expose plain content and sender/target separately | Without registry/chat-type decoration, vanilla `<sender> message`/whisper formatting is not reconstructed |
| Signed/unsigned fields | `verified` only when supplied by Tier0's trusted chat adapter | Parsing text cannot verify signatures, timestamps, or chain integrity |

**[I]** `complete === true` means only that the requested plain-text subset was traversed without limits or unresolved content. It never means secure-chat verification or vanilla-equivalent rendering. Depth/node/output caps are failure-visible (`issues`) rather than silently presenting a truncated message as complete. NMP has already allocated/decoded the component before this parser runs, so these caps bound **additional** parser work, not total network/NBT memory.

### 3.6 Chat API and event sketch [I]

```ts
interface WriteReceipt {
  readonly epoch: bigint
  readonly sequence: bigint
  readonly packetName: string
  readonly signed: 'yes' | 'no' | 'unknown'
  readonly remoteDisposition: 'accepted'
}

interface ChatCapability {
  sendChat(text: string, options?: { signal?: AbortSignal }): Promise<WriteReceipt>
  runCommand(command: string, options?: { signal?: AbortSignal }): Promise<WriteReceipt>
}
```

```ts
interface LiteChatEvent {
  readonly kind: 'system' | 'player' | 'disguised'
  readonly actionBar: boolean
  readonly epoch: bigint
  readonly sequence: bigint
  readonly packet: Readonly<Record<string, unknown>>
  readonly component?: ComponentView
  readonly plainMessage?: string
  readonly senderName?: ComponentView
  readonly targetName?: ComponentView
  readonly senderUuid?: string
  readonly globalIndex?: number
  readonly verified?: boolean
}
```

**[I]** `LiteChatEvent.packet` is read-only and budgeted; `component` may be absent for a plain-only path. `verified` comes only from Tier0's chat verification adapter and is not inferred from the presence of a signature. Outbound chat belongs to the current application lease; inbound chat observation may use `read-only` coexistence during Tier2. The same Tier0 chat owner services the Tier2 RPC so there is still one signature/acknowledgement chain.

## 4. Raw chest/window module

### 4.1 Packet/layout facts

**[V]** In every target range, `open_window` carries `windowId`, `inventoryType`, and `windowTitle`; `window_items` carries `windowId`, `stateId`, full `items`, and `carriedItem`; `set_slot` carries `windowId`, `stateId`, `slot`, and `item`; `window_click` carries window/state/click/mode plus predicted changed slots and cursor; `close_window` carries only `windowId`. Representative full definitions are at `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L2334-L2423,L5665-L5723` and `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6536-L6608,L7899-L7914,L10777-L10841`.

| Range | Title and full inbound stack | Outbound `window_click` stack representation | Version evidence [V] |
|---|---|---|---|
| 1.19.3–1.20.2 | Title JSON `string`; `slot {present:bool,itemId?,itemCount:i8,nbtData:optionalNbt}` | Full `slot` for every changed item and `cursorItem` | `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L63-L99,L2343-L2385,L5665-L5714`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L144-L180,L2707-L2787,L6133-L6188` |
| 1.20.3–1.20.4 | Title `anonymousNbt`; stack still present/NBT but `nbtData:anonOptionalNbt` | Full `slot` | `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L144-L180,L2837-L2917,L6411-L6460` |
| 1.20.5–1.20.6 | Title NBT; **`Slot` structured components**, `itemCount:i8`, added/removed component arrays | Full `Slot` | `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L1285-L1349,L3994-L4057,L5148-L5163,L7659-L7708`; 1.20.6 uses this protocol path (`minecraft-data@3.119.0:minecraft-data/data/dataPaths.json:L1426-L1451`) |
| 1.21–1.21.4 | Full structured-component `Slot`; `itemCount:varint` in 1.21.1/1.21.4 | Full `Slot`; `windowId:ContainerID` (`varint`) | `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L1351-L1415`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L1607-L1671,L8410-L8459` |
| 1.21.5–26.1 | Full structured-component `Slot` remains on `window_items`/`set_slot` | **`option<HashedSlot>`** for each changed item and cursor. Hashes are `i32`; item ID/count and removed component types remain explicit | `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L1944-L2061,L4993-L5056,L8807-L8862`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L2265-L2431,L6545-L6608,L10777-L10832` |

**[V]** `stateIdUsed` applies from 1.17.1 onward; legacy transaction packets are only marked through 1.16.5 (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L1123-L1128,L1219-L1224`). The protocol documentation says a click uses the last state ID from `window_items` or `set_slot`; prediction mismatches produce correcting slot updates, while a state-ID mismatch produces a full content resynchronization (stable revision, “Set Container Content,” “Set Container Slot,” and “Click Container,” https://minecraft.wiki/w/Java_Edition_protocol/Packets?oldid=3488593#Click_Container, accessed 2026-12-15). **[I]** The raw module must not wait for a legacy `transaction` acknowledgement on these versions.

**[V]** Modern `minecraft-data` paths still alias `windows` to `pc/1.16.1` through 26.1 (`minecraft-data@3.119.0:minecraft-data/data/dataPaths.json:L1217-L1232,L1561-L1586,L1723-L1748`), whose `windows.json` has no modern `generic_9xN` layout table (`minecraft-data@3.119.0:minecraft-data/data/pc/1.16.1/windows.json:L1-L229`). `prismarine-windows` supplies the modern mapping: `generic_9x1` through `generic_9x6` have sequential type IDs after the inventory entry, `N*9` container slots, then 36 player-inventory slots (`prismarine-windows@2.10.0:index.js:L6-L18`). Therefore a chest-only raw adapter may use this minimal table, but must not pretend the modern data was present in `windows.json`:

| `inventoryType` [V from same `prismarine-windows` lines] | Container kind | Container slots | Total slots | Player-inventory range |
|---:|---|---:|---:|---|
| 0 | `minecraft:generic_9x1` | 9 | 45 | 9–44 |
| 1 | `minecraft:generic_9x2` | 18 | 54 | 18–53 |
| 2 | `minecraft:generic_9x3` | 27 | 63 | 27–62 |
| 3 | `minecraft:generic_9x4` | 36 | 72 | 36–71 |
| 4 | `minecraft:generic_9x5` | 45 | 81 | 45–80 |
| 5 | `minecraft:generic_9x6` | 54 | 90 | 54–89 |

**[I]** The built-in chest module should reject other window types instead of guessing their slot semantics. `open_window` has no slot count in these schemas; the type table supplies it. Item IDs and component payloads can be preserved without constructing a full registry. Optional item-name resolution is a separate caller-provided resolver.

### 4.2 Cursor and direct player-inventory updates

**[V]** `set_cursor_item {contents:Slot}` and `set_player_inventory {slotId:varint,contents:Slot}` are present in 1.21.3 and remain through 26.1 (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L6666-L6676,L6927-L6937`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8766-L8773,L9015-L9026`). Mineflayer has a `set_player_inventory` listener but no `set_cursor_item` listener in this snapshot (`mineflayer@4.39.0:lib/plugins/inventory.js:L800-L851`; the complete client listener list includes `window_items`/`set_slot` but not `set_cursor_item`, `mineflayer@4.39.0:lib/plugins/inventory.js:L34-L38,L707-L851`).

**[V]** Mineflayer comments that 1.21.9+ uses `set_player_inventory` for server-initiated changes and maps vanilla inventory indices to window-zero indices: 0–8→36–44, 9–35 unchanged, 36–39→`44-slotId`, 40→45 (`mineflayer@4.39.0:lib/plugins/inventory.js:L800-L814`). The schema's earlier 1.21.3 presence means that comment is evidence about **server usage**, not packet introduction. The protocol documentation also warns that this direct packet has no state ID and uses player-inventory, not container-window, indices (stable revision, “Set Player Inventory Slot,” https://minecraft.wiki/w/Java_Edition_protocol/Packets?oldid=3488593#Set_Player_Inventory_Slot, accessed 2026-12-15).

**[I/U]** The raw model handles both direct packets whenever their schema exists, updates cursor independently, and applies the exact slot conversion above. Whether a particular server/version uses `set_player_inventory` for `/give`, close restoration, or another operation remains a live-capture question; packet existence alone does not prove usage.

### 4.3 Open/update/close lifecycle [I]

```text
NO_WINDOW
  open_window ------------------> AWAITING_FULL_ITEMS
  window_items (early, id new) -> AWAITING_OPEN
AWAITING_FULL_ITEMS + full items -> READY
AWAITING_OPEN + open_window -----> READY
READY + window_items/set_slot ---> READY (replace/patch, update stateId)
READY + click -------------------> CLICKING (serialized FIFO)
CLICKING + correction/full sync --> READY (or remain CLICKING until barrier)
READY + server close ------------> CLOSED (vanilla closes active window)
READY + owned client close ------> CLOSING -> CLOSED (keep trailing sync context)
ANY + login/respawn/disconnect ---> NO_WINDOW (no late packet write)
```

**[V]** Mineflayer deliberately buffers `window_items` that arrives before `open_window` and delays `windowOpen` until slot data exists (`mineflayer@4.39.0:lib/plugins/inventory.js:L717-L744,L820-L850`). It also retains `lastClosedWindow`, copies the container's player-inventory region on close, handles trailing updates, and clears stale state on login/respawn (`mineflayer@4.39.0:lib/plugins/inventory.js:L41-L45,L433-L455,L757-L776,L784-L850`). The protocol documentation says vanilla ignores the provided ID on a server-forced close and closes the active window (stable revision, “Close Container,” https://minecraft.wiki/w/Java_Edition_protocol/Packets?oldid=3488593#Close_Container, accessed 2026-12-15).

**[I]** Required state-machine rules:

1. Store early full snapshots by `(epoch,windowId)` and emit `windowReady` only after both open metadata and a full snapshot. Bound pending IDs and item/component bytes.
2. Keep per-window `stateId` as the **latest received**, not a locally incremented value. Serialize clicks per window; a new click captures current state ID and predicted state at acceptance.
3. Apply full snapshots atomically; patch valid slot indices only. Reject/log out-of-range data rather than growing arrays without limit.
4. On client close, send at most one owned `close_window`, retain a bounded trailing-sync context, and mirror the container's player-inventory region into window zero. On a new open or respawn generation, invalidate the old context so ID reuse cannot attach stale items.
5. On server close, close the active model as vanilla does. On disconnect/configuration, invalidate all window state and reject pending clicks without sending close.
6. `set_cursor_item` updates cursor even when no full snapshot is arriving; `carriedItem` in a full snapshot replaces it. `set_player_inventory` updates only its mapped player slot and does not advance a container state ID.
7. The chest unmount policy may be `discard` (detach writes and release the model) or `close-if-owned` (one bounded cleanup close through the arbiter before release). Never automatically close a window opened by Tier2 or another scope.

### 4.4 Click prediction, synchronization, and timeout semantics [I]

| Concern | Proposed contract |
|---|---|
| Supported initial subset | Generic chest observation, close, left/right pickup (`mode:0`, buttons 0/1), outside-drop, and explicitly tested shift-click (`mode:1`). Other modes return `UnsupportedClickMode` until their local prediction is implemented and tested. |
| Prediction | Maintain old/new full stacks for every changed slot and cursor. Do not send stale items from a different state ID or a previous window generation. |
| Empty/full representations | Before 1.20.5 use `present:false`; from 1.20.5 use `itemCount:0`; from 1.21.5 use absent optional hashed slots (`undefined`/`null`), not a zero-ID fake stack. |
| Hashed representation | Use a dedicated `SlotHashAdapter`; no component-bearing click is enabled until its hash generation is verified. Plain empty-component stacks can be represented without invoking that adapter. |
| Acknowledgement | No legacy transaction event is expected. Settle only when the configured correction/full-sync barrier is observed, or reject at timeout with remote outcome `unknown`. |
| Resync | Apply correcting `set_slot`/full `window_items` unconditionally to authoritative state. Offer a bounded `syncWindow`; Mineflayer's source-derived forced no-op uses `stateId:-1,slot:-999,mouseButton:2,mode:5,changedSlots:[]` (`mineflayer@4.39.0:lib/plugins/inventory.js:L853-L869`), but this also needs per-version live validation. |
| Timeout/cancel | `WINDOW_TIMEOUT` is configurable; Mineflayer uses 5000 ms (`mineflayer@4.39.0:lib/plugins/inventory.js:L15-L16`). Cancellation stops new clicks but never blindly resends or reverses an accepted click. |

**[U]** Sending `changedSlots:[]` for a real click is not presented as universally safe: the server compares predictions and may correct/resync, but acceptance depends on operation and server. A tiny chest module must either produce accurate predictions for its supported subset or declare itself read-only. No automatic transfer recursion is attempted after timeout.

### 4.5 Item display, NBT, and Data Components

| Version | Raw item model exposed [I based on V schemas above] | Display-name behavior [I] |
|---|---|---|
| ≤1.20.4 | `itemId`, `itemCount`, optional typed `nbtData`; `present:false` normalizes to null | Inspect legacy `display.Name` only through a bounded helper; otherwise expose no resolved display name |
| 1.20.5–26.1 | `itemId`, `itemCount`, ordered `components`, `removeComponents`; `itemCount:0` normalizes to null | Prefer `custom_name`, then `item_name`, then optional caller resolver; render text with the same limited component parser as chat |
| 1.21.5+ clicks | Additional optional `HashedSlot` wire form with per-component `hash:i32` | Hash values are not display data and never replace full inbound components |

**[V]** The 1.20.5 schema maps `custom_name` and `item_name` to `anonymousNbt`, and lore to an array of anonymous optional NBT (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L196-L223`). Installed `prismarine-item` initializes component arrays with a “TODO: properly implement” comment and maps components in `fromNotch`/`toNotch` (`prismarine-item@1.18.0:index.js:L21-L26,L83-L97,L149-L163`). Its `customName` getter consults `custom_name` and legacy NBT, not `item_name` (`prismarine-item@1.18.0:index.js:L193-L215`). **[I]** The raw module should preserve full raw components and make its own limited display fallback explicit rather than promise parity with item tooltips.

### 4.6 HashedSlot: installed-path serializer probe [E]

**Procedure:** on 2026-12-15, using only installed packages and no server, serialize a 1.21.5 `window_click`, then decode it with NMP's matching serverbound deserializer. This is the exact probe shape (imports abbreviated only by variable names, no custom serializer code):

```js
const Item = require('prismarine-item')('1.21.5')
const id = require('prismarine-registry')('1.21.5').itemsByName.stone.id
const rich = Item.fromNotch({ itemCount: 1, itemId: id,
  components: [{ type: 'max_damage', data: 100 }], removeComponents: [] })
for (const item of [null, new Item(id, 1), rich]) {
  const cursorItem = Item.toNotch(item)
  // createSerializer(isServer:false, play) -> matching deserializer(isServer:true)
  // params: windowId:1,stateId:0,slot:0,mouseButton:0,mode:0,
  //         changedSlots:[],cursorItem
}
```

| Input to `Item.toNotch` | Decoded `cursorItem` observed [E] | Interpretation |
|---|---|---|
| `null` | `{itemId:0,itemCount:0,components:[],removeComponents:[]}` | Present optional hashed stack with zero ID, not the absent cursor produced by `cursorItem:null`/`undefined` |
| Plain stone, no components | `{itemId:1,itemCount:1,components:[],removeComponents:[]}` | Structurally valid for this simple case |
| Stone with full `max_damage:data=100` | `{itemId:1,itemCount:1,components:[{type:'max_damage',hash:0}],removeComponents:[]}` | Full component data was not hashed; the missing hash field serialized as zero |

A second probe showed explicit `cursorItem:undefined` and `cursorItem:null` both decode as absent, while a supplied `{type:'max_damage',hash:123}` round-trips as 123. These outcomes follow the schema/serializer paths cited above and `Item.toNotch` (`prismarine-item@1.18.0:index.js:L83-L97`); NMP creates its protocol serializer directly from the active version schema (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L14-L35,L47-L53`). Mineflayer passes `Item.toNotch(window.selectedItem)` directly as `cursorItem` (`mineflayer@4.39.0:lib/plugins/inventory.js:L628-L638`).

**Conclusion [V/E]:** the installed Mineflayer/`prismarine-item` path does **not** provide a correct general 1.21.5+ hashed-slot adapter. Empty cursor and component-bearing clicks require separate handling. **[U]** This probe proves object/wire shape, not whether a particular live server rejects the malformed values.

**[V/U]** The protocol's slot-data page identifies component hashes as **CRC32C, not CRC32**, but explicitly says checksum generation is undocumented (stable revision, “Hashed format,” https://minecraft.wiki/w/Java_Edition_protocol/Slot_data?oldid=3763756#Hashed_format, accessed 2026-12-15). **[I]** Do not assume ordinary CRC32, CRC32C of JSON, or CRC32C of an arbitrary ProtoDef encoding is correct. Enable component-bearing clicks only after version-tagged vanilla algorithm verification and known-answer tests for defaults, removals, nested components, empty lists, and text/NBT components. Until then, the raw module is limited to read-only observation, close, absent-cursor operations, or carefully tested empty-component cases.

### 4.7 Chest API sketch [I]

```ts
interface LiteItemStack {
  readonly itemId: number
  readonly itemCount: number
  readonly nbtData?: unknown
  readonly components?: readonly unknown[]
  readonly removeComponents?: readonly unknown[]
  readonly display?: ComponentView
}

interface LiteWindow {
  readonly epoch: bigint
  readonly windowId: number
  readonly inventoryType: number
  readonly title: ComponentView
  readonly stateId: number
  readonly slots: readonly (LiteItemStack | null)[]
  readonly carriedItem: LiteItemStack | null
  readonly playerInventoryStart: number
}
```

```ts
interface ClickRequest {
  readonly slot: number
  readonly mouseButton: number
  readonly mode: number
  readonly timeoutMs?: number
  readonly signal?: AbortSignal
}

interface ChestCapability {
  readonly current: LiteWindow | null
  click(request: ClickRequest): Promise<WriteReceipt>
  close(options?: { timeoutMs?: number; signal?: AbortSignal }): Promise<void>
  sync(options?: { timeoutMs?: number; signal?: AbortSignal }): Promise<void>
}
```

**[I]** `LiteWindow` snapshots are immutable and replaced on update; callers do not mutate the model behind the hash/prediction adapter. `click` checks the window generation at admission and settlement. `close` and `sync` never imply that every predicted click was remotely applied.

## 5. Automatic respawn and protocol-level activity module

### 5.1 Respawn schema and trigger [V]

`update_health` is `{health:f32,food:varint,foodSaturation:f32}` in both endpoints of the requested range (`minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L4015-L4030`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8875-L8890`). `client_command.actionId` is a VarInt mapper where **0 = `perform_respawn`**; 26.1 adds enum value 2 but does not change zero (`minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L5597-L5613`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10724-L10741`). The protocol text says action zero is sent when the client is ready to respawn after death (stable revision, “Client Status,” https://minecraft.wiki/w/Java_Edition_protocol/Packets?oldid=3488593#Client_Status, accessed 2026-12-15).

**[V]** Mineflayer handles `update_health`, treats `health <= 0` as death, optionally calls `bot.respawn`, and writes `{actionId:0}` for modern versions (`mineflayer@4.39.0:lib/plugins/health.js:L24-L45`). Its separate `player_loaded` lifecycle is not the respawn request and must remain with Tier0's liveness owner (`mineflayer@4.39.0:lib/plugins/health.js:L11-L22,L36-L39`).

### 5.2 Proposed respawn state machine [I]

```text
UNKNOWN --health>0-------------------------> ALIVE
UNKNOWN --health<=0, PLAY, lease-----------> DEAD_REQUESTED (send once)
ALIVE --health<=0, PLAY, lease-------------> DEAD_REQUESTED (send once)
DEAD_REQUESTED --health>0------------------> ALIVE
DEAD_REQUESTED --respawn--------------------> AWAITING_POSITIVE_HEALTH
AWAITING_POSITIVE_HEALTH --health>0--------> ALIVE
ANY --login/disconnect/unmount--------------> terminal/reset; no write
```

- Only a transition into death may generate an automatic request. Repeated non-positive health in `DEAD_REQUESTED` or `AWAITING_POSITIVE_HEALTH` does not repeatedly send `client_command`.
- A receipt records whether the request was locally accepted. Pause/dehydration preserves that disposition; resuming never blindly repeats an accepted request. If no request was accepted and health is still non-positive, one new request is permitted only after Tier0 owns the application lease again.
- A clientbound `respawn` clears pose/window-related state but does not itself prove positive health. A later positive health update rearms the death edge.
- `NaN` fails the `<=0` comparison; no respawn is inferred from malformed/missing health. Module calls outside PLAY or after disconnect fail closed.
- Manual `respawn()` is distinct from the automatic edge and is also single-flight. There is no timed retry loop.

**[I]** This is intentionally more conservative than calling `bot.respawn()` on every non-positive packet. It avoids duplicate user-visible/state-changing writes and works with report 04's rule that auto-respawn follows the real-time application lease, never historical replay.

### 5.3 Activity (“anti-AFK”) packet facts [V]

These packets describe actions only. **No source here establishes that any pulse prevents an idle kick, bypasses an anti-cheat, or is undetectable.**

| Action | 1.19.3–1.21.1 | 1.21.3–1.21.5 | 1.21.6–1.21.11 | 26.1 |
|---|---|---|---|---|
| Look | `look {yaw:f32,pitch:f32,onGround:bool}` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L5893-L5908`) | `look {yaw,pitch,flags:MovementFlags}` with `{onGround,hasHorizontalCollision}` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L8621-L8629,L8681-L8698`) | Same flags shape (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L10827-L10842`) | Same flags shape (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10992-L11001,L11052-L11067`) |
| Swing arm | `arm_animation {hand:varint}`, main hand 0 in Mineflayer (`minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L6165-L6172`; `mineflayer@4.39.0:lib/plugins/entities.js:L831-L836`) | Same numeric hand (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L9656-L9663`) | Same numeric hand (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L11365-L11373`) | `hand` mapper `{0:main_hand,1:off_hand}` (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L11614-L11630`) |
| Start/stop sneak | `entity_action {entityId,actionId:0/1,jumpBoost:0}` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L6004-L6029`) | Same 0/1 sneak mapping through 1.21.5 (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L9266-L9297`) | **Sneak entries removed**; use `player_input.inputs.shift` bit (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.6/protocol.json:L9596-L9648`) | Same absence and shift bit (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L11202-L11254`) |

**[V]** Feature data explicitly limits `sneakUsesEntityAction` to 1.8–1.21.5 and describes the 1.21.6 shift-bit change (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L1067-L1072`). Mineflayer's generic movement branch uses `player_input` for `newPlayerInputPacket` and `entity_action` otherwise (`mineflayer@4.39.0:lib/plugins/physics.js:L247-L278`); a raw activity module should use the more precise `sneakUsesEntityAction` cutoff for its stated legacy-sneak behavior.

**[V]** Movement updates have separate ownership in Mineflayer: `look`, `position`, `position_look`, and `flying` are emitted by its physics loop, while sneak/sprint are control-state writes (`mineflayer@4.39.0:lib/plugins/physics.js:L103-L139,L158-L205,L247-L278`). It also responds to authoritative clientbound position updates (`mineflayer@4.39.0:lib/plugins/physics.js:L373-L454`). **[I]** Activity pulses must not become a third independent physics writer.

### 5.4 Activity ownership and limits [I]

| Rule | Exact behavior |
|---|---|
| Lease | Pulse only while `MOUNTED`, PLAY, and this module owns the ordinary-activity lease. Suspend before Tier2 COMMIT and on explicit user movement/control. |
| Look | Start from the latest authoritative/accepted pose. Do not send position or alter `onGround`/horizontal-collision to fabricate physics. A look pulse is not a teleport response. |
| Arm | Swing is an isolated application action with no claimed gameplay effect beyond the packet. It is not evidence of an attack, item use, or successful interaction. |
| Micro-sneak | Preserve all other current input bits. Restore only a sneak state this module actually changed, using a cleanup-only packet allowed by the arbiter. Never overwrite another owner's input state. |
| Pause/unmount | Clear timers immediately; no catch-up burst. Finish any owned stop/restore only before the next owner commits, or mark it unresolved on abrupt failure. |
| Server/anti-cheat | No recommended “undetectable” interval/jitter, no guaranteed idle-kick prevention, and no guarantee that sneak/look/arm spam is safe or permitted by server rules. |

**[I]** A safer built-in default is `activity.enabled=false`. Configuration exposes explicit `look`, `arm`, and `microSneak` capabilities independently. A read-only keepalive already exists at Tier0; activity is not a substitute for protocol keepalive, tick-end, teleport, or chunk-batch obligations.

```ts
interface ActivityOptions {
  readonly look?: boolean
  readonly arm?: boolean
  readonly microSneak?: boolean
  readonly intervalMs?: number
}

interface ActivityCapability {
  readonly enabled: boolean
  start(options?: ActivityOptions): Promise<void>
  stop(): Promise<void>
}
```

**[I]** `start` requires the activity mount and movement lease, applies the new configuration atomically, and resolves after owned-state restoration (if the configuration changed) plus timer scheduling. `stop` follows pause semantics; physical unmount remains the mount handle's operation.

## 6. Raw packet interceptor

### 6.1 What “raw” means here [V/I]

**[V]** NMP's raw events are **post-deserializer**, not a zero-copy/pre-parse network tap (`minecraft-protocol@1.68.0:src/client.js:L82-L90`). `parsed.buffer` is `buffer.slice(0,size)` after ProtoDef returns, while `fullBuffer` is the input buffer (`protodef@1.19.0:src/compiler.js:L110-L121`). Report 01 establishes that these are decrypted/decompressed packet-ID + parameter bytes with outer framing/compression envelopes removed. A `Buffer.slice` can alias storage, so copying or retaining it has an explicit memory implication.

**[I]** The interceptor is a read-only observer over the Tier0 recording point. It cannot suppress, rewrite, reorder, or acknowledge a packet. `params` is the decoded object, `body` is an optional copied packet body, and `metadata.state/name` identifies its protocol context. The interceptor never exposes the real client or mutable shared buffers.

### 6.2 API and settlement semantics [I]

```ts
interface RawPacketFrame {
  readonly epoch: bigint
  readonly sequence: bigint
  readonly state: 'handshaking' | 'status' | 'login' | 'configuration' | 'play'
  readonly name: string
  readonly params: unknown
  readonly metadata: Readonly<Record<string, unknown>>
  readonly body?: Uint8Array
}

interface InterceptOptions {
  readonly names?: readonly string[]
  readonly states?: readonly RawPacketFrame['state'][]
  readonly predicate?: (frame: RawPacketFrame) => boolean
  readonly includeBody?: boolean
  readonly timeoutMs?: number
  readonly signal?: AbortSignal
  readonly autoUnmount?: boolean // default true; false selects persistent callback mode
  readonly sharedDuringTier2?: boolean // default false
  readonly onMatch?: (frame: RawPacketFrame) => void // required in persistent mode
}
```

```ts
interface InterceptorHandle {
  readonly result: Promise<RawPacketFrame>
  readonly state: 'ACTIVE' | 'PAUSED' | 'SETTLING' | 'UNMOUNTED'
  readonly signal: AbortSignal // interceptor lifetime; not aborted merely by pause
  stop(reason?: unknown): Promise<void>
}
```

**[I]** The base `intercept(options):InterceptorHandle` is one-shot by default:

| Event | Result and cleanup |
|---|---|
| Matching frame | Clone/copy only requested body bytes, freeze the envelope, resolve `result`, then auto-unmount listeners/timer/abort links. The match itself is not replayed later. |
| `timeoutMs > 0` | Reject with `InterceptorTimeoutError` and auto-unmount. Proposed one-shot default is 20,000 ms of **active, unpaused time**. `0` is allowed only in persistent manual mode and then relies on explicit `stop`, parent teardown, or an external signal; negative/non-finite values and one-shot zero are configuration errors. |
| Caller signal abort | Reject with `signal.reason`, preserving cancellation cause, and auto-unmount. |
| Parent scope pause | Enter `PAUSED`, drop frames, and freeze the active-time timeout without resolving/rejecting `result`. Resume creates a fresh active generation and resumes only the remaining active timeout; no missed frame is replayed. |
| Parent unmount/disconnect | Reject with typed state/disconnect reason and auto-unmount. No pending promise is left hanging. |
| Predicate or `onMatch` throws | Reject with `InterceptorPredicateError({cause})` and auto-unmount; never throw through NMP's socket read path. |
| Tier2 activation | Default `sharedDuringTier2:false` pauses and drops delivery; one-shot interceptors normally settle/unmount before commit. Explicit shared observers are read-only and have no outbound capability. |
| `autoUnmount:false` | Persistent mode requires `onMatch` and does not unmount on a match. Parent teardown, predicate error, timeout, or disconnect still force cleanup. `stop()` resolves `result` with the last matched frame, or rejects `InterceptorStoppedError` when no frame matched; a supplied stop reason rejects instead. |

**[I]** Persistent mode delivers through a synchronous callback extension and does not create an unbounded async queue. If backpressure is required, use per-consumer credits; overflow is a visible error/unmount, never silent loss. Predicates must be synchronous and cheap: a looping predicate blocks the event loop, and neither timeout nor abort can preempt that synchronous execution.

### 6.3 Predicate and body safety [I]

- Filter first by `state` and `name` before decoding/copying additional data. Predicate receives a read-only frame; a returned truthy non-boolean is rejected as programmer error rather than coerced.
- `includeBody:false` does not retain the raw body. `includeBody:true` copies exactly `byteOffset..byteOffset+byteLength`, charges it to the scope's external-byte budget, and releases the reference on settlement.
- No body mutation is honored. A caller needing an outbound action submits a new semantic request to the arbiter; it cannot alter the inbound packet seen by Tier0/Tier2.
- A one-shot `once` interceptor and an ordinary EventEmitter `once` are different: the former includes predicate/timeout/abort/epoch cleanup and does not rely on `removeAllListeners`.
- `result` has an internal noop rejection observer to avoid process-level unhandled rejection while preserving rejection for the caller; module errors are also emitted on the bot's typed diagnostics channel.

## 7. Unified ownership model for LiteBot and BotPool [I]

### 7.1 Tier roles

| Role | Owns | Never owns |
|---|---|---|
| Tier0, main thread | Physical NMP client/socket, encryption/compression/state, keepalive/liveness, journals, final write arbiter, one chat signing chain, epoch | Arbitrary Tier1/Tier2 application writes without a lease |
| Tier1, main-thread modules | Scoped listeners/timers/waiters and explicitly granted raw-module capabilities | Physical `client.end`, global listener removal, reserved liveness writes, a second signing chain |
| Tier2, worker generation | Full bot/plugin model and only registered task handlers after activation | Physical socket, reserved writes, stale-generation output, arbitrary main-thread closures |

**[I]** Only Tier0 calls real `end`, `write`, `writeRaw`, and real channel methods. “Tier2 owns movement/inventory” means it owns the **application lease**, not the socket. This preserves report 04's A* handoff invariants rather than introducing a second independent client.

### 7.2 Exact Tier1 behavior during Tier2

| Mount policy | Before COMMIT | While ACTIVE_TIER2 | On REVOKE/dehydrate | Permitted modules |
|---|---|---|---|---|
| `suspend` (default) | Stop new outbound calls, finish only defined accepted-work watermarks, clear timers | Listeners gated and events dropped; no outbound; state retained within budget | Revalidate epoch/state, then resume without replay/catch-up | Chat outbound, chest writes, respawn, activity, default interceptors |
| `read-only` (explicit) | No writes to quiesce | Receive current observations only; no queued backlog, mutation, raw writes, or acknowledgements | Continue or detach; never “catch up” missed events | Inbound chat, chest observation, explicitly shared interceptors |
| `unmount` | Full scoped cleanup before COMMIT | No module remains | Remain unmounted; caller creates a new mount if needed | Any module; mandatory when no safe suspend state exists |

**[I]** `read-only` describes behavior, not a TypeScript cast. Its mount manifest must declare **zero outbound capabilities**. A module that can call chat, click, respawn, activity, raw writes, channel writes, or automatic acknowledgements cannot be promoted to read-only without reconstructing it with only its observer half.

### 7.3 Outbound ownership by built-in module

| Capability | IDLE_TIER1 | HYDRATING | ACTIVE_TIER2 | DEHYDRATING/failure |
|---|---|---|---|---|
| Chat text/commands | Tier1 through singular `ChatService` | Existing accepted RPC drains; new Tier1 calls rejected | Tier2 calls the same Tier0 service; raw duplicate writes rejected | Finish only accepted RPC; later calls rejected; never retry uncertain text |
| Chest clicks/close/sync | Tier1 chest owner | No new clicks after barrier | Current Tier2 inventory/task owner | No new clicks; apply inbound sync; optional one cleanup close only if ownership is proven |
| Auto-respawn | Tier1 health-edge owner | Tier0 real-time policy while activation is pending | Tier2 health policy only | Return to Tier0 after revocation; do not resend accepted action zero |
| Look/arm/micro-sneak | Tier1 activity owner | Suspended | Tier2 movement/input owner | Tier0 neutral/latest-pose policy; no duplicate pulse or stale restore |
| Interceptors | Observe | Default paused/dropped | Only explicit read-only shared observers | Resume without replay or settle/unmount |
| Raw/channel writes | Only explicit capability | Replayed/local registrations have no remote effect | Current generation and matching state only | Stale generation rejected; no automatic registration/write flood |

## 8. Public TypeScript API research sketch [I]

### 8.1 Connection, pool, and bot surface

```ts
type BotLifecycle =
  | 'DISCONNECTED' | 'CONNECTING' | 'IDLE_TIER1'
  | 'HYDRATING' | 'ACTIVE_TIER2' | 'DEHYDRATING'
  | 'RECOVERING_TIER1' | 'DISCONNECTING'
type Coexistence = 'suspend' | 'read-only' | 'unmount'
type ProtocolState = 'handshaking' | 'status' | 'login' | 'configuration' | 'play'
```

```ts
interface ConnectOptions {
  readonly botId?: string
  readonly host: string
  readonly port?: number
  readonly username: string
  readonly version?: string | false
  readonly auth: 'offline' | 'microsoft' | 'mojang'
  readonly authOptions?: Readonly<Record<string, unknown>>
  readonly transportOptions?: Readonly<Record<string, unknown>>
  readonly timeoutMs?: number
  readonly signal?: AbortSignal
}
```

```ts
interface BotPool {
  readonly state: 'OPEN' | 'CLOSING' | 'CLOSED'
  connect(options: ConnectOptions): Promise<LiteBot>
  get(botId: string): LiteBot | undefined
  disconnect(botId: string, reason?: unknown): Promise<void>
  close(options?: { timeoutMs?: number; reason?: unknown }): Promise<PoolCloseReport>
}

interface PoolCloseReport {
  readonly disconnectedBotIds: readonly string[]
  readonly errors: readonly OperationalError[]
}
```

```ts
interface LiteBot {
  readonly botId: string
  readonly state: BotLifecycle
  readonly epoch: bigint
  readonly version: string
  readonly protocolState: ProtocolState
  readonly client: ScopedClientProxy
  readonly events: LiteBotEvents
  readonly chat: ChatCapability
  readonly chest: ChestCapability
  readonly activity: ActivityCapability
  respawn(options?: { signal?: AbortSignal }): Promise<WriteReceipt>
  intercept(options: InterceptOptions): InterceptorHandle
  mount<M>(module: Tier1Module<M>, options?: MountOptions): Promise<MountHandle<M>>
  hydrate<T extends TaskSchema>(options: HydrateOptions<T>): Promise<HydrationHandle<T>>
  dehydrate(options?: { timeoutMs?: number; reason?: unknown }): Promise<void>
  disconnect(reason?: unknown): Promise<void>
}
```

**[I]** `BotPool.connect` creates the physical session in the main thread, installs Tier0 before releasing packets, mounts requested Tier1 built-ins, and resolves only at the configured PLAY-ready barrier. Timeout/error closes that partial session and all scopes. `authOptions` and transport secrets remain in Tier0 and are never placed in task/journal/log payloads. `disconnect` is idempotent, revokes work before physical end, and is the only public operation that closes the real connection.

**[I]** `LiteBot.client` is the bot-root scoped facade, not the raw NMP client. Each mounted module receives a child scope. The pool does not expose a raw escape hatch; trusted transport setup belongs to a separate Tier0 composition API, not application tasks. The `chat`, `chest`, `activity`, `respawn`, and `intercept` properties are stable capability facades: when the corresponding module is absent/paused/unmounted they reject with the typed lifecycle error rather than disappearing or bypassing the mount owner.

### 8.2 Built-in module mount contract

```ts
type BuiltinModuleId = 'chat' | 'chest' | 'respawn' | 'activity' | 'interceptor'

interface Tier1Module<M = unknown> {
  readonly id: BuiltinModuleId | `extension:${string}`
  readonly capabilities: readonly string[]
  readonly defaultCoexistence: Coexistence
  create(context: Tier1ModuleContext): M | Promise<M>
}

interface Tier1ModuleContext {
  readonly botId: string
  readonly epoch: bigint
  readonly client: ScopedClientProxy
  readonly signal: AbortSignal // mount lifetime
  readonly reserveMemory: (cost: Partial<MemoryCost>) => MemoryReservation
}

interface MountOptions {
  readonly coexistence?: Coexistence
  readonly signal?: AbortSignal
  readonly timeoutMs?: number
}
```

**[I]** The `create` hook is a local construction contract, not a promise that arbitrary Mineflayer plugins are leak-proof. `extension:*` modules require the same cleanup/conformance tests and cannot cross the worker boundary as functions. `mount` fails atomically: partial listeners/timers are removed and its reservation released before rejection. Mount after disconnect rejects; mount during Tier2 is limited to declared read-only observers or queued until Tier1 ownership resumes.

### 8.3 Typed hydration and task schema

```ts
interface TaskType<I, O> { readonly input: I; readonly output: O }
type TaskSchema = Record<string, TaskType<any, any>>
type InputOf<T> = T extends TaskType<infer I, any> ? I : never
type OutputOf<T> = T extends TaskType<any, infer O> ? O : never

interface TaskManifest<T extends TaskSchema> {
  readonly bundleId: string
  readonly apiVersion: number
  readonly schemaDigest: string
  readonly tasks: readonly (keyof T & string)[]
}
```

```ts
interface HydrateOptions<T extends TaskSchema> {
  readonly manifest: TaskManifest<T>
  readonly mode?: 'cold' | 'reuse-compatible'
  readonly activation?: 'immediate' | 'manual'
  readonly coexistence?: Partial<Record<BuiltinModuleId, Coexistence>>
  readonly signal?: AbortSignal
  readonly timeoutMs?: number
}

interface HydrationHandle<T extends TaskSchema> {
  readonly generation: bigint
  readonly state: 'HYDRATING' | 'READY' | 'ACTIVE' | 'DEHYDRATING' | 'ENDED'
  readonly tasks: TaskClient<T>
  readonly done: Promise<void>
  activate(): Promise<void>
  dehydrate(reason?: unknown): Promise<void>
}
```

```ts
interface TaskClient<T extends TaskSchema> {
  run<K extends keyof T & string>(
    kind: K,
    input: InputOf<T[K]>,
    options?: TaskRunOptions
  ): TaskHandle<OutputOf<T[K]>>
}
```

**[I]** A task's TypeScript type is only half the contract. `bundleId + apiVersion + schemaDigest` identifies a **pre-registered worker handler bundle** and its structured-clone schema; hydration fails before COMMIT on mismatch or missing handlers. Inputs/outputs must be structured-cloneable, size-budgeted, and free of functions, sockets, private keys, raw NMP objects, and mutable shared references. No arbitrary `bot => bot.foo()` closure is serialized.

**[I]** With `activation:'manual'`, `hydrate` resolves at `READY` only after the exact snapshot/live barrier; `activate()` then performs COMMIT and tasks remain rejected until ACTIVE. With `activation:'immediate'`, `hydrate` resolves only after that same barrier plus COMMIT. Failure before commit leaves Tier0 in control; failure after commit revokes first and then recovers.

### 8.4 Task handles, options, and errors

```ts
type TaskPhase = 'admission' | 'queued' | 'hydrating' | 'running' | 'settled'
type TaskTerminal = 'SUCCEEDED' | 'FAILED' | 'CANCELLED' | 'UNKNOWN'

interface TaskRunOptions {
  readonly priority?: number
  readonly timeoutMs?: number
  readonly signal?: AbortSignal
  readonly backpressure?: 'reject' | 'wait'
  readonly estimatedBytes?: number
  readonly retry?: 'never' | 'idempotent-only'
}
```

```ts
interface TaskHandle<O> {
  readonly taskId: string
  readonly phase: TaskPhase
  readonly terminal?: TaskTerminal
  readonly admitted: Promise<{ readonly queueSequence: bigint }>
  readonly result: Promise<O>
  cancel(reason?: unknown): Promise<CancelReport>
}

interface CancelReport {
  readonly phase: TaskPhase
  readonly cancelledLocally: boolean
  readonly remoteDisposition: RemoteDisposition
}
```

```ts
interface OperationalError extends Error {
  readonly code: string
  readonly botId?: string
  readonly taskId?: string
  readonly phase?: TaskPhase
  readonly retryable: boolean
  readonly remoteDisposition: RemoteDisposition
  readonly cause?: unknown
}
```

**[I]** `admitted` means the task received a queue slot, not that a remote action occurred. `result` fulfills only with the registered task's actual result. Both promises receive internal noop rejection observers so awaiting only one does not create a process-level unhandled rejection; callers still see the original rejections. Timeout/cancel/disconnect never converts an unknown remote effect into `CANCELLED`; it yields `UNKNOWN` or an `OperationalError` with `remoteDisposition:'unknown'`. `retry:'idempotent-only'` permits a new call only when the manifest declares idempotence and the prior disposition is `not-submitted`; there is no automatic replay of clicks, chat, attacks, placements, or respawn.

## 9. Scheduling, concurrency, backpressure, cancellation, and events [I]

### 9.1 Queue configuration

```ts
interface QueueOptions {
  readonly discipline: 'fifo' | 'priority'
  readonly maxQueuedTasks: number
  readonly perBotMaxQueuedTasks: number
  readonly maxAdmissionWaiters: number
  readonly defaultBackpressure: 'reject' | 'wait'
}

interface BotPoolOptions {
  readonly maxConcurrentWorkers: number
  readonly maxConcurrentHydrations: number
  readonly queue: QueueOptions
  readonly memory: MemoryBudget
  readonly defaultWorkerIdleTtlMs: number
}
```

| Rule | Exact semantics |
|---|---|
| Worker limit | `maxConcurrentWorkers` is a positive integer counting resident Tier2 worker slots. It does not limit Tier0 sockets or Tier1 modules. Default one active bot generation per isolate gives the clearest fault domain. |
| Hydration limit | `maxConcurrentHydrations <= maxConcurrentWorkers` bounds cold replay/activation work. A queued hydration retains no live worker until admitted, but its required live FIFO/journal reservation is accounted before starting. |
| FIFO default | One monotonic `queueSequence` per pool; earlier sequence runs first. `priority` must be absent in FIFO mode. Per-bot tasks are serial unless the manifest explicitly declares safe parallelism. |
| Priority opt-in | Larger numeric priority first, then FIFO by `queueSequence`. Only queued work is reordered; running hydration/tasks are never preempted. Strict priority can starve low priorities; callers must choose it knowingly. |
| Worker idle TTL | After TTL, a worker dehydrates through the same barrier and frees its slot. TTL zero means immediate eligible dehydration, not abrupt termination. |
| No bypass | Reserved Tier0 liveness continues regardless of queue saturation. Queue priority never delays keepalive, protocol acknowledgements, or disconnect cleanup. |

### 9.2 Backpressure and memory admission

| Condition | `backpressure:'reject'` | `backpressure:'wait'` |
|---|---|---|
| Queue count/bytes or per-bot cap full | `result` and `admitted` reject `QueueFullError`; no queue entry is created | Park an admission waiter with its own small estimated cost; admit later in queue discipline order |
| Admission-waiter cap full | Same immediate rejection | Reject `AdmissionQueueFullError`; never accumulate unlimited waiting promises |
| Worker slots full | Queue if task/memory caps permit; otherwise reject | Wait for a worker/dehydration signal or caller cancellation |
| Input/result too large | Reject `PayloadBudgetError` before clone/write | No special exemption; still reject invalid oversized input |
| Scope closing/disconnected | Reject `DisconnectedError`/`ScopeUnmountedError` | Reject and remove all queued/admission waiters |
| Socket/worker lag beyond correctness budget | Revoke lagging generation; do not keep acting on arbitrarily old state | Same; waiting is not permission for unbounded journal growth |

**[I]** Every `run` call gets a definite disposition. No silent drop, unbounded `postMessage` queue, or synchronous block is hidden behind NMP's `void` write return. Timeout starts at `run` unless `queueTimeoutMs` and `runTimeoutMs` are later split explicitly; the report does not pretend a timeout can preempt a blocked main thread.

### 9.3 Cancellation and error taxonomy

| Error/code family | Meaning and retry rule |
|---|---|
| `ConnectError`, `UnsupportedVersionError` | Connection/version negotiation failed; a new explicit connection attempt may be made after cleanup, without replaying old actions |
| `ScopeUnmountedError`, `LeaseRevokedError`, `DisconnectedError` | Call arrived in the wrong lifecycle/epoch; not submitted by that stale scope |
| `QueueFullError`, `AdmissionQueueFullError`, `MemoryBudgetError`, `PayloadBudgetError` | Local capacity rejection; safe to retry only after capacity is actually available |
| `HydrationError`, `SchemaMismatchError`, `WorkerError` | Worker/manifest/hydration failed; Tier0 remains owner when possible; tasks are not blindly retried |
| `TaskTimeoutError`, `TaskCancelledError` | Local phase and remote disposition included; timeout/cancel does not prove remote non-execution |
| `RemoteOutcomeUnknownError` | Acceptance may have occurred but result is unobserved; non-idempotent retry forbidden |
| `ProtocolCapabilityError`, `UnsupportedClickMode`, `MissingHashAdapter` | Feature not implemented/supported for this version; retrying unchanged input is pointless |
| `InterceptorTimeoutError`, `InterceptorPredicateError`, `InterceptorStoppedError` | Interceptor terminal reason; its resources are already removed |

**[I]** Cancellation phases are exact:

1. **Admission waiter:** remove waiter, release reservation, `cancelledLocally=true`, `not-submitted`.
2. **Queued/hydrating, not active:** remove from queue or abort generation before COMMIT; no remote task write, `not-submitted`.
3. **Running:** forward abort to the task handler. `cancelledLocally` only means the request was delivered; the task may complete, fail, or become unknown. Accepted writes are never recalled.
4. **Settled:** return the existing outcome; cancellation is a no-op and does not rewrite result history.

### 9.4 Typed diagnostics/events

```ts
interface EventSubscription { off(): void }

type LiteBotEvent =
  | { type: 'state'; from: BotLifecycle; to: BotLifecycle; reason?: unknown }
  | { type: 'mount'; mountId: string; moduleId: string }
  | { type: 'unmount'; report: MountReport }
  | { type: 'backpressure'; botId: string; queued: number; queuedBytes: number }
  | { type: 'memoryPressure'; usage: MemoryCost; limits: MemoryCost }
  | { type: 'task'; taskId: string; phase: TaskPhase; terminal?: TaskTerminal }
  | { type: 'moduleError'; mountId?: string; error: OperationalError }
  | { type: 'error'; error: OperationalError; fatal: boolean }
  | { type: 'disconnected'; reason: unknown; errors: readonly OperationalError[] }

interface LiteBotEvents {
  on(event: LiteBotEvent['type'], listener: (event: LiteBotEvent) => void): EventSubscription
}
```

**[I]** Internal errors reject the owning promise **and** emit diagnostics; there is no dependence on a process-crashing unhandled `'error'` event. `error` denotes bot-level failure, `moduleError` identifies a scoped failure, and `task` transitions carry no secrets/raw payloads. Event callbacks use a separate scoped dispatcher so their failures cannot unwind NMP packet parsing.

## 10. Memory-budget semantics [I]

### 10.1 Exclusive accounting categories

```ts
interface MemoryCost {
  readonly isolateBytes: number
  readonly modelBytes: number
  readonly queuedBytes: number
  readonly journalBytes: number
  readonly externalBytes: number
}

interface MemoryBudget {
  readonly poolLimits: MemoryCost
  readonly perBotLimits: MemoryCost
  readonly queueOverflow: 'reject' | 'revoke-worker'
  readonly journalOverflow: 'disconnect-bot'
}

interface MemoryReservation {
  readonly reservationId: string
  readonly cost: Partial<MemoryCost>
  readonly released: boolean
  release(): Promise<void>
}
```

| Category | Includes | Explicit exclusion/double-count rule |
|---|---|---|
| `isolateBytes` | Estimated Worker runtime, loaded code, protocol-cache overhead | Does not claim to equal actual V8 heap or RSS; per-bot model is separate |
| `modelBytes` | Estimated Tier1 module models, Tier2 bot/world/plugin objects, registry instances | Only the configured estimate; actual retained JS heap is telemetry, not synchronously knowable |
| `queuedBytes` | Task inputs/results waiting admission, live FIFO not yet sent, outbound requests awaiting arbiter disposition, port-delivery bytes | A byte moves between queue owners rather than being charged twice |
| `journalBytes` | Retained inbound/outbound replay records and recovery metadata | Queue and journal lifetimes differ: APPLIED credit does not delete the recovery journal |
| `externalBytes` | Other Buffer/ArrayBuffer copies, including interceptor raw bodies and channel payload copies not already queued/journaled | Never add the same view again merely because it has multiple aliases |

**[I]** Pool usage is the sum of all five categories and is capped by `poolLimits`; each bot is also capped by `perBotLimits`. All limits are finite, non-negative integers. `Partial<MemoryCost>` reservations affect only named categories. A reservation is acquired synchronously before the associated allocation/async start and released only after listeners, timers, ports, aliases, and task dispositions are cleaned. Releasing a reservation is idempotent and does not promise an immediate GC/RSS reduction.

### 10.2 Admission and overflow

| Operation | Reservation timing | Failure behavior |
|---|---|---|
| `connect` | Reserve base Tier0/model and configured journal before creating the socket where practical | `MemoryBudgetError`; any partial connection is closed and cleaned |
| Tier1 mount/interceptor | Reserve declared model and worst-case body/copy budget before attaching listeners | Mount fails atomically; no listener/timer remains |
| Hydration | Reserve isolate/model, snapshot transfer, live FIFO, and required journal headroom **before** Worker construction/replay | Do not start hydration; existing Tier0 stays healthy |
| Task `run` | Charge input/envelope before queueing; charge result budget before accepting worker result | Reject before clone/queue; no silent truncation |
| Queue saturation | Apply `queueOverflow:'reject'`, or revoke only the lagging worker generation when so configured | Reserved Tier0 liveness continues; queued tasks receive dispositions |
| Journal saturation | `disconnect-bot` is mandatory when no contiguous bounded journal/spill can be retained | Do not drop records and continue claiming hydration is safe |
| Actual worker fault | Revoke first, retain accepted-output journal, clean isolate/ports/models, then release reservation | Recovery never depends on a final snapshot from a dead worker |

**[V]** Node Worker `resourceLimits` can terminate a Worker at JS-engine limits, but excludes external data including ArrayBuffers and does not prevent global OOM/process abort; command-line old-generation flags can override the corresponding setting (Node Worker Threads, `new Worker`, `resourceLimits`, https://nodejs.org/docs/latest-v24.x/api/worker_threads.html#new-workerfilename-options, accessed 2026-12-15). **[I]** Worker limits are therefore a secondary fuse, never the pool's queue/RSS/external-memory budget.

**[I]** Telemetry separately reports `heapUsed`, `heapTotal`, `external`, `arrayBuffers` where available, RSS, per-queue bytes, and estimates. It does not add them together as though they were equivalent. No numeric “50 bots fits” claim is made without Agent 7's target-host measurements.

### 10.3 Compatibility limits that the API intentionally exposes

- Only registered task bundles and declared built-in modules are supported. Structural TypeScript compatibility is not proof of runtime plugin compatibility.
- No arbitrary closures, EventEmitters, live world/entity/window objects, authentication secrets, profile private keys, or raw NMP clients cross hydration.
- Direct worker signed-chat/raw acknowledgement writes, private `_session`/`_players`/`_lastSeenMessages` access, and `reportPlayer` require explicit Tier0 delegation or are unsupported; NMP's functions are stateful (`minecraft-protocol@1.68.0:src/client/chat.js:L494-L583`).
- Custom packet/channel schemas require a schema digest matching both sides. A worker cannot silently mutate Tier0's channel codec registry.
- Main-thread synchronous plugin calls cannot be made “worker transparent.” A typed task may be asynchronous and capability-limited; it is not the full Mineflayer `Bot` interface.
- Shared-worker colocation, if later enabled, shares the failure domain and requires revoking every generation in that isolate. It is not per-bot infinite-loop isolation.

## 11. Required conformance and unresolved version-sensitive behavior

The following are **required tests [I]**, not claims already performed. The experiments actually run are only the §0.2 TypeScript/citation checks and §4.6 serializer probes.

| Area | Conformance gate | Currently unresolved [U] |
|---|---|---|
| Listener isolation | For all five registration vectors, test duplicates, symbols, prepend order, once-before-call, `off` most-recent-only, scoped/global `removeAllListeners`, `listeners` vs `rawListeners`, and unmount-during-emit. A Tier0 sentinel listener and sibling scope must survive every case | Exact wrapper behavior under nested `newListener` registration and `events.on`/`events.once` helpers needs differential testing against the supported facade |
| Timers/abort | Timeout, interval, immediate, `ref/unref/refresh`, clear-unknown, abort before/after settlement, paused callback, next-tick, promise timers, and async iterator close | Already-running native I/O and arbitrary user promises cannot be forcibly cancelled; document per-resource outcome |
| Outbound guard | After pause/unmount/epoch change, try `end`, semantic write, raw write, chat, channel write, raw `emit`, reserved packets, and stale deferred callbacks | A deliberately hostile module with raw references is outside the capability sandbox; accidental prototype/helper bypasses need tests |
| Chat | Serialize each unsigned/signed shape per schema; test no-leading-slash, empty signatures, acknowledgement chain/checksum, NBT root string/compound/list, malformed JSON, and parser limits | Secure-chat acceptance and server-specific enforcement need real servers. Full `chat_type` decoration and exact command-signing behavior need registry/session conformance |
| Chest lifecycle | Test open→items, items→open, early close, ID reuse, trailing sync, respawn/login, state mismatch, partial corrections, cursor packet, direct inventory mapping, timeout, and cancellation | Server-specific packet ordering and usage of direct inventory/cursor updates require captures on each target family |
| Hashed slots | Assert absent empty cursor, plain empty-component stack, changed-slot hash, remove-components, and known-answer component hashes. Repeat on 1.21.5, 1.21.6/8/9/11, and 26.1 | Exact CRC32C input/canonical serialization remains unresolved until version-tagged vanilla source or trusted vectors are obtained; do not ship general component clicks before then |
| Respawn/activity | Repeated zero health sends at most once per death; positive health rearms; no write on disconnect; verify look flags, 26.1 hand mapper, and 1.21.6 shift input | No universal anti-AFK effect is testable as a protocol guarantee. Server/anti-cheat policy and actual physics-owner interactions remain deployment-specific |
| Interceptor | Match, non-match timeout, predicate throw, caller abort, parent unmount, Tier2 pause, raw-body alias isolation, and no unhandled rejection | A synchronous looping predicate cannot be preempted; enforce caller guidance rather than promising a hard predicate timeout |
| Pool scheduler | FIFO/tie-priority, starvation documentation, per-bot serialization, worker TTL, queue/admission caps, cancellation in every phase, worker crash before/after acceptance, and no non-idempotent replay | Actual throughput/latency and warm/cold memory require Agent 7 benchmarks, not source inference |
| Memory | Fill each exclusive category independently; include detached Buffer aliases, transferred journal buffers, external ArrayBuffers, and failed mount/hydration cleanup | Estimated model/isolate sizes need calibration per version/plugin set and host; V8 limits are not RSS limits |

## 12. Exact module lifecycle contract [I]

### 12.1 Universal invariants

1. **Mount is atomic.** Construction reserves memory, creates a child scope, attaches listeners/timers, then resolves `MOUNTED`. Any failure performs the complete unmount sequence before rejecting.
2. **Epoch before all else.** Every callback, write, delayed continuation, and cleanup packet checks the same physical epoch and mount generation. A newer connection/window/worker generation invalidates the older one.
3. **Pause is not unmount.** Pause clears future timers and rejects writes but retains only explicitly documented state. It never queues observations for replay. Resume requires `IDLE_TIER1`, the same epoch, and module-specific readiness.
4. **Tier2 transfer has one direction at a time.** Before COMMIT, Tier1 outbound is quiesced and read-only policy fixed; after REVOKE, Tier2 is stale before Tier1 resumes. There is no interval with two application writers.
5. **Reserved Tier0 behavior is continuous.** Listener removal or Tier2 transition cannot remove Tier0 liveness, recording, chat-chain, or physical-close handlers.
6. **Settlement is explicit.** Every public Promise and waiter resolves or rejects. Local acceptance, remote acceptance unknown, and remote success are distinct. Timeout/cancel never implies remote rollback.
7. **Unmount is idempotent and bounded.** New work fails first; then timers/abort/listeners/waiters are cleaned; allowed cleanup writes have a deadline; memory is released last. `done` always settles with a report.
8. **Disconnect is terminal, not a module unmount shortcut.** All scopes abort and queued work rejects; no close/restore/respawn/activity packet is sent after physical end begins. Only Tier0 closes the real client once.

### 12.2 Per-module state and cleanup matrix

| Module | MOUNTED owns | PAUSED / Tier2 behavior | Resume requirement | UNMOUNT / disconnect terminal behavior |
|---|---|---|---|---|
| Chat | Inbound subscriptions; outbound only via singular `ChatService`; no independent signature state | Outbound suspended by default. Explicit inbound observer is read-only and drops nothing into a backlog; Tier2 uses same service | Same epoch and chat service available; do not replay inbound messages or resend uncertain text | Detach component subscriptions and release raw/component references. Accepted-but-unresolved sends become `unknown`; no automatic retry. Tier0 acknowledgement chain continues independently |
| Chest | Current/early window model, per-window stateId/cursor, click FIFO and click capability | No new clicks. Observer-only model may continue by explicit policy; writer state cannot be used by Tier2 | A current full snapshot or successful bounded sync and matching window generation before clicks | Pending clicks settle with disposition; optional single close only for a proven owned open window. On disconnect discard without close. Release model/trailing context/raw items |
| Respawn | Health state and one death-edge `client_command` capability | Stop automatic writes and retain last health/request disposition; no health-event backlog | Same epoch, Tier0 application lease, and current health review; never repeat an accepted action zero | Detach health listener. There is no respawn “cleanup packet.” Disconnect sends nothing and marks pending outcome unknown if unobserved |
| Activity | Disabled-by-default look/arm/sneak timers and latest owned input/pose state | Clear timers, reject pulses, restore only owned state before Tier2 commit; no catch-up burst | Fresh authoritative/accepted pose and movement lease; never use a stale pre-Tier2 pose | Bounded cleanup-only sneak restore if owned, then detach/clear handles. Abrupt failure records unresolved state; disconnect skips restore |
| Interceptor | One scoped observer, optional timeout/abort links, optional body-copy reservation | Default drops delivery and pauses with remaining active-time timeout; explicit shared observer is read-only. One-shot normally settles before Tier2 | Same epoch and valid predicate owner; resume remaining active-time timeout, never replay missed packets | Match/timeout/predicate error/abort/manual stop perform automatic cleanup as specified. Parent unmount/disconnect rejects pending result and frees body copy |
| Scoped proxy itself | Listener records, timers/immediates, AbortController, waiters, channel references, outbound token | Gate callbacks and all writes; unknown-handle clears and foreign listeners are no-ops | Only explicit mount-handle resume; never recreate Tier0 listeners | Remove only owned listeners/handles/channels, reject pending work, suppress async continuations, release reservations. Raw client/Tier0 remains untouched |

### 12.3 Transition diagrams

```text
Tier1 module:
  CONSTRUCTING -> MOUNTED <-> PAUSED
         |            |          |
         +------------+----------+--> UNMOUNTING -> UNMOUNTED
  any state ----------------------> UNMOUNTING -> UNMOUNTED
  physical end -------------------> UNMOUNTED (no network cleanup)
```

```text
Bot/worker:
  DISCONNECTED -> CONNECTING -> IDLE_TIER1
  IDLE_TIER1 -> HYDRATING -> ACTIVE_TIER2
  HYDRATING --failed before COMMIT--> RECOVERING_TIER1 -> IDLE_TIER1
  ACTIVE_TIER2 -> DEHYDRATING -> IDLE_TIER1
  HYDRATING/ACTIVE --worker fault--> RECOVERING_TIER1 -> IDLE_TIER1
  any state -> DISCONNECTING -> DISCONNECTED
```

**Exact commit barrier [I]:** stop new Tier1 outbound; choose the last inbound barrier `D`; finish/disposition accepted work through `D`; pause non-read-only modules; validate snapshot applied through `D`, schema/manifest digest, memory, epoch, and matching protocol state; revoke stale generations; atomically transfer the application lease to Tier2; only then unmute ordinary Tier2 output. Reserved output remains Tier0 throughout.

**Exact revoke barrier [I]:** reject new Tier2 work synchronously; select and record accepted-output watermark; stop ordinary Tier2 output; apply authoritative inbound sync; perform only proven cleanup/neutralization; return lease to Tier0; terminate/dispose worker and close ports; then resume eligible Tier1 modules without replay. If contiguous journal/state cannot be proven, keep Tier0 quiescent or disconnect rather than claiming safe continuation.

## 13. Version-support risk matrix

The ranges below are **schema families**, not an expansion of NMP's whitelist. Within 1.20.3 and 1.20.5, schemas establish cutoffs but NMP 1.68.0 does not list those exact versions; 1.20.4/1.20.6 are the listed inheriting targets. Likewise NMP explicitly lists 1.21.1, 1.21.3, 1.21.4, 1.21.5, 1.21.6, 1.21.8, 1.21.9, 1.21.11, and 26.1, not every intermediate release (`minecraft-protocol@1.68.0:src/version.js:L3-L5`; protocol aliasing examples at `minecraft-data@3.119.0:minecraft-data/data/dataPaths.json:L1399-L1451,L1723-L1748`).

### 13.1 Protocol feature matrix [V]

| Version family | Outbound chat | Inbound components | Full stack / title | `window_click` | Look / sneak / arm |
|---|---|---|---|---|---|
| 1.19.3–1.20.2 | Full `chat_command`; optional-signature `chat_message`; seen bitset | JSON strings; `type:varint`; disguised = `profileless_chat` | Present bool + item NBT; JSON title | Full `slot`, stateId | Look `onGround`; sneak entity_action 0/1; numeric arm hand |
| 1.20.3–1.20.4 | Same full `chat_command` and `chat_message` | **anonymousNbt** for system/player/profileless component fields; plainMessage remains string | Item NBT becomes anonymous optional NBT; NBT title | Full `slot`, stateId | Same as 1.19.3 family |
| 1.20.5–1.20.6 | Unsigned `chat_command {command}`; signed uses `chat_command_signed`; optional-signature `chat_message` | NBT components | Structured Data Components; `itemCount:i8`; NBT title | Full structured `Slot`, stateId | Same as 1.19.3 family |
| 1.21–1.21.4 | Same command split; no checksum yet | NBT; chat type becomes holder in 1.21; no globalIndex | Structured `Slot`, `itemCount:varint`; direct cursor/player packets exist from 1.21.3 | Full structured `Slot` | `MovementFlags` replaces `onGround` in the 1.21.3 schema; entity_action sneak continues through 1.21.5 |
| 1.21.5 | Signed command and chat message add `checksum:u8`; unsigned command remains command-only | Adds `globalIndex`; NBT/holder continues | Full inbound `Slot` continues | **Optional `HashedSlot` for changed/cursor items** | MovementFlags; last entity_action-sneak family; numeric arm |
| 1.21.6–1.21.11 | Same as 1.21.5 | Same as 1.21.5 | Full inbound `Slot`; direct cursor/player updates continue | `HashedSlot` required | MovementFlags; **player_input.shift replaces entity_action sneak**; numeric arm |
| 26.1 | Same shapes as 1.21.5; `client_command` adds unrelated enum 2 while respawn stays 0 | Same as 1.21.5 | Full inbound `Slot`; structured components continue | `HashedSlot` required | MovementFlags; shift input; arm hand becomes named mapper; entity_action has no sneak entries |

Primary anchors: outbound chat at `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L5264-L5361`, `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L7473-L7579`, and `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L8609-L8723`; NBT/holder/global-index at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L3000-L3022,L3904-L3988,L5028-L5039`, `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L4391-L4436`, and `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7977-L8065,L9461-L9472`; stack/click at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L1285-L1349,L7659-L7708` and `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L1944-L2061,L8807-L8862`; activity at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L8621-L8629,L8681-L8698`, `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.6/protocol.json:L9596-L9648`, and `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10724-L10741,L11614-L11630`.

### 13.2 Release gate and support risk [I/U]

| Version family | Chat/commands | Chest GUI | Respawn/activity | Overall support gate |
|---|---|---|---|---|
| 1.19.3–1.20.2 | **Medium:** schema clear; delegate signing/ack state required. Tiny parser suitable only for bounded plain text | **Medium:** full slot/NBT and state reconciliation; click subset needs live tests | **Low schema / High policy:** respawn clear; activity has no effectiveness guarantee | Prototype after packet/unit tests and representative live-server lifecycle tests |
| 1.20.3–1.20.4 | **Medium-high:** anonymous-NBT normalization and 1.20.3 not NMP-whitelisted | **Medium:** NBT title/items plus window ordering | **Low schema / High policy** | Require exact-version NMP/runtime validation; no support inferred merely from data presence |
| 1.20.5–1.20.6 | **Medium-high:** signed-command split; 1.20.5 not NMP-whitelisted | **High:** structured-component identity/display/prediction | **Low schema / High policy** | Require component fixtures and exact-target serializer/live tests |
| 1.21–1.21.4 | **Medium:** holder chat types and dynamic registry decoration remain parser limitation | **High:** full components, direct cursor/inventory updates from 1.21.3 | **Medium:** movement flags and direct-inventory ownership | Prototype with per-minor fixtures; no vanilla formatting claim from tiny parser |
| 1.21.5 | **Medium-high:** checksum/global index must be exercised | **Critical until hash adapter proven:** general component clicks blocked by unresolved CRC32C generation and installed-path mismatch | **Medium:** last legacy-sneak version | No general click support before known-answer hashed-slot tests; observation/close-only fallback possible |
| 1.21.6–1.21.11 | **Medium-high:** same checksum/global-index state | **Critical for component clicks:** `HashedSlot` persists | **High:** input ownership changes at 1.21.6; preserve all bits | Require versioned input tests plus same hash gate; no entity_action sneak fallback |
| 26.1 | **High:** latest schemas add mapper/other changes; live conformance still needed | **Critical for component clicks:** `HashedSlot` persists | **High:** named arm mapper, shift input, no sneak entity_action | Treat as a separate conformance target, not “same as 1.21.11”; NMP default status alone proves nothing about module correctness |

