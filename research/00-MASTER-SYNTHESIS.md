# mineflayer-lite Master Technical Synthesis

## Section 1: Environment & Verified Package Versions

### 1.1 Ground truth

| Property | Verified value |
|---|---|
| Research period | 2026-12-12 through 2026-12-15 |
| Host | Windows 11 Pro `10.0.26300`, x64 |
| CPU / RAM | Intel Pentium Gold G5400 @ 3.70 GHz; 4 logical processors; 8,440,754,176 bytes RAM |
| Runtime | Node.js `v24.22.3`; npm `11.16.0`; V8 GC exposed only for benchmark coordinators/scenarios |
| Benchmark protocol | Java Edition `1.20.4`, protocol `765`; schema `pc/1.20.3` |
| Installed source root | `research/_probe/node_modules/` during the audit; exact graph retained in `research/_probe/package-lock.json` |
| Scope | Research, source inspection, and local benchmarks only; no mineflayer-lite library implementation was created |

### 1.2 Direct probe packages

| Package | Version | Package | Version |
|---|---:|---|---:|
| `mineflayer` | `4.39.0` | `minecraft-protocol` | `1.68.0` |
| `minecraft-data` | `3.119.0` | `prismarine-world` | `3.7.0` |
| `prismarine-chunk` | `1.41.0` | `prismarine-registry` | `1.12.0` |
| `prismarine-chat` | `1.13.0` | `mineflayer-pathfinder` | `2.4.5` |
| `socks` | `2.8.11` | `proxy-agent` | `8.0.3` |

Critical resolved transitive packages used by the evidence include `protodef@1.19.0`, `prismarine-auth@3.1.1`, `prismarine-item@1.18.0`, `prismarine-windows@2.10.0`, `socks-proxy-agent@10.1.0`, and `yggdrasil@1.8.0`.

NMP 1.68.0 defaults to `26.1`; its supported list and Mineflayer 4.39.0's tested list both include `1.20.2`, `1.20.4`, `1.20.6`, `1.21.1`, `1.21.3`, `1.21.4`, `1.21.5`, `1.21.6`, `1.21.8`, `1.21.9`, `1.21.11`, and `26.1` (`minecraft-protocol@1.68.0:src/version.js:L3-L5`; `mineflayer@4.39.0:lib/version.js:L1-L6`). Whitelist presence is not evidence that the proposed tiers work.

## Section 2: Empirical Benchmark Results Table

### 2.1 Method and validity boundaries

- Every connected bot received one PLAY `login`, one `position`, one 46-slot `window_items`, and **49 schema-valid `map_chunk` packets**. Each chunk body was 4,347 bytes; 49 bodies totaled 213,003 logical bytes per bot. The deterministic terrain is not production-world entropy.
- Original A: 12 scenarios, 108 connected clients, 5,292 SHA-256-verified chunks. Addendum: 3 scenarios, 36 clients, 1,764 verified chunks. Servers ran in separate child processes and were never included in client deltas.
- Memory values are exact bytes after requested `global.gc()`, using component-wise medians of the final three samples. One sequential run is not a confidence interval. Milliseconds below are rounded to three decimals; full precision remains in JSON/CSV.
- Zero-parse used a disclosed private `parsePacketBuffer` shim which returned before ProtoDef for `map_chunk`. It is not the proposed production stream router and not a public NMP feature (`research/benchmarks/benchmark-a-scenario.mjs:L15-L43`).
- `nmp-parsed` deliberately retained every parsed chunk object. `nmp-parsed-default` retained neither parsed chunk params nor raw chunk Buffers after validation. Zero-parse deliberately retained every raw body. These are different retention models.
- Benchmark B created genuine Mineflayer bots in fresh Workers and hydrated 49 columns plus inventory. It did **not** test the proposed VirtualNmpClient replay bridge or handoff barriers.

### 2.2 Empty process and module-load deltas

| Scenario | Baseline RSS | ΔRSS | ΔheapUsed | ΔheapTotal | Δexternal | ΔarrayBuffers | Workload ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Empty Node | 54,362,112 | 73,728 | 37,008 | -1,048,576 | 0 | 0 | 201.807 |
| `require('minecraft-protocol')` | 54,161,408 | 22,147,072 | 11,877,496 | 27,410,432 | 536,658 | 68,336 | 407.009 |
| `require('mineflayer')` | 54,194,176 | 23,691,264 | 12,624,312 | 27,934,720 | 601,994 | 68,336 | 431.957 |

### 2.3 Connected-process RSS

| Scenario / retention model | N | Baseline RSS | Final client RSS | ΔRSS | Average ΔRSS/client |
|---|---:|---:|---:|---:|---:|
| Mineflayer world state | 1 | 85,254,144 | 118,317,056 | 33,062,912 | 33,062,912.00 |
| NMP full parse + retain 49 params | 1 | 84,299,776 | 118,853,632 | 34,553,856 | 34,553,856.00 |
| Default NMP full parse, no extra retention | 1 | 85,274,624 | 118,751,232 | 33,476,608 | 33,476,608.00 |
| Zero-parse shim + retain 49 raw bodies | 1 | 83,890,176 | 118,456,320 | 34,566,144 | 34,566,144.00 |
| Mineflayer world state | 10 | 87,392,256 | 129,613,824 | 42,221,568 | 4,222,156.80 |
| NMP full parse + retain 49 params | 10 | 84,873,216 | 179,331,072 | 94,457,856 | 9,445,785.60 |
| Default NMP full parse, no extra retention | 10 | 84,713,472 | 158,679,040 | 73,965,568 | 7,396,556.80 |
| Zero-parse shim + retain 49 raw bodies | 10 | 84,529,152 | 159,682,560 | 75,153,408 | 7,515,340.80 |
| Mineflayer world state | 25 | 87,666,688 | 149,315,584 | 61,648,896 | 2,465,955.84 |
| NMP full parse + retain 49 params | 25 | 85,016,576 | 221,003,776 | 135,987,200 | 5,439,488.00 |
| Default NMP full parse, no extra retention | 25 | 84,717,568 | 167,800,832 | 83,083,264 | 3,323,330.56 |
| Zero-parse shim + retain 49 raw bodies | 25 | 84,525,056 | 178,806,784 | 94,281,728 | 3,771,269.12 |

### 2.4 Other connected-process deltas and load time

| Scenario / retention model | N | ΔheapUsed | ΔheapTotal | Δexternal | ΔarrayBuffers | Sum client load ms |
|---|---:|---:|---:|---:|---:|---:|
| Mineflayer world state | 1 | 6,146,256 | 5,849,088 | 267,481 | 333,013 | 467.150 |
| NMP full parse + retain params | 1 | 5,617,080 | 6,635,520 | 786,432 | 851,968 | 583.579 |
| Default NMP, no extra retention | 1 | 4,380,136 | 5,062,656 | 65,536 | 131,072 | 652.093 |
| Zero-parse + raw bodies | 1 | 4,316,880 | 5,062,656 | 1,048,576 | 1,114,112 | 564.462 |
| Mineflayer world state | 10 | 15,242,936 | 47,529,984 | 2,663,665 | 2,729,201 | 1,434.382 |
| NMP full parse + retain params | 10 | 25,381,968 | 60,624,896 | 9,109,526 | 9,175,040 | 2,237.818 |
| Default NMP, no extra retention | 10 | 10,835,336 | 45,580,288 | 655,360 | 720,896 | 2,300.419 |
| Zero-parse + raw bodies | 10 | 15,122,520 | 48,787,456 | 11,075,584 | 11,141,120 | 2,034.482 |
| Mineflayer world state | 25 | 28,706,736 | 59,588,608 | 6,198,539 | 6,198,619 | 3,325.265 |
| NMP full parse + retain params | 25 | 44,915,952 | 151,224,320 | 22,413,312 | 22,478,848 | 4,338.997 |
| Default NMP, no extra retention | 25 | 14,476,432 | 116,883,456 | 983,040 | 1,048,576 | 4,506.822 |
| Zero-parse + raw bodies | 25 | 20,426,584 | 56,205,312 | 27,787,264 | 27,852,800 | 4,177.129 |

### 2.5 Worker hydration and termination

| Cycle | Parent online→hydrated ms | Worker start→hydrated ms | Worker Δused heap bytes | Sampled peak coordinator RSS | Post-terminate stable RSS |
|---|---:|---:|---:|---:|---:|
| 1, first/cold Worker | 1,043.505 | 1,018.364 | 40,740,168 | 134,922,240 | 119,767,040 |
| 2, fresh isolate | 927.216 | 904.805 | 31,440,864 | 136,306,688 | 119,742,464 |
| 3, fresh isolate | 902.371 | 882.405 | 32,365,184 | 137,797,632 | 120,238,080 |
| 4, fresh isolate | 857.382 | 836.118 | 32,830,072 | 136,368,128 | 119,791,616 |
| 5, fresh isolate | 849.281 | 826.206 | 32,274,264 | 136,548,352 | 120,188,928 |

Initial stable RSS was **55,246,848 bytes**; final post-cycle stable RSS was **120,188,928 bytes**, a **64,942,080-byte increase**. Over the same endpoints, coordinator `heapUsed` increased 361,136 bytes, `heapTotal` 524,288 bytes, and `external`/`arrayBuffers` deltas were zero. The first cycle accounted for a 64,520,192-byte RSS increase; later cycles fluctuated around 120 MB rather than adding another 65 MB each. Five cycles establish neither a leak nor complete reclamation.

### 2.6 Outcomes and architectural implications

| Item | Result | Meaning |
|---|---|---|
| Original Benchmark A | **PASS: 12/12 scenarios** | All packet/hash/cleanup checks passed. |
| Default-NMP addendum | **PASS: 3/3 scenarios** | 36 clients retained zero parsed params/raw chunks after validation. |
| Benchmark B | **PASS: 5/5 hydration cycles** | Genuine Mineflayer world/inventory hydration and joined termination passed. |
| Independent artifact validation | **PASS** | Orchestrator reran both validators; counts, deltas, and original-evidence hashes matched. |
| 100% RSS reclamation | **FAIL / not demonstrated** | Final RSS remained 64,942,080 bytes above baseline. Native/allocator retention is plausible; no leak verdict is inferred. |
| 5–15 MB/bot and 50+ bots | **UNPROVEN** | Maximum measured fleet was 25; no production recorder, plugins, proxy fleet, or 50-bot run occurred. |
| Live proxy + Microsoft account | **NOT RUN** | Source/no-network probes only. |

**Decisive memory conclusion:** against default no-extra-retention NMP, zero-parse raw recording used **more ΔRSS at every fleet size**: +1,089,536 bytes at N=1, +1,187,840 at N=10, and +11,198,464 at N=25. At N=25 it also used +5,950,152 bytes more `heapUsed` and +26,804,224 bytes more `external`. This is expected for a recorder retaining bytes that default NMP discards; it is not evidence of a memory regression in parsing alone, but it means these benchmarks **do not demonstrate RAM superiority** over default NMP or Mineflayer. The original parsed-retention ablation did show lower heap/RSS for zero-parse at N=10/25, but that comparison is not an equivalent retention model.

The first cold hydration took about 1.04 seconds online→hydrated and the fifth still took 849 ms. Handoff queues must therefore be designed for **seconds under contention**, not a fixed 200–500 ms assumption. Worker termination is useful containment, not a promise that the OS immediately reclaims 100% of RSS.

## Section 3: Verified Core Technical Mechanisms

### 3.1 Integrated Tier 0: state-aware pre-ProtoDef router

The installed inbound path is:

```text
socket → decrypt → Splitter/outer VarInt frame → decompress
       → FullPacketParser(packet-ID mapper + complete params schema)
       → packet → named event → raw.<name> → raw
```

`raw` is post-parse, `skipValidation` controls Mojang session validation rather than ProtoDef, and `packetsToParse` is passed by `Client.setSerializer` but ignored by `createDeserializer` (`minecraft-protocol@1.68.0:src/client.js:L43-L53,L82-L116`; `minecraft-protocol@1.68.0:src/transforms/serializer.js:L47-L53`; `minecraft-protocol@1.68.0:src/client/mojangAuth.js:L25-L29`). Therefore:

1. Intercept at `splitter→deserializer` before compression is installed, or `decompressor→deserializer` afterward. Rebind after every state transition and compression setup because NMP unpipes/replaces both transforms (`minecraft-protocol@1.68.0:src/client.js:L119-L146,L224-L237`).
2. Decode only the leading unsigned VarInt packet ID using the active `state.toClient` mapper. Keep `idBytes + payload` intact. Resolve IDs from loaded `minecraft-data`; never hard-code them.
3. Forward a whitelist of small control packets to the stock parser so NMP's own login/configuration/keepalive/chat machinery continues. Emit a separate `rawFrame` event for bypassed heavy packets; stock named/parsed/raw events cannot remain genuine when no params object exists.
4. Assign the recorder sequence at this uniform pre-parser boundary. Control-packet subrecords preserve NMP's generic/named/raw and STATE/LIFECYCLE ordering. Heavy raw records need no Tier 0 object graph.
5. A custom `options.Client` subclass is the cleanest current construction seam; a small upstream deserializer-factory/selective-router patch is more maintainable than relying forever on private properties. The benchmark's method monkey-patch is evidence only that bypassing ProtoDef is mechanically possible.

“Zero-parse” means **skipping ProtoDef params construction for selected packets**. TCP reassembly, decryption, decompression, synchronous zlib allocation, and raw-byte retention still occur (`minecraft-protocol@1.68.0:src/transforms/compression.js:L43-L74`).

Minimum Tier 0 control coverage:

| Family | Required behavior |
|---|---|
| LOGIN/CONFIGURATION | Login acknowledgement; settings on every configuration entry; known-pack response; finish acknowledgement before PLAY; `configuration_acknowledged` before PLAY→CONFIGURATION parser switch; code-of-conduct response where mapped. NMP implements these at `minecraft-protocol@1.68.0:src/client/play.js:L32-L86`. |
| Liveness | Echo `keep_alive` in CONFIGURATION and PLAY; answer common `ping` with `pong(id)`; legacy inventory `transaction` is not a modern keepalive and is absent from the target versions. |
| Authoritative position | Parse position/relative flags, send `teleport_confirm`, then a resolved `position_look`; confirmation alone is insufficient. Use version-specific movement flags (`mineflayer@4.39.0:lib/plugins/physics.js:L373-L454`). |
| Chunks | Answer `chunk_batch_finished` with finite `chunksPerTick`; chunk payload parsing is unnecessary for this response. |
| Modern ticking | On 1.21.2+, send one `tick_end` per PLAY client tick after that tick's movement, including while chunks are unparsed; suspend outside PLAY. Installed Mineflayer 4.39.0 lacks this writer. |
| Readiness | On 1.21.4+, handle `player_loaded` separately from `tick_end`, using health/respawn/readiness policy rather than unconditional immediate sending (`mineflayer@4.39.0:lib/plugins/health.js:L11-L22`). |
| Modern common packets | Cookie lookup/storage and transfer intent 3; explicit resource-pack policy in both states; no silent direct reconnect or duplicate acknowledgement. |

NMP compiled protocols and `minecraft-data` objects are shared per same-version isolate, but serializer streams, sockets, timers, channels, registries, worlds, and plugin closures are per client. The NMP protocol cache key is `state;direction;version;compiled` and **omits `customPackets`**, even though custom packets alter the merged schema (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L12-L35`). Per-client custom overlays are therefore a correctness hazard. Worker isolates do not share these caches.

### 3.2 Mineflayer injection and `bot._client` contract

An already-connected PLAY client with `wait_connect=false` does not make `createBot` wait for login or spawn: registry construction is synchronous and `inject_allowed` is scheduled with a zero-delay timer. Previously emitted configuration registries, PLAY login, health, chunks, and lifecycle events are not replayed by Mineflayer (`mineflayer@4.39.0:lib/loader.js:L66-L137`). The virtual client must therefore provide:

| Surface | Required behavior |
|---|---|
| EventEmitter | `on`, `once`, `addListener`, `removeListener`/`off`, `emit`, correct once/order semantics; generic, named, raw, channel, `connect`, `error`, `end`, and `connect_allowed` where applicable. |
| Identity/protocol | Initialized `version`, `username`, `state`, falsy `wait_connect`; mirror safe `uuid`, `protocolVersion`, `profile`, `latency`, and feature metadata needed by consumers. |
| Outbound | `write`, `writeRaw`, `chat`, `end`, all routed through the worker-local serializer and Tier 0 arbiter; worker `end` is local, never physical. |
| Channels | `registerChannel`, `writeChannel`, version-correct custom-payload codecs and channel-named events; expose unregister only through central ownership. |
| Replay | State-specific deserializers, bundle behavior, raw-body bytes, state/lifecycle records, dynamic registries before PLAY, and late-PLAY state replay. |

The exhaustive core audit found 219 literal `bot._client` occurrences across 37 files. Third-party plugins can add requirements; compatibility cannot be inferred from the core subset. A bare EventEmitter plus `write()` is insufficient.

All 41 internal plugin modules are eagerly required when `mineflayer/lib/loader.js` is evaluated, even when internal bodies are disabled (`mineflayer@4.39.0:lib/loader.js:L1-L46`). Thus `loadInternalPlugins:false` or selective internals can reduce runtime models/listeners but **cannot** provide the raw-NMP Tier 1's dependency footprint. Dynamic registry hydration handles chat type, dimension type, and biome; Mineflayer core has no `tags` listener (`prismarine-registry@1.12.0:lib/pc/index.js:L9-L78`; `mineflayer@4.39.0:lib/plugins/game.js:L90-L148`).

### 3.3 Bounded Passive Binary State Recorder

Use **checkpoint + ordered tail**, not an unbounded whole-epoch append log:

| Store | Required contents / compaction |
|---|---|
| Configuration/base | Exact version/schema/package identity; LOGIN success; ordered `registry_data`, features, tags for extension consumers, known-pack/channel metadata; PLAY login and reset journal. Raw base packets remain available because core ignores many registry types. |
| Singletons | Latest independent health/xp/difficulty/game-mode/weather/view/time/spawn/border/statistics values, keyed by field or game-event reason rather than one wholesale latest packet. |
| Chunks | `(epoch,playGeneration,dimension,x,z)` full `map_chunk` base, light/block/tile/biome deltas, unload/reset eviction, byte/count LRU. Missing required columns set `worldComplete=false`; never hydrate physics over a partial world. |
| Entities | Spawn incarnation + folded absolute pose + keyed metadata/equipment/attributes/effects/relations. Modes: raw journal, players-only compaction, compact-all with raw fallback. Relative moves and metadata patches cannot use latest-raw-only compaction. |
| Inventory/windows | Window 0 full base and active-window open/full/deltas, cursor, global last-received `stateId`, close initiator, direct player-inventory updates, plus a separate non-authoritative outbound prediction overlay. |
| Keyed server/UI | Player info, recipes/command tree, scoreboards, teams, boss bars, advancements, maps, titles, dialogs, waypoints, resource packs, and signed-chat protocol state where claimed. Unknown mandatory channel state means incomplete, not success. |
| Protocol-local/outbound | Bundle state, chunk estimator, use-item sequence, firework state, chat session/history, accepted pose/held slot/click metadata with `afterIn`. Restore through adapters; never re-execute remote effects. |
| Tail/journal | Every record after snapshot boundary `S`, strictly sequenced through activation `A`; periodic new checkpoints prevent indefinite tail growth. Overflow triggers bounded spill, worker revocation, quarantine, or disconnect—never silent loss. |

Verified raw-layout rules:

- After removing the packet-ID VarInt, `map_chunk` begins with `x:i32,z:i32`; relative to the ID-inclusive buffer use `readInt32BE(idWidth)` and `readInt32BE(idWidth+4)`.
- `unload_chunk` is X/Z before 1.20.2 but **Z/X from 1.20.2 onward**. `update_light` starts with two VarInts, not two Int32s (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L2966-L2978,L3038-L3145,L3221-L3305`).
- Entity metadata/spawn begins with a VarInt entity ID in audited families, but `entity_status`/`attach_entity` use fixed Int32 and destroy begins with a count. Parse by schema.
- NMP equipment parsing clears continuation bits in the input Buffer; clone before that parser or capture pre-parse bytes (`minecraft-protocol@1.68.0:src/datatypes/minecraft.js:L152-L169`).

### 3.4 Tier 2 bridge and zero-desync handoff

**Choose integrated Option A\*.** Tier 0 permanently owns the real NMP client; a dedicated Worker hosts Mineflayer behind a VirtualNmpClient. Direct Option B is rejected because `createClient({stream})` still writes `set_protocol(nextState:2)` and `login_start`, which are invalid on an established PLAY session (`minecraft-protocol@1.68.0:src/client/setProtocol.js:L15-L41`; `minecraft-protocol@1.68.0:src/client/tcp_dns.js:L9-L16`).

The integrated design does **not** require Agent 4's stock two-full-parse cost: Tier 0 selectively parses controls while its raw router journals heavy bodies, and the Worker fully parses those bodies once. Bridge packet bodies include packet ID + params, without outer length/compression/encryption envelopes. Tier 0's real `writeRaw` reapplies current compression/framing/encryption (`minecraft-protocol@1.68.0:src/client.js:L240-L259`).

```text
DISCONNECTED → CONNECTING → IDLE_TIER0 → HYDRATING → ACTIVE_TIER2
                                  ↑          │              │
                                  │          │ worker fault │ dehydrate
                                  │          ▼              ▼
                                  │      CRASH_RECOVERY ← DEHYDRATING
                                  └───────────┴──────────────┘
HYDRATING --pre-COMMIT failure--> CRASH_RECOVERY
DEHYDRATING --cleanup/fault-----> CRASH_RECOVERY
Any connected state --physical socket failure--> DISCONNECTED
A new physical connection always starts a new epoch.
```

Mandatory barriers and ownership:

- **S:** freeze immutable snapshot references and start the live FIFO before any asynchronous worker/disk operation.
- **A:** Worker has applied snapshot+tail exactly once, all plugins are ready, replay output is muted, and completeness/state/hash checks pass. Atomically send COMMIT before record A+1 and transfer only the ordinary application lease.
- **D:** reject new work, quiesce windows/controls, drain accepted output watermarks, revoke the generation, stop worker-local physics, await termination/port cleanup, then return to IDLE_TIER0.
- Every message carries `(epoch,generation,sequence,state)`. Stale-generation or stale-state writes are rejected. Accepted output means submitted to NMP, not acknowledged by the server.

Tier 0 permanently owns keepalive, teleport confirmation, tick-end, chunk-batch replies, automatic pong/player-loaded, LOGIN/CONFIGURATION acknowledgements, resource-pack policy, chat signing/last-seen acknowledgements, and physical end. Ordinary movement/inventory/task writes follow the lease. Tier 0 continues recording inbound frames and accepted outbound movement/held-slot/click metadata throughout ACTIVE. A worker crash revokes output before `await worker.terminate()`; accepted remote effects are never replayed, and uncertain inventory/protocol state is quarantined.

Default topology: one active bot per dedicated disposable Worker. A bounded preloaded pool is optional after measurement. One shared Worker for 50 bots is rejected for untrusted/buggy plugins because one loop or crash faults every bot. `resourceLimits` excludes external ArrayBuffers and does not prevent process-wide OOM.

### 3.5 Definitive plugin registration and replay order

The external-plugin audit supersedes the recorder report's optional late-loading suggestion. Required order:

1. Freeze S, validate exact schema/package/plugin identities and required completeness, preload bytes/assets, and create the muted virtual client with version/username and `wait_connect=false`.
2. Call `createBot({client,physicsEnabled:false,plugins:orderedFunctions})`. Queue dependencies explicitly, e.g. `pathfinder → tool → collectblock`, PVP after pathfinder, UTIL before auto-eat, Web Inventory with `startOnLoad:false`.
3. Wait for the complete `inject_allowed` pass and dependency assertions. Internal bodies run before external bodies; `bot.loadPlugin` inside a body runs immediately (`mineflayer@4.39.0:lib/plugin_loader.js:L8-L27,L39-L47`). Do not replay before this gate.
4. Replay configuration registries/features/tags/channel bases; transition through finish without remote ACKs; emit PLAY login once, then required respawn/reset records.
5. Replay non-pose singletons; chunk bases/light/deltas; player-info; entity incarnations/components/relations; player and active-window full state/cursor; keyed server/UI state.
6. Apply a synthetic absolute local pose after required chunks exist, then latest health once to produce the expected spawn for a living player, then final self metadata/effects. Dead players must not receive fabricated positive health.
7. Restore supported protocol-local state through adapters; apply live tail to A with physics disabled and all historical outbound effects muted. Publish `hydrated(A)`, then COMMIT, restore physics, and start only new tasks/automation.

Late loading after login/world/spawn is new-work-only: prior listeners, cached objects, goals, paths, eating promises, timers, HTTP sockets, and module-global state are not restored. Never emit a duplicate login/spawn merely to satisfy a late plugin. Tier 0 must mirror configured PLAY brand/settings and auto-respawn on real lifecycle events because replay-generated copies are muted.

Cross-thread DX should use trusted typed task modules with exact plugin versions/integrity and cloneable args/results. Inline DX should be a versioned data DSL, not `fn.toString()` execution. `AbortSignal` loses its type and abort linkage over the installed Node MessagePort boundary; use a serializable cancel message and worker-local AbortController, with forced termination for non-cooperative code.

### 3.6 Tier 1 scopes, transport, and packaging

Tier 1 scopes track only their own listeners, once wrappers, timers, immediates, abort links, waiters, channel references, and memory reservations. `removeAllListeners` iterates scope-owned records only; raw client `end`, socket, emitter mutation, and unrestricted raw writes are never exposed. Every callback/write checks mount state, active generation, physical epoch, protocol state, and lease. During Tier 2, default modules suspend without a backlog; only declared zero-write observers may coexist read-only.

Transport requires a custom coordinator, not a core NMP `proxy:` option:

- Preserve `originalServerHost` separately from the selected SRV/proxy destination. Stock NMP takes only `addresses[0]` and mutates the hostname later used in `set_protocol.serverHost` (`minecraft-protocol@1.68.0:src/client/tcp_dns.js:L18-L41`; `minecraft-protocol@1.68.0:src/client/setProtocol.js:L15-L26`). Implement RFC 2782 priority/weighted ordering and reject `.` as unavailable.
- Raw Minecraft TCP requires a custom SOCKS/HTTP CONNECT `connect` adapter. `proxy-agent` is an HTTP request agent, not a raw NMP tunnel. `socks5:` uses local destination DNS in the installed agent; `socks5h:` and bare `socks:` preserve proxy-side DNS. SOCKS4 has no SOCKS5-style password exchange.
- NMP's agent reaches Yggdrasil, but installed default Live/Xbox/Java Microsoft auth managers call global `fetch` without an agent/dispatcher (`prismarine-auth@3.1.1:src/TokenManagers/LiveTokenManager.js:L34-L50,L79-L95`). Route game and every auth HTTP request independently or fail closed. Use unique per-account `profilesFolder` values and serialized cache access.
- Put proxy negotiation, login, spawn, and reconnect under one progress watchdog with stale-attempt tokens, bounded backoff, and full socket/timer/agent cleanup. Never silently fall back from a requested proxy to direct TCP.

Package as **ESM-only, Node >=22, `tsc` + NodeNext**, with exact protocol pins and external trusted plugin file URLs. Production uses only compiled `new Worker(new URL('./worker-entry.js', import.meta.url))`; tsx/ts-node development needs explicit `.ts` entries and loaders. Include worker/assets in `files`, test the packed artifact from a fresh consumer, sanitize `execArgv`/environment, and do not bundle a dual CJS/ESM build without new evidence.

## Section 4: Critical Landmines & Version-Specific Gotchas

| Boundary / landmine | Required engineering response |
|---|---|
| **1.20.2 CONFIGURATION + chunk batches** | Record registries before PLAY; answer batch finish even when chunks bypass parsing. Reconfiguration is not a new TCP transfer. |
| **1.20.3 NBT components + resource-pack UUID** | Chat/title/item fields move from JSON strings to anonymous NBT. `add_resource_pack` responses echo UUID. Installed Mineflayer's double denial path is not safe to copy (`mineflayer@4.39.0:lib/plugins/resource_pack.js:L86-L95`). |
| **1.20.5 item components, cookies, known packs, transfer** | Preserve structured components; answer known packs; store cookies across transfer; reconnect with handshake intent 3 rather than NMP's ordinary intent 2. |
| **1.21.2 `tick_end` + movement changes** | Add the missing Tier 0 every-PLAY-tick writer after movement. Teleport packet layout now puts `teleportId` first and expands relative/movement fields in the following schemas. |
| **1.21.3 cursor/direct inventory + movement flags** | `set_cursor_item` and `set_player_inventory` exist here, despite Mineflayer comments implying later usage. Core has no `set_cursor_item` listener; an adapter is mandatory. Movement uses flags rather than a single `onGround` Boolean. |
| **1.21.4 `player_loaded`** | Implement a separate readiness policy; do not confuse it with tick-end or teleport confirmation. |
| **1.21.5 `HashedSlot` + chat checksum/global index** | `window_click` changes to optional hashed slots through 26.1 (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L2010-L2061`). Installed `Item.toNotch` forwards component objects rather than hashes and returns a component-shaped empty item (`prismarine-item@1.18.0:index.js:L83-L97`). CRC32C canonical input remains unverified: general component clicks are a **release blocker**. |
| **1.21.6 sneak input change** | Preserve `player_input.inputs.shift` and all other input bits; entity-action sneak no longer applies. No anti-AFK/anti-cheat guarantee is justified. |
| **1.21.9 code of conduct** | Keep this small configuration response in the whitelist or configuration may stall. |
| **26.1** | Test as a distinct protocol family. Installed schemas use `tick_end`, `profileless_chat`, and current mapper names; do not import 26.3 names/behavior backward. |
| **Dynamic registries** | Core loads only chat/dimension/biome data and does not hydrate tags. Preserve original packets for plugins/extensions. |
| **Chunk-batch NaN** | `batchSize=0` with zero elapsed time makes `0/0`, permanently poisoning Mineflayer's weighted average and serialized `chunksPerTick`. Track an open batch, use a monotonic clock, require positive size/finite values, retain the last finite average, and cap advertised rate (`mineflayer@4.39.0:lib/plugins/blocks.js:L277-L300`). |
| **Mineflayer latest-state gaps** | Latest score packets lack the `action` core expects; `copyMetadata` is numeric while a core check uses strict `=== true`; cursor and hashed clicks need adapters. Treat these as empirical compatibility gates, not replay-proof. |
| **Worker memory and flags** | `--expose-gc` caused `ERR_WORKER_INVALID_EXEC_ARGV` when inherited by a Worker. Sanitize flags. RSS did not return to baseline; V8 heap limits exclude external buffers. |
| **Buffer ownership** | Transfer only uniquely owned exact ArrayBuffers with no aliases. Offset/pooled/journal views must be copied or cloned; do not detach recorder state. |
| **NMP custom-packet cache** | Include custom-schema identity in the architecture's own cache/isolation policy because NMP's cache key omits it. |
| **Proxy module/auth drift** | NMP examples target proxy-agent 3.x; installed 8.0.3 is ESM with named `ProxyAgent`. NMP `agent` does not cover all Microsoft auth calls. |
| **Compatibility scope** | Seven audited plugins are conditionally hostable, not universally compatible. HawkEye requires dedicated module isolation; several plugins leak listeners/timers or mutate shared listeners. |
| **Project name** | An abandoned `GoogleSites/mineflayer-lite` repository exists; perform npm/name/trademark availability checks before publication. |

## Section 5: Resolved Contradictions & Remaining Architectural Decisions

### 5.1 Resolved contradictions

| Contradiction | Resolution |
|---|---|
| Agent 1 selective zero-parse versus Agent 4 full Tier 0 + Worker double parse | Use the pre-ProtoDef router as A*'s recording/bridge boundary. Tier 0 parses controls; Worker fully parses raw bodies once. No full heavy-packet Tier 0 parse is required. |
| Agent 4 whole-epoch journals versus bounded Tier 0 RAM | Use compact checkpoints, bounded live tails, periodic checkpoint advancement, and accepted-output reducers. Unknown mandatory state forces incomplete/quarantine rather than silent truncation. |
| Agent 3 optional late plugins versus Agent 5 plugin event/registry requirements | Queue required external plugins before replay and wait for injection/dependencies. Late loading is new-work-only and never a compatibility shortcut. |
| Worker “100% RAM reclamation” mission target | Rejected as an immediate-RSS guarantee by the measured +64,942,080-byte final delta. Treat Worker termination as isolate containment and budget retained native/runtime pages. |
| Original full-parse benchmark versus default NMP | Added separate no-extra-retention scenarios. Original rows are a parsed-retention ablation only. The raw recorder does not show a RAM win against default NMP. |
| Raw NMP APIs versus true selective parsing | No public switch exists in this snapshot. A custom Client/private composition or minimal upstream patch is required; benchmark instrumentation is not production API evidence. |
| Reduced-Mineflayer “Tier 1.5” versus raw Tier 1 | Selective internal bodies can be useful for API experiments, but eager Mineflayer imports remain. It does not supersede the raw Tier 0/Tier 1 design. |

### 5.2 Decisions the Lead Architect must lock down

| # | Trade-off | Evidence-based recommendation |
|---:|---|---|
| 1 | **NMP integration strategy:** private subclass/rewiring versus maintaining a small patch | Prototype behind a pinned custom Client and conformance suite, but pursue a minimal upstream selectable-deserializer/packetBuffer hook. Do not ship an unversioned monkey-patch as the long-term API. |
| 2 | **Recorder fidelity versus bounded memory:** raw journal, players-only, or compact-all | Start with raw configuration/chunk bases + ordered deltas and players-only compaction; add compact-all only after entity/metadata golden equivalence passes. Set explicit byte caps and incomplete semantics before choosing compression/disk backends. |
| 3 | **Worker topology:** cold dedicated, preloaded pool, or colocated shared isolate | Default to cold dedicated one-active-bot-per-Worker with bounded activation concurrency (initial policy: 2). Consider a small preloaded pool only after measuring retained RSS and startup gains. Reject one shared Worker for 50 bots. |
| 4 | **Claimed compatibility/release scope:** broad version list versus tested feature matrix | Release only exact tested package/version scopes. Tier 1 chests on 1.21.5+ remain observation/close-only until HashedSlot known-answer tests pass. Do not claim arbitrary plugins, anti-cheat tolerance, 50-bot capacity, or full Mineflayer equivalence before L2/L3 gates. |
| 5 | **Transport/auth policy:** remote versus local DNS and direct fallback | Prefer `socks5h`/proxy-side DNS for virtual hosts, preserve original handshake identity, and fail closed when any game or auth route cannot use the required proxy. Make direct fallback an explicit user policy, never implicit recovery. |
| 6 | **Package/version policy:** exact audited stack versus broad semver interoperability | Use ESM-only Node >=22 with exact NMP/Mineflayer/minecraft-data pins and optional exact-tested plugin peers. Reopen compatibility only through golden-buffer, version-matrix, and packed-consumer CI rather than floating ranges. |

### 5.3 Release-blocking empirical gates

1. **Recorder/replay:** U1–U13 in report 03, including raw byte identity, compact entity equivalence, cursor/inventory state, respawn/copyMetadata, proxy transfer, and signed-chat continuity.
2. **Bridge:** C01–C16 in report 04, including snapshot races, reconfiguration, reserved writers, crashes, backpressure, and buffer aliases.
3. **Plugins:** P01–P11 in report 05 on the exact resolved dependency tree; no “100% plugin compatibility” claim from source inspection.
4. **Protocol/modules:** five-version L1/L2 matrix plus boundary 1.20.2/1.21.3, real-server L3 for claimed deployments, and version-tagged CRC32C known-answer vectors before general 1.21.5+ clicks.
5. **Capacity:** production-router Tier 0 with the real recorder and all required control packets, at least 50 bots on the target OS/host, repeated long soak cycles, and separate RSS/heap/external measurements. The current 25-client fixture is insufficient.
