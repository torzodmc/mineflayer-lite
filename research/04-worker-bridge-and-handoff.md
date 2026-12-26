# Worker Bridge and Tier0/Tier2 Handoff

**Status:** final research report  
**Audit date:** 2026-12-14  
**Scope:** research only; no library was built or benchmarked.  
**Pinned implementation evidence:** `minecraft-protocol@1.68.0`, `mineflayer@4.39.0`, `protodef@1.19.0`, and `minecraft-data@3.119.0` from the probe described in `research/00-ENV-AND-VERSIONS.md`. The probe runtime is Node.js `v24.22.3` on a four-logical-processor, 7.86-GiB Windows host; no result here is a performance measurement (`research/00-ENV-AND-VERSIONS.md:L11-L23`).

## 0. Decision in one page

**Choose a hardened form of Option A (“A*”), not Option B as stated.** Tier0 alone owns the physical TCP connection, encryption, compression, protocol-state machinery, and the final write arbiter. A worker hosts Mineflayer behind a `VirtualNmpClient` which parses and serializes **post-decryption/post-decompression packet bodies** and communicates over a per-session `MessageChannel`. A generation-checked outbound lease, a sequence-barrier replay journal, and a Tier0 liveness kernel are mandatory parts of A*; a bare EventEmitter that forwards parsed objects is not sufficient.

**Reject direct Option B for an existing session.** `createClient({ stream })` is a supported way to supply a Duplex, but it still starts a new HANDSHAKING/LOGIN exchange. NMP 1.68.0 exposes no public `attachToExistingSession`, `startInPlay`, or `startInConfiguration` operation. A real mid-session client therefore cannot be obtained merely by wrapping a `MessagePort` in a Duplex. `socketType: 'ipc'` does not change that conclusion: it is a server creation option, while the client IPC example explicitly calls `net.connect`, `setSocket`, and emits `connect` before the normal login flow (`minecraft-protocol@1.68.0:src/createServer.js:L14-L29,L66-L73`; `minecraft-protocol@1.68.0:examples/ipc/ipc_server.js:L37-L48`).

Option B can be built only with a **new local login emulator plus replay**, or with private state/pipeline mutation. The former is a second state machine whose fake login must agree with the already-established remote session; the latter relies on internals and still must suppress fresh `set_protocol`/`login_start`. Neither is the simple public-API construction hypothesized in the question. A* also has substantial compatibility work—especially chat and plugin channels—but it does not require pretending that a new NMP login is the old remote login.

This is an architecture decision, not a claim of measured latency or memory savings. Agent 7 owns all benchmarks. Correctness gates precede any rollout: no gaps or duplicate inbound application, no dual writers, no stale-generation writes, no silent queue overflow, and no activation before the worker has applied the exact snapshot barrier.

### Terminology and evidence labels

- **Tier0:** the main-thread connection owner and minimal liveness/recovery kernel.
- **Tier2:** a Mineflayer bot and its plugins in a worker.
- **Packet body / raw packet:** the serialized packet including its packet ID, excluding the outer length frame, compression wrapper, and encryption. This is the `parsed.buffer` emitted by NMP (`minecraft-protocol@1.68.0:src/client.js:L83-L87`; `protodef@1.19.0:src/compiler.js:L110-L121`).
- **Snapshot:** an immutable protocol replay prefix plus negotiation/identity metadata and an outbound recovery journal, **not** a structured clone of a Mineflayer object graph.
- **Accepted write:** a write accepted by Tier0's ordered arbiter and submitted to the real NMP client. It does not mean acknowledged or processed by the remote server.
- **Epoch (`e`):** one physical remote session. **Generation (`g`):** one worker lease within an epoch. Both are included in every bridge message.
- **[V]** below marks verified behavior; **[D]** marks proposed design; **[Limit]** marks a compatibility or recovery boundary rather than a guarantee.

---

# Part I — Verified mechanisms and constraints

## 1. What the real NMP client actually does

### 1.1 Transport, transforms, and raw-packet boundary

[V] `Client` is an `EventEmitter`; construction creates a splitter and framer, initializes compression/encryption transforms to `null`, and sets the initial protocol state to HANDSHAKING (`minecraft-protocol@1.68.0:src/client.js:L16-L37`). `setSocket` connects the pipeline and installs socket/end/error handling. Encryption is inserted after framing on output and before splitting on input; compression is inserted after the serializer on output and after splitting on input (`minecraft-protocol@1.68.0:src/client.js:L157-L193,L212-L237`). The effective paths are:

```text
out: object -> serializer -> [compressor] -> framer -> [cipher] -> socket
in:  socket -> [decipher] -> splitter -> [decompressor] -> deserializer -> events
```

[V] The framer adds/removes only the outer VarInt packet length (`minecraft-protocol@1.68.0:src/transforms/framing.js:L14-L22,L27-L35,L48-L72`). The compressor adds a VarInt uncompressed-length field and synchronously deflates eligible packet bodies; the decompressor inflates and pushes the reconstructed packet body (`minecraft-protocol@1.68.0:src/transforms/compression.js:L15-L40,L43-L74`). Consequently A* avoids repeating decryption and decompression in the worker, but Tier0 still pays those costs and Tier2 still parses the packet body. No CPU saving is inferred from the topology alone.

[V] The deserializer emits `packet`, the packet-name event, `raw.<name>`, and `raw`; `parsed.buffer` and `parsed.fullBuffer` accompany the generic packet event (`minecraft-protocol@1.68.0:src/client.js:L82-L116`). ProtoDef's compiled parser sets `buffer` to exactly the bytes consumed for that packet and `fullBuffer` to the supplied input (`protodef@1.19.0:src/compiler.js:L110-L121`). A* must carry the `buffer`, not blindly carry `fullBuffer`, and must not add another compression wrapper or outer frame before worker parsing.

[V] `writeRaw(buffer)` writes directly to the compressor when compression is enabled, otherwise to the framer; `write(name, params)` instead serializes an object first (`minecraft-protocol@1.68.0:src/client.js:L240-L259`). Therefore worker-produced raw packet bodies can be submitted to the real client without re-serializing their fields. They still receive the real session's current compression and framing. Calling `writeRaw` with an already framed/compressed buffer would be incorrect.

### 1.2 Serializer/deserializer and state switching

[V] NMP publicly exports `createSerializer`, `createDeserializer`, `Client`, and `states` (`minecraft-protocol@1.68.0:src/index.js:L3-L19`). The factories select `toServer` or `toClient` according to `isServer`, and construct the schema for one protocol state (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L47-L58`). The deserializer is a `FullPacketParser`; it parses each supplied chunk as one full packet and emits an object-mode result (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L51-L53`; `protodef@1.19.0:src/serializer.js:L59-L91`).

[V] Assigning `client.state` replaces both serializer and deserializer, reconnects them around the existing compression transforms, and emits `state(new, old)` (`minecraft-protocol@1.68.0:src/client.js:L119-L147`). A worker cannot use one PLAY parser to consume subsequent CONFIGURATION bytes. A* records both packet and state-transition journal entries so its worker parser changes at exactly the same boundary.

[V] Protocol schemas are cached per isolate by `state;direction;version;compiled`; compilation merges `customPackets` before compiling (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L12-L44`). Merely pre-requiring NMP does not compile every version/state schema. Also, the cache key does **not** include `customPackets`: a warm shared isolate must not independently compile incompatible custom schema overlays for the same state/direction/version. This is a correctness constraint, not a performance observation.

### 1.3 `createClient({ stream })` is a fresh login, not mid-session attachment

[V] The `stream` option is documented as “a stream to use as connection,” and a custom Duplex still uses NMP serialization/deserialization (`minecraft-protocol@1.68.0:docs/API.md:L106-L110,L134-L139,L162-L162`). Its implementation calls `client.setSocket(options.stream)` and emits `connect` (`minecraft-protocol@1.68.0:src/client/tcp_dns.js:L9-L16`). The decisive next steps are:

```js
// createClient installs setProtocol; tcp_dns emits connect for options.stream.
client.write('set_protocol', {
  protocolVersion: options.protocolVersion,
  serverHost: taggedHost,
  serverPort: options.port,
  nextState: 2
})
client.state = states.LOGIN
client.write('login_start', { /* identity fields */ })
```

Source: `minecraft-protocol@1.68.0:src/createClient.js:L68-L76`; `minecraft-protocol@1.68.0:src/client/setProtocol.js:L5-L41` (the excerpt condenses only object fields/comments).

[V] `createClient` constructs a normal client, calls `options.connect(client)`, and installs the same protocol, keepalive, encryption, play, compression, channel, and version plugins as for TCP (`minecraft-protocol@1.68.0:src/createClient.js:L21-L39,L57-L76`). The stream changes the byte transport, not the session lifecycle. The public API documents `createClient` as performing login (`minecraft-protocol@1.68.0:docs/API.md:L106-L110`).

[V] On LOGIN success, modern NMP acknowledges login, enters CONFIGURATION, sends settings, and later acknowledges `finish_configuration` before entering PLAY. If already in PLAY, `start_configuration` triggers `configuration_acknowledged` and another CONFIGURATION transition (`minecraft-protocol@1.68.0:src/client/play.js:L32-L47,L49-L86`). These automatic messages are precisely why replaying history into a second fully live client would duplicate remote writes unless its output is muted or intercepted.

**Verified conclusion:** there is no evidence of a supported public mid-session start. Assigning the documented `state` property selects parsers, but doing so does not initialize authentication, chat sessions, `playerJoin`, channel state, or Mineflayer; private mutation is not equivalent to a supported mid-session API (`minecraft-protocol@1.68.0:docs/API.md:L189-L208`; `minecraft-protocol@1.68.0:src/client/play.js:L14-L30,L89-L111`).

## 2. The actual Mineflayer injection surface

[V] `mineflayer.createBot({ client })` accepts an existing client. It initially stores it in `bot._client`, loads plugin definitions, creates a client only if none was supplied, forwards `connect`, `error`, and `end`, and uses `client.version` to construct the registry. If `wait_connect` is falsy it proceeds immediately and schedules `inject_allowed`; otherwise it waits for `connect_allowed` (`mineflayer@4.39.0:lib/loader.js:L66-L78,L91-L116,L117-L136`). Plugins are retained before injection and invoked on `inject_allowed` (`mineflayer@4.39.0:lib/plugin_loader.js:L5-L13,L29-L43`).

[V] This gives A* a supported Mineflayer injection point, but not an empty interface. The default plugin set is eagerly required by the loader (`mineflayer@4.39.0:lib/loader.js:L1-L46`). At minimum a virtual client must provide:

| Surface | Verified consumer | Consequence for A* |
|---|---|---|
| EventEmitter packet names plus `connect`, `error`, `end`, `state` | `mineflayer@4.39.0:lib/loader.js:L106-L116`; `mineflayer@4.39.0:lib/plugins/game.js:L96-L147` | Re-emit NMP-equivalent events in order; an RPC-only high-level API is insufficient. |
| `version`, `username`, `uuid`, `state`, `ended`, `wait_connect` | `mineflayer@4.39.0:lib/loader.js:L115-L131`; `mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`; `mineflayer@4.39.0:lib/plugins/physics.js:L79-L91` | Initialize before `createBot`; mirror real protocol state synchronously with replay. |
| `write`, `writeRaw`, `end` | `mineflayer@4.39.0:lib/loader.js:L76-L79`; NMP raw semantics at `minecraft-protocol@1.68.0:src/client.js:L240-L259` | Route through the outbound arbiter. Worker `end` must be local during dehydration, never end physical TCP. |
| `registerChannel`, `unregisterChannel`, `writeChannel`, channel-named events | `mineflayer@4.39.0:lib/plugins/game.js:L90-L116`; NMP implementation at `minecraft-protocol@1.68.0:src/client/pluginChannels.js:L15-L35,L51-L80` | Reproduce registration, custom payload encode/decode, and named channel events; forwarding only parsed objects is not enough. |
| `chat`, `playerChat`, `systemChat`; signing state for authenticated chat | `mineflayer@4.39.0:lib/plugins/chat.js:L111-L158`; `minecraft-protocol@1.68.0:src/client/chat.js:L162-L175,L195-L233,L407-L457,L494-L535` | Use Tier0-owned chat RPC/signing or port the entire stateful chat chain. A simple `chat_message` serializer is not full compatibility. |
| `raw`, `raw.<name>`, generic `packet` metadata | `minecraft-protocol@1.68.0:src/client.js:L83-L87`; public contract at `minecraft-protocol@1.68.0:docs/API.md:L252-L259` | Required for external plugins that bypass `write`/named events. |

[V] Replay must start only after plugin injection. For example, the PLAY `login` event initializes entities and the world and triggers brand/settings writes (`mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`; `mineflayer@4.39.0:lib/plugins/blocks.js:L549-L561`; `mineflayer@4.39.0:lib/plugins/game.js:L100-L116`; `mineflayer@4.39.0:lib/plugins/settings.js:L95-L99`). Those replay-generated writes are expected locally but must be suppressed by Tier0 while the worker is hydrating.

## 3. Automatic responses that create dual-writer hazards

[V] NMP's keepalive plugin replies to every `keep_alive` with the same ID and owns a timeout (`minecraft-protocol@1.68.0:src/client/keepalive.js:L3-L24`). It must remain singular in Tier0.

[V] Mineflayer's position handler updates authoritative pose and can write `teleport_confirm` and `position_look`; its physics interval writes `position`, `look`, `position_look`, or `flying` (`mineflayer@4.39.0:lib/plugins/physics.js:L103-L139,L158-L205,L373-L453`). During PLAY→CONFIGURATION it disables physics, and its tick function refuses to run outside PLAY (`mineflayer@4.39.0:lib/plugins/physics.js:L79-L91,L492-L499`). A handoff that continues PLAY movement in CONFIGURATION is invalid.

[V] Mineflayer computes a weighted chunk rate and answers `chunk_batch_finished` with `chunk_batch_received` (`mineflayer@4.39.0:lib/plugins/blocks.js:L277-L300`). If Tier0 and a hydrating/active worker both answer, the server receives two rates.

[V] `minecraft-data` marks `sendsClientTickEndPacket` for 1.21.2 through latest and defines an empty `tick_end` body in 26.1 (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L994-L1000`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10743-L10746`). The complete physics tick/write paths in Mineflayer 4.39.0 contain no `tick_end` write (`mineflayer@4.39.0:lib/plugins/physics.js:L64-L91,L158-L205`). A* therefore needs an explicit version-gated Tier0 tick-end scheduler; assuming stock Mineflayer provides it would be false for this source snapshot.

[V] Configuration/resource-pack replies are also stateful. Mineflayer accepts resource packs during CONFIGURATION by writing result packets (`mineflayer@4.39.0:lib/plugins/resource_pack.js:L17-L27,L43-L83`), while NMP itself owns login/configuration acknowledgements (`minecraft-protocol@1.68.0:src/client/play.js:L39-L86`). Replayed automatic responses cannot be forwarded merely because they are valid in the worker's local state.

## 4. Node worker, port, buffer, and stream facts

The official references are listed with URLs and access dates in §14. **[V-N]** in this section refers to those official documents, not to a benchmark.

1. **[V-N] Ports and cloning.** A `MessageChannel` is an asynchronous two-way channel with linked ports; `postMessage` uses structured clone, supports typed arrays, and copies an `ArrayBuffer` unless it is in the transfer list. Transfer makes the buffer unusable on the sending side. Multiple `Buffer`/TypedArray views can share one ArrayBuffer and all become unusable on transfer. [N-W24, `MessageChannel`, `port.postMessage`, “Considerations when transferring TypedArrays and Buffers”].
2. **[V-N] No blanket zero-copy claim.** A raw NMP `Buffer` can be a view with a nonzero offset or share storage with the journal. A* may transfer only a uniquely owned exact ArrayBuffer whose other views are disposable; otherwise it copies the exact `byteOffset..byteOffset+byteLength` range. Transferring Tier0's only journal buffer would violate continuous recording. [N-W24, transfer considerations].
3. **[V-N] Backpressure is not supplied by `postMessage`.** The worker documentation exposes asynchronous message posting, not Writable `write(): boolean`/`drain` semantics. In contrast, Node streams document false-return/drain and high-water marks; highWaterMark is a buffering threshold, not a hard memory limit. [N-W24, `port.postMessage`]; [N-S26, “Buffering,” `writable.write`, Event `drain`]. A* therefore needs explicit credits/acks and byte caps in addition to any Duplex wrapper.
4. **[V-N] Custom Duplex contract.** A custom Duplex implements both `_read` and `_write`; readable `push()` has its own Boolean return, and the writable callback determines when buffered writes complete. [N-S26, “Implementing a duplex stream,” `readable._read`, `writable._write`]. This makes Option B *transport-constructible*, but says nothing about mid-session protocol support.
5. **[V-N] Termination and events.** `worker.terminate()` stops JavaScript execution as soon as possible and returns a Promise fulfilled at `exit`; `exit` is final, worker messages are emitted before `exit`, and an uncaught exception emits `error` and terminates the worker. Execution may stop at any point. [N-W24, Worker differences, Events `error`/`exit`, `worker.terminate`].
6. **[V-N] Resource limits are not process isolation.** `resourceLimits` covers young/old generation, code range, and stack; reaching limits terminates that Worker. It excludes external data including ArrayBuffers, command-line old/young generation flags can override the corresponding setting, and global OOM can still abort the process. [N-W24, `new Worker`, `resourceLimits`]. Parent-side queue caps remain mandatory.
7. **[V-N] Watchdog and preloading.** `online` means JavaScript has started, not that a bot is hydrated. `workerData` is structured-cloned and cannot contain functions, so external plugin callbacks cannot simply be passed as workerData; trusted module identifiers must be loaded inside the worker. [N-W24, `new Worker`, Event `online`]. Node also notes Workers are useful for CPU-intensive JavaScript and built-in asynchronous I/O is generally more efficient for I/O-intensive work; this audit makes no contrary performance assumption. [N-W26, Worker threads introduction].
8. **[V-N] Port cleanup.** `port.close()` disables further sending on either side and emits `close` on both ports. [N-W24, `port.close`, Event `close`]. This is part of dehydration, but it does not replace terminating/joining a dedicated Worker or destroying a session in a shared Worker.

## 5. Decision-critical Option A versus Option B

### 5.1 Construction traces

**Option A — supported injection, custom protocol adaptation. [D grounded in V]**

1. Tier0 creates and keeps the real remote `nmp.createClient`; its transforms, authentication, keepalive, state, and chat history never move.
2. At Tier0's generic packet recording point, assign an inbound sequence number to the parsed packet's raw `buffer` and state. Continue real-client processing and reserved replies.
3. Send the raw body and ordered state records over a per-bot `MessageChannel`. The worker reconstructs the same events with NMP's state-specific deserializer.
4. Construct `mineflayer.createBot({ client: virtualClient, ... })`; this is the documented injection branch that avoids another `mc.createClient` (`mineflayer@4.39.0:lib/loader.js:L73-L78,L102-L106`). Wait for `inject_allowed` before replaying the first packet.
5. Worker `write` serializes with the worker's current `toServer` schema; worker `writeRaw` already has a body. Both become generation-stamped arbiter requests. Tier0 alone calls the real client's `writeRaw`, which applies the real compression/framing/encryption path.
6. Keep reserved connection replies and authenticated chat in Tier0. Transfer movement and ordinary application writes only at an acknowledged activation barrier.

This is constructible with public Mineflayer injection and public NMP serializer/deserializer factories. The virtual client's channel/chat/event behavior is adaptation code, not functionality obtained for free.

**Option B1 — direct genuine `createClient({ stream })` mid-session. [V: unsupported]**

1. A MessagePort-backed Duplex can satisfy `setSocket`'s stream piping requirements (`minecraft-protocol@1.68.0:src/client.js:L178-L193`; [N-S26, custom Duplex]).
2. `createClient` immediately installs the normal connect/login plugins and `tcp_dns` emits `connect` for the supplied stream.
3. NMP emits a new `set_protocol(nextState: 2)` and `login_start`, starting in HANDSHAKING and moving to LOGIN (`minecraft-protocol@1.68.0:src/client/setProtocol.js:L15-L41`).
4. Those bytes are not valid as the next bytes of an already-PLAY or already-CONFIGURATION remote connection. Setting a local state field does not retroactively initialize `success`, PLAY `login`, `playerJoin`, chat sessions, or channel state (`minecraft-protocol@1.68.0:src/client/play.js:L14-L47,L89-L111`).

**Result: reject B1.** IPC versus Duplex changes only how those fresh-login bytes travel.

**Option B2 — genuine NMP behind a local login emulator and replay. [D; feasible only as a much larger design]**

1. Create a local unencrypted/uncompressed byte relay. While the worker is muted to the remote server, let its genuine `createClient({ stream })` perform a **new local-only** login with a synthetic server endpoint.
2. Feed recorded identity/login/configuration/PLAY packets in schema-correct order; consume the worker's local acknowledgements. Do not send remote `encryption_begin` into this unencrypted local session and do not let local `set_protocol`, `login_start`, settings, or configuration acknowledgements reach the remote server.
3. Replay to the live barrier, then convert subsequent remote decrypted/decompressed bodies into local framed bytes and local worker output into remote compression/encryption.
4. Preserve Tier0 transform state and implement an independent recovery parser/chat/state machine for worker failure.

B2 can reuse genuine NMP plugins after boot, but the synthetic boot must be indistinguishable from the recorded session for every `once('success')`, `once('login')`, and `playerJoin` consumer. Replaying a second PLAY `login` after an invented one would reinitialize Mineflayer and mishandle NMP's one-shot hooks (`minecraft-protocol@1.68.0:src/client/play.js:L14-L47`; `mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`). A mid-hydration PLAY→CONFIGURATION record additionally requires the emulator and remote relay to agree on which side answers each transition. B2 is not a public “start in PLAY” API; it is a protocol emulator plus A*-like journal and arbiter.

### 5.2 Dense comparison

| Criterion | A*: VirtualNmpClient over MessagePort | B1: direct `createClient({stream})` mid-session | B2: local login emulator + genuine NMP relay |
|---|---|---|---|
| Public API support for byte transport | Yes: injected Mineflayer client; public NMP serializer/deserializer (`mineflayer@4.39.0:lib/loader.js:L73-L78,L102-L106`; `minecraft-protocol@1.68.0:src/index.js:L9-L16`) | Yes for a **new** connection; no for attach (`minecraft-protocol@1.68.0:docs/API.md:L106-L110,L137-L139`) | Uses public client plus a new local server/emulator; remote mid-session semantics are custom |
| Start in current PLAY/CONFIGURATION | Custom replay/state adapter; no fake remote login | **No**: writes HANDSHAKING/LOGIN (`minecraft-protocol@1.68.0:src/client/setProtocol.js:L21-L41`) | Only after synthetic login/replay; not an atomic state switch |
| Physical socket/encryption/compression | Remains continuously in Tier0 real NMP (`minecraft-protocol@1.68.0:src/client.js:L212-L237`) | Direct relay would receive invalid fresh-login bytes | Tier0 can retain them, but must translate local clear framing to remote protected framing |
| Routine inbound parsing | **Two parses**: Tier0 real client and worker deserializer | Not viable | Can be one full parse in worker if Tier0 is only a raw relay; robust reserved replies/crash takeover add a shadow parser or on-demand recovery parse |
| Outbound serialization | Once in worker; Tier0 uses `writeRaw` (`minecraft-protocol@1.68.0:src/client.js:L255-L259`) | Not viable | Once in genuine worker NMP; Tier0 relays raw bytes |
| Default Mineflayer event/model behavior | High after correct raw replay; must wait for `inject_allowed` | Cannot reach valid existing state | High after an exact synthetic boot; accidental duplicate login is a major risk |
| NMP helper compatibility (`chat`, channels, signed chat) | Must implement/delegate; not automatic | Native helpers exist but initialize for the wrong new session | Best in-worker helper compatibility after exact boot; recovery still needs Tier0 mirror or delegation |
| `writeRaw` and `raw.<name>` | Explicitly reproduce body semantics and metadata (`minecraft-protocol@1.68.0:src/client.js:L83-L87,L255-L259`) | Native but wrong startup | Native in worker |
| Plugin channels | Reimplement or reuse the channel algorithm; registration changes must be journaled | Native fresh registration | Native, but replay-generated registration writes must be muted/deduplicated (`minecraft-protocol@1.68.0:src/client/pluginChannels.js:L28-L49,L75-L80`) |
| Authenticated chat continuity | Prefer Tier0 `client.chat` RPC so signing keys, last-seen chain, and history remain in one place (`minecraft-protocol@1.68.0:src/client/chat.js:L382-L457,L494-L535`) | Not valid | Worker chain can diverge from Tier0 after crash; Tier0 delegation or full bidirectional shadowing is still needed |
| PLAY→CONFIGURATION while hydrating | Record `PACKET` then `STATE`; Tier0 alone sends real acknowledgements; worker swaps parser at the same journal point | Cannot attach to either state | Emulator and live relay have two acknowledgement paths; exact muting/barrier required |
| Mid-active PLAY→CONFIGURATION | Real Tier0 transitions continuously; worker follows ordered records; reserved replies stay Tier0 | Not viable | Genuine worker transitions naturally, but crash takeover requires independently current Tier0 protocol/chat state |
| `keep_alive` | Existing real-client listener remains sole writer (`minecraft-protocol@1.68.0:src/client/keepalive.js:L9-L24`) | A second real client would create a second writer if fed the same packets | Must suppress one client's keepalive listener/output and preserve a Tier0 recovery owner |
| `position`/movement | Generation lease; Tier0 always reserves teleport confirmation and takes movement back on failure | Not viable | Lease still needed; genuine NMP does not solve duplicate Mineflayer/Tier0 physics |
| `tick_end` | Version-gated Tier0 scheduler in PLAY; worker copies suppressed | Not viable | Still needs an explicit owner; genuine NMP startup does not supply Mineflayer's missing writer |
| `chunk_batch_received` | Tier0-owned measurement/reply; worker copy suppressed | Not viable | Must select one owner and carry its timing state across recovery |
| Arbitrary plugin **API** compatibility | Good only to the extent the NMP client surface is faithfully implemented; conformance suite required | Full client surface but unusable mid-session | Strongest in-worker NMP API compatibility |
| Arbitrary plugin **state** handoff | Not generic: hidden closures/native objects require plugin-specific snapshot/replay support | Same fundamental problem, plus invalid boot | Same fundamental problem; genuine NMP does not serialize plugin closures |
| IPC unit | One raw packet body or control record per message; no extra Minecraft length frame inside the body | Ordered byte chunks into NMP splitter | Ordered clear **framed** bytes; worker NMP removes the local outer frame (`minecraft-protocol@1.68.0:src/transforms/framing.js:L27-L72`) |
| Backpressure | Explicit per-direction credits, acknowledgements, queue byte caps | A local Duplex adds `write`/`drain`, but port-to-port credits are still required | Same as B1 plus relay queues in both transform domains |
| Latency/work shape (qualitative only) | Cross-thread hop + second protocol parse + structured clone/copy or valid transfer | Not measurable as a valid session | Cross-thread hop + relay framing; possible less routine parsing, much longer/more complex cold boot |
| Fault containment | Strongest: current real client and reserved replies never leave Tier0 | No valid baseline | Physical transport can survive, but protocol/chat takeover is weaker unless Tier0 duplicates A*'s shadow state |
| Implementation complexity | High: virtual NMP surface, journal, arbiter, lifecycle | Rejected | **Highest**: B2 contains the A* journal/arbiter plus a version-correct login emulator and two relay domains |
| Decision | **Winner, with mandatory gates and stated limits** | **Reject** | Do not fund before A* correctness/benchmark evidence; fallback research only |

### 5.3 What neither option can honestly promise

- **[Limit] Generic plugin-state teleportation.** JavaScript closures, timers, class instances, world objects, and external plugin bookkeeping are not made serializable by either bridge. `workerData` itself cannot clone functions [N-W24, `new Worker`]. Full **client API** compatibility and full **arbitrary plugin state** continuity are separate claims. A* guarantees only protocol-derived Mineflayer state rebuilt by its replay plus explicitly journaled outbound reducers; external plugins need a snapshot/replay contract or must be reconstructed.
- **[Limit] Exactly-once remote effects.** The arbiter can make each accepted outbound body occur at most once on its ordered physical submission queue. If a worker dies after remote acceptance but before the application observes a response, the system cannot prove whether the server applied the action. Never replay inventory clicks, attacks, placements, or chat automatically after a crash.
- **[Limit] Transparent hot handoff with zero work.** A cold worker must reconstruct login, registries, entities, chunks, windows, and outbound-local state. A warm worker avoids some reconstruction only by paying double parsing/model memory before activation. No latency or memory winner is asserted without Agent 7's measurements.
- **[Limit] Replay-prefix retention is a first-class storage cost.** Without a versioned, plugin-complete state snapshot, an old prefix cannot be truncated merely because it is old: later cold hydration still needs its login, world, channel, and outbound-reducer history. Use bounded durable spill/checkpoint support, keep a warm shadow, or declare cold hydration unavailable when the retention budget is reached. During ACTIVE, inability to preserve recovery provenance must follow I9's explicit revoke/disconnect policy, not silent journal truncation.

# Part II — Proposed A* architecture

## 6. Authoritative journals, bridge records, and formal invariants

Everything in this part is **[D]** unless a sentence explicitly says **[V]**. Source citations explain the constraints that the design must satisfy; sequence numbers, leases, reducers, and barriers are proposed mechanisms.

### 6.1 One physical writer, two logical ownership classes

Tier0 is always the only code that calls the remote NMP client's write methods. “Worker-owned” therefore means that the arbiter accepts ordinary application writes from the current worker generation; it never means that the worker owns the socket.

The reserved set **R** is always Tier0-owned:

| Reserved operation | A* owner and reason |
|---|---|
| `keep_alive` | The real NMP listener replies in Tier0 for the entire epoch. Any worker copy is dropped (`minecraft-protocol@1.68.0:src/client/keepalive.js:L9-L24`). |
| `teleport_confirm` | Tier0 acknowledges each authoritative clientbound `position` immediately. The worker's Mineflayer-generated duplicate is suppressed (`mineflayer@4.39.0:lib/plugins/physics.js:L373-L446`). The forced `position_look` response is **not** in R; it follows the movement lease. |
| `tick_end` | Tier0's version-gated PLAY scheduler is the sole writer: one monotonic 50-ms Tier0 tick while PLAY, stopped outside PLAY, including when the worker is idle or looping. The 50-ms constant is also Mineflayer's physics timestep, but using it for this scheduler is a proposed policy requiring server validation, not a newly proven protocol rule (`mineflayer@4.39.0:lib/plugins/physics.js:L14-L15`). Tier0 ownership avoids a liveness gap and compensates for the absent writer in this Mineflayer source snapshot (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L994-L1000`; `mineflayer@4.39.0:lib/plugins/physics.js:L64-L91,L158-L205`). |
| `chunk_batch_received` | Tier0 measures each batch and replies for the entire epoch. The worker's Blocks plugin still updates its world and local average, but its write is suppressed (`mineflayer@4.39.0:lib/plugins/blocks.js:L277-L300`). |
| Automatic `pong` and `player_loaded` | Tier0 answers server `ping` and the applicable spawn/update-health lifecycle for the entire epoch; worker-generated copies are suppressed. Mineflayer otherwise writes these independently (`mineflayer@4.39.0:lib/plugins/game.js:L142-L147`; `mineflayer@4.39.0:lib/plugins/health.js:L11-L20,L24-L39`). |
| LOGIN/CONFIGURATION transition acknowledgements, configuration-time settings, `login_plugin_response`, finish/select-known-packs/code-of-conduct replies, and automatic resource-pack results | The real NMP client plus Tier0's configured resource-pack policy is authoritative. Replay and worker copies are suppressed (`minecraft-protocol@1.68.0:src/client/play.js:L32-L86`; `minecraft-protocol@1.68.0:src/client/pluginChannels.js:L69-L80`; `mineflayer@4.39.0:lib/plugins/resource_pack.js:L17-L27,L43-L83`). An application-specific accept/deny is a correlated RPC to that same Tier0 policy, never a second raw writer. |
| Chat acknowledgement chain and high-level `bot.chat`/`bot._client.chat` | Tier0's real NMP chat state signs/sends through a request RPC. Worker chat history still produces local `playerChat`/`systemChat`, but worker-originated raw acknowledgement/signing writes are suppressed (`minecraft-protocol@1.68.0:src/client/chat.js:L195-L233,L407-L457`). |
| Physical `end`/disconnect | Only an explicit application-wide disconnect or fatal Tier0 error may end the real client. Worker dehydration calls only `VirtualNmpClient.end`, which emits a local end and never reaches the socket. |

All other ordinary PLAY writes—movement/look/flying, held-item selection, inventory clicks, block/entity actions, settings changes, and custom payloads—follow the application lease. During HYDRATING they are evaluated only for local plugin behavior and recovery metadata; they are not submitted remotely. During ACTIVE_TIER2 they are eligible for acceptance. During IDLE_TIER0 and after the dehydration/crash revocation barrier they come only from Tier0.

**Initial-login and respawn application policy:** Tier0 must mirror configured login-time brand/settings (and any enabled automatic-respawn policy) whenever Tier0 holds the application lease; the current worker performs those writes only while ACTIVE. This hook runs for real-time lifecycle events, never merely because an old login is being replayed. Mineflayer emits brand/settings from its PLAY login listeners (`mineflayer@4.39.0:lib/plugins/game.js:L100-L116`; `mineflayer@4.39.0:lib/plugins/settings.js:L95-L99`). Otherwise dropping a hydrating worker's replay writes would incorrectly mean that an NMP-only Tier0 never sent the brand/settings at all. Hydration options and the recovery digest must match the Tier0 policy, and every real accepted bootstrap write appears in Jout.

**State check at acceptance:** the request's worker protocol state must equal Tier0's current state. A delayed PLAY write arriving after Tier0 entered CONFIGURATION is rejected, not “fixed up” and sent. This is necessary because NMP selects schemas by `client.state` (`minecraft-protocol@1.68.0:src/client.js:L119-L146`).

### 6.2 Journals and record schemas

Maintain two append-only journals for each physical epoch:

- **Inbound `Jin`:** `i`, epoch, kind (`PACKET`, `PACKET_END`, `STATE`, or `LIFECYCLE`), state-before/state-after, raw packet body for `PACKET`, new/old state for `STATE`, lifecycle name/metadata for `LIFECYCLE`, and immutable byte ownership. `i` is contiguous from the selected replay origin. `PACKET` represents generic `packet` plus the packet-name event; the matching `PACKET_END` represents `raw.<name>` followed by `raw`. This phased record is necessary because NMP emits generic packet, then the named event, then the two raw events (`minecraft-protocol@1.68.0:src/client.js:L83-L87`), while a named `start_configuration`/`finish_configuration` handler can synchronously emit STATE—and initially `playerJoin`—before those raw events (`minecraft-protocol@1.68.0:src/client/play.js:L49-L111`). STATE and LIFECYCLE therefore occupy their own ordered records between PACKET and PACKET_END when that is what the real client did. Record real `playerJoin` rather than guessing it from a PLAY packet. The virtual client's initial local `connect` describes the bridge attachment, not a second physical connection. Snapshot/activation/dehydration barriers are legal only at a completed packet boundary, never between PACKET and PACKET_END.
- **Outbound `Jout`:** `o`, epoch, generation, source (`TIER0`, `WORKER`, `CHAT_RPC`), packet name/state, raw body when submitted through `writeRaw`, a small canonical recovery summary for known semantic writes, `afterIn = currentInboundSequence`, and disposition (`ACCEPTED`, `REJECTED`, `ABORTED`). Only `ACCEPTED` entries form the contiguous accepted-output sequence `o`; rejected attempts retain separate diagnostic IDs.

Install one idempotent instrumentation boundary around the real client's `write` and `writeRaw` before any NMP automatic response can run. NMP keepalive/configuration/chat plugins call the same `client.write`, and `writeChannel` funnels into it (`minecraft-protocol@1.68.0:src/client/keepalive.js:L15-L23`; `minecraft-protocol@1.68.0:src/client/pluginChannels.js:L75-L80`). The boundary tags the current source/generation and journals once; an arbiter-originated call must not be recorded a second time by the wrapper. Semantic `write` entries retain their canonical summary, while `writeRaw` entries retain exact body bytes. Precheck the relevant serializer/framer/compressor writability because both public methods otherwise return silently when not writable (`minecraft-protocol@1.68.0:src/client.js:L240-L259`). Physical socket failure still moves the epoch to DISCONNECTED rather than turning an ACCEPTED journal entry into proof of remote processing.

The replay origin is the first LOGIN-success/configuration record needed to initialize NMP/Mineflayer, not an arbitrary recent PLAY packet. It must include the actual PLAY `login`, registry/dimension data, every subsequent world/entity/window packet, and all state transitions. Authentication key-exchange packets can be omitted only because Tier0 retains the established protected session and the worker is not asked to authenticate. If the retained prefix cannot reconstruct a required plugin, cold hydration is unsupported for that plugin.

For raw input, Tier0 records NMP's `parsed.buffer`; the packet-body meaning is verified at `protodef@1.19.0:src/compiler.js:L110-L121`. For semantic writes, the virtual client captures `name` before serialization and a **whitelist of primitive recovery fields**, not an arbitrary class object. The raw body remains authoritative for the physical write. Known reducers require at least:

| Recovery data | Why it must be outbound, not merely inferred from inbound |
|---|---|
| Last accepted `position`, `look`, `position_look`, `flying`, authoritative clientbound `position`, and pending teleport response | Tier0 must resume a server-plausible pose after termination without replaying stale movement. Mineflayer sends these independently of later server echoes (`mineflayer@4.39.0:lib/plugins/physics.js:L103-L139,L158-L205`). |
| `held_item_slot` and selected quick-bar generation | The local selection write occurs in `setQuickBarSlot`; recovery must not silently revert to an older slot (`mineflayer@4.39.0:lib/plugins/simple_inventory.js:L51-L60,L150-L150`). During replay a reducer may call this method while output is muted. |
| `window_click`, legacy action ID, `stateId`, open/close-window state, and outstanding transaction correlation | Mineflayer maintains action IDs, state IDs, predicted slots, and confirmation queues outside the inbound packet bytes (`mineflayer@4.39.0:lib/plugins/inventory.js:L29-L45,L419-L443,L509-L555,L572-L675`). Do not resend clicks; restore counters/correlation or wait for a safe barrier. |
| `use_item`/interaction sequence and latest accepted control-neutralization writes | Sequence/counter continuity and controlled physics stop cannot be reconstructed reliably from world packets alone (`mineflayer@4.39.0:lib/plugins/inventory.js:L120-L142`). |
| Channel registrations and serializable schemas, brand/settings writes | Channels determine how later `custom_payload` bodies are decoded (`minecraft-protocol@1.68.0:src/client/pluginChannels.js:L28-L67`). Non-serializable custom parser functions require a trusted module identifier or an explicit unsupported result. |

Every accepted outbound record's `afterIn` provides a deterministic replay fold: after applying inbound record `i`, apply recovery reducers for accepted output records with `afterIn === i` in ascending `o`. Reducers update recovery metadata and specifically supported local bot fields; they **never re-execute clicks, attacks, chat, placements, or other remote effects**. Unsupported reducers mark cold hydration incomplete rather than pretending to be current.

### 6.3 Formal invariants

Let `S` be the snapshot sequence, `A` the activation barrier, `D` the dehydration barrier, `e` the epoch, and `g` the worker generation.

- **I1 — Physical singularity:** at most one real remote NMP client and one socket exist for `e`; only Tier0 submits bytes to it. Worker `end`, crash, and timeout cannot directly close it.
- **I2 — Contiguous inbound application:** the worker's `nextI` advances only by one after successful parse and synchronous event dispatch. Snapshot contains exactly `Jin[0..S]`; live delivery begins at `S+1`. An item is in exactly one of prefix or live FIFO. A sequence mismatch, parse failure, checksum failure, or state mismatch aborts activation.
- **I3 — No bypass:** until `COMMIT(e,g,A,o)`, every worker write is non-remote. After commit, ordinary requests must carry `(e,g)` and are accepted only while that generation holds the application lease. Reserved writes remain Tier0-only even in ACTIVE.
- **I4 — Atomic activation:** Tier0 verifies `appliedI === A`, `lastSentI === A`, all live records `> A` are still queued in Tier0, worker muted-output watermark has arrived, and safety guards hold. In one main-thread turn it changes the lease and lifecycle state, then queues `COMMIT` before `A+1`. No record after `A` can reach the worker before the commit.
- **I5 — At-most-once accepted output:** each accepted arbiter entry has one unique `o` and one real-client submission. Worker retry uses the same request ID and receives the original disposition; it never creates a second physical submission. This invariant does not assert remote exactly-once effects.
- **I6 — Continuous epoch recording:** Jin records in every connected lifecycle state, including ACTIVE. Jout records every accepted worker and Tier0 write, including position/look/held-item/inventory actions. Worker termination changes the generation, never the journal's epoch or sequence.
- **I7 — Reserved-response singularity:** for each keepalive ID, teleport ID, tick scheduler, chunk batch, and configuration transaction, only Tier0 produces the reserved response. Worker-generated equivalents are filtered even if a plugin bypasses high-level policy.
- **I8 — Monotonic dehydration:** once revocation at `D` begins, no new external worker action is admitted. Requests at or before the accepted drain watermark retain their disposition; all later/stale requests are rejected. Tier0 owns new responses immediately after the same barrier.
- **I9 — No silent loss under pressure:** neither queue nor journal overflow may drop a packet and continue as healthy. Stop delivery/pause input where possible, revoke a lagging worker, spill under a bounded policy, or disconnect explicitly. A gap invalidates I2 and forbids future activation for that epoch.
- **I10 — Cleanup before IDLE:** DEHYDRATING/CRASH_RECOVERY reaches IDLE_TIER0 only after lease revocation, final disposition propagation, worker exit or per-session destruction, port closure, listener/timer removal, and release of queue references. The real socket remains governed only by Tier0.
- **I11 — Application meaning of “applied”:** `appliedI` covers parsing, synchronous EventEmitter listeners, and explicitly tracked replay reducers. Arbitrary asynchronous plugin work is not presumed complete; plugins requiring it must participate in the readiness/quiescence API.

### 6.4 Snapshot-to-live FIFO without duplicates or gaps

1. **Start buffering before doing asynchronous work.** On a hydration request in IDLE, allocate `(e,g)` and the live FIFO first. All new Jin records continue to be appended even if Worker construction, module loading, or snapshot transfer stalls.
2. **Take an atomic prefix marker.** In one main-thread turn, read `S = currentI`, freeze references/lengths for `Jin[0..S]` and applicable Jout reducers, and capture current identity/version/state metadata. Records after `S` go only to live FIFO. Immutable journal entries avoid mutation while transferring.
3. **Construct the worker and channel.** Transfer one port, not the real socket. Wait for module preload, VirtualNmpClient construction, `createBot({client})`, and `inject_allowed`; `online` alone is insufficient [N-W24, Event `online`]. Resource limits and parent queue caps are installed here (§11).
4. **Replay the prefix.** Send `SNAPSHOT_BEGIN(e,g,S,originState)`, ordered records, then `SNAPSHOT_END(S)`. The worker validates every `i`, raw length/hash, and state. It emits local events but all remote writes are muted. `STATE` records replace its serializer/deserializer at the same boundary as Tier0.
5. **Apply supported outbound reducers.** Fold Jout by `afterIn`/`o`; do not send the recorded action again. If a reducer is unsupported or a legacy window transaction remains unresolved, hydration may continue as a shadow but cannot become ACTIVE until a safe barrier resolves it.
6. **Append, never swap to a second unordered path.** After `SNAPSHOT_END`, send live records in ascending `i`. Records that arrived during snapshot transfer are already queued in that same order. The worker acknowledges contiguous applied watermarks and returns credits. No direct socket-to-worker “live” listener is enabled.
7. **Close the catch-up window.** When the worker has nearly caught up, Tier0 chooses `A = lastSentI` and temporarily stops sending further records to that worker. It continues recording and reserved replies. The worker finishes through `A`, drains its local serialized/muted request queue, and sends `READY(e,g,A,mutedWatermark,recoveryDigest)`.
8. **Commit atomically.** Tier0 validates I2–I4 and the safety guards, records the current accepted output watermark `o`, changes to ACTIVE_TIER2 with application owner `g`, and posts `COMMIT(e,g,A,o)`. It then resumes the FIFO at `A+1`. The worker unmutes only on COMMIT. Any worker request before that message remains hydration output; any request stamped with an older generation is rejected afterward.
9. **Failure before commit is harmless to remote output.** Tier0 remains application owner, revokes `g`, terminates/cleans the worker, and enters CRASH_RECOVERY before returning to IDLE. Buffered live records stay in Jin; no activation replay is necessary to keep the physical session alive.

**ASCII sequence barrier:**

```text
Tier0 Jin:  ... S | S+1 ... A | A+1 A+2 ...        (never stops recording)
Snapshot :  [0..S]                               |
Live FIFO:          [S+1...A] | [A+1...]          |
Worker:    replay/muted ------> READY(A)          | apply in order
Lease:     TIER0 ------------------\---------------\--> WORKER(g), ordinary only
Messages:                           COMMIT(A,o) ----^ then release A+1
```

### 6.5 Mid-hydration and mid-active PLAY→CONFIGURATION

The journal does not infer state only from a packet name in the worker. It replays the exact observed order:

```text
PACKET(i, state=play, raw=start_configuration)       # generic + named
STATE(i+1, play -> configuration)
PACKET_END(i+2)                                      # raw.<name> + raw
... configuration packets, each with PACKET_END ...
PACKET(j, state=configuration, raw=finish_configuration)
STATE(j+1, configuration -> play)
LIFECYCLE(j+2, playerJoin)                           # only when really emitted
PACKET_END(j+3)
```

On the real client, NMP sends `configuration_acknowledged` when leaving PLAY and `finish_configuration` when finishing CONFIGURATION (`minecraft-protocol@1.68.0:src/client/play.js:L49-L86`). Those real writes happen once in Tier0 and appear in Jout. In the worker:

1. Deliver the PLAY `start_configuration` event while its virtual state is PLAY. Mineflayer disables physics on this event (`mineflayer@4.39.0:lib/plugins/physics.js:L492-L499`).
2. Suppress worker acknowledgements/settings/resource-pack duplicates. Apply the following STATE record to replace worker serializers before parsing a CONFIGURATION body.
3. During hydration, continue buffering and replaying; do not reset the snapshot or start a second worker merely because the state changed.
4. During ACTIVE, Tier0's real client transitions regardless of worker health. Ordinary worker writes whose stamped state no longer matches are rejected. The worker resumes PLAY movement only after the recorded return to PLAY and Mineflayer's normal authoritative position handling.
5. If the worker dies in CONFIGURATION, Tier0 continues all reserved configuration exchanges, consumes/logs resource-pack and registry records, and makes no PLAY movement writes. A replacement replays through the same transition; it never sends a second remote acknowledgement.

This design deliberately does **not** activate a second genuine NMP client against the remote stream, avoiding the fresh-login defect established in §1.3.

## 7. Lifecycle state machine and ownership

### 7.1 Required state machine

```text
DISCONNECTED --connect(new e)--> CONNECTING --ready/origin--> IDLE_TIER0
IDLE_TIER0 --hydrate(e,g)--> HYDRATING --READY(A)+COMMIT--> ACTIVE_TIER2
ACTIVE_TIER2 --dehydrate--> DEHYDRATING --revoke+join+cleanup--> IDLE_TIER0
HYDRATING --explicit clean cancel+cleanup--> IDLE_TIER0

HYDRATING / ACTIVE_TIER2 / DEHYDRATING
  --worker error, timeout, limit exit, parser gap, port failure--> CRASH_RECOVERY
CRASH_RECOVERY --recoverable or quarantined+cleanup--> IDLE_TIER0

ANY_CONNECTED --physical socket/NMP fatal end or error--> DISCONNECTED
CRASH_RECOVERY --physical/protocol continuity lost--> DISCONNECTED
DISCONNECTED --another explicit connection, always a new epoch--> CONNECTING
```

There is no ACTIVE_TIER2→IDLE_TIER0 shortcut: ACTIVE must pass through DEHYDRATING or CRASH_RECOVERY. HYDRATING may abort directly to IDLE only for an explicit non-fault cancellation after the same cleanup checks; worker faults always use CRASH_RECOVERY.

Any physical `end`/fatal socket or NMP error in any state forces DISCONNECTED, immediately invalidates `e`, rejects outstanding bridge requests, and cleans up the worker. CRASH_RECOVERY is for **worker-side** failure while the physical session remains viable. A new physical connection always creates a new epoch and new journals; old worker requests can never be accepted into it. The NMP socket listeners map socket close/end/timeout and fatal errors into client termination behavior (`minecraft-protocol@1.68.0:src/client.js:L157-L193`).

### 7.2 Transition guards and actions

| From → to | Guard | Atomic/action requirements |
|---|---|---|
| DISCONNECTED → CONNECTING | Explicit connect; allocate new `e` | Create real NMP/TCP and Jin/Jout recorders before replay is possible. No old `g` is valid. |
| CONNECTING → IDLE_TIER0 | Real authenticated session and a valid replay origin exist; reserved handlers are installed | Tier0 owns all output. Normally wait for initial PLAY readiness; a server stuck in configuration remains Tier0-only. |
| IDLE_TIER0 → HYDRATING | Journal contiguous, queue capacity available, activation policy permits | Allocate `g`, start live FIFO, then snapshot `S`; no worker output is remote. |
| HYDRATING → IDLE_TIER0 | Explicit non-fault cancellation only; no worker fault or journal gap | Revoke muted generation, dispose/join, close ports and clear listeners/timers before IDLE. Any fault instead uses CRASH_RECOVERY. |
| HYDRATING → ACTIVE_TIER2 | I2/I4, `READY(A)`, current socket/state, compatible recovery digest, safe pending-operation guards | Single-turn lease change + COMMIT; then release `A+1`. Reserved operations never move. |
| ACTIVE_TIER2 → DEHYDRATING | Explicit graceful request | Block new application actions; choose `D`, close/quiesce, stop local timers, drain to `oD`, revoke. |
| DEHYDRATING → IDLE_TIER0 | Tier0 owns all output; worker exited or session disposed; ports/listeners/timers cleaned | Keep the same `e`, Jin, Jout, and physical socket. |
| HYDRATING/ACTIVE/DEHYDRATING → CRASH_RECOVERY | Worker fault, timeout, limit exit, port/message error, or unrecoverable queue pressure | Revoke `g` immediately in Tier0 before awaiting termination. Drop stale requests, preserve journals, run protocol-specific recovery. |
| CRASH_RECOVERY → IDLE_TIER0 | Physical session healthy, reserved replies current, required teleport/window recovery resolved or explicitly quarantined, cleanup complete | Automation remains disabled if inventory/protocol state is unsafe. A later hydration uses `g+1` and a new snapshot. |
| any connected state → DISCONNECTED | Physical loss, unrecoverable parse/state divergence, or policy-mandated queue/journal overflow disconnect | Invalidate epoch, reject requests, terminate/dispose worker, close ports/timers; never replay remote actions onto a new connection. |

### 7.3 Exact response/writer matrix

“Worker” below always means only the current `(e,g)` and only ordinary writes routed through Tier0. “W≤D / T0>D” means the worker may finish writes caused by records through the dehydration barrier; Tier0 handles later causes.

| Packet/response family | IDLE_TIER0 | HYDRATING | ACTIVE_TIER2 | DEHYDRATING | CRASH_RECOVERY |
|---|---|---|---|---|---|
| `keep_alive` | Tier0 real NMP | Tier0 | Tier0 | Tier0 | Tier0 |
| Clientbound `position`: `teleport_confirm` | Tier0 | Tier0 | **Tier0**, immediately | Tier0 | Tier0 |
| Clientbound `position`: forced `position_look` | Tier0 from authoritative packet | Tier0; replay copy muted | Worker under movement lease; Tier0 detects whether accepted | W≤D / T0>D; no new physics | Tier0 only if no matching accepted response; never resend blindly |
| Routine `position`, `look`, `position_look`, `flying`, control actions | Tier0 neutral/latest-pose keeper | Tier0 | Worker | Finish neutralization ≤D, then Tier0 | Tier0 neutral/latest-pose keeper after revocation |
| `tick_end` in supported versions | Tier0 in PLAY | Tier0 in PLAY | **Tier0 in PLAY** | Tier0 in PLAY | Tier0 in PLAY; stopped in CONFIGURATION |
| `chunk_batch_received` | Tier0 | Tier0 | **Tier0** | Tier0 | Tier0 |
| Automatic `pong` / `player_loaded` | Tier0 | Tier0; replay copies muted | **Tier0** | Tier0 | Tier0 |
| Brand/settings and enabled auto-respawn lifecycle writes | Tier0 configured policy | Tier0 on real events; replay copies muted | Current worker on real events; Tier0 filters replay/stale copies | Finish real event ≤D, then Tier0 | Tier0 configured policy; no historical replay |
| LOGIN/CONFIGURATION acknowledgements/settings/known-packs/code-of-conduct | Tier0 | Tier0; replay copies muted | Tier0 | Tier0 | Tier0 continues current real state |
| Resource-pack result | Tier0 configured policy | Tier0; worker copy muted | Correlated application RPC to the same Tier0 policy | Complete existing RPC only | Tier0 policy; no duplicate result for the same request |
| Chat signing, last-seen acknowledgement, high-level chat | Tier0 | Tier0; replay writes muted | Worker calls Tier0 chat RPC; raw duplicate suppressed | Drain accepted RPC; reject new | Tier0 remains chain owner; do not retry uncertain chat |
| Held-item and inventory clicks | Tier0/application API | No remote worker write | Worker | No new clicks; finish/close/quiesce ≤D, then Tier0 | No click replay; Tier0 applies inbound sync and window policy |
| Ordinary custom payload/channel registration | Tier0/application API | Local registration only; remote copy muted | Worker if current state and serializable channel contract | Drain accepted, reject new | Keep registry journal; no automatic re-registration flood |
| Worker `end` | N/A | Local abort only | Local request to dehydrate | Local Mineflayer cleanup | No effect on real socket |

The Tier0 chunk-rate and tick schedulers are independent of worker progress by design. Their values/cadence require correctness and benchmark validation; no stock-Mineflayer behavior is invented for them. In particular, `chunk_batch_received` still uses the measured batch algorithm evidenced at `mineflayer@4.39.0:lib/plugins/blocks.js:L277-L300`, but there is exactly one such algorithm instance authorized to write.

## 8. Graceful dehydration and resource disposal

### 8.1 Barrier and drain protocol

1. **Reject new work.** Set DEHYDRATING and make the worker's external action API return a dehydration error for new movement goals, clicks, chat, and plugin tasks. Choose `D = lastSentI`; records after `D` remain only in Tier0's journal and are handled by Tier0.
2. **Finish inbound through D.** The worker parses and synchronously dispatches through `D`. Tier0 continues recording, keepalive, teleport confirmation, chunk replies, tick end, and configuration handling without interruption.
3. **Quiesce windows first.** Reject new clicks; await tracked existing click promises up to a bounded policy deadline. If `bot.currentWindow` is non-null, close that window once and await the resulting local/server synchronization policy. Do not gratuitously close window 0 when no container is open. Mineflayer's close path writes `close_window`, copies inventory, and on older protocols can issue a sync click, so those writes must occur **before** the final output watermark (`mineflayer@4.39.0:lib/plugins/inventory.js:L365-L370,L433-L455`).
4. **Neutralize controls.** Call `clearControlStates` and accept the resulting sprint/sneak/input writes before stopping output (`mineflayer@4.39.0:lib/plugins/physics.js:L247-L303`). Cancel pathfinder/goals through their own plugin lifecycle; no assumption is made that setting one Boolean stops every plugin timer.
5. **Run Mineflayer's actual cleanup.** Call worker-local `bot.end('dehydrate')`; the VirtualNmpClient emits local `end` but does not send a remote disconnect. Mineflayer's physics cleanup clears its interval on `end` (`mineflayer@4.39.0:lib/plugins/physics.js:L98-L101,L498-L500`). This explicit step is necessary because merely setting `physicsEnabled=false` still reaches `updatePosition` when `shouldUsePhysics` is true (`mineflayer@4.39.0:lib/plugins/physics.js:L79-L91`).
6. **Drain exactly defined watermarks.** The worker rejects writes after local end and sends `QUIESCED(e,g,D,wMax)`. Tier0 has already returned a disposition for every request through `wMax`; let `oD` be the last accepted output. Wait for the arbiter queue to be empty and all accepted calls to have been submitted in order. If the real socket has signalled backpressure, wait for its drain with a timeout ([N-S26, Event `drain`, `writableNeedDrain`]).
7. **Revoke atomically.** In one Tier0 turn, set application owner to TIER0, reject every later request stamped `g`, record the revocation, and send `REVOKE(e,g,D,oD)`. Tier0 now answers any forced movement caused by records after `D`. Reserved ownership never changed.
8. **Dispose and join.** A dedicated worker acknowledges disposal, then Tier0 calls and awaits `worker.terminate()` if it has not exited cleanly; termination's Promise resolves at `exit` [N-W24, `worker.terminate`]. In a shared worker, destroy only this bot/session and its per-session channel; do not terminate sibling bots.
9. **Release all bridge resources.** Close both ends that Tier0 owns as appropriate with `port.close()`, remove Worker/port/client forwarding listeners, clear heartbeat/readiness/drain/dehydration timers, release queued buffer references and transfer ownership records, and delete the generation from the session registry [N-W24, `port.close`]. Do not remove Tier0's permanent Jin/Jout recorders or liveness handlers.
10. **Enter IDLE only after cleanup.** The epoch and journals continue. A future activation increments `g` and takes a new snapshot; it cannot resurrect timers or promises from the old worker.

**Drain precision:** NMP's public `write` and `writeRaw` return no completion Promise and silently return when their target stream is not writable (`minecraft-protocol@1.68.0:src/client.js:L240-L259`). Therefore `oD` means **accepted and submitted to real NMP**, not remote application acknowledgement. Protocol-level completion requires a packet-specific response (for example a window update/transaction), and transport-level flush requires observing the actual writable stream. A graceful implementation must not advertise stronger delivery than it measured. If stronger write callbacks are required, the arbiter must wrap the real writable pipeline rather than infer completion from `client.write`'s return.

### 8.2 Timeout escalation

Every wait above has a parent-owned deadline: worker bootstrap, snapshot acknowledgement, READY, click/window quiescence, QUIESCED, output drain, disposal, and exit. A deadline does not pause the real keepalive/configuration kernel. On expiry:

- immediately revoke the application lease in Tier0;
- reject later worker writes as stale;
- call `terminate()` for a dedicated worker or terminate the whole shared worker if its event loop is unrecoverable;
- enter CRASH_RECOVERY, not IDLE, until the window/movement/configuration checks in §9 complete.

No “cancel” message is relied upon to stop an infinite JavaScript loop, because that loop cannot service the port. Node explicitly permits execution to stop at any point under `worker.terminate()` [N-W24, Worker differences].

## 9. Crash, timeout, loop, and memory-limit recovery

### 9.1 Detection and immediate containment

| Failure | Detection in parent/Tier0 | Immediate action while remote socket remains open |
|---|---|---|
| Uncaught worker exception | Worker `error`, then termination/`exit` [N-W24, Events `error`/`exit`] | Revoke `g` synchronously; Tier0 already owns reserved replies and takes ordinary movement back. Preserve accepted Jout; reject new application calls. |
| Infinite loop / stalled event loop | Missed heartbeat plus lack of applied-input/output-disposition progress; bootstrap/READY/heartbeat deadlines | Do not wait for a port reply. Revoke, call `terminate()`, await `exit`, recover. Node stops JS as soon as possible, not at a cooperative checkpoint [N-W24, `worker.terminate`]. |
| Explicit timeout during hydration/dehydration | Parent-owned transition timer | Same containment; a hydration timeout never exposes partially replayed output, while a dehydration timeout requires movement/window checks before IDLE. |
| Heap/resource limit | Worker terminates when its configured JS-engine limits are reached [N-W24, `resourceLimits`] | Treat exactly like an unexpected exit. Do not assume all queued writes were accepted; Jout is the only authority. |
| `messageerror`, deserializer error, sequence/state/checksum mismatch | Port or VirtualNmpClient error | Abort generation. A parser gap invalidates that worker only; Tier0's already-valid real-client stream and journal remain authoritative. |
| Port close / unexpected clean exit | `close`/`exit` before expected disposal | Revoke and recover; clean process exit is not evidence of a clean protocol handoff. |
| Shared-worker failure | Any of the above affecting multiple session ports | Revoke every generation in that isolate immediately, terminate the isolate, then run independent recovery per bot. Other isolates and all Tier0 sockets continue. |
| External-buffer/journal growth or global OOM | Parent byte accounting / process failure | Revoke a lagging worker and spill/stop under policy. `resourceLimits` excludes ArrayBuffers and global OOM can abort the process, so absolute survival cannot be promised [N-W24, `resourceLimits`]. |
| Native-addon/process abort | Outside ordinary JS exception containment | **[Limit]** Worker threads are not a security/process boundary for every native failure. Use a separate process if this failure class must be contained. |

Worker messages sent before `exit` are delivered before that event [N-W24, Event `message`], but revocation is based on generation, not arrival optimism. A write first observed after revocation is stale and rejected. A write accepted before revocation has exactly one Jout disposition and is not repeated.

### 9.2 Continuous ACTIVE recording is the recovery snapshot

While ACTIVE, Tier0 continues to parse and journal every real inbound packet; it never becomes a passive socket. For every worker output, the arbiter performs this order:

```text
validate(e,g,state,lease) -> assign request disposition -> journal(name, raw, summary, afterIn)
                          -> submit once to real NMP -> acknowledge accepted o to worker
```

Thus position/look/flying, held-item selection, inventory clicks, and custom payloads are already recorded when termination occurs. Tier0 does not depend on a final worker snapshot that an infinite loop could not send. If serialization fails in the worker, nothing reaches the arbiter; if arbiter validation fails, Jout records a rejection, not an accepted remote effect; if the real client later fails, the epoch moves to DISCONNECTED rather than replaying actions elsewhere.

The recovery reducer state contains at least the latest authoritative clientbound position, latest accepted worker pose, latest held slot, interaction/action counters, channel registry, known open window and close watermark, and unresolved protocol correlations. It is updated continuously, not constructed during crash handling.

### 9.3 Protocol-specific recovery

#### A. Death during initial or repeated CONFIGURATION

1. Tier0's real NMP has already changed parser state and owns all login/configuration acknowledgements, settings, known-packs/code-of-conduct, login-plugin, keepalive, and configured resource-pack responses. It continues those exchanges without waiting for a replacement worker (`minecraft-protocol@1.68.0:src/client/play.js:L32-L86`).
2. Invalidate the worker generation and discard its partial parser/bot. Do not resend any acknowledgement that appears as ACCEPTED in Jout. Reject delayed PLAY writes because the current state is CONFIGURATION.
3. Keep Jin recording registry data, feature flags, resource packs, and finish events. On return to PLAY, Tier0 handles the authoritative position/teleport and remains motionless except required responses until recovery is safe.
4. A replacement starts from the retained replay origin and encounters the same PACKET/STATE/LIFECYCLE sequence. If it starts after a transition, the prefix still includes that transition; never initialize it with a bare `state = configuration` and hope login hooks agree.
5. If Tier0 itself encounters a parse/state error or lacks a required configuration response policy, physical/protocol continuity is no longer established: disconnect explicitly rather than emit guessed packets.

#### B. Death during movement or immediately after a server teleport

1. Revoke further worker movement and neutralize the Tier0 control model. The real client continues keepalive/tick-end/chunk/configuration responses.
2. For each clientbound `position`, Tier0 has already sent `teleport_confirm`. Track its inbound `i` and whether any accepted forced `position_look` with `afterIn >= i` completed the required response.
3. If no matching response was accepted, Tier0 sends one response using the coordinates/angles derived from that authoritative packet, not an older worker goal. If a response was accepted, do not send another. If a newer authoritative position/respawn supersedes it, discard the stale pending pose and follow the newer packet.
4. Resume only a conservative latest-pose keeper in PLAY. Do not replay historical movement packets, restore sprint/jump/pathfinder goals, or simulate missed worker ticks. Mineflayer's own handler resets physics around forced positions and CONFIGURATION, which is the behavior the next replay will reconstruct (`mineflayer@4.39.0:lib/plugins/physics.js:L373-L453,L492-L499`).
5. Rehydration is allowed only after pending teleport responses and recovery metadata agree. A server kick or impossible-position disconnect is a physical transition to DISCONNECTED, not something to hide with reconnect-and-replay.

#### C. Death with a window or inventory click in flight

1. **Never replay the click.** If it was ACCEPTED, the server may already have applied it; if only attempted, the application receives an uncertain/failed result. Jout's `o`, legacy action ID, `stateId`, and `afterIn` determine what is known.
2. Freeze new clicks and automation. Continue applying all real `window_items`, `set_slot`, `set_player_inventory`, `transaction`, open/close-window, held-item, and respawn records to Tier0's recovery model. Mineflayer's own nuanced trailing-window handling demonstrates why simply dropping packets for an old window ID is unsafe (`mineflayer@4.39.0:lib/plugins/inventory.js:L751-L851`).
3. If the journal proves a non-inventory container was open and no close was accepted, the configured crash policy may submit **one** `close_window` from Tier0. If a close was already accepted, send none. Await the server close/synchronization only for a bounded period. This is a policy action, not an assertion that close is idempotent.
4. For pre-1.17 transactions, correlate confirmations with the journaled action IDs and resume counter allocation from the recovered maximum/wrap rule; do not let a replacement treat old IDs as fresh. Mineflayer allocates and wraps those IDs in its closure (`mineflayer@4.39.0:lib/plugins/inventory.js:L32-L40,L419-L422,L509-L555`).
5. For modern state-ID windows, wait for an authoritative full `window_items` or an explicit safe resync result before reactivation. Do not emit Mineflayer's deliberately invalid sync click automatically unless that behavior is an accepted policy; its normal `_syncWindow` uses `stateId=-1` and waits for full items (`mineflayer@4.39.0:lib/plugins/inventory.js:L853-L870`).
6. If a full authoritative inventory/window state cannot be established before timeout, return to IDLE_TIER0 with `automationQuarantined=needsInventoryResync`. The physical bot can remain online under liveness responses, but no ACTIVE claim and no new clicks are allowed. Manual reconciliation or a deliberate reconnect is preferable to guessed inventory state.

#### D. Death during chat/channel RPC

Tier0 is the sole signing and last-seen chain owner. Mark the RPC result unknown unless Tier0 accepted and completed it; never blindly retry a signed message because a duplicate can be user-visible. Chat acknowledgements generated by the real NMP chat plugin remain singular (`minecraft-protocol@1.68.0:src/client/chat.js:L227-L232,L278-L287`). Channel registration changes already accepted remain in the journal; a replacement reconstructs local decoders without automatically sending a burst of duplicate register/unregister payloads.

### 9.4 Re-entry to service

CRASH_RECOVERY does not transition directly to ACTIVE. It first performs revocation, termination/session disposal, port/listener/timer cleanup, and the protocol checks above. It may then enter IDLE_TIER0 in one of two explicitly observable modes:

- **recoverable:** journals and recovery reducers are current, no unsafe legacy transaction or teleport remains, and a future cold replay is supported;
- **quarantined:** the physical connection is alive and reserved replies continue, but automation is disabled pending inventory/manual/server reconciliation.

Only the recoverable mode may start HYDRATING with `g+1`. This distinction is essential: “physical connection survived” is not equivalent to “full bot state was safely resumed.”

## 10. VirtualNmpClient and IPC specification

### 10.1 Worker-side client contract

The recommended adapter uses NMP's exported factories rather than calling `createClient` in the worker:

- `createDeserializer({ isServer:false, state, version, customPackets })` for each current state;
- `createSerializer({ isServer:false, state, version, customPackets })` for output;
- `serializer.createPacketBuffer({name, params})` to obtain a packet body synchronously (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L47-L58`; `protodef@1.19.0:src/serializer.js:L3-L24`);
- a worker-local EventEmitter that reproduces NMP's generic, named, and raw events (`minecraft-protocol@1.68.0:src/client.js:L82-L116`).

On each deserializer `data` result, set `metadata.name` and `metadata.state`, unwrap `data.params`, and retain the raw body. For a journal PACKET, emit generic `packet` and then the packet-name event; defer `raw.<name>` and `raw` until its matching PACKET_END. This preserves the real ordering when a named configuration handler inserts STATE or LIFECYCLE records. Reproduce NMP's bundle delimiter accumulation and flush behavior instead of emitting bundled packets early; the reference logic and 32-entry fallback are at `minecraft-protocol@1.68.0:src/client.js:L82-L116`. On a journal STATE record, dispose/unpipe old parser listeners and create both state-specific transforms before consuming the next body. On LIFECYCLE `playerJoin`, emit that event at its recorded position. A barrier is valid only when no PACKET awaits PACKET_END.

| Member | Required A* behavior |
|---|---|
| `version`, `username`, `uuid`, `protocolVersion`, `customPackets` | Immutable epoch metadata from the real client; verify against the registry selected by Mineflayer (`mineflayer@4.39.0:lib/loader.js:L117-L133`). |
| `state` | Read-only to ordinary plugins; changed only by an ordered STATE record. A public setter used by an external plugin must request a controlled transition or throw, never silently diverge. |
| `wait_connect` | False for an already established epoch, allowing Mineflayer to schedule injection (`mineflayer@4.39.0:lib/loader.js:L115-L135`). Replay waits until injection completes. |
| `write(name, params)` | Check local lifecycle/state, create one raw body, assign `wseq`, send an arbiter request with canonical recovery fields. NMP's `writable` check has no useful return value, so bridge failure is surfaced by `error`/request disposition (`minecraft-protocol@1.68.0:src/client.js:L240-L247`). |
| `writeRaw(body)` | Validate body ownership/length and forward without another serialization or Minecraft length prefix. |
| `end(reason)` | Worker-local lifecycle only; initiate dehydration or emit the ordered local end during disposal. Never call the physical client's `end`. |
| `registerChannel`, `unregisterChannel`, `writeChannel` | Maintain a local name→ProtoDef schema registry, encode/decode `custom_payload`, emit channel names, and journal serializable registration changes as in NMP (`minecraft-protocol@1.68.0:src/client/pluginChannels.js:L28-L80`). |
| `chat` | Send a correlated Tier0 chat RPC. Do not independently sign with a second last-seen chain. |
| `playerChat`, `systemChat` | Adapt the raw `player_chat`/`system_chat`/legacy forms to NMP-compatible derived events. Full verified-message behavior requires the stateful chat algorithm, including player keys and history (`minecraft-protocol@1.68.0:src/client/chat.js:L109-L233,L236-L301`). |
| `latency`, `session`, `profile`, `serverFeatures` | Mirror safe metadata from Tier0. Do not invent latency measurements in the worker. Authentication secrets/private keys are not needed for the default Tier0-owned chat design. |
| `socket`, `serializer`, `deserializer`, encryption/compression fields | Expose only deliberate read-only compatibility views or mark unsupported. A plugin that mutates the real socket/transforms is incompatible with isolation. |

**Chat implementation choice:** for complete NMP chat semantics, reuse the version-pinned chat adapter logic in the worker for inbound verification/history while filtering all its raw output, and route `.chat` to Tier0. Requiring `src/client/chat.js` directly is an internal-path dependency, so a clean implementation should extract/port that logic behind a conformance test rather than pretend it is a stable public factory. Direct raw `write('chat_message'/'chat_command*')` by an external plugin cannot safely bypass Tier0 signing; reject it or add an explicit Tier0 signing service. This is a documented boundary of “full Mineflayer” support, not a hidden failure.

### 10.2 Wire envelope and ordering

Every message carries `v` (bridge schema version), `e`, `g`, `type`, and a direction-local message sequence. Data messages additionally carry the following:

| Direction/type | Required payload and acknowledgement |
|---|---|
| Tier0→worker `HELLO` | Minecraft/version/custom-schema digest, identity, replay-origin state, safe metadata, transferred per-session port. No functions or live socket. |
| `SNAPSHOT_BEGIN`, `PACKET`, `PACKET_END`, `STATE`, `LIFECYCLE`, `SNAPSHOT_END` | `i`, state(s), exact raw bytes or lifecycle metadata, length and integrity digest; worker returns contiguous `APPLIED(i)`/credits. Barriers are accepted only after PACKET_END. |
| `COMMIT` | Activation `A`, accepted-output watermark `o`; worker flips from muted to current-generation ordinary output before receiving `A+1`. |
| `REVOKE` | Dehydration `D`, `oD`; worker becomes muted and finishes local disposal. |
| Worker→Tier0 `WRITE` | `wseq`, idempotency/request ID, state, name, raw body, canonical recovery summary; Tier0 returns accepted `o` or a rejection reason. |
| `CHAT_RPC` / policy RPC | Request ID, high-level operation and arguments; Tier0 returns accepted/completed/error/unknown without automatic retry. |
| `READY` | `A`, muted `wseq`, recovery digest, outstanding async-plugin declarations; activation is forbidden if any required declaration is unresolved. |
| `QUIESCED` | `D`, maximum `wseq`, window/click and timer status; Tier0 returns final dispositions then REVOKE. |
| `APPLIED`, `DISPOSITION`, `HEARTBEAT`, `ERROR` | Progress watermarks, queue credits, diagnostic failure; none is treated as proof of remote server processing. |

The bridge maintains its own FIFO and validates sequence/order rather than assuming that two independently sent streams are fairly ordered. Control and data for one direction use one per-session port so COMMIT/REVOKE can be ordered with packet delivery; independent acknowledgements carry watermarks, not just Booleans. Port `messageerror` and any deserialization failure invalidate the generation [N-W24, MessagePort events].

### 10.3 ArrayBuffer transfer validity

Use this ownership decision for every body:

| Sender's storage | Allowed operation |
|---|---|
| Tier0 raw packet still referenced by Jin, a parser, or another Buffer view | **Copy exact bytes** into a new exact-length ArrayBuffer/TypedArray for transfer, or structured-clone without a transfer list. The journal retains its own immutable bytes. |
| Worker serializer output with no retained aliases and a uniquely owned exact ArrayBuffer | Transfer that ArrayBuffer and relinquish all worker views. Tier0 becomes sole owner and journals it before/with acceptance. |
| Buffer view with `byteOffset !== 0`, `byteLength !== buffer.byteLength`, pooled/shared backing, or unknown provenance | Do not transfer `buffer.buffer` blindly. Copy only the view's exact byte range or retain a properly managed shared owner. |
| Deliberate `SharedArrayBuffer` ring | Possible advanced optimization, but not in a transfer list and not covered by Worker heap limits [N-W24, `port.postMessage`, `resourceLimits`]. Requires atomic indexes, immutable published slots, bounded capacity, and separate external-memory accounting; not the default. |

These rules follow Node's documented detach/alias semantics and its warning that multiple Buffer/TypedArray views become unusable when their backing ArrayBuffer transfers [N-W24, “Considerations when transferring TypedArrays and Buffers”]. NMP/ProtoDef may allocate output with `Buffer.allocUnsafe` (`protodef@1.19.0:src/compiler.js:L95-L107`), so “fresh serializer Buffer” is not sufficient proof of exclusive page ownership.

A copy made solely to create a transferable exact buffer is still a copy. The report does not label it zero-copy. Likewise, transfer eliminates a second clone of eligible payload bytes but does not remove protocol parsing, allocation, encryption, or IPC overhead.

### 10.4 Framing, credits, and backpressure

**A* carries packet-body messages, not a byte stream.** There is no inner Minecraft length frame around `parsed.buffer`; the existing body already contains its packet ID. The MessagePort envelope supplies message boundaries, while `i`/`wseq` supplies protocol ordering. Tier0's real `writeRaw` later applies compression and outer framing (`minecraft-protocol@1.68.0:src/client.js:L255-L259`). By contrast, B2's local Duplex must carry the ordinary NMP outer length frame because its splitter expects a byte stream (`minecraft-protocol@1.68.0:src/transforms/framing.js:L27-L72`).

For each direction implement all of the following:

1. **Bounded message and byte queues.** Separate caps for snapshot prefix in flight, live FIFO not yet sent, worker port delivery not yet applied, worker outbound not yet adjudicated, and Tier0 arbiter not yet submitted. Journal retention is a separate budget; an APPLIED acknowledgement must not accidentally delete the recovery journal.
2. **Application credits.** Tier0 sends at most the worker's granted packet/byte credit. Worker returns credit only with contiguous `APPLIED(i)`. Worker sends at most Tier0's granted outbound credit; DISPOSITION returns credit. This supplies the backpressure that `postMessage` itself does not expose [N-W24, `port.postMessage`].
3. **High/low watermarks and lag policy.** Stop sending new records before the cap; continue Tier0 recording/reserved replies. If ACTIVE lag exceeds the correctness policy, revoke rather than let the worker act on an arbitrarily old world. A hydration that cannot catch up never activates.
4. **Physical input pause only as a guarded last resort.** Pausing the real socket can bound new kernel delivery after the current parser chunk, but it also delays live protocol traffic and can end in server timeout. It does not replace sequence journaling or reserved replies for already received packets. Resume only after capacity returns.
5. **Overflow is fatal to the generation, never silent.** If the worker outbound queue is full, `VirtualNmpClient.write` cannot synchronously block like a Writable. Emit an error/disposition failure and initiate revocation; optionally offer a separate awaited API for backpressure-aware plugins. If Tier0 cannot retain a contiguous Jin even with bounded spill, disconnect explicitly instead of claiming I2/I6.
6. **Writable backpressure where available.** A B2 Duplex must honor `_read`/`push`, `_write` callbacks, false return, and `drain`; a Duplex highWaterMark is not a hard memory limit ([N-S26, “Buffering,” `readable._read`, `writable._write`, `writable.write`]). Even then, the remote side of the MessagePort needs credits, so B2 does not eliminate §10.4.

### 10.5 Work and latency shape—no fabricated numbers

| Path | A* required work | B2 required work after synthetic boot |
|---|---|---|
| Remote inbound | Decrypt/split/decompress + Tier0 full parse + journal + IPC clone/transfer + worker full parse + Mineflayer dispatch | Decrypt/split/decompress + journal/relay + IPC + genuine worker full parse; robust Tier0 crash recovery may add shadow parsing |
| Worker outbound | Worker object→raw serialization + IPC + Tier0 journal + compression/framing/encryption | Genuine worker object→raw serialization + local framing + IPC + Tier0 journal/relay + remote compression/framing/encryption |
| Cold hydration | Transfer/parse/dispatch every required prefix record and reducer through `A` | Synthetic login plus the same conceptual replay, with additional local handshakes/acks |
| Warm shadow | Continuous second parse/model before activation, avoiding some prefix catch-up | Continuous genuine worker parse/model before activation |
| Failure path | Tier0 already current on real protocol/chat state | Tier0 must be equally current via additional shadow machinery or accept weaker recovery |

Expected cost categories are explicit, but their relative timings cannot be concluded from source. Message size distribution, chunk load, Node/V8 version, GC, host contention, transfer eligibility, plugin work, and queue depth all matter. Agent 7 should measure cold/warm activation, steady-state packet latency and throughput, queue high-water occupancy, heap **and external ArrayBuffer** memory, and 50-bot contention; this report supplies no numeric result.

## 11. Cold Worker, one warm shared Worker, or a warm pool for 50 bots

### 11.1 What preloading does and does not share

`require('mineflayer')` eagerly loads the default plugin modules (`mineflayer@4.39.0:lib/loader.js:L1-L46`), while NMP compiles/caches a protocol only when a state/direction/version serializer is requested (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L12-L44`). Thus a warm Worker can pre-resolve trusted modules and optionally precompile a **known** schema set, but pre-require alone does not create a bot, registry, world, window model, or every protocol schema.

Caches are isolate-local. Tier0 and a Worker do not share the NMP `protocols` object merely because they load the same files. Bots inside one Worker can share that isolate's cache, subject to the custom-packet key limitation in §1.2. A safe preloader must either include the custom-schema identity in its own cache key and avoid NMP key collisions, use one consistent custom schema per state/direction/version, or isolate incompatible overlays.

External plugins cannot be supplied as closures in `workerData`; structured clone rejects functions [N-W24, `new Worker`]. Send only trusted module identifiers and serializable options, and have the worker require them explicitly. This is also a security boundary convention: an arbitrary module path from a packet or untrusted bot configuration must not be loaded.

A useful accounting model, deliberately without estimated constants, is:

```text
RSS(accounting target) ~= main/Tier0 + Σ(worker isolate/runtime + loaded code + protocol caches)
                         + Σ(resident bot registries/worlds/plugins)
                         + inbound/outbound/snapshot queues + journal buffers
                         + serializer/transfer external ArrayBuffers + native/zlib allocations
```

`resourceLimits.maxOldGenerationSizeMb` and `maxYoungGenerationSizeMb` constrain only parts of each Worker's V8 heap, not the whole formula and not ArrayBuffers. Command-line settings can override those two values, and global OOM can still abort the process [N-W24, `resourceLimits`]. Parent-side byte accounting is therefore required for 50 bots even when every Worker has heap limits.

### 11.2 Topology comparison at 50 physical bots

| Property | Fresh cold dedicated Worker per activation | One warm shared Worker for all 50 | Warm pool of W preloaded Workers |
|---|---|---|---|
| Resident JS isolates while all bots idle | Zero if truly created on demand; Tier0 still retains journals/liveness | One, plus whichever warm bot models are retained | W, plus whichever models are retained |
| Resident isolates if all 50 become ACTIVE | 50 under strict one-bot-per-Worker isolation | 1 | W; if W<50, some Workers host multiple active bots or activations queue |
| Activation work | Full module/schema initialization as needed + createBot + snapshot replay | Module/cache already present; still createBot/replay unless all 50 were shadowing from their connection origins | Same as shared for a preloaded slot; scheduling and shard catch-up matter |
| Steady-state parsing while idle | No worker parse; only Tier0 | Double parse/model work for every warm shadow bot, otherwise no per-bot worker parse until assigned | Depends on whether sessions shadow continuously or are constructed on assignment |
| Memory tradeoff | Highest isolate count at full activation; lowest idle Worker/model footprint | Lowest isolate count but potentially 50 bot/world models in one heap; aggregate queues and external buffers remain | Tunable isolate count versus bots/shard; memory is not eliminated by sharing |
| Fault domain | One bot per Worker | **All 50**: one infinite loop stalls every session in that isolate; one crash terminates every model | One shard per failed Worker; all of its sessions must be revoked/recovered |
| `resourceLimits` granularity | Per bot | One aggregate limit for all 50; cannot assign separate V8 heap limits per bot inside that Worker | Per Worker/shard, not per individual bot when colocated |
| Head-of-line behavior | A bot's replay/loop does not execute on another bot's Worker thread | A large replay, chunk load, GC pause, or loop can delay every bot | Delays all sessions on the affected shard; scheduler must avoid unbalanced replay bursts |
| Protocol-cache reuse | None across Workers | Highest within the isolate, with custom-schema collision caveat | Reused within each shard, duplicated across W isolates |
| Recovery after Worker death | Rehydrate one bot | Recreate the isolate and reconstruct every affected session from its own barrier/journal | Recreate one Worker and its shard; other shards continue |
| Cleanup | `terminate()` + await `exit` per activation | Per-bot disposal normally; any isolate hang requires killing all 50 worker-side models | Per-session disposal normally; shard termination on unrecoverable fault |
| Suitability for stated isolation goal | **Best correctness/isolation default** | **Reject for untrusted/buggy plugin isolation** | **Conditional recommendation** with explicit shard blast radius |

Node documents Worker creation overhead and suggests pooling for repeated tasks, but that does not prove that a single shared Worker is appropriate for 50 stateful network sessions [N-W26, Worker threads introduction]. Here the deciding factors are correctness, memory footprint, fault domain, and startup work, not a generic pool slogan.

### 11.3 Recommended 50-bot policy

1. **Correctness-first default:** cold, dedicated, one-active-bot-per-Worker activation. Idle Tier0 connections pay no Worker isolate/model cost. This gives the clearest `resourceLimits`, terminate, journal, and cleanup semantics.
2. **Optional preloaded pool:** keep W trusted, pre-required Workers, but assign only one ACTIVE bot to each at a time and destroy the bot/journal-facing session before returning a slot. This reduces repeated module initialization while preserving one-bot fault domains. W and cache warm-up are benchmark/configuration decisions for Agent 7, not numbers invented here.
3. **If memory requires colocation:** use a bounded warm pool with a small, explicitly documented number of bots per shard. Give every bot a separate MessageChannel/generation/journal, and revoke the whole shard on isolate failure. Do not advertise per-bot loop isolation within a shard.
4. **Do not use one warm shared Worker for all 50** when survival from arbitrary plugin exceptions, infinite loops, or heap exhaustion is a requirement. It turns one Worker failure into 50 simultaneous CRASH_RECOVERY procedures and gives no per-bot heap limit.
5. **Warm models are a separate choice from warm code.** Preloading code does not require maintaining 50 shadow Mineflayer worlds. Continuous shadowing reduces replay work only by paying ongoing double parsing/model memory; that tradeoff must be measured per workload.
6. **Bound activation concurrency.** A burst of 50 cold replays can monopolize CPU and allocate snapshot/transfer buffers. Queue activations per Worker and globally, while Tier0 continues liveness. No queue may drop journal records to make room.

### 11.4 Limits, heartbeat, and termination checklist

- Set `resourceLimits` per dedicated Worker from measured baseline plus policy headroom; do not use a universal constant. Recheck whether process CLI flags override old/young-generation settings [N-W24, `new Worker`].
- Independently cap transferred/external ArrayBuffers, queued raw bytes, journal memory/spill, and total pool admission. A V8 heap limit is not an RSS limit.
- Track both `online` and application BOOTSTRAPPED/READY; a preloaded Worker being online says nothing about hydration.
- Heartbeat must carry `appliedI`, `lastDisposition`, and session progress. A shared Worker requires a whole-isolate watchdog because one loop starves every per-session heartbeat.
- On dedicated dehydration/crash, call `terminate()` when clean exit is not already complete and await the exit Promise; on shared sessions, dispose the bot and per-session port instead, reserving whole-Worker termination for isolate-level faults [N-W24, `worker.terminate`].
- Treat termination as asynchronous: revoke first, then await exit, then close/collect resources. Port closure disables future sends but does not substitute for Worker termination [N-W24, `port.close`, `worker.terminate`].

## 12. Compatibility boundary and required conformance gates

### 12.1 What “full Mineflayer/plugin compatibility” means here

| Consumer | A* compatibility position |
|---|---|
| Mineflayer 4.39.0 default plugins using ordinary packet events and `write` | **Conditionally supported by design.** The raw replay/event ordering, registry/login origin, channel adapter, reserved responses, and state-specific serializers in this report are all required. It is not established by a bare EventEmitter. |
| Plugins using only public `bot` APIs | Inherit the default-plugin compatibility of the worker bot. Their own timers, closures, cached objects, and async work still need lifecycle/readiness participation. |
| `writeRaw`, `packet`, `raw`, `raw.<name>` consumers | Supported only with exact packet-body bytes, metadata, bundle order, and no extra length/compression frame (`minecraft-protocol@1.68.0:src/client.js:L83-L87,L255-L259`). |
| Serializable custom channels | Supported with schema-identical ProtoDef registration and a registration journal. Custom parser functions need a trusted worker module; they are not cloneable configuration [N-W24, `workerData`]. |
| Default `bot.chat` and derived chat events | Supported through Tier0 chat RPC plus the inbound NMP-compatible chat adapter. Verification/history behavior needs conformance tests, not just packet renaming (`minecraft-protocol@1.68.0:src/client/chat.js:L109-L301`). |
| Direct signed-chat writes, `signMessage`, `reportPlayer`, authflow/private NMP internals | Must be explicitly delegated to Tier0 or declared unsupported. There is no independent second signing chain. NMP's signing/report functions are stateful (`minecraft-protocol@1.68.0:src/client/chat.js:L494-L583`). |
| Plugins that access/mutate `client.socket`, cipher/compressor/framer, or replace the client state directly | **Not transparently compatible.** That would violate physical singularity and state journaling. Expose controlled operations or reject the plugin. |
| Arbitrary external plugin state after cold boot/crash | **Not generically supported.** Require plugin-specific `snapshot/replay/ready/dispose` hooks or replayable event reducers. A genuine NMP client under B2 would not solve this either. |
| Mineflayer versions other than 4.39.0 / NMP versions other than 1.68.0 | Out of scope for the source-backed claim. Re-run the client-surface and state-transition audit at the exact resolved versions. |

The architecture can aim for full default Mineflayer behavior, but this research does not claim that an implementation has passed it. The following gates are the acceptance definition.

### 12.2 Conformance matrix (tests to run, not results)

| Gate | Required fault/input | Pass condition |
|---|---|---|
| C01 Raw boundary | Real or recorded sessions with encryption off/on and compression off/on; raw bodies with offsets/aliases | Worker parsed name/params/metadata matches Tier0; outbound raw packet is parsed once by a reference server; no extra outer frame/compression header. |
| C02 Snapshot FIFO | Continuous packet flood while varying worker startup delay and `S`; include bundles | Worker event log equals Jin exactly once in order through `A`; `nextI=A+1`; no prefix/live overlap and no silent gap. |
| C03 Atomic activation | Worker/Tier0 attempts ordinary and reserved writes immediately before/after COMMIT | Every request has one disposition; only current-generation ordinary writes after the barrier reach reference server; reserved count remains one. |
| C04 Atomic dehydration | Inbound position/chunk/configuration events and worker writes around `D` | W≤D/T0>D ownership is exact; stale requests rejected; no new physics after local end; cleanup finishes before IDLE. |
| C05 Reconfiguration | PLAY→CONFIGURATION→PLAY during snapshot, live catch-up, ACTIVE, and worker crash | Parsers switch on the exact journal record; one real acknowledgement per transaction; no PLAY movement in CONFIGURATION; replacement does not re-acknowledge. |
| C06 Reserved replies | Duplicate worker attempts for keepalive, teleport confirm, tick end, chunk batch, automatic pong/player-loaded, and resource packs | Reference server observes only Tier0's single required response; Tier0 continues while worker is blocked. Brand/settings/auto-respawn occur once per real leased lifecycle event, never from historical replay. |
| C07 Movement crash | Kill/loop worker before and after authoritative position and before/after accepted forced/routine movement | Teleport confirm is singular; missing forced pose is completed once only when needed; no stale goal replay; physical keepalive continues. |
| C08 Window crash | Modern and legacy windows; click attempted/not accepted/accepted; close in flight; respawn and reused window IDs | No click replay; counters/correlation recover or automation quarantines; full inventory authority precedes reactivation; no duplicate close. |
| C09 Worker fault containment | Uncaught exception, explicit exit, port error, infinite loop, bootstrap/READY/drain timeout, configured heap exhaustion | Generation revokes without real socket close; terminate/exit is joined; journals remain contiguous; recovery reaches only recoverable IDLE or explicit quarantine. |
| C10 External-memory pressure | Large transferred buffers and slow consumer despite V8 heap limits | Parent byte caps trigger bounded spill/revocation/disconnect policy; no unbounded port queue and no claim that heap limits cover ArrayBuffers. |
| C11 Backpressure | Consumer stall in each direction and arbiter saturation | Credits stop delivery; high/low watermarks work; overflow is explicit; no packet loss presented as healthy; reserved Tier0 replies continue for already received traffic. |
| C12 Buffer ownership | Pooled/offset/shared Buffers and valid exclusive transfers | No journal/view detachment; received bytes equal exact view range; sender cannot mutate transferred output; nontransferable cases copy. |
| C13 Cleanup | Graceful and every forced exit path | Worker exit/session disposal confirmed, ports closed, forwarding listeners and all bridge timers removed, queue references released, real client recorder/liveness retained. |
| C14 Version matrix | At least a pre-CONFIGURATION version, the 1.20.2 configuration boundary, a 1.21.2+ tick-end version, legacy transaction versions, and the resolved latest target | Version-gated schemas/responses agree with `minecraft-data`; no assumption that one latest-version trace proves older behavior. Supported-version provenance is in `research/00-ENV-AND-VERSIONS.md:L42-L53`. |
| C15 Chat/channels | Signed/unsigned chat, command signatures, last-seen acknowledgements, channel register/unregister/custom payload | One signing/ack chain; worker events match reference NMP; no duplicate registration or chat retry after crash. |
| C16 Fifty-bot topology | Agent 7's cold/shared/pool scenarios, activation bursts, loops and heap failures | Record actual startup/latency/RSS/external-buffer/fault-domain results; topology choice is revisited only with those measurements. No target number is supplied by this report. |

### 12.3 Explicit handoff invariants for implementers

1. **Use A* only:** one real remote NMP client in Tier0 and one injected VirtualNmpClient in a worker. Do not call worker `createClient` for the existing epoch.
2. **Never forward fresh HANDSHAKING/LOGIN bytes to an established remote session.** Direct Option B is rejected by the actual `setProtocol` path.
3. **Preserve the raw boundary:** bridge `parsed.buffer` packet bodies; never bridge encrypted/compressed bytes under Option A and never add a second Minecraft frame.
4. **Record before asynchronous handoff:** contiguous Jin/Jout, state/lifecycle records, outbound `afterIn`, and accepted dispositions exist for the whole epoch, especially ACTIVE.
5. **Snapshot by barrier:** prefix ends at `S`, live starts at `S+1`; activation uses a quiesced `A`, and COMMIT precedes every record after `A`.
6. **Validate every application:** sequence, epoch, generation, state, schema, raw integrity, and replay reducer completeness. Parse/async readiness failure prevents ACTIVE.
7. **Only Tier0 writes physically:** ordinary worker output requires current `(e,g)` and matching real protocol state. Every accepted output has one `o` and one submission.
8. **Keep R in Tier0 forever:** keepalive, teleport confirm, tick end, chunk-batch reply, automatic pong/player-loaded, configuration/resource-pack policy, and chat signing/acknowledgement are never dual-written. Brand/settings/auto-respawn lifecycle writes instead follow the real-time application lease and are never replayed.
9. **Movement follows a lease:** forced/routine position/look/flying is Tier0 before activation and after revocation, current worker only between COMMIT and REVOKE. Worker copies of reserved packets are always suppressed.
10. **Never replay remote effects:** outbound reducers restore metadata/counters/supported local fields; they do not re-execute clicks, movements, attacks, placements, registrations, or chat.
11. **Quarantine uncertainty:** unresolved legacy window state, missing inventory authority, unsupported plugin state, journal gaps, or protocol divergence blocks reactivation even if the socket is alive.
12. **Bound every queue and buffer:** MessagePort credits, byte caps, lag revocation, and external-memory accounting are mandatory. `resourceLimits` alone is insufficient.
13. **Drain with precise meaning:** dehydration stops new work, closes/quiesces windows, clears controls, emits local end to stop physics, adjudicates `wMax/oD`, revokes, and only then terminates/disposes. Submission is not remote acknowledgement.
14. **Clean before IDLE:** worker exit or shared-session disposal, port close, listener/timer cleanup, and buffer release complete while Tier0's real socket and journals remain.
15. **Isolate according to policy:** one active bot per Worker by default; any shared pool shard is one fault domain. One shared Worker for all 50 is not acceptable for the stated containment goal.
16. **Treat compatibility as tested behavior:** raw/channel/chat/plugin conformance and the version matrix must pass before claiming full default Mineflayer support; arbitrary external plugin state requires its own contract.

## 13. Final architecture decision

**APPROVE A* as the only recommended prototype architecture, subject to the invariants and conformance gates above.** It is favored because the real Tier0 client remains continuously authenticated, encrypted, compressed, stateful, and able to answer connection-critical traffic; Mineflayer officially accepts an injected client; and worker failure can be contained without constructing a second remote login. Its costs are a second inbound parse, a nontrivial NMP compatibility adapter, journal/IPC memory, and cold replay work.

**REJECT Option B1 outright for mid-session handoff.** A MessagePort-backed Duplex or IPC socket is a valid fresh-connection transport only; NMP still sends `set_protocol` and `login_start`.

**DEFER Option B2.** A local login emulator with genuine worker NMP is technically a research direction and may reduce routine full parsing in a raw-relay Tier0, but it includes all difficult A* machinery plus a synthetic login, output-domain translation, and weaker/more duplicated crash state. It should be reconsidered only if Agent 7's valid benchmarks show A*'s second parse is decisive and B2 can pass the same transition/crash/conformance matrix.

**No performance or universal “seamless handoff” claim is made.** The strongest honest guarantee is continuous physical-session/liveness ownership with auditable accepted-write recovery. Full automation resumes only when protocol and plugin-specific safety invariants are proven; otherwise Tier0 remains online but quarantined.

---

## 14. Official web references

All official pages were accessed **2026-12-14**. Section names are given because the citations are web documentation rather than pinned package source lines.

- **[N-W24] Node.js v24.x Worker threads documentation**, latest-v24.x page rendered as v24.24.0: <https://nodejs.org/docs/latest-v24.x/api/worker_threads.html> — `MessageChannel`; `MessagePort` events/close/postMessage; “Considerations when transferring TypedArrays and Buffers”; `Worker` constructor and `workerData`; `resourceLimits`; Worker `online`/`error`/`message`/`exit`; `worker.terminate()`. This is the release-line reference for the probe's Node `v24.22.3` runtime; the page's latest patch is newer than the probe patch.
- **[N-W26] Current Node.js Worker threads documentation**, current page rendered as v26.15.0: <https://nodejs.org/api/worker_threads.html> — Worker threads introduction and the same core Worker/MessagePort semantics cross-checked against current documentation.
- **[N-S26] Current Node.js Stream documentation**, current page rendered as v26.15.0: <https://nodejs.org/api/stream.html> — “Buffering”; Writable `write`, `writableNeedDrain`, and Event `drain`; `writable._write`; `readable._read`/`push`; “Implementing a duplex stream” and `new stream.Duplex(options)`; `allowHalfOpen`.

### Source-citation convention

Package citations in this report use the resolved package version in the label, for example `minecraft-protocol@1.68.0:src/client.js:L255-L259`. The probe's physical npm directories are the ordinary unversioned `node_modules/minecraft-protocol/` paths; the version in each citation comes from the installed manifest and `research/00-ENV-AND-VERSIONS.md`. No unversioned upstream source was substituted for the installed snapshot.

