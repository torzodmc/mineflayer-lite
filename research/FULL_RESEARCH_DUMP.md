=== FILE: 00-ENV-AND-VERSIONS.md ===

# Environment and Verified Package Versions

## Probe provenance

- Research date: 2026-12-12.
- Probe root: `research/_probe/`.
- Installation command: `npm install mineflayer minecraft-protocol minecraft-data prismarine-world prismarine-chunk prismarine-registry prismarine-chat mineflayer-pathfinder socks proxy-agent`.
- Install result: **116 packages added; 117 audited; exit code 0**. No peer/optional dependency installation failure occurred. npm reported six moderate audit findings and deprecation warnings for transitive `uuid@8.3.2` and `uuid@10.0.0`; these do not alter the resolved versions below.
- Exact direct and transitive resolutions, integrity hashes, and dependency edges are preserved in `research/_probe/package-lock.json`.

## Execution environment

| Property | Observed value | Acquisition |
|---|---|---|
| OS | Windows 11 Pro, 64-bit, version `10.0.26300` | `Get-CimInstance Win32_OperatingSystem` |
| Kernel string | `Microsoft Windows NT 10.0.26300.0` | `[System.Environment]::OSVersion.VersionString` |
| CPU | Intel Pentium Gold G5400 @ 3.70 GHz | `Get-CimInstance Win32_Processor` |
| Logical processors | 4 | `Win32_Processor.NumberOfLogicalProcessors` |
| Physical RAM | 8,440,754,176 bytes (7.86 GiB) | `Win32_OperatingSystem.TotalVisibleMemorySize * 1024` |
| Node.js | `v24.22.3` (`win32`, `x64`) | `node -v`; `node -p "process.platform"`; `node -p "process.arch"` |
| npm | `11.16.0` | `npm -v` |

Benchmark numbers from this host must not be generalized to a Linux production VPS. This is a memory-constrained, four-logical-processor Windows host; worker and multi-client tests are especially sensitive to host load.

## Exact direct dependency resolutions

| Package | Resolved version | Manifest module format | Declared Node engine | Evidence |
|---|---:|---|---|---|
| `mineflayer` | `4.39.0` | CommonJS (no `type` field) | `>=22` | `mineflayer@4.39.0:package.json:L2-L6,L19-L21` |
| `minecraft-protocol` | `1.68.0` | CommonJS (no `type` field) | `>=22` | `minecraft-protocol@1.68.0:package.json:L2-L7,L31-L33` |
| `minecraft-data` | `3.119.0` | CommonJS (no `type` field) | none declared | `minecraft-data@3.119.0:package.json:L2-L6` |
| `prismarine-world` | `3.7.0` | CommonJS (no `type` field) | `>=8.0.0` | `prismarine-world@3.7.0:package.json:L1-L6,L24-L26` |
| `prismarine-chunk` | `1.41.0` | CommonJS (no `type` field) | `>=14` | `prismarine-chunk@1.41.0:package.json:L1-L6,L55-L57` |
| `prismarine-registry` | `1.12.0` | CommonJS (no `type` field) | none declared | `prismarine-registry@1.12.0:package.json:L1-L6` |
| `prismarine-chat` | `1.13.0` | CommonJS (no `type` field) | none declared | `prismarine-chat@1.13.0:package.json:L1-L6` |
| `mineflayer-pathfinder` | `2.4.5` | CommonJS (no `type` field) | none declared | `mineflayer-pathfinder@2.4.5:package.json:L1-L6` |
| `socks` | `2.8.11` | CommonJS (no `type` field) | `>=10.0.0`; npm `>=3.0.0` | `socks@2.8.11:package.json:L1-L7,L25-L28` |
| `proxy-agent` | `8.0.3` | ESM (`type: module`) | `>=20` | `proxy-agent@8.0.3:package.json:L1-L15` |

The module-format and engine cells were read programmatically from each installed `package.json`; the citation points to the manifest rather than inferred repository documentation.

## Declared Minecraft Java Edition version support

Only NMP and Mineflayer publish an explicit supported/tested-version whitelist among the direct protocol-facing packages. The Prismarine data-model packages are version-parameterized libraries rather than standalone connection implementations; `socks` and `proxy-agent` have no Minecraft version concept. A dash below therefore means **no independent package-level Minecraft whitelist**, not “all versions are guaranteed.”

| Package | Verified supported/tested versions | Evidence |
|---|---|---|
| `minecraft-protocol@1.68.0` | Default `26.1`; supported: `1.7`, `1.8.8`, `1.9.4`, `1.10.2`, `1.11.2`, `1.12.2`, `1.13.2`, `1.14.4`, `1.15.2`, `1.16.5`, `1.17.1`, `1.18.2`, `1.19`, `1.19.2`, `1.19.3`, `1.19.4`, `1.20`, `1.20.1`, `1.20.2`, `1.20.4`, `1.20.6`, `1.21.1`, `1.21.3`, `1.21.4`, `1.21.5`, `1.21.6`, `1.21.8`, `1.21.9`, `1.21.11`, `26.1` | `minecraft-protocol@1.68.0:src/version.js:L3-L5` |
| `mineflayer@4.39.0` | Latest tested `26.1`; oldest tested `1.8.8`; tested: `1.8.8`, `1.9.4`, `1.10.2`, `1.11.2`, `1.12.2`, `1.13.2`, `1.14.4`, `1.15.2`, `1.16.5`, `1.17.1`, `1.18.2`, `1.19`, `1.19.2`, `1.19.3`, `1.19.4`, `1.20.1`, `1.20.2`, `1.20.4`, `1.20.6`, `1.21.1`, `1.21.3`, `1.21.4`, `1.21.5`, `1.21.6`, `1.21.8`, `1.21.9`, `1.21.11`, `26.1` | `mineflayer@4.39.0:lib/version.js:L1-L6` |
| `minecraft-data@3.119.0` | Data coverage is indexed by the PC keys in `minecraft-data/data/dataPaths.json`; this is data availability, not a connection-support guarantee. | `minecraft-data@3.119.0:minecraft-data/data/dataPaths.json:L1-L30` |
| `prismarine-world@3.7.0`, `prismarine-chunk@1.41.0`, `prismarine-registry@1.12.0`, `prismarine-chat@1.13.0` | —; version behavior must be audited at each version-dependent constructor/call site in the domain reports. | Direct source audit delegated to reports 02, 03, and 06. |
| `mineflayer-pathfinder@2.4.5` | —; compatibility inherits the injected Mineflayer bot and its registry/version. | Direct source audit delegated to report 05. |
| `socks@2.8.11`, `proxy-agent@8.0.3` | Not applicable; transport packages. | Direct source audit delegated to report 07. |

## Version-selection constraint for all research

All source citations in subsequent reports must include the resolved package version above. Claims about versions other than this installed snapshot must cite versioned `minecraft-data` schemas, upstream version-tagged source, or an explicitly identified live issue/document. No protocol fact is established merely by package version presence in these lists.

=== FILE: 00-MASTER-SYNTHESIS.md ===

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

=== FILE: 01-nmp-pipeline-and-protocol.md ===

# NMP inbound pipeline, idle protocol compliance, and zero-parse feasibility

**Audit basis.** Installed `minecraft-protocol@1.68.0` (NMP), `minecraft-data@3.119.0`, `protodef@1.19.0`, and `mineflayer@4.39.0`; source inspection date 2026-12-14. **Status convention:** **V** = directly verified in the cited installed source/schema or an executable inspection of it; **I** = design inference from verified mechanics; **U** = unresolved without a live server/vanilla trace. No throughput or heap measurement is claimed.

## 1. Exact clientbound NMP pipeline

### 1.1 Transport to public events

**V — pipeline and ordering.** `Client` owns all stages; `createClient` selects `DefaultClientImpl` unless `options.Client` is supplied, constructs it once, then installs protocol/keepalive/encryption/play/compression/channel plugins (`minecraft-protocol@1.68.0:src/createClient.js:L21-L37,L68-L77`). The clientbound route is:

```text
TCP socket bytes
  │ socket.pipe(splitter)                         before encryption
  │ socket.pipe(decipher).pipe(splitter)          after setEncryption
  ▼
[optional AES-128-CFB8 decipher; key = IV = sharedSecret]
  ▼
[Splitter: buffer TCP fragments; consume outer VarInt frame length]
  │ one frame body: compression envelope, or packet bytes if compression off
  ▼
[optional Decompressor: read inner VarInt uncompressed length]
  │ value 0 → strip that VarInt, no inflate
  │ nonzero → zlib.unzipSync(payload, {finishFlush: 2})
  ▼
[FullPacketParser + compiled ProtoDef, type `packet`]
  │ parse leading VarInt packet ID through mapper, then switch on mapped name
  │ recursively parse the *entire* selected params schema
  ▼
Client deserializer `data` listener: metadata.name/state; bundle queue/reorder
  ├─ `packet`       (params, metadata, parsed.buffer, parsed.fullBuffer)
  ├─ `<name>`       (params, metadata)
  ├─ `raw.<name>`   (parsed.buffer, metadata)
  └─ `raw`          (parsed.buffer, metadata)
```

Evidence for wiring: socket/splitter/framer at `minecraft-protocol@1.68.0:src/client.js:L157-L193`; encryption rewire and algorithm selection at `minecraft-protocol@1.68.0:src/client.js:L212-L222` and `minecraft-protocol@1.68.0:src/transforms/encryption.js:L5-L17`; compression insertion at `minecraft-protocol@1.68.0:src/client.js:L224-L237`; state rewiring at `minecraft-protocol@1.68.0:src/client.js:L119-L146`. Splitter concatenation, outer VarInt consumption, and body slicing are at `minecraft-protocol@1.68.0:src/transforms/framing.js:L27-L35,L48-L72`. Inner compression behavior, including synchronous inflate and its warning-only length mismatch, is at `minecraft-protocol@1.68.0:src/transforms/compression.js:L43-L74`. Consequently the deserializer input and `fullBuffer` are decrypted, decompressed **packet-ID + params bytes**, with both outer frame length and compression data-length envelope removed; they are not raw TCP frames.

**V — deserializer is whole-packet, not incremental.** `createDeserializer` constructs `new FullPacketParser(createProtocol(...), 'packet', noErrorLogging)` with `compiled=true` by default (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L14-L16,L29-L36,L51-L53`). `FullPacketParser._transform` calls `parsePacketBuffer(chunk)` before pushing an object; a partial-read error drops that input attempt and other errors go to the stream callback (`protodef@1.19.0:src/serializer.js:L59-L90`). The compiled parse calls the generated reader, then returns `{data, metadata:{size}, buffer:buffer.slice(0,size), fullBuffer:buffer}` (`protodef@1.19.0:src/compiler.js:L110-L121`). `raw` is therefore not a pre-parse network tap: `parsed.buffer` is a slice made **after** ProtoDef returned, and all four public packet/raw emissions happen in `emitPacket` after the deserializer `data` event (`minecraft-protocol@1.68.0:src/client.js:L82-L90`).

**V — event order and bundle exception.** For ordinary packets, emission order is exactly `packet` → named event → `raw.<name>` → `raw`; there is no trailing-Buffer argument on the named event (`minecraft-protocol@1.68.0:src/client.js:L83-L88`). Bundle handling occurs after complete deserialization. On a start delimiter it queues the delimiter; subsequent fully parsed packets are queued; the end delimiter first flushes queued packets, then emits the end delimiter. If the queue exceeds 32 entries it flushes and permanently sets `_hasBundlePacket=false` for that client (`minecraft-protocol@1.68.0:src/client.js:L82-L115`). Thus listeners can observe delayed bundle members and >32-packet overflow changes later ordering; bundling does not avoid parsing.

### 1.2 Are heavy packets always deserialized before public emission?

| Packet | Before `packet`/named/`raw.*` emission? | Consequence | Evidence |
|---|---|---|---|
| `map_chunk` | **Yes, V** | Chunk columns, heightmaps/NBT, block entities and nested buffers are read by compiled `packet_map_chunk`; no lazy public form. | Whole-parser path above; 1.20.2 play.toClient ID/switch selection at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L5463-L5477,L5620-L5628`; other versions in §2.3. |
| `update_light` | **Yes, V** | All masks and light arrays are parsed before even `raw.update_light` fires. | Same whole-parser path. |
| `bundle_delimiter` | **Yes, V** | Its params are `void`, so cheap; it may be queued, but still traverses FullPacketParser and bundle logic. | `minecraft-protocol@1.68.0:src/client.js:L98-L115`; versioned play mapper in §2. |
| `entity_metadata` | **Yes, V** | Metadata loop/value variants are parsed before any public raw/named event. | Same whole-parser path. |

There is no special-case bypass for those names in `Client`, `createDeserializer`, or `FullPacketParser`; the only name special case in the inbound listener is `bundle_delimiter` **after** parsing (`minecraft-protocol@1.68.0:src/client.js:L89-L115`). Parse errors can prevent emission, but that is failure, not a raw delivery mode (`protodef@1.19.0:src/serializer.js:L71-L90`).

### 1.3 Options that do **not** provide selective parsing

| API/option | Verified behavior | Zero-parse relevance |
|---|---|---|
| `client.packetsToParse` | Initialized to `{}` and passed by `Client.setSerializer` (`minecraft-protocol@1.68.0:src/client.js:L17-L24,L43-L53`), but `createDeserializer` destructures no such argument and never forwards it (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L51-L53`). **V: dead plumbing in this installed implementation.** Mutating it cannot suppress a packet. The signature mentioning it in the old API document is not implementation evidence. | None. |
| `skipValidation` | Read only as Mojang-session validation control; when true, supplied session is trusted instead of calling Yggdrasil validate (`minecraft-protocol@1.68.0:src/client/mojangAuth.js:L25-L29,L145-L168`). **V: unrelated to ProtoDef validation or packet selection.** | None. |
| `customPackets` | Deep-merges caller data into `mcData.protocol` before compiler protocol generation (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L14-L35`). It can replace schemas, but is global to every serializer/deserializer created with that client and still constructs a full parser. | Potential coarse schema erasure (§1.5), not an event-level switch. |
| `setSerializer(state)` | Despite its name, creates **both** serializer and deserializer and replaces their listeners/pipes on each state (`minecraft-protocol@1.68.0:src/client.js:L43-L55,L119-L146`). There is no public `setDeserializer` method in `src/client.js`. | Subclass/wrapper point, but not a supported selective-parse option. |
| exported `createDeserializer` | Returns an ordinary full parser over selected state/direction; accepts `compiled` internally although typings/docs may omit it (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L47-L58`). | Useful to build a parallel parser, not to make NMP skip selected names. |
| `raw`, `raw.<name>` | Carry the post-parse `parsed.buffer`; emitted after `packet` and named event (`minecraft-protocol@1.68.0:src/client.js:L83-L88`). | Too late to save CPU/allocation. |

### 1.4 Pre-ProtoDef interception point

**V — no dedicated public decrypted+decompressed packet-hook API exists.** All official packet/raw events are downstream of ProtoDef. However, the actual stream edge is inspectable and composable in JavaScript:

* compression off: `client.splitter -> client.deserializer`;
* compression on: `client.splitter -> client.decompressor -> client.deserializer` (`minecraft-protocol@1.68.0:src/client.js:L123-L144,L224-L234`).

**I — minimal composition for observation only:** insert a pass-through `Transform` on the current input edge (`splitter` before compression is enabled; `decompressor` afterward), preserving object/byte semantics, then re-pipe into the existing deserializer. Reapply after every `state` transition because the state setter unpipes/repipes the deserializer. For compression handoff, install before `setCompressionThreshold` or explicitly move the splitter pipe. A `decompressor.on('data')` listener is only an observation tap, does not replace downstream parsing, and changes stream flowing behavior; it is not zero-parse. The `globalThis.debugNMP` logging branch itself demonstrates such a data listener but is not a packet API (`minecraft-protocol@1.68.0:src/client.js:L137-L143`).

**I — minimal real zero-parse composition:** replace the downstream `client.deserializer` with a byte Transform/router at that same edge. It must (a) read only the leading packet-ID VarInt, (b) route control packets to a schema parser, and (c) pass heavy packet Buffers to a raw consumer without calling the stock deserializer. Preserve the original stream only for packets intentionally sent to it. A `Client` subclass supplied as `options.Client` is the cleanest construction seam (`minecraft-protocol@1.68.0:src/createClient.js:L35-L37`), but `setSerializer`, `setEncryption`, `setCompressionThreshold`, and state rewiring must remain consistent. This is composition against implementation properties, not a semver-guaranteed NMP hook.

**I — smallest maintainable NMP patch:** add a deserializer-factory/selective-parser option consumed in `setSerializer`, or emit a documented `packetBuffer` event at the decompressed edge with a way to mark the buffer consumed. An event without consumption cannot prevent the subsequent FullPacketParser call. A simple `raw` listener, `packetsToParse`, or `skipValidation` patch elsewhere cannot meet the requirement.

### 1.5 Leading VarInt lookup and selective control parsing

**V — packet-ID mechanics.** For each state/direction, `types.packet` is a container whose `name` field is `mapper(varint)` and whose `params` field is `switch(compareTo:'name')`; `createProtocol` compiles exactly `[state,direction]` (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L29-L35`). For example, installed play.toClient data maps `0x25 → map_chunk`, `0x28 → update_light`, `0x00 → bundle_delimiter`, and `0x54 → entity_metadata` for 1.20.2; §2 gives the version matrix and exact schema citations. The ID begins at offset 0 **after** decompression/uncompressed-envelope stripping; it is not at offset 0 of a compressed TCP frame.

**I — safe router design.** Maintain a per-state, per-direction table copied from the same loaded `mcData.protocol[state].toClient.types.packet[1][0].type[1].mappings`, not hard-coded IDs. Read a partial-read-aware unsigned VarInt (reject >5-byte/malformed IDs), retain `idBytes` so control parsers see the original complete packet, and use `payload = buffer.slice(idSize)` only for explicit per-name parsers. Update tables on LOGIN/CONFIGURATION/PLAY transitions. For control names, either (1) forward the original Buffer to the stock state deserializer, or (2) invoke compiled `packet_<name>` on the payload and construct equivalent metadata/events. For heavy names, retain and deliver the original decrypted/decompressed Buffer; do not create params, NBT, arrays, or a second full concatenated copy.

| Router input/action | Control packet (keepalive, sync, config) | Heavy unneeded packet |
|---|---|---|
| Original post-compression Buffer | Parse ID + required params; enforce full consumption/size checks | Parse ID only |
| Public named params | Yes, needed by NMP/Mineflayer automatic handlers | No; expose `{name,id,buffer,metadata}` through a separate raw-router API |
| Original stock `packet` event | Can be preserved by forwarding to stock deserializer | Cannot be preserved with normal params without parsing; do not fake it |
| Original stock `raw` event | Available after parse | **Not** emitted by stock Client if deserializer is bypassed; router must emit its own pre-parse raw event |
| State/bundle semantics | Must reproduce state-specific writes and NMP bundle queue if compatibility is required | A bundle does not change framing; each member still has its own packet ID |

**I — coarse alternative, not true zero-parse:** `customPackets` can replace a heavy `packet_<name>` schema with a raw-buffer type, but the stock mapper and FullPacketParser still run and public event shape changes. Moreover the protocol cache key omits `customPackets` (§4), so differing schema overrides across clients can reuse the first compiled protocol. The explicit router is safer and provides genuinely untouched heavy Buffers.

**U — compatibility boundary:** bypassing `map_chunk`, `update_light`, or `entity_metadata` necessarily starves Mineflayer world/entity plugins that listen to their parsed events. Whether a particular server tolerates a client that sends no world-derived actions is server/anticheat-specific and cannot be proved from NMP source.

## 2. Versioned state machine and packet evidence

### 2.1 Protocol numbers, schema aliases, and cutoffs

**V — target protocol versions.** `minecraft-data` records 764/765/767/769/774/775 respectively for 1.20.2/1.20.4/1.21.1/1.21.4/1.21.11/26.1 (`minecraft-data@3.119.0:minecraft-data/data/pc/common/protocolVersions.json:L1699-L1705,L1571-L1577,L1259-L1265,L1043-L1049,L507-L513,L363-L369`). The 1.20.4 loader deliberately uses `pc/1.20.3/protocol.json`, not a nonexistent 1.20.4 schema (`minecraft-data@3.119.0:minecraft-data/data/dataPaths.json:L1372-L1397`). References below therefore say **1.20.4[schema 1.20.3]**.

| Feature/wire name | First applicable release in installed data | Boundary evidence and scope |
|---|---:|---|
| CONFIGURATION after login and re-entry from PLAY | **1.20.2** | Feature is explicitly `1.20.2..latest` (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L579-L586`). All six targets have it. |
| `bundle_delimiter` | 1.19.4; present in all targets | Feature range at `minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L571-L577`; NMP initializes `_hasBundlePacket` from it (`minecraft-protocol@1.68.0:src/client.js:L33-L37`). |
| `chunk_batch_start` / `chunk_batch_finished` → `chunk_batch_received` | **1.20.2** | 1.20.2 play mappings contain start/finished and serverbound received (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L5475-L5476,L6806-L6807`); the preceding 1.20 schema's corresponding mapper has no batch entries (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20/protocol.json:L5209-L5230,L6519-L6535`). |
| `add_resource_pack` replacing target-era `resource_pack_send`; UUID responses | **1.20.3** (therefore 1.20.4) | 1.20.2 still maps `resource_pack_send` in both CONFIGURATION and PLAY (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1879-L1880,L5529-L5530`); 1.20.3 maps `add_resource_pack` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L2004-L2005,L5801-L5802`). |
| `transfer`, `cookie_request`/`cookie_response`, `store_cookie`, `select_known_packs`; shared `packet_common_*` schemas | **1.20.5** | 1.20.5 CONFIGURATION maps cookie request `0x00`, transfer `0x0b`, known packs `0x0e`, and PLAY maps transfer/cookie request (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L3358-L3373,L7179-L7180,L7272-L7273`). These entries are absent from 1.20.3's configuration mapper (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L1997-L2010`). Protocol 766 identifies 1.20.5 (`minecraft-data@3.119.0:minecraft-data/data/pc/common/protocolVersions.json:L1387-L1393`). NMP's tested whitelist omits 1.20.5 but includes 1.20.6; this is a schema cutoff, not a new support claim. |
| serverbound **`tick_end`** (vanilla documentation calls it Client Tick End), `particleStatus` in Client Information, expanded position/velocity form | **1.21.2** | Feature explicitly says every-tick `tick_end`, range `1.21.2..latest` (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L994-L1000`). 1.21.2 and 1.21.3 share protocol 768 (`minecraft-data@3.119.0:minecraft-data/data/pc/common/protocolVersions.json:L1123-L1137`); installed 1.21.3 schema maps `tick_end=0x0b` and defines it (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L8344-L8347,L9263-L9266`), and carries the expanded position/flags form (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L6213-L6274`). 1.21.1 has no such entry between its chunk batch and settings mappings (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L8708-L8722`). NMP's whitelist omits 1.21.2 but includes 1.21.3; this is a schema cutoff, not a new support claim. |
| serverbound `player_loaded` | **1.21.4** | Feature is explicitly `1.21.4..latest` (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L1002-L1008`); mapping at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L9353-L9354`. |
| `code_of_conduct` → `accept_code_of_conduct` | **1.21.9** | Present in 1.21.9 CONFIGURATION at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.9/protocol.json:L5264-L5265,L5377-L5378`; absent from 1.21.8's corresponding mapper (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.8/protocol.json:L4205-L4225,L4318-L4338`). |
| container-click `transaction` | **Removed before all targets; last through 1.16.5** | Feature range ends at 1.16.5 (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L1218-L1225`). The 1.16.2 schema used by 1.16.5 (`minecraft-data@3.119.0:minecraft-data/data/dataPaths.json:L987-L1002`) has clientbound `0x11` and serverbound `0x07` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.16.2/protocol.json:L4373-L4374,L5452-L5453`); 1.17.1 has no transaction mappings. It is **not** an idle response obligation in any requested target. |

**V — naming disambiguation.** No installed target schema contains tokens `acknowledge_configuration`, `client_tick_end`, or `common_ping`. NMP calls those concepts `configuration_acknowledged`, `tick_end`, and `ping` (configuration/play, as distinct from status ping). Newer `packet_common_*` is a schema-sharing convention, not an emitted `common_ping` event. Do not register listeners solely under the documentation/newer-token spellings. This conclusion is from direct mapper inspection; positive target mappings are exhaustively cited below. For the later naming boundary, the stable 26.3 protocol revision uses `client_tick_end` (https://minecraft.wiki/w/Java_Edition_protocol/Packets?oldid=3941067#Client_Tick_End, accessed 2026-12-14), whereas installed 26.1 data uses `tick_end`; no 26.3 support or identical server behavior is inferred.

### 2.2 State transitions actually implemented by NMP

```text
TCP connect
  │ C→S set_protocol(nextState=2), local HANDSHAKING→LOGIN
  │ C→S login_start
  ▼
LOGIN ── S→C success ──► C→S login_acknowledged (still LOGIN serializer)
                           │ local LOGIN→CONFIGURATION
                           │ C→S settings / Client Information
                           ▼
                     CONFIGURATION
                       │  S→C select_known_packs → C→S same name, packs:[]
                       │  S→C code_of_conduct (1.21.9+) → C→S accept_code_of_conduct
                       │  S→C finish_configuration
                       │       C→S finish_configuration ACK (still CONFIGURATION)
                       │       local CONFIGURATION→PLAY
                       ▼
                     PLAY ── S→C start_configuration ──► C→S configuration_acknowledged
                                                           (still PLAY serializer)
                                                           │ local PLAY→CONFIGURATION
                                                           │ C→S settings again
                                                           └──────► CONFIGURATION …→PLAY

S→C transfer (CONFIGURATION or PLAY, 1.20.5+) ──► close + fresh TCP + HANDSHAKING
                                                  (vanilla intent 3, not NMP default 2)
```

**V — exact NMP sequencing.** Initial handshake always writes `nextState:2`, switches to LOGIN, then sends `login_start` (`minecraft-protocol@1.68.0:src/client/setProtocol.js:L15-L41`). On `success`, NMP writes `login_acknowledged`, enters configuration, and registers re-entry on `start_configuration`; on PLAY re-entry it writes `configuration_acknowledged` **before** changing state. It sends `settings` on every entry, answers known packs with an empty list, auto-accepts the code of conduct, and on finish writes the ack before setting PLAY (`minecraft-protocol@1.68.0:src/client/play.js:L32-L47,L49-L86`). State replacement/re-piping is synchronous in the setter and emits `state(new,old)` only after the new pipes exist (`minecraft-protocol@1.68.0:src/client.js:L119-L146`). Mineflayer separately stops physics on re-entry (`mineflayer@4.39.0:lib/plugins/physics.js:L485-L498`). The three acknowledgement payloads (`login_acknowledged`, `finish_configuration`, `configuration_acknowledged`) are empty containers in every target: `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1699-L1703,L1962-L1966,L6776-L6780`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L1807-L1811,L2088-L2092,L7066-L7070`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L3339-L3343,L3588-L3592,L7835-L7839`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L3564-L3568,L3813-L3817,L8393-L8397`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L5281-L5285,L5558-L5562,L10495-L10499`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5444-L5448,L5721-L5725,L10760-L10764`.

**V — transfer is not that state loop.** `transfer` asks for a *new connection*, not PLAY→CONFIGURATION on the existing socket. NMP core has no automatic `transfer` listener. Its example closes, waits for `end`, waits 500 ms, and reconnects (`minecraft-protocol@1.68.0:examples/client_transfer/client_transfer.js:L22-L39`), but ordinary `setProtocol` still hardcodes intent 2. Vanilla transfer semantics require closing/reconnecting with handshake intent 3 and preserving cookies; stable protocol revision 3488593, Handshake and Transfer sections, https://minecraft.wiki/w/Java_Edition_protocol/Packets?oldid=3488593 (accessed 2026-12-14). **I:** a Tier0 transfer implementation must override/parameterize that intent rather than merely copying the example; whether a server rejects intent 2 is server-specific.

### 2.3 Router-oriented ID matrices (all IDs hexadecimal)

These are **V** lookups, not recommended hard-coded constants. `C`=CONFIGURATION, `P`=PLAY, `L`=LOGIN; direction is explicit. A dash means no mapping. `RP` is `resource_pack_send` in 1.20.2 and `add_resource_pack` thereafter.

**Evidence anchors for this subsection:**

* **E20.2:** `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1876-L1880,L2003-L2008,L5463-L5565,L6799-L6839`.
* **E20.4:** `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L2000-L2005,L2133-L2139,L5733-L5837,L7106-L7147`.
* **E21.1:** `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L3259-L3259,L3357-L3357,L3520-L3534,L3633-L3640,L7346-L7462,L8708-L8752`.
* **E21.4:** `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L3484-L3484,L3582-L3582,L3745-L3757,L3858-L3865,L7873-L7996,L9311-L9359`.
* **E21.11:** `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L5201-L5201,L5299-L5299,L5480-L5492,L5603-L5610,L9931-L10059,L11502-L11551`.
* **E26.1:** `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5364-L5364,L5462-L5462,L5643-L5655,L5766-L5773,L10182-L10312,L11778-L11828`.

| S→C packet | 1.20.2 | 1.20.4 | 1.21.1 | 1.21.4 | 1.21.11 | 26.1 |
|---|---:|---:|---:|---:|---:|---:|
| `bundle_delimiter` P | 00 | 00 | 00 | 00 | 00 | 00 |
| `keep_alive` C / P | 03 / 24 | 03 / 24 | 04 / 26 | 04 / 27 | 04 / 2b | 04 / 2c |
| `ping` C / P | 04 / 33 | 04 / 33 | 05 / 35 | 05 / 37 | 05 / 3b | 05 / 3d |
| `position` P | 3e | 3e | 40 | 42 | 46 | 48 |
| `chunk_batch_start` / `chunk_batch_finished` P | 0d / 0c | 0d / 0c | 0d / 0c | 0d / 0c | 0c / 0b | 0c / 0b |
| `start_configuration` P | 65 | 67 | 69 | 70 | 74 | 76 |
| `transfer` C / P | — | — | 0b / 73 | 0b / 7a | 0b / 7f | 0b / 81 |
| `cookie_request` L / C / P | — | — | 05 / 00 / 16 | 05 / 00 / 16 | 05 / 00 / 15 | 05 / 00 / 15 |
| RP C / P | 06 / 42 | 07 / 44 | 09 / 46 | 09 / 4b | 09 / 4f | 09 / 51 |
| `map_chunk` P | 25 | 25 | 27 | 28 | 2c | 2d |
| `update_light` P | 28 | 28 | 2a | 2b | 2f | 30 |
| `entity_metadata` P | 54 | 56 | 58 | 5d | 61 | 63 |

| C→S packet | 1.20.2 | 1.20.4 | 1.21.1 | 1.21.4 | 1.21.11 | 26.1 |
|---|---:|---:|---:|---:|---:|---:|
| `teleport_confirm` P | 00 | 00 | 00 | 00 | 00 | 00 |
| `keep_alive` C / P | 03 / 14 | 03 / 15 | 04 / 18 | 04 / 1a | 04 / 1b | 04 / 1c |
| `pong` C / P | 04 / 23 | 04 / 24 | 05 / 27 | 05 / 2b | 05 / 2c | 05 / 2d |
| `chunk_batch_received` P | 07 | 07 | 08 | 09 | 0a | 0b |
| `tick_end` P | — | — | — | 0b | 0c | 0d |
| `configuration_acknowledged` P | 0b | 0b | 0c | 0e | 0f | 10 |
| `settings` C / P | 00 / 09 | 00 / 09 | 00 / 0a | 00 / 0c | 00 / 0d | 00 / 0e |
| `cookie_response` L / C / P | — | — | 04 / 01 / 11 | 04 / 01 / 13 | 04 / 01 / 14 | 04 / 01 / 15 |
| `resource_pack_receive` C / P | 05 / 27 | 05 / 28 | 06 / 2b | 06 / 2f | 06 / 30 | 06 / 31 |
| `player_loaded` P | — | — | — | 2a | 2b | 2c |

All matrix entries are covered by E20.2–E26.1 above. Login/configuration transition IDs not tabulated: `login_acknowledged` L=`03` in all six (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1716-L1716`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L1824-L1824`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L3356-L3356`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L3581-L3581`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L5298-L5298`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5461-L5461`); `finish_configuration` C=`02` in 1.20.2/1.20.4 and `03` in the other four (E20.2–E26.1 and `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L3517-L3540,L3630-L3658`). `select_known_packs` C=`0e` clientbound and `07` serverbound from 1.20.5 onward (1.20.5 boundary citation above).

## 3. Idle-client response compliance

### 3.1 NMP versus Mineflayer versus a minimal Tier0

Legend: **N** = automatic in bare NMP `createClient`; **M** = automatic only with Mineflayer 4.39's default plugins; **T** = neither stock stack supplies it, so Tier0 must; **M/T** = Mineflayer handles only the stated phase/condition, Tier0 must complete the policy; **—** = packet absent. Every **N/M/T** label is **V** from the cited listeners; the Tier0 action is **I** unless it merely restates that verified listener. “Automatic” describes bytes sent, not proof that a live server accepts every semantic choice.

| Trigger / required response | 1.20.2 | 1.20.4 | 1.21.1 | 1.21.4 | 1.21.11 | 26.1 | Tier0 minimum |
|---|---|---|---|---|---|---|---|
| `success` → `login_acknowledged`, enter C; `start_configuration` → `configuration_acknowledged`, re-enter C | N | N | N | N | N | N | Keep NMP's write-before-state-switch order; no heavy params. |
| `finish_configuration` → serverbound `finish_configuration`, enter P | N | N | N | N | N | N | Parse empty packet, ack before PLAY serializer. Registry validation is a separate semantic gap (§3.6). |
| C and P `keep_alive` → same state/name and same `keepAliveId` | N* | N* | N* | N* | N* | N* | Preserve signed 64-bit value exactly. `*N` only with default `keepAlive:true`. |
| C and P common `ping` → `pong(id)` | M | M | M | M | M | M | Parse `i32 id`; respond in the same state. NMP alone does not. |
| P `position` → `teleport_confirm` then position+rotation echo | M | M | M | M | M | M | Parse teleport ID/coordinates/flags; apply relatives and echo resolved x/y/z/yaw/pitch plus movement flags. |
| P chunk batch start/finished → `chunk_batch_received` | M | M | M | M | M | M | Time batch and send finite `f32 chunksPerTick`; chunk payload parsing is not needed for this response. |
| P every client tick → `tick_end` | — | — | — | **T** | **T** | **T** | 1.21.2+ vanilla cadence: once per client tick, after that tick's movement packet; no stock 4.39 handler. |
| L/C/P `cookie_request` → `cookie_response` | — | — | T | T | T | T | Return request `cookie` as response `key`, with stored `value` or null; retain `store_cookie` entries across transfer. |
| C `select_known_packs` → same name | — | — | N | N | N | N | NMP sends `packs:[]`; parse list only if returning an actual known subset. |
| C/P resource-pack request → `resource_pack_receive` | M/T | M/T | M/T | M/T | M/T | M/T | Mineflayer auto-accepts only in C; in P application must call accept/deny. Tier0 needs an explicit policy in both states. |
| C Client Information (`settings`) on each entry | N | N | N | N | N | N | Send valid fields immediately after entering C; do not wait for PLAY login. |
| P Client Information after play `login` | M | M | M | M | M | M | Needed for Mineflayer parity/settings changes; not a response to an inbound request. |
| `player_loaded` after terrain/respawn readiness | — | — | — | M | M | M | Bare NMP does not; Mineflayer sends on first positive `update_health` and on positive health after respawn. |
| C `code_of_conduct` → `accept_code_of_conduct` | — | — | — | — | N | N | NMP auto-accepts; account for it if configuration must finish. |
| L `login_plugin_request` → `login_plugin_response` | N | N | N | N | N | N | NMP responds “not understood” with matching message ID and absent data. |
| S→C `transfer` → close/reconnect | — | — | T | T | T | T | New HANDSHAKING with intent 3; carry cookies/auth/session deliberately. Not an in-place state transition. |
| old container `transaction` | — | — | — | — | — | — | No target-version idle response; removed in 1.17. |

Sources for NMP rows: configuration/login/known-packs/settings/finish/code-of-conduct at `minecraft-protocol@1.68.0:src/client/play.js:L32-L86`; keepalive at `minecraft-protocol@1.68.0:src/client/keepalive.js:L3-L24`; login plugin response at `minecraft-protocol@1.68.0:src/client/pluginChannels.js:L19-L22,L69-L73`. Sources for Mineflayer rows: ping at `mineflayer@4.39.0:lib/plugins/game.js:L142-L147`; position at `mineflayer@4.39.0:lib/plugins/physics.js:L373-L454`; batch at `mineflayer@4.39.0:lib/plugins/blocks.js:L277-L300`; resource packs at `mineflayer@4.39.0:lib/plugins/resource_pack.js:L17-L27,L43-L99`; play settings at `mineflayer@4.39.0:lib/plugins/settings.js:L55-L66,L69-L97`; player-loaded at `mineflayer@4.39.0:lib/plugins/health.js:L6-L22,L24-L39`.

### 3.2 Keepalive, common ping, transaction: exact payload/state rules

**V — both keepalive states share one NMP listener but not one wire ID.** The plugin subscribes to the named `keep_alive` event independently of state and calls `client.write('keep_alive',{keepAliveId:packet.keepAliveId})`; the active state's serializer selects C or P (`minecraft-protocol@1.68.0:src/client/keepalive.js:L9-L24`). All target schemas use `i64 keepAliveId` in both states; representative definitions and both sets of mappings are at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1770-L1778,L1966-L1974,L3029-L3037,L6293-L6301` and E20.2–E26.1. NMP also starts/resets a 30-second timeout only on received keepalives; setting `keepAlive:false` removes both response and timer (`minecraft-protocol@1.68.0:src/client/keepalive.js:L3-L20`). Tier0 must not accidentally respond with a PLAY ID while still in CONFIGURATION.

**V — common ping is not keepalive and not status ping.** CONFIGURATION and PLAY `ping` each carry signed `i32 id`; serverbound `pong` carries the same field (for example `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L3421-L3432,L5358-L5369,L3601-L3609,L8324-L8332`). Bare NMP has no client `ping` handler. Mineflayer's ungated named listener writes `pong({id:data.id})`, so the current state's mapper handles either phase (`mineflayer@4.39.0:lib/plugins/game.js:L142-L147`). There is no `common_ping` NMP event in these schemas.

**V — transaction is not a universal ping/idle response.** The legacy container-click transaction was feature-gated only through 1.16.5 (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L1218-L1225`). Mineflayer's transaction replies are inventory-click confirmation/rejection logic, not a keepalive substitute (`mineflayer@4.39.0:lib/plugins/inventory.js:L511-L549,L707-L716`). All requested versions lack that packet; do not send it.

### 3.3 Position synchronization, movement echo, tick end, and player-loaded

| Target schema | Clientbound `position` fields in wire order | Serverbound confirmation |
|---|---|---|
| 1.20.2, 1.20.4[1.20.3] | `x:f64,y:f64,z:f64,yaw:f32,pitch:f32,flags:i8,teleportId:varint` | `teleport_confirm{teleportId:varint}` |
| 1.21.1 | `x,y,z,yaw,pitch,flags:PositionUpdateRelatives(u8),teleportId` | same |
| 1.21.4, 1.21.11, 26.1 | **`teleportId` first**, then `x,y,z,dx,dy,dz,yaw,pitch,flags:PositionUpdateRelatives(u32)` | same; no position fields in `teleport_confirm` through installed 26.1 |

Direct schema evidence: 1.20.2 `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L4005-L4037,L5710-L5718`; 1.20.3 `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L4152-L4187,L5988-L5996`; 1.21.1 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L5718-L5750,L7615-L7623`; 1.21.4 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L6262-L6306,L8156-L8164`; 1.21.11 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L8096-L8141,L10230-L10238`; 26.1 `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8325-L8370,L10485-L10493`. `PositionUpdateRelatives` is `u8[x,y,z,yaw,pitch]` in 1.21.1 and `u32[x,y,z,yaw,pitch,dx,dy,dz,yawDelta]` in 1.21.4+ (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L5705-L5717`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L6245-L6261`).

**V — exact outgoing echo schema.** NMP/Mineflayer's `position_look` is Set Player Position and Rotation. Through 1.21.1 it is `{x:f64,y:f64,z:f64,yaw:f32,pitch:f32,onGround:bool}` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L6332-L6360`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L6610-L6638`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L8116-L8144`). Starting with protocol 768 (1.21.2/1.21.3), the final field becomes `flags:MovementFlags`, a `u8` bitflags object `{onGround,hasHorizontalCollision}` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L8621-L8630,L8652-L8680`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L8653-L8662,L8684-L8712`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L10767-L10776,L10798-L10826`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10992-L11001,L11023-L11051`). Tier0 must use the version's serverbound `position_look` mapper and set onGround false; vanilla's synchronize-position response also has horizontal collision false, as the stable protocol section below states.

**V — stock behavior and exact echo order.** Bare NMP does not respond to PLAY `position`. Mineflayer applies relative position/rotation, sets `onGround=false`, writes `teleport_confirm` using the received ID (feature exists for 1.9+), then normally calls `sendPacketPositionAndLook` with the resolved position/rotation (`mineflayer@4.39.0:lib/plugins/physics.js:L373-L424,L426-L454`; feature range at `minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L1170-L1176`). Its special respawn path can delay that forced echo by 1500 ms when the position arrives within 2000 ms of respawn (`mineflayer@4.39.0:lib/plugins/physics.js:L426-L446`). The stable 1.21.10 protocol revision explains why: the server ignores movement until matching Confirm Teleportation, and vanilla sends Set Player Position and Rotation after confirmation, with horizontal-collision/on-ground false (https://minecraft.wiki/w/Java_Edition_protocol/Packets?oldid=3384087#Synchronize_Player_Position, accessed 2026-12-14). Tier0 should preserve confirm→echo order and current movement-flag schema, not send only `teleport_confirm`.

**V — tick cutoff and installed gap.** `tick_end` is a zero-field serverbound PLAY packet (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L8376-L8380`; same name/shape in 1.21.11 and 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L10478-L10482` and `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10743-L10747`). The documented feature starts at **1.21.2**, not 1.21.3/1.21.4 (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L994-L1000`). Bare NMP has no ticker, and installed Mineflayer's 50 ms loop only simulates/emits/updatePosition; it never writes `tick_end` (`mineflayer@4.39.0:lib/plugins/physics.js:L14-L23,L56-L91`).

**V — cadence and movement relation.** Upstream PR #4137 states vanilla sends it **every tick after that tick's movement packet**, including while terrain is unloaded, and that the server resets known movement on ticks without movement. The merged implementation writes it at the end of `tickPhysics` whenever state is PLAY and the entity position is finite, after any `updatePosition`, gated by `sendsClientTickEndPacket`. Stable merged commit: https://github.com/PrismarineJS/mineflayer/commit/f2b236a35facc0614e43578a26fd476564a1a1e5 (accessed 2026-12-14). That commit is on upstream master but is **not present** in the installed 4.39.0 file just cited; do not credit the installed package with the fix.

**I — Tier0 scheduling.** Use a 50 ms client-tick scheduler independent of chunk parsing. In each PLAY tick with a valid entity: emit any movement/teleport echo first, then exactly one `tick_end`; continue the cadence while chunks are deliberately unparsed, and suspend it outside PLAY (including reconfiguration). This mirrors the verified upstream fix rather than inventing a keepalive timer. **U:** no live-server kick is asserted for 1.21.2–26.1 merely from its absence. A newer 26.3 enforcement report is outside the requested targets and must not be retroactively treated as the 26.1 cutoff; it is tracked separately at https://github.com/PrismarineJS/mineflayer/issues/4189 (accessed 2026-12-14).

**V — `player_loaded` is a separate 1.21.4+ obligation.** It is a zero-field serverbound PLAY packet (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L8919-L8923`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L11031-L11035`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L11256-L11260`). It is not `tick_end`: the feature says it is sent after terrain loading or respawning (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L1002-L1008`). Mineflayer sends it when initial health becomes positive and when health becomes positive after death/respawn (`mineflayer@4.39.0:lib/plugins/health.js:L11-L22,L24-L39`). The 1.21.10 protocol revision documents a 60-tick fallback after Login/Respawn and interactions with player ticking (https://minecraft.wiki/w/Java_Edition_protocol/Packets?oldid=3384087#Player_Loaded, accessed 2026-12-14). **I:** a zero-world-parse Tier0 can either retain small `login`/`respawn`/`update_health` control parsing and copy Mineflayer's trigger or implement the 60-tick fallback; it cannot claim terrain-aware timing if it discards every readiness signal. **U:** immediate unconditional `player_loaded` was not verified as vanilla-equivalent.

### 3.4 Chunk batch response: exact Mineflayer formula and singularities

**V — wire fields.** `chunk_batch_start` has no fields; `chunk_batch_finished` has `batchSize:varint`; `chunk_batch_received` has `chunksPerTick:f32` in every requested version (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L2522-L2534,L6767-L6775`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L2652-L2664,L7057-L7065`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L4045-L4057,L7795-L7803`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L4508-L4520,L8349-L8357`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L6225-L6237,L10451-L10459`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6426-L6438,L10715-L10723`). Bare NMP does not answer batches; Mineflayer does so in `blocks.js`.

**V — exact installed formula.** Let `A` be `weightedAverage`, initially **2 ms/chunk**, and `w=oldSampleWeight`, initially **1**. On start, `t0=Date.now()`. On finished (`mineflayer@4.39.0:lib/plugins/blocks.js:L277-L300`):

```text
m = (Date.now() - t0) / batchSize
c = min(max(m, A / 3), A * 3)
A' = (A*w + c) / (w + 1)
w' = min(49, w + 1)
send chunk_batch_received { chunksPerTick: 7 / A' }  // serialized f32
```

The constant is **7 ms in this implementation**, and the old sample weight caps at 49 (at most 50 samples including the new one). This is the exact code path to reproduce for Mineflayer parity, not a guessed `50 / batchSize` response. The response is required to unblock/adapt server chunk flow; stable protocol documentation describes the server waiting for batch acknowledgement before further chunk data (https://minecraft.wiki/w/Java_Edition_protocol/Packets?oldid=3941067#Chunk_Batch_Received, accessed 2026-12-14). The current documentation's vanilla estimator may differ by release; it does not alter the installed Mineflayer formula above.

| Edge reaching installed code | JavaScript result | Next emission/state | Assessment |
|---|---|---|---|
| `batchSize=0`, elapsed `>0` | `m=+Infinity`; clamp yields `c=3A` | `A' = A*(w+3)/(w+1)`; finite if `A` was finite; sends `7/A'` | **V derived** from the cited arithmetic. No NaN yet, but sample jumps to the upper clamp. |
| `batchSize=0`, elapsed `=0` | `0/0 → NaN`; both `Math.max`/`Math.min` propagate NaN | `A'=NaN`; sends `chunksPerTick=NaN`; every later weighted average remains NaN | **V derived; persistent poisoning.** A direct serializer probe wrote `NaN` successfully (payload float bits `7fc00000`), so this is not caught by NMP serialization. |
| `batchSize` itself allegedly NaN | Impossible from a successfully decoded ProtoDef `varint`; wire produces an integer, not IEEE NaN | Only relevant if a caller manually emits a forged local event | **V schema/type constraint.** The realistic wire route is zero-size `0/0`, not a NaN VarInt. |
| finished without prior start | `t0=0`, producing a very large positive elapsed for ordinary clocks; upper clamp dominates for positive batch size | Usually finite, but measures the wrong interval | **I robustness gap.** Track explicit batch-open state. |
| system clock moves backward | Negative `m`; lower clamp ordinarily dominates for positive batch size | Skews estimate downward | **I reason to prefer a monotonic clock.** Installed code uses `Date.now`, not `performance.now`. |

**I — Tier0 safe implementation.** Keep the formula for compatibility but guard `batchSize > 0`, an actually open batch, and finite `A/m/c/chunksPerTick` before writing. For `0/0`, retaining the last finite `A` and sending `7/A` (or delaying the response until a valid sample) avoids NaN; this is a deliberately hardened policy, not verified vanilla behavior. Parsing only start/finish is sufficient: do **not** parse every `map_chunk` merely to count them because `batchSize` is supplied. Conversely, immediately acknowledging unparsed chunks reports fast processing and can increase inbound rate; use a deliberate finite cap/backpressure policy rather than accidentally advertising unlimited capacity.

### 3.5 Cookies and known packs

| Item | Verified fields / behavior | Tier0 consequence |
|---|---|---|
| `cookie_request` L/C/P, 1.20.5+ | Clientbound field is **`cookie:string`**, not `key` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L2645-L2653`; same common schema at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L2711-L2719`). | Parse just the identifier. |
| `cookie_response` L/C/P | Serverbound fields are **`key:string`**, **`value:option(ByteArray)`**; absent option means no stored cookie (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L2680-L2695`; 1.21.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L2746-L2759`). | Write request `cookie` into response `key`; return stored bytes or null. NMP/Mineflayer installed sources have no cookie listener. |
| `store_cookie` C/P | `key:string,value:ByteArray`, distinct from request's `cookie` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L2654-L2666`). | Store by key across reconnects if implementing transfer semantics; a per-socket map loses them. |
| `select_known_packs` C, 1.20.5+ | Both directions contain `packs:varint[]` of `{namespace:string,id:string,version:string}` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L2696-L2726`). | NMP's empty response is valid schema and asks server to supply needed registry data rather than claiming knowledge. Preserve one response per request. |

**V — NMP known-packs behavior and stall rationale.** On each configuration entry, NMP installs a one-shot handler returning `packs:[]` (`minecraft-protocol@1.68.0:src/client/play.js:L49-L76`). Stable protocol documentation says the vanilla server does not continue configuration until Known Packs receives a response (https://minecraft.wiki/w/Java_Edition_protocol/Packets?oldid=3488593#Clientbound_Known_Packs, accessed 2026-12-14). **I:** zero-parsing `registry_data` does not eliminate the need for this small response. Advertising a nonempty known-pack list without actually having exactly matching registry data is unsafe; empty is the conservative stock-compatible choice.

### 3.6 Resource packs, settings, finish, and transfer details

| Trigger | NMP automatic? | Mineflayer 4.39 addition | Exact Tier0 field/policy |
|---|---|---|---|
| 1.20.2 `resource_pack_send` C/P | No | Request is `{url:string,hash:string,forced:bool,promptMessage:option(string)}` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1797-L1820`). In CONFIGURATION only, Mineflayer sends result `ACCEPTED=3`, then `SUCCESSFULLY_LOADED=0`; response has **only `result:varint`** in 1.20.2 (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1984-L1992,L6548-L6556`). PLAY waits for `bot.acceptResourcePack()`/`denyResourcePack()` (`mineflayer@4.39.0:lib/plugins/resource_pack.js:L43-L55,L57-L99`). | Choose accept/decline policy in both states. For stock-compatible config acceptance send 3 then 0. Forced-pack acceptance/download semantics are server-specific; no HTTP download is performed by this plugin. |
| 1.20.4+ `add_resource_pack` C/P | No | Request is `{uuid:UUID,url:string,hash:string,forced:bool,promptMessage:option(anonymousNbt)}` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L1917-L1944`; shared later form at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L2739-L2766`). Same two-result config path, but each response is `{uuid,result}`; Mineflayer tracks request UUID (`mineflayer@4.39.0:lib/plugins/resource_pack.js:L17-L27,L67-L75`). UUID feature cutoff is 1.20.3 (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L938-L945`). | Echo the **request UUID**, not a newly generated one. In PLAY call the same explicit policy; in C answer promptly so finish can proceed. |
| C `settings` / Client Information | **Yes**: locale `en_us`, view distance 10, chat flags 0, colors true, skin 127, main hand 1, text filtering false, server listing true, overridable with `options.clientSettings` (`minecraft-protocol@1.68.0:src/client/play.js:L55-L73`). | PLAY `login` sends settings again, including `particleStatus:'all'` (`mineflayer@4.39.0:lib/plugins/settings.js:L55-L65,L69-L97`). | Send C settings on initial *and every* re-entry. The upstream Hypixel timeout and fix are documented at https://github.com/PrismarineJS/mineflayer/issues/3623 (accessed 2026-12-14); this is server compatibility evidence, not a claim every vanilla server requires it. |
| `particleStatus` cutoff | NMP does not explicitly list it. | Mineflayer explicitly supplies `all`. | It is required in schema starting 1.21.2 and mapped VarInt 0=all/1=decreased/2=minimal (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L2875-L2924`). Tier0 should explicitly write `particleStatus:'all'` or 0 rather than depend on compiled JavaScript coercion of `undefined`. |
| `finish_configuration` | **Yes**, writes empty ack then sets PLAY (`minecraft-protocol@1.68.0:src/client/play.js:L80-L86`). | No additional requirement. | Do not defer ack behind `map_chunk` parsing. NMP does not itself validate accumulated registry/tag semantics before ack; a zero-registry-parse client is wire-compatible with NMP but not proven vanilla-semantics-equivalent (**U** for strict servers). |
| `transfer` C/P, 1.20.5+ | **No core handler**; example only. | No default transfer follower. | Fields are `host:string,port:varint` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L2667-L2679`). Close old socket, wait for teardown, reconnect with intent 3, preserve cookies. The example's 500 ms delay is example policy, not a protocol constant (`minecraft-protocol@1.68.0:examples/client_transfer/client_transfer.js:L31-L38`). |
| `code_of_conduct`, 1.21.9+ | **Yes**, empty `accept_code_of_conduct` (`minecraft-protocol@1.68.0:src/client/play.js:L77-L79`; empty schema at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.9/protocol.json:L5306-L5310`). | None needed. | Keep this small control packet in selective parser or configuration can stall. Auto-accept is NMP behavior, not a legal/policy endorsement. |

**V — UUID denial bug not to copy.** `denyResourcePack()` first writes `{uuid,result:1}` for UUID versions and then unconditionally writes a second `{result:1}` without UUID (`mineflayer@4.39.0:lib/plugins/resource_pack.js:L86-L95`). The 1.20.3+ response schema requires both fields (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L2110-L2122`). Direct installed-serializer probes for 1.20.4, 1.21.1 and 26.1 rejected the second object (`Cannot read properties of undefined (reading 'length')`), whereas 1.20.2's result-only form serialized. Tier0 should send exactly one denial containing the request UUID on 1.20.4+ rather than duplicating this fallback.

**V — settings schema cutoff detail.** 1.20.2/1.20.4/1.21.1 Client Information ends after `enableServerListing`; 1.21.4/1.21.11/26.1 append `particleStatus` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1912-L1952`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L2038-L2078`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L2674-L2709`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L2889-L2938`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L4586-L4635`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L4749-L4798`). A direct installed-serializer inspection showed omitted `particleStatus` becoming numeric zero in the compiled mapper path, but explicit Tier0 output is clearer and avoids relying on that implementation detail (`protodef@1.19.0:src/datatypes/compiler-utils.js:L160-L163`; `protodef@1.19.0:src/datatypes/varint.js:L31-L48`).

## 4. Fifty same-version clients in one process

### 4.1 Shared module/data/compiler objects versus per-client objects

Scope: 50 clients in **one Node.js process**, all using one pinned, identical version string (not autoVersion/status probing) and identical `customPackets`. Worker threads/processes have separate module registries and therefore separate caches. This is an ownership audit, **not a heap benchmark**.

| Object | Sharing at 50 clients | Direct evidence / consequence |
|---|---|---|
| Node modules and JSON loaded with `require` | Process-shared | NMP and Mineflayer use ordinary CommonJS imports. `minecraft-data` additionally indexes version metadata once at module initialization (`minecraft-data@3.119.0:index.js:L4-L25`). |
| `minecraft-data(version)` result | **One cached object per cache key**, reused by all 50 identical calls | Cache lookup/insert is explicit at `minecraft-data@3.119.0:index.js:L53-L72`; key includes type, major version and data version. Alias releases that share files do not necessarily share this higher-level object. |
| Compiled NMP protocol for each `{state,direction,version,compiled}` | **Shared** by all 50; compiled synchronously on first use | `protocols` is module-global and the key is exactly those four components (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L11-L16,L29-L36`). NMP's ordinary HANDSHAKING/LOGIN/CONFIGURATION/PLAY transitions can populate at most 8 compiled direction/state entries per exact version, not 50 copies of each. Entries have no eviction in this source. |
| `ProtoDefCompiler` and generated protocol construction work | Compiler instance is per cache miss; resulting compiled proto is retained/shared | New compiler and `compileProtoDefSync()` occur only after cache miss (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L29-L36`). Fifty identical clients do **not** imply fifty compilations. Different exact version strings still get different NMP cache keys even if dataPaths aliases one schema file. |
| Serializer/deserializer stream objects | **Per client, recreated per state**; their `.proto` points to the shared compiled object | `Client.setSerializer` creates both each time (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L47-L53`; `minecraft-protocol@1.68.0:src/client.js:L43-L53`). Old state streams are unpiped and have listeners removed before replacement (`minecraft-protocol@1.68.0:src/client.js:L123-L144`). |
| Plugin-channel ProtoDef/type registry | **Per client**, separate from compiled full-packet cache | Plugin setup constructs `new ProtoDef`, adds NBT, all protocol types and Minecraft types, and creates a channels array/listeners (`minecraft-protocol@1.68.0:src/client/pluginChannels.js:L6-L26,L28-L49`). Mineflayer sets `validateChannelProtocol=false` before creating its client (`mineflayer@4.39.0:lib/loader.js:L102-L105`). |
| Splitter/framer/compressor/decompressor/cipher/decipher/socket | **Per client** | Ownership and initial fields at `minecraft-protocol@1.68.0:src/client.js:L17-L37`; socket pipe at `minecraft-protocol@1.68.0:src/client.js:L157-L193`; encryption/compression objects at `minecraft-protocol@1.68.0:src/client.js:L212-L237`. |
| Mineflayer registry | Cached `minecraft-data` underneath, but a **new shallow data object and new registry methods per bot** | `prismarine-registry` calls cached `minecraft-data`, then its loader and PC factory and `Object.assign`s the result (`prismarine-registry@1.12.0:lib/index.js:L1-L18`); loader returns `Object.assign({},mcData)` (`prismarine-registry@1.12.0:lib/loader.js:L1-L4`). Mineflayer invokes this per bot (`mineflayer@4.39.0:lib/loader.js:L117-L134`). It is not a second full NMP compiler cache. |
| Mineflayer default plugin closures/listeners | **Per bot** | There are 41 internal plugin entries and they load by default; options can disable/replace them (`mineflayer@4.39.0:lib/loader.js:L4-L46,L91-L105`). |

**V — custom-packets cache caveat.** The NMP protocol cache key does **not** include `customPackets`, although that argument changes the merged protocol before compilation (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L14-L16,L27-L35`). Therefore the first compiled protocol for a key can be reused by a later client with different custom schemas. The table's sharing conclusion is valid only for the stated identical-`customPackets` fleet; isolate or fix the cache key before allowing per-client schema overrides.

### 4.2 Per-client buffers, timers, closures, and actual memory-pressure sites

| Site | Lifetime / scaling | Why it matters at 50; no invented byte counts |
|---|---|---|
| TCP reassembly `splitter.buffer` | Persistent per client; `Buffer.concat([old,incoming])`, then slices off consumed bytes | Fragmentation causes allocation/copying before ProtoDef; retained partial frame remains until completed (`minecraft-protocol@1.68.0:src/transforms/framing.js:L27-L35,L48-L72`). A selective parser cannot remove this framing cost. |
| Compression output | One uncompressed Buffer per compressed frame, produced synchronously | `zlib.unzipSync` returns `newBuf` before any ID parse (`minecraft-protocol@1.68.0:src/transforms/compression.js:L50-L63`). Heavy-packet zero-ProtoDef does not avoid inflate CPU, output allocation, bandwidth, or a malicious expansion ratio. The source has no configured expansion cap and only logs uncompressed-length mismatch unless errors are hidden. |
| Full parsed params | Transient per packet, but retained by listeners, bundle queues, world/entity stores | ProtoDef builds the entire data object before returning a buffer view (`protodef@1.19.0:src/compiler.js:L110-L121`). `map_chunk`, registry NBT and metadata are therefore CPU/allocation sites, not just network byte sites. |
| Deserializer queue | **No persistent packet queue in `FullPacketParser`** | Unlike the separate incremental `Parser`, `FullPacketParser` has no `queue`; it parses each supplied frame once (`protodef@1.19.0:src/serializer.js:L27-L65,L67-L90`). Do not falsely budget a second reassembly queue here; NMP reassembly belongs to Splitter. |
| Bundle queue `_mcBundle` | Per client, holds fully parsed objects until delimiter/overflow | NMP queues bundle members and flushes above 32 entries, then disables subsequent bundle handling for that client (`minecraft-protocol@1.68.0:src/client.js:L82-L115`). Heavy bundled packets can therefore remain live beyond their initial emission would have allowed. |
| Debug formatting | Transient but potentially very large strings/work per parsed packet | When debug is enabled and name not in `DEBUG_SKIP`, NMP runs `JSON.stringify(parsed.data,null,2)` before emission (`minecraft-protocol@1.68.0:src/client.js:L89-L97`). This can dominate otherwise reasonable memory/CPU on heavy packets; no debug measurement is asserted. |
| NMP keepalive timer | At most one live timeout per client after keepalives; cleared/replaced on each packet and cleared on end | Closure and timer at `minecraft-protocol@1.68.0:src/client/keepalive.js:L7-L23`. Fifty responding clients can therefore have 50 such timers, plus close timers during teardown (`minecraft-protocol@1.68.0:src/client.js:L195-L209`). |
| Mineflayer physics interval | One `setInterval(...,50)` per bot after PLAY login; cleared on bot end | Setup/cleanup at `mineflayer@4.39.0:lib/plugins/physics.js:L478-L499`. Nominal arithmetic is 50×20=1000 interval callbacks/second before simulation/work; this is scheduling math, **not a measured rate** under event-loop lag. |
| World/chunk columns | **Per bot**, no cross-client world sharing; columns persist until unload/dimension cleanup | Each bot constructs its own `World` (`mineflayer@4.39.0:lib/plugins/blocks.js:L523-L545`); each World owns `columns={}` and unload deletes entries (`prismarine-world@3.7.0:src/world.js:L15-L28,L126-L141`). `map_chunk` allocates/loads a Chunk and inserts it (`mineflayer@4.39.0:lib/plugins/blocks.js:L44-L67,L301-L318`). Fifty full bots can multiply live terrain data; source alone does not establish total bytes. |
| Entities/players/metadata | **Per bot**, reset on login, expanded by entity traffic | Per-bot maps at `mineflayer@4.39.0:lib/plugins/entities.js:L74-L105`; every `entity_metadata` packet is parsed and merged into entity state (`mineflayer@4.39.0:lib/plugins/entities.js:L453-L463`). Selectively dropping these events changes behavior and removes this store's reason to grow. |
| Encryption/compression natives | Cipher/decipher state per client; no persistent zlib stream was created by this implementation | AES objects are installed per client (`minecraft-protocol@1.68.0:src/client.js:L212-L222`); compression calls synchronous one-shot `deflateSync`/`unzipSync` (`minecraft-protocol@1.68.0:src/transforms/compression.js:L21-L39,L50-L63`). Budget Transform/closure ownership, but do not invent a persistent zlib context per bot. |

**I — likely optimization order from ownership, not a measured ranking:** (1) prevent heavy ProtoDef params and Mineflayer world/entity population for idle clients; (2) avoid debug stringify; (3) bound bundle and decompressed-frame retention; (4) keep protocol compilation/data shared; (5) reduce timers/plugin surface. Whether the remaining per-client stream/listener floor fits a particular deployment requires an actual heap/GC and live-protocol test. The host described in report 00 must not be used to promise a 50-client production capacity.

## 5. Implementation findings and zero-parse feasibility limits

| Finding | Verdict |
|---|---|
| Stock NMP `raw` listeners provide a cheap way to skip parsing | **False — V.** They fire after whole-packet deserialization and after `packet` and named events (`minecraft-protocol@1.68.0:src/client.js:L82-L90`). |
| `packetsToParse` enables selective parsing | **False — V.** Passed but ignored by the installed factory (`minecraft-protocol@1.68.0:src/client.js:L43-L53`; `minecraft-protocol@1.68.0:src/transforms/serializer.js:L51-L53`). |
| `skipValidation` disables protocol parsing | **False — V.** It is Mojang session-validation control only (`minecraft-protocol@1.68.0:src/client/mojangAuth.js:L25-L29,L145-L168`). |
| A pre-ProtoDef decrypted/decompressed interception edge exists | **True with composition, not a dedicated public hook — V/I.** Insert/replace at `splitter→deserializer` or `decompressor→deserializer`, handling compression setup and every state rewire. An `options.Client` subclass is the clean construction seam (`minecraft-protocol@1.68.0:src/createClient.js:L35-L37`). |
| “Zero parse” can mean zero network/decompression/copy work | **False — V.** Outer framing and inflation necessarily precede readable packet ID; synchronous `unzipSync` has already allocated the full output (`minecraft-protocol@1.68.0:src/transforms/compression.js:L50-L63`). It can mean **zero ProtoDef params parsing for selected heavy packets**, while retaining their post-decompression Buffers. |
| Stock `packet`/named/raw APIs can all remain unchanged while heavy packets are never parsed | **False — V/I.** Their contract includes fully parsed `data`. A bypassed heavy packet cannot have a genuine normal params event. Expose a separate raw-router event/API; forward selected control packets to the stock deserializer or explicitly reproduce required event metadata/bundle behavior. |
| ID-based routing works across requested versions | **Feasible — V/I.** Read the leading VarInt after decompression and resolve through current `state.toClient` mapper. Never hard-code one version's IDs; the matrices in §2.3 demonstrate changes. Preserve the original Buffer for control parsing and reject malformed/unknown IDs deliberately. |
| Idle Tier0 needs only keepalive | **False — V.** At minimum it also needs configuration transitions/settings/finish, common ping, teleport confirm+echo, chunk-batch response, 1.21.2+ tick cadence, and version-gated known packs/cookies/resource packs/player-loaded/code-of-conduct/transfer policy as enumerated in §3. |
| Full Mineflayer can be combined with discarded world/entity params without behavior changes | **False — V.** Its block/physics path requires loaded chunks (`mineflayer@4.39.0:lib/plugins/physics.js:L79-L90`), world listeners consume `map_chunk`/`update_light` (`mineflayer@4.39.0:lib/plugins/blocks.js:L263-L275,L301-L318`), and entities consume metadata (`mineflayer@4.39.0:lib/plugins/entities.js:L453-L463`). Use a separate Tier0 rather than pretending this is transparent. |
| 50 same-version clients require 50 full compiler/data copies | **False for NMP compiled protocol and `minecraft-data`; true for active streams and much of Mineflayer state — V.** See ownership matrix. This improves feasibility but proves no capacity number. |
| Zero-heavy-parse idle client is feasible | **Conditionally feasible — I.** Implement a selective pre-ProtoDef router plus the §3 control state machine and conservative batch/backpressure handling. Keep `login`, `position`, health/readiness, configuration and all small response packets; bypass only payloads the Tier0 genuinely does not use. |
| Zero-heavy-parse client is proven server-compatible and 50-client capacity is proven | **Unresolved — U.** Strict registry/resource-pack/anticheat behavior and real heap/GC/CPU/network load require live tests. In particular, faster batch acknowledgements can raise traffic, and no installed-source audit can establish a safe fleet size. |

**Minimal implementation boundary (I):** retain NMP transport/encryption/framing/compression and shared version data; insert one state-aware packet-ID router before FullPacketParser; fully parse only the control whitelist; leave `map_chunk`, `update_light`, `entity_metadata`, unwanted registry/NBT and other heavy payloads as intact post-decompression Buffers or discard them under an explicit policy; implement the exact response/cadence table above; add hard decompressed-size/backpressure limits before trusting untrusted servers. That is the narrow defensible meaning of “zero-parse” for this audit.

=== FILE: 02-mineflayer-internals-and-client-contract.md ===

# Mineflayer internals and injected-client contract

**Evidence labels:** **V** = directly verified in the installed source; **I** = inference from verified control flow; **E** = unresolved empirical test. Line citations refer to the exact installed packages recorded in `research/00-ENV-AND-VERSIONS.md`.

## 1. `createBot(options)`: construction, injection, and event order

### 1.1 Synchronous construction trace

| Step | Verified behavior | Evidence |
|---:|---|---|
| 1 | The package entry point only performs its Node-version guard and exports `lib/loader.js`; `createBot` is exported by that loader. | **V** `mineflayer@4.39.0:index.js:L1-L7`; `mineflayer@4.39.0:lib/loader.js:L53-L64` |
| 2 | Defaults are `username='Player'`, `version=false`, `plugins={}`, `hideErrors=false`, `logErrors=true`, `loadInternalPlugins=true`, `client=null`, `brand='vanilla'`, and `respawn=true`. | **V** `mineflayer@4.39.0:lib/loader.js:L66-L75` |
| 3 | `bot` is a fresh `EventEmitter`; `bot._client` initially receives `options.client`; `bot.end(reason)` delegates directly to the *current* `bot._client.end(reason)`. With `logErrors`, a bot-level `error` listener is installed. | **V** `mineflayer@4.39.0:lib/loader.js:L76-L89` |
| 4 | `pluginLoader(bot, options)` immediately installs `bot.loadPlugin`, `bot.loadPlugins`, and `bot.hasPlugin`, and registers the one-shot `inject_allowed` listener. No plugin body runs at this point. | **V** `mineflayer@4.39.0:lib/loader.js:L91-L92`; `mineflayer@4.39.0:lib/plugin_loader.js:L5-L13,L39-L52` |
| 5 | Internal plugins are selected in the literal `plugins` object's key order, then external function-valued plugins are appended in `Object.keys(options.plugins)` order. `bot.loadPlugins` only queues them because injection has not occurred. A function under an internal plugin's name replaces that internal implementation; `false` disables it; a truthy non-function value forces inclusion even when internal loading is globally disabled. | **V** `mineflayer@4.39.0:lib/loader.js:L4-L46,L92-L102`; `mineflayer@4.39.0:lib/plugin_loader.js:L15-L37` |
| 6 | Mineflayer forcibly sets `options.validateChannelProtocol=false`. It calls `mc.createClient(options)` only when `bot._client` is nullish; a supplied client is not cloned, reconfigured, or initialized by NMP's `createClient`. | **V** `mineflayer@4.39.0:lib/loader.js:L104-L105`; `minecraft-protocol@1.68.0:src/createClient.js:L21-L40,L68-L79` |
| 7 | Only after plugin queuing and client selection does Mineflayer attach persistent `connect`, `error`, and `end` forwarding listeners to `bot._client`. These forward future events only; there is no replay buffer. | **V** `mineflayer@4.39.0:lib/loader.js:L102-L114` |
| 8 | If `client.wait_connect` is falsy, `next()` runs synchronously; otherwise Mineflayer waits for one future `connect_allowed`. `next()` constructs `bot.registry` from `client.version`, validates support, populates protocol/version fields and `supportFeature`, and schedules `bot.emit('inject_allowed')` with `setTimeout(..., 0)`. | **V** `mineflayer@4.39.0:lib/loader.js:L115-L135`; `prismarine-registry@1.12.0:lib/index.js:L3-L17` |
| 9 | `createBot` returns `bot` immediately after this setup. There is no `await`, login promise, spawn wait, or end wait in the loader. | **V** `mineflayer@4.39.0:lib/loader.js:L104-L137` |
| 10 | On the later `inject_allowed` timer, the plugin loader sets its private `loaded=true` and invokes every queued plugin in array order. Plugins loaded after that point run immediately and are still deduplicated by function identity. | **V** `mineflayer@4.39.0:lib/plugin_loader.js:L8-L27,L39-L47` |

### 1.2 Exact order under the important client cases

```text
all cases (synchronous, in this order)
  defaults → new bot EventEmitter → bot._client=options.client
  → pluginLoader registers once('inject_allowed')
  → internal+external plugins queued
  → validateChannelProtocol=false → supplied client retained OR mc.createClient()
  → on(connect/error/end) forwarding installed
  → [next() now if !wait_connect, otherwise once(connect_allowed,next)]
  → return bot
next()
  registry construction/version checks → set bot version fields/supportFeature
  → setTimeout(emit inject_allowed,0)
timer
  inject_allowed → internal plugin bodies in declaration order → external plugin bodies
```

The sequence above is **V** from `mineflayer@4.39.0:lib/loader.js:L66-L137` and `mineflayer@4.39.0:lib/plugin_loader.js:L5-L52`.

| Case | Event/injection ordering and consequence | Evidence |
|---|---|---|
| Default `version:false` | NMP's `autoVersion` sets `wait_connect=true`; after its ping resolves it assigns `client.version`, emits `connect_allowed`, then clears `wait_connect`. Mineflayer's `next()` therefore builds the registry and queues injection on that event, not on TCP connect or login. NMP's protocol handshake waits for the same permission mechanism when necessary. | **V** `mineflayer@4.39.0:lib/loader.js:L67-L73,L115-L135`; `minecraft-protocol@1.68.0:src/client/autoVersion.js:L8-L13,L38-L54`; `minecraft-protocol@1.68.0:src/client/setProtocol.js:L5-L27` |
| Explicit supported version, ordinary new NMP client | `wait_connect` is not set by `autoVersion`, so `next()` and registry creation occur synchronously inside `createBot`; plugin bodies are deferred to the zero-delay timer. The later socket `connect` is forwarded independently. | **V** `mineflayer@4.39.0:lib/loader.js:L105-L118,L129-L136`; `minecraft-protocol@1.68.0:src/createClient.js:L68-L76`; `minecraft-protocol@1.68.0:src/client/autoVersion.js:L8-L10` |
| Supplied, not-yet-connected compatible client with falsy `wait_connect` | Same synchronous registry/timer path as above. Mineflayer does not call `client.connect`, attach NMP's TCP/auth/play plugins, or wait for a socket. | **V** `mineflayer@4.39.0:lib/loader.js:L73,L77,L104-L118,L134-L137`; **I** no such calls exist in that complete loader path. |
| Supplied client with truthy `wait_connect` | Injection is gated on one future `connect_allowed`; no timeout or fallback exists. If that event already happened, the source provides no replay and plugin injection remains pending. | **V** `mineflayer@4.39.0:lib/loader.js:L115-L117`; `mineflayer@4.39.0:lib/plugin_loader.js:L6-L13,L22-L26`; **I** already-emitted events cannot be observed by the later listener. |
| Supplied already-connected client in `states.PLAY` (`'play'`), falsy `wait_connect` | There is **no state check** and no special PLAY path: registry setup is synchronous and injection is scheduled. `bot` is returned before plugin injection. Previously emitted `connect`, configuration `registry_data`, PLAY `login`, and other packets are not replayed by Mineflayer; future `error`/`end` are forwarded, while past ones are lost to these new listeners. | **V** `mineflayer@4.39.0:lib/loader.js:L91-L118,L129-L137`; `minecraft-protocol@1.68.0:src/states.js:L3-L9`; **I** missed-event consequences follow directly from listener attachment timing. |
| Any client event in the setup→timer window | Loader `connect`/`error`/`end` forwarders are attached before `next()` schedules the timer, but internal packet listeners do not exist until `inject_allowed`. Thus a later `connect` can be forwarded before plugin injection, and packets emitted before the timer can be missed even if `createBot` itself was called before PLAY. | **V** `mineflayer@4.39.0:lib/loader.js:L104-L118,L134-L136`; `mineflayer@4.39.0:lib/plugin_loader.js:L8-L13,L39-L43`; **I** event outcome depends on emission timing. |
| Normal NMP 1.20.2+ login | On login success NMP writes `login_acknowledged`, enters CONFIGURATION, sends settings, and registers configuration responses. On `finish_configuration`, it writes the acknowledgement, sets PLAY, then invokes ready setup. Mineflayer does not gate `inject_allowed` on either transition. | **V** `minecraft-protocol@1.68.0:src/client/play.js:L32-L47,L49-L86,L89-L111`; `mineflayer@4.39.0:lib/loader.js:L115-L135` |

For default auto-versioning, TCP connect and the independent version ping do not have a source-guaranteed completion order. If TCP connects while `wait_connect` is still true, `setProtocol` adds its `connect_allowed` listener then; the later permission emission can therefore run Mineflayer's already-registered `next()` and NMP's handshake continuation before the injection timer. If ping finishes first, `wait_connect` is cleared before TCP connect and `setProtocol` proceeds directly from that later connect. **V** `minecraft-protocol@1.68.0:src/createClient.js:L57-L75`; `minecraft-protocol@1.68.0:src/client/setProtocol.js:L5-L27`; `minecraft-protocol@1.68.0:src/client/autoVersion.js:L8-L13,L38-L54`; `minecraft-protocol@1.68.0:src/client.js:L180-L187`; `mineflayer@4.39.0:lib/loader.js:L106-L116,L134-L136`. The resulting network-versus-injection ordering is consequently timing-dependent (**I**), not a promise that `inject_allowed` always precedes `connect` or handshake writes.

**No connect/login/end waiting (V):** the only waits in `createBot` are the conditional `connect_allowed` gate and the explicit zero-delay injection timer; `connect`, `error`, and `end` are merely forwarded (`mineflayer@4.39.0:lib/loader.js:L104-L137`). In particular, `inject_allowed` means “registry/version may now be initialized,” **not** “PLAY/login/spawn is ready” (**I**, based on the same control flow).

## 2. Registry initialization and 1.20.2+ dynamic data

### 2.1 What is static, what is hydrated, and when

| Concern | Verified behavior | Evidence |
|---|---|---|
| Base registry | `prismarine-registry(version)` loads `minecraft-data`, shallow-copies its static data object, adds the PC registry methods, and returns the combined object. This happens in Mineflayer's `next()` before `inject_allowed` is scheduled. | **V** `prismarine-registry@1.12.0:lib/index.js:L1-L18`; `prismarine-registry@1.12.0:lib/loader.js:L1-L4`; `mineflayer@4.39.0:lib/loader.js:L117-L134` |
| Plugin availability | The `game` plugin body therefore sees `bot.registry` already constructed. It registers the brand channel, then listeners for `registry_data`, `login`, `respawn`, and other packets. | **V** `mineflayer@4.39.0:lib/loader.js:L117-L134`; `mineflayer@4.39.0:lib/plugin_loader.js:L39-L43`; `mineflayer@4.39.0:lib/plugins/game.js:L20-L28,L90-L100,L118-L147` |
| CONFIGURATION `registry_data` | The `game` listener calls `bot.registry.loadDimensionCodec(packet.codec \|\| packet)` for every such packet. NMP deserializes and emits named packet events as they arrive, independently of PLAY state. | **V** `mineflayer@4.39.0:lib/plugins/game.js:L95-L98`; `minecraft-protocol@1.68.0:src/client.js:L83-L92,L113-L116` |
| 1.20.2 wire/schema boundary | The installed 1.20.2 schema places clientbound `registry_data` and `tags` in `configuration.toClient`; `registry_data` has a single anonymous-NBT `codec`, while `tags` is an array keyed by `tagType`. The same schema maps the event names `registry_data` and `tags`. | **V** `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1741-L1743,L1788-L1796,L1836-L1862,L1872-L1902` |
| 1.20.5 wire/schema boundary | The installed 1.20.5 schema instead defines `registry_data` as `id` plus an array of `{key, optional anonymous-NBT value}` entries; `tags` remains a separate CONFIGURATION packet. | **V** `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L3221-L3223,L3272-L3305,L3321-L3347,L3357-L3398` |
| Version split / PLAY transition | `hasConfigurationState` starts at 1.20.2 and `segmentedRegistryCodecData` at 1.20.5 in this data snapshot. NMP changes to PLAY only in its `finish_configuration` handler, after writing the finish acknowledgement. Thus packets actually received before that finish event are processed in CONFIGURATION; source does not guarantee that every server/proxy sends them in the recommended order. | **V** `minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L579-L585,L970-L976`; `minecraft-protocol@1.68.0:src/client/play.js:L49-L86`; **E** capture per-server ordering. |
| Pre-1.20.5 codec shape | Without `segmentedRegistryCodecData`, `loadDimensionCodec` NBT-simplifies the codec and dispatches each contained registry by name. It handles only `chat_type`, `dimension_type`, and `worldgen/biome`; unknown registry keys have no handler. | **V** `prismarine-registry@1.12.0:lib/pc/index.js:L9-L78` |
| 1.20.5+ segmented shape | With `segmentedRegistryCodecData`, entries are mapped to sequential numeric IDs, NBT values simplified, and only the packet's `codec.id` selects one of those same three handlers. IDs are the entry array indexes, not separately supplied network IDs. | **V** `prismarine-registry@1.12.0:lib/pc/index.js:L9-L78` |
| Dynamic dimension data | Handling `dimension_type` replaces `dimensionsById`, `dimensionsByName`, and `dimensionsArray`, retaining stripped names, `min_y` as `minY`, and `height`. | **V** `prismarine-registry@1.12.0:lib/pc/index.js:L32-L47` |
| Dynamic biome data | Handling `worldgen/biome` replaces biome arrays/maps, merges each network biome with its static-data schema, and marks dynamic dimension data present. | **V** `prismarine-registry@1.12.0:lib/pc/index.js:L49-L65`; `prismarine-registry@1.12.0:lib/pc/transforms.js:L4-L17` |
| Dynamic chat data | Handling `chat_type` rebuilds chat-format maps and adjusts IDs for `incrementedChatType`. | **V** `prismarine-registry@1.12.0:lib/pc/index.js:L11-L30` |
| Login/respawn codec fallback | `game` also calls `loadDimensionCodec(packet.dimensionCodec)` whenever login/respawn data contains that field. Login handling then resolves game dimension and world height through the registry for `dimensionDataInCodec` versions. | **V** `mineflayer@4.39.0:lib/plugins/game.js:L30-L88,L100-L121` |
| `tags` | Neither `game.js` nor `prismarine-registry/lib/pc/index.js` subscribes to or handles a `tags` packet. The PC codec loader has no tags handler. Thus Mineflayer core 4.39.0 does not hydrate dynamic tags through this path. | **V** `mineflayer@4.39.0:lib/plugins/game.js:L90-L148`; `prismarine-registry@1.12.0:lib/pc/index.js:L8-L79` |

### 2.2 Injection-after-PLAY hydration hazard

| Status | Finding |
|---|---|
| **V** | NMP emits each decoded packet synchronously through `client.emit(parsed.metadata.name, ...)`; there is no packet-history replay in that emission path (`minecraft-protocol@1.68.0:src/client.js:L83-L92,L113-L116`). Mineflayer's `registry_data` listener exists only after the `game` plugin is injected (`mineflayer@4.39.0:lib/plugin_loader.js:L39-L43`; `mineflayer@4.39.0:lib/plugins/game.js:L90-L100`). |
| **I** | Passing an already-PLAY client after its CONFIGURATION packets have been emitted means those packets cannot populate the new bot's registry through `game.js`. Static `minecraft-data` remains available, but server-supplied dimensions, biomes, and chat formats must be captured before injection or replayed explicitly. A later PLAY `login` is likewise not synthesized for plugins. |
| **E** | Test with a real 1.20.2, 1.20.4, and 1.20.5+ server whether any proxy/server retransmits registries or tags after a second listener is attached; source alone establishes no such replay. Record per-version packet shapes and ordering, especially multiple segmented registries and reconfiguration. |

## 3. Exhaustive `bot._client` contract (all of `mineflayer/lib`)

### 3.1 Coverage and member surface

The audit matched every literal `bot._client` occurrence under `lib`, including `loader.js`: **219 occurrences on 218 lines in 37 files**. The five internal plugins with no direct `_client` occurrence are `chest`, `craft`, `explosion`, `place_block`, and `ray_trace`; they can still consume other plugins that write through `_client` (their call sites are mapped in §4). The tables below cover every occurrence, not a representative subset.

NMP's concrete client is an `EventEmitter`; decoded packets are emitted by packet name, and its base `write` serializes `{name, params}` only when the serializer is writable. Channel methods and high-level `chat`, however, are installed by NMP's optional setup plugins rather than by the base `Client` constructor. **V** `minecraft-protocol@1.68.0:src/client.js:L16-L37,L83-L88,L240-L247`; `minecraft-protocol@1.68.0:src/createClient.js:L68-L76`; `minecraft-protocol@1.68.0:src/client/pluginChannels.js:L6-L18`; `minecraft-protocol@1.68.0:src/client/play.js:L89-L110`.

| Property / getter / method | Exact core consumers and required observable behavior | Evidence |
|---|---|---|
| `version` | Loader reads it to construct the registry and perform support checks. It must identify the actual negotiated protocol version before `next()` runs. | **V** `mineflayer@4.39.0:lib/loader.js:L115-L133`; `prismarine-registry@1.12.0:lib/index.js:L3-L8` |
| `wait_connect` | Loader branches on truthiness: falsy calls `next()` immediately; truthy defers it to `connect_allowed`. | **V** `mineflayer@4.39.0:lib/loader.js:L115-L117` |
| `username` | `entities` copies it to `bot.username` and `bot.entity.username` on client `login`. | **V** `mineflayer@4.39.0:lib/plugins/entities.js:L99-L113` |
| `state` (NMP getter) | `physics` suppresses ticks unless exactly `'play'`; `resource_pack` auto-accepts only when exactly `'configuration'`. NMP stores `protocolState` behind the getter. | **V** `mineflayer@4.39.0:lib/plugins/physics.js:L79-L90`; `mineflayer@4.39.0:lib/plugins/resource_pack.js:L17-L27,L43-L55`; `minecraft-protocol@1.68.0:src/client.js:L39-L41,L119-L147` |
| `end(reason)` | `bot.end(reason)` delegates here; `kick.quit` reaches the same delegate through `bot.end`. NMP ends its serializer or socket and stores the end reason. | **V** `mineflayer@4.39.0:lib/loader.js:L76-L78`; `mineflayer@4.39.0:lib/plugins/kick.js:L10-L13`; `minecraft-protocol@1.68.0:src/client.js:L195-L210` |
| `on(event, listener)` | Persistent packet/lifecycle/channel listeners throughout the loader and plugins; standard emitter registration semantics are assumed. | **V** `mineflayer@4.39.0:lib/loader.js:L106-L114`; complete packet consumers in §3.2. |
| `once(event, listener)` | One future `connect_allowed` gates loader initialization; one positive `update_health` can trigger the first `spawn`. | **V** `mineflayer@4.39.0:lib/loader.js:L115-L117`; `mineflayer@4.39.0:lib/plugins/health.js:L13-L22` |
| `addListener(event, listener)` + `removeListener(event, listener)` | `chat.tabComplete` passes the client to `onceWithCleanup`, which uses `addListener` and always removes with `removeListener` on settlement. Furnace, enchantment table, and villager also directly remove long-lived packet listeners. | **V** `mineflayer@4.39.0:lib/plugins/chat.js:L188-L206`; `mineflayer@4.39.0:lib/promise_utils.js:L48-L50,L69-L99`; `mineflayer@4.39.0:lib/plugins/furnace.js:L36-L39`; `mineflayer@4.39.0:lib/plugins/enchantment_table.js:L23-L26`; `mineflayer@4.39.0:lib/plugins/villager.js:L77-L89` |
| `emit(event, ...args)` | `entities` translates singular `destroy_entity` into a synthetic client-level `entity_destroy` event; all other consumers of that event therefore require normal synchronous emitter fan-out. | **V** `mineflayer@4.39.0:lib/plugins/entities.js:L39-L43`; `mineflayer@4.39.0:lib/plugins/entities.js:L292-L303`; `mineflayer@4.39.0:lib/plugins/blocks.js:L420-L426`; `mineflayer@4.39.0:lib/plugins/fishing.js:L40-L46` |
| `write(name, params)` | Every outbound packet in §3.3. No caller uses a return value. NMP silently returns when the serializer is not writable. | **V** call sites in §3.3; `minecraft-protocol@1.68.0:src/client.js:L240-L247` |
| `chat(message)` | `chat` uses it for ordinary messages and commands, including its queued-command path. It is not a base-constructor method: NMP assigns it only in ready setup. | **V** `mineflayer@4.39.0:lib/plugins/chat.js:L145-L162`; `minecraft-protocol@1.68.0:src/client/play.js:L89-L110` |
| `registerChannel(name, schema)` | Registers version-dependent brand/book/trade/anvil channel codecs; NMP stores the schema and arranges `custom_payload` decoding. | **V** `mineflayer@4.39.0:lib/plugins/game.js:L90-L98`; `mineflayer@4.39.0:lib/plugins/book.js:L9-L16`; `mineflayer@4.39.0:lib/plugins/villager.js:L10-L19,L61-L70`; `mineflayer@4.39.0:lib/plugins/anvil.js:L45-L49,L72-L76`; `minecraft-protocol@1.68.0:src/client/pluginChannels.js:L15-L35,L51-L66` |
| `writeChannel(name, params)` | Sends brand, legacy book edit/sign, legacy trade selection, and legacy anvil naming through typed custom payloads. | **V** `mineflayer@4.39.0:lib/plugins/game.js:L100-L116`; `mineflayer@4.39.0:lib/plugins/book.js:L9-L16`; `mineflayer@4.39.0:lib/plugins/villager.js:L10-L19`; `mineflayer@4.39.0:lib/plugins/anvil.js:L23-L28`; `minecraft-protocol@1.68.0:src/client/pluginChannels.js:L75-L81` |

**Core versus third-party boundary:** this is the complete *core-internal* literal contract. External plugins are arbitrary functions invoked as `plugin(bot, options)`, so their additional client requirements cannot be inferred from, or constrained by, this grep; they must be audited separately. **V** `mineflayer@4.39.0:lib/plugin_loader.js:L15-L26,L39-L42`; `mineflayer@4.39.0:lib/loader.js:L98-L102`. In particular, absence of `setSocket`, `setCompressionThreshold`, `unregisterChannel`, `writeRaw`, or `connect` above is evidence only that Mineflayer core does not access them through `bot._client`, not that third-party code or NMP itself does not need them (**V** for their NMP definitions: `minecraft-protocol@1.68.0:src/client.js:L157-L210,L224-L267`; `minecraft-protocol@1.68.0:src/client/pluginChannels.js:L15-L17,L37-L49`).

### 3.2 Every inbound/client-event consumer

“Dynamic” below means the event string is computed at runtime, not that registration is optional for a compatible implementation. All rows are **V** at the cited source.

| Consumer | Client events listened for | Exact evidence |
|---|---|---|
| `loader` | `connect`, `error`, `end` → same-named bot events; `connect_allowed` → registry/injection gate | `mineflayer@4.39.0:lib/loader.js:L106-L118` |
| `game` | `registry_data`, `login`, `respawn`, `game_state_change`, `difficulty`, dynamic `brandChannel` (`MC\|Brand` or `minecraft:brand`), `ping` | `mineflayer@4.39.0:lib/plugins/game.js:L20-L28,L90-L100,L118-L147` |
| `entities` | `destroy_entity`, `login`, `entity_equipment`, `bed`, `animation`, `collect`, `named_entity_spawn`, `spawn_entity`, `spawn_entity_experience_orb`, `spawn_entity_living`, `entity_velocity`, `entity_destroy`, `rel_entity_move`, `entity_look`, `entity_move_look`, `entity_teleport`, `sync_entity_position`, `entity_head_rotation`, `entity_status`, `damage_event`, `attach_entity` (**two distinct listeners**), `entity_metadata`, `entity_effect`, `remove_entity_effect`, `update_attributes`, `entity_update_attributes`, `spawn_entity_weather`, `player_info`, `player_remove`, `set_passengers`, `entityGone` | `mineflayer@4.39.0:lib/plugins/entities.js:L39-L43,L99-L150,L215-L305,L305-L398,L453-L463,L551-L602,L735-L751,L751-L822` |
| `blocks` | `unload_chunk`, `update_light`, `chunk_batch_start`, `chunk_batch_finished`, `map_chunk`, `map_chunk_bulk`, `multi_block_change`, `block_change`, `explosion`, `spawn_entity_painting`, `entity_destroy`, `update_sign`, `open_sign_entity`, `tile_entity_data`, `login`, `respawn` | `mineflayer@4.39.0:lib/plugins/blocks.js:L242-L275,L284-L335,L337-L469,L549-L580` |
| `inventory` | Conditionally `window_items` + `set_slot` for state-ID tracking; `entity_status`, `set_cooldown`, `transaction`, `held_item_slot`, `open_window`, `open_horse_window`, `close_window`, `respawn` (**two listeners**), `login`, `set_slot`, `set_player_inventory`, `window_items` | `mineflayer@4.39.0:lib/plugins/inventory.js:L34-L38,L74-L102,L707-L715,L738-L799,L800-L851` |
| `physics` | `explosion`, `player_rotation`, `position`, and conditionally `start_configuration` | `mineflayer@4.39.0:lib/plugins/physics.js:L314-L329,L367-L454,L492-L498` |
| `resource_pack` | `add_resource_pack`, `remove_resource_pack`, `resource_pack_send` | `mineflayer@4.39.0:lib/plugins/resource_pack.js:L17-L55` |
| `chat` | `playerChat`, `systemChat`; transient `tab_complete` through `onceWithCleanup` | `mineflayer@4.39.0:lib/plugins/chat.js:L111-L143,L188-L206`; `mineflayer@4.39.0:lib/promise_utils.js:L48-L50,L69-L99` |
| `health` | `respawn`; one-shot and persistent `update_health` | `mineflayer@4.39.0:lib/plugins/health.js:L3-L40` |
| `title` | Feature-selected legacy `title`, or modern `set_title_text`, `set_title_subtitle`, `set_title_time`, `clear_titles` | `mineflayer@4.39.0:lib/plugins/title.js:L12-L36` |
| `blocks`-adjacent actions | `block_action`, `block_break_animation` (`block_actions`) | `mineflayer@4.39.0:lib/plugins/block_actions.js:L58-L113` |
| `fishing` | `spawn_entity`, `world_particles`, `entity_destroy` | `mineflayer@4.39.0:lib/plugins/fishing.js:L18-L46` |
| `particle` | `world_particles` | `mineflayer@4.39.0:lib/plugins/particle.js:L3-L8` |
| `boss_bar` | `boss_bar`, `bossbar`, `boss_bar_update` (all aliases reach one handler) | `mineflayer@4.39.0:lib/plugins/boss_bar.js:L53-L63` |
| `breath` | `entity_metadata` only when entity-metadata keys are unavailable | `mineflayer@4.39.0:lib/plugins/breath.js:L3-L19` |
| `team` | Feature-selected `scoreboard_team` or `teams` | `mineflayer@4.39.0:lib/plugins/team.js:L82-L90` |
| `scoreboard` | `scoreboard_objective`, `scoreboard_score`, `scoreboard_display_objective` | `mineflayer@4.39.0:lib/plugins/scoreboard.js:L7-L75` |
| `settings` | `login` | `mineflayer@4.39.0:lib/plugins/settings.js:L95-L99` |
| `bed` | `game_state_change` | `mineflayer@4.39.0:lib/plugins/bed.js:L169-L174` |
| `rain` | `game_state_change` | `mineflayer@4.39.0:lib/plugins/rain.js:L14-L30` |
| `sound` | `named_sound_effect`, `sound_effect` | `mineflayer@4.39.0:lib/plugins/sound.js:L5-L48` |
| `time` | `update_time` | `mineflayer@4.39.0:lib/plugins/time.js:L16-L44` |
| `experience` | `experience` | `mineflayer@4.39.0:lib/plugins/experience.js:L3-L14` |
| `spawn_point` | `spawn_position` | `mineflayer@4.39.0:lib/plugins/spawn_point.js:L5-L11` |
| `tablist` | `playerlist_header` | `mineflayer@4.39.0:lib/plugins/tablist.js:L15-L30` |
| `kick` | `kick_disconnect`, `disconnect` | `mineflayer@4.39.0:lib/plugins/kick.js:L3-L9` |
| `furnace` | `craft_progress_bar`, removed when the furnace window closes | `mineflayer@4.39.0:lib/plugins/furnace.js:L36-L39` |
| `enchantment_table` | `craft_progress_bar`, removed when the enchantment window closes | `mineflayer@4.39.0:lib/plugins/enchantment_table.js:L23-L26` |
| `villager` | Dynamic `tradeListPacket`: `MC\|TrList`, `minecraft:trader_list`, or `trade_list`; removed when the villager window closes | `mineflayer@4.39.0:lib/plugins/villager.js:L61-L70,L72-L89` |

No other internal source file contains a literal client-event registration. Plugin event names are NMP decoder-level names, not necessarily identical wire packet names across all supported versions; NMP's decoder emits `parsed.metadata.name` and supplies `parsed.data.params` (**V** `minecraft-protocol@1.68.0:src/client.js:L83-L92`). A virtual client must therefore emit the **version-normalized decoded shapes expected by these handlers**, not merely similarly named raw frames (**I** from the consumers above and decoder boundary).

### 3.3 Every outbound write/channel/chat consumer

| Consumer | Outbound operation(s) and exact call sites |
|---|---|
| `game` | `writeChannel(brandChannel, options.brand)` after `login`; `write('client_command')` on win-game creative; `write('pong')` in response to `ping` — `mineflayer@4.39.0:lib/plugins/game.js:L100-L116,L124-L127,L142-L147` |
| `entities` | `arm_animation`; `player_input` or `steer_vehicle` for vehicle movement/dismount; `attack`; two `use_entity` branches — `mineflayer@4.39.0:lib/plugins/entities.js:L831-L836,L863-L899,L905-L928` |
| `blocks` | `chunk_batch_received`; `update_sign` — `mineflayer@4.39.0:lib/plugins/blocks.js:L284-L300,L471-L507` |
| `inventory` | `block_place`, `use_item`, `block_dig` for item use; four version branches of `block_place` and two `use_entity` branches for activation; `close_window`; two `transaction` branches; four version/purpose branches of `window_click` — `mineflayer@4.39.0:lib/plugins/inventory.js:L120-L158,L195-L272,L433-L443,L509-L555,L628-L658,L856-L868` |
| `physics` | `position`, `look`, `position_look`, `flying`; three `entity_action` paths (elytra/sprint/legacy sneak), `player_input` for new sneak, `teleport_confirm` — `mineflayer@4.39.0:lib/plugins/physics.js:L103-L140,L194-L202,L221-L278,L422-L424` |
| `resource_pack` | Eight `resource_pack_receive` call sites covering hash/UUID/legacy accept, successfully loaded, and denial — `mineflayer@4.39.0:lib/plugins/resource_pack.js:L57-L95` |
| `digging` | Three `block_dig` phases: start, finish, cancel — `mineflayer@4.39.0:lib/plugins/digging.js:L125-L159,L165-L190` |
| `generic_place` | Four feature-selected `block_place` schema branches — `mineflayer@4.39.0:lib/plugins/generic_place.js:L46-L86` |
| `place_entity` | Boat-specific `use_item` or `block_place` — `mineflayer@4.39.0:lib/plugins/place_entity.js:L35-L51` |
| `health` | `player_loaded` when supported; `client_command` for respawn — `mineflayer@4.39.0:lib/plugins/health.js:L11-L16,L42-L47` |
| `bed` | `entity_action` to wake — `mineflayer@4.39.0:lib/plugins/bed.js:L67-L76` |
| `book` | Legacy `writeChannel(MC\|BSign/MC\|BEdit)` or modern `edit_book` (two schema branches) — `mineflayer@4.39.0:lib/plugins/book.js:L9-L35` |
| `anvil` | Legacy `writeChannel(MC\|ItemName)` or modern `name_item` — `mineflayer@4.39.0:lib/plugins/anvil.js:L23-L28` |
| `villager` | Legacy `writeChannel(MC\|TrSel)` or modern `select_trade` — `mineflayer@4.39.0:lib/plugins/villager.js:L10-L20` |
| `command_block` | Legacy `custom_payload` or modern `update_command_block` — `mineflayer@4.39.0:lib/plugins/command_block.js:L24-L27,L105-L124` |
| `creative` | `set_creative_slot` — `mineflayer@4.39.0:lib/plugins/creative.js:L23-L40` |
| `enchantment_table` | `enchant_item` — `mineflayer@4.39.0:lib/plugins/enchantment_table.js:L74-L83` |
| `settings` | `settings` — `mineflayer@4.39.0:lib/plugins/settings.js:L23-L67,L95-L99` |
| `simple_inventory` | `held_item_slot` — `mineflayer@4.39.0:lib/plugins/simple_inventory.js:L51-L60` |
| `chat` | `tab_complete`; high-level `chat(message)` in both direct and queued paths — `mineflayer@4.39.0:lib/plugins/chat.js:L145-L162,L188-L206` |

## 4. Internal plugins: exact order, imports, and dependency graph

### 4.1 Enumeration and import timing

`lib/loader.js` constructs the `plugins` object with 41 literal `require(...)` calls **when the loader module itself is evaluated**. The numeric order below is both that literal key order and the default injection order, because selection uses `Object.keys(plugins)` without sorting and `loadPlugins` iterates the resulting array. **V** `mineflayer@4.39.0:lib/loader.js:L1-L46,L91-L102`; `mineflayer@4.39.0:lib/plugin_loader.js:L29-L43`.

“Eager” means imported while `lib/loader.js` is being required, even if the plugin is later disabled. “Inject” means imported only if that plugin body is selected and `inject_allowed` fires. Node built-ins and small local promise/conversion helpers are omitted only where they do not affect the heavy-import decision; every Prismarine/package import is shown.

| # | Internal key | Eager package imports | Injection-time/lazy package imports and evidence |
|---:|---|---|---|
| 1 | `bed` | `vec3` | None — `mineflayer@4.39.0:lib/plugins/bed.js:L1-L7` |
| 2 | `title` | None | None — `mineflayer@4.39.0:lib/plugins/title.js:L1-L3` |
| 3 | `block_actions` | `vec3` | None — `mineflayer@4.39.0:lib/plugins/block_actions.js:L1-L4` |
| 4 | `blocks` | `vec3`, **`prismarine-world`.iterators (`OctahedronIterator`)**, local `Painting` | **`prismarine-block`, `prismarine-chunk`, `prismarine-world`** constructed from `bot.registry` — `mineflayer@4.39.0:lib/plugins/blocks.js:L1-L6,L23-L26` |
| 5 | `book` | None beyond Node/local helpers | `prismarine-item` — `mineflayer@4.39.0:lib/plugins/book.js:L1-L7` |
| 6 | `boss_bar` | None | Local `BossBar` from registry — `mineflayer@4.39.0:lib/plugins/boss_bar.js:L1-L5` |
| 7 | `breath` | None | None — `mineflayer@4.39.0:lib/plugins/breath.js:L1-L9` |
| 8 | `chat` | None beyond local promise helper | `prismarine-chat` — `mineflayer@4.39.0:lib/plugins/chat.js:L1-L12` |
| 9 | `chest` | `vec3` | None — `mineflayer@4.39.0:lib/plugins/chest.js:L1-L5` |
| 10 | `command_block` | **`protodef` (`ProtoDef`)** | None — `mineflayer@4.39.0:lib/plugins/command_block.js:L1-L6` |
| 11 | `craft` | None beyond Node/local helpers | `prismarine-item`, **`prismarine-recipe`** — `mineflayer@4.39.0:lib/plugins/craft.js:L1-L8` |
| 12 | `creative` | `vec3` | `prismarine-item` — `mineflayer@4.39.0:lib/plugins/creative.js:L1-L9` |
| 13 | `digging` | `vec3`, **`prismarine-world`.iterators (`BlockFace`)** | None — `mineflayer@4.39.0:lib/plugins/digging.js:L1-L8` |
| 14 | `enchantment_table` | None beyond Node/local helpers | None — `mineflayer@4.39.0:lib/plugins/enchantment_table.js:L1-L6` |
| 15 | `entities` | `vec3`, **`mojangson`**, local conversions | **`prismarine-entity`**, `prismarine-item`, `prismarine-chat` — `mineflayer@4.39.0:lib/plugins/entities.js:L1-L3,L33-L37` |
| 16 | `experience` | None | None — `mineflayer@4.39.0:lib/plugins/experience.js:L1-L4` |
| 17 | `explosion` | `vec3` | None — `mineflayer@4.39.0:lib/plugins/explosion.js:L1-L4` |
| 18 | `fishing` | `vec3` | None beyond local task helper — `mineflayer@4.39.0:lib/plugins/fishing.js:L1-L6` |
| 19 | `furnace` | None beyond Node `assert` | None — `mineflayer@4.39.0:lib/plugins/furnace.js:L1-L5` |
| 20 | `game` | **`prismarine-nbt`** | None — `mineflayer@4.39.0:lib/plugins/game.js:L1-L2,L20-L21` |
| 21 | `health` | None | None — `mineflayer@4.39.0:lib/plugins/health.js:L1-L4` |
| 22 | `inventory` | `vec3`, local conversion/promise helpers | `prismarine-item`, **`prismarine-windows`** — `mineflayer@4.39.0:lib/plugins/inventory.js:L1-L4,L25-L28` |
| 23 | `kick` | None | None — `mineflayer@4.39.0:lib/plugins/kick.js:L1-L4` |
| 24 | `physics` | `vec3`, **`prismarine-physics` (`Physics`, `PlayerState`)**, local math/conversions/tasks | `minecraft-data` only inside `elytraFly`; `Physics(bot.registry, world)` is constructed at injection — `mineflayer@4.39.0:lib/plugins/physics.js:L1-L8,L17-L23,L221-L240` |
| 25 | `place_block` | None beyond local promise helper | None — `mineflayer@4.39.0:lib/plugins/place_block.js:L1-L5` |
| 26 | `rain` | None | None — `mineflayer@4.39.0:lib/plugins/rain.js:L1-L5` |
| 27 | `ray_trace` | `vec3`, **`prismarine-world`.iterators (`RaycastIterator`)** | None — `mineflayer@4.39.0:lib/plugins/ray_trace.js:L1-L4` |
| 28 | `resource_pack` | **`uuid-1345`** | None — `mineflayer@4.39.0:lib/plugins/resource_pack.js:L1-L5` |
| 29 | `scoreboard` | None | Local `ScoreBoard(bot)` — `mineflayer@4.39.0:lib/plugins/scoreboard.js:L1-L5` |
| 30 | `team` | None | Local `Team(registry)` — `mineflayer@4.39.0:lib/plugins/team.js:L1-L8` |
| 31 | `settings` | None beyond Node `assert` | None — `mineflayer@4.39.0:lib/plugins/settings.js:L1-L5` |
| 32 | `simple_inventory` | None beyond Node `assert` | None — `mineflayer@4.39.0:lib/plugins/simple_inventory.js:L1-L8` |
| 33 | `sound` | `vec3` | None — `mineflayer@4.39.0:lib/plugins/sound.js:L1-L5` |
| 34 | `spawn_point` | `vec3` | None — `mineflayer@4.39.0:lib/plugins/spawn_point.js:L1-L5` |
| 35 | `tablist` | None | `prismarine-chat` — `mineflayer@4.39.0:lib/plugins/tablist.js:L1-L8` |
| 36 | `time` | None | None — `mineflayer@4.39.0:lib/plugins/time.js:L1-L4` |
| 37 | `villager` | None beyond Node/local helpers | `prismarine-item` — `mineflayer@4.39.0:lib/plugins/villager.js:L1-L8` |
| 38 | `anvil` | None beyond Node/local helpers | `prismarine-item` — `mineflayer@4.39.0:lib/plugins/anvil.js:L1-L8` |
| 39 | `place_entity` | None beyond Node `assert` | `prismarine-item` — `mineflayer@4.39.0:lib/plugins/place_entity.js:L1-L6` |
| 40 | `generic_place` | None beyond Node `assert` | `prismarine-item` — `mineflayer@4.39.0:lib/plugins/generic_place.js:L1-L5` |
| 41 | `particle` | None | Local `Particle(registry)` — `mineflayer@4.39.0:lib/plugins/particle.js:L1-L5` |

The loader itself also eagerly imports `minecraft-protocol`, every plugin module, and `minecraft-data`; a non-null `options.client` bypasses only the later `mc.createClient(options)` call, not those module imports. **V** `mineflayer@4.39.0:lib/loader.js:L1-L50,L66-L77,L104-L105`; `mineflayer@4.39.0:index.js:L7`.

### 4.2 Provider definitions used across plugin boundaries

The graph distinguishes **construction-safe registration** from **runtime use**: in the default order, plugin bodies can register callbacks that mention later plugins, but those callbacks execute only on later packets/method calls. There is no topological dependency sort or missing-plugin check in the loader; it simply invokes the selected array in order. **V** `mineflayer@4.39.0:lib/plugin_loader.js:L29-L43`; examples of deferred cross-plugin callbacks are `mineflayer@4.39.0:lib/plugins/entities.js:L824-L835,L905-L928` and `mineflayer@4.39.0:lib/plugins/place_block.js:L11-L16`.

| Provider | Cross-plugin API/state made available | Exact definition evidence |
|---|---|---|
| `game` | `bot.game`; dynamic registry hydration; bot-level `login`/`game` signals | `mineflayer@4.39.0:lib/plugins/game.js:L30-L98,L100-L122` |
| `blocks` | `bot.world` (created/switched on login/respawn), `blockAt`, `findBlock(s)`, `canSeeBlock`, `_updateBlockState`, world/block update events | `mineflayer@4.39.0:lib/plugins/blocks.js:L523-L561,L582-L615` |
| `digging` | `lastDigTime`, `canDigBlock`, `digTime`, `dig`, `stopDigging` | `mineflayer@4.39.0:lib/plugins/digging.js:L14-L17,L220-L263` |
| `entities` | `players`, `entities`, UUID maps; `bot.entity`/`username` on client login; player/vehicle helpers; `swingArm`, `attack`, `mount`, `dismount`, `useOn`; entity lifecycle events | `mineflayer@4.39.0:lib/plugins/entities.js:L45-L113,L604-L606,L824-L835,L931-L933` |
| `experience` | `bot.experience` and `experience` event | `mineflayer@4.39.0:lib/plugins/experience.js:L3-L14` |
| `health` | `isAlive`, health/food state, `spawn`/`death`/`respawn` bot events, `bot.respawn` | `mineflayer@4.39.0:lib/plugins/health.js:L3-L48` |
| `inventory` | `inventory`, `currentWindow`, `quickBarSlot`, `heldItem` getter, activation/window/transfer helpers, `_setSlot`, `_syncWindow` | `mineflayer@4.39.0:lib/plugins/inventory.js:L47-L58,L777-L783,L856-L910` |
| `physics` | `physics`, control-state API, `look`/`lookAt`, movement/physics events | `mineflayer@4.39.0:lib/plugins/physics.js:L79-L90,L103-L140,L207-L208,L247-L304,L331-L365` |
| `rain` | `isRaining`, `rainState`, `thunderState` | `mineflayer@4.39.0:lib/plugins/rain.js:L4-L29` |
| `ray_trace` | `blockAtCursor`, `blockAtEntityCursor`, `blockInSight`, `entityAtCursor` | `mineflayer@4.39.0:lib/plugins/ray_trace.js:L13-L65` |
| `simple_inventory` | `QUICK_BAR_START`, quick-bar/equipment/toss helpers | `mineflayer@4.39.0:lib/plugins/simple_inventory.js:L51-L60,L128-L156` |
| `time` | `bot.time`, advanced by `update_time` and `physicsTick` | `mineflayer@4.39.0:lib/plugins/time.js:L3-L52` |
| `generic_place` | `_genericPlace` | `mineflayer@4.39.0:lib/plugins/generic_place.js:L12-L90` |

### 4.3 Exhaustive consumer → provider adjacency list

This is the inter-plugin dependency graph; arrows below point from a consumer to the internal providers whose state/functions/events it uses. “Conditional” means only the named operation/packet path needs that edge, so selective loading can be valid when that operation is excluded. Loader-provided `registry`, `supportFeature`, `version`, `_client`, and EventEmitter methods are not internal-plugin edges and are therefore not repeated.

| Consumer | Required internal providers (conditional edges identified) | Direct consumer evidence |
|---|---|---|
| `bed` | `blocks` (`blockAt`), `digging` (`canDigBlock`), `entities` (`entity`, `entities`, `entitySleep/Wake`), `game` (`gameMode`), `inventory` (`activateBlock`), `rain` (`isRaining`, `thunderState`), `time` (`timeOfDay`) | `mineflayer@4.39.0:lib/plugins/bed.js:L67-L88,L96-L152,L169-L188` |
| `block_actions` | `blocks` (`blockAt`); `entities` (`entities`, only break-progress attribution) | `mineflayer@4.39.0:lib/plugins/block_actions.js:L37-L60,L76-L103` |
| `blocks` | `game` (`minY`, `height`, `dimension`, on chunk/light paths); `entities` (`entity`, only chunk waiting/default search point/line of sight) | `mineflayer@4.39.0:lib/plugins/blocks.js:L40-L82,L156-L180,L215-L239,L263-L318` |
| `book` | `inventory` (`inventory`, `moveSlotItem`, `_syncWindow`); `simple_inventory` (`setQuickBarSlot`) | `mineflayer@4.39.0:lib/plugins/book.js:L37-L68,L76-L105` |
| `breath` | `entities` (`entity`; legacy metadata path only) | `mineflayer@4.39.0:lib/plugins/breath.js:L3-L18` |
| `chat` | `ray_trace` (`blockAtCursor`, only `tabComplete` with default `sendBlockInSight=true`) | `mineflayer@4.39.0:lib/plugins/chat.js:L188-L206` |
| `chest` | `inventory` (`openBlock`, `openEntity`) | `mineflayer@4.39.0:lib/plugins/chest.js:L14-L32` |
| `command_block` | `entities` (`player.gamemode`), `blocks` (`blockAt`) | `mineflayer@4.39.0:lib/plugins/command_block.js:L6-L12` |
| `craft` | `inventory` (`inventory`, `activateBlock`, `_syncWindow`, click/put-away/close helpers) | `mineflayer@4.39.0:lib/plugins/craft.js:L11-L52,L91-L167,L227-L245` |
| `creative` | `inventory` (`inventory`, `_setSlot` on no-ack versions); `entities` (`entity`, flight); `physics` (`physics`, `move`, flight) | `mineflayer@4.39.0:lib/plugins/creative.js:L12-L69,L72-L109` |
| `digging` | `blocks` (`blockAt`, `_updateBlockState`, world/block updates); `entities` (`entity`, `swingArm`); `game` (`gameMode`); `inventory` (`heldItem`, `inventory`); `physics` (`lookAt`); `simple_inventory` (`getEquipmentDestSlot`); `health` (`death`, cancellation path) | `mineflayer@4.39.0:lib/plugins/digging.js:L18-L47,L125-L218,L220-L262` |
| `enchantment_table` | `inventory` (`openBlock`, `putAway`, `moveSlotItem`) | `mineflayer@4.39.0:lib/plugins/enchantment_table.js:L7-L28,L74-L102` |
| `entities` | `physics` (`getControlState`, only `useEntity`/attack/interact path); `health` (`spawn`, re-emits `entitySpawn(bot.entity)`) | `mineflayer@4.39.0:lib/plugins/entities.js:L604-L606,L838-L856,L905-L928` |
| `explosion` | `blocks` (`world.raycast`); `game` (`difficulty`, only adjusted player damage) | `mineflayer@4.39.0:lib/plugins/explosion.js:L58-L74,L80-L91` |
| `fishing` | `entities` (`entities`); `inventory` (`activateItem`) | `mineflayer@4.39.0:lib/plugins/fishing.js:L15-L46,L48-L60` |
| `furnace` | `inventory` (`openBlock`, `putAway`, `transfer`) | `mineflayer@4.39.0:lib/plugins/furnace.js:L15-L41,L75-L120` |
| `inventory` | `entities` (`entity`, `swingArm`); `game` (`gameMode`, consume); `health` (`food`, consume; `spawn`, equipment-getter installation); `physics` (`lookAt`, activation); `digging` (`lastDigTime`, optional click-delay guard); `simple_inventory` (`QUICK_BAR_START`, `setQuickBarSlot`) | `mineflayer@4.39.0:lib/plugins/inventory.js:L49-L79,L104-L158,L195-L263,L572-L580,L707-L715,L894-L910` |
| `physics` | `blocks` (`blockAt`, simulation world); `entities` (`entity`, `mount`); `health` (`isAlive`, movement gating; `death`/`respawn`); `game` (`login`, timer startup; `gameMode`, explosion knockback); `inventory` + `simple_inventory` (`inventory`, `getEquipmentDestSlot`, elytra only) | `mineflayer@4.39.0:lib/plugins/physics.js:L17-L23,L79-L90,L150-L177,L221-L240,L314-L329,L478-L499` |
| `place_block` | `blocks` (`blockAt`, block-update events); `generic_place` (`_genericPlace`); indirectly `inventory` through generic placement and `heldItem` result text | `mineflayer@4.39.0:lib/plugins/place_block.js:L11-L52`; `mineflayer@4.39.0:lib/plugins/generic_place.js:L12-L21` |
| `place_entity` | `generic_place` (`_genericPlace`); `inventory` (`heldItem`); `entities` (`entitySpawn`) | `mineflayer@4.39.0:lib/plugins/place_entity.js:L14-L35,L54-L57,L89-L108` |
| `ray_trace` | `blocks` (`world.raycast`); `entities` (`entity`, `entities`, `username`) | `mineflayer@4.39.0:lib/plugins/ray_trace.js:L13-L30,L35-L65` |
| `simple_inventory` | `inventory` (`inventory`, `currentWindow`, `heldItem`, click/transfer/update helpers) | `mineflayer@4.39.0:lib/plugins/simple_inventory.js:L22-L49,L51-L85,L88-L152` |
| `time` | `game` (`dimension`, multi-clock packet path); `physics` (`physicsTick`, fractional-clock advancement) | `mineflayer@4.39.0:lib/plugins/time.js:L16-L52` |
| `villager` | `inventory` (`openEntity`, `clickWindow`, `putAway`, `transfer`) | `mineflayer@4.39.0:lib/plugins/villager.js:L72-L96,L151-L205,L229-L244` |
| `anvil` | `inventory` (`openBlock`, `putAway`, `transfer`); `game` (`gameMode`); `experience` (`experience`, non-creative cost/wait paths) | `mineflayer@4.39.0:lib/plugins/anvil.js:L12-L16,L45-L69,L72-L105` |
| `generic_place` | `inventory` (`inventory`, `heldItem`); `entities` (`swingArm`, optional); `physics` (`lookAt`, unless looking is ignored) | `mineflayer@4.39.0:lib/plugins/generic_place.js:L12-L44,L46-L90` |
| `title`, `boss_bar`, `experience`, `game`, `health`, `kick`, `particle`, `rain`, `resource_pack`, `scoreboard`, `settings`, `sound`, `spawn_point`, `tablist`, `team` | **No provider edge to another internal plugin** in their installed source. They still require loader/client/registry services as applicable. | `mineflayer@4.39.0:lib/plugins/title.js:L2-L37`; `mineflayer@4.39.0:lib/plugins/boss_bar.js:L3-L63`; `mineflayer@4.39.0:lib/plugins/experience.js:L3-L15`; `mineflayer@4.39.0:lib/plugins/game.js:L20-L148`; `mineflayer@4.39.0:lib/plugins/health.js:L3-L48`; `mineflayer@4.39.0:lib/plugins/kick.js:L3-L14`; `mineflayer@4.39.0:lib/plugins/particle.js:L3-L9`; `mineflayer@4.39.0:lib/plugins/rain.js:L4-L30`; `mineflayer@4.39.0:lib/plugins/resource_pack.js:L5-L100`; `mineflayer@4.39.0:lib/plugins/scoreboard.js:L3-L75`; `mineflayer@4.39.0:lib/plugins/settings.js:L23-L100`; `mineflayer@4.39.0:lib/plugins/sound.js:L5-L48`; `mineflayer@4.39.0:lib/plugins/spawn_point.js:L5-L12`; `mineflayer@4.39.0:lib/plugins/tablist.js:L7-L31`; `mineflayer@4.39.0:lib/plugins/team.js:L6-L90` |

Important runtime cycles and late bindings are therefore explicit rather than resolved by the loader:

```text
entities ──useEntity/getControlState──> physics
physics  ──entity/tick/movement───────> entities

inventory ──QUICK_BAR_START/setQuickBarSlot──> simple_inventory
simple_inventory ──inventory/click/transfer──> inventory

inventory ──lastDigTime (optional delay)──> digging
digging   ──heldItem/inventory─────────────> inventory

place_block/place_entity ──_genericPlace──> generic_place
(generic_place is injected after both consumers; their method calls are deferred.)
```

**V** for the first three cycles: `mineflayer@4.39.0:lib/plugins/entities.js:L905-L928`, `mineflayer@4.39.0:lib/plugins/physics.js:L79-L90`, `mineflayer@4.39.0:lib/plugins/inventory.js:L54-L57,L712-L715`, `mineflayer@4.39.0:lib/plugins/simple_inventory.js:L51-L60,L146-L156`, `mineflayer@4.39.0:lib/plugins/inventory.js:L572-L580`, and `mineflayer@4.39.0:lib/plugins/digging.js:L228-L245`. **V** for late generic placement: `mineflayer@4.39.0:lib/loader.js:L42-L45`; `mineflayer@4.39.0:lib/plugins/place_block.js:L11-L16`; `mineflayer@4.39.0:lib/plugins/place_entity.js:L14-L35`; `mineflayer@4.39.0:lib/plugins/generic_place.js:L90-L91`.

### 4.4 Selection semantics and tier assessment

| Option form | Exact result | Evidence |
|---|---|---|
| Default / `loadInternalPlugins:true` | Every internal key is selected unless its `options.plugins[key]` is `false` or a replacement function; external function plugins follow all selected internals. | **V** `mineflayer@4.39.0:lib/loader.js:L69-L72,L91-L102` |
| `loadInternalPlugins:false`, `plugins:{}` | No internal plugin bodies are queued. Registry construction, version validation, client forwarding, and `inject_allowed` still occur; the plugin loader itself remains installed. | **V** `mineflayer@4.39.0:lib/loader.js:L69-L77,L91-L102,L115-L135`; `mineflayer@4.39.0:lib/plugin_loader.js:L5-L13,L39-L52` |
| `loadInternalPlugins:false`, `plugins:{ game:true, entities:true, ... }` | Only truthy non-function internal entries are selected, in the original loader order, followed by external function plugins. This is the precise selective-plugin mechanism. | **V** `mineflayer@4.39.0:lib/loader.js:L4-L46,L92-L102` |
| `plugins:{ entities:false }` | Disables that internal plugin even when global internal loading is true. | **V** `mineflayer@4.39.0:lib/loader.js:L92-L97` |
| `plugins:{ entities: replacementFn }` | Suppresses the built-in at its original key and appends `replacementFn` to the external segment; it does **not** run at the built-in's original position. | **V** `mineflayer@4.39.0:lib/loader.js:L92-L102` |

For an explicit integration-tier vocabulary, **Tier 0** = no Mineflayer import, **Tier 1** = `createBot` with zero internal bodies, **Tier 1.5** = selected internal bodies, and **Tier 2** = default full internals. These are architectural labels, not upstream Mineflayer terminology (**I**). Under that vocabulary:

| Tier | Source-grounded assessment |
|---|---|
| **0** | Only this tier avoids the loader's eager `minecraft-protocol`, `minecraft-data`, and all-plugin module graph by avoiding `require('mineflayer')` altogether. The eager graph is **V** at `mineflayer@4.39.0:index.js:L7` and `mineflayer@4.39.0:lib/loader.js:L1-L50`; the architectural avoidance is **I**. |
| **1 (`loadInternalPlugins:false`)** | Real loader/registry/lifecycle compatibility with the smallest core client surface: loader forwarding/gating plus `end`, and any external plugins' extra requirements. It still imports every internal module and eagerly loads direct heavy imports such as `prismarine-physics` and `prismarine-world`; therefore it is **not** equivalent to Tier 0 for dependency or module-load cost. **V** `mineflayer@4.39.0:lib/loader.js:L1-L50,L91-L105,L115-L135`; `mineflayer@4.39.0:lib/plugins/physics.js:L1-L8`; `mineflayer@4.39.0:lib/plugins/blocks.js:L1-L6`. |
| **1.5 (selective internals)** | Useful middle point for API/lifecycle coverage: injection-time heavy constructors (`prismarine-chunk`, `prismarine-entity`, `prismarine-windows`, etc.) and packet listeners/timers can be omitted, but the eager module graph remains identical to Tiers 1/2. A minimal viable selection must follow §4.3 rather than plugin names alone; for example, full movement needs `blocks` + `entities` + `game` + `health` + `physics`, while `entities` interaction additionally needs its physics edge. **V** imports/order/dependencies in §§4.1–4.3; suitability recommendation is **I**. |
| **2 (default)** | All 41 bodies and the complete §3 client surface apply, including dynamic registry handling and all packet writes/listeners. **V** `mineflayer@4.39.0:lib/loader.js:L69-L72,L92-L102`; §§3–4. |

Calling both `loadInternalPlugins:false` and arbitrary selective loading “Tier 1.5” is reasonable only as a coarse **reduced-Mineflayer runtime** category; precisely, zero internals is the Tier 1 boundary and selective internals are Tier 1.5 (**I**). Neither is a clean memory-isolation tier: direct eager imports survive, transitive import cost and retained RSS/heap require measurement (**V** for eager requires in §4.1; **E** for actual Tier 0/1/1.5/2 cold-require time, RSS, heap, and GC under the target bundler/runtime). Disabling `game` also removes the only core `registry_data` subscriber, so a reduced bot then needs an external dynamic-registry hydrator if server-specific registries matter (**V** `mineflayer@4.39.0:lib/plugins/game.js:L90-L100`; **I** for the integration requirement).

## 5. Concrete `VirtualNmpClient` compatibility checklist

The checklist is cumulative by selected plugins: Tier 1 needs the loader rows; Tier 1.5 adds only the rows used by selected bodies; Tier 2 needs every row. “Implement” can mean delegation to a real NMP client, but a supplied object does not acquire NMP setup methods automatically (**V** `mineflayer@4.39.0:lib/loader.js:L104-L105`; `minecraft-protocol@1.68.0:src/createClient.js:L68-L79`).

- [ ] **Emitter identity and delivery:** implement `on`, `once`, `addListener`, `removeListener`, and `emit`, including one-shot removal and the ability to emit arbitrary decoded packet/channel names. NMP is an `EventEmitter` and synchronously fans decoded packets out by name; Mineflayer also calls `client.emit` itself for `entity_destroy`. **V** `minecraft-protocol@1.68.0:src/client.js:L2,L16-L18,L83-L88`; `mineflayer@4.39.0:lib/plugins/entities.js:L39-L43`; `mineflayer@4.39.0:lib/promise_utils.js:L48-L50,L69-L99`. Registration-order fan-out is a compatibility requirement (**I**) and must be differential-tested (**E**).
- [ ] **Negotiated `version` before initialization:** expose the real Minecraft version before `createBot` calls `next()`, because registry construction and support checks are synchronous on the falsy-`wait_connect` path. **V** `mineflayer@4.39.0:lib/loader.js:L115-L133`; `prismarine-registry@1.12.0:lib/index.js:L3-L8`.
- [ ] **Initialization gate:** for an already-connected/PLAY client, leave `wait_connect` falsy. Otherwise set `version` first and emit one future `connect_allowed`; do not leave a stale truthy flag after the event. **V** `mineflayer@4.39.0:lib/loader.js:L115-L135`; `minecraft-protocol@1.68.0:src/client/autoVersion.js:L38-L54`.
- [ ] **Protocol `state`:** expose current lowercase `'configuration'`/`'play'` values and update them before emitting packets associated with the new phase. Core reads `state`, not NMP's `states` enum object. **V** `minecraft-protocol@1.68.0:src/states.js:L3-L9`; `mineflayer@4.39.0:lib/plugins/physics.js:L79-L90`; `mineflayer@4.39.0:lib/plugins/resource_pack.js:L17-L27,L43-L55`.
- [ ] **Identity:** set `username` before replaying/emitting PLAY `login`; otherwise the entities plugin copies an undefined identity. **V** `mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`.
- [ ] **Lifecycle forwarding:** provide future `connect`, `error`, and `end` emissions as appropriate. Implement `end(reason)` so it eventually produces the client `end` notification if compatibility with NMP/Mineflayer cleanup is expected; `bot.end` itself only delegates and does not directly emit `bot.end`. **V** `mineflayer@4.39.0:lib/loader.js:L76-L78,L106-L114`; `minecraft-protocol@1.68.0:src/client.js:L161-L169,L195-L210`; `mineflayer@4.39.0:lib/plugins/physics.js:L98-L101,L499-L500`. The exact virtual-end timing is **E**.
- [ ] **Decoded inbound packet surface:** emit every event required by selected plugins in §3.2 with the version-normalized `params` object those handlers read. Raw byte frames alone do not satisfy this boundary. **V** `minecraft-protocol@1.68.0:src/client.js:L83-L92`; §3.2.
- [ ] **Outbound packet sink:** implement `write(name, params)` for every selected call site in §3.3, including configuration acknowledgements and responses. Core ignores the return value, but a silent no-op can prevent server progress or leave Mineflayer promises waiting for replies. **V** `minecraft-protocol@1.68.0:src/client.js:L240-L247`; NMP configuration writes at `minecraft-protocol@1.68.0:src/client/play.js:L39-L41,L52-L55,L74-L85`; **I** for stalled higher-level operations; **E** for each virtual transport.
- [ ] **Plugin channels:** implement `registerChannel(name, schema)` and `writeChannel(name, params)` before injection if `game` or a version-selected book/anvil/villager path needs them. Deliver decoded dynamic channel events such as the selected brand/trade channel. **V** `mineflayer@4.39.0:lib/plugins/game.js:L90-L100,L138-L140`; `minecraft-protocol@1.68.0:src/client/pluginChannels.js:L15-L35,L51-L66,L75-L81`; all core channel consumers in §3.1.
- [ ] **High-level chat:** implement `chat(message)` when the Mineflayer `chat` plugin is selected; also service outbound `tab_complete` and return a decoded `tab_complete` event if `bot.tabComplete` must settle. **V** `mineflayer@4.39.0:lib/plugins/chat.js:L145-L162,L188-L206`; `minecraft-protocol@1.68.0:src/client/play.js:L106-L110`.
- [ ] **No hidden NMP setup assumption:** supplying `options.client` does not run NMP's `tcpDns`, auth, `setProtocol`, keepalive, encryption, play, compression, plugin-channel, or version-check setup. Either initialize those separately or provide compatible virtual behavior. **V** `mineflayer@4.39.0:lib/loader.js:L104-L105`; the bypassed setup list is `minecraft-protocol@1.68.0:src/createClient.js:L39-L76`.
- [ ] **Dynamic registry capture:** preserve every pre-PLAY `registry_data` packet in original order and make it available for post-injection replay/hydration. Core listens only after plugin injection and NMP has no replay in its packet-emission path. **V** `mineflayer@4.39.0:lib/plugins/game.js:L90-L100`; `minecraft-protocol@1.68.0:src/client.js:L83-L92,L113-L116`; §2.2.
- [ ] **Tags are a separate contract:** preserve `tags` if any consumer needs server tags, but do not claim that replaying them into Mineflayer core hydrates `bot.registry`; there is no core `tags` listener or PC registry tag loader. **V** `mineflayer@4.39.0:lib/plugins/game.js:L90-L148`; `prismarine-registry@1.12.0:lib/pc/index.js:L8-L79`. Any tag store/API is an extension and remains **E**.
- [ ] **Late-PLAY state replay:** replay at least the captured PLAY `login` and subsequent state needed by selected plugins; attaching to PLAY without replay does not initialize `bot.entity`, `bot.world`, or the first-spawn path. **V** those initializers are login/first-health listeners at `mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`, `mineflayer@4.39.0:lib/plugins/blocks.js:L523-L561`, and `mineflayer@4.39.0:lib/plugins/health.js:L13-L24`; the missed-event consequence is **I**.
- [ ] **Third-party additions:** audit each external plugin separately; core compatibility does not bound arbitrary `plugin(bot, options)` behavior. **V** `mineflayer@4.39.0:lib/plugin_loader.js:L24-L26,L39-L42`.

## 6. Hydration bootstrap for an already-connected PLAY client

### 6.1 Preferred architecture and late-attach sequence

**Preferred (V/I):** pass the client to `createBot` before CONFIGURATION and PLAY packets are emitted, and hold virtual packet delivery until an `inject_allowed` observer runs. The zero-delay timer then installs listeners before released packets; no replay is needed (**V** listener/injection control flow at `mineflayer@4.39.0:lib/loader.js:L91-L137`; `mineflayer@4.39.0:lib/plugin_loader.js:L8-L13,L39-L43`; holding delivery is the **I** synchronization needed to make that ordering deterministic). If attachment is already late, use the following **I** sequence derived from the verified listeners, then validate it with §6.3.

| Order | Bootstrap action | Why / verification gate |
|---:|---|---|
| 0 | **Capture before attaching:** retain decoded `registry_data`, `tags`, PLAY `login`, and the original subsequent packet stream/state transitions. Record `version`, `username`, and negotiated protocol state. Without a capture, source provides no way to recover already-emitted server-specific state. | **V** no replay at `minecraft-protocol@1.68.0:src/client.js:L83-L92,L113-L116`; dynamic handlers at `mineflayer@4.39.0:lib/plugins/game.js:L90-L100`. Capture adequacy is **E**. |
| 1 | **Initialize virtual identity/gate:** set `client.version` and `client.username`, `client.wait_connect=false`, and current `client.state='play'`; install all methods required by the selected tier *before* `createBot`. | **V** loader and plugin accesses at `mineflayer@4.39.0:lib/loader.js:L76-L78,L104-L118`; §5. |
| 2 | **Construct and await injection:** call `createBot({client, ...})`, immediately register a bot `inject_allowed` observer, and wait for that event before replay. On the falsy-gate path the emission is always a zero-delay timer; the plugin loader's earlier listener synchronously runs all queued bodies before a later observer runs. | **V** `mineflayer@4.39.0:lib/loader.js:L115-L136`; `mineflayer@4.39.0:lib/plugin_loader.js:L8-L13,L39-L43`. Listener-order differential check is **E**. |
| 3 | **Hydrate dynamic registries first:** with the virtual state marked `'configuration'` for replay, re-emit each captured `registry_data` in original order. With `game` selected this invokes `loadDimensionCodec(packet.codec \|\| packet)`. If `game` is disabled, an external bootstrap must invoke equivalent registry hydration explicitly. Do not replay `finish_configuration` as a substitute for setting the virtual state; core does not use that event to initialize the registry. | **V** `mineflayer@4.39.0:lib/plugins/game.js:L90-L100`; `prismarine-registry@1.12.0:lib/pc/index.js:L9-L79`; NMP's own finish transition is `minecraft-protocol@1.68.0:src/client/play.js:L82-L86`. Gate: dimensions/biomes/chat maps match the captured server data (**E**). |
| 4 | **Preserve tags out-of-band:** apply captured `tags` only to a deliberate extension store; do not expect a bot event or registry mutation from core. | **V** absence of a tag path in `mineflayer@4.39.0:lib/plugins/game.js:L90-L148` and `prismarine-registry@1.12.0:lib/pc/index.js:L8-L79`; extension behavior **E**. |
| 5 | **Enter PLAY and replay `login` exactly once:** set `client.state='play'`, then emit the original decoded `login` packet. This creates the world, creates `bot.entity`, handles game/dimension data, resets inventory windows, emits bot `login`/`game`, sends brand, starts physics through bot `login`, and sends settings in the default listener order detailed below. | **V** `mineflayer@4.39.0:lib/plugins/blocks.js:L549-L561`; `mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`; `mineflayer@4.39.0:lib/plugins/game.js:L100-L116`; `mineflayer@4.39.0:lib/plugins/inventory.js:L760-L769`; `mineflayer@4.39.0:lib/plugins/physics.js:L485-L491`; `mineflayer@4.39.0:lib/plugins/settings.js:L95-L99`. Gate: expected `world`, `entity`, `game`, and outbound writes (**E**). |
| 6 | **Replay initial PLAY state in captured order:** include chunk/light/block-entity packets, player/entity spawn and metadata, inventory/window state, position/rotation, health, time, spawn point, tab list, resource-pack and other selected-plugin packets. Original-order replay is preferable to a fabricated “minimal” order because listeners share mutable state. | **V** all consumers in §3.2 and cross-plugin state dependencies in §4.3; replay fidelity is **E**. |
| 7 | **Establish position and first spawn:** ensure the stream includes the original server `position` (and `player_rotation` where applicable) and a positive `update_health`. Position updates entity coordinates, acknowledges teleport as appropriate, and enables physics; the first positive health packet triggers `spawn` (and `player_loaded` where supported). | **V** `mineflayer@4.39.0:lib/plugins/physics.js:L367-L454`; `mineflayer@4.39.0:lib/plugins/health.js:L11-L24`. Gate: finite entity position, expected teleport/position writes, one bot `spawn`, then physics ticks only with a loaded chunk (**V** guard at `mineflayer@4.39.0:lib/plugins/physics.js:L79-L90`; observed gate **E**). |
| 8 | **Switch to live delivery without duplication:** stop/retire the capture-replay source at a defined packet boundary, then deliver only new live events. Preserve future `error`/`end`; do not synthesize a historical TCP `connect` as though it were a new connection. | **V** loader forwards future events only (`mineflayer@4.39.0:lib/loader.js:L106-L114`) and NMP `connect` represents socket connection (`minecraft-protocol@1.68.0:src/client.js:L157-L187`). Deduplication and connect-notification policy are **E/I**, respectively. |

### 6.2 Exact default core order when replaying `login`

For the unmodified Tier 2 plugin set, the **Mineflayer-core** client `login` listeners have relative registration order **`blocks` → `entities` → `game` → `inventory` → `settings`**. NMP's own previously installed client `login` listener and arbitrary listeners on a supplied client are separate and can run outside this core subsequence (`minecraft-protocol@1.68.0:src/client/play.js:L14-L30`; `minecraft-protocol@1.68.0:src/createClient.js:L68-L76`). `game` synchronously emits bot `login` and bot `game`; the bot `login` listeners include `physics`, whose interval starts there. `health` does not listen for client `login`; its spawn path waits for `update_health`. **V** plugin order at `mineflayer@4.39.0:lib/loader.js:L4-L45`; listener bodies at `mineflayer@4.39.0:lib/plugins/blocks.js:L549-L561`, `mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`, `mineflayer@4.39.0:lib/plugins/game.js:L100-L116`, `mineflayer@4.39.0:lib/plugins/inventory.js:L760-L769`, `mineflayer@4.39.0:lib/plugins/settings.js:L95-L99`, `mineflayer@4.39.0:lib/plugins/physics.js:L485-L491`, and `mineflayer@4.39.0:lib/plugins/health.js:L13-L24`.

```text
replay client login
  ├─ blocks: choose dimension/worldName → create bot.world + forwarding proxy
  ├─ entities: reset entity/player maps → create bot.entity → copy client.username
  ├─ game: apply world/dimension data (+ optional dimensionCodec)
  │    ├─ emit bot login → physics starts its 50 ms interval
  │    ├─ emit bot game
  │    └─ writeChannel(brand)
  ├─ inventory: clear cached window state / close old current window
  └─ settings: write settings
later replay update_health(health > 0)
  └─ health: optional write player_loaded → emit bot spawn
       ├─ entities: emit entitySpawn(bot.entity)
       └─ inventory: install bot.entity.equipment getter
```

The diagram is **V** from the citations above plus `mineflayer@4.39.0:lib/plugins/entities.js:L604-L606` and `mineflayer@4.39.0:lib/plugins/inventory.js:L60-L72`; selected/reordered replacement plugins change this order (**V** selection behavior at `mineflayer@4.39.0:lib/loader.js:L92-L102`). A further exact ordering detail is that `health` registers its one-shot `update_health` listener before its persistent listener. On the first positive health event, `spawn` and its bot listeners therefore run **before** the persistent listener assigns `bot.health`, `bot.food`, and `bot.foodSaturation` and emits `health` (**V** `mineflayer@4.39.0:lib/plugins/health.js:L18-L40`).

### 6.3 Remaining empirical verification matrix

| Priority | Test | What source does **not** settle |
|---:|---|---|
| P0 | Attach a no-replay virtual client already in PLAY to Tier 2; capture errors/state through subsequent packets. | Exact failure surface/timing in the virtual transport; source only proves missed initializers and listener timing (§§1–2). |
| P0 | Differential replay on **1.20.2 and 1.20.4** using a captured full-codec CONFIGURATION stream. Compare registry maps, `bot.game`, world/entity state, bot-event trace, and outbound writes with an early-attached real bot. | Server/proxy packet order, codec variations, and whether replay is byte-for-byte behaviorally equivalent. Schema/handler paths are verified, not live equivalence. |
| P0 | Repeat on **1.20.5/1.20.6+** with multiple segmented `registry_data` packets, all three handled registries, unknown registries, and optional entry values. | Live handling of real entry shapes and whether sequential entry indexes match every consumer's expected network IDs. The installed loader assigns indexes at `prismarine-registry@1.12.0:lib/pc/index.js:L68-L77`; live adequacy is untested. |
| P0 | Replay `tags` and inspect all registry/bot state. | Any application-specific tag hydration; installed core has no tag consumer. |
| P0 | Compare early attachment versus the §6 sequence for first `login`, first position, first positive health, first chunks, inventory, and spawn. Assert no duplicate `login`/`spawn` and no duplicate outbound brand/settings/teleport/player-loaded writes. | Correct replay boundary and duplicate suppression under live packet arrival. |
| P1 | Exercise truthy `wait_connect` with `connect_allowed` already emitted, then with a future event; test falsy gate with invalid/missing `version`. | Operational timeout/recovery policy; loader has no timeout or fallback (**V** `mineflayer@4.39.0:lib/loader.js:L115-L127`). |
| P1 | Server transfer/reconfiguration: `start_configuration` → new registry/tags/resource packs → `finish_configuration` → resumed PLAY, without assuming another `login`. | Actual proxy-specific post-reconfiguration hydration and whether a replayed login is ever appropriate. Core physics/resource-pack state gates are **V** at `mineflayer@4.39.0:lib/plugins/physics.js:L79-L80,L492-L498` and `mineflayer@4.39.0:lib/plugins/resource_pack.js:L17-L27,L43-L55`. |
| P1 | Virtual `write`, `chat`, channel codec, `tab_complete`, `end(reason)`, error propagation, and listener removal tests for every selected plugin. | Transport acknowledgements, event timing, error/end ordering, and memory leaks under the virtual implementation. |
| P1 | Selective-plugin matrix based on §4.3, especially omitted `game`, `blocks`, `entities`, `inventory`, `physics`, `simple_inventory`, and late `generic_place`. | Which reduced feature subsets are acceptable to the application and whether latent paths fail only on rare packets. |
| P2 | Cold-require and post-injection RSS/heap/GC for Tiers 0/1/1.5/2 with the production bundler and target Node/runtime. | Actual savings; eager direct imports are proven, transitive module/retained-memory costs are not. |

**Compatibility verdict:** a VirtualNmpClient that only subclasses/emits packets and implements `write` is insufficient for default Mineflayer. The minimum credible implementation must also satisfy registry/version gating, NMP setup methods (`chat` and channels where selected), exact state/identity fields, future lifecycle events, and—crucially for an already-PLAY client—captured dynamic-registry and PLAY-state hydration. That verdict is **I** from the directly verified loader, registry, and plugin contracts above; a passing claim remains **E** until the P0 differential tests pass.

=== FILE: 03-state-recorder-and-replay-spec.md ===

# Persistent-state recorder and deterministic hydration replay specification

**Audit basis.** Direct inspection of installed `mineflayer@4.39.0`, `minecraft-protocol@1.68.0`, `minecraft-data@3.119.0`, `prismarine-world@3.7.0`, and `prismarine-chunk@1.41.0` on 2026-12-14–15. **V** means verified at the cited package/schema lines; **I** means a recorder/replay design inference; **U** means an unresolved compatibility question requiring an executable/live test. No compatibility, memory reduction, compression ratio, or throughput result is inferred from source alone.

## 0. Version/schema identity and normative state model

The audit traverses the actual `packet` VarInt mapper and the `params` switch for CONFIGURATION and PLAY in each schema, rather than treating an orphan `packet_*` type declaration as proof that a packet is emitted. Schema inheritance is explicit in `minecraft-data`: 1.18/1.18.1 use `pc/1.18`, 1.18.2 uses `pc/1.18.2`; 1.20.1 uses `pc/1.20`; 1.20.4 uses `pc/1.20.3`; 1.20.6 uses `pc/1.20.5`; 1.21/1.21.1 use `pc/1.21.1`; 1.21.8 uses the same-shaped `pc/1.21.8` file as 1.21.6 for the fields tabulated below; and 26.1 uses `pc/26.1` (`minecraft-data@3.119.0:minecraft-data/data/dataPaths.json:L1089-L1104,L1115-L1130,L1139-L1154,L1294-L1309,L1372-L1386,L1426-L1441,L1453-L1468,L1480-L1495,L1615-L1635,L1723-L1748`). The independently named 1.19, 1.19.2, 1.19.3, 1.19.4, 1.20, 1.20.2, 1.21.3, 1.21.4, 1.21.5, 1.21.6, 1.21.9, and 1.21.11 schemas were also traversed (`minecraft-data@3.119.0:minecraft-data/data/dataPaths.json:L1165-L1180,L1191-L1206,L1217-L1232,L1242-L1257,L1268-L1283,L1319-L1344,L1507-L1527,L1534-L1554,L1561-L1581,L1588-L1608,L1642-L1662,L1696-L1716`).

**I — normative distinction.** A *persistent* value is one that can change the decoded Mineflayer/world/UI state observed after the recorder boundary without another copy of the packet that established it. Request/response packets, one-shot sounds/particles/display events, and connection-control packets are retained only when they have a live correlation, phase effect, or persistent protocol-history role; they are not relabelled persistent merely because they can be logged. Signed/chat-history state is assessed separately in G rather than treated as a one-shot message event. “Latest-only” never means “safe to reorder”: construction, full overwrite, patch, delete, and phase packets retain their dependencies and original sequence numbers.

```text
RECORDING (one ordered ingress stream per connection epoch)
  │ seq at the post-compression ordered tap; byte-exact mode taps pre-ProtoDef
  ├─ static/configuration journal ─┐
  ├─ latest-value singleton states ├─ snapshot S at boundary b
  ├─ keyed overwrite/patch maps    │
  ├─ chunk/entity/window stores    │
  └─ reset markers / live tail L   ┘
                                    ▼
HYDRATING (new virtual client + plugins loaded, outbound sink muted)
  configuration/registries → PLAY login/reset → world base
  → entity bases → entity patches → player/tab/score/UI bases
  → inventory bases and cursor → authoritative pose/health/abilities
  → atomically publish boundary b → unmute only required automatic replies
  → apply live tail in seq order → LIVE (physics enabled only after gates)
```

The state-machine stages and muting policy are **I**. The underlying hazards are **V**: `blocks.login` creates/switches the world (`mineflayer@4.39.0:lib/plugins/blocks.js:L523-L561`), `entities.login` clears all entity/player maps and creates `bot.entity` (`mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`), `game` loads registries before it derives dimension height (`mineflayer@4.39.0:lib/plugins/game.js:L66-L83,L95-L101`), and physics refuses to tick outside PLAY, before a finite entity position, or over an unloaded block (`mineflayer@4.39.0:lib/plugins/physics.js:L79-L90`).

## 1. Exhaustive persistent-state clientbound catalog

The tables use NMP/schema names, not wiki aliases. `replace` means an overwrite-latest singleton; `journal` means preserve an ordered base plus later patches; `keyed` means a map/set keyed by the stated identity; `correlated` means only an unresolved live request needs it. Persistence classification and recorder action are **I**; listed wire names/fields and state membership are **V** at each row's citations. A field list is explicitly version-scoped; it is not a claim that earlier releases have the same layout.

### A. Configuration and static/dynamic registries

| Packet / scope | Persistent fields and reduction | Exact evidence |
|---|---|---|
| `registry_data` C, 1.20.2+ | **Ordered journal, not a blind singleton.** 1.20.2–1.20.4 carries one anonymous-NBT `codec`; 1.20.5+ carries `id` + `entries[]` (`key`, optional NBT value). Preserve every distinct registry and the original order; replay before PLAY `login`. Mineflayer passes `packet.codec || packet` to `loadDimensionCodec`. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1788-L1796`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L3272-L3305`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5548-L5581`; `mineflayer@4.39.0:lib/plugins/game.js:L95-L98`; entry shape at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L3272-L3305`. |
| `tags` C and P | Full tag-registry snapshot keyed by `tagType`, with tag names and numeric entry IDs; retain the phase. Before 1.20.2 it is PLAY-only; from 1.20.2 the mapper contains both CONFIGURATION and PLAY forms. PLAY tags are overwritten only by a later PLAY tags packet, never assumed equivalent to the CONFIGURATION set. | 1.18 PLAY fields at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L4298-L4324`; C and P definitions at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1836-L1862,L5166-L5192`; 26.1 C/P at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5597-L5623,L9978-L10004`; nested tag shape at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L3924-L3947`. |
| `feature_flags` C, 1.20.2+ | Replace the enabled feature identifier set; gate registries/blocks/items that depend on it. The schema name is **`feature_flags`**, not `enabled_features`. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1821-L1835`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5582-L5596`. |
| `select_known_packs` C, 1.20.5+ | Correlated phase state: requested `{namespace,id,version}` packs plus the actual response. Do not treat the request itself as registry contents. NMP responds with the same name and an empty `packs` array; a recorder that needs server-selected data must verify what that response produces empirically. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L2696-L2726`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L4851-L4881`; automatic response at `minecraft-protocol@1.68.0:src/client/play.js:L49-L56`. |
| `custom_payload` C/P and registered channels | Preserve arbitrary channel payloads in the raw journal because channel-specific persistence is unknowable generically. `minecraft:brand`/`MC|Brand` may be reduced to overwrite-latest brand; legacy trade/book/command channels need their own schema and correlation. NMP dispatches a registered channel by decoding its schema. | C/P fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5500-L5512,L6642-L6654`; registration/dispatch at `minecraft-protocol@1.68.0:src/client/pluginChannels.js:L15-L35,L51-L81`; brand listener at `mineflayer@4.39.0:lib/plugins/game.js:L21-L28,L92-L94,L138-L140`. |
| `minecraft:register` / `minecraft:unregister` carried by `custom_payload` | Ordered channel-registration set mutations, not independent mapper packets. NMP registers both payload decoders, parses a sequence of NUL-terminated channel names, and emits the channel event. Retain remote registrations separately from the locally registered codec list. | channel registration at `minecraft-protocol@1.68.0:src/client/pluginChannels.js:L19-L35`; payload array parser at `minecraft-protocol@1.68.0:src/client/pluginChannels.js:L51-L67,L83-L107`; enclosing custom-payload schema at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5500-L5512`. |
| LOGIN `success` | Persistent connection identity (`uuid`,`username`,`properties[]`) and the gate into CONFIGURATION/PLAY. Do not replace it with PLAY `login`, which has the different entity/world role. NMP assigns UUID/username before entering configuration. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5281-L5322`; transition/mutation at `minecraft-protocol@1.68.0:src/client/play.js:L32-L47`. |
| LOGIN `login_plugin_request` | Request-correlated channel payload keyed by `messageId`; retain the channel/data and actual response only when the login transaction is in flight. NMP answers as not-understood rather than treating it as persistent world data. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5332-L5348`; automatic response at `minecraft-protocol@1.68.0:src/client/pluginChannels.js:L69-L73`. |
| `declare_recipes` P | Recipe declaration base. Store the latest complete declaration packet plus any later recipe-book changes; do not confuse it with recipe unlock state. 1.21.3+ also has `stoneCutterRecipes`; older declarations have only `recipes`. | 1.18 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L4148-L4297`; boundary at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L7736-L7790`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9923-L9977`. |
| `unlock_recipes` P through 1.21.1 | Apply action add/remove/init plus recipe IDs and book flags in order. Preserve a base action that establishes the set and subsequent deltas; do not replace it with the later packet names when hydrating an older protocol. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3308-L3377`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L5751-L5820`; replacement-family boundary shown by `recipe_book_*` at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L6288-L6432`. |
| `recipe_book_add` / `recipe_book_remove` / `recipe_book_settings` P, 1.21.3+ | Add has `entries[]` and `replace`; remove has `recipeIds[]`; settings are a separate overwrite-latest set. Honor `replace` before adds, apply removals, and retain all four book categories. 1.21.6+ encodes each category as `RecipeBookSetting{open,filtering}`. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L6288-L6432`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.6/protocol.json:L6785-L6877,L6878-L6892,L6906-L6926`; nested setting at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8499-L8511`. |
| `declare_commands` P | Replace command-tree `nodes[]` and `rootIndex`; required before any live tab-completion correlation and before NMP derives message-argument slices for outbound signed commands. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L1956-L1974`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6517-L6535`; node flags/children/redirect/extra data at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L4207-L4277`; NMP command-tree validation/signing-slice derivation at `minecraft-protocol@1.68.0:src/client/chat.js:L303-L375`. |
| `server_data`, `custom_report_details`, `server_links` C/P where mapped | Overwrite-latest server MOTD/icon, report-detail map, and ordered link list respectively; these are persistent server metadata even though they are not world physics. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8653-L8668,L4882-L4908,L4967-L5017`; PLAY mapper/switch membership is evidenced at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10172-L10484` and CONFIGURATION membership at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5633-L5703`. |
| `resource_pack_send` / `add_resource_pack`, `remove_resource_pack` C/P | Key active packs by UUID where present; remove without UUID clears the set. Retain URL/hash/forced/prompt and the phase, plus response correlation. Legacy hash-only packs cannot be safely keyed by an invented UUID. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L4909-L4948`; actual add/remove mutation at `mineflayer@4.39.0:lib/plugins/resource_pack.js:L17-L41`; legacy hash handling at `mineflayer@4.39.0:lib/plugins/resource_pack.js:L43-L55`. |
| `code_of_conduct`, `reset_chat`, `finish_configuration` C | Phase journal, not world singletons. Code of conduct requires acceptance in NMP; reset-chat is a clear marker; finish is the dependency barrier after all configuration state. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5491-L5499,L5522-L5525`; reset-chat definition and CONFIGURATION mapper at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5544-L5547,L5633-L5703`; NMP accept/finish order at `minecraft-protocol@1.68.0:src/client/play.js:L58-L86`. |
| `store_cookie`, `cookie_request` C/P and login-state request | Key stored cookies by `store_cookie.key` and retain bytes across transfer epochs; `cookie_request.cookie` is the lookup identifier and requests are correlated control, not world state. Never put cookies in a publicly shareable replay. | request/store fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L4780-L4821`; play mapping evidence at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10190-L10205`. The complete NMP setup/play handlers contain no cookie listener, so response/retention is a recorder obligation (`minecraft-protocol@1.68.0:src/createClient.js:L68-L77`; `minecraft-protocol@1.68.0:src/client/play.js:L32-L113`). |

**V — dynamic-registry coverage gap.** Mineflayer's PC registry loader handles only chat type, dimension type, and biome registries; it replaces dimension/biome maps from packet entries and uses array indices as numeric IDs for segmented packets (`prismarine-registry@1.12.0:lib/pc/index.js:L9-L78`). It has no `tags` subscriber (`mineflayer@4.39.0:lib/plugins/game.js:L90-L148`). **I:** a recorder must therefore retain the original raw registries/tags even if its own normalized registry model supports more types; otherwise a later Mineflayer or plugin consumer cannot recover data that core ignored.

### B. Overwrite-latest singleton state (with explicit exceptions)

| Packet(s) | State / reduction | Exact evidence |
|---|---|---|
| `login` P | Base, **not merely a singleton**. Fields include entity ID, hardcore, world names, max players, view/simulation distances, respawn flags, limited crafting, `worldState`, secure-chat flag. Keep the original for reset/initialization and derive later values from subsequent packets. | 26.1 direct fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7443-L7497`; nested `SpawnInfo{dimension,name,hashedSeed,gamemode,previousGamemode,isDebug,isFlat,death,portalCooldown,seaLevel}` at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6090-L6147`; older direct layout at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2676-L2750`; initialization mutations at `mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`, `mineflayer@4.39.0:lib/plugins/game.js:L100-L116`. |
| `respawn` P | Ordered world/reset base after login; retain `worldState` and `copyMetadata`. Do not collapse it into login: chunk retention/reset depends on it. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8577-L8589`; 1.18 layout at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3430-L3466`; world-switch checks at `mineflayer@4.39.0:lib/plugins/blocks.js:L563-L580`. |
| `game_state_change` P | One packet has several independent persistent projections: game mode, rain start/stop, rain level, thunder level, limited crafting, and spawn-reset notification. Reduce by reason, not one wholesale “latest game event.” | 26.1 mapper/value fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7010-L7043`; game-mode mutation at `mineflayer@4.39.0:lib/plugins/game.js:L124-L132`; weather mutations at `mineflayer@4.39.0:lib/plugins/rain.js:L14-L29`; spawn-reset event at `mineflayer@4.39.0:lib/plugins/bed.js:L169-L174`. |
| `difficulty` P | Overwrite difficulty and retain `difficultyLocked`; Mineflayer stores only the mapped difficulty. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6402-L6425`; `mineflayer@4.39.0:lib/plugins/game.js:L134-L136`. |
| `abilities` P | Overwrite flags, flying speed, walking speed. Core has no direct `abilities` listener among its client consumers, so raw retention is required for a vanilla/extended model rather than claiming a Mineflayer mutation. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3086-L3102`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7960-L7976`; complete core listener set includes no abilities handler (`mineflayer@4.39.0:lib/loader.js:L4-L46`; inventory/physics listener bodies at `mineflayer@4.39.0:lib/plugins/inventory.js:L34-L38,L707-L851` and `mineflayer@4.39.0:lib/plugins/physics.js:L314-L329,L367-L454,L492-L498`). |
| `held_item_slot` P + serverbound same name | Effective selected hotbar slot is reconciled from both directions; see §E. The clientbound field changes from `i8` in 1.18 to `varint` in 26.1. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3489-L3497`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8892-L8900`; inbound handler at `mineflayer@4.39.0:lib/plugins/inventory.js:L712-L715`; mutation plus outbound echo at `mineflayer@4.39.0:lib/plugins/simple_inventory.js:L51-L60`. |
| `position`, `player_rotation`, `vehicle_move` P | Overwrite the respective local-player/vehicle transform only after resolving relative flags against the correct previous transform. Latest `position` starts with `teleportId`, then position, delta velocity, yaw/pitch, and a nine-flag relative set; `player_rotation` has independent relative booleans, but core assigns its yaw/pitch directly without testing those booleans (`mineflayer@4.39.0:lib/plugins/physics.js:L367-L371`); retain raw values and distinguish core-effective from vanilla-relative interpretation. Preserve teleport IDs as correlation, not as dedup keys. Core's position handler uses relative flags to keep/zero prior velocity rather than assigning the packet's `dx/dy/dz` fields, so effective velocity must be folded from actual handlers (`mineflayer@4.39.0:lib/plugins/physics.js:L379-L420`). | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8325-L8390`; relative flags at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8308-L8324`; vehicle fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7856-L7880`; relative application/ACK/physics enable at `mineflayer@4.39.0:lib/plugins/physics.js:L373-L454`. |
| `update_health` P | Overwrite health, food, saturation. Positive first health emits spawn; zero/nonpositive health drives death/respawn state. Preserve original sign/zero rather than normalizing to alive/dead only. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8875-L8891`; mutation and spawn/death order at `mineflayer@4.39.0:lib/plugins/health.js:L13-L45`. |
| `experience` P | Overwrite bar progress, level, total experience as one packet. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8858-L8874`; `mineflayer@4.39.0:lib/plugins/experience.js:L4-L14`. |
| `update_view_position`, `update_view_distance`, `simulation_distance` P | Independently overwrite chunk-center X/Z, render distance, simulation distance; login contains initial distances but does not obsolete these updates. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8744-L8765,L9271-L9279`; initial login fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7443-L7497`. |
| `update_time`, `set_ticking_state`, `step_tick` P | Keep world age, per-dimension clocks, tick rate/frozen state, and queued step count as distinct values. Latest clock updates are keyed by registry dimension ID and contain `totalTicks`, `partialTick`, `rate`; 1.18 uses `age`,`time`; 1.21.3 adds `tickDayTime:bool`; 26.1 instead uses `clockUpdates`. Do not advance hydrated clocks while physics is gated. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9289-L9327,L9582-L9603`; 1.18 time fields at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3883-L3895`; 1.21.3 variant at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L7147-L7163`; Mineflayer mutation/tick advancement at `mineflayer@4.39.0:lib/plugins/time.js:L16-L52`. |
| `spawn_position` P | Overwrite respawn position; latest also identifies dimension/yaw/pitch through `RespawnData`. Mineflayer stores only the block position. | Alias at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8775-L8775`; `RespawnData`/`GlobalPos` at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L2433-L2462`; mutation at `mineflayer@4.39.0:lib/plugins/spawn_point.js:L5-L11`; 1.18 location/angle at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3870-L3882`. |
| `initialize_world_border`, `world_border_center`, `world_border_size`, `world_border_lerp_size`, `world_border_warning_delay`, `world_border_warning_reach` P | One initialized border base followed by independently overwrite-latest center, diameter/lerp, warning time, warning blocks. Do not use the nonexistent schema name `world_border_warning_distance`. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7102-L7138,L8678-L8734`; 1.18 shows the older `speed:varlong` representation at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L4386-L4479`. |
| `game_rule_values` P, 26.1 | Replace/update the named string-valued game-rule set as one versioned payload; retain raw until a live test establishes whether proxies send full or partial lists. Each entry is `{name:string,value:string}`. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7044-L7058`; entry type at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L4194-L4206`. |
| `statistics` P | Latest raw statistics payload, keyed on normalized `{categoryId,statisticId}` only after confirming full-versus-delta behavior on the target server. No core Mineflayer statistics model is initialized by the listed plugins. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6211-L6241`; default plugin list at `mineflayer@4.39.0:lib/loader.js:L4-L46`. |
| `playerlist_header` P | Overwrite header **and** footer together, including explicit empty values. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9474-L9486`; both mutations at `mineflayer@4.39.0:lib/plugins/tablist.js:L10-L30`. |
| `server_data` / resource-pack state | Server metadata is a singleton; active resource packs are keyed as specified in A. Do not discard hashes/UUIDs merely because a headless bot does not render textures. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8653-L8668,L4909-L4948`; active pack mutations at `mineflayer@4.39.0:lib/plugins/resource_pack.js:L17-L41`. |

### C. Chunk columns, block entities, light, and block/map deltas

| Packet | Required recorder treatment | Exact evidence |
|---|---|---|
| `map_chunk` | Per-dimension/per-column full base keyed by decoded `(x,z)`; retain chunk data, heightmaps, block entities, light masks/arrays. A later full column starts a new checkpoint; apply only subsequent block/light/tile deltas. Heightmaps are NBT through 1.21.4 and an array from 1.21.5; `chunkData` becomes the `ByteArray` alias but remains VarInt-length-prefixed. | 1.18 complete shape at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2400-L2511`; 1.21.5 shape at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L5480-L5606`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7148-L7287`; `ByteArray` inheritance at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L35-L40`; Mineflayer column/block-entity mutation at `mineflayer@4.39.0:lib/plugins/blocks.js:L301-L335`. |
| `unload_chunk` | Evict the whole column atomically: block/light state, block entities, paintings at that location, and queued deltas. Coordinate order changes at 1.20.2; see the raw matrix below. | 1.18 `(chunkX,chunkZ)` at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2329-L2341`; 1.20.2 `(chunkZ,chunkX)` at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L2966-L2978`; deletion at `mineflayer@4.39.0:lib/plugins/blocks.js:L40-L42,L242-L244`. |
| `update_light` | Per-column light patch/base; do not allocate a fictional full block column on replay unless Mineflayer compatibility requires it. Core creates an empty `Chunk` when light arrives first, then loads parsed light. | 26.1 fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7358-L7442`; core allocation/mutation at `mineflayer@4.39.0:lib/plugins/blocks.js:L263-L275`. |
| `block_change` | Ordered point mutation keyed by absolute packed position; overwrite-latest per point only after all preceding full-column bases are fixed. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6306-L6318`; packed position inheritance at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L3616-L3635`; state mutation at `mineflayer@4.39.0:lib/plugins/blocks.js:L396-L399`. |
| `multi_block_change` | Ordered section mutation. Decode signed section `(x,z,y)` from the 22/22/20 bitfield; fold each record to its absolute point. Pre-1.20 has an extra trust/suppression boolean; 1.18 uses `varlong` records while 1.19+ uses `varint`, so raw offsets must be schema-driven. | 1.18 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2056-L2097`; 1.19 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.19/protocol.json:L2175-L2216`; boolean removal at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20/protocol.json:L2405-L2442`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8603-L8640`; coordinate/point mutation at `mineflayer@4.39.0:lib/plugins/blocks.js:L363-L394`. |
| `tile_entity_data` (the audited target-family block-entity update name) | Ordered per-block-entity overwrite keyed by absolute position; includes action and optional anonymous NBT. `block_entity_data` is not a mapped target-family name, and `update_tile` is not either; use the actual schema mapper. | 1.18 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L1756-L1772`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6268-L6284`; complete 1.18/26.1 PLAY mappers at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L4542-L4780` and `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10172-L10484`; core mutation at `mineflayer@4.39.0:lib/plugins/blocks.js:L452-L469`. |
| `map_chunk.blockEntities[]` | Preserve within the full column base. Each entry packs local X/Z in one byte, then `y:i16`, `type:varint`, optional NBT; it is not an absolute position and cannot be found by a fixed offset after the two chunk ints without parsing heightmaps/chunkData. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L3949-L3983`; placement into columns at `mineflayer@4.39.0:lib/plugins/blocks.js:L320-L333`. |
| `chunk_biomes` P, 1.20.2+ | Ordered biome deltas keyed by each entry's chunk coordinates. After the array-count VarInt, each entry starts with `z:i32,x:i32` (`packedChunkPos`), followed by length-prefixed data; the coordinates are not at packet-body offset zero and no Y field exists in this type. Omission from a block-state-only compactor must mark the snapshot biome-incomplete. | packet at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L5376-L5407`; inherited coordinate type at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L414-L426`; latest packet/type at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6439-L6465,L3655-L3667`. |
| `explosion` | **Journal when it mutates blocks.** Through 1.21.1, `affectedBlockOffsets[]` produces air updates in core. From 1.21.3 the schema instead has optional `playerKnockback` and no offsets; 26.1 adds center/radius/blockCount/blockParticles but still no `affectedBlockOffsets`. Keep knockback for local velocity and never invent block removals for the newer shape. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L4451-L4525`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L4945-L4976`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6955-L6996`; core block/velocity mutations at `mineflayer@4.39.0:lib/plugins/blocks.js:L401-L411` and `mineflayer@4.39.0:lib/plugins/physics.js:L314-L329`. |
| `block_action` | Not a general block-state overwrite. Retain chest/trapped-chest `byte2` open count if reproducing core's `openCountByPos`; note/piston events are transient notifications. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6285-L6305`; core stored count versus event-only branches at `mineflayer@4.39.0:lib/plugins/block_actions.js:L58-L97`. |
| `block_break_animation` | Optional transient overlay keyed by `(entityId,location)`, stage 0–9; out-of-range removes it. It does not change block state and may be excluded from a headless persistent snapshot only with `transientVisuals:false`. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6251-L6266`; core behavior at `mineflayer@4.39.0:lib/plugins/block_actions.js:L99-L112`. |
| `map` | Persistent map-content state keyed by `itemDamage`: scale, locked, icons, and optional patch rows/columns/data. Keep a full base plus patches unless the implementation proves every payload is full. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2751-L2868`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7502-L7619`. |
| `bundle_delimiter`, `chunk_batch_start`, `chunk_batch_finished` | Ordered grouping/correlation markers, not additional block state. Snapshot compaction may remove a batch only after retaining every state mutation inside it; live-tail replay must preserve delimiter order. Core computes and writes `chunk_batch_received` on finished, so snapshot replay must suppress that historical response. | Batch fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6426-L6438`; bundle mapper/switch at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10172-L10190,L10327-L10340`; core response at `mineflayer@4.39.0:lib/plugins/blocks.js:L277-L300`; NMP bundle queue at `minecraft-protocol@1.68.0:src/client.js:L89-L115`. |

**V — batch/bundle continuation state is not block state but still affects the live protocol.** Chunk batch start records wall time; finish updates `weightedAverage`/`oldSampleWeight` and computes the next `chunksPerTick` (`mineflayer@4.39.0:lib/plugins/blocks.js:L277-L300`). Replaying those historical timings cannot reproduce the next response deterministically, so `ProtocolLocalState.chunkBatch` must be restored through an adapter rather than recomputed from hydration wall time. NMP permanently disables bundle queuing after its queue exceeds 32 (`minecraft-protocol@1.68.0:src/client.js:L89-L115`); preserve `bundleParserEnabled` and choose snapshot boundaries with `bundleDepth=0`, or checkpoint the entire bundle queue explicitly. **I:** deferring a boundary to the bundle end is simpler and loses no state because later packets remain in the live tail.

`update_sign` has a core client listener and mutates sign text (`mineflayer@4.39.0:lib/plugins/blocks.js:L428-L445`), but the audited 1.18–26.1 PLAY mappers use `tile_entity_data` for the persistent block-entity path and do not map clientbound `update_sign`; the complete endpoint mappers are cited in the tile row. **I:** retain the listener for older/out-of-scope protocols, but do not synthesize `update_sign` for this audit's versions.

#### Raw-body coordinate extraction: every audited schema family

**Mapper evidence for every numeric ID in both raw matrices** (field layouts use the per-cell definition citations): 1.18 `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L4542-L4780`; 1.18.2 `minecraft-data@3.119.0:minecraft-data/data/pc/1.18.2/protocol.json:L4542-L4780`; 1.19 `minecraft-data@3.119.0:minecraft-data/data/pc/1.19/protocol.json:L4792-L5032`; 1.19.2 `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.2/protocol.json:L4952-L5198`; 1.19.3 `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L4997-L5241`; 1.19.4 `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.4/protocol.json:L5220-L5472`; 1.20/1.20.1 `minecraft-data@3.119.0:minecraft-data/data/pc/1.20/protocol.json:L5199-L5451`; 1.20.2 `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L5453-L5709`; 1.20.3/1.20.4 `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L5723-L5987`; 1.20.5/1.20.6 `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L7147-L7421`; 1.21/1.21.1 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L7336-L7614`; 1.21.3 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L7831-L8123`; 1.21.4 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L7863-L8155`; 1.21.5 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L8252-L8544`; 1.21.6 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.6/protocol.json:L8556-L8854`; 1.21.8 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.8/protocol.json:L8556-L8854`; 1.21.9 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.9/protocol.json:L9686-L9994`; 1.21.11 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L9921-L10229`; 26.1 `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10172-L10484`.

“Body” below means packet bytes **after decoding the leading packet-ID VarInt**. NMP's public `raw` buffer contains ID + params after decompression, not an outer TCP frame (`minecraft-protocol@1.68.0:src/client.js:L82-L90`; `protodef@1.19.0:src/compiler.js:L110-L121`). `i32` is signed big-endian four bytes (`protodef@1.19.0:src/datatypes/numeric.js:L103-L111`). **V:** `map_chunk` begins with `x:i32,z:i32` in every row, so `x=readInt32BE(idWidth+0)` and `z=readInt32BE(idWidth+4)` relative to the ID-inclusive raw buffer. **V:** the same two-int premise is false as an X/Z assumption for `unload_chunk` from 1.20.2 onward: the first int is Z and the second X. `update_light` instead begins with two VarInts and has no fixed eight-byte coordinate prefix.

| Release/schema | `map_chunk` ID; first body fields | `unload_chunk` ID; first body fields | `update_light` first body fields |
|---|---|---|---|
| 1.18, 1.18.1 / `pc/1.18` | `0x22`; `x:i32, z:i32`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2400-L2511` | `0x1d`; `chunkX:i32, chunkZ:i32`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2329-L2341` | `chunkX:varint, chunkZ:varint`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2587-L2675` |
| 1.18.2 / `pc/1.18.2` | `0x22`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18.2/protocol.json:L2400-L2511` | `0x1d`; `chunkX:i32, chunkZ:i32`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18.2/protocol.json:L2329-L2341` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18.2/protocol.json:L2587-L2675` |
| 1.19 / `pc/1.19` | `0x1f`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19/protocol.json:L2523-L2634` | `0x1a`; `chunkX:i32, chunkZ:i32`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19/protocol.json:L2452-L2464` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19/protocol.json:L2710-L2798` |
| 1.19.2 / `pc/1.19.2` | `0x21`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.2/protocol.json:L2594-L2705` | `0x1c`; `chunkX:i32, chunkZ:i32`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.2/protocol.json:L2523-L2535` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.2/protocol.json:L2781-L2869` |
| 1.19.3 / `pc/1.19.3` | `0x20`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L2673-L2784` | `0x1b`; `chunkX:i32, chunkZ:i32`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L2602-L2614` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L2860-L2948` |
| 1.19.4 / `pc/1.19.4` | `0x24`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.4/protocol.json:L2782-L2893` | `0x1e`; `chunkX:i32, chunkZ:i32`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.4/protocol.json:L2711-L2723` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.4/protocol.json:L2969-L3057` |
| 1.20, 1.20.1 / `pc/1.20` | `0x24`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20/protocol.json:L2782-L2889` | `0x1e`; `chunkX:i32, chunkZ:i32`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20/protocol.json:L2711-L2723` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20/protocol.json:L2965-L3049` |
| 1.20.2 / `pc/1.20.2` | `0x25`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L3038-L3145` | `0x1f`; **`chunkZ:i32, chunkX:i32`**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L2966-L2978` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L3221-L3305` |
| 1.20.3, 1.20.4 / `pc/1.20.3` | `0x25`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L3185-L3292` | `0x1f`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L3112-L3124` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L3368-L3452` |
| 1.20.5, 1.20.6 / `pc/1.20.5` | `0x27`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L4469-L4576` | `0x21`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L4346-L4358` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L4643-L4727` |
| 1.21, 1.21.1 / `pc/1.21.1` | `0x27`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L4649-L4756` | `0x21`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L4526-L4538` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L4823-L4907` |
| 1.21.3 / `pc/1.21.3` | `0x28`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L5100-L5207` | `0x22`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L4977-L4989` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L5274-L5358` |
| 1.21.4 / `pc/1.21.4` | `0x28`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L5114-L5221` | `0x22`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L4991-L5003` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L5292-L5376` |
| 1.21.5 / `pc/1.21.5` | `0x27`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L5480-L5606` | `0x21`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L5357-L5369` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L5677-L5761` |
| 1.21.6 / `pc/1.21.6` | `0x27`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.6/protocol.json:L5563-L5702` | `0x21`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.6/protocol.json:L5440-L5452` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.6/protocol.json:L5773-L5857` |
| 1.21.8 / `pc/1.21.8` | `0x27`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.8/protocol.json:L5563-L5702` | `0x21`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.8/protocol.json:L5440-L5452` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.8/protocol.json:L5773-L5857` |
| 1.21.9 / `pc/1.21.9` | `0x2c`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.9/protocol.json:L6697-L6836` | `0x25`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.9/protocol.json:L6561-L6573` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.9/protocol.json:L6907-L6991` |
| 1.21.11 / `pc/1.21.11` | `0x2c`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L6932-L7071` | `0x25`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L6796-L6808` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L7142-L7226` |
| 26.1 / `pc/26.1` | `0x2d`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7148-L7287` | `0x25`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6997-L7009` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7358-L7442` |

**I — safe implementation rule.** Use the loaded schema's mapper and field descriptors, not these IDs as hard-coded constants. For `block_change`/`tile_entity_data`, decode the first eight payload bytes as the schema's packed position: signed 26-bit X, signed 26-bit Z, signed 12-bit Y (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L3616-L3635`). For `multi_block_change`, use signed 22/22/20 section coordinates and then parse the version-specific optional boolean and record array (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8603-L8640`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2056-L2097`). ProtoDef's bitfield reader consumes high bits sequentially from successive bytes (`protodef@1.19.0:src/datatypes/utils.js:L142-L166`), but using the compiled per-version parser for these compound packets is safer than duplicating signed-shift logic.

#### Eviction, bounds, compression, and disk policy (**I** except where cited)

* Key every column by `(epoch,dimension,x,z)`; a reset changes the dimension key before any new column is admitted. Evict on `unload_chunk` and on the exact world-switch branch used by core (`mineflayer@4.39.0:lib/plugins/blocks.js:L523-L580`).
* Enforce configurable `maxColumns`, `maxUncompressedBytes`, `maxCompressedBytes`, `maxBlockEntitiesPerColumn`, and `maxJournalEntriesPerColumn`. A byte-based LRU evicts base, light, block-entity, and delta records as one unit. Pinning the player's current column is a policy option, not a guarantee; if it cannot be retained, mark `worldComplete=false` and keep physics gated. Core refuses physics while `bot.blockAt(bot.entity.position)` is null (`mineflayer@4.39.0:lib/plugins/physics.js:L79-L90`).
* Validate array counts, chunk-data lengths, NBT depth/size, and dimension height against registry data before allocating. The current dimension's `minY`/`height` are derived only after registry/login handling (`mineflayer@4.39.0:lib/plugins/game.js:L66-L83`). Never infer a constant 256/384-high allocation for every version/server.
* A full-column record may store the original raw `map_chunk`, parsed light/block-entity sidecars, and a delta journal. Optional `gzip` or Brotli compression through Node's `node:zlib` is a storage choice; this audit provides **no measured ratio or CPU benefit**. Store uncompressed length and a checksum, and decompress asynchronously outside the ordered mutation critical section.
* `MemoryChunkStore` is the minimal implementation. `FileChunkStore` may use append-only versioned segments plus an atomically committed manifest; fsync/rename semantics and crash recovery must be tested. SQLite/RocksDB backends require new dependencies and are not claimed available in the installed probe. Disk eviction never silently turns a partial snapshot into a “complete replay.”

### D. Entities, players, vehicles, effects, and tab-list identity

| Packet family / audited presence | Persistent mutation and compaction key | Exact evidence |
|---|---|---|
| `spawn_entity` | Entity-incarnation base keyed by `(entityId,incarnation)`; retain UUID, registry type, absolute pose, velocity, head pitch, object data. Latest velocity uses `lpVec3`; older schemas use `vec3i16`. From 1.20.2 this is also the player-spawn path. | 1.18 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L1313-L1357`; 1.20.2 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L2038-L2086`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6149-L6197`; player/general construction at `mineflayer@4.39.0:lib/plugins/entities.js:L226-L238`. |
| `spawn_entity_living`, through 1.18.x | Legacy living-entity base with UUID/type/pose/head pitch/velocity; do not synthesize it on 1.19+, where the general spawn packet carries those entities. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L1383-L1427`; 1.19 complete mapper lacking the legacy name at `minecraft-data@3.119.0:minecraft-data/data/pc/1.19/protocol.json:L4792-L5032`; core cutoff comment/mutation at `mineflayer@4.39.0:lib/plugins/entities.js:L259-L283`. |
| `named_entity_spawn`, through 1.20.1 | Legacy player base keyed by entity ID + UUID. Player-info UUID→name must exist first or core ignores this spawn. 1.20.2+ uses `spawn_entity`. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L1453-L1485`; guard at `mineflayer@4.39.0:lib/plugins/entities.js:L215-L224`; 1.20.2 complete mapper at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L5453-L5709`. |
| `spawn_entity_experience_orb`, through 1.21.4 | Legacy orb base with position and count. It is absent from the 1.21.5 mapper; general `spawn_entity` handles subsequent orb state. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L4255-L4279`; 1.21.5 complete mapper at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L8252-L8544`; core comment/mutation at `mineflayer@4.39.0:lib/plugins/entities.js:L240-L257`. |
| `spawn_entity_painting`, 1.18.x target branch | Painting entity and block-position/title/direction side state. Later general entity handling applies; do not drop painting position merely because it is visual when `blockAt(...).painting` compatibility is required. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L1428-L1452`; painting maps and deletion at `mineflayer@4.39.0:lib/plugins/blocks.js:L27-L38,L413-L426`. |
| `entity_destroy` | Delete every listed entity incarnation and its pose/metadata/equipment/effect/passenger state; retain player-info independently. A later spawn of the same numeric ID starts a new incarnation. | 26.1 count + VarInt IDs at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8533-L8547`; core deletion at `mineflayer@4.39.0:lib/plugins/entities.js:L292-L303`. Singular `destroy_entity` is a 1.17 compatibility translation, not a 1.18–26.1 mapped packet (`mineflayer@4.39.0:lib/plugins/entities.js:L39-L43`; endpoint mappers cited above). |
| `rel_entity_move`, `entity_look`, `entity_move_look` | Ordered pose deltas: signed relative movement, latest yaw/pitch, onGround. Compact only after folding all deltas to a fixed absolute pose; never keep only the last relative packet. | 26.1 fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7734-L7791,L7835-L7855`; old 1.18 layouts at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2951-L3008`; core divisors/mutations at `mineflayer@4.39.0:lib/plugins/entities.js:L305-L335`. |
| `entity_teleport` | Absolute/relative pose depending on version. In 1.21.3+ it also carries delta velocity, float yaw/pitch, and `PositionUpdateRelatives`; the older packet has byte angles/onGround. It remains mapped alongside `sync_entity_position`, so do not delete its listener/state. | old at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L4021-L4053`; new at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L7353-L7401`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9517-L9565`; core handler at `mineflayer@4.39.0:lib/plugins/entities.js:L337-L349`. |
| `sync_entity_position`, 1.21.3+ | Absolute entity position + velocity + float yaw/pitch + onGround; a suitable overwrite-latest pose component, subject to live verification of server selection between this and `entity_teleport`. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L4900-L4944`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6880-L6924`; core mutation at `mineflayer@4.39.0:lib/plugins/entities.js:L351-L359`. |
| `move_minecart`, 1.21.3+ | Ordered entity movement steps. Each step has position, yaw, pitch, weight, and `movement` in 1.21.3 (`velocity` in 26.1); raw journal unless interpolation/step semantics are explicitly implemented. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L5724-L5766`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7792-L7834`. |
| `vehicle_move` | Absolute vehicle transform without an entity ID; associate with the currently mounted vehicle, not every entity. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7856-L7880`; mount/vehicle relations at `mineflayer@4.39.0:lib/plugins/entities.js:L750-L803`. |
| `entity_head_rotation`, `entity_velocity` | Independent overwrite-latest head yaw and velocity components; do not require a full pose packet to retain them. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8590-L8602,L8815-L8827`; core mutations at `mineflayer@4.39.0:lib/plugins/entities.js:L285-L290,L361-L366`. |
| `entity_metadata` | **Patch**, not a complete snapshot. Fold entries by numeric metadata key, retaining `{key,type,value}`; core merges values into existing metadata and derives crouch/sleep/elytra/air state. A latest-raw-only compactor is incorrect when two packets touch different keys. | 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8789-L8801`; metadata terminator at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L3917-L3923`; core merge/derived mutations at `mineflayer@4.39.0:lib/plugins/entities.js:L453-L549,L931-L944`; fallback oxygen at `mineflayer@4.39.0:lib/plugins/breath.js:L3-L19`. |
| `entity_equipment` | Fold by equipment slot, then emit all latest slots or retain the full journal. The wire array is top-bit terminated, not a simple VarInt-count array. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8828-L8857`; old shape at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3572-L3601`; array codec at `minecraft-protocol@1.68.0:src/datatypes/minecraft.js:L152-L180`; core slot updates at `mineflayer@4.39.0:lib/plugins/entities.js:L115-L124`. |
| `entity_update_attributes` (`update_attributes` legacy outside this range) | Fold properties by attribute key with value and complete modifier list; core merges keys rather than replacing the whole entity. Latest mapper maps keys to named attributes and modifiers have UUID/amount/operation. | 1.18 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L4054-L4110`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9799-L9897`; core merge at `mineflayer@4.39.0:lib/plugins/entities.js:L580-L593`. |
| `entity_effect`, `remove_entity_effect` | Effects keyed by entity ID + effect ID; add/update includes amplifier, duration, flags; removal deletes. Core retains only id/amplifier/duration, so raw flags are needed for full protocol fidelity. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9898-L9922,L8548-L8560`; core mutations at `mineflayer@4.39.0:lib/plugins/entities.js:L551-L578`. |
| `set_passengers`, `attach_entity` | Separate full-passenger-list state per vehicle from leash/attach state. Hydrate after all referenced entities exist. `set_passengers` uses VarInt entity ID + VarInt passenger IDs; `attach_entity` instead uses two signed i32 values. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8996-L9014,L8802-L8814`; core relation mutations at `mineflayer@4.39.0:lib/plugins/entities.js:L387-L398,L750-L822`. |
| `player_info`, `player_remove` | UUID-keyed tab/profile state. 1.18–1.19.2 uses a single mapped action; 1.19.3+ uses an action bitfield and adds `player_remove`. Fold add-profile, chat session, game mode, listed, latency, display name, hat, and list order independently. Core handles through display name but not the newer hat/order projections. `player_remove` deletes UUIDs in Mineflayer and removes NMP's per-player chat-validation entry (`minecraft-protocol@1.68.0:src/client/chat.js:L109-L113`). | legacy action at `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.2/protocol.json:L3445-L3601`; bitfield/remove boundary at `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L3512-L3526,L3527-L3647`; 26.1 actions/data at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8108-L8256`; remove at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8093-L8107`; core add/update/remove at `mineflayer@4.39.0:lib/plugins/entities.js:L608-L748`; legacy action switch at `mineflayer@4.39.0:lib/plugins/entities.js:L662-L735`. |
| `entity_status` | Usually an event, but status 55 swaps main/offhand equipment in core and is therefore state-bearing; status 9 also ends item use for the local player. Other status codes need only transient-event retention. | Core equipment swap at `mineflayer@4.39.0:lib/plugins/entities.js:L368-L379`; item-use mutation at `mineflayer@4.39.0:lib/plugins/inventory.js:L74-L79`; status fields, including the exceptional fixed `entityId:i32`, at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6867-L6878`. |
| `set_projectile_power`, 1.20.5+ | Entity/projectile keyed `id`; 1.20.5 carries vector `power:vec3f64`, while 26.1 carries scalar `accelerationPower:f64`. Raw side state because core has no listener. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L7134-L7146`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10005-L10017`; core entity listener list at `mineflayer@4.39.0:lib/plugins/entities.js:L39-L43,L99-L150,L215-L398,L453-L602,L735-L822`. |
| `tracked_waypoint`, 1.21.9+ | Track/update/untrack keyed by waypoint UUID when `hasUUID=true`, otherwise the schema's string ID; retain icon and typed location/chunk/azimuth data. It is persistent locator state, not a particle. | First audited definition at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.9/protocol.json:L9532-L9667`; latest at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10018-L10153`. |

**Exclusions with justification (V for core behavior, I for persistence classification).** `animation`, `collect`, `damage_event`, `hurt_animation`, entity sounds, and ordinary `entity_status` values emit hurt/collect/animation notifications but do not alter the persistent core entity model; their sources are `mineflayer@4.39.0:lib/plugins/entities.js:L133-L155,L368-L385`. They can be omitted from a state-only replay, but not from an event-history replay. `bed` and `spawn_entity_weather` listeners remain in core for legacy protocols (`mineflayer@4.39.0:lib/plugins/entities.js:L126-L131,L594-L602`) but are not mapped in the audited 1.18/26.1 PLAY mappers (`minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L4542-L4780`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10172-L10484`).

#### Entity-ID raw offsets across all schemas

**V:** for every row, the first `entity_metadata` and `spawn_entity` payload field is `entityId:varint`. Read it at payload offset zero with a partial-read-aware VarInt decoder; its byte width is data-dependent, not a fixed one/four-byte field. The packet-ID width is a separate preceding VarInt. **V exceptions:** `entity_status` and `attach_entity` use fixed `entityId:i32` (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6867-L6878,L8802-L8814`), PLAY `login.entityId` is i32 (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7443-L7453`), and `entity_destroy` starts with a VarInt array count followed by VarInt IDs (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8533-L8547`).

| Release/schema | `entity_metadata` ID + first field evidence | `spawn_entity` first field evidence |
|---|---|---|
| 1.18, 1.18.1 / `pc/1.18` | `0x4d`, `entityId:varint`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3533-L3545` | `entityId:varint`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L1313-L1357` |
| 1.18.2 / `pc/1.18.2` | `0x4d`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18.2/protocol.json:L3533-L3545` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18.2/protocol.json:L1313-L1357` |
| 1.19 / `pc/1.19` | `0x4d`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19/protocol.json:L3775-L3787` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19/protocol.json:L1499-L1547` |
| 1.19.2 / `pc/1.19.2` | `0x50`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.2/protocol.json:L3892-L3904` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.2/protocol.json:L1537-L1585` |
| 1.19.3 / `pc/1.19.3` | `0x4e`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L3929-L3941` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L1632-L1680` |
| 1.19.4 / `pc/1.19.4` | `0x52`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.4/protocol.json:L4034-L4046` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.4/protocol.json:L1741-L1789` |
| 1.20, 1.20.1 / `pc/1.20` | `0x52`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20/protocol.json:L4030-L4042` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20/protocol.json:L1741-L1789` |
| 1.20.2 / `pc/1.20.2` | `0x54`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L4286-L4298` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L2038-L2086` |
| 1.20.3, 1.20.4 / `pc/1.20.3` | `0x56`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L4465-L4477` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L2168-L2216` |
| 1.20.5, 1.20.6 / `pc/1.20.5` | `0x58`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L5909-L5921` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L3573-L3621` |
| 1.21, 1.21.1 / `pc/1.21.1` | `0x58`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L6089-L6101` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L3743-L3791` |
| 1.21.3 / `pc/1.21.3` | `0x5d`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L6701-L6713` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L4192-L4240` |
| 1.21.4 / `pc/1.21.4` | `0x5d`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L6733-L6745` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L4206-L4254` |
| 1.21.5 / `pc/1.21.5` | `0x5c`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L7102-L7114` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L4597-L4645` |
| 1.21.6 / `pc/1.21.6` | `0x5c`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.6/protocol.json:L7195-L7207` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.6/protocol.json:L4680-L4728` |
| 1.21.8 / `pc/1.21.8` | `0x5c`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.8/protocol.json:L7195-L7207` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.8/protocol.json:L4680-L4728` |
| 1.21.9 / `pc/1.21.9` | `0x61`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.9/protocol.json:L8325-L8337` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.9/protocol.json:L5713-L5761` |
| 1.21.11 / `pc/1.21.11` | `0x61`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L8560-L8572` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L5948-L5996` |
| 26.1 / `pc/26.1` | `0x63`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8789-L8801` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6149-L6197` |

#### Bounded entity compaction and replay synthesis (**I**, with verified mutation constraints)

```text
ABSENT ──spawn──► ALIVE(n) ──despawn──► ABSENT
                   │  └──────new spawn same numeric ID──────► ALIVE(n+1)
                   ├─ move/look/teleport/sync ─► update fixed pose
                   ├─ metadata/equipment/attributes ─► merge by key/slot
                   ├─ effect add/remove ─► mutate effect set
                   └─ passengers/attach ─► replace corresponding relation
ALIVE(n) state is publishable only after spawn base + all folded patches exist
```

| Mode | Stored state | Guarantee / explicit loss |
|---|---|---|
| `none` | Ordered raw journal for every state-bearing D packet, bounded by count/bytes; no movement compaction. | Closest to source-observable state and event order. If the bound truncates a spawn or any non-associative patch, the snapshot is incomplete; never silently jump to a later pose without its base. |
| `players-only` | Raw journal for non-players; for player entities retain spawn/profile base, fixed pose, folded metadata/equipment/attributes/effects/passengers, and a bounded raw fallback. | Compacts only entities positively identified as players from the player-spawn/registry path. Numeric entity ID alone is not a type proof. Historical movement/animation events are intentionally not reproduced. |
| `compact-all` | Same normalized representation for every live entity, plus per-component raw overwrite where available and raw journal for `move_minecart`, waypoints, unknown packets, or encoder failure. | Feasible only for current-state hydration, not event-history equivalence. Any unhandled metadata value, item component, attribute, or relative-flag case forces `raw-fallback` or `complete=false`. |

1. **Pose folding.** Start with the spawn's absolute transform; apply relative moves in sequence, replace on absolute teleport/sync, and independently fold look/head yaw/velocity/onGround. For Tier2, store the effective values produced by the actual handlers (which do not apply every wire onGround/velocity field), and retain those raw fields separately for an extended/vanilla model (`mineflayer@4.39.0:lib/plugins/entities.js:L305-L359`). Re-emit the original spawn to establish type/UUID/objectData, then a synthetic absolute pose. Pre-1.21.3 uses the old absolute teleport shape; 1.21.3+ can use `sync_entity_position`. Serialize normalized radians back to the version's angle representation with Mineflayer's explicit conversions rather than writing radians into float-degree or byte fields (`mineflayer@4.39.0:lib/conversions.js:L6-L20,L22-L35`). The old/new shapes and core handlers are cited in D. **U:** a live test must prove server/proxy use of `entity_teleport` versus `sync_entity_position`; core's old teleport handler still converts `packet.yaw/pitch` with byte-angle helpers even though the 1.21.3+ schema makes them floats (`mineflayer@4.39.0:lib/plugins/entities.js:L337-L358`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L7353-L7401`).
2. **Metadata folding.** Merge `{key,type,value}` by numeric key and deterministically serialize ascending keys, followed by the `0xff` terminator. Core itself merges by key (`mineflayer@4.39.0:lib/plugins/entities.js:L936-L944`); the wire terminator/serializer is at `minecraft-protocol@1.68.0:src/datatypes/minecraft.js:L116-L149`. Do not keep only the newest raw metadata packet.
3. **Equipment/attributes/effects.** Merge equipment by slot, attributes by key with complete modifiers, and effects by effect ID. Emit after spawn/pose. **V raw-capture caveat:** NMP's top-bit-terminated equipment reader clears each continuation bit **in the input Buffer** (`minecraft-protocol@1.68.0:src/datatypes/minecraft.js:L152-L169`). A byte-exact recorder must clone before that parser or reserialize parsed equipment; a post-parse `raw.entity_equipment` Buffer is not guaranteed to be the original wire bytes.
4. **Players.** Replay UUID add-profile information before legacy `named_entity_spawn`, because core explicitly ignores a named spawn without a UUID mapping (`mineflayer@4.39.0:lib/plugins/entities.js:L215-L223`). Keep player-info alive independently of entity despawns; `player_remove`, not `entity_destroy`, is the tab-profile deletion (`mineflayer@4.39.0:lib/plugins/entities.js:L292-L303,L737-L748`).
5. **Relations.** Emit every spawn before `set_passengers`/attach records so `fetchEntity` cannot create placeholder entities with missing type/UUID. The placeholder constructor is at `mineflayer@4.39.0:lib/plugins/entities.js:L931-L933`; relation handlers are at `mineflayer@4.39.0:lib/plugins/entities.js:L750-L822`.
6. **Self entity.** PLAY `login` already creates `bot.entity`; do not spawn a duplicate self from another entity record (`mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`). Apply self metadata/equipment/attributes/effects and the authoritative local-player transform through their own singleton paths.
7. **Raw-overwrite fallback.** Where a packet is genuinely a full replacement for one component, retaining its latest raw form is valid; where it is a delta (`entity_metadata`, relative movement, multi-slot equipment patches), raw-latest alone is not. Encoder failure is fatal to compact-all completeness, not a reason to emit approximate metadata.

### E. Player inventory, windows, cursor, trades, and interaction accounting

| Packet | Persistent recorder treatment | Exact evidence |
|---|---|---|
| `open_window`, `open_horse_window` | Create the active window descriptor before exposing it: ID, inventory type/title; horse also slot count and entity ID. Preserve an early `window_items` buffer or normalize to open→full-items because core supports both arrival orders. | 1.18 fields at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2107-L2123,L2374-L2390`; latest fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7072-L7088,L7899-L7915`; open/buffer logic at `mineflayer@4.39.0:lib/plugins/inventory.js:L717-L750,L820-L851`. |
| `window_items` | Full checkpoint for one window: `stateId`, all slots, `carriedItem` cursor. Store every subsequent slot/cursor delta after it. Core also updates its global `stateId` from this packet. | 1.18 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2124-L2150`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6545-L6571`; state-ID listeners at `mineflayer@4.39.0:lib/plugins/inventory.js:L30-L38`; slot/cursor mutation at `mineflayer@4.39.0:lib/plugins/inventory.js:L820-L851`. |
| `set_slot` | Ordered slot patch with window ID, `stateId`, signed slot, item. Window 0 routes to player inventory; a `windowId=-1` cursor update requires a separately verified adapter because core otherwise selects only window 0/currentWindow and returns on mismatch. Core updates global `stateId` even when the packet targets another window. | 1.18 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2168-L2188`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6589-L6609`; routing and trailing-close behavior at `mineflayer@4.39.0:lib/plugins/inventory.js:L777-L799`. |
| `set_player_inventory`, mapped from 1.21.3 in the installed schemas | Server-initiated player-inventory slot patch using vanilla inventory indices. Core maps hotbar 0–8→window 36–44, armor 36–39→window 8–5, offhand 40→45. **The source comment saying “1.21.9+” is not the schema cutoff:** 1.21.3 and 1.21.4 mappers already contain it. | first audited boundary at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L6927-L6939`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9015-L9027`; mapping/mutation at `mineflayer@4.39.0:lib/plugins/inventory.js:L800-L814`. |
| `set_cursor_item`, 1.21.3+ | Independent overwrite-latest cursor. Core 4.39.0 has no listener for it, so emitting it alone will **not** hydrate `bot.inventory.selectedItem`; an adapter must apply the cursor or synthesize an equivalent full `window_items.carriedItem` update without losing slots/stateId. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L6666-L6674`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8766-L8774`; complete inventory listener registrations at `mineflayer@4.39.0:lib/plugins/inventory.js:L34-L38,L74-L102,L707-L851`; cursor updates that core does handle at `mineflayer@4.39.0:lib/plugins/inventory.js:L843-L850`. |
| `close_window` + serverbound close | Deactivate the current window but preserve player inventory. Record who initiated closing: only core's client-side `closeWindow` establishes `lastClosedWindow`, which routes trailing slot sync into player inventory. | server fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6536-L6544`; outbound fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10834-L10842`; client close state at `mineflayer@4.39.0:lib/plugins/inventory.js:L433-L455`; server close at `mineflayer@4.39.0:lib/plugins/inventory.js:L751-L756`; trailing sync at `mineflayer@4.39.0:lib/plugins/inventory.js:L784-L840`. |
| `craft_progress_bar` | Per-window/property latest value. Furnace properties 0–3 become fuel/progress; enchantment properties 0–9 become levels/seed/enchantment options. These specialized states exist only after their open helper attaches a listener. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6572-L6588`; furnace mutation at `mineflayer@4.39.0:lib/plugins/furnace.js:L21-L39,L43-L73`; enchantment mutation at `mineflayer@4.39.0:lib/plugins/enchantment_table.js:L15-L27,L30-L72`. |
| `trade_list` (and legacy registered trade channel) | Per-window offers plus villager level/experience/regular/restock. Store offers and selection separately; core attaches `gotTrades` only during `openVillager`, so raw replay alone does not prove specialized villager readiness. | 1.18 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2869-L2950`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7620-L7733`; attachment/mutation at `mineflayer@4.39.0:lib/plugins/villager.js:L61-L89,L98-L123`. |
| `set_cooldown` | Cooldown keyed by item ID in older protocols and cooldown-group string in newer protocols, with ticks. Core uses it only to finish/cancel current item use and does not maintain a cooldown map. | old at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2189-L2201`; new at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L4678-L4690`; core mutation at `mineflayer@4.39.0:lib/plugins/inventory.js:L96-L102`. |
| `craft_recipe_response`, `nbt_query_response`, `chat_suggestions` | Correlated responses, not standalone persistent inventory/world state. Retain only with their outstanding request and request ID/window ID; do not replay a stale response as a new server push. | recipe response at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7947-L7959`; NBT response at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9487-L9498`; chat suggestions at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6626-L6641`. |
| `tab_complete` P | Request-scoped transaction/start/length/matches. Core writes a completion request then waits for the next same-named event and returns `matches`; this is not a persistent singleton. Store `{requestOrdinal,transactionId,response}` only for an in-flight UI snapshot. | 1.18 response fields at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L1914-L1955`; request/wait at `mineflayer@4.39.0:lib/plugins/chat.js:L188-L206`; queued-command barrier rationale at `mineflayer@4.39.0:lib/plugins/chat.js:L145-L162`. |

#### Tier1/Tier2 outbound reconciliation, `stateId`, and interaction sequences

Here **Tier1** means the loader with zero internal plugin bodies and **Tier2** means default internals, matching the architectural labels established by direct loader analysis; the labels are not upstream terminology (`mineflayer@4.39.0:lib/loader.js:L66-L102`; `mineflayer@4.39.0:lib/plugin_loader.js:L15-L43`). The reconciliation algorithm is **I**; the mutation facts are **V**.

| Concern | Verified behavior | Recorder/hydration rule |
|---|---|---|
| Two state tracks | Tier2 computes `changedSlots` by calling `window.acceptClick` **before** serializing a state-ID click, then sends `stateId`, changed slots, and predicted cursor (`mineflayer@4.39.0:lib/plugins/inventory.js:L572-L638`). Tier1 has no such core inventory model. Inbound `window_items`/`set_slot` mutate server-observed slots (`mineflayer@4.39.0:lib/plugins/inventory.js:L777-L851`). | Keep `authoritativeWindows` from S→C packets and a separate `predictionOverlay` from C→S writes/local mutation hooks. Never promote outbound changed slots to authoritative state. At a server full-state packet, drop that window's older prediction overlay and replay subsequent deltas. |
| Outbound payload sufficiency | 1.18 clicks carry full `slot` values for changed slots/cursor (`minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L5099-L5148`); 26.1 instead carries optional `HashedSlot` for both (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10777-L10832`). | A raw outbound log is insufficient to reconstruct authoritative item components, especially with hashes. Persist parsed predictions only as hints and require the inbound full/delta stream for exact inventory. |
| `stateId` lifetime | Core initializes `stateId=-1`, then assigns every `window_items.stateId` and `set_slot.stateId` through listeners registered before the main slot handlers (`mineflayer@4.39.0:lib/plugins/inventory.js:L30-L38`). Clicks send that single current value (`mineflayer@4.39.0:lib/plugins/inventory.js:L628-L638`). | Store the arrival-ordered base/deltas needed to reproduce the **last received** state ID; do not choose the numerically largest ID, deduplicate equal IDs, or maintain only one ID per window when reproducing core's global variable. A forced resync deliberately sends `stateId:-1` (`mineflayer@4.39.0:lib/plugins/inventory.js:L853-L869`). |
| Legacy transactions | `transactionPacketExists` ends at 1.16.5 in installed feature data (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L1218-L1225`). Core's action-number/transaction queue is therefore not the 1.18+ reconciliation mechanism (`mineflayer@4.39.0:lib/plugins/inventory.js:L32-L39,L509-L556`). | Do not invent transaction ACKs or action IDs in the target range. Use outbound ordinal + window ID + sent stateId for pending-click bookkeeping; inbound arrival order resolves/rebases it. |
| Held slot | Server `held_item_slot` calls `setQuickBarSlot`; that method mutates `quickBarSlot`, writes serverbound `held_item_slot`, and emits the held-item event (`mineflayer@4.39.0:lib/plugins/inventory.js:L712-L715`; `mineflayer@4.39.0:lib/plugins/simple_inventory.js:L51-L60`). | Assign one recorder ordinal to both directions. On either inbound slot or observed outbound slot intent, update `effectiveSelectedSlot` in arrival/write order; also retain `lastServerSelectedSlot` separately. Hydrate the effective slot with outbound writes muted so core's echo is not sent. Pending intent is not proof that the server accepted it. |
| Use-item sequence | Core's private `sequence` starts at zero and increments before each modern `use_item`; it is sent with hand and rotation (`mineflayer@4.39.0:lib/plugins/inventory.js:L29-L31,L120-L141`). The serverbound schema confirms those fields (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L11742-L11767`). | Store `(outboundOrdinal,sequence,hand,action)` for pending ACK interpretation and preserve the last emitted sequence so the next live use item is N+1; do not resend old use-item packets or let the new plugin's counter restart at zero during hydration. The recorder's global seq and inventory `stateId` are different namespaces. |
| Place/dig sequence and ACK | Core modern block-place branches currently write `sequence:0` (`mineflayer@4.39.0:lib/plugins/inventory.js:L221-L241`; `mineflayer@4.39.0:lib/plugins/generic_place.js:L74-L85`), and item deactivation writes `block_dig.sequence=0` (`mineflayer@4.39.0:lib/plugins/inventory.js:L145-L158`). Wire `block_place` and `block_dig` both have a trailing VarInt sequence; clientbound `acknowledge_player_digging` has only `sequenceId` (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L11181-L11200,L11692-L11740,L6242-L6249`). | Sequence zero is not a unique key. Match ACKs by server arrival plus an outbound FIFO/action context, and retain unresolved ambiguity when multiple zero-sequence actions are pending. Core has no `acknowledge_player_digging` listener in digging/blocks (`mineflayer@4.39.0:lib/plugins/digging.js:L8-L263`; `mineflayer@4.39.0:lib/plugins/blocks.js:L242-L469`), so no core mutation should be invented for it. |
| Cursor | Full window items carries a cursor; `set_cursor_item` has no core listener, and `set_slot` has no special `windowId=-1` route in core (E citations above). | Store cursor in every `WindowState`; hydration must use an adapter or a synthesized full carried-item update. Raw packet replay alone is not exact Tier2 cursor hydration on 1.21.3+ or for a `-1` cursor update. |
| Close/trailing sync | Core client close copies player slots, sets `lastClosedWindow`, and clears currentWindow; server close only clears currentWindow (`mineflayer@4.39.0:lib/plugins/inventory.js:L433-L455,L751-L756`). | Persist close initiator and the closed window shape until no trailing sync can arrive. To reproduce Tier2 trailing routing, restore that descriptor through the same muted client-close path or an explicit adapter; replaying only S→C close is insufficient. |

#### Inventory hydration order and failure gates (**I**)

1. Hydrate window 0 full items/cursor first, then its later slot deltas; apply `set_player_inventory` through core's index map. Set effective quick-bar slot only after the referenced slots exist; an uninitialized `null` selection remains `null` rather than being defaulted to slot 0.
2. For a currently open window, emit open/open-horse, then the full item checkpoint, then later slot/property/trade/cursor deltas. This normalized order exercises core's `prepareWindow` path without depending on whether the original items arrived early (`mineflayer@4.39.0:lib/plugins/inventory.js:L717-L750`).
3. Do not reopen a window closed by the boundary. Preserve only its effects on player inventory and, when required for future trailing packets, the recorded client-close descriptor.
4. Replay pending outbound interactions as **metadata only**: no clicks, placements, digs, held-slot echoes, respawn commands, or creative writes are sent again. New inbound state after the boundary rebases predictions in recorder order.
5. `stateId` equality is not a dedup rule; recorder `(epoch,seq)` is. Likewise interaction sequence, teleport ID, transaction ID, and window ID are protocol-scoped fields, not global event identities.

**Digging/placement prediction boundary (V behavior, I storage consequence).** Finishing a dig writes the finish packet, clears the target, and optimistically sets the block to air (`mineflayer@4.39.0:lib/plugins/digging.js:L143-L159`). Keep such local predictions in a separate point overlay until an inbound block/column update resolves them; do not write them into authoritative chunks. `targetDigBlock`, `targetDigFace`, timers, and `lastDigTime` are local state (`mineflayer@4.39.0:lib/plugins/digging.js:L12-L17,L212-L218`); cancel in-flight timers for hydration rather than firing another dig, and mark behavioral continuation incomplete if an application requires an active dig. Placement tracks per-destination in-flight counts and waits for reference/destination block updates (`mineflayer@4.39.0:lib/plugins/place_block.js:L5-L45`); these unresolved promises cannot be reconstructed from persistent world packets alone and require an application-level checkpoint or explicit cancellation.

### F. Dimension, login, configuration, transfer, and death reset rules

| Trigger | Verified state transition | Recorder rule (**I**, except explicitly noted) |
|---|---|---|
| Fresh TCP/HANDSHAKING | NMP's normal login handshake writes `nextState:2`, switches to LOGIN, then sends `login_start` (`minecraft-protocol@1.68.0:src/client/setProtocol.js:L15-L41`). | Increment `connectionEpoch`; clear every prior world/entity/window/config generation. Carry only explicitly requested client settings/identity and cookies belonging to a verified transfer context. Never mix packet seq or entity/window IDs across epochs. |
| Initial `success` → CONFIGURATION, 1.20.2+ | NMP writes `login_acknowledged`, enters CONFIGURATION, sends settings, then installs known-pack/code-of-conduct/finish handlers (`minecraft-protocol@1.68.0:src/client/play.js:L32-L47,L49-L86`). | Start `configurationGeneration=0`; collect A state before allowing PLAY `login`. No world snapshot is publishable during this phase. For pre-1.20.2, go directly to PLAY and let login's codec initialize the registry (`minecraft-protocol@1.68.0:src/client/play.js:L44-L47`). |
| PLAY `start_configuration` | NMP writes `configuration_acknowledged` while still PLAY, then sets CONFIGURATION and sends settings again (`minecraft-protocol@1.68.0:src/client/play.js:L49-L73`). Mineflayer disables physics on this packet (`mineflayer@4.39.0:lib/plugins/physics.js:L492-L498`). | Increment configuration generation; quarantine the old PLAY snapshot, clear pending request correlations and old configuration registries/tags/features, and stop publication/physics. Keep cookies/client identity. Require new finish→PLAY→login initialization before reusing world state. |
| C `finish_configuration` | NMP writes the empty finish ACK before setting PLAY (`minecraft-protocol@1.68.0:src/client/play.js:L82-L86`). | Replay configuration dependencies first, then the finish barrier. The ACK is suppressed during historical hydration; state transition still occurs in the virtual client. A supplied virtual client that did not run `success` needs an explicit equivalent driver—packet emission alone does not prove these NMP once-listeners exist. |
| PLAY `login` | Core creates/switches world, clears players/entities and creates self, updates game/registry, closes buffered/current window state, and starts the physics interval with `shouldUsePhysics=false` (`mineflayer@4.39.0:lib/plugins/blocks.js:L549-L561`; `mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`; `mineflayer@4.39.0:lib/plugins/game.js:L100-L116`; `mineflayer@4.39.0:lib/plugins/inventory.js:L760-L769`; `mineflayer@4.39.0:lib/plugins/physics.js:L485-L491`). | Increment `playGeneration`; clear all server-scoped keyed state before applying the new base, including scoreboards/teams/boss bars/titles/tab list/recipes/advancements that those individual core plugins do **not** reset themselves (`mineflayer@4.39.0:lib/plugins/scoreboard.js:L3-L75`; `mineflayer@4.39.0:lib/plugins/team.js:L6-L90`; `mineflayer@4.39.0:lib/plugins/boss_bar.js:L3-L63`). A fresh virtual bot avoids stale-core-state differences. |
| `respawn`, changed dimension/world | Core compares the previous dimension/world and unloads all columns on a world switch (`mineflayer@4.39.0:lib/plugins/blocks.js:L509-L580`). Health marks not-alive and physics disables itself (`mineflayer@4.39.0:lib/plugins/health.js:L6-L9`; `mineflayer@4.39.0:lib/plugins/physics.js:L478-L484`). | Increment dimension generation and atomically evict chunks/block entities/predicted block overlays. Do not infer that core clears all remote entities/player-info or inventory on respawn; it does not register such a reset (`mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`; `mineflayer@4.39.0:lib/plugins/inventory.js:L759-L776`). Wait for authoritative spawn/destroy/window packets. |
| `respawn`, same world + copy metadata | Core has an early return intended to preserve chunks when world name and `copyMetadata===true` match (`mineflayer@4.39.0:lib/plugins/blocks.js:L567-L575`). However 1.20.5+ schema declares `copyMetadata:u8`, not bool (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L5685-L5697`; latest same at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8577-L8589`). | **V:** numeric `1` is not strict-equal to `true` in the source check. **U:** test actual core behavior on each target rather than assuming retention. Recorder can preserve its semantic snapshot until the observed core branch is reproduced, but must mark the same-world/copyMetadata replay gate unresolved. |
| `update_health<=0` → respawn request → `respawn` | Health sets `isAlive=false`, emits death, and may write `client_command`; physics disables on death/respawn (`mineflayer@4.39.0:lib/plugins/health.js:L24-L45`; `mineflayer@4.39.0:lib/plugins/physics.js:L478-L484`). | Clear in-flight digs, placements, item use, pending clicks/teleports and prediction overlays at the observed death/reset policy; do not clear persistent inventory or titles without a packet/reset rule. Do not replay the old respawn command during hydration. |
| `transfer` C/P, 1.20.5+ | NMP core does not automatically reconnect; its transfer example closes, waits for end, and creates a new client (`minecraft-protocol@1.68.0:examples/client_transfer/client_transfer.js:L22-L39`). The packet has host/port (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L4822-L4834`). | Commit the old epoch, then start a fresh epoch with only transfer-scoped cookies/settings. Do not hydrate old registries/world/entities into the new endpoint. Vanilla transfer handshake intent is 3; stable protocol revision 3488593, Handshake/Transfer sections, https://minecraft.wiki/w/Java_Edition_protocol/Packets?oldid=3488593 (accessed 2026-12-14). NMP's ordinary intent-2 helper therefore needs an explicit transfer-aware driver. |
| `kick_disconnect` / socket end | Core emits `kicked(reason,true/false)` on those packets; `bot.quit` separately delegates to `bot.end` (`mineflayer@4.39.0:lib/plugins/kick.js:L3-L13`). | Mark the epoch terminal and retain only an explicit offline snapshot. Disconnect reason/chat is terminal metadata, not a packet to replay into a live bot. |

**Protocol-local reset distinction.** Core's use-item `sequence` is initialized once at injection and its login/respawn handlers do not reset it (`mineflayer@4.39.0:lib/plugins/inventory.js:L29-L38,L759-L776`); chunk-batch averaging variables likewise sit outside the login/world-switch handlers (`mineflayer@4.39.0:lib/plugins/blocks.js:L277-L300,L549-L580`). **I:** for same-client configuration/login continuation, preserve these counters unless an observed implementation resets them; for a fresh TCP/bot, initialize documented defaults. Whether a new backend accepts continued interaction sequence values is **U** and belongs in U9 rather than being assumed.

**Hypixel/Velocity/Bungee policy.** **V:** NMP's configuration comments explicitly note that some servers, including Hypixel, wait for Client Information (`minecraft-protocol@1.68.0:src/client/play.js:L56-L72`), and Mineflayer explicitly disables physics during proxy reconfiguration (`mineflayer@4.39.0:lib/plugins/physics.js:L492-L498`). **I:** reset on observed `start_configuration`/login/new TCP markers, not on the `serverBrand` string. **U:** Hypixel, Velocity, and Bungee deployments differ: test configuration re-entry, same-name login, plugin-channel proxy handoff, kick/reconnect, cookie reuse, and whether a second PLAY login arrives before declaring any of them compatible. Arbitrary `bungeecord:main` payloads remain opaque channel data unless a separately versioned channel contract is supplied; no reset is inferred merely from a channel name.

### G. Additional persistent keyed/UI state often omitted by chunk+entity recorders

| Packet family | Recorder treatment | Exact evidence |
|---|---|---|
| `scoreboard_objective` | Key by objective name; action 0 create, 1 delete, 2 title/update. Retain display type plus newer number format/styling even though core's simpler model does not expose all of it. Display-slot assignment is separate. | 1.18 fields at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3636-L3676`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8901-L8995`; core mutations at `mineflayer@4.39.0:lib/plugins/scoreboard.js:L7-L39`. |
| `scoreboard_display_objective` | Overwrite objective per display position; deleting an objective also removes its displayed position in core. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8776-L8788`; `mineflayer@4.39.0:lib/plugins/scoreboard.js:L16-L29,L63-L74`. |
| `scoreboard_score`, `reset_score` | Older score packets use action set/remove and key `(objective,item)`. From 1.20.5 the set packet has no `action`; `reset_score` removes an entity's scores, optionally only for one objective. Preserve display name/number format. **Compatibility gap:** core 4.39.0 still requires `packet.action===0/1`, so a no-action latest score packet does not perform its old mutations. | old at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3840-L3869`; boundary definitions at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L5669-L5684,L6270-L6314`; latest at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8561-L8576,L9226-L9270`; core checks at `mineflayer@4.39.0:lib/plugins/scoreboard.js:L41-L61`. |
| `teams` (not target `scoreboard_team`) | Key by team name; add/remove/change/join/leave modes mutate properties and member→team map. Preserve all visibility/collision/formatting/prefix/suffix fields, including anonymous container fields. | 1.18 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3696-L3839`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9028-L9225`; feature-selected listener and mutation at `mineflayer@4.39.0:lib/plugins/team.js:L3-L90`. |
| `boss_bar` (not target `bossbar`/`boss_bar_update`) | Key by UUID; action add/remove/health/title/style/flags. A removal deletes the keyed bar. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6319-L6401`; aliases and mutations at `mineflayer@4.39.0:lib/plugins/boss_bar.js:L14-L63`; target PLAY mapper at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10172-L10484`. |
| `set_title_text`, `set_title_subtitle`, `set_title_time`, `clear_titles` | Track current title, subtitle, and timing independently; clear is not a text overwrite. To continue a live UI, store receive timestamp plus fade/stay/fade-out ticks and compute remaining time at hydration; exact scheduler behavior is **U**. Core emits events but does not retain a title object. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9280-L9288,L9328-L9353,L6466-L6474`; core event-only handling at `mineflayer@4.39.0:lib/plugins/title.js:L12-L36`. |
| `advancements` | Apply `reset` before the same packet's maps; add/update advancement definitions keyed by ID, remove `identifiers[]`, and merge progress/criteria. Retain `showAdvancements` where present. Keep the latest reset base and subsequent deltas. | 1.18 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L1530-L1738`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9604-L9798`. |
| `select_advancement_tab` | Overwrite selected optional advancement-tab ID for UI replay; it does not change advancement progress. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8641-L8652`. |
| `camera`, `face_player` | Optional camera/UI model: current camera entity ID and latest look-at instruction with entity/position target. Core has no direct listener, so raw replay does not establish a Mineflayer camera property. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8257-L8307,L8735-L8743`; core physics/entity listener registrations cited in D and at `mineflayer@4.39.0:lib/plugins/physics.js:L314-L329,L367-L454`. |
| `enter_combat_event`, `end_combat_event`, `death_combat_event` | Optional combat/death-screen state: active flag, duration, player ID, death message until respawn. Health state alone does not preserve the death message. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8067-L8092`. |
| `clear_dialog`, `show_dialog` C/P | Optional current-dialog state: show replaces, clear removes. CONFIGURATION show carries anonymous NBT; PLAY show uses a registry-entry holder, so phase must be retained. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5018-L5021,L5624-L5632,L10154-L10171`; C/P mapper membership at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5633-L5703,L10172-L10484`. |
| `open_book`, `open_sign_entity` | Optional active-editor state (hand, or sign position/front side). Core sign handling emits `signOpen` but stores no editor object; omit only when UI replay is out of scope. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7881-L7898,L7916-L7928`; core sign event at `mineflayer@4.39.0:lib/plugins/blocks.js:L447-L450`. |
| `player_chat`, `profileless_chat`, `system_chat`, `hide_message`, `reset_chat`, and legacy `message_header` | For a chat-UI replay, retain an ordered transcript, signature-chain headers, and deletion markers keyed by message ID/signature; reset-chat clears it. Mineflayer's chat plugin only parses/emits and has no transcript array, but NMP signed-chat state is persistent: player chain integrity, last-seen/last-rejected messages, a 128-entry signature cache, 1024-entry report history, and outbound signature state. Restore `ChatProtocolState` rather than calling all chat cosmetic. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6843-L6866,L7977-L8066,L9461-L9473,L6750-L6776,L5544-L5547`; legacy header fields at `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.2/protocol.json:L4913-L4951`; Mineflayer emission at `mineflayer@4.39.0:lib/plugins/chat.js:L111-L143`; NMP state/mutations at `minecraft-protocol@1.68.0:src/client/chat.js:L21-L47,L49-L141,L143-L235,L236-L300,L586-L634`. |
| `chat_preview`, `should_display_chat_preview` | Preview response is keyed by `queryId` with optional message; the boolean is an overwrite-latest chat-preview UI preference. NMP also keeps `pendingChatRequest` and increments `lastPreviewRequestId`, so restore/cancel that correlation rather than replaying a response into a new signed message. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.19/protocol.json:L2034-L2049,L3753-L3761`; 1.19.2 corresponding definitions at `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.2/protocol.json:L2072-L2087,L3870-L3878`; NMP pending/outgoing behavior at `minecraft-protocol@1.68.0:src/client/chat.js:L378-L384,L462-L490`. |
| `action_bar` | One-shot overlay event with no timing field; do not invent a persistent duration. Retain only for event/UI history. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8669-L8677`. |

**Cosmetic/control exclusions, explicitly justified.** `world_particles`, `world_event`, `named_sound_effect`, `sound_effect`, `entity_sound_effect`, and ordinary `stop_sound` are presentations/events, not later-readable Mineflayer world state; core sound/particle listeners immediately emit constructs/events (`mineflayer@4.39.0:lib/plugins/particle.js:L3-L8`; `mineflayer@4.39.0:lib/plugins/sound.js:L5-L48`). `keep_alive`, `ping`, `ping_response`, `pong`, and bundle framing are live control/correlation and must be handled, but are not hydrated as historical world values (`minecraft-protocol@1.68.0:src/client/keepalive.js:L9-L23`; `mineflayer@4.39.0:lib/plugins/game.js:L142-L147`). LOGIN `encryption_begin` and `compress` establish transport security/framing rather than world state: a real new connection renegotiates them, while a virtual replay consumes already decrypted/decompressed bytes; record threshold/phase diagnostics, never replay credentials (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5250-L5280,L5323-L5331`). LOGIN `disconnect` is terminal phase metadata like PLAY `kick_disconnect` (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5241-L5249`). `debug_block_value`, `debug_chunk_value`, `debug_entity_value`, `debug_event`, `debug_sample`, `game_test_highlight_pos`, `test_instance_block_status`, and `low_disk_space_warning` are diagnostics/UI notices, not server world state; their fields remain in the raw journal only when debug replay is requested (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6683-L6749,L7059-L7071,L9566-L9581`; 26.1 complete mapper at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10172-L10484`). Legacy `sculk_vibration_signal` is a scheduled presentation event (`sourcePosition`, destination, `arrivalTicks`), not a persistent block/entity overwrite; an event-accurate simulation would need a remaining-tick scheduler, while the state-only recorder excludes it (`minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L4346-L4375`). No cosmetic packet is used as a substitute for a persistent block/entity mutation.

### Client-local settings and derived state

`settings` is a C→S Client Information write, not an S→C world packet in this range. Mineflayer initializes locale/view/chat/skin/hand/filter/listing/particle options and writes them on client `login` (`mineflayer@4.39.0:lib/plugins/settings.js:L23-L99`); NMP also writes settings on CONFIGURATION entry (`minecraft-protocol@1.68.0:src/client/play.js:L49-L73`). **I:** store the desired options in the replay manifest and suppress duplicate historical writes. Physics control states, look targets, delayed respawn-move timers, active digging/placement/fishing promises, and custom chat-pattern histories are application-local checkpoints, not inferable from server packets (`mineflayer@4.39.0:lib/plugins/physics.js:L25-L54,L247-L304`; `mineflayer@4.39.0:lib/plugins/digging.js:L8-L17`; `mineflayer@4.39.0:lib/plugins/place_block.js:L5-L10`; `mineflayer@4.39.0:lib/plugins/fishing.js:L6-L18`; `mineflayer@4.39.0:lib/plugins/chat.js:L13-L107`). Self firework metadata can additionally set a randomized `fireworkRocketDuration` and a `knownFireworks` set (`mineflayer@4.39.0:lib/plugins/entities.js:L400-L429,L453-L480`); restore `ProtocolLocalState.firework` instead of accepting a new random duration. A replay lacking these must declare `applicationTransientState=false` rather than claiming full bot equivalence.

**Secure-chat continuation (V mechanics, I checkpoint requirement).** NMP verifies session messages against the current wall clock, appends to last-seen state, and may write `message_acknowledgement` (`minecraft-protocol@1.68.0:src/client/chat.js:L195-L232,L236-L287`). Replaying an old signed packet can therefore change `verified` to false through expiry and can emit a historical ACK. Outbound signing also increments `client._session.index` and uses the prior signature/last-seen acknowledgements (`minecraft-protocol@1.68.0:src/client/chat.js:L407-L485,L494-L535`). The initial session UUID is generated locally (`minecraft-protocol@1.68.0:src/client/play.js:L17-L28`), so restore its recorded UUID/index rather than generating a new one. Restore `ProtocolLocalState.chat` through the adapter, keep private keys only in an existing auth context, and suppress historical chat ACKs; alternatively use a virtual clock and accept that this is a different verification time, not byte-for-byte live equivalence.

## 2. Exact TypeScript storage model

These interfaces are **I** and are deliberately versioned/raw-first. `unknown` is used only for versioned ProtoDef/NBT/item values; it is not a license to discard their bytes. Persist raw blobs separately with length/checksum and store their references in JSON metadata. `seq` is a decimal unsigned-64 string so JSON cannot lose precision.

```ts
export type Seq = string
export type Phase = 'login' | 'configuration' | 'play'
export type Bytes = Uint8Array
export type EntityId = number
export type WindowId = number
export type DimensionKey = string

export interface PacketRef {
  epoch: string
  seq: Seq
  observedMonoMs: number
  observedWallMs: number
  phase: Phase
  name: string                 // exact minecraft-data mapper name
  numericId: number
  idBytes: Bytes               // original leading VarInt bytes
  payload: Bytes               // bytes immediately after idBytes
  params?: unknown             // optional decoded form; schema-validated
  bundleDepth: number
}

export interface BlobRef {
  codec: 'none' | 'gzip' | 'brotli'
  segment: string
  offset: string
  compressedLength: string
  uncompressedLength: string
  sha256: string
}
```

```ts
export interface StoredPacket extends Omit<PacketRef, 'payload' | 'idBytes'> {
  blob: BlobRef
  idByteLength: number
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
```

```ts
export interface ConfigurationState {
  generation: number
  ordered: PacketRef[]         // registries/features/tags/finish dependencies
  playTags?: PacketRef
  featureFlags?: PacketRef
  knownPacks?: { request: PacketRef; responseName?: string; responsePacks: unknown }
  commandTree?: PacketRef
  recipeDeclaration?: PacketRef
  recipeJournal: PacketRef[]   // unlock_recipes or recipe_book_* after declaration
  brand?: PacketRef
  opaqueChannels: PacketRef[]
  serverMetadata: Partial<Record<string, PacketRef>>
  resourcePacks: Record<string, PacketRef>
  cookies: Record<string, { value: Bytes; sourceSeq: Seq }>
  cookieJournal: PacketRef[]   // request/response correlation, including LOGIN
  finishBarrier?: PacketRef
}
```

```ts
export interface SingletonState {
  values: Partial<Record<string, PacketRef>> // health, xp, difficulty, view, time, etc.
  gameEvents: Partial<Record<string, PacketRef>> // keyed by reason, not one latest event
  worldBorder: Partial<Record<string, PacketRef>>
  localPose: ResolvedLocalPose
  selfMetadata: MetadataEntry[]
  selfEquipment: Record<string, EquipmentEntry>
  selfAttributes: Record<string, AttributeState>
  selfEffects: Record<string, EffectState>
  selfRelations: PacketRef[]
}

export interface Vec3State { x: number; y: number; z: number }

export interface ResolvedLocalPose {
  position: Vec3State
  velocity: Vec3State
  yawRad: number
  pitchRad: number
  onGround: boolean
  teleportId?: number
  source?: PacketRef            // raw basis for flags/audit
  absolute: boolean             // must be true before compact replay
}
```

```ts
export interface ChunkColumnState {
  dimension: DimensionKey
  x: number
  z: number
  baseKind: 'map_chunk' | 'light-only'
  base?: PacketRef              // map_chunk when one was observed
  orderedDeltas: PacketRef[]    // light/block/tile/biome/explosion after base
  syntheticDeltas?: PacketRef[] // validated replacement for orderedDeltas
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
}
```

```ts
export interface ChunkStore {
  get(dimension: DimensionKey, x: number, z: number): Promise<ChunkColumnState | undefined>
  put(column: ChunkColumnState): Promise<void>
  delete(dimension: DimensionKey, x: number, z: number): Promise<void>
  resetDimension(dimension: DimensionKey): Promise<void>
  touch(dimension: DimensionKey, x: number, z: number, seq: Seq): Promise<void>
  evictToLimits(options: ChunkStoreOptions): Promise<{ complete: boolean; evicted: number }>
}

export interface MetadataEntry { key: number; type: string | number; value: unknown }
export interface EquipmentEntry { slot: number; item: unknown }
export interface AttributeState { key: string; value: number; modifiers: unknown[] }
export interface EffectState {
  effectId: number
  amplifier: number
  duration: number
  flags?: number
  sourceSeq: Seq
}
```

```ts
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
```

```ts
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
```

```ts
export interface WindowState {
  id: WindowId
  open?: PacketRef
  fullBase?: PacketRef           // window_items checkpoint
  orderedDeltas: PacketRef[]     // set_slot/property/cursor/trade updates
  slots: Record<string, unknown> // authoritative normalized slots, optional if raw replay is used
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
  useItemSequence: number       // last emitted use_item sequence; initial 0
  effectiveSelectedSlot: number | null
  lastServerSelectedSlot: number | null
  pendingClicks: ClickIntent[]
  pendingInteractions: InteractionIntent[]
  cooldowns: Record<string, { ticks: number; sourceSeq: Seq }>
  predictionOverlay: PacketRef[]
}
```

```ts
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
```

```ts
export interface ChatProtocolState {
  authContextRef?: string       // external secret reference; never private-key bytes
  session?: { uuid: string; index: number }
  lastChatSignature?: Bytes
  lastRejectedMessage?: unknown
  players: Record<string, {
    publicKeyDER: Bytes
    sessionUuid?: string
    lastSignature?: Bytes
    sessionIndex?: number | boolean
    hasChainIntegrity: boolean
  }>
  lastSeen: { kind: 'invalidation-20' | 'unique-sender-5'; offset?: number; pending: number; entries: Array<Record<string, unknown> | null> }
  signatureCache: { capacity: 128; index: number; entries: Array<Bytes | undefined> }
  history: { capacity: 1024; entries: Array<Record<string, unknown>> }
  pendingPreview?: { id: number; message: string; options: Record<string, unknown> }
  lastPreviewRequestId: number
}
```

```ts
export interface ProtocolLocalState {
  chat: ChatProtocolState
  bundleParserEnabled: boolean // false after NMP bundle overflow
  chunkBatch: { weightedAverage: number; oldSampleWeight: number; startMonoMs?: number }
  firework: { durationTicks: number; knownEntityIds: number[] }
  pendingRespawnMove?: { dueMonoMs: number; pose: ResolvedLocalPose }
  physics?: { lastSentMonoMs: number; deadTicks: number }
  nextQuickBarSlot?: number
}

export interface ResetMarker {
  seq: Seq
  kind: 'connection' | 'start-configuration' | 'finish-configuration' |
    'play-login' | 'respawn' | 'transfer' | 'death' | 'end'
  connectionEpoch: string
  configurationGeneration: number
  playGeneration: number
  dimensionGeneration: number
  packet?: PacketRef
}
```

```ts
export interface ReplaySnapshotBase {
  formatVersion: 1
  mineflayerVersion: '4.39.0'
  protocolLibraryVersion: '1.68.0'
  minecraftDataVersion: '3.119.0'
  minecraftVersion: string
  protocolVersion: number
  schemaPath: string
  registryDigest?: string
  connectionEpoch: string
  boundarySeq: Seq
  phase: Phase
  playGeneration: number
  dimensionGeneration: number
  configuration: ConfigurationState
  loginSuccess: PacketRef
  login: PacketRef
  clientOptions: { username: string; settings: Record<string, unknown>; physicsEnabled: boolean; respawn: boolean }
}
```

```ts
export interface ReplaySnapshot extends ReplaySnapshotBase {
  applicationTransientState?: Record<string, unknown>
  protocolLocal: ProtocolLocalState
  respawnJournal: PacketRef[]
  singletons: SingletonState
  worldCrossDeltas: PacketRef[] // e.g. one explosion spanning columns; emit once
  chunks: ChunkStore
  entities: Record<string, EntityState>
  players: Record<string, PlayerInfoState>
  inventory: InventoryState
  keyed: KeyedServerState
  resets: ResetMarker[]
  completeness: Completeness
  liveTail: PacketRef[]         // every seq is > boundarySeq before catch-up
}
```

```ts
export type Serialized<T> =
  T extends PacketRef ? StoredPacket :
  T extends Uint8Array ? string : // base64
  T extends (infer U)[] ? Serialized<U>[] :
  T extends object ? { [K in keyof T]: Serialized<T[K]> } : T

export interface ReplayManifest {
  snapshot: Serialized<Omit<ReplaySnapshot, 'chunks' | 'liveTail'>>
  columns: Serialized<ChunkColumnState>[]
  liveTail: Serialized<PacketRef>[]
  manifestSha256: string
}
```

`ReplaySnapshot` is the runtime view; `ReplayManifest` is the durable JSON view with the `ChunkStore` expanded into columns. `Serialized<T>` recursively replaces packet bytes with blob references and standalone bytes with base64.

**I — invariants.** `login` belongs to the same epoch/play generation as all world records. Every chunk/entity/window record's `lastSeq <= boundarySeq` at commit, and every tail packet's `seq > boundarySeq`. `PacketRef.payload` excludes only `idBytes`, not outer framing (already removed); see the NMP pipeline citation in §C. `absolute=true` is mandatory before a compact pose is used. A missing spawn, full window base, registry dependency, or non-associative delta sets the corresponding completeness flag false. Disk JSON stores `StoredPacket`/base64 or blob references, never the lossy default JSON representation of `Uint8Array`. Optional `params` is persisted only through a version-aware codec for BigInt/NBT/Buffer values; raw blobs remain authoritative when no such canonical codec exists.

## 3. Deterministic hydration and live-delta handoff

Everything in this section is **I** unless a source behavior is explicitly cited. It specifies a virtual client hydrating a bot that observes an existing/offline stream; it does **not** claim that replaying old packets into a new real server connection is valid. A new real connection must be initialized by that server's fresh login/configuration stream.

```text
FREEZE(b) → VALIDATE/PRELOAD → INJECT PLUGINS → CONFIG BASE (1.20.2+)
  → FINISH/PLAY → LOGIN + RESPAWN RESETS → SINGLETON BASES
  → CHUNK BASES → ORDERED WORLD DELTAS
  → PLAYER INFO → ENTITY BASES → ENTITY PATCHES/RELATIONS
  → INVENTORY/WINDOWS → KEYED SERVER/UI STATE
  → ABSOLUTE LOCAL POSE → HEALTH/SPAWN → SELF METADATA/EFFECTS
  → VERIFY + PUBLISH b → ORDERED LIVE TAIL → ENABLE PHYSICS/LIVE
                 └─ reset in tail → INVALIDATE; rebuild at newer boundary
```

### 3.1 Boundary freeze and preloading

1. Assign `(connectionEpoch,seq)` at one ordered ingress/egress observation point. At `b`, synchronously select immutable packet references and start buffering every later packet before any asynchronous read. Snapshot inclusion is `seq<=b`; tail is `seq>b`. A single ordered writer must commit chunk/entity/window mutations and their seq atomically. Choose `b` with `bundleDepth=0` and no in-progress reset (or checkpoint that entire queue explicitly), and capture `ProtocolLocalState` plus the last use-item sequence for future replies.
2. Validate protocol number, Minecraft version, exact schema path, registry digest when available, and the completeness scopes required by the caller; optional exclusions must be explicit rather than silently called full equivalence. Missing registries, login, current dimension, entity spawn bases, or window full bases aborts exact hydration; it never triggers best-effort substitution from static `minecraft-data`.
3. Preload/decompress and schema-validate every packet needed through local pose and the live tail **before PLAY login starts Mineflayer's interval**. Login starts that interval (`mineflayer@4.39.0:lib/plugins/physics.js:L485-L491`), while ticks return unless PLAY/entity/chunk gates pass (`mineflayer@4.39.0:lib/plugins/physics.js:L79-L90`). Preloading makes the critical emission sequence synchronous and prevents disk I/O from interleaving with hydration.
4. Construct the virtual client with the recorded version/username and `wait_connect` falsy, create the bot with `physicsEnabled:false` and historical auto-respawn disabled, mute every outbound write/channel/chat, and wait until all selected internal plugin bodies have injected. Mineflayer defers internal bodies to `inject_allowed` and executes them in declaration order (`mineflayer@4.39.0:lib/loader.js:L115-L135`; `mineflayer@4.39.0:lib/plugin_loader.js:L8-L13,L39-L43`). Emitting earlier loses listeners. Load application/external plugins only after boundary publication where possible.

### 3.2 Exact emission order

| Order | Emit/apply | Race avoided / source constraint |
|---:|---|---|
| 1 | For 1.20.2+, enter CONFIGURATION and emit the generation's ordered `registry_data`, `feature_flags`, `tags`, channel/server metadata and resource-pack bases. Keep known-pack/resource/config ACK writes muted. | `game.registry_data` must populate dynamic dimensions/biomes/chat before login derives height (`mineflayer@4.39.0:lib/plugins/game.js:L66-L83,L95-L101`). Registries also supply entity types and the dimension IDs used by latest clocks (`mineflayer@4.39.0:lib/plugins/entities.js:L157-L178,L206-L213`; `mineflayer@4.39.0:lib/plugins/time.js:L20-L25`). |
| 2 | Emit `finish_configuration` and transition to PLAY only after step 1; pre-1.20.2 enters PLAY directly. | NMP's real order writes finish ACK then changes PLAY (`minecraft-protocol@1.68.0:src/client/play.js:L82-L86`). Hydration suppresses only the write, not the virtual state transition. |
| 3 | Emit PLAY `login` exactly once, then the ordered `respawn` journal required to reach the current world. Use a fresh bot with no preexisting world/storage builder; otherwise explicitly await world switching because the listener does not await `switchWorld()` (`mineflayer@4.39.0:lib/plugins/blocks.js:L523-L561`). | Default core login-listener order is `blocks`→`entities`→`game`→`inventory`→`settings`, from plugin declaration/injection order (`mineflayer@4.39.0:lib/loader.js:L4-L46,L91-L102`; listeners at `mineflayer@4.39.0:lib/plugins/blocks.js:L549-L561`, `mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`, `mineflayer@4.39.0:lib/plugins/game.js:L100-L116`, `mineflayer@4.39.0:lib/plugins/inventory.js:L760-L769`, `mineflayer@4.39.0:lib/plugins/settings.js:L95-L99`). This initializes world/self/game before chunks/entities/inventory. |
| 4 | Apply current non-pose singleton bases: PLAY tags/command tree/recipe declarations, difficulty, game mode/weather events, view/simulation distances, spawn position, world border, recipe-book/advancement bases, statistics, server metadata, time/ticking bases. | Time may now read `bot.game.dimension` and registry dimensions (`mineflayer@4.39.0:lib/plugins/time.js:L20-L41`). Physics remains disabled so its `physicsTick` clock advancement cannot run (`mineflayer@4.39.0:lib/plugins/time.js:L45-L52`). |
| 5 | Emit each current `map_chunk` base in deterministic original-column order (or dimension,X,Z order for a normalized snapshot), then merge single-column deltas and `worldCrossDeltas` by recorder seq. For a light-only incarnation, emit its initial `update_light` so core creates the empty chunk, but require a map-chunk base under the player before enabling physics. Emit each cross-column packet once. | Game has now supplied minY/height and login has created the world (`mineflayer@4.39.0:lib/plugins/game.js:L70-L83`; `mineflayer@4.39.0:lib/plugins/blocks.js:L523-L561`). Core map/light/delta mutations are at `mineflayer@4.39.0:lib/plugins/blocks.js:L242-L275,L301-L411`. Omit base+unload pairs already absent at `b`. |
| 6 | Apply player-info add/update bases. Then emit entity spawn bases in original spawn order, excluding self and incarnations despawned by `b`. | Legacy named spawn is ignored unless UUID→username exists (`mineflayer@4.39.0:lib/plugins/entities.js:L215-L223`). Self already exists from login (`mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`). |
| 7 | For each live entity, apply fixed absolute pose, folded metadata, equipment, attributes, effects, projectile/waypoint side state. Apply passengers/attach only after every referenced spawn exists. | Merge/placeholder/relation behavior is at `mineflayer@4.39.0:lib/plugins/entities.js:L453-L593,L750-L822,L931-L944`. Deterministic key order is numeric entity ID, then numeric metadata/equipment/effect key; original incarnation order breaks any cross-entity ties. |
| 8 | Hydrate player window 0 full base+deltas, effective selected slot, then the active window's open→full-items→deltas. Restore a recorded client-close descriptor if future trailing sync needs it. Apply cursor through the explicit 1.21.3+ adapter. | Core held-item getter reads inventory+quickBarSlot (`mineflayer@4.39.0:lib/plugins/inventory.js:L47-L58`); full/cursor/open behavior is at `mineflayer@4.39.0:lib/plugins/inventory.js:L712-L851`. No historical click/held echo leaves the mute sink. |
| 9 | Apply scoreboards/scores/display slots, teams, boss bars, title/times, tab header/footer, maps, waypoints, combat/dialog/camera state in their stored dependency order. | Their mutations do not create chunk/entity bases; core handlers are cited in G. For the no-action scoreboard and no-listener cursor/camera cases, “raw emit” and “normalized model apply” are separate acceptance tests, not assumed equivalents. |
| 10 | Emit a **synthetic absolute** local-player position/rotation derived from `ResolvedLocalPose`, with relative flags clear and the recorded teleport ID only as metadata; keep its ACK/forced-move writes muted. Then restore the stored effective velocity through a version-valid self `entity_velocity` or explicit adapter. | Relative position handling adds flagged components, enables physics, and zeroes velocity components whose flags are clear (`mineflayer@4.39.0:lib/plugins/physics.js:L373-L454`). Self velocity updates use `entity_velocity` (`mineflayer@4.39.0:lib/plugins/entities.js:L285-L290`). Starting from a synthetic absolute pose avoids dependence on an omitted pre-snapshot position; convert stored radians to the schema's degree/byte units (`mineflayer@4.39.0:lib/conversions.js:L6-L20,L22-L35`). Chunks are already resident. If the replayed death/respawn path armed `respawnTimer`, the position handler can schedule a delayed write after 1500 ms; the hydration adapter must suppress that historical timer or explicitly checkpoint/cancel it before opening the sink (`mineflayer@4.39.0:lib/plugins/physics.js:L426-L443`). |
| 11 | Before health, if a respawn was replayed, restore the current alive flag through the adapter (alive for positive latest health, false otherwise); otherwise a replayed respawn makes `isAlive=false` and the first positive packet can invoke spawn through both the one-shot and persistent listeners. Emit latest `update_health` once, then apply self metadata/equipment/attributes/effects/relations and any final look/pose metadata so crouch/pose is not left overwritten by the position handler. | First positive health calls `spawn()` before the persistent health listener assigns health/food (`mineflayer@4.39.0:lib/plugins/health.js:L13-L40`). Inventory's spawn listener installs the self-equipment getter (`mineflayer@4.39.0:lib/plugins/inventory.js:L60-L72`). Position resets entity height to 1.8 (`mineflayer@4.39.0:lib/plugins/physics.js:L373-L378`), hence final self metadata follows it. |
| 12 | Restore protocol-local counters through an adapter: last use-item sequence, chunk-batch weighted average/sample weight, bundle parser enable flag, firework duration/known IDs, signed-chat session/acknowledgement/history state, and any explicitly owned pending respawn-move deadline; when strict network/application continuity is requested, also restore last-sent physics time/deadTicks and the quick-bar round-robin cursor (`mineflayer@4.39.0:lib/plugins/physics.js:L37-L77,L150-L205`; `mineflayer@4.39.0:lib/plugins/simple_inventory.js:L8-L10,L117-L125`). Then verify all gates synchronously: PLAY state, expected login/entity ID, finite pose, current dimension/minY/height, required current chunk resident with a map-chunk base (not merely light), expected inventory/window/cursor, no unresolved reset, and required completeness scopes still satisfied. Publish one `hydrated(b)` notification rather than replaying historical application events. | Physics requires PLAY, finite position, and a loaded block (`mineflayer@4.39.0:lib/plugins/physics.js:L79-L90`). External plugins loaded now cannot observe earlier internal-only hydration events; plugin loading after initial injection executes immediately (`mineflayer@4.39.0:lib/plugin_loader.js:L15-L27`). |

**Private-state adapter requirement.** `sequence`, `respawnTimer`, chunk-batch averages, and `knownFireworks` are closure/private state (`mineflayer@4.39.0:lib/plugins/inventory.js:L29-L39`; `mineflayer@4.39.0:lib/plugins/physics.js:L39-L44,L478-L498`; `mineflayer@4.39.0:lib/plugins/blocks.js:L277-L300`; `mineflayer@4.39.0:lib/plugins/entities.js:L400-L429`). Mineflayer allows a function under an internal plugin name to replace that implementation (`mineflayer@4.39.0:lib/loader.js:L92-L102`). **I:** exact continuation therefore needs replay-aware plugin variants/instrumentation or a new state-restoration API; raw packet emission into unmodified stock internals restores only packet-derived state and must not claim full protocol-local equivalence.

**Dead-player exception.** If latest health is nonpositive, do not manufacture a positive health packet or a spawn event. Preserve the dead state and wait for a real tail respawn/positive health transition; core only calls initial spawn for `packet.health>0` (`mineflayer@4.39.0:lib/plugins/health.js:L18-L22,L29-L39`). The `player_loaded` write caused by a historical spawn is muted (`mineflayer@4.39.0:lib/plugins/health.js:L11-L16`).

### 3.3 Live tail, deduplication, and physics release

1. While muted and with physics still disabled, apply tail packets strictly by `(epoch,seq)`. Do not sort by packet type, entity ID, `stateId`, teleport ID, interaction sequence, or timestamp. The first `start_configuration`, new PLAY `login`, transfer, or incompatible reset in the tail invalidates the old snapshot; rebuild from a checkpoint at/after that reset instead of leaking pre-reset keyed state.
2. Deduplicate only on the recorder key `(epoch,seq)`. Repeated bytes, repeated teleport IDs, equal `stateId`, and sequence-zero placements can all be distinct events. Outbound ordinals are correlated to pending intents but are never used as inbound dedup keys.
3. For tail packets, selectively permit only protocol replies caused by that **new** packet (keepalive/pong, configuration ACKs, resource-pack replies, teleport confirmation/forced move, chunk-batch reply). Snapshot-generated replies remain suppressed. Core teleport writes are at `mineflayer@4.39.0:lib/plugins/physics.js:L422-L446`; batch writes at `mineflayer@4.39.0:lib/plugins/blocks.js:L284-L300`.
4. After the last buffered seq is applied, atomically advance the published boundary, restore the requested respawn/physics options, open the ordinary outbound sink, then return to live ingress. The first physics simulation is allowed only when step 12's gates still hold. Core separately stops physics during reconfiguration and on death/respawn (`mineflayer@4.39.0:lib/plugins/physics.js:L478-L498`).
5. Offline replay never opens the sink and does not advance physics unless the caller intentionally starts a new simulation timeline. It must label that simulation as derived, not server-recorded state.

**U — handoff race test.** Instrument every outbound packet and `physicsTick` while chunks/entities/inventory are slowly read and live deltas arrive. Required result: zero historical writes, zero physics ticks before `hydrated(b)`, each tail seq applied once, and no old-state packet emitted after a tail reset. Source inspection alone cannot prove a particular virtual-client implementation satisfies this schedule.

## 4. Internal-plugin audit coverage (all 41 default bodies)

The default list/order is **V** at `mineflayer@4.39.0:lib/loader.js:L4-L46`; injection follows that array order (`mineflayer@4.39.0:lib/plugin_loader.js:L29-L43`). This table is a coverage index for the packet/mutation rules above, not a claim that every plugin has independent persistent state.

| Plugin | Direct audit result and recorder disposition | Evidence |
|---|---|---|
| `bed` | `isSleeping` is derived from self `entitySleep`/`entityWake`; reason 0 emits spawn reset. Store self sleep metadata plus optional local sleep flag and spawn-reset event; bed geometry/time checks are derived, not separate server state. | `mineflayer@4.39.0:lib/plugins/bed.js:L169-L193`. |
| `title` | Modern/legacy packets are translated to events only. Current title/timing needs the optional UI store in G. | `mineflayer@4.39.0:lib/plugins/title.js:L12-L36`. |
| `block_actions` | Chest open count is keyed persistent side state; block-break stage is transient keyed overlay; notes/pistons are events. | `mineflayer@4.39.0:lib/plugins/block_actions.js:L22-L24,L58-L113`. |
| `blocks` | Owns columns, block entities, light, paintings, block mutations, dimension/world switches; covered by C/F. | `mineflayer@4.39.0:lib/plugins/blocks.js:L23-L68,L242-L469,L509-L615`. |
| `book` | No inbound listener. It optimistically modifies inventory/book data, changes held slot, sends edit/sign, and waits for a matching server slot update. Keep predictions/outbound intents separate from authoritative inventory. | `mineflayer@4.39.0:lib/plugins/book.js:L37-L68,L76-L106`. |
| `boss_bar` | UUID-keyed bars with add/delete/update actions; target mapper name is `boss_bar`, while other listener aliases are compatibility paths. | `mineflayer@4.39.0:lib/plugins/boss_bar.js:L14-L63`. |
| `breath` | Oxygen is derived from self entity metadata; newer handling is inside entities. No independent packet family. | `mineflayer@4.39.0:lib/plugins/breath.js:L3-L19`; `mineflayer@4.39.0:lib/plugins/entities.js:L497-L501`. |
| `chat` | Emits messages; `tab_complete` is request-correlated; custom chat patterns and pending command chain are local transient state. | `mineflayer@4.39.0:lib/plugins/chat.js:L13-L107,L111-L162,L188-L206`. |
| `chest` | Validates/opens container windows only; all persistent contents belong to E, with chest lid count in C. | `mineflayer@4.39.0:lib/plugins/chest.js:L5-L33`. |
| `command_block` | C→S plugin-channel or update-command-block writes only. Resulting authoritative block entity comes through C. | `mineflayer@4.39.0:lib/plugins/command_block.js:L7-L25,L105-L128`. |
| `craft` | Uses `prismarine-recipe` static lookup and inventory clicks; it has no `unlock_recipes`/`declare_recipes` listener. Preserve A recipe data for other consumers but do not claim it changes `bot.recipesFor`. | `mineflayer@4.39.0:lib/plugins/craft.js:L6-L9,L206-L246`. |
| `creative` | Sends creative slot writes; one branch applies an optimistic `_setSlot`, and flight helpers alter local physics. Track prediction/local transient state separately. | `mineflayer@4.39.0:lib/plugins/creative.js:L21-L65,L72-L109`. |
| `digging` | Local target/timers/last-dig state plus optimistic air mutation; authoritative block state remains C. | `mineflayer@4.39.0:lib/plugins/digging.js:L8-L17,L125-L218,L258-L263`. |
| `enchantment_table` | `craft_progress_bar` properties mutate per-open-window enchantment options; listener is attached only by the helper. | `mineflayer@4.39.0:lib/plugins/enchantment_table.js:L10-L72`. |
| `entities` | Owns self/remote entities, player info, pose, metadata, equipment, effects, attributes, passengers; covered by D. | `mineflayer@4.39.0:lib/plugins/entities.js:L74-L124,L180-L398,L453-L603,L608-L822,L931-L944`. |
| `experience` | Overwrites level/points/progress from `experience`; B singleton. | `mineflayer@4.39.0:lib/plugins/experience.js:L3-L15`. |
| `explosion` | Damage-exposure calculation utility only; actual block/velocity mutations are in blocks/physics. No independent persistent store. | `mineflayer@4.39.0:lib/plugins/explosion.js:L5-L56,L58-L93`. |
| `fishing` | Bobber entity is covered by D, but active fishing task/lastBobber and particle-triggered reel-in are application transients; cancel or checkpoint explicitly. | `mineflayer@4.39.0:lib/plugins/fishing.js:L6-L61`. |
| `furnace` | Window-property updates derive fuel/progress values only for an open furnace helper; E covers raw properties. | `mineflayer@4.39.0:lib/plugins/furnace.js:L15-L73`. |
| `game` | Dynamic codec load, game/world metadata, difficulty/game mode/brand; A/B. Tags are not consumed here. | `mineflayer@4.39.0:lib/plugins/game.js:L20-L28,L30-L140`. |
| `health` | Health/food/saturation, alive/death/respawn and initial spawn gate; B/F and hydration order. | `mineflayer@4.39.0:lib/plugins/health.js:L3-L48`. |
| `inventory` | Owns quickBarSlot, player/current/last-closed windows, cursor, global stateId and click predictions; E. | `mineflayer@4.39.0:lib/plugins/inventory.js:L25-L72,L419-L455,L572-L675,L707-L870`. |
| `kick` | Emits terminal kicked reason/flag; quit is a separate outbound/local action. No world state to hydrate from the reason. | `mineflayer@4.39.0:lib/plugins/kick.js:L3-L14`. |
| `physics` | Relative local pose/teleport ACK, velocity knockback, movement enable/disable, and local control/last-sent state; B/F and §3. Application control state is optional checkpoint data. | `mineflayer@4.39.0:lib/plugins/physics.js:L17-L90,L247-L329,L367-L454,L478-L500`. |
| `place_block` | Per-destination in-flight count and reference/destination response correlation; no independent authoritative block store. Cancel or checkpoint pending promises. | `mineflayer@4.39.0:lib/plugins/place_block.js:L5-L53`. |
| `rain` | Game-event reasons drive isRaining/rainState/thunderState; keyed by reason in B. | `mineflayer@4.39.0:lib/plugins/rain.js:L4-L30`. |
| `ray_trace` | Derived view/world queries only; no packets or persistent state. Requires hydrated world/entities/pose. | `mineflayer@4.39.0:lib/plugins/ray_trace.js:L4-L65`. |
| `resource_pack` | Active pack set by UUID, latest hash/UUID response context; A. Raw removal and response correlation must be preserved. | `mineflayer@4.39.0:lib/plugins/resource_pack.js:L5-L100`. |
| `scoreboard` | Objective/score/display maps; latest no-action score schema exposes a core compatibility gap in G. | `mineflayer@4.39.0:lib/plugins/scoreboard.js:L3-L75`. |
| `team` | Team properties/member map; target listener name is `teams`, with legacy scoreboard-team fallback. | `mineflayer@4.39.0:lib/plugins/team.js:L3-L90`. |
| `settings` | Client-local settings written on login; not an inbound server singleton. Manifest only, with duplicate writes muted. | `mineflayer@4.39.0:lib/plugins/settings.js:L23-L99`. |
| `simple_inventory` | Quick-bar selection writes and equipment slot mapping; E reconciliation and inventory base. | `mineflayer@4.39.0:lib/plugins/simple_inventory.js:L5-L20,L51-L60,L88-L156`. |
| `sound` | Immediately emits sound events; no persistent sound state. Optional event-history only. | `mineflayer@4.39.0:lib/plugins/sound.js:L5-L48`. |
| `spawn_point` | Overwrites `bot.spawnPoint` from location/globalPos.location; B. | `mineflayer@4.39.0:lib/plugins/spawn_point.js:L5-L12`. |
| `tablist` | Overwrites header/footer from `playerlist_header`; B. Player entries themselves are D `player_info`. | `mineflayer@4.39.0:lib/plugins/tablist.js:L7-L31`. |
| `time` | Update-time state plus physicsTick clock advancement; hydration freezes then releases physics explicitly. | `mineflayer@4.39.0:lib/plugins/time.js:L3-L57`. |
| `villager` | Per-window trades/selected trade and outbound trade selection; listener exists only around openVillager. Generic raw replay needs a specialized-helper acceptance test. | `mineflayer@4.39.0:lib/plugins/villager.js:L61-L123,L126-L205`. |
| `anvil` | No inbound listener beyond shared inventory/experience; sends item name and performs clicks. Predictions and pending XP wait are local transients. | `mineflayer@4.39.0:lib/plugins/anvil.js:L12-L115`. |
| `place_entity` | Sends place/use-item then awaits a nearby entity spawn. D covers spawned entity; pending placement correlation is local transient state. | `mineflayer@4.39.0:lib/plugins/place_entity.js:L14-L57,L64-L109`. |
| `generic_place` | Version-selected outbound placement fields, currently sequence zero on modern path; no independent server state. | `mineflayer@4.39.0:lib/plugins/generic_place.js:L12-L90`. |
| `particle` | Immediately emits a particle value; cosmetic/event history only except fishing's separate transient particle trigger. | `mineflayer@4.39.0:lib/plugins/particle.js:L3-L9`; `mineflayer@4.39.0:lib/plugins/fishing.js:L24-L39`. |

## 5. Implementation-ready recorder tables

All schemas below are **I**. `BIGINT`/`U64` values are stored as decimal strings when exposed through JSON. `PK` means primary key; every packet-bearing foreign key includes `epoch` so cross-epoch reuse is impossible. Commit packet blob, normalized mutation, and boundary seq in one transaction/critical section.

| Table | Columns / PK | Write and retention rule |
|---|---|---|
| `connection_epoch` | **PK `epoch`**; `protocolVersion`, `minecraftVersion`, `schemaPath`, `packageVersionsJson`, `registryDigest?`, `successPacketSeq?`, `startedMonoMs`, `endedMonoMs?`, `status` | One row per TCP/transfer epoch. Freeze package/schema identity before accepting packets. |
| `packet_blob` | **PK `sha256`**; `codec`, `segment`, `uncompressedLength`, `compressedLength`, `bytesOrFileOffset` | Content-addressed ID+payload bytes. Clone before any parser that can mutate input; validate length/hash on read. |
| `packet_journal` | **PK `(epoch,seq)`**; `direction`, `phase`, `name`, `numericId`, `idByteLength`, `blobSha256`, `bundleDepth`, `monoMs`, `wallMs`, `paramsJson?` | Append every state-bearing S→C packet and outbound intent; retain control only when phase/correlation requires it. `seq` is recorder identity, independent of every protocol ID. |
| `configuration_state` | **PK `(epoch,generation,ordinal)`**; `kind`, `packetSeq`, `registryId?`, `phase`, `requiredBeforeFinish` | Ordered registry/features/tags/channel/known-pack/finish dependencies. Start a new generation on initial success and every `start_configuration`. |
| `singleton_state` | **PK `(epoch,playGeneration,scope,key)`**; `packetSeq`, `resolvedJson?` | `scope` distinguishes packet singleton, game-event reason, world-border component, time clock, and server metadata. Never overwrite one reason with another. |
| `chunk_column` | **PK `(epoch,playGeneration,dimension,x,z)`**; `baseKind`, `basePacketSeq?`, `lastPacketSeq`, `lastAccessSeq`, `storedBytes`, `complete` | One live column incarnation. Replace a map-chunk base only with a new map chunk; a light-only incarnation starts with `update_light` and is replaced by a later map chunk. Unload/reset removes the row and all dependent deltas. LRU metadata has no effect on logical ordering. |
| `chunk_delta` | **PK `(epoch,playGeneration,dimension,x,z,seq)`**; `kind`, `crossDeltaId?`, `blobSha256` | Ordered post-base light/block/tile/biome rows. Multi-column effects share one `crossDeltaId` and are emitted once during hydration; compact only with an encoder-tested replacement. |
| `entity_state` | **PK `(epoch,playGeneration,entityId,incarnation)`**; `kind`, `spawnPacketSeq`, `poseJson`, `lastPacketSeq`, `alive` | Despawn marks/deletes the exact incarnation; same-ID respawn increments incarnation. No record is publishable without spawn and absolute pose. |
| `entity_component` | **PK `(epoch,playGeneration,entityId,incarnation,component,key)`**; `valueJson?`, `packetSeq`, `blobSha256?` | Component is metadata/equipment/attribute/effect/passengers/attach/projectile/waypoint/raw-fallback. Merge by component key as specified in D. |
| `player_info_state` | **PK `(epoch,playGeneration,uuid,action)`**; `packetSeq`, `profileJson?` | Add-profile and each update action are independent; `player_remove` deletes all actions for that UUID, not the entity row. |
| `window_state` | **PK `(epoch,playGeneration,windowIncarnation)`**; `windowId`, `role`, `openPacketSeq?`, `fullBasePacketSeq?`, `stateId`, `slotsJson`, `cursorJson`, `active`, `closeInitiator?` | Role is player/active/lastClosed. A new open after close/respawn increments window incarnation; never attach early items to an older incarnation with the same numeric ID. |
| `window_delta` | **PK `(epoch,playGeneration,windowIncarnation,seq)`**; `kind`, `slotOrProperty?`, `blobSha256`, `valueJson?` | Ordered slot/cursor/property/trade updates after full base. Player inventory has a mandatory full base before exact hydration. |
| `keyed_collection` | **PK `(epoch,playGeneration,kind,key,subkey,ordinal)`**; `packetSeq`, `valueJson?` | Objectives/scores/teams/boss bars/advancements/titles/maps/waypoints/combat/chat. Kind-specific create/update/delete semantics are in G; no generic “latest packet per kind” shortcut. |
| `outbound_intent` | **PK `(epoch,outboundOrdinal)`**; `action`, `windowId?`, `sentStateId?`, `interactionSequence?`, `slot?`, `predictionJson?`, `status`, `resolvedBySeq?` | Records clicks, held-slot intent, use/place/dig, creative/book predictions. Prediction is never authoritative; zero/reused sequence values use ordinal/FIFO context. |
| `protocol_local_state` | **PK `epoch`**; `bundleParserEnabled`, `useItemSequence`, `chunkBatchJson`, `fireworkJson`, `chatProtocolJson`, `physicsJson`, `pendingRespawnMoveJson?`, `nextQuickBarSlot?` | One row per client lifetime, not blindly reset per play generation. Store public/session state only; auth private keys stay in an external secret context. Update atomically with the corresponding outbound intent/inbound acknowledgement. |
| `reset_marker` | **PK `(epoch,seq)`**; `kind`, `configurationGeneration`, `playGeneration`, `dimensionGeneration`, `packetSeq?` | Start/finish/login/respawn/transfer/death/end barriers. Tail processing stops and rebuilds when a reset exceeds the hydrated boundary's scope. |
| `live_tail` | **PK `(epoch,seq)`**; `blobSha256`, `appliedAtSeq?`, `droppedReason?` | Backpressure-bounded queue for `seq>b`. No tail row is dropped silently; overflow aborts exact handoff and requests a fresh checkpoint. |
| `snapshot_manifest` | **PK `snapshotId`**; `epoch`, `boundarySeq`, `phase`, `generationsJson`, `completenessJson`, `tableHighWatermarksJson`, `manifestSha256`, `previousSnapshotId?` | Atomically published after all table rows/blobs are durable. A crash before manifest commit leaves the prior complete snapshot active. |

### Mandatory recorder invariants

* `packet_journal.seq` increases strictly within an epoch across both observed directions; packet IDs and all protocol sequence fields remain payload data.
* A snapshot's high-watermark equals `boundarySeq`; every included record is at/below it and every tail record above it. A later reset cannot be included without advancing the appropriate generation and clearing scoped rows.
* A map-backed column's delta seq always exceeds its map-base seq; a light-only incarnation starts with its first light seq and has no map base. An entity component cannot predate its incarnation spawn; a window delta cannot predate its full base. Cross-column deltas have one identity even if indexed under several columns.
* No LRU eviction, compression failure, parse failure, unknown mandatory packet, or tail overflow is reported as success. Set the affected completeness flag false and retain a diagnostic reason.
* Replay input is treated as untrusted: bound packet length, array counts, metadata/NBT depth, entities, columns, windows, and tail bytes before allocation. Raw preservation does not validate safety.

## 6. Unresolved feasibility gates and required empirical tests

No gate below is marked passed by static inspection. **U** means the implementation must supply the stated evidence before claiming exact replay/compaction for that scope.

| Gate | Why static evidence is insufficient / known hazard | Required acceptance test |
|---|---|---|
| **U1 — raw byte identity and coordinate fixtures** | Public raw emission follows parsing; equipment parsing mutates continuation bits in the input (`minecraft-protocol@1.68.0:src/datatypes/minecraft.js:L152-L169`). Map/unload coordinate order changes at 1.20.2 (§C). | Capture pre-parse and post-parse Buffers for every schema family, including negative X/Z/Y, multi-byte entity IDs, empty/light-only columns, bundled chunks, and equipment with multiple slots. Assert map `(x,z)`, pre-1.20.2 unload `(x,z)`, later unload `(z,x)`, VarInt light coordinates, block position, multi-block section, count-prefixed `chunk_biomes(z,x)`, and entity ID against NMP parsed values. Verify original bytes are retained or deliberately reserialized. |
| **U2 — multi-block record/schema boundaries** | 1.18 declares records `varlong`, 1.19+ `varint`; NMP's current `varlong` aliases its VarInt functions (`minecraft-protocol@1.68.0:src/datatypes/minecraft.js:L20-L29`). Schema correctness on real 26.1 traffic cannot be inferred from the alias. | Decode captured multi-block packets on 1.18.2, 1.19, 1.20.2, 1.21.11, and 26.1; compare every record and the next-packet boundary. Include high block-state IDs and negative section coordinates. |
| **U3 — configuration/registry hydration** | Core ignores tags and most registry types; known-pack response is empty; virtual clients may miss early listeners (`prismarine-registry@1.12.0:lib/pc/index.js:L9-L78`; `minecraft-protocol@1.68.0:src/client/play.js:L49-L86`). | On vanilla and modded/custom-registry servers at 1.20.2, 1.20.4, 1.20.6, 1.21.1, 1.21.11, and 26.1, record actual packet order; inject after capture and compare dimensions/biomes/chat types/entities/items/tags against the live reference. Repeat reconfiguration with different registry contents. |
| **U4 — initial spawn and physics race** | Login alone does not emit core spawn; positive health does. Position enables movement and writes replies (`mineflayer@4.39.0:lib/plugins/health.js:L13-L40`; `mineflayer@4.39.0:lib/plugins/physics.js:L373-L454`). | With artificially slow disk, fake timers, and arriving live deltas (including death→respawn→position), assert no historical or delayed-timer outbound packet and no `physicsTick` before `hydrated(b)`, exactly one expected spawn for alive replay, none for dead replay, valid current chunk/pose/velocity before release (including relative `player_rotation` and position velocity flags), and one application of every tail seq. |
| **U5 — entity compact-all correctness** | Metadata/equipment/attributes are patches; movement has old relative, new sync, new teleport, and minecart forms. Core's new teleport angle handling needs validation (§D). | For each schema generation compare a reference bot fed the original journal against compact replay: entity IDs/types/UUIDs, final position/velocity/yaw/pitch/head pose, every metadata key/item component, all equipment slots, attributes/modifiers, effects, passengers, player-info actions, and ID-reuse. Include players-only as a separate mode and require raw fallback on any mismatch. |
| **U6 — inventory stateId/cursor/click handoff** | Outbound predictions are not authority; latest clicks may contain hashes. `set_cursor_item` has no core listener, and source's set-player-inventory comment disagrees with the schema cutoff (§E). | Exercise early/late window items, early villager sync, rejected/stale clicks, forced `stateId:-1` sync, trailing client-close packets, window-ID reuse, cursor-only changes (both `set_cursor_item` and `set_slot.windowId=-1`), set-player-inventory on 1.21.3/1.21.4, 26.1 hashed clicks, and inbound/outbound held-slot races. Compare slots, cursor, global stateId, current/last-closed window, next outbound click, and the next use-item sequence (last recorded N must produce N+1, not a reset to 1). |
| **U7 — scoreboard/title/specialized UI behavior** | Latest score packets lack `action` while core requires it; titles expire in real time; furnace/enchant/villager listeners attach only through helpers. | On 1.20.4, 1.20.6, 1.21.11, and 26.1 compare raw replay versus a normalized adapter for scores/reset_score. Measure title remaining-time behavior. Open each specialized window through its real helper and verify readiness/properties/trades; otherwise mark those specialized models unsupported rather than hydrated. |
| **U8 — respawn/copyMetadata semantics** | 1.20.5+ schema uses numeric u8 while core checks strict boolean true (§F). | Test death respawn, same-world copyMetadata=0/1, dimension change, and proxy reconfiguration on 1.20.6, 1.21.4, 1.21.11, and 26.1. Compare retained columns/entities/inventory with a vanilla/reference Mineflayer client and document actual core behavior before choosing reset policy. |
| **U9 — Hypixel/Velocity/Bungee transfers** | Transfer can be configuration re-entry, a new TCP handshake, or opaque proxy/plugin behavior; NMP's ordinary handshake is not transfer-aware. | For each target deployment capture start_configuration→finish→login, transfer→end→new handshake intent, cookies/settings/resource packs, and any Bungee plugin-channel handoff. Assert no cross-server registry/chunk/entity/window leakage. Server-specific success must not be generalized to all proxies. |
| **U10 — local prediction and application transients** | Digging writes optimistic air; placement/fishing/book/creative operations have promises/timers/local overlays not represented by S→C state. | Snapshot during each operation and during chunk batches/firework metadata. Either restore promise/intent plus batch/firework counters without retransmitting or re-randomizing them and reconcile the next server update, or explicitly cancel it and set `applicationTransients=false`. Compare both authoritative server state and reference bot's predicted state. |
| **U11 — bounded/durable storage** | No compression ratio, memory saving, crash recovery, or backend performance is established by source review. | Fault-inject full LRU, tail overflow, truncated/corrupt blob, process kill before/after manifest commit, and restart under slow disk. Publish measured bytes/latency only from those tests; exact replay must abort rather than silently use a partial column/entity/window. |
| **U12 — arbitrary channels and future schemas** | `custom_payload` has only channel + opaque bytes; plugin/mod persistence is unknowable without a separate contract. Unknown fields cannot be compacted safely. | Register per-channel/version tests for every supported proxy/mod. Unknown mandatory channels/packets force raw journal mode and `keyedServerState=false` if omitted. Re-run the full mapper/schema audit on every minecraft-data upgrade; never assume latest layout from an older constant. |
| **U13 — signed-chat continuation** | NMP's verification depends on current time and persistent chain/acknowledgement state; old replay can expire messages or emit duplicate acknowledgements (`minecraft-protocol@1.68.0:src/client/chat.js:L195-L232`). | On 1.19.2, 1.19.3, 1.20.6, 1.21.5, and 26.1, restore chat state and send a new command/message. Assert preserved session index/last-signature/last-seen checksum, no historical ACK, correct report history, no duplicate preview response, and no new message signed with an old index. Test both with the original auth context and with signing deliberately unavailable. |

**Feasibility conclusion.** **V:** the installed schemas and plugin handlers provide enough information to build a raw, ordered, reset-aware recorder and to identify every core mutation point. **I:** deterministic current-state hydration is implementable with the storage/order/gating above, and bounded entity/chunk compaction is implementable only behind schema-tested raw fallbacks. **U:** exact live-server handoff, compact-all equivalence, proxy transfer behavior, specialized-window/UI equivalence, signed-chat continuation, and any performance benefit remain unproven until U1–U13 pass on the intended versions and deployments.


=== FILE: 04-worker-bridge-and-handoff.md ===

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


=== FILE: 05-plugin-ecosystem-audit.md ===

# Plugin ecosystem, hydration timing, and cross-thread task API audit

**Research date / web access date:** 2026-12-15. **Scope:** source-only audit of installed `mineflayer-pathfinder@2.4.5` and `mineflayer@4.39.0`, current pinned source for seven external plugins, and a runtime-only structured-clone probe on Node `v24.22.3`. No plugin was installed into the probe, no Minecraft server was started, and no end-to-end compatibility test was run. Accordingly, **no row in this report claims 100% compatibility**. “Compatible by construction” below means only that the identified source prerequisites can be satisfied; runtime behavior remains unverified.

## 0. Evidence labels and decisive findings

- **V-local** — directly verified in the installed package at the exact `package@version:path:Lx-Ly` citation.
- **V-web** — directly verified in the pinned repository source identified in §1; a commit is the version boundary even when its manifest happens to equal an npm release.
- **E** — executed locally on the stated Node runtime, but not a Minecraft/plugin integration test.
- **I** — design inference or requirement derived from cited control flow.
- **U** — unverified compatibility requiring a live/recorded conformance test.

Decisive findings:

1. **Injection is not replay.** `options.plugins` functions are queued before the registry exists, then run on `inject_allowed`; replay must start only after that synchronous plugin pass. Pathfinder, PVP, and collectblock construct `Movements` and dereference `bot.registry` in their plugin bodies, while web-inventory reads `bot.version` in its body. Calling those bodies directly before injection fails or silently selects fallback data. **V-local/V-web** `mineflayer@4.39.0:lib/loader.js:L91-L102,L115-L135`; `mineflayer-pathfinder@2.4.5:index.js:L15-L20`; PVP `src/PVP.ts:L58-L65`; collectblock `src/CollectBlock.ts:L196-L200`; web-inventory `src/index.ts:L34-L38`.
2. **Do not rely on collectblock/tool auto-loading.** Both use zero-delay timers. Explicitly queue `pathfinder → tool → collectblock` (and `pathfinder → pvp`) and verify dependency readiness before calling their APIs. **V-web** collectblock `src/index.ts:L12-L27`; tool `src/index.ts:L5-L14`.
3. **`physicsEnabled:false` suppresses `physicsTick`.** Pathfinding, PVP updates, auto-eat automatic mode, collectblock's ten-tick drop wait, and HawkEye auto/radar therefore stop during muted hydration. This is desirable for quiescence but means readiness cannot wait for those callbacks while physics remains disabled. **V-local** `mineflayer@4.39.0:lib/plugins/physics.js:L79-L90`.
4. **Only web-inventory has a direct `end` cleanup hook among the seven.** Its server stop is asynchronous and not awaited, and its start/stop state machine has an early-end race. Other plugins require explicit task-specific cancellation plus worker/session disposal. **V-web** web-inventory `src/index.ts:L62-L74`; `src/server.ts:L82-L127`.
5. **HawkEye is unsafe in a shared multi-bot isolate.** One module-global `bot` and module-global attack state are overwritten by every injection. Its synchronous trajectory loops have no iteration cap; cancellation messages cannot preempt such a loop, so a dedicated terminable worker is required for untrusted/unbounded work. **V-web** HawkEye `src/loadBot.ts:L3-L7`; `src/hawkEye.ts:L8-L30`; `src/calculateArrowTrayectory.ts:L20-L68`.
6. **AbortSignal does not cross this Node boundary.** **E:** on Node `v24.22.3`, both `structuredClone(ac.signal)` and `MessagePort.postMessage({signal:ac.signal})` succeeded but produced a plain `[object Object]`; `instanceof AbortSignal` was false and abort state/linkage was absent. Functions threw `DataCloneError`. Use a serializable cancel message and a worker-local `AbortController`; forced termination is still required for non-cooperative code.

## 1. Exact source provenance and search coverage

Installed-package citations use physical files under `research/_probe/node_modules`, with versions from `research/00-ENV-AND-VERSIONS.md`. Repository sources were shallow-cloned at the commits below on 2026-12-15. A manifest version marked **ahead** is not asserted to be published at that version.

| ID / package | Audited current-source identity and stable URL | Published-release distinction |
|---|---|---|
| **PF** `mineflayer-pathfinder` | **Installed 2.4.5**, local files only; manifest/deps at `mineflayer-pathfinder@2.4.5:package.json:L1-L23` | Exact installed snapshot, not replaced with upstream HEAD. |
| **PVP** `mineflayer-pvp` | Manifest `1.3.2`; commit [`82e19b6ac66555f81d1e8e2f749233b4ae0bac4f`](https://github.com/TheDudeFromCI/mineflayer-pvp/tree/82e19b6ac66555f81d1e8e2f749233b4ae0bac4f), accessed 2026-12-15 | npm metadata for [`mineflayer-pvp@1.3.2`](https://registry.npmjs.org/mineflayer-pvp/1.3.2) reports gitHead `0b4006de03f33f901ab9005c99278cfb24bb22e0`; this audit uses newer current source, not that tarball. |
| **AE** `mineflayer-auto-eat` | Manifest `5.0.3`; commit [`9d45ea9f2fbe0425739141e73a22c0027d259054`](https://github.com/linkle69/mineflayer-auto-eat/tree/9d45ea9f2fbe0425739141e73a22c0027d259054), accessed 2026-12-15 | Same commit reported by [`mineflayer-auto-eat@5.0.3`](https://registry.npmjs.org/mineflayer-auto-eat/5.0.3). ESM package. |
| **CB** `mineflayer-collectblock` | Manifest `1.7.0` (**ahead**); commit [`2e3a79cc1ba6d233272287cb8eb54cd74b599099`](https://github.com/TheDudeFromCI/mineflayer-collectblock/tree/2e3a79cc1ba6d233272287cb8eb54cd74b599099), accessed 2026-12-15 | Latest registry metadata inspected was [`mineflayer-collectblock@1.6.0`](https://registry.npmjs.org/mineflayer-collectblock/1.6.0), gitHead `05eab37a47b81c5b4f26ed7168188bc89094dfe0`; do not attribute HEAD-only 1.7.0 behavior to 1.6.0 without a diff. |
| **TOOL** `mineflayer-tool` | Manifest `1.3.0` (**ahead**); commit [`8e5aab7cabed475cfbdcf4bfbf7d27fe9ee8f521`](https://github.com/TheDudeFromCI/mineflayer-tool/tree/8e5aab7cabed475cfbdcf4bfbf7d27fe9ee8f521), accessed 2026-12-15 | Registry [`mineflayer-tool@1.2.0`](https://registry.npmjs.org/mineflayer-tool/1.2.0) reports gitHead `8d6aa2a2701577fbdcf0eef806670d303a95e88f`; current source is distinct. |
| **ARMOR** `mineflayer-armor-manager` | Manifest `2.0.1`; commit [`59b307bea59e8ad0dfb5c01583268340a7730c85`](https://github.com/G07cha/MineflayerArmorManager/tree/59b307bea59e8ad0dfb5c01583268340a7730c85), accessed 2026-12-15 | Registry [`mineflayer-armor-manager@2.0.1`](https://registry.npmjs.org/mineflayer-armor-manager/2.0.1) reports older gitHead `ea7e3c6d5ced340a829255bc53e1f53c934b0046`; same version string does not prove same tree. |
| **WEB** `mineflayer-web-inventory` | Manifest `2.2.1`; commit [`102855559ff5df5b54f3b5770961a13ecb8784a7`](https://github.com/imharvol/mineflayer-web-inventory/tree/102855559ff5df5b54f3b5770961a13ecb8784a7), accessed 2026-12-15 | Registry [`mineflayer-web-inventory@2.2.1`](https://registry.npmjs.org/mineflayer-web-inventory/2.2.1) reports gitHead `0b979efb49e765daf99d4aef20e39da63fe8fb34`; HEAD has post-release changes despite the same manifest version. |
| **HAWK** `minecrafthawkeye` | Manifest `1.3.9`; commit [`ffbc863b8c78406f27269f83af592f0c32083e7b`](https://github.com/sefirosweb/minecraftHawkEye/tree/ffbc863b8c78406f27269f83af592f0c32083e7b), accessed 2026-12-15 | Same commit reported by [`minecrafthawkeye@1.3.9`](https://registry.npmjs.org/minecrafthawkeye/1.3.9). The requested “mineflayer-hawkeye” name does not resolve to that npm package/repository; the actual audited package is `minecrafthawkeye`. |
| **UTIL** `@nxg-org/mineflayer-util-plugin` (auto-eat transitive) | Manifest `1.9.4`; commit [`deb6bc14f57ce962324ad55b1d4908b6c0b34900`](https://github.com/nxg-org/mineflayer-util-plugin/tree/deb6bc14f57ce962324ad55b1d4908b6c0b34900), accessed 2026-12-15 | Auto-eat declares range `^1.8.4`; exact transitive resolution remains the installer's responsibility. This supplemental source audit does not assert that 1.9.4 was installed. |
| **NODE** | [`v24.22.3` worker documentation](https://nodejs.org/download/release/v24.22.3/docs/api/worker_threads.html), [`globals`](https://nodejs.org/download/release/v24.22.3/docs/api/globals.html), and [`vm`](https://nodejs.org/download/release/v24.22.3/docs/api/vm.html), accessed 2026-12-15; source links target the `v24.22.3` tag | Documentation says `workerData` is cloned as `postMessage` and explicitly says `node:vm` is not a security mechanism; local **E** probe establishes the actual AbortSignal result on this exact runtime. |

Broad searches covered `_client`, `once('spawn')`, `once('login')`, `inject_allowed`, `setInterval`, `setTimeout`, `bot.physics`, `bot.world`, `bot.inventory`, registry/mcData, pathfinder/goals, listener removal, server/socket operations, and end/termination paths. All runtime source files relevant to those hits were read; examples/tests were excluded from plugin-initialization claims. No audited runtime source directly accesses `bot._client.socket`. That absence is scoped to the pinned trees, not a guarantee for other releases.

## 2. Exact Tier2 registration and replay sequence

### 2.1 Verified Mineflayer control flow

For an injected virtual client with falsy `wait_connect`, the source-guaranteed sequence is:

```text
createBot(options)
  -> create EventEmitter; bot._client = supplied client
  -> install loadPlugin/loadPlugins/hasPlugin and once('inject_allowed')
  -> queue default internals, then function-valued options.plugins in key order
  -> attach client connect/error/end forwarders
  -> construct bot.registry from client.version; set protocolVersion/majorVersion/version
  -> schedule setTimeout(() => bot.emit('inject_allowed'), 0)
  -> return bot
inject_allowed timer
  -> pluginLoader.loaded = true
  -> run each queued internal body in declaration order
  -> run each queued external body in options key order
  -> later inject_allowed observers run
  -> only now may the hydration driver emit recorded configuration/PLAY packets
```

**V-local:** `mineflayer@4.39.0:lib/loader.js:L66-L78,L91-L102,L104-L135`; `mineflayer@4.39.0:lib/plugin_loader.js:L5-L27,L29-L47`. Internal bodies precede externals even if an external key appears first in the user's object. A function under an internal key replaces that internal; other function values are external. **V-local:** `mineflayer@4.39.0:lib/loader.js:L4-L46,L92-L102`.

For unmodified Tier2, client `login` listeners run `blocks → entities → game → inventory → settings`; `game` synchronously emits bot `login`, which starts the core physics interval. First positive `update_health`, not PLAY `login`, emits initial bot `spawn`; its one-shot listener runs before the persistent health assignment. Position enables authoritative movement, but `physicsTick` still requires `physicsEnabled` and a loaded block. **V-local:** order from `mineflayer@4.39.0:lib/loader.js:L4-L46`; listeners at `mineflayer@4.39.0:lib/plugins/blocks.js:L549-L561`, `mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`, `mineflayer@4.39.0:lib/plugins/game.js:L100-L116`, `mineflayer@4.39.0:lib/plugins/inventory.js:L760-L769`, `mineflayer@4.39.0:lib/plugins/settings.js:L95-L99`; spawn at `mineflayer@4.39.0:lib/plugins/health.js:L13-L40`; position/physics at `mineflayer@4.39.0:lib/plugins/physics.js:L79-L90,L373-L454`.

### 2.2 Three load timings compared

| Load timing | Exact behavior | Bootstrap consequence |
|---|---|---|
| **A. `options.plugins` before replay (recommended)** | Bodies are queued without executing. Registry/version are assigned before the injection timer. On injection, all default internals run first, then externals; their bot/client listeners exist before replay. A later `bot.loadPlugin` inside a body executes immediately because `loaded=true`. | Required for PF/PVP/CB registry readers and WEB's exact version. AE's nested UTIL loads synchronously before `bot.autoEat` assignment. Explicit dependency ordering removes CB/TOOL timer ambiguity. Replay only after the injection observer returns and a dependency gate succeeds. |
| **B. `bot.loadPlugin` after `inject_allowed`, before replayed `login`+position** | The body runs synchronously/immediately (`mineflayer@4.39.0:lib/plugin_loader.js:L15-L27`). Registry/version exist; future replay events can still be observed. However CB/TOOL dependency timers cannot run until the current JS stack yields, and WEB's newly registered `once('inject_allowed')` belongs to an already-emitted event. | PF/PVP/AE/ARMOR/HAWK can initialize for future use if their own prerequisites already exist. CB is not immediately callable unless PF/TOOL were preloaded. WEB survives only because it also calls `attachToInventory()` immediately; its stale `inject_allowed` listener is not a valid readiness signal. Yield to dependency timers and assert `bot.pathfinder`/`bot.tool` before replay or module start. |
| **C. Load after `login`, position, health/spawn and world replay** | Body runs immediately against current core state, but prior client/bot events are not re-emitted by Mineflayer. Current objects may be readable, while event-derived plugin state and subscriptions to past events are absent. | No generic hot state restoration. ARMOR misses prior `playerCollect`; WEB does not attach `updateSlot` to an already-open `currentWindow`; UTIL misses initial `spawn`; active goals/tasks/eating/radar are not recreated. Replaying old packets again would reset core and can duplicate remote effects, so it is not a safe late-plugin fix. Load before replay or use a plugin-specific adapter. |

**Critical EventEmitter detail (E on Node `v24.22.3`, consistent with A/B source):** a probe registering a nested `once('inject_allowed')` from the loader listener produced `['loader','observer']` after the first emission; the nested listener ran only when the probe deliberately emitted a second time. Mineflayer source schedules no such second injection. WEB explicitly handles late loads by immediate attachment at `src/tracker.ts:L262-L266`; readiness must never wait for its redundant `once('inject_allowed')` registration at L264.

### 2.3 Per-plugin load-time proof and unavoidable late-load losses

| Plugin | Load/body reads and lifecycle initialization | Late-load result / irrecoverable item without a plugin-specific checkpoint |
|---|---|---|
| **PF** | Immediately reads `bot.registry.blocksByName.water/ladder/vine` and constructs `Movements`; subscribes `physicsTick`, `blockUpdate`, `chunkColumnLoad`. No login/spawn/inject_allowed hook. `mineflayer-pathfinder@2.4.5:index.js:L15-L20,L166-L166,L398-L417`; `mineflayer-pathfinder@2.4.5:lib/movements.js:L18-L21` | Direct pre-registry call throws. After injection it can serve future goals, but an old A* context, path, goal, locks, digging/placing state and prior reset-causing chunk/block events are not reconstructible from current packets alone. |
| **PVP** | Constructor creates `Movements` (registry read) and subscribes `physicsTick`/`entityGone`; no login/spawn/inject_allowed hook. PVP `src/PVP.ts:L58-L65` | Future attack works only after PF exists. Previous target, attack cooldown, shield timers and dynamic `GoalFollow` are lost; no prior event can restore them generically. |
| **AE** | Constructor itself only merges options. Loader synchronously loads UTIL if absent, then assigns `bot.autoEat`; automatic mode is **not** enabled at injection. AE `src/index.ts:L11-L17`; `src/new.ts:L79-L82,L265-L275` | Future eating can use current inventory/health. Active eat promise, selected old item, status-9 waiter and auto-enabled flag require application state. UTIL's initial `spawn` is missed after replay; see the supplemental UTIL note in §4.2 for its separate world-capture issue. |
| **CB** | Constructs `Targets` and `Movements`; schedules PF then TOOL with separate zero-delay timers. No login/spawn/inject_allowed hook. CB `src/CollectBlock.ts:L196-L200`; `src/index.ts:L12-L27` | Before timers fire, `collect()` throws `UnresolvedDependency` if PF/TOOL was not explicit (`src/CollectBlock.ts:L232-L238`). After replay, current world can be used for new targets; old target list, chest operation, ten-tick waiter and path task do not resume. |
| **TOOL** | Assigns `bot.tool`; schedules PF with zero-delay timer. No event initialization. TOOL `src/index.ts:L5-L14` | New inventory operations work once PF is ready if chest traversal is requested. In-flight chest retrieval/close/200 ms wait and recursive equip state are not recovered. |
| **ARMOR** | Assigns `equipAll`; subscribes `playerCollect`; no registry/version/login/spawn/inject_allowed read. ARMOR `src/index.ts:L14-L39` | Injection is timing-tolerant, but **missed past pickup events cannot be recovered by this plugin**. Call `equipAll()` deliberately after inventory authority; do not replay historical `collect` packets merely to trigger equips. |
| **WEB** | Reads `bot.version`, synchronously loads assets, attaches window events plus `once('inject_allowed')`, immediately attaches current inventory, optionally starts HTTP service, and registers `once('end')`. WEB `src/index.ts:L34-L74`; `src/tracker.ts:L252-L266` | Direct pre-version call silently falls back to `1.18` (`src/assets.ts:L54-L87`). After an already-open window, `current` can render it but no `attachWindow(currentWindow)` ran; its live slot updates are missed until a future open/close cycle. Use `startOnLoad:false`, load before replay, start after hydration. |
| **HAWK** | `loadBot(bot)` overwrites module-global bot, then assigns API. No registry/version/login/spawn/inject_allowed initialization. HAWK `src/index.ts:L25-L40`; `src/loadBot.ts:L3-L7` | No load-time packet prerequisite, but prior attack/radar state is absent and another bot in the same module instance invalidates isolation. Start only after world/entity/inventory readiness and ACTIVE lease. |

## 3. Installed `mineflayer-pathfinder@2.4.5` direct audit

### 3.1 Injection, public/private surface, and lifecycle

| Concern | Verified behavior and compatibility requirement |
|---|---|
| Injection-time registry | `inject(bot)` synchronously caches water/ladder/vine numeric IDs, constructs a default `Movements`, creates `Physics(bot)`, three private `Lock`s, and replaces `bot.pathfinder` with a new object. `Movements` enumerates `registry.blocksArray`, block names/state shapes, and dirt/cobblestone item IDs. **Requirement:** registry must be complete before injection and before every new `Movements`. `mineflayer-pathfinder@2.4.5:index.js:L15-L37`; `mineflayer-pathfinder@2.4.5:lib/movements.js:L18-L21,L41-L99`. |
| Bot event subscriptions | Permanent listeners: `physicsTick → monitorMovement`, `blockUpdate` (invalidate a nearby changed path), and `chunkColumnLoad` (invalidate a partial search adjacent to a newly loaded column). `goto()` adds temporary `path_stop`, `goal_reached`, `path_update`, and `goal_updated` listeners; digging reset adds temporary `diggingAborted`/`diggingCompleted`. `mineflayer-pathfinder@2.4.5:index.js:L117-L140,L166-L166,L398-L417`; `mineflayer-pathfinder@2.4.5:lib/goto.js:L16-L64`. No `once('login')`, `once('spawn')`, or `inject_allowed` subscription exists. |
| `bot.*` read/write surface | Reads registry, inventory items, entities/self entity effects and position/onGround/velocity/isInWater, controls, world blocks through `blockAt`, and core `bot.physics.simulatePlayer`. Calls `look`/`lookAt`, `setControlState`, `clearControlStates`, `stopDigging`, `dig`, `equip`, `activateBlock`, and `placeBlock`; emits `path_reset`, `path_update`, `path_stop`, `goal_updated`, and `goal_reached`. `mineflayer-pathfinder@2.4.5:index.js:L45-L68,L82-L95,L123-L166,L330-L345,L419-L475,L482-L635`; `mineflayer-pathfinder@2.4.5:lib/movements.js:L140-L185`; `mineflayer-pathfinder@2.4.5:lib/physics.js:L3-L38`. |
| `bot._client` / sockets | **None directly.** It inherits core correctness of `bot._client` indirectly through Mineflayer methods/events. No direct socket, packet serializer, channel, or NMP private-state access was found. |
| Private/internal core coupling | Although it does not spell `_client`, it relies on the internal `bot.physics` object and `PlayerState(bot)` shape, and directly zeroes horizontal entity velocity/recenters entity coordinates in `fullStop`. This is deeper than a read-only public-API plugin. `mineflayer-pathfinder@2.4.5:lib/physics.js:L1-L6,L17-L38`; `mineflayer-pathfinder@2.4.5:index.js:L330-L345`. Tier1 without physics/blocks/entities/inventory is incompatible. |
| Timing | No `setInterval` is created by PF. Core physics supplies ticks; A* uses monotonic `performance.now()` with default 5000 ms total and 40 ms per tick budgets. `Lock.release()` schedules `setImmediate`; `goto` settles on a zero-delay timeout so pathfinder cleanup completes first. `mineflayer-pathfinder@2.4.5:index.js:L39-L43,L63-L101`; `mineflayer-pathfinder@2.4.5:lib/astar.js:L67-L121`; `mineflayer-pathfinder@2.4.5:lib/lock.js:L40-L46`; `mineflayer-pathfinder@2.4.5:lib/goto.js:L42-L56`. |
| Stop and cleanup | `stop()` only sets `stopPathing=true`; a later movement monitor turn consumes it, calls `stop()`, clears goal/path and recenters. No `end` listener removes permanent listeners or rejects active `goto` promises. With physics disabled/no entity/no loaded chunk, the monitor cannot consume the stop request. `mineflayer-pathfinder@2.4.5:index.js:L162-L164,L390-L396,L419-L477,L579-L595`; core gate at `mineflayer@4.39.0:lib/plugins/physics.js:L79-L101`. |
| Worker termination hazard | A* is cooperative across physics ticks, not across messages: each `compute()` runs a synchronous budgeted loop, and expensive neighbor generation can still occupy the current turn. Termination leaves no serializable A*/locks/promises and gives no proof whether an already accepted dig/place/equip/action was applied remotely. Revoke output first, never replay those actions, and reject parent RPCs on worker exit. `mineflayer-pathfinder@2.4.5:lib/astar.js:L67-L121`; action calls at `mineflayer-pathfinder@2.4.5:index.js:L482-L573`. |

**No monkey patch of existing methods was found.** Assigning `bot.pathfinder = {}` does replace any prior implementation without an unload protocol. Direct entity pose/velocity mutation and PVP's broad listener removal (§4.1) are separate interference hazards.

### 3.2 Movements, goals, dynamic data, and physics expectations

| Area | Exact source behavior / constraint |
|---|---|
| `Movements` | Defaults allow digging, parkour, sprinting, one-block towers, entity detection and drop-down max 4; door opening and free motion default off. It builds numeric sets for unbreakable/dangerous/liquid/gravity/climbable/replaceable/fence/carpet/openable blocks, loads passable entity and interactable names from JSON, and computes shapes via `prismarine-block(bot.registry)`. Scaffolding initially uses dirt/cobblestone and inventory queries. `mineflayer-pathfinder@2.4.5:lib/movements.js:L18-L111,L140-L160`. |
| Registry dynamism | Runtime code does **not** call `minecraft-data(bot.version)`; it consumes the injected `bot.registry` and constructs a registry-specific Block class. Numeric IDs and shape-derived sets are captured in each `Movements`, while water/ladder/vine IDs are additionally captured once in `inject`. A registry replacement/reconfiguration therefore requires an explicit new `Movements` and normally a fresh plugin/bot for the injection-cached IDs; there is no registry-change subscription. `mineflayer-pathfinder@2.4.5:index.js:L15-L20`; `mineflayer-pathfinder@2.4.5:lib/movements.js:L18-L99`. Mineflayer's own dynamic registry coverage is limited, so retain original registry packets rather than assuming PF consumes every dynamic registry. |
| Static coordinate goals | `GoalBlock`, `GoalNear`, `GoalXZ`, `GoalNearXZ`, `GoalY`, and `GoalGetToBlock` use integer/floored coordinates and geometric completion tests. Composite any/all and invert delegate to child goals. `mineflayer-pathfinder@2.4.5:lib/goals.js:L29-L155,L224-L323`. These are serializable **by a new DTO**, not by structured-cloning class instances and methods. |
| Entity goal | `GoalFollow` retains the actual entity object, caches floored target x/y/z, updates after target movement exceeds range, and defines validity only as `entity != null`. Recreate it from a current entity ID/UUID after entity replay; never transfer the object to the main thread. `mineflayer-pathfinder@2.4.5:lib/goals.js:L325-L366`. |
| World/LOS goals | `GoalLookAtBlock` requires `world.raycast`; `GoalPlaceBlock` additionally requires `world.getBlock` and block shapes at construction. They cannot operate before `bot.world` and required chunks exist. `mineflayer-pathfinder@2.4.5:lib/goals.js:L157-L205,L383-L435`. |
| `GoalBreakBlock` caveat | Installed source constructs `GoalLookAtBlock(..., bot, options)` even though that constructor expects a world, and its own `isEnd()` forwards no node. Treat this goal as **U/likely defective** and use the directly world-parameterized `GoalLookAtBlock` (as CB does) until a runtime test proves otherwise. `mineflayer-pathfinder@2.4.5:lib/goals.js:L157-L165,L207-L222`. |
| Physics | Path simulation explicitly calls `bot.physics.simulatePlayer`; actual path advancement runs only on core `physicsTick`. Thus `physicsEnabled:false` freezes goals and stop/futility handling, while replay still needs core `bot.physics`, control state, entity, block world, inventory and methods to exist. `mineflayer-pathfinder@2.4.5:lib/physics.js:L17-L38`; `mineflayer-pathfinder@2.4.5:index.js:L166-L166`; `mineflayer@4.39.0:lib/plugins/physics.js:L79-L90`. |
| Heavy/runtime dependencies | Manifest declares `minecraft-data`, `prismarine-block`, `prismarine-entity`, `prismarine-item`, `prismarine-nbt`, `prismarine-physics`, and `vec3`; runtime hot paths notably use physics simulation, NBT enchantment simplification and a potentially large A* heap/map/set. `mineflayer-pathfinder@2.4.5:package.json:L15-L23`; `mineflayer-pathfinder@2.4.5:index.js:L1-L13`; `mineflayer-pathfinder@2.4.5:lib/astar.js:L33-L64`. No web server/native addon/worker is created by PF itself. |

**Bootstrap verdict (I/U):** queue PF after default Tier2 internals and before PF dependents, with `physicsEnabled:false` through replay. Replay registry → login/world/chunks/entities/inventory → position → health; assert a loaded block at the self pose and dependency methods; only then enable physics and accept goals. This satisfies source prerequisites but is not a tested compatibility claim.

## 4. Current external-plugin source audits

All citations in this section refer to the pinned repository IDs in §1, accessed 2026-12-15. “No direct `_client`” does not remove the underlying VirtualNmpClient requirement imposed by core Mineflayer methods.

### 4.1 PVP — `mineflayer-pvp`, current commit 82e19b6

| Concern | Audit result |
|---|---|
| Initialization / subscriptions | Plugin constructs `PVP`, assigns `bot.pvp`; constructor immediately creates `Movements(bot)` and registers `physicsTick` and `entityGone`. No login/spawn/inject_allowed listener and no automatic pathfinder injection. `src/index.ts:L4-L8`; `src/PVP.ts:L58-L65`; `package.json:L27-L31`. PF must be loaded before `attack()`, which calls `setMovements` and dynamic `GoalFollow`; `forceStop`/`stop` also dereference PF. `src/PVP.ts:L72-L108,L145-L153`. |
| Bot/client/internal surface | Uses `bot.pathfinder`, entity positions/metadata/validity, self position, inventory slots/equipment destination, `supportFeature`, `lookAt`, `attack`, `activateItem`/`deactivateItem`, and emits attack lifecycle events. No direct `_client`, raw packet or socket use. Creeper shield logic hard-codes `target.metadata[16]`; modern-version correctness is **U**. `src/PVP.ts:L181-L218,L225-L284`. |
| Dependencies / patches | Runtime imports PF and `mineflayer-utils.TaskQueue`; manifest also has a broad `mineflayer` dependency rather than a peer-only declaration. It does not monkey-patch methods, but on `stop()` timeout it calls `bot.removeAllListeners('path_stop')`, potentially deleting PF `goto` and unrelated application listeners, then clears the goal. `src/PVP.ts:L94-L108,L120-L138`; `package.json:L27-L36`. This broad removal can strand other promises and must be treated as cross-plugin interference. |
| Timers / physics | Attack cooldown is counted in `physicsTick`; `physicsEnabled:false` therefore freezes pursuit/attack updates. A stop wait has a 5000 ms timeout with ordinary listener/timer cleanup; attack sequences add 100/150 ms waits, and creeper blocking starts an untracked 2000 ms timeout. `src/PVP.ts:L120-L138,L161-L171,L200-L219,L235-L271`. |
| End / worker hazards | No `end` handler or dispose method. `stop()` is manual and can itself hang for five seconds; queued look/attack/shield continuations have no generation check. Worker death cannot settle these queues safely. Revoke new attack actions, call `forceStop` only as best effort, clear controls locally, and do not retry accepted attacks after restart. |

### 4.2 AUTO-EAT — `mineflayer-auto-eat`, current commit 9d45ea9

| Concern | Audit result |
|---|---|
| Initialization / subscriptions | ESM `loader` resolves UTIL's CJS/ESM interop, calls `bot.loadPlugin(UTIL)` immediately if absent, then assigns `bot.autoEat = new EatUtil(bot)`. The EatUtil constructor only applies defaults. `enableAuto()` is explicit, adds `physicsTick`; `disableAuto()` removes that same bound listener. No direct login/spawn/inject_allowed listener in auto-eat. `src/index.ts:L11-L17`; `src/new.ts:L79-L82,L254-L275`. |
| Registry/inventory/client | Food getters read `bot.registry.foods*` lazily, so food selection follows the current registry object rather than caching IDs at construction. Inventory access goes through `bot.util.inv`; eating subscribes directly to private `bot._client` `entity_status` (self status 9) and `bot.inventory` `updateSlot`, and calls activate/deactivate/equip helpers. `src/new.ts:L59-L69,L100-L151,L163-L193,L200-L250`. The virtual client must provide EventEmitter `on/off` and correctly ordered `entity_status`; no raw socket is touched by auto-eat itself. |
| Dependencies / patches | Manifest is ESM and depends on `mineflayer ^4.30.0` plus `@nxg-org/mineflayer-util-plugin ^1.8.4`; auto-eat therefore cannot run on inventory-only Tier1 and has a second plugin's complete lifecycle/client surface in its compatibility boundary. `package.json:L5-L17`. The directly exercised auto-eat path uses UTIL inventory helpers, not all UTIL prediction methods. It adds `bot.autoEat`/`bot.util` but does not monkey-patch an existing bot method. |
| Timer/error correctness | The eating timeout is never cleared on success/status-9/cancellation. More importantly, timeout rejection does not remove either listener; the outer `finally` deletes only `_rejectionBinding`, leaving stale client/inventory closures after a timeout. Equip failure before the `try/finally` at L235 can also leave `_eating=true`, causing later `Already eating!` failures. `src/new.ts:L163-L193,L200-L251`. These are source-verified lifecycle defects, not hypothetical bridge behavior. |
| Physics/end/worker | Manual `eat()` is event-driven, but automatic hunger/health polling requires `physicsTick`. No `end` cleanup exists; `cancelEat()` and `disableAuto()` are manual. An active status waiter, old-item restoration, activation state and timed-out listeners are not serializable. Cancellation must deactivate the item, reject/ignore the task, remove listeners through an adapter or dispose the bot/worker, and never synthesize historical status 9 to “finish” eating. |

**Supplemental UTIL audit (pinned UTIL 1.9.4; exact auto-eat transitive version U).** Its injection constructs all utility categories (`src/utilFunctions.ts:L22-L36`). `MovementFunctions` subscribes bot `spawn` and `move`, with no end removal (`src/movementFunctions.ts:L38-L54`), and other public methods write private `_client` `look`/`position` (`src/movementFunctions.ts:L117-L145`). `PredictiveFunctions` reads registry effects/version at injection and `PredictiveWorld` captures `bot.world` immediately (`src/predictiveFunctions.ts:L126-L151`; `src/worldRelated/predictiveWorld.ts:L15-L20`). Thus **even correct pre-login injection leaves that predictive world's `originalWorld` undefined**, while late injection misses the initial spawn rotation callback. Auto-eat's direct `util.inv` eating path does not use that predictive world, but claiming the entire transitive utility plugin is hydration-compatible would be false without an adapter/test.

### 4.3 COLLECTBLOCK — `mineflayer-collectblock`, current commit 2e3a79c

| Concern | Audit result |
|---|---|
| Initialization / dependencies | Assigns `bot.collectBlock`, whose constructor creates `Targets` and registry-dependent `Movements`; then schedules independent zero-delay PF and TOOL loads. No login/spawn/inject_allowed listener. `src/index.ts:L12-L27`; `src/CollectBlock.ts:L196-L200`. `collect()` validates dependencies only when invoked, changes movement flags, calls `pathfinder.setMovements`, and cancels prior non-append work. `src/CollectBlock.ts:L216-L254`. Explicit PF/TOOL order is mandatory for deterministic immediate use. |
| Events / bot surface | Block collection uses `bot.world` in `GoalLookAtBlock`, pathfinding, `blockAt`, `tool.equipForBlock`, held item/harvest checks, and `dig`. Item collection uses dynamic `GoalFollow` and temporary `entityGone`; mining subscribes `itemDrop` and ten `physicsTick`s; chest emptying uses inventory, `openChest`, and deposits. No direct `_client`/socket access. `src/CollectBlock.ts:L17-L96`; `src/Inventory.ts:L30-L87`. |
| Dependencies / patches | Manifest imports PF and TOOL and declares Mineflayer; PF supplies goals/movements and TOOL supplies chest retrieval. No existing method is monkey-patched, but the plugin mutates shared pathfinder movements and goal state, so concurrent PVP/collection modules conflict unless goals are serialized by the task scheduler. `package.json:L30-L34`; `src/CollectBlock.ts:L240-L246`. |
| Timers / physics | Only dependency zero-delay timers are created at injection. The post-dig wait counts ten physics ticks and stops forever while physics is gated. `cancelTask()` calls `pathfinder.stop()` then waits for `collectBlock_finished`; that completion depends on the running collection promise unwinding, so physics-off cancellation cannot be used as a bounded quiescence guarantee. `src/index.ts:L15-L17`; `src/CollectBlock.ts:L81-L96,L279-L295`. |
| End / worker hazards | No end/dispose hook. `TemporarySubscriber.cleanup()` is called in normal paths/finally but cannot run on abrupt termination (`src/TemporarySubscriber.ts:L18-L34`). Chest emptying does not explicitly close its opened chest in `placeItems` (`src/Inventory.ts:L70-L87`), so dehydration must quiesce/close `bot.currentWindow`. Old target/filter/chest arrays and outstanding deposit/dig/pickup actions are application state; never replay them after a worker crash. |

### 4.4 TOOL — `mineflayer-tool`, current commit 8e5aab7

| Concern | Audit result |
|---|---|
| Initialization / events | Schedules PF injection with a zero-delay timer if `bot.pathfinder == null`, then synchronously assigns `bot.tool = new Tool(bot)`. Tool's constructor only stores the bot. No login/spawn/inject_allowed or permanent bot event subscription. `src/index.ts:L5-L14`; `src/Tool.ts:L48-L64`. |
| Bot/client/data surface | Reads inventory items/empty slots/hand slot and self effects; simplifies legacy `item.nbt.Enchantments`; ranks `block.digTime`/`canHarvest`; calls `equip`/`unequip`. Optional retrieval uses pathfinder `GoalGetToBlock`, `blockAt`, `openChest`, chest withdraw/close and entity positions. No direct `_client`, raw packet or socket access. `src/Tool.ts:L74-L86,L99-L175`; `src/Inventory.ts:L83-L117,L127-L181,L194-L207`. Legacy NBT assumptions on component-era items remain **U**. |
| Dependencies / patches | Imports PF and `prismarine-nbt`, with Mineflayer declared as a runtime dependency. It adds `bot.tool` and may inject PF but does not replace existing methods. `package.json:L30-L34`. Its goal use shares the same pathfinder arbitration constraint as CB/PVP. |
| Timers / physics / end | Dependency injection uses zero-delay; successful chest withdrawal closes the chest then waits 200 ms for inventory authority (`src/Inventory.ts:L168-L177`). Direct equip ranking is not tick-driven, but chest movement inherits PF physics. No end/dispose cleanup cancels the timer, an open chest, wait, recursive equip or in-flight click. A worker result must wait for fresh inventory state or be marked uncertain; do not assume the fixed 200 ms proves server acknowledgement. |

### 4.5 ARMOR MANAGER — `mineflayer-armor-manager`, current commit 59b307b

| Concern | Audit result |
|---|---|
| Initialization / subscriptions | Adds `bot.armorManager.equipAll` and a permanent `playerCollect` listener. No login/spawn/inject_allowed listener and no registry/version/world read at injection. `src/index.ts:L14-L39`. The listener filters collector username, obtains the dropped item and schedules an equip 100 ms later for recognized armor/offhand items. |
| Bot/client/internal surface | Reads `bot.inventory`, support for offhand, item names/types/slots and calls `bot.equip`; no `_client`, socket, pathfinder, physics or `bot.world` use. Armor classification/ranking is a hard-coded name/material table, not dynamic mcData, and ignores enchantment comparison. `src/lib/equipItem.ts:L8-L32`; `src/lib/invUtil.ts:L11-L60`; `src/data/armor.ts:L1-L26`. |
| Dependencies / patches | Only `minecraft-data` is a direct non-peer dependency and Mineflayer is a peer, but current runtime `src` does not import minecraft-data. It adds `bot.armorManager`; no method monkey patch. `package.json:L43-L48`. |
| Timers / physics / end | No physics requirement. The 100 ms timeout is not stored, awaited, or given a rejection handler (`src/index.ts:L29-L37`), so an equip rejection can become an unhandled rejection and the timer can run after task cancellation. `equipAll()` is the explicit recovery mechanism after late load. No end cleanup removes `playerCollect`; dispose the listener/bot or worker and never replay pickup events solely to generate new equips. |

### 4.6 WEB INVENTORY — `mineflayer-web-inventory`, current commit 1028555

| Concern | Audit result |
|---|---|
| Initialization / subscriptions | Reads `bot.version`, loads asset/data bundles, creates tracker/renderer/server, assigns `bot.webInventory`, registers `once('end')`, and starts on load by default. Tracker registers `windowOpen`, `windowClose`, `once('inject_allowed')`, and immediately calls `attachToInventory`; no login/spawn hook. `src/index.ts:L34-L74`; `src/tracker.ts:L252-L266`. |
| Bot/client/socket surface | Uses `bot.inventory`, `bot.currentWindow`, window `updateSlot`, open/close events and item prototype getters; no `bot._client` or Minecraft socket access. It **does** create/attach an HTTP server and Socket.IO service: `io.on('connection')`, per-socket subscribe/disconnect, `http.listen`, and `http.close`. `src/server.ts:L34-L80,L82-L127`. Defaults are host `127.0.0.1`, port 3000 and Socket.IO path derived from webPath (`src/options.ts:L39-L65`); multiple bots/workers need unique ports or externally owned servers. |
| Dynamic data / heavy dependencies | `loadAssets` independently calls `minecraft-data(version)` and `minecraft-assets(version)`, caches bundles process-lifetime, synchronously reads block models, and falls back to `1.18` on absent/unsupported version. `src/assets.ts:L51-L99,L114-L133`. Dependencies include Express 5, Socket.IO, minecraft-data/assets, pngjs and lodash.debounce; item textures may be synchronously read/base64-cached. `package.json:L58-L65`; `src/items.ts:L129-L145`. This is meaningful startup CPU/I/O and memory, not a lightweight packet listener. |
| Timers / patches | Slot updates use a 100 ms lodash debounce by default; tracker dispose cancels it. No physics expectation. The plugin modifies supplied `app` (`use`), `http` (`error` listener), and `io` (`connection` listener) as well as `bot.webInventory`; those are integration side effects, not pure construction. `src/debounce.ts:L14-L33`; `src/server.ts:L39-L80`; `src/tracker.ts:L252-L260`. |
| End / cleanup race | On bot end, tracker disposal is synchronous but `server.stop()` is only started and its rejection logged, not awaited. `stop()` rejects unless state is exactly `running`; it disconnects sockets and closes HTTP but does not remove all `io`/`http` listeners or call `io.close`. If end occurs while `start()` is `starting`, stop rejects and the later listen callback can still enter `running`. `src/index.ts:L62-L74`; `src/server.ts:L82-L127`. Supplied external HTTP/IO objects also have their sockets disconnected/HTTP closed, so ownership must be explicit. A lifecycle adapter must await listen/stop, handle early end, and verify port/handle release before worker reuse. |
| Late-load limitation | Immediate `attachToInventory` makes late injection mostly functional for player inventory, but when `currentWindow` is already open, only the `current` getter sees it; no `attachWindow(currentWindow)` occurs at init. Its subsequent slot updates are missed until another open/close event. `src/tracker.ts:L171-L178,L199-L207,L262-L271`. Load before window replay or add a specific current-window attachment adapter and test it (**U**). |

### 4.7 HAWKEYE — actual package `minecrafthawkeye`, current commit ffbc863

| Concern | Audit result |
|---|---|
| Initialization / global isolation | Injection calls `loadBot(bot)`, which assigns one exported module-global `bot`, then installs `bot.hawkEye`. Attack target, charge state, projectile cache and radar flag are also module globals. No login/spawn/inject_allowed hook. `src/index.ts:L25-L40`; `src/loadBot.ts:L3-L7`; `src/hawkEye.ts:L8-L15`; `src/projectilRadar.ts:L11-L12`. **One bot per loaded module/worker is mandatory**; two bots in one shared worker overwrite each other's target and event context. |
| Events / bot surface / patches | `autoAttack` adds two `physicsTick` listeners on every call without an already-listening guard; `stop` deactivates and removes one registration of each named listener. Radar separately adds/removes `physicsTick`. Runtime uses self/remote entities, inventory, equip, look, swingArm and item activation, and mutates a projectile entity's missing UUID. No direct `_client`/socket use and no existing bot-method monkey patch; `bot.hawkEye` and module-global state are the replacement surfaces. `src/hawkEye.ts:L17-L39,L70-L155,L161-L200`; `src/projectilRadar.ts:L131-L142`. |
| World/data assumptions | Raycasts require `bot.world.raycast`; radar inspects hard-coded entity metadata index 8 for bow use and crossbow code reads legacy `heldItem.nbt.value.Enchantments`. `src/intercept.ts:L5-L9`; `src/projectilRadar.ts:L72-L111`; `src/hawkEye.ts:L139-L150`. Current Mineflayer/component-era behavior is **U**, and there is no dynamic registry/mcData initialization. |
| Dependencies / timers / physics | Runtime dependencies are `detect-collisions`, `uuid`, and `vec3`; aiming performs expensive synchronous trajectory and collision calculations. `package.json:L9-L13`. Auto/radar require `physicsTick`; equip failure sleeps 500 ms and `simplyShot` waits 1200 ms, without cancellation. `src/hawkEye.ts:L70-L88,L154-L156`; `src/botFunctions.ts:L16-L26`. |
| End / forced termination | No `end` hook. `stop` and `stopRadar` are manual; repeated `autoAttack` registrations may require repeated removal and all target/projectile state is non-serializable. Most critically, `staticCalc` loops `while(true)` until a raycast hits a block and has no tick/iteration/time ceiling (`src/calculateArrowTrayectory.ts:L20-L68`), while the grade solver also contains synchronous simulation loops (`src/hawkEyeEquations.ts:L72-L152,L185-L239`). A no-hit/degenerate world can therefore block the event loop indefinitely; cooperative cancel/RPC/heartbeat cannot run. Use a dedicated worker, revoke output, and `await worker.terminate()` on deadline; never claim graceful cancellation for this code. |

## 5. Recorder and replay requirements for agent 3

The full persistent catalog remains the responsibility of `research/03-state-recorder-and-replay-spec.md`; this section adds the external-plugin closure of that catalog. It does not replace the chunk/entity/window/base-delta rules there.

### 5.1 Plugin-aware retention matrix

| Consumer | Packets/state that must be retained or explicitly declared out of scope | Why / replay treatment |
|---|---|---|
| All Tier2 plugins | Exact protocol/Minecraft version and schema identity, virtual `client.version/username/state`, configured registry plus ordered CONFIGURATION `registry_data`, PLAY/CONFIGURATION `tags`, `feature_flags`, channel registrations/custom payloads where used, PLAY `login`, subsequent `respawn`/reset journal, selected internal/external plugin identities and versions. | Registry/version exist before plugin bodies, while dynamic dimension/biome/chat handlers must see configuration before login. Core initialization at `mineflayer@4.39.0:lib/loader.js:L115-L135`; dynamic handlers at `mineflayer@4.39.0:lib/plugins/game.js:L90-L116`. Missing data blocks exact hydration; never substitute static data silently. |
| PF / CB / TOOL movement and digging | Current dimension's `map_chunk` bases + light, unload eviction, `block_change`, `multi_block_change`, tile entities, block-changing explosions; self authoritative `position`/`player_rotation`; self/entity spawn+pose/metadata/equipment/effects; full player inventory/windows/held slot; health and game mode. Accepted outbound movement, dig/place/activate/equip/click intents in Jout. | PF's A*, LOS and physics require actual world/entity/inventory state, not just coordinates (`mineflayer-pathfinder@2.4.5:lib/movements.js:L140-L185`; `mineflayer-pathfinder@2.4.5:lib/goals.js:L157-L205`). Replay block/world bases before position/physics. Jout is recovery metadata only: no historical dig/place/click retransmission. |
| PVP | Entity spawn incarnation, UUID/type/name, absolute/folded pose, velocity, `entity_metadata` (including the target fields it interprets), `entity_update_attributes`, equipment/effects, `entity_destroy` and live `entityGone`; self inventory/offhand and accepted `use_entity`/movement/item-activation intents. | Current target object and dynamic GoalFollow must be recreated only by application checkpoint. Historical destroy can be compacted away for absent entities; do not manufacture target/attack state. PVP usage at PVP `src/PVP.ts:L58-L85,L176-L218,L225-L284`. |
| AE | Latest positive/zero `update_health` with food/saturation, inventory/equipment and held slot, live-correlated `entity_status` status 9 and `set_cooldown`; accepted equip/held-slot/use-item/deactivation intents. Status 55 remains equipment state under the core catalog. | Health drives spawn and auto-eat thresholds; status 9 completes a specific active eat (`mineflayer@4.39.0:lib/plugins/health.js:L13-L45`; AE `src/new.ts:L163-L193`). **Do not replay an old status 9 as a new completion.** Cold boot should cancel, not resume, private eating promises. |
| CB / TOOL chest work | Complete open-window descriptor, `window_items` full base, `set_slot`/`set_player_inventory`/`set_cursor_item` adapter state, `open_window`/`open_horse_window`/`close_window`, `craft_progress_bar` where relevant, item-drop entity spawn/pose/destroy, and accepted window clicks/close. | `bot.openChest`, deposits/withdrawals and WEB all require authoritative window state. Core routing at `mineflayer@4.39.0:lib/plugins/inventory.js:L707-L851`. Never replay a chest click; require a full authority barrier before new automation. |
| ARMOR | Inventory/equipment and held slot for `equipAll`; self identity/entity; optionally an **event-history** `collect` journal correlated to inventory arrival. | Core `playerCollect` is an event, not persistent inventory state. Retain `collect` only if historical event replay is an explicit feature; omit it from state hydration so old pickups do not trigger new remote equips. ARMOR `src/index.ts:L29-L37`. |
| WEB | Same full inventory/window/cursor/open-close stream plus item NBT/components needed by prismarine item getters; window identity and slot ranges must be current before `start()` exposes state. | WEB subscribes rather than recording packets itself. Load before replay to capture initial slot events and current-window attachment; start its HTTP server only after the hydrated barrier. WEB `src/tracker.ts:L109-L178,L199-L271`. |
| HAWK | Full block/raycast world; all relevant player/mob/projectile entity spawns, UUID/type/name, pose/velocity/head rotation/metadata/equipment/destroy; current self inventory/NBT or components and accepted shot/look/item-use intents. | Radar/aim and projectile tracking consume these every physics tick (`src/projectilRadar.ts:L14-L69,L72-L121`). Rebuild a fresh projectile history after hydration; do not fire historical shots or reuse prior sampled trajectories. |
| UTIL (if exposed beyond AE inventory) | Registry effects/version, initial spawn and subsequent move/rotation state, current `bot.world`, and private `_client.write` packet schemas for forced look/position. | Pre-login world capture and missed spawn cannot both be fixed by packet retention alone; a utility-specific rebind/reset adapter is needed. UTIL `src/movementFunctions.ts:L38-L54,L117-L145`; `src/worldRelated/predictiveWorld.ts:L15-L20`. |

### 5.2 What must **not** be replayed as fresh application input

1. **Accepted outbound effects:** attacks, digs, placements, item use/deactivation, projectile shots, equips/held-slot changes, window clicks/closes, movement, chat and registrations remain Jout recovery evidence. Submission acceptance is not proof of remote processing, and replay cannot provide exactly-once semantics.
2. **Historical transient triggers:** `collect`, ordinary `entity_status` (especially 9), old item-drop pickup notifications, prior goal/path events and old physics ticks must not be synthesized merely to make a newly loaded plugin “catch up.” Persistent equipment effects of status 55 and state-bearing packets still follow the core reducer.
3. **Old plugin tasks:** path/A* nodes, GoalFollow object references, PVP target/cooldowns, eating waiter/old hand, CB targets/chest loops, TOOL recursion, armor timer, WEB sockets, and HAWK trajectories are closure/native state. Either supply a versioned plugin-specific DTO/reducer or declare `applicationTransientState=false`; raw protocol replay does not restore them.
4. **WEB external resources:** listening sockets, browser connections, external HTTP/IO ownership and PNG texture caches are local resources, not Minecraft state. Recreate them deliberately after hydration.

### 5.3 Required ordered barrier with plugins loaded

| Gate | Required action and proof before advancing |
|---|---|
| **G0 — resolve** | Freeze snapshot/live boundary, validate exact schema/registry/plugin module versions and integrity, preload bytes/assets needed for synchronous replay, allocate worker-local plugin functions/options. No network install during hydration. |
| **G1 — construct** | Create virtual client with recorded version/username and muted outbound sink. `createBot({client,physicsEnabled:false,plugins:orderedFunctions})`; WEB wrapper gets `startOnLoad:false`. Wait for actual `inject_allowed` plugin pass, not worker `online`. |
| **G2 — dependency gate** | Assert every required public provider (`registry`, `inventory`, `pathfinder`, `tool`, `autoEat`, etc.), no missing explicit plugin, and no pending dependency ambiguity. Yield only for known CB/TOOL zero-delay timers if auto-loading was allowed; explicit order is preferred. Do not wait for physics callbacks while physics is disabled. |
| **G3 — configuration/login** | Replay ordered registry/tags/feature/channel bases; enter PLAY and emit login exactly once. Core creates world/self/game/inventory and bot-login listeners run; all replay writes remain muted. `mineflayer@4.39.0:lib/plugins/blocks.js:L549-L561`; `mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`; `mineflayer@4.39.0:lib/plugins/game.js:L100-L116`. |
| **G4 — persistent world** | Replay non-pose bases, chunks/light/deltas, player-info then entity incarnations/components/relations, and authoritative inventory/windows in schema order. Load WEB before this gate if it must observe window transitions. Do not include historical transient pickup/eat triggers. |
| **G5 — pose/spawn** | Apply synthetic absolute self position/rotation after required chunk residence, then latest health once (alive case), self metadata/equipment finalization. Expected initial `spawn` occurs here, not at login. Dead replay must not invent positive health. `mineflayer@4.39.0:lib/plugins/physics.js:L373-L454`; `mineflayer@4.39.0:lib/plugins/health.js:L13-L40`. |
| **G6 — tail/quiescence** | Apply live tail by sequence, restore supported protocol-local counters via adapters, leave controls/goals/tasks stopped, verify completeness and no current action promises, then publish `hydrated(b)`. Late-loading plugins now has the losses in §2.3 and is not an equivalent shortcut. |
| **G7 — activate** | Atomically grant ordinary output lease, restore requested physics, start explicitly requested module tasks/WEB server, and then accept path/attack/eat/collect/shot operations. Reserved responses remain single-owner in Tier0. On cancellation before this gate, no worker output is remote. |

## 6. Cross-thread developer experience and task API

### 6.1 Module tasks versus serialized inline functions

| Form | Evaluation | Recommendation |
|---|---|---|
| **Trusted module identifier** `bot.hydrate({module,plugins,args})` | The parent sends only a serializable module reference, exact plugin specs and cloneable args. The worker resolves/imports code in its own module graph, so static/dynamic imports and lexical closures work normally. TypeScript types must be `import type` in the parent; runtime imports of the worker task in the parent would execute the wrong copy and may load Mineflayer unnecessarily. | **Default API.** Resolve in a trusted worker root, preload the module/manifest before `createBot`, verify exact package/version/integrity/export, then construct plugins and replay. Never accept a function object in `workerData`; NODE `v24.22.3` worker docs specify structured-clone semantics and the local probe confirmed functions throw `DataCloneError`. |
| **Arbitrary `fn.toString()` / `new Function` / `vm` source** | Serialization captures source text, **not closure bindings, imported identifiers, `this`, transpiler helpers or the original module URL**. Relative `import()` resolves against the evaluator, not the caller; `require` may not exist in an ESM/eval context. A `vm` context is not a security boundary for hostile code, and a timeout cannot reliably cover later async work or plugin timers. A synchronous infinite loop also prevents cancel messages from being serviced. | Do not present this as safe or equivalent to modules. If indispensable, name it `hydrateUnsafeInline`, require trusted source + hash and a dedicated disposable worker, provide only explicit capabilities/imports, and use parent termination on deadline. No secrets or shared sibling bots in that isolate. |
| **Constrained inline task** | A typed discriminated-union workflow is data, not code. A versioned preinstalled interpreter maps operations such as goto/dig/wait to worker-local bot APIs; arguments and results remain cloneable and every operation has cancellation/backpressure rules. | **Preferred inline DX.** It avoids closure/import/eval pitfalls and supports typed inline tasks without claiming sandbox security. Unsupported operations are rejected before hydration. |

A constrained inline call still uses the versioned trusted module runner; only its `args` describe the workflow:

```ts
type InlineStep =
  | { op: 'goto'; goal: { kind: 'near'; x: number; y: number; z: number; range: number } }
  | { op: 'dig'; at: { x: number; y: number; z: number } }
  | { op: 'wait'; ms: number }
const job = bot.hydrate({
  module: workflowInterpreterV1, plugins: [pathfinderSpec],
  args: { steps: [{ op: 'goto', goal: { kind: 'near', x: 0, y: 64, z: 0, range: 2 } }] },
  signal
})
```

The interpreter validates every step, creates worker-local Goal objects, checks its local signal between operations, and rejects unknown operations before replay. This supplies constrained inline DX without evaluating caller source or pretending a `vm` sandbox is a security boundary.

The actual `bot` must remain worker-local. The parent receives a task handle and explicit RPC surface, not a structured-cloned bot/entity/window/goal graph. This also prevents accidental mutation of recorder-owned Buffers and hides `_client` internals behind the existing Tier0 write arbiter.

### 6.2 Recommended TypeScript shape

This is an API specification, not library implementation. `TaskDefinition` is exported by the worker module; the parent imports only its type. `ModuleRef` carries runtime resolution data plus a phantom generic, preserving args/result/progress/main-call types without executing the task in the parent.

```ts
type WireData = null | boolean | number | bigint | string | Uint8Array |
  WireData[] | { [key: string]: WireData } | Map<WireData, WireData>

type PluginSpec = Readonly<{
  package: string                 // npm package, not a display name
  version: string                 // exact resolved version; no ^/~ /latest
  export?: string                 // named export; default interop is explicit
  options?: WireData
  integrity?: string              // lockfile/artifact digest, required for remote artifacts
  after?: readonly string[]       // additional package-level dependency edges
}>

type TaskDefinition<A, R, P, M> = {
  plugins: readonly PluginSpec[]
  run(ctx: TaskContext<P, M>, args: A, signal: AbortSignal): Promise<R>
}
type ModuleRef<D> = Readonly<{
  specifier: string; exportName: string; version: string; integrity: string
  _definition?: D                 // phantom; never present on the wire
}>
```

```ts
type TaskContext<P, M> = {
  bot: import('mineflayer').Bot   // worker-local object
  progress(value: P, transfer?: Transferable[]): void
  callMain<K extends keyof M>(method: K, ...args: CallArgs<M, K>): Promise<CallResult<M, K>>
}
type TaskHandle<R, P> = {
  ready: Promise<WorkerReady>     // plugin/module/replay gates, before run()
  progress: AsyncIterable<P>      // bounded; supports explicit backpressure
  result: Promise<R>              // exactly one success/error/cancel/termination outcome
  cancel(reason?: WireData): Promise<CancelDisposition>
}
// hydrate consumes signal locally; it does NOT put it in workerData/postMessage.
bot.hydrate<D extends TaskDefinition<any, any, any, any>>(options: {
  module: ModuleRef<D>
  plugins?: readonly PluginSpec[] // requested effective ordered set; validated against D.plugins
  args: DefinitionArgs<D>
  signal?: AbortSignal
  timeoutMs?: number
}): TaskHandle<DefinitionResult<D>, DefinitionProgress<D>>
```

`WorkerReady` should include the resolved module URL, content hash, exact plugin `package@version`/export/order, bot/registry schema identity, snapshot boundary and application-transient completeness flags. `ready` must not mean merely `Worker.online`; it follows G1–G6 and module validation. `result` includes `ready` plus task execution. `TaskHandle.progress` must have a finite buffer/credit policy rather than becoming an unbounded MessagePort queue.

Example parent usage (the type-only import is erased):

```ts
import type { farm } from './tasks/farm.js'
import { moduleRef } from 'mineflayer-lite/tasks'

const ref = moduleRef<typeof farm>({
  specifier: '@example/bot-tasks/farm', exportName: 'farm',
  version: '1.4.0', integrity: 'sha256-…'
})
const job = bot.hydrate({
  module: ref, plugins: lockedPlugins, args: { crop: 'wheat' }, signal
})
for await (const p of job.progress) console.log(p)
const result = await job.result
```

### 6.3 Plugin resolution and option passing

1. **Resolve before replay, outside untrusted input.** Use an installer-controlled lockfile and trusted module root. Reject unknown packages, URLs, path escapes, ranges, and runtime npm installation. Read the worker-resolved package's `package.json`, verify exact version and artifact integrity, then select the declared export. Return these resolved identities in `WorkerReady`.
2. **Validate the task manifest before bot construction.** The requested ordered set must satisfy every `D.plugins` requirement and dependency edge; reject cycles/missing providers/version conflicts. Required edges for these plugins are `PF→PVP`, `PF→TOOL`, `PF+TOOL→CB`, and `UTIL→AE` when UTIL is explicitly managed. Loading a second physical copy/version can defeat function-identity `hasPlugin` checks even if a public property happens to exist (**U** per dependency tree).
3. **Create wrappers inside the worker.** Mineflayer passes the global createBot options as a plugin's second argument, not arbitrary per-plugin RPC options. For a spec with `options`, construct `(bot) => resolvedPlugin(bot, spec.options)` in the worker and queue that function through `options.plugins` before injection. Record wrapper identity explicitly; do not expect `hasPlugin(original)` to deduplicate a wrapper. For no-options plugins, queue the original function to retain identity deduplication.
4. **Known exports:** PF named `pathfinder`; PVP named `plugin`; AE named `loader`; CB and TOOL named `plugin`; WEB and HAWK default exports; ARMOR uses `export = initializeBot` and needs tested CJS/ESM interop. These are source/package-shape requirements, not tested import results (**U**). WEB should receive `{startOnLoad:false}` through its wrapper.
5. **Serializable options only.** Custom filters, callbacks, channel codecs, plugin functions and class instances cannot be args. Represent them with a trusted module export name or a versioned data policy; AE banned-food/priority and CB chest coordinates are straightforward data, while CB `itemFilter` requires a named built-in filter or trusted task code.

### 6.4 Wire envelopes, bidirectional RPC, and progress

Every message carries protocol version, physical epoch, worker generation, task ID, direction-local sequence and kind. The arbiter rejects stale epoch/generation writes independently of task RPC validation.

```ts
type Envelope<K, V> = {
  v: 1; epoch: string; generation: number; taskId: string
  seq: number; kind: K; payload: V
}
// main -> worker: run | cancel | mainResponse | mainError | dispose
// worker -> main: ready | progress | result | error | cancelled |
//                 mainRequest | mainProgress | cancelAck
type WireError = {
  name: string; message: string; code?: string; stack?: string
  details?: WireData; cause?: WireError
}
```

| Mechanism | Required semantics |
|---|---|
| `result` / errors | Exactly one terminal outcome per task. Serialize errors explicitly as sanitized `WireError`; do not depend on custom `Error` fields/prototypes surviving clone. Stack paths/secrets are optional policy-controlled data. A serialization failure becomes a terminal `SerializationError`, not a silently stringified object. |
| `callMain` | Worker sends `{rpcId,method,args,deadline}` only for a parent-registered allowlisted method. Parent returns `{rpcId,result}` or `WireError`; no arbitrary method names/eval, functions, bot handles or raw socket capabilities. Maintain per-RPC timeout and in-flight maps; discard late responses after task completion/cancellation. |
| Reverse/progress | `progress` is worker→main; optional `mainProgress` reports a long main RPC back to the worker. Both carry monotonic sequence and are bounded by credits/byte counts. Coalesce only if the API explicitly says intermediate values are lossy; otherwise apply backpressure. Progress is never a terminal result. |
| Transferables | Copy args/results by default. Opt-in transfer is allowed only for uniquely owned exact ArrayBuffers with no recorder/alias views still needed; transfer detaches the sender. Transfer list entries are collected by the RPC implementation, not sent as an AbortSignal/function. Preserve byteOffset/byteLength for views. NODE `v24.22.3` `port.postMessage` transfer considerations apply. |
| Backpressure/termination | MessagePort posting has no Writable-style drain guarantee. Use credits and parent-owned deadlines. Worker error/exit rejects all pending task/main RPCs with `WorkerTerminatedError`, releases listeners/ports, and forbids late result delivery. Physical remote effects already accepted are not rolled back. |

### 6.5 Cancellation semantics — verified clone constraint and state machine

The **E** probe used the exact installed runtime and both clone paths. `structuredClone(ac.signal)` and MessagePort delivery yielded `{tag:'[object Object]', isAbortSignal:false, proto:true}`; aborting the original did not create a remote linkage. `AbortController` likewise became a plain object, while a function threw `DataCloneError`. This is consistent with using NODE's documented structured-clone boundary, but the plain-object result is specifically an observed `v24.22.3` behavior and must be rechecked when changing runtimes (**U** elsewhere).

```text
QUEUED -> HYDRATING -> RUNNING -> SUCCEEDED | FAILED
   |          |            |
   |          |            +-> CANCEL_REQUESTED -> CANCELLED
   |          +----------------> CANCEL_REQUESTED -> CANCELLED
   +----------------------------> CANCELLED
Any nonterminal state -> TERMINATED (worker error/exit/deadline escalation)
```

- Parent `signal` is listened to **only in the parent**. It sends a serializable `{taskId,reason}` cancel record; reason is normalized to `WireData`/`WireError`, not assumed cloneable. The worker owns a separate `AbortController`, aborts it locally, and passes its real signal to `TaskDefinition.run`.
- Check cancellation before module/plugin loading, before replay, before COMMIT and before every task step. Cooperative task code must call `signal.throwIfAborted()` and pass the signal to supported waits/I/O. Plugin APIs audited here generally do **not** accept an AbortSignal; the runner must also stop goals/radar/eating where possible and eventually dispose the bot/session.
- `CANCEL_REQUESTED` is not `CANCELLED`. A task that finishes before handling cancel may yield `alreadyCompleted`; otherwise the only terminal cancel is after task acknowledgement and defined cleanup. `job.result` rejects with `TaskCancelledError` (or resolves a documented cancelled union—choose one and keep it stable), never both result and error.
- Cancel each outstanding `callMain`; parent aborts its local per-RPC controller where supported and worker rejects/discards that RPC. Late main responses cannot revive a terminal task.
- Cancellation cannot preempt PF's current synchronous A* turn or HAWK's uncapped trajectory loop. On a parent deadline, first revoke the worker output generation, then `await worker.terminate()` for a dedicated worker. Termination is containment, not graceful plugin cleanup or proof that the server did not apply an accepted action. Shared-worker cancellation must not terminate sibling bots; an unresponsive shared isolate instead faults all its sessions explicitly.

## 7. Required verification before claiming compatibility

No tests below are represented as completed. They are the minimum acceptance matrix for an implementation.

| Gate | Test | Required pass evidence |
|---|---|---|
| **P01 injection trace** | Instrument A/B/C with fake client and event log; include a WEB listener added during injection and a nested AE/UTIL load. | Exact internal→external order; registry/version present in every body; nested listener absent from first emission; replay begins only after observer/dependency gate. |
| **P02 dependency timers** | Load CB/TOOL with and without explicit PF/TOOL and call APIs immediately and after timer yield. | Immediate auto-load call produces the documented dependency error; specified total order is immediately ready; no duplicate plugin bodies from function identity/interop mistakes. |
| **P03 replay lifecycle** | Recorded configuration→login→chunks/entities/windows→position→health with physics off and output muted. | One login/expected spawn, no physicsTick before release, no remote replay writes, current chunk before pose release, alive/dead behavior correct, tail exactly once. |
| **P04 PF/PVP/CB/TOOL operations** | Real/reference-server path, follow, dig/place, pickup, chest retrieval/deposit and cancellation across versions. | World/goals/actions work, shared goal arbitration is deterministic, no stale writes after cancel, no chest left unexpectedly open, and `GoalBreakBlock` caveat is either fixed/avoided or explicitly reproduced. |
| **P05 AE lifecycle** | Success, item switch, status 9, timeout, cancel, equip failure, disable/end; inspect listener counts and `_eating`. | Current source's timeout listener leak and pre-finally stuck state are detected; adapter/worker cleanup leaves no listeners/items activated and does not replay status 9. |
| **P06 late-load losses** | Load ARMOR/WEB/UTIL after inventory/open-window/spawn replay. | ARMOR performs only deliberate equipAll; WEB current-window update deficiency is proven then fixed by adapter or rejected; UTIL world/spawn limitations are not hidden. |
| **P07 WEB resources** | startOnLoad true/false, end while starting/running/idle, occupied/shared ports, supplied app/http/io, repeated workers. | No orphan listener/port, stop is awaited, ownership is respected, browser receives complete window state only after intended publication, no cross-bot port collision. |
| **P08 metadata/components** | Creeper shield state, bow-use metadata, crossbow quick charge, tool enchantments and digTime on every target protocol family. | Hard-coded metadata and NBT assumptions are either validated per version or the corresponding feature is rejected; no claim based solely on broad Mineflayer semver ranges. |
| **P09 isolation/CPU faults** | Two HAWK bots in one module test; no-hit trajectory/degenerate inputs; PF long search; infinite loop during RPC/cancel. | Global HAWK interference is documented/prevented by isolation; watchdog revokes output and termination resolves at exit; sibling bots are not killed accidentally; no remote action replay follows. |
| **P10 RPC/clone/cancel** | Typed module imports, closures in unsafe inline, constrained DSL, AbortSignal postMessage, progress flood, callMain timeout/cancel, error/cancel/result races, transferable aliases. | No function/signal is assumed cloneable; one terminal outcome; bounded queues; sanitized errors; buffer ownership is correct; late RPC/results are discarded and worker exit rejects all pending calls. |
| **P11 remote-effect recovery** | Kill workers before/after accepted attack/dig/place/equip/window/shot writes and before responses. | Jout disambiguates accepted/unknown outcomes; reserved replies remain singular; nothing uncertain is blindly retried; Tier0 stays live or follows explicit disconnect policy. |

## 8. Final assessment and citation convention

The audited plugins are **conditionally hostable in a full Tier2 worker, not universally compatible and not serializable as active objects**. The safe baseline is explicit `options.plugins` ordering before replay, muted output and disabled physics through G6, then activation of new tasks only. PF dependents, direct `_client` consumers, world/raycast consumers and WEB's asset/server requirements must be represented in the VirtualNmpClient and readiness contract; Tier1 cannot host this stack.

Cold hydration reconstructs protocol-derived state only. It does not recover arbitrary closures, goals, targets, eating promises, timers, HTTP sockets or HawkEye histories. Late load is either a new-work fallback with named losses or an error. Cooperative cancellation is a request, while output revocation plus joined worker termination is the required containment path for non-cooperative code. Exact runtime compatibility remains **U** until the pinned plugin tree, resolved transitive dependencies, target Minecraft versions, and failure cases in §7 have passed.

All local source labels in this report are exact installed `package@version:path:Lx-Ly` references. External labels such as “PVP `src/PVP.ts:L58-L65`” resolve exclusively through the commit-pinned source IDs and stable URLs in §1; access date is 2026-12-15. Registry URLs include the exact package version, and Node documentation is pinned to `v24.22.3`. No unversioned upstream page or memory-based compatibility assertion is used.

## 9. Compatibility matrix

**Reading the matrix:** **A** = queued through `options.plugins` before replay; **B** = loaded after `inject_allowed` but before replay; **C** = loaded after login/world/position/spawn replay. “Constructs” means the source can initialize under the stated prerequisites, **not** that operations passed integration tests. Every operational verdict is **U** until §7 passes on the exact resolved dependency tree and Minecraft versions.

| Plugin | A — preferred | B — before replay | C — after replay | Required surface / verdict |
|---|---|---|---|---|
| **PF 2.4.5 installed** | Constructs with registry; required for dependents. | Constructs; future goals only after world/entity/inventory readiness. | Constructs for new goals; old path/goal/A*/locks cannot be recovered. | Full Tier2 blocks/entities/inventory/physics; core physics ticks for movement/stop. No direct `_client`. **Conditionally loadable; runtime U.** |
| **PVP @82e19b6** | Constructs after PF; recommended. | Constructs if PF already present. | New attacks only; prior target/timing/shield state lost. | PF + GoalFollow + entities/inventory/physics. `removeAllListeners('path_stop')` is a cross-plugin hazard. **U, especially metadata behavior.** |
| **AE @9d45ea9** | Loader nests UTIL synchronously; constructs with registry. Automatic mode remains off. | Constructs if UTIL/inv and `_client` events are correct; still before spawn for UTIL. | Direct future eat may work, but UTIL spawn and active eat state are lost. | Full inventory/entity/health + direct `_client.on/off('entity_status')`; automatic mode needs physics. Timeout listener leaks and stuck `_eating` defect require containment. **U.** |
| **CB @2e3a79c** | Constructs with registry; explicitly queue PF+TOOL to avoid timer dependency. | Body constructs, but `collect()` fails until PF/TOOL timers or explicit loads finish. | New targets only; old targets/chest task/tick wait lost. | PF+TOOL+world/inventory/physics/windows. **U; readiness must assert both providers.** |
| **TOOL @8e5aab7** | Constructs and schedules a no-op PF timer when PF explicit. | New operations after PF readiness. | New operations only; old chest/equip task lost. | Inventory/entity effects/NBT; PF+windows for chest retrieval. **U on component-era enchantments.** |
| **ARMOR @59b307b** | Constructs; exclude historical `collect` from state replay. | Constructs. | Listener works for future pickups, but past automatic equips are unavoidably missed; explicitly call `equipAll`. | Inventory/supportFeature/equip only; no physics/private client. Timer rejection and no end removal need disposal. **U.** |
| **WEB @1028555** | Constructs with exact `bot.version`; use `startOnLoad:false`; best coverage of initial windows. | Immediate inventory attach works; do not await its missed inject event. | **Degraded:** an already-open current window is rendered but not subscribed for updates; earlier events are missed. | Inventory/windows, minecraft-data/assets, synchronous fs, HTTP+Socket.IO resources. Server cleanup/ownership adapter required. **U.** |
| **HAWK @ffbc863** | Constructs without registry reads; do not start attack/radar until ACTIVE. | Constructs for future use after world/entity readiness. | No prior state restored; fresh radar/projectile samples required. | World raycast/entities/inventory/physics; legacy metadata/NBT assumptions. **One bot per module isolate + terminable dedicated worker; U.** |
| **UTIL @deb6bc14 (supplemental)** | Auto-eat inventory helpers can initialize, but predictive world captures pre-login undefined world. | Same predictive-world issue; spawn can still be observed. | Captures current world, but misses initial spawn rotation callback. | Direct private writes plus registry/world/spawn/move. **Not generically hydration-compatible without a specific rebind/reset adapter; U.** |

## 10. Normative hydration plugin-order specification

### 10.1 Required total order for the audited stack

Use non-numeric, non-internal `options.plugins` keys in this exact insertion order. Default Tier2 internal bodies necessarily execute first; the following is the **external** order:

```text
mineflayer-pathfinder (named export: pathfinder)
  -> mineflayer-tool (plugin)
  -> mineflayer-collectblock (plugin)
  -> mineflayer-pvp (plugin)
  -> @nxg-org/mineflayer-util-plugin (default interop; if explicitly managed)
  -> mineflayer-auto-eat (loader)
  -> mineflayer-armor-manager (CJS export= interop)
  -> mineflayer-web-inventory (default; wrapper options startOnLoad:false)
  -> minecrafthawkeye (default; at most one bot per module isolate)
  -> injection observer + dependency assertions
  -> G3–G6 replay while muted and physicsEnabled:false
  -> COMMIT/output lease
  -> restore physics
  -> start WEB and explicitly requested tasks/automation
```

- PVP may appear anywhere after PF; the shown total order simply removes ambiguity. TOOL and CB must follow PF, CB must follow TOOL, and AE must follow the exact same resolved UTIL function when UTIL is explicit so `hasPlugin` deduplicates rather than invoking a second copy.
- Explicit PF/TOOL means the zero-delay timers scheduled by TOOL/CB become no-ops. The hydration observer need not yield to those timers when `bot.pathfinder` and `bot.tool` already exist, but it must assert both before G3. If auto-loading is used instead, yield to the timer queue and assert providers before replay/module start.
- AE does not enable itself; do not call `enableAuto()` until after health/inventory authority and COMMIT. Likewise defer `pathfinder.setGoal/goto`, `pvp.attack`, `collect`, chest operations, `armor.equipAll`, HAWK attack/radar and any module-created timers until activation.
- If a custom module needs `once('login')` or `once('spawn')`, register that setup plugin before G3/G5 respectively. A module loaded afterward must use the single `hydrated(boundary)` notification and read current state; never fabricate a second login/spawn to satisfy it. Among the seven principal plugins, direct runtime login/spawn initialization is absent; UTIL has the relevant `on('spawn')` subscription and WEB has the `inject_allowed` special case.
- The replay driver should publish plugin readiness separately from core readiness. A plugin with an unresolved version/export, provider, current-window attachment, external resource or completeness scope blocks **that plugin's** activation and must be reported explicitly; it cannot be silently marked compatible.

### 10.2 Late-load policy

1. **B is a supported fallback only with an explicit gate:** load PF and TOOL first, then CB/dependents; yield for any known dependency timers; assert all providers; verify WEB attached current inventory; then start G3. It is not equivalent for code that expected an earlier `inject_allowed`.
2. **C is new-work-only, not hydration:** do not advertise it as compatible restoration. ARMOR needs explicit `equipAll`; WEB needs a current-window attachment adapter or close/reopen; UTIL needs spawn/world adapters; all active plugin tasks are discarded rather than resumed.
3. If the module manifest requires event fidelity or active-state continuity that C cannot provide, reject hydration with a named `PluginBootstrapError` containing package/version/missing event or provider. Do not fall back to duplicate replay.

=== FILE: 06-tier1-modules-and-api.md ===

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


=== FILE: 07-proxy-transport-and-benchmarks.md ===

# Proxy Transport, Authentication, and Local Benchmarks

**Status:** final research report; all requested benchmark scenarios were executed and their raw outputs are preserved.  
**Audit date:** 2026-12-15.  
**Scope:** research only. No library was built, no package was installed, and no external Minecraft account or network service is used by the benchmarks.  
**Pinned probe:** `minecraft-protocol@1.68.0`, `mineflayer@4.39.0`, `prismarine-auth@3.1.1`, `socks@2.8.11`, `proxy-agent@8.0.3`, `protodef@1.19.0`, and `minecraft-data@3.119.0` under `research/_probe/node_modules/`. Host and Node details are recorded in `research/00-ENV-AND-VERSIONS.md:L11-L23` and are repeated by each benchmark's environment output.

## 1. Source-audit findings

### 1.1 TCP, DNS SRV, and handshake virtual hosts

- The normal NMP connector defaults to port `25565` and host `localhost`. It attempts `_minecraft._tcp.<host>` only when the port is exactly `25565`, the host is not an IP literal, and the host is not `localhost`; lookup failure falls back to direct TCP (`minecraft-protocol@1.68.0:src/client/tcp_dns.js:L4-L27`).
- The installed implementation takes `addresses[0]` only, mutates `options.host`/`options.port` to that SRV target, and connects there. It does **not** implement SRV priority ordering or weight-based selection among same-priority records (`minecraft-protocol@1.68.0:src/client/tcp_dns.js:L29-L41`).
- PLAY login writes `serverHost` from the same mutable `options.host` and `serverPort` from `options.port`; therefore the installed SRV branch sends the selected SRV target, not necessarily the user's original hostname. `fakeHost` can override the host field, but not independently the port (`minecraft-protocol@1.68.0:src/client/setProtocol.js:L15-L26`).
- **Implementation requirement:** capture `originalServerHost` and the original logical port before DNS/proxy work. Sort by ascending SRV priority, then apply the RFC 2782 weighted ordering algorithm within each priority set: put zero-weight records first, use running sums and a uniform random choice, and remove each selected record before choosing the next. A target of `.` means the service is unavailable, not a fallback hostname ([RFC 2782, “Priority,” “Weight,” and “Usage rules”][ref-rfc2782], accessed 2026-12-15). Connect to the selected target while writing the **original** hostname in `set_protocol.serverHost` for virtual-host routing; use the selected SRV port for the SRV transport/handshake target or the original port for a direct fallback. Keep transport destination and handshake identity as separate fields rather than mutating one `options.host` value. This is a design requirement derived from the cited source and RFC, not a claim that stock NMP already does it.

### 1.2 Proxy examples are transport adapters, not URI support in NMP core

- NMP honors a caller-supplied `options.connect`; otherwise it installs the TCP/DNS connector (`minecraft-protocol@1.68.0:src/client/tcp_dns.js:L9-L16`; `minecraft-protocol@1.68.0:src/createClient.js:L35-L40`). The SOCKS example supplies `SocksClient.createConnection`, passes the returned socket to `client.setSocket`, and separately supplies an agent for HTTP authentication work (`minecraft-protocol@1.68.0:examples/client_socks_proxy/client_socks_proxy.js:L32-L58`). The HTTP example manually issues `CONNECT` and adopts the resulting stream (`minecraft-protocol@1.68.0:examples/client_http_proxy/client_http_proxy.js:L13-L30`).
- `proxy-agent@8.0.3` maps `http`, `https`, `socks`, `socks4`, `socks4a`, `socks5`, and `socks5h` URI schemes to HTTP-agent implementations (`proxy-agent@8.0.3:dist/index.js:L14-L36`). This is an HTTP(S) request-agent facility; merely passing it as NMP's `agent` does not create the raw Minecraft TCP tunnel shown in the examples.
- `socks@2.8.11` validates proxy type 4 or 5, supports CONNECT through the factory, defaults establishment timeout to 30 seconds, and destroys the socket/removes negotiation listeners on failure (`socks@2.8.11:build/common/helpers.js:L18-L45,L115-L131`; `socks@2.8.11:build/common/constants.js:L4-L5`; `socks@2.8.11:build/client/socksclient.js:L39-L79,L227-L255,L368-L391`). SOCKS4 with a hostname is emitted as SOCKS4a; SOCKS5 sends non-IP destinations as hostnames (`socks@2.8.11:build/client/socksclient.js:L396-L419,L605-L628`). SOCKS5 username/password negotiation is implemented (`socks@2.8.11:build/client/socksclient.js:L475-L552`).
- DNS semantics belong to the URI adapter, not just the word “SOCKS”: installed `socks-proxy-agent` performs local lookup for `socks4:` and `socks5:`, passes the hostname through for `socks4a:`, `socks5h:`, and bare `socks:`, and URL-decodes username/password (`socks-proxy-agent@10.1.0:dist/index.js:L20-L69,L86-L120`). Exact package resolution is additionally recorded in the benchmark environment output.

#### URI and authentication support matrix

The important distinction is **library capability** versus **NMP integration**. NMP 1.68.0 has no `proxy: '<uri>'` parser in its core connector. `SocksClient` takes structured proxy/destination options, while `proxy-agent` produces HTTP(S) agents. A raw Minecraft tunnel therefore needs the custom `connect` adapter even when an HTTP authentication client can use the same proxy URI.

| Proxy URI | Installed library behavior and credentials | Raw Minecraft/NMP consequence |
|---|---|---|
| `socks5://user:pass@host:port` | `proxy-agent@8.0.3` dispatches to `socks-proxy-agent@10.1.0`; that package decodes userinfo into SOCKS5 `userId`/`password` and performs **local destination DNS** (`proxy-agent@8.0.3:dist/index.js:L23-L36`; `socks-proxy-agent@10.1.0:dist/index.js:L20-L69,L86-L120`). SOCKS5 user/pass negotiation is real (`socks@2.8.11:build/client/socksclient.js:L475-L552`). | Use `SocksClient` type 5 in `connect`, or a custom raw-socket agent adapter. Do not assume the HTTP agent itself tunnels NMP. |
| `socks5h://user:pass@host:port` | Same credentials, but `h` leaves the destination hostname for proxy-side resolution; bare `socks:` has the same remote-DNS behavior (`socks-proxy-agent@10.1.0:dist/index.js:L29-L69`). | For privacy and virtual hosts, preserve the hostname through SRV selection and into both the SOCKS destination and handshake. Direct `SocksClient` sends non-IP destinations as hostnames (`socks@2.8.11:build/client/socksclient.js:L605-L628`). |
| `socks4://user@host:port` | Dispatches to SOCKS type 4 and performs local DNS. URI userinfo becomes `userId`; the SOCKS4 request writes that ID but has no SOCKS5-style password exchange (`socks-proxy-agent@10.1.0:dist/index.js:L29-L40,L52-L69,L93-L120`; `socks@2.8.11:build/client/socksclient.js:L396-L419`). `socks4a:` instead passes the hostname through. | Type 4 is available through `SocksClient`; do not advertise a URI password as SOCKS4 password authentication. |
| `http://user:pass@host:port` | `proxy-agent` maps it to HTTP agents for HTTP(S) requests. The agents URL-decode userinfo and emit `Proxy-Authorization: Basic ...` (`http-proxy-agent@9.1.0:dist/index.js:L46-L76`; `https-proxy-agent@9.1.0:dist/index.js:L82-L103`). | NMP's example manually sends CONNECT but supplies no URI parser or credential header (`minecraft-protocol@1.68.0:examples/client_http_proxy/client_http_proxy.js:L13-L30`). Add and validate auth in the raw CONNECT adapter; check for status 200 before adopting the socket. |
| `https://user:pass@host:port` | Same Basic userinfo handling, with TLS to the proxy (`https-proxy-agent@9.1.0:dist/index.js:L67-L103`). `https:` here describes the proxy connection, not Minecraft encryption. | Requires a custom TLS-to-proxy CONNECT tunnel plus NMP `setSocket`; it is not provided as a core NMP URI option. |

The no-network probe confirms the exact installed URI DNS/credential behavior and protocol mappings in `research/benchmarks/proxy-api-probe.stdout.txt:L2-L12`. It also exposes a version mismatch to avoid: NMP's example manifests request `proxy-agent@^3.1.1` (`minecraft-protocol@1.68.0:examples/client_socks_proxy/package.json:L1-L10`; `minecraft-protocol@1.68.0:examples/client_http_proxy/package.json:L1-L9`), whereas the probe has 8.0.3. In this probe, CommonJS `require('proxy-agent')` returns an object with named exports and the example's default-constructor style fails with **`TypeError: LegacyConstructor is not a constructor`** (`research/benchmarks/proxy-api-probe.stdout.txt:L3-L4`). Use `import { ProxyAgent } from 'proxy-agent'` and `getProxyForUrl` for 8.0.3 (`proxy-agent@8.0.3:package.json:L2-L15`; `proxy-agent@8.0.3:dist/index.js:L47-L63,L87-L99`). This is a major-version integration finding, not a claim that the old example is broken with its declared 3.x dependency.

#### Issue-backed limitations (not treated as reproduced bugs)

- [Mineflayer issue #3457][ref-issue3457] is an open report against Mineflayer 4.20.1 in which a user could connect but not log in/spawn through SOCKS5. Comments are not a verified root-cause analysis; one reporter later identified an SRV hostname problem, and a maintainer proposed built-in proxy support. It is evidence of an integration trap, not proof that Mineflayer 4.39.0 always fails ([issue and comments][ref-issue3457-comments], accessed 2026-12-15).
- [Mineflayer issue #3229][ref-issue3229] explicitly requests SRV resolution when using SOCKS5 and reports an invalid-hostname rejection. That is consistent with the custom-connector bypass identified by the installed `tcp_dns` source, but the issue itself was not reproduced here (accessed 2026-12-15).
- [NMP PR #1420][ref-pr1420], open and unmerged on the access date, proposes built-in SOCKS/HTTP proxy support. A comment specifically reports that the `agent` field does not reach MSA authentication ([comment][ref-pr1420-msa-comment], accessed 2026-12-15). Do not treat the PR's proposed API as available in NMP 1.68.0.
- [prismarine-auth PR #143][ref-auth-pr143] was closed unmerged and its body says it did not modify xboxreplay authentication. This is additional evidence against assuming every auth flow is proxied; the installed 3.1.1 source remains the decisive evidence (accessed 2026-12-15).

### 1.3 Microsoft authentication routing and profile isolation

- NMP defaults a missing `profilesFolder` to the shared `<minecraft-folder>/nmp-cache` and constructs `Authflow` with NMP's options (`minecraft-protocol@1.68.0:src/client/microsoftAuth.js:L7-L22`). A production multi-account runner must assign a unique, access-controlled `profilesFolder` per bot/account (or a correctly keyed cache factory) and must not concurrently share writable cache files.
- `prismarine-auth@3.1.1` hashes the username into separate cache filenames beneath the supplied folder and creates that folder recursively (`prismarine-auth@3.1.1:src/MicrosoftAuthFlow.js:L44-L69`). `FileCache` reads and writes JSON synchronously without a cross-process lock (`prismarine-auth@3.1.1:src/common/cache/FileCache.js:L8-L39`), so per-process filenames alone are not a concurrency guarantee.
- **Proxy limitation in this exact snapshot:** NMP forwards its options into `Authflow`, but the default `live` flow and the Xbox/Java token managers call global `fetch` without an `agent` or `dispatcher` (`prismarine-auth@3.1.1:src/TokenManagers/LiveTokenManager.js:L34-L50,L79-L95,L114-L152`; `prismarine-auth@3.1.1:src/TokenManagers/XboxTokenManager.js:L63-L86,L171-L207`; `prismarine-auth@3.1.1:src/TokenManagers/MinecraftJavaTokenManager.js:L66-L105`). The installed source therefore does not establish that NMP's `agent` routes those Microsoft/Xbox/Minecraft API calls through a proxy. A compliant implementation must explicitly route **both** the game TCP tunnel and every authentication HTTP request (including device-code polling), or fail closed rather than leaking a direct connection. No live-auth test was attempted.
- This limitation is specific, not a claim that `agent` is unused everywhere. NMP passes it to its Yggdrasil clients for Mojang auth and online-mode session join (`minecraft-protocol@1.68.0:src/client/mojangAuth.js:L20-L29`; `minecraft-protocol@1.68.0:src/client/encrypt.js:L8-L10,L40-L43`), and `yggdrasil@1.8.0` forwards it to `node-fetch` (`yggdrasil@1.8.0:src/utils.js:L1-L15`). NMP's own option documentation likewise describes Yggdrasil, not the newer global-fetch Microsoft path (`minecraft-protocol@1.68.0:docs/API.md:L137-L145`). Also, `proxy-agent@8.0.3` is an `http.Agent`, not evidence of an Undici/global-`fetch` dispatcher (`proxy-agent@8.0.3:dist/index.js:L47-L63`; `agent-base@9.0.0:dist/index.js:L1-L10`). An implementation must inject a fetch/router compatible with the actual HTTP stack rather than silently passing an incompatible option.
- Per-bot `profilesFolder` isolation should be by resolved account identity, not merely display username: use a unique directory per account and process ownership, restrictive filesystem permissions, and serialized refresh/write access. Never share a mutable default cache between simultaneously refreshing bots. Cache tokens and proxy credentials are secrets; benchmark files contain no real credentials.

### 1.4 Health checks, timeouts, and reconnect cleanup

- NMP's keepalive timeout starts only after a keepalive arrives; each subsequent keepalive resets it. Timeout emits an error and calls `client.end('keepAliveError')`, while `end` clears that timer (`minecraft-protocol@1.68.0:src/client/keepalive.js:L3-L24`). It is not a substitute for an initial connect/login deadline or an application-level no-progress watchdog.
- Socket close/end/timeout share an idempotent `endSocket` path that clears NMP's close timer and removes those socket listeners; fatal socket errors also emit `error` and enter that path (`minecraft-protocol@1.68.0:src/client.js:L157-L193`). `client.end` otherwise arms a fixed 30-second socket-destroy fallback in this source (`minecraft-protocol@1.68.0:src/client.js:L14-L15,L195-L209`).
- Reconnect design must use a single attempt owner, an explicit connect/login/spawn deadline, exponential backoff with jitter and a cap, and an attempt-generation token so stale events cannot start a second session. On every failure/end, clear watchdog/backoff timers, remove attempt listeners, end and if necessary destroy the old socket, destroy proxy agents/tunnels, and await actual close before replacing the attempt. Do not reconnect on intentional shutdown. These are recommendations from the cleanup surfaces above; stock Mineflayer does not gain automatic reconnect merely from NMP's keepalive plugin. The bundled reconnector is only `bot.on('end', createBot)` with no backoff, deduplication, or proxy-attempt cleanup (`mineflayer@4.39.0:examples/reconnector.js:L11-L23`), so it is not a production health supervisor.
- Add distinct states and probes for `dns-or-proxy-connecting`, `tcp-connected`, `protocol-login`, `configured/play`, `spawned`, and `backoff/stopped`. A health check should verify forward progress and recent keepalive/pong or valid packets, not just `socket.readyState === 'open'`. Proxy negotiation needs its own bounded timeout (`socks@2.8.11:build/client/socksclient.js:L227-L280`); status ping has separate close/no-pong timers (`minecraft-protocol@1.68.0:src/ping.js:L29-L31,L49-L65,L80-L88`).

## 2. Benchmark reproduction inventory

Run from `E:\mineflayer\mineflayer-lite`; do not install anything. The scripts resolve packages through `research/_probe/package.json` (`research/benchmarks/common.mjs:L8-L13,L53-L76`). The final commands were:

```powershell
# A: final sequential 12-scenario run (PowerShell redirected this run as UTF-16LE).
node --expose-gc research/benchmarks/run-benchmark-a.mjs *> research/benchmarks/benchmark-a.stdout.txt

# Separate A addendum: three sequential default-NMP scenarios; original evidence is not overwritten.
cmd /c "node --expose-gc research\benchmarks\run-benchmark-a-parsed-default.mjs > research\benchmarks\benchmark-a-parsed-default.stdout.txt 2>&1"
cmd /c "node research\benchmarks\summarize-benchmark-a-parsed-default.mjs > research\benchmarks\benchmark-a-parsed-default-summary.stdout.txt 2>&1"
cmd /c "node research\benchmarks\validate-benchmark-a-parsed-default.mjs > research\benchmarks\benchmark-a-parsed-default-validation.stdout.txt 2>&1"

# B: final five-cycle run, captured as UTF-8 by cmd.
cmd /c "node --expose-gc research\benchmarks\run-benchmark-b.mjs > research\benchmarks\benchmark-b.stdout.txt 2>&1"

# No-network URI/API probe and deterministic CSV extraction.
cmd /c "node research\benchmarks\proxy-api-probe.mjs > research\benchmarks\proxy-api-probe.stdout.txt 2>&1"
cmd /c "node research\benchmarks\summarize-benchmarks.mjs > research\benchmarks\benchmark-summary.stdout.txt 2>&1"
```

`benchmark-a.stdout.utf8.txt` is a direct textual UTF-16LE→UTF-8 conversion of A's raw stdout, not regenerated output. Its text SHA-256 is `a745136c75824f9ca4d4f73417751ab542c1f890e1161bfc2bfecc52495335a8`; the conversion had 35 newline-terminated records. The UTF-16 original is also retained.

| Artifact | Contents |
|---|---|
| `research/benchmarks/benchmark-a-results.json` | Final A environment, every raw GC sample, all 108 connected-client records, separate server samples, cleanup/exit statuses. |
| `research/benchmarks/benchmark-a.stdout.txt` and `.stdout.utf8.txt` | Exact final A stdout/stderr and a text-only encoding conversion. |
| `research/benchmarks/benchmark-a-per-client.csv` | 108 rows: exact per-client load/cumulative elapsed time, five stabilized metrics, delta-from-previous and delta-from-baseline for every metric. |
| `research/benchmarks/benchmark-a-scenario-summary.csv` | Final A baseline/final/delta/average values, timings, server joins/disconnects/errors/RSS. |
| `research/benchmarks/benchmark-a-parsed-default-results.json` and `.stdout.txt` | Separate addendum: three ordinary full-parse/no-extra-retention scenarios, all raw samples and exact stdout. |
| `research/benchmarks/benchmark-a-parsed-default-per-client.csv` and `-scenario-summary.csv` | Addendum's 36 per-client records and three scenario summaries; does not replace the original CSVs. |
| `research/benchmarks/benchmark-a-parsed-default-validation.stdout.txt` | Addendum invariants plus SHA-256 proof that the original evidence files remained unchanged. |
| `run-benchmark-a-parsed-default.mjs`, `summarize-benchmark-a-parsed-default.mjs`, `validate-benchmark-a-parsed-default.mjs` | Reproducible addendum runner, extraction, and independent validation. |
| `research/benchmarks/benchmark-b-results.json` and `.stdout.txt` | Final B raw environment, stage timings, Worker and coordinator memory, sampled peaks, post-termination samples, exact stdout. |
| `research/benchmarks/benchmark-b-cycle-summary.csv` | Five exact cycle summaries. |
| `research/benchmarks/benchmark-b-preflight-invalid-execargv.json` and `.stdout.txt` | Preserved initial B harness failure; not presented as a successful measurement. |
| `research/benchmarks/proxy-api-probe.stdout.txt` | Actual installed proxy exports, URI DNS/auth decoding, and the old-example constructor failure; no network. |
| `research/benchmarks/benchmark-summary.json` and `.stdout.txt` | Deterministic extraction provenance. |
| `research/benchmarks/artifact-validation.stdout.txt` | Independent consistency checks: scenario/client/chunk counts, per-client packet and delta invariants, cleanup statuses, and B's final RSS arithmetic. |
| `common.mjs`, `local-server.mjs`, `benchmark-a-scenario.mjs`, `run-benchmark-a.mjs`, `benchmark-b-worker.mjs`, `run-benchmark-b.mjs`, `proxy-api-probe.mjs`, `summarize-benchmarks.mjs`, `validate-artifacts.mjs` | Complete executable harness, disclosed instrumentation, extraction, and validation. |

### 2.1 Environment, protocol, and workload

Final A began at `2026-12-15T14:25:34.524Z`; the parsed-default addendum began at `2026-12-15T16:07:18.137Z`; final B began at `2026-12-15T14:32:30.118Z`. All used Node `v24.22.3`, Windows `10.0.26300`, x64, Intel Pentium Gold G5400, four logical CPUs, and 8,440,754,176 bytes of RAM. Exact package versions and free-memory snapshots are in each JSON's `environment`; these values must not be generalized to a Linux VPS or treated as controlled-lab capacity measurements.

The selected version was **Minecraft Java 1.20.4, protocol 765**, which is in NMP's supported whitelist (`minecraft-protocol@1.68.0:src/version.js:L3-L5`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.4/version.json:L1-L5`). `minecraft-data` maps its protocol schema to `pc/1.20.3` (`minecraft-data@3.119.0:minecraft-data/data/dataPaths.json:L1372-L1397`). The final matrix used this version throughout; no fallback version was needed.

Each connected bot used offline auth and a unique username against a separate local `mc.createServer` child process bound to `127.0.0.1` on an ephemeral port. NMP performs normal compression/login/configuration and enters PLAY before `playerJoin` (`minecraft-protocol@1.68.0:src/server/login.js:L173-L193,L224-L239`). The server then sent, in order:

1. one schema-driven PLAY `login`;
2. one `position` with XYZ/yaw/pitch/flags/teleport ID (those fields are required by `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L4152-L4183`);
3. one `window_items` with 46 slots plus carried item, including stone, dirt, and shield (schema at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L2854-L2879`);
4. **49 distinct 7×7 `map_chunk` positions**, each with 24 sections of repeatable stone/dirt/grass terrain, NBT heightmaps, chunk data, block entities, light masks, and one 2048-byte light array. `chunkData` was 2,245 bytes and every complete uncompressed packet body was 4,347 bytes. The exact fixture is `research/benchmarks/local-server.mjs:L28-L86`, sent at `L92-L111`. The map_chunk fields match `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L3185-L3291`.

This is a deterministic, schema-valid workload, not a claim that highly compressible test terrain has the same entropy or allocation profile as a production world. Server-side NMP compression was enabled at its normal threshold of 256 (`minecraft-protocol@1.68.0:src/server/login.js:L179-L182`). Every client-side received post-decompression packet body was checked in TCP order against the server serializer's byte length and SHA-256 (`research/benchmarks/benchmark-a-scenario.mjs:L87-L118`). A contained **108 connected clients and 5,292 verified map_chunk packets**; all scenario joins equaled disconnects and every `serverErrors` array was empty.

### 2.2 Memory method and what the numbers mean

- A used a fresh child process **per scenario**, with `--expose-gc`. Empty/require scenarios measured before versus after the workload. Connected scenarios loaded modules, measured a stabilized shared baseline, then connected/hydrated clients sequentially. Each client had four post-GC samples at 50 ms; baselines and server samples had five at 75 ms. The reported stable point is the component-wise median of the final three samples; **every raw sample remains in JSON** (`research/benchmarks/common.mjs:L19-L50`).
- The metrics are exactly `rss`, `heapUsed`, `heapTotal`, `external`, and `arrayBuffers`, in bytes. Load time is measured independently of the post-client GC sampling; `totalConnectedLoadMs` is the sum of client login+packet/application times, not total process runtime. Full-precision values are in CSV/JSON. Tables below round only milliseconds to three decimals.
- The local server is a **different child process**. Its stabilized RSS is shown for isolation, never added to a client delta and never silently “subtracted.” A values describe the client benchmark process, not the coordinator, not server overhead, and not their sum.
- The first client can include shared protocol compilation/cache costs: NMP caches compiled schemas per state/direction/version (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L12-L16,L27-L44`). Subsequent per-client deltas are therefore not interchangeable with the first. `benchmark-a-per-client.csv` preserves every marginal step rather than hiding this behind one average.
- **Benchmark-process memory is not sum-of-bot memory.** Co-located bots share loaded modules and schema caches. `averageProcessDeltaPerClient = (final shared-process baseline delta)/N` is only an average increment in that scenario, not standalone memory per bot. Separate processes would each pay the empty-Node and module baselines; adding either set of numbers to the other is invalid.
- `global.gc()` requests V8 collection; it does not guarantee native/external reclamation or return of allocator pages to Windows. RSS can include runtime/code/shared pages and is noisy under other host activity. `heapUsed` is not a complete native-memory measure, while `external`/`arrayBuffers` include backing allocations rather than only the logical byte lengths retained by the benchmark. The Node memory API documentation is [N-MEM], accessed 2026-12-15. One sequential run is an observation, not a confidence interval or leak proof.

### 2.3 Zero-parse mechanism: disclosed private shim, not normal NMP relabeled

There is no functioning public selective-parsing switch in this installed source. `Client` creates `packetsToParse = {}` and passes it (`minecraft-protocol@1.68.0:src/client.js:L22-L24,L43-L53`), but `createDeserializer` ignores that property and always constructs `FullPacketParser` (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L51-L53`). Although the API document mentions `packetsToParse`, the actual factory has no implementation for it (`minecraft-protocol@1.68.0:docs/API.md:L409-L416`). Therefore the benchmark did **not** call ordinary parsed NMP “zero parse.”

The benchmark-only shim in `research/benchmarks/benchmark-a-scenario.mjs:L15-L43`:

1. wraps each newly installed deserializer's private `parsePacketBuffer` method after NMP state changes;
2. decodes only the packet-ID VarInt itself (`research/benchmarks/common.mjs:L79-L100`);
3. for PLAY `map_chunk` ID `0x25`, returns before the original ProtoDef call and creates a raw `Buffer.from(buffer)` copy plus a one-field sentinel object;
4. delegates every non-map_chunk packet to the original parser.

This interception point is real because `FullPacketParser._transform` dynamically calls `this.parsePacketBuffer(chunk)` (`protodef@1.19.0:src/serializer.js:L59-L91`). The shim remains after framing/decompression, so it does not bypass TCP, encryption, framing, decompression, login, configuration, or other packet parsing. It is private benchmark instrumentation, **not a supported NMP API or a library implementation**.

Validation required, per zero-parse client: exactly 49 bypasses, a raw-only sentinel with no parsed chunk fields, 49 retained raw packet bodies, 213,003 logical raw bytes, and all 49 hashes/lengths equal to full-parser/server bytes (`research/benchmarks/benchmark-a-scenario.mjs:L91-L118,L134-L151`). All 36 zero-parse clients passed (1,764 bypassed chunks). Parsed NMP deliberately retained all 49 parsed params objects per client; Mineflayer retained stock world/plugin state and no separate packet-object array. Consequently, the comparison measures parsing **plus the stated retention models**, not a pure CPU-only parser ablation or Mineflayer-equivalent hydration.

> **Coverage warning:** the original `nmp-parsed` scenarios are a deliberate **parsed-retention workload**, not a default bare-NMP/no-extra-retention memory baseline. They must not be directly compared with zero-parse raw recording as though the retention models were equivalent. The separate `nmp-parsed-default` addendum in §3.4 supplies the requested ordinary full-parser/no-extra-retention baseline; even there, zero-parse raw recording has a different purpose and must not be treated as an apples-to-apples savings estimate.

## 3. Benchmark A results

### 3.1 Empty process and module loading (exact bytes)

| Scenario | Workload ms | Baseline RSS | ΔRSS | ΔheapUsed | ΔheapTotal | Δexternal | ΔarrayBuffers |
|---|---:|---:|---:|---:|---:|---:|---:|
| Empty Node | 201.807 | 54,362,112 | 73,728 | 37,008 | -1,048,576 | 0 | 0 |
| `require('minecraft-protocol')` | 407.009 | 54,161,408 | 22,147,072 | 11,877,496 | 27,410,432 | 536,658 | 68,336 |
| `require('mineflayer')` | 431.957 | 54,194,176 | 23,691,264 | 12,624,312 | 27,934,720 | 601,994 | 68,336 |

These are separate fresh processes, so module-load deltas include each runtime's own loaded module graph. Negative heapTotal movement in the idle scenario illustrates allocator/VM variation rather than “negative bot memory.”

### 3.2 Connected process RSS and isolated server RSS (exact bytes)

| Scenario | N | Baseline RSS | Final client-process RSS | ΔRSS | Average ΔRSS/client | Sum client load ms | Separate server final RSS |
|---|---:|---:|---:|---:|---:|---:|---:|
| Mineflayer | 1 | 85,254,144 | 118,317,056 | 33,062,912 | 33,062,912.00 | 467.150 | 118,919,168 |
| Full-parse NMP + parsed retention (original) | 1 | 84,299,776 | 118,853,632 | 34,553,856 | 34,553,856.00 | 583.579 | 120,025,088 |
| Zero-parse shim | 1 | 83,890,176 | 118,456,320 | 34,566,144 | 34,566,144.00 | 564.462 | 119,201,792 |
| Mineflayer | 10 | 87,392,256 | 129,613,824 | 42,221,568 | 4,222,156.80 | 1,434.382 | 162,406,400 |
| Full-parse NMP + parsed retention (original) | 10 | 84,873,216 | 179,331,072 | 94,457,856 | 9,445,785.60 | 2,237.818 | 164,397,056 |
| Zero-parse shim | 10 | 84,529,152 | 159,682,560 | 75,153,408 | 7,515,340.80 | 2,034.482 | 162,811,904 |
| Mineflayer | 25 | 87,666,688 | 149,315,584 | 61,648,896 | 2,465,955.84 | 3,325.265 | 165,326,848 |
| Full-parse NMP + parsed retention (original) | 25 | 85,016,576 | 221,003,776 | 135,987,200 | 5,439,488.00 | 4,338.997 | 165,036,032 |
| Zero-parse shim | 25 | 84,525,056 | 178,806,784 | 94,281,728 | 3,771,269.12 | 4,177.129 | 164,806,656 |

The large first-client increment includes shared protocol initialization. The falling average with N is not a promise that the marginal cost of every later bot is identical; use the actual per-client CSV before sizing anything.

### 3.3 Other exact client-process deltas

| Scenario | N | ΔheapUsed | ΔheapTotal | Δexternal | ΔarrayBuffers |
|---|---:|---:|---:|---:|---:|
| Mineflayer | 1 | 6,146,256 | 5,849,088 | 267,481 | 333,013 |
| Full-parse NMP + parsed retention (original) | 1 | 5,617,080 | 6,635,520 | 786,432 | 851,968 |
| Zero-parse shim | 1 | 4,316,880 | 5,062,656 | 1,048,576 | 1,114,112 |
| Mineflayer | 10 | 15,242,936 | 47,529,984 | 2,663,665 | 2,729,201 |
| Full-parse NMP + parsed retention (original) | 10 | 25,381,968 | 60,624,896 | 9,109,526 | 9,175,040 |
| Zero-parse shim | 10 | 15,122,520 | 48,787,456 | 11,075,584 | 11,141,120 |
| Mineflayer | 25 | 28,706,736 | 59,588,608 | 6,198,539 | 6,198,619 |
| Full-parse NMP + parsed retention (original) | 25 | 44,915,952 | 151,224,320 | 22,413,312 | 22,478,848 |
| Zero-parse shim | 25 | 20,426,584 | 56,205,312 | 27,787,264 | 27,852,800 |

**Bounded interpretation:** within the original deliberate parsed-retention ablation, zero-parse consistently used less `heapUsed` than full parsing, and at 10/25 clients less RSS. At one client its RSS was 12,288 bytes higher. These are observations about different retention models, **not a default-NMP baseline comparison and not an estimate of zero-parse savings**. Zero-parse also had higher `external`/`arrayBuffers` in this run, so `heapUsed` alone is not a total-savings measure. Mineflayer likewise cannot be ranked as though it retained the same objects: it hydrated world state rather than retaining every parsed packet. Elapsed differences are single-run local timings with host noise, not a demonstrated production speedup.

### 3.4 Addendum: default full-parse NMP with no extra packet retention

The three `nmp-parsed-default` scenarios were run sequentially after the original evidence was complete. Each used a fresh scenario child and separate server child with the same 1.20.4 fixture, packet validation, GC schedule, and cleanup, plus unique offline usernames. Ordinary unpatched `FullPacketParser`/ProtoDef handling parsed every packet; the callback verified `chunkData`, X/Z coordinates, all 49 raw body lengths and SHA-256 hashes. **No zero-parse shim was installed.** After each callback, the parsed `data` and raw `buffer` were allowed to leave scope. The default path has `parsedPackets === null` and `rawPackets === null`; only 49 hash strings and scalar counters remain (`research/benchmarks/benchmark-a-scenario.mjs:L45-L58,L87-L118,L145-L163`). There is no Mineflayer world hydration in this family.

All three scenarios **passed**: 36 clients, 1,764 verified chunks, zero retained parsed params, zero retained raw chunk buffers, zero raw retained bytes, and zero server errors. Exact per-client records are in `research/benchmarks/benchmark-a-parsed-default-per-client.csv`; full raw samples are in `benchmark-a-parsed-default-results.json`.

| Scenario | N | Baseline RSS | Final client-process RSS | ΔRSS | Average ΔRSS/client | Sum client load ms | Separate server final RSS |
|---|---:|---:|---:|---:|---:|---:|---:|
| Default full-parse NMP, no extra retention | 1 | 85,274,624 | 118,751,232 | 33,476,608 | 33,476,608.00 | 652.093 | 120,565,760 |
| Default full-parse NMP, no extra retention | 10 | 84,713,472 | 158,679,040 | 73,965,568 | 7,396,556.80 | 2,300.419 | 162,004,992 |
| Default full-parse NMP, no extra retention | 25 | 84,717,568 | 167,800,832 | 83,083,264 | 3,323,330.56 | 4,506.822 | 169,062,400 |

| Scenario | N | ΔheapUsed | ΔheapTotal | Δexternal | ΔarrayBuffers |
|---|---:|---:|---:|---:|---:|
| Default full-parse NMP, no extra retention | 1 | 4,380,136 | 5,062,656 | 65,536 | 131,072 |
| Default full-parse NMP, no extra retention | 10 | 10,835,336 | 45,580,288 | 655,360 | 720,896 |
| Default full-parse NMP, no extra retention | 25 | 14,476,432 | 116,883,456 | 983,040 | 1,048,576 |

These are the requested default bare-NMP/no-extra-retention observations. They do not make zero-parse raw recording an equivalent workload: default NMP discards transient parsed chunks after validation, while zero-parse deliberately retains every raw chunk body. The addendum validator returned `"status": "pass"` for all field, retention, delta, CSV, cleanup, and hash checks, and confirmed that the original evidence remained byte-for-byte unchanged (`research/benchmarks/benchmark-a-parsed-default-validation.stdout.txt:L1-L43`).

## 4. Benchmark B: genuine Worker hydration and termination

### 4.1 Method and preflight failure

Each cycle used one new Worker which required Mineflayer, created a genuine offline bot, completed local login/configuration/PLAY, received the same packet types and 49 chunks, and verified 49 world columns plus inventory (`research/benchmarks/benchmark-b-worker.mjs:L41-L100`). This is **full Mineflayer hydration**, not a require/workload proxy. The Worker stayed alive with that state allocated until the coordinator awaited `worker.terminate()`, ran coordinator `global.gc()`, waited 200 ms, and took repeated post-GC samples (`research/benchmarks/run-benchmark-b.mjs:L92-L145`). Node documents `terminate()` as stopping JavaScript execution as soon as possible [N-WORKER], accessed 2026-12-15; its exit code of 1 is expected for these intentional terminations and was not treated as a hydration failure.

Cycle 1 is called cold only because it is the first Worker in this coordinator. Cycles 2–5 are process-warm repetitions but **new Workers/new isolates with fresh module caches**, not a same-isolate warm `require`. Parent/coordinator RSS contains the Worker but excludes the separate server. Worker-called `v8.getHeapStatistics()` supplies the best available isolate-scoped heap increment [N-V8]; 10 ms interval peaks are sampled maxima, not a guaranteed instantaneous maximum. The `array_buffers` field was absent from the installed V8 statistics, so JSON `null` means **unavailable**, not zero.

The initial harness preflight failed before any Worker ran with exact error **`Error [ERR_WORKER_INVALID_EXEC_ARGV]: Initiated Worker with invalid execArgv flags: --expose-gc`**. It is preserved in `benchmark-b-preflight-invalid-execargv.*`. The corrected run does not pass a per-worker flag and is the only run used for B measurements. This was a harness failure, not a blocked Mineflayer hydration result.

### 4.2 Exact cycle observations

Times below are milliseconds rounded to three decimals; all memory is exact bytes. `Worker Δused heap` is the hydrated-minus-started isolate value. `Sampled peak RSS` is the coordinator's 10 ms sampler through termination.

| Cycle | Online boot | Require | Create bot | Hydrate after create | Worker start→hydrated | Worker Δused heap | Sampled peak RSS | Terminate ms | RSS after terminate+GC+200 ms | Post-cycle stable RSS |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 cold-first | 76.673 | 448.289 | 104.162 | 465.020 | 1,018.364 | 40,740,168 | 134,922,240 | 5.454 | 119,742,464 | 119,767,040 |
| 2 warm-new-isolate | 42.566 | 433.630 | 92.935 | 377.073 | 904.805 | 31,440,864 | 136,306,688 | 4.122 | 119,685,120 | 119,742,464 |
| 3 warm-new-isolate | 40.806 | 433.639 | 91.895 | 355.975 | 882.405 | 32,365,184 | 137,797,632 | 3.537 | 120,147,968 | 120,238,080 |
| 4 warm-new-isolate | 37.221 | 434.316 | 87.090 | 313.832 | 836.118 | 32,830,072 | 136,368,128 | 3.294 | 119,754,752 | 119,791,616 |
| 5 warm-new-isolate | 35.601 | 430.556 | 93.943 | 300.823 | 826.206 | 32,274,264 | 136,548,352 | 4.298 | 120,143,872 | 120,188,928 |

All five cycles passed full hydration and cleanup; the separate server recorded five joins, five disconnects, and zero errors. Parent-online-to-hydrated times were respectively 1,043.505, 927.216, 902.371, 857.382, and 849.281 ms. Warm repetitions were faster in this run, but fresh isolates, JIT/GC timing, localhost scheduling, and other host load prevent a causal cache conclusion.

### 4.3 RSS did not return to the initial baseline

Initial stable RSS was **55,246,848 bytes**. Final post-cycle stable RSS was **120,188,928 bytes**, a **64,942,080-byte increase**; `exactlyReturned` is false. Over the same endpoints, parent `heapUsed` increased only 361,136 bytes, `heapTotal` 524,288 bytes, while `external` and `arrayBuffers` deltas were zero. Cycle-level pre/post values and the separate Worker heap statistics are in the raw JSON.

This verifies only the measured fact: **RSS did not return to baseline after terminate + parent GC + 200 ms + subsequent stabilized samples**. It does not prove a JavaScript leak, does not isolate native ownership of every retained page, and does not imply that RSS can never fall later. V8, Node/native allocators, Worker startup/runtime code, and the OS may retain RSS. No 100% reclamation promise is made.

## 5. Exact terminal completion records

A's final stdout record was:

```text
BENCHMARK_A_COMPLETE {"status":"pass","resultPath":"E:\\mineflayer\\mineflayer-lite\\research\\benchmarks\\benchmark-a-results.json","scenarios":[{"scenario":"empty-node","count":0,"status":"pass"},{"scenario":"require-nmp","count":0,"status":"pass"},{"scenario":"require-mineflayer","count":0,"status":"pass"},{"scenario":"mineflayer","count":1,"status":"pass"},{"scenario":"nmp-parsed","count":1,"status":"pass"},{"scenario":"nmp-zero","count":1,"status":"pass"},{"scenario":"mineflayer","count":10,"status":"pass"},{"scenario":"nmp-parsed","count":10,"status":"pass"},{"scenario":"nmp-zero","count":10,"status":"pass"},{"scenario":"mineflayer","count":25,"status":"pass"},{"scenario":"nmp-parsed","count":25,"status":"pass"},{"scenario":"nmp-zero","count":25,"status":"pass"}]}
```

The separate parsed-default addendum's final stdout record was:

```text
BENCHMARK_A_PARSED_DEFAULT_COMPLETE {"status":"pass","resultPath":"E:\\mineflayer\\mineflayer-lite\\research\\benchmarks\\benchmark-a-parsed-default-results.json","scenarios":[{"scenario":"nmp-parsed-default","count":1,"status":"pass"},{"scenario":"nmp-parsed-default","count":10,"status":"pass"},{"scenario":"nmp-parsed-default","count":25,"status":"pass"}]}
```

B's final stdout record was:

```text
BENCHMARK_B_COMPLETE {"status":"pass","resultPath":"E:\\mineflayer\\mineflayer-lite\\research\\benchmarks\\benchmark-b-results.json","rssReclamationObservation":{"initialBaselineRss":55246848,"finalPostCycleRss":120188928,"deltaBytes":64942080,"exactlyReturned":false,"interpretation":"exact numeric observation only; equality is not required for PASS and no full-reclamation guarantee is made"},"server":{"joins":5,"disconnects":5,"serverErrors":[]}}
```

The proxy probe ended with `PROXY_PROBE_COMPLETE {"status":"pass","externalNetwork":false}`. A subsequent independent artifact check (`cmd /c "node research\benchmarks\validate-artifacts.mjs > research\benchmarks\artifact-validation.stdout.txt 2>&1"`) also returned `"status": "pass"` for all 12 scenarios, 108 clients, 5,292 verified chunks, 1,764 zero-parse bypasses, five Worker cycles, and the CSV/final-delta arithmetic. No benchmark process or server remained running after cleanup.

## 6. Final PASS / FAIL / BLOCKED matrix

“PASS” means the stated source check or local test passed, not production certification. No external proxy/account test was attempted.

| Requested item | Result | Evidence / limitation |
|---|---|---|
| A: empty Node | **PASS** | Fresh `--expose-gc` child; all five metrics recorded. |
| A: require NMP | **PASS** | Exact module-load delta and elapsed time. |
| A: require Mineflayer | **PASS** | Exact module-load delta and elapsed time. |
| A: connected Mineflayer 1 / 10 / 25 | **PASS / PASS / PASS** | Each received login+position+window_items+49 chunks and hydrated 49 columns; no server errors. |
| A: original full-parse NMP + parsed retention 1 / 10 / 25 | **PASS / PASS / PASS** | Deliberate retention ablation, not default NMP memory; all parsed objects retained and raw hashes matched. |
| A: default full-parse NMP, no extra retention 1 / 10 / 25 | **PASS / PASS / PASS** | Separate addendum; all 49 fields/hashes verified per bot, but zero parsed params and zero raw chunk buffers retained. |
| A: zero-parse NMP 1 / 10 / 25 | **PASS / PASS / PASS** | Disclosed private shim; 49 verified bypasses and 49 raw buffers per bot. |
| Public NMP selective zero-parse API | **BLOCKED** | `packetsToParse` is passed but ignored by the installed deserializer factory; the benchmark therefore used explicitly disclosed instrumentation instead of mislabeling normal parsing. |
| B: cold Worker require + genuine hydration | **PASS** | 49 columns and inventory hydrated; cycle 1 timings/memory retained. |
| B: warm repetitions, five total cycles | **PASS** | Five fresh isolates, full hydration, awaited termination, GC+200 ms, sequential cleanup. |
| B: full RSS reclamation to baseline | **FAIL (observation, not workload failure)** | Final RSS remained 64,942,080 bytes above initial baseline; no leak verdict or reclamation guarantee. |
| B: initial harness flag preflight | **FAILED, corrected and rerun** | Exact `ERR_WORKER_INVALID_EXEC_ARGV` preserved separately; excluded from final measurements. |
| Custom raw TCP/SOCKS tunnel primitive | **PASS (source capability)** | `SocksClient.createConnection` returns a full-duplex socket suitable for `setSocket`; no external proxy tested. |
| Stock NMP SRV priority/weighted selection | **FAIL** | Uses `addresses[0]` only; no priority/weight algorithm. |
| Preserve original handshake `serverHost` after stock SRV | **FAIL** | Stock SRV mutates `options.host`, and setProtocol reads the mutated value. A custom adapter must preserve identity separately. |
| SRV resolution when a custom proxy `connect` is supplied | **BLOCKED in stock adapter path** | Supplying `connect` bypasses installation of the default TCP/DNS callback; the proxy adapter must resolve/select SRV itself. |
| Core `proxy:` URI parsing for raw Minecraft | **BLOCKED** | No such core option in NMP 1.68.0; custom SOCKS/HTTP CONNECT code is required. |
| `socks5` / `socks5h` URI auth support in installed agent | **PASS (library)** | URI decode, DNS behavior, and SOCKS5 user/pass verified by source/no-network probe. Raw NMP integration remains custom. |
| `socks4` URI support/auth in installed agent | **PASS with constraint** | Type 4 and `userId` supported; no SOCKS5-style password authentication. Raw NMP integration remains custom. |
| `http` / `https` URI Basic auth in installed agents | **PASS (library)** | Basic proxy authorization source verified; raw Minecraft CONNECT/auth/status handling remains custom. |
| NMP examples used directly with probe `proxy-agent@8.0.3` | **FAIL (version mismatch)** | Examples declare 3.x; v8 named export produced exact constructor TypeError. Use the v8 API rather than the legacy constructor form. |
| NMP `agent` covers Yggdrasil/session calls | **PASS (source path)** | Agent reaches `node-fetch` through Yggdrasil. |
| NMP `agent` covers all installed Microsoft auth requests | **FAIL** | Default live/Xbox/Java managers use global fetch without agent/dispatcher; all auth routes need explicit compatible routing or fail closed. |
| Per-bot Microsoft profile isolation | **PASS only when explicitly configured** | Unique `profilesFolder` is supported; default is shared, and FileCache has no cross-process lock. |
| Health/timeout/reconnect production supervisor | **FAIL as built-in capability** | Keepalive/socket/socks timers are useful primitives, but connect-progress deadlines, backoff/deduplication, proxy-agent destruction, and stale-attempt cleanup must be implemented by the application. |
| Known proxy issues documented with evidence | **PASS** | Issue/PR URLs and access dates above; no unverified root-cause claims. |
| Live external SOCKS/HTTP proxy + Microsoft account validation | **BLOCKED by research constraint** | No external network/account or real credentials used; source and local/no-network results must not be presented as live interoperability certification. |

## 7. Implementation bottom line

Use a custom transport coordinator that separates `originalServerHost`, selected SRV target, proxy destination, and handshake identity. Implement RFC 2782 priority/weighted ordering and preserve the original hostname for virtual hosts. Parse proxy URIs with the installed library's actual major-version API, keep local-vs-remote DNS semantics explicit, and treat raw game tunneling and authentication HTTP routing as two independent required paths. Isolate each account's cache and serialize cache access. Put all attempts under one health/reconnect state machine with bounded negotiation/login/spawn stages, stale-generation rejection, full socket/timer/agent cleanup, and backoff.

For memory, use the measured per-process and per-client records rather than a universal “MB per bot” constant. Use `nmp-parsed-default` for the ordinary no-extra-retention NMP baseline; the original `nmp-parsed` rows measure deliberate parsed retention. Zero-parse remains only a benchmark-specific raw-recording hypothesis: it is private instrumentation with a different retention model, not a production-ready public NMP feature or an equivalent-memory comparison. Worker termination reclaimed some live workload memory but did not return process RSS to baseline, so a tiered design needs headroom for retained runtime/allocator pages and must measure its own target host before claiming capacity.

## References

All web sources were accessed **2026-12-15**. Installed-package citations use the exact path relative to `research/_probe/node_modules/<package>/`.

[ref-rfc2782]: https://www.rfc-editor.org/rfc/rfc2782 "RFC Editor, RFC 2782 — DNS SRV; Priority, Weight, and Usage rules"
[ref-issue3457]: https://github.com/PrismarineJS/mineflayer/issues/3457 "PrismarineJS/mineflayer#3457 — Can't use socks5 proxy"
[ref-issue3457-comments]: https://github.com/PrismarineJS/mineflayer/issues/3457#issuecomment-3194319464 "Mineflayer #3457 comments, including SRV follow-up"
[ref-issue3229]: https://github.com/PrismarineJS/mineflayer/issues/3229 "PrismarineJS/mineflayer#3229 — Add SRV Resolver when using Socks5"
[ref-pr1420]: https://github.com/PrismarineJS/node-minecraft-protocol/pull/1420 "PrismarineJS/node-minecraft-protocol#1420 — proposed built-in proxy support"
[ref-pr1420-msa-comment]: https://github.com/PrismarineJS/node-minecraft-protocol/pull/1420#issuecomment-3476547640 "NMP PR #1420 comment reporting agent not reaching MSA auth"
[ref-auth-pr143]: https://github.com/PrismarineJS/prismarine-auth/pull/143 "PrismarineJS/prismarine-auth#143 — closed, unmerged proxy-support PR"
[N-MEM]: https://nodejs.org/docs/latest-v24.x/api/process.html#processmemoryusage "Node.js v24.x process.memoryUsage documentation"
[N-WORKER]: https://nodejs.org/docs/latest-v24.x/api/worker_threads.html#workerterminate "Node.js v24.x worker.terminate documentation"
[N-V8]: https://nodejs.org/docs/latest-v24.x/api/v8.html#v8getheapstatistics "Node.js v24.x v8.getHeapStatistics documentation"

=== FILE: 08-prior-art-testing-and-packaging.md ===

# Prior Art, Deterministic Validation, and TypeScript/Worker Packaging

**Research and live-web access date:** 2026-12-15. **Workspace/runtime:** Windows 11, four logical processors, 7.86 GiB RAM, Node `v24.22.3`; installed protocol stack from `research/00-ENV-AND-VERSIONS.md`. This is a source audit and a **proposed** validation/packaging plan, not a claim that the unimplemented LiteBot/BotPool has passed tests or outperformed another client. No package was installed, no account was used, and no remote Minecraft server was contacted. Repository snapshots were shallow-cloned only into the approved external temp directory.

## 0. Evidence labels and decisions

- **[V-L]** verified in an installed package; citations use exact `package@version:path:Lx-Ly` under `research/_probe/node_modules`.
- **[V-W]** verified in source/docs at the linked immutable commit/tag. Every external project row below identifies the audited commit; “current” means that commit on the access date, not an unversioned branch assumption.
- **[E]** a small local probe was actually executed, with runtime and limitations stated inline.
- **[I]** inference/design recommendation derived from cited mechanisms.
- **[P]** proposed test, fixture, CI gate, or resource cap. **No [P] row is a completed test or measured result.**
- **Status labels:** **active** means a non-archived repository with observed project pushes/commits in the last year; **abandoned** means archived, an explicit maintainer abandonment/broken notice, or no default-branch code push for over two years and therefore unsuitable as a maintained dependency; **unknown/maintenance** means recent dependency automation exists but the audited source itself is old or declared broken. GitHub `updated_at` is not treated as development activity.

Decisions up front:

1. **[I] Differentiate on a tested ownership boundary, not “lightweight” adjectives.** The defensible distinction is the proposed single physical Tier0 connection owner, scoped Tier1 resources, epoch/generation-checked Tier2 workers, continuous inbound/outbound journals, and explicit replay/activation/dehydration barriers. None of the surveyed source implements that exact combination. This is a scope distinction, **not proof of lower RAM, better anti-cheat behavior, or transparent arbitrary-plugin migration**.
2. **[I] Adopt mechanisms selectively:** Mineflayer's per-internal-plugin opt-out; proxy state/compression checks; Azalea's shared-world/strong-view model and deterministic simulation; SoulFire's durable intent, generation checks, control leases, cancellation of queued calls, and resync-required event semantics; flying-squid's reference-counted columns. Reject unscoped hot reload, unbounded event queues, duplicate response writers, and timer/listener leakage.
3. **[P] Make three offline layers mandatory before claims:** pure deterministic units; loopback NMP client/server integration including 20 bots and fault injection; optional pre-provisioned local Vanilla/Paper/Minestom E2E. NMP's server is a protocol fixture, **not** an anti-cheat or production-server emulator.
4. **[I] Package ESM-only for Node `>=22`, using `tsc` with `module`/`moduleResolution: NodeNext`, not a dual build and not a single-file bundle.** Keep an emitted worker beside its caller, use `new URL('./worker.js', import.meta.url)` only for compiled JS, give TS development runners an explicit `.ts` worker and loader flags, and test the actual packed npm artifact.

## 1. Prior art and differentiation

### 1.1 Audited identities, status, and what the code actually does

| Project and immutable identity | Status on 2026-12-15 | Source-backed architectural finding |
|---|---|---|
| **PrismarineJS/mineflayer**, installed `4.39.0`; upstream HEAD [`34bcfd254585f6cda0da17cb4b0f88537fdc7659`](https://github.com/PrismarineJS/mineflayer/tree/34bcfd254585f6cda0da17cb4b0f88537fdc7659) | **Active**; repository metadata observed `pushed_at=2026-12-13`. | `loadInternalPlugins` defaults true, while `plugins[name]:false` disables an internal and a function replaces it. Internal functions are queued before external functions, then run on `inject_allowed`; this is selective construction, not hot unload. [V-L] `mineflayer@4.39.0:lib/loader.js:L66-L78,L91-L102,L115-L135`; `mineflayer@4.39.0:lib/plugin_loader.js:L5-L27,L29-L50`. The same selection/injection mechanism is present in [upstream HEAD](https://github.com/PrismarineJS/mineflayer/blob/34bcfd254585f6cda0da17cb4b0f88537fdc7659/lib/loader.js#L67-L135), whose plugin list differs from the installed snapshot and is not substituted for it. |
| **JungleDome/mineflayer-plugin-manager** [`423f55204b067e0bb2d99b2a9a4d097c5c8adb53`](https://github.com/JungleDome/mineflayer-plugin-manager/tree/423f55204b067e0bb2d99b2a9a4d097c5c8adb53), manifest `1.0.1` | **Abandoned** for dependency purposes: last code push 2022-10-26, although not GitHub-archived. | A JS `Proxy` records added bot properties/listeners; unload clears `require.cache` entries and calls reset. [Source](https://github.com/JungleDome/mineflayer-plugin-manager/blob/423f55204b067e0bb2d99b2a9a4d097c5c8adb53/src/PluginManager.ts#L67-L121). It does not track timers, pending promises, nested event emitters, channel registrations, or closure state. Listener removal bookkeeping compares arrays with `==` and `x == [...args]`, which cannot provide reliable identity for distinct registration arrays; removal/reset is best-effort, not safe state hibernation. [BotProxy](https://github.com/JungleDome/mineflayer-plugin-manager/blob/423f55204b067e0bb2d99b2a9a4d097c5c8adb53/src/BotProxy.ts#L34-L80), [reset](https://github.com/JungleDome/mineflayer-plugin-manager/blob/423f55204b067e0bb2d99b2a9a4d097c5c8adb53/src/BotProxy.ts#L88-L121). |
| **node-minecraft-protocol proxy example**, HEAD [`dacf62ef40cc559429537a303ac246ee9cede175`](https://github.com/PrismarineJS/node-minecraft-protocol/tree/dacf62ef40cc559429537a303ac246ee9cede175) | **Active** project; example audited at that commit. | Creates a local server and a fresh outbound client per login, forwards only PLAY↔PLAY, disables automatic keepalive on both ends, propagates compression, and checks parse→serialize raw-byte identity in both directions. [Proxy code](https://github.com/PrismarineJS/node-minecraft-protocol/blob/dacf62ef40cc559429537a303ac246ee9cede175/examples/proxy/proxy.js#L72-L168). Useful for fixtures and two-ended fault checks; it starts a new session rather than attaching a worker to an existing one. |
| **PrismarineJS/prismarine-proxy** [`abc20610064d87262fb88592b946d21c33ec85ef`](https://github.com/PrismarineJS/prismarine-proxy/tree/abc20610064d87262fb88592b946d21c33ec85ef) | **Active** project push 2026-10-06; tiny API, not a general hibernation framework. | `InstantConnectProxy` sends a synthetic early login, creates an upstream client, and writes two respawns on upstream login to synchronize dimensions; it disables keepalive on both ends and maintains upstream clients by downstream ID. [Source](https://github.com/PrismarineJS/prismarine-proxy/blob/abc20610064d87262fb88592b946d21c33ec85ef/src/instant_connect_proxy.js#L19-L89). Its login/respawn trick is specific to proxy bootstrapping and **must not** be replayed as fresh input into an established Tier2 epoch. |
| **PrismarineJS/flying-squid** [`fa022792d30e79f96c8c8dbf659fc61ae4177b4f`](https://github.com/PrismarineJS/flying-squid/tree/fa022792d30e79f96c8c8dbf659fc61ae4177b4f), `1.12.0` | **Active**; 2026 default-branch release, with later repository pushes. | Full JS server with NMP, world generation, plugin initialization readiness, and Mineflayer integration tests. Columns have per-player `loadedChunks` plus a shared use count; only the final unloader removes the shared column. [World refcounting](https://github.com/PrismarineJS/flying-squid/blob/fa022792d30e79f96c8c8dbf659fc61ae4177b4f/src/lib/plugins/world.js#L117-L139). It supports broad 1.8–1.21 families, but [login code](https://github.com/PrismarineJS/flying-squid/blob/fa022792d30e79f96c8c8dbf659fc61ae4177b4f/src/lib/plugins/login.js#L149-L153) explicitly skips messy 1.19+ player-info/chat-signing behavior, so it is not a complete vanilla/anti-cheat oracle. |
| **azalea-rs/azalea (Rust)** [`982ca373eddc140f9248729273bf997adb596700`](https://github.com/azalea-rs/azalea/tree/982ca373eddc140f9248729273bf997adb596700) | **Active**; commit 2026-12-14. | Bevy ECS, typed packet/client plugins, first-class swarms, and a `Simulation` that serializes injected packets and uses a single-threaded executor. [Simulation](https://github.com/azalea-rs/azalea/blob/982ca373eddc140f9248729273bf997adb596700/azalea-client/src/test_utils/simulation.rs#L53-L126). A `PartialWorld` owns strong per-client chunk/entity views while a shared `World` stores weak columns, enabling deduplication; registries are per world to reduce swarm memory. [World](https://github.com/azalea-rs/azalea/blob/982ca373eddc140f9248729273bf997adb596700/azalea-world/src/world.rs#L16-L29,L77-L105), [registries](https://github.com/azalea-rs/azalea/blob/982ca373eddc140f9248729273bf997adb596700/azalea-registry/src/holder/mod.rs#L43-L55). Only one Minecraft version is targeted natively; ViaVersion is a separate plugin/non-goal. [README](https://github.com/azalea-rs/azalea/blob/982ca373eddc140f9248729273bf997adb596700/README.md#L11-L42). |
| **soulfiremc-com/SoulFire** [`20fa437227132324be14adec21a351207daf0c41`](https://github.com/soulfiremc-com/SoulFire/tree/20fa437227132324be14adec21a351207daf0c41) | **Active**; commit on access date. | Current source runs deep-copied real Minecraft clients through Fabric, each with isolated options and connection-scoped tasks; ViaVersion translates afterward. It is not a Mineflayer drop-in. [Bot construction](https://github.com/soulfiremc-com/SoulFire/blob/20fa437227132324be14adec21a351207daf0c41/mod/src/main/java/com/soulfiremc/server/bot/BotConnection.java#L164-L199,L282-L351). Durable desired bot state is reconciled with live connections using generations, bounded start queues and proxy leases. [State manager](https://github.com/soulfiremc-com/SoulFire/blob/20fa437227132324be14adec21a351207daf0c41/mod/src/main/java/com/soulfiremc/server/BotStateManager.java#L67-L85,L159-L185,L258-L285). API calls run on the owning game thread, time out, and are cancelled so timed-out mutations do not run later. [Thread call](https://github.com/soulfiremc-com/SoulFire/blob/20fa437227132324be14adec21a351207daf0c41/mod/src/main/java/com/soulfiremc/server/bot/BotThreadExecution.java#L29-L77), [task retirement](https://github.com/soulfiremc-com/SoulFire/blob/20fa437227132324be14adec21a351207daf0c41/mod/src/main/java/com/soulfiremc/server/bot/BotThreadTasks.java#L27-L90). |
| **Pandapip1/mineflayer-swarm** [`eda528728ba8bb912e0b51f54b021cf3b1373d34`](https://github.com/Pandapip1/mineflayer-swarm/tree/eda528728ba8bb912e0b51f54b021cf3b1373d34), `1.3.0` | **Abandoned/broken**, despite recent Renovate activity. README explicitly says “Looking for maintainers… lost interest… currently broken.” [Notice](https://github.com/Pandapip1/mineflayer-swarm/blob/eda528728ba8bb912e0b51f54b021cf3b1373d34/README.md#L6-L8). | In-process bot array plus swarm event forwarding and delayed plugin injection; no hibernation, isolation, replay, or resource ownership. The audited event patch emits `this` (the swarm) rather than the `bot`, and name-only plugin loading resolves into `resolvedPlugin` but asserts/stores `plugin`; these are concrete reasons not to treat the README API as a working reference. [Source](https://github.com/Pandapip1/mineflayer-swarm/blob/eda528728ba8bb912e0b51f54b021cf3b1373d34/src/index.ts#L67-L83,L100-L118). |
| **ldrnico/minecraft-bot-client-manager** [`04ebbb1214b57146e081785fb67a6278d362657f`](https://github.com/ldrnico/minecraft-bot-client-manager/tree/04ebbb1214b57146e081785fb67a6278d362657f) | **Active/new; maturity unknown** (last push 2026-11-06; application-only manifest with no test script). | Multi-bot AFK dashboard with per-profile auth directories, proxy pool, reconnect/anti-AFK timers, and a 50 ms `tick_end` loop gated on PLAY. [Source](https://github.com/ldrnico/minecraft-bot-client-manager/blob/04ebbb1214b57146e081785fb67a6278d362657f/server.js#L503-L520,L546-L717). It disables physics only after spawn, does not unload internal plugins/world models, and has no worker/replay hibernation. Timed joins and delayed callbacks can outlive the bot reference they close over; swallow-all process exception handlers are not containment. [Lifecycle](https://github.com/ldrnico/minecraft-bot-client-manager/blob/04ebbb1214b57146e081785fb67a6278d362657f/server.js#L719-L868). |
| **urFate/Afk-Bot** [`c423bc592a231b1cb8edc4284015a78bd45c09fb`](https://github.com/urFate/Afk-Bot/tree/c423bc592a231b1cb8edc4284015a78bd45c09fb) | **Abandoned/archived**; last code commit 2023-02-12, GitHub archived. | Illustrates the common AFK-only design: one full Mineflayer bot, pathfinder, intervals for chat/attack/look/walk, and reconnect by constructing a fresh bot. [Source](https://github.com/urFate/Afk-Bot/blob/c423bc592a231b1cb8edc4284015a78bd45c09fb/bot.js#L11-L25,L27-L113,L135-L180). Spawn-created intervals are not registered for cleanup, and `circleWalk` returns a Promise whose executor never resolves while retaining an interval. Avoid confusing successful AFK behavior with resource-safe sleep/wake. |
| **GoogleSites/mineflayer-lite** [`5646c0c86beaf5921c2418ae48d47ac97d6ec469`](https://github.com/GoogleSites/mineflayer-lite/tree/5646c0c86beaf5921c2418ae48d47ac97d6ec469) | **Abandoned/not an implementation**. | The entire repository is a one-line `# mineflayer-lite` README. It provides no reusable prior art, but it is an existing name collision worth checking before publication. [README](https://github.com/GoogleSites/mineflayer-lite/blob/5646c0c86beaf5921c2418ae48d47ac97d6ec469/README.md). |

**Search-limit statement.** Repository searches for Mineflayer hibernation/hibernate, headless AFK, worker threads, and lightweight/low-memory variants found no additional substantive implementation of the proposed online Tier0↔Tier2 state handoff. “Not found” applies only to those searches and the projects above; it is not proof that no private or differently named implementation exists. In particular, ordinary headless AFK projects keep full Mineflayer models resident and are not hibernation forks.

### 1.2 Mechanisms to adopt versus failure modes to avoid

| Mechanism | Proven implementation | Adoption in this proposal [I] | Failure mode if copied uncritically |
|---|---|---|---|
| Selective internal construction | Mineflayer `loadInternalPlugins` and per-key replacement. | Build Tier1 from explicit capabilities, not a monolithic bot; Tier2 retains full default internals unless an audited replacement is required. | Disabling `blocks`, `entities`, `inventory`, or `physics` makes pathfinder/PVP hydration impossible; selective does not mean arbitrary dependency-free subsets. |
| Ordered plugin readiness | Mineflayer queues bodies until registry/version exists and `inject_allowed` fires. | Load all selected Tier2 plugins before replay; assert dependencies before chunks/login and before ACTIVE. | Late loading loses historical listeners, cached registry/world references, and task state. See report 05, not a generic hot-reload solution. |
| Proxy byte/state checks | NMP example gates PLAY state, forwards compression, and compares raw/serialized buffers. | Golden raw bodies plus reference server/client, compression and reconfiguration cases. | Forwarding every state or forwarding a fresh worker HANDSHAKING/LOGIN into an established connection is invalid. |
| Shared world with per-client views | Azalea weak shared columns and strong partial views; flying-squid use counts. | Consider only same-epoch/same-registry/same-dimension immutable column sharing with refcounts and explicit reset generations. | Entity IDs, registry contents, relative updates, and server-specific views can differ per account; global dedup can corrupt state. Sharing across worker isolates also needs copy/transfer ownership, not JS object aliases. |
| Deterministic simulation | Azalea injects typed packets into a single-threaded app and captures sent packets. | Drive scheduler and packet trace explicitly; compare reference full replay with compact replay. | Sleeping until “probably ready” creates flaky races and does not test barriers. |
| Epoch/generation and control lease | SoulFire durable generations and expiring owner/token lease. | Stamp every request with physical epoch and worker generation; revoke before termination; keep Tier0 as only physical writer. | A timeout alone is insufficient: a queued stale mutation can run later unless the queue entry is retired/cancelled too. |
| Explicit resynchronization | SoulFire drops when consumer not ready, emits `resyncRequired`, resets SDK state on discontinuity, and reports retained-position unavailable. | Use a reset/resync event for lossy **UI observers**; use contiguous journals and fatal gap detection for authoritative hydration. | Copying drop-and-resync into the Tier2 journal would hide missing state. Report 04 I9 requires explicit overflow/quarantine, never healthy continuation after a silent gap. |
| Timer coalescing and disposal | SoulFire groups same-period ViaVersion timers and cancels empty groups. | Coalesce only safe schedulers; record ownership and cancel on last reference. | One task's cadence/phase assumptions can change another's behavior; coalescing is not a license for a global unscoped loop. |
| Raw protocol escape hatch | SoulFire exposes native packet bytes with explicit name expectation; NMP exposes `writeRaw`. | Keep raw writes capability-gated and raw body semantics exact. | Version confusion and dual-writer reserved packets; an escape hatch cannot bypass the arbiter. |
| AFK liveness loop | AFK manager gates `tick_end` on PLAY and stops on configuration/end. | Keep the version-gated liveness kernel in Tier0 at all tiers. | A worker loop, replayed timer, or second `tick_end` producer can duplicate cadence. Periodic reconnect is not hibernation. |
| Hot reload | Plugin-manager clears require cache and recorded listeners/properties. | Prefer fresh bot/worker construction and complete scope disposal. | Timers, closures, event subscriptions outside `bot`, pending remote effects, and module globals survive; plugin-manager is not state replay. |
| Swarm event aggregation | Azalea queue deduplicates chat observed by multiple bots and shrinks at minimum per-client index. | Optional UI-only dedup with explicit bot identity and bounded queue. | Content equality is not packet/event identity across epochs; disconnected bots must not pin the queue forever. Azalea's separate unbounded client event channel only warns at thresholds, so it is not the desired backpressure model. [Queue warnings](https://github.com/azalea-rs/azalea/blob/982ca373eddc140f9248729273bf997adb596700/azalea/src/swarm/mod.rs#L217-L255). |

### 1.3 Capability comparison with the proposed A* architecture

“Proposal” below means reports 03–06: Tier0 retains the real NMP connection, Tier1 is scoped main-thread modules, Tier2 is an injected Mineflayer client in a worker, Jin/Jout are continuous, and ordinary writes require the current `(epoch,generation)` lease. **No superiority is implied by having a feature on paper.**

| Capability | Existing prior art | Proposal difference and unresolved cost |
|---|---|---|
| **Hibernation while remaining online** | AFK bots disable physics or reconnect; plugin-manager attempts unload; none preserves an authenticated physical session while cold-reconstructing full bot state. Azalea/SoulFire do not hibernate their full clients in the audited code. | Cold Tier2 disposal with Tier0 keepalive/configuration/chunk responses and replay later. Requires complete recorder coverage, schema-specific compaction, reserved-writer suppression, and worker cleanup; arbitrary plugin closures are not recoverable generically. |
| **Warm versus cold activation** | SoulFire keeps real client instances; Azalea keeps ECS clients and supports reconnect while retaining selected state. | Proposal permits cold dedicated workers by default, optional preloaded workers, or bounded shards. Warm shadowing still pays double parsing/model memory; no measured winner yet. |
| **Multi-bot** | mineflayer-swarm is an in-process array and declared broken; AFK manager creates full bots; Azalea shares ECS/worlds; SoulFire manages a durable fleet. | BotPool adds per-bot epochs, leases, budgets, and worker fault domains. A single shared Worker for all bots is rejected for untrusted code because one loop/crash affects every shard member. |
| **Proxy** | NMP and prismarine-proxy terminate downstream and create a fresh upstream; prismarine-proxy performs synthetic login/respawn setup. | Proposal is not a downstream client proxy and does not create a second remote login. Its bridge carries post-decryption/post-decompression packet bodies inside one existing epoch. |
| **Protocol versions** | NMP/Mineflayer share broad version data; Azalea targets one native version and uses a separate ViaVersion plugin; SoulFire uses native client plus ViaVersion/Bedrock ecosystem; flying-squid's behavior is incomplete at newer protocol features. | Proposal inherits exact NMP/Mineflayer/data schemas, currently `minecraft-protocol@1.68.0`, `mineflayer@4.39.0`, `minecraft-data@3.119.0`. Every replay mapper and version gate needs testing; 26.1 presence in a whitelist is not proof. |
| **Workers / CPU isolation** | Azalea uses Rust/Tokio tasks and ECS rather than Node workers; SoulFire uses per-bot game threads and blocking/virtual executors; the other Mineflayer projects mainly share one JS isolate. | Dedicated Node Worker per ACTIVE bot gives an explicit terminate/fault domain but adds a second inbound parse, IPC bytes, external buffers, cold replay, and package-path complexity. Workers do not inherently improve I/O efficiency. |
| **State replay / resumption** | Azalea disconnect cleanup retains selected ECS state for reconnect; SoulFire SDK resets on sequence discontinuity and resyncs snapshots but server says old event positions are not retained. Neither transfers a live Mineflayer object graph. | Proposal replays protocol-derived state into a **fresh** bot behind a virtual NMP client, then atomically activates at a barrier. Application tasks/closures need separate DTO contracts; accepted remote effects are never replayed. |
| **Proxy/protocol fidelity and anti-cheat** | SoulFire runs actual Minecraft client code; Azalea aims for physics accuracy but lists missing features; Mineflayer proxies/bots implement selected behavior. | Proposal cannot claim SoulFire-like vanilla-client fidelity or anti-cheat invisibility. Its custom Tier0 movement/tick policy and replay require real-server validation; test success is not evasion evidence. |
| **Plugin ecosystem** | Mineflayer plugins are in-process JS closures; SoulFire deliberately uses server plugins/typed RPC instead of uploading JS; Azalea uses Bevy/Rust plugins. | Proposal preserves an injected-Mineflayer API target for compatible plugins but not arbitrary plugin-state teleportation. Module-global plugins such as HawkEye require one bot per isolate, and plugin-specific lifecycle tests are mandatory. |

### 1.4 Concrete architectural requirements learned from prior art [I]

1. Keep **connection epoch**, **worker generation**, **task owner**, and **stream/UI observer** identities distinct. A reconnect must invalidate old writes; a new SDK observer must not invalidate the physical session.
2. Retire queued work on timeout/revoke, not merely reject the caller. SoulFire's `result.cancel(false)` plus clearing the callable is the model for preventing late mutation; Node needs the same explicit disposition at every IPC stage.
3. Treat **snapshot**, **live tail**, and **resync** as one ordered protocol. Never enable an independent “live” path while a snapshot is in flight.
4. Share only data with a proven identity: `(protocol,schema,registry,epoch,playGeneration,dimension,chunkX,chunkZ,incarnation)`. Refcount/ownership and reset generation are part of the key, not an optimization afterthought.
5. Make overflow visible and actionable. Authoritative journals bound, spill, revoke, or disconnect; lossy observers emit resync and rebuild. Do not conflate the two policies.
6. Do not serialize JS functions as plugin configuration. Resolve trusted module identifiers in the worker, while allowing ESM, CJS, and dual-format plugins through tested dynamic import/createRequire interop.
7. Measure before making a “lite” claim: full-client RSS, idle Tier0+journals, worker cold/warm activation, external ArrayBuffers, and cleanup-after-revoke are separate budgets.

---

## 2. Deterministic tests with zero Internet and zero accounts [P]

### 2.1 Test layers and non-negotiable oracle rules

| Layer | Runtime and network | Purpose | Claim it can support after passing |
|---|---|---|---|
| **L1 — pure units/model tests** | One Node process; no socket except explicitly loopback-only transport tests; no DNS, HTTP, auth, or wall-clock dependency. | Resource ownership, URI/SRV policy, NBT/JSON, binary codecs, recorder reducers/compaction, barriers and adversarial model traces. | Algorithmic conformance to the stated contract and reference implementation. |
| **L2 — local NMP integration** | `mc.createServer` on `127.0.0.1` with `'online-mode':false`; loopback TCP only; real Workers for worker/package tests. | Full Tier0 login/config/play, chunk responses, Tier1 scopes, Tier2 hydration/pathfinding, handoff, crash recovery, 20-bot stress. | Protocol/integration correctness against NMP's own serializer and server harness. |
| **L3 — optional real-server E2E** | Pre-provisioned local Vanilla/Paper/Minestom artifacts in offline mode; still no account or Internet at test runtime. | Behavior NMP does not implement: actual login sequencing, movement validation, world/chunk semantics, server kicks, proxy reconfiguration and selected plugins. | Evidence only for the exact server build/config/plugins tested; never universal anti-cheat or deployment compatibility. |

Global rules:

1. **Loopback is the only permitted network destination.** Test bootstrap resolves no external hostname and performs no version ping. An egress guard fails the test on non-loopback sockets/DNS. Offline UUIDs and fixed usernames replace accounts.
2. **Use a reference oracle, not just self-consistency.** Compare full journal replay versus compact replay, stock NMP/Mineflayer versus the virtual client, and raw bytes versus an independent NMP parse. Two functions sharing the same mistaken mapper are not independent evidence.
3. **Every asynchronous boundary is controllable.** New code receives `Clock`, scheduler, entropy, packet source, worker factory and memory-reservation interfaces. No assertion depends on `setTimeout(100)` or a machine-specific startup duration.
4. **All time values have two domains:** logical `nowMs` for wall timestamps and `monotonicNs` for durations/rate estimation. Mineflayer uses `Date.now()` in the chunk estimator and `performance.now()` in pathfinding, so the harness must explicitly control both or eliminate them from exact-output comparisons. [V-L] `mineflayer@4.39.0:lib/plugins/blocks.js:L277-L300`; `mineflayer-pathfinder@2.4.5:lib/astar.js:L67-L121`.
5. **No random test without a replay seed.** Use a small checked-in PRNG implementation (for example xoshiro128**) and record `{seed,version,packageLockDigest,fixtureDigest}`. Failure output includes the shortest reproducible trace found by deterministic shrinking.
6. **Golden updates are reviewed code changes.** Never auto-accept a new buffer on CI. A golden diff includes packet schema path, exact dependency versions, direction/state, raw hex and semantic diff.

### 2.2 Canonical trace, packet and scheduler fixtures

| Fixture | Concrete representation | Use/assertion |
|---|---|---|
| `LogicalScheduler` | Priority queue keyed `(logicalTimeNs,insertionOrdinal)`; tasks for timeout, interval, immediate, nextTick and manual microtask checkpoint; `runNext`, `runUntil(predicate,maxSteps)`, `advanceBy`. `maxSteps` always required. | Executes every race permutation without sleeping. A task that endlessly reschedules fails with the trace, not a hung CI worker. |
| `PacketRecord` | `{epoch,seq,phase:'PACKET'\|'PACKET_END'\|'STATE'\|'LIFECYCLE',direction,state,name,numericId,bodyHex,sha256,bundleDepth,logicalTimeNs}`. BigInt becomes a decimal string in JSON, bytes stay hex/base64url, and map/object keys have a documented canonical order. | Exact replay identity and diagnostic diffs. `seq` is recorder identity, never a packet/teleport/stateId/use-item sequence substitute. |
| `OutboundRecord` | `{epoch,generation,outboundOrdinal,afterIn,state,name,bodyHex,disposition:'muted'\|'rejected'\|'accepted'\|'unknown',workerState}` | Verifies one disposition and at-most-one physical submission. `accepted` means submitted to NMP only, never remote application acknowledgement. |
| `GoldenPacket` | `{mcVersion,protocolVersion,schemaPath,state,direction,name,paramsJson,bodyHex}`; optional full frame fixture separately records compression threshold and fixed zlib parameters. | NMP `createSerializer`/`createDeserializer` roundtrip plus exact expected body. Do not mix compressed/encrypted bytes with A* packet-body fixtures. |
| `WorldFixture` | Deterministic tiny registry/login packet, fixed entity UUIDs, one 3×3 or 5×5 superflat region, wall and water/lava edge cases, fixed inventory/window and entity incarnation IDs. | Tiny enough for 20 bots and exact path assertions; no world download or random terrain. |
| `FaultScript` | Named delay points before/after every async bridge operation, plus `dropWorker`, `throwWorker`, `loopWorker`, `corruptSeq`, `corruptHash`, `staleGeneration`, `slowConsumer`, `socketReset`, `diskFull`, `heapLimit`. | Replays the same faults at snapshot, READY, COMMIT, ACTIVE, REVOKE, QUIESCE, terminate, manifest commit and restart. |
| `ResourceProbe` | Samples parent/worker `rss`, `heapUsed`, `heapTotal`, `external`, `arrayBuffers`, active handles/listeners, worker count, port count, queued bytes and journal bytes. `process.report.getReport()` may supplement but not replace these. | Budgets and cleanup proof. GC is requested only at designated checkpoints when `--expose-gc` is explicitly present; correctness never depends on immediate collection. |

NMP provides the raw event order needed by these records: generic `packet`, named packet, `raw.<name>`, then `raw`; parsed `buffer` accompanies the generic event. [V-L] `minecraft-protocol@1.68.0:src/client.js:L82-L116`. Its state setter replaces serializers/deserializers and emits `state`. [V-L] `minecraft-protocol@1.68.0:src/client.js:L119-L147`. The trace must therefore allow STATE/LIFECYCLE records between PACKET and PACKET_END where that is what the real client did; barriers are only at completed packet boundaries.

### 2.3 L1 unit and model-test matrix

| ID | Area and concrete fixture | Assertions and adversarial cases |
|---|---|---|
| **U01** | **Scoped listener identity:** real `EventEmitter` with Tier0 listeners `t0`, sibling scope B, and scope A registering the same function twice on `x`, once on `y`, and prepended variants; include a `Symbol('packet')`. | `off('x',fn)` removes exactly A's last matching record in actual listener order, never Tier0/B/y. Duplicates remain distinct. `listeners` returns originals; `rawListeners` returns wrappers with `.listener===original`; returned arrays cannot mutate registries. `removeAllListeners` touches only A. [P against report 06 §2.1.] |
| **U02** | **Once/prepend/unmount-during-emit:** listener L1 removes/unmounts L2 while Node is iterating its copied emit array; then pause→resume with the same function captured earlier. | Once record detaches before callback; prepends have correct order. L2 is suppressed by the active/generation guard even if raw Node would invoke its removed wrapper. Old-generation callbacks never revive after resume. Registration while PAUSED/UNMOUNTING/UNMOUNTED throws `ScopeStateError`. |
| **U03** | **Parent/child scope cleanup and meta-events:** child registers on/once, parent has same callbacks; inspect `newListener`/`removeListener` emissions and foreign raw listener counts. | Child unmount is local; parent unmount recursively releases children. Scope-local meta-events expose original identities only, never Tier0 registration history. `setMaxListeners` and raw `emit` are rejected rather than mutating shared state. |
| **U04** | **Timers and async settlement:** timeout, interval, immediate, nextTick, Promise reaction, `timers/promises.setTimeout`, external AbortSignal, caller `ref/unref/refresh/close`, guessed numeric timer ID. | One-shot registry removal precedes callback; pause has no catch-up burst; resume has a fresh generation/controller. Unknown handles are no-ops, raw handles never escape, `refresh` after unmount cannot resurrect, all waiters settle exactly once with typed reason, and `done` is bounded even when user code never resolves. |
| **U05** | **Error containment:** sync throw, rejected async listener, thenable with hostile `then`, fulfillment after unmount, and a module calling reserved `keep_alive`/`end`/raw channel writes. | No exception unwinds NMP deserializer; module enters configured failure policy; stale fulfillment has no side effect. Reserved writes never reach the real client. Failure before request validation cannot leak credentials/payloads into logs. |
| **U06** | **Recorder model-based reduction:** 100 seeds × 2,000 mixed operations: login/config, respawn, chunks/unloads, block/light deltas, entity spawn/update/despawn/ID reuse, windows/items/cursor, player-info, scoreboards, outbound accepted/muted writes. | Full replay and normalized compact replay produce the same canonical state digest at every checkpoint. Unknown mandatory packets force raw mode or incomplete scope. No entity component predates its incarnation; no window delta predates its full base. Cross-column delta emits once. |
| **U07** | **Eviction/reset semantics:** LRU pressure on required chunk/entity/window, `start_configuration`, transfer, death/respawn, dimension change and reused numeric IDs. | Evicting required state sets `complete=false` and blocks exact hydration; no best-effort success. Reset removes only its scoped generation and cannot leak old registry/chunk/entity/window state. Tail overflow is explicit and recoverable only from a newer valid checkpoint. |
| **U08** | **Compaction/golden fallback:** negative X/Z/Y, map→delta→unload→map, light-only column, entity ID reuse, window ID reuse, equipment continuation bits, multi-block records, corrupted/truncated blobs. | Raw-preserving path equals input bytes. Compacted path equals full model or falls back to raw; mismatch never silently chooses compact. Truncated/hash-mismatched blobs fail before manifest publication. Original input is captured before parser mutation where needed. [V-L hazard] `minecraft-protocol@1.68.0:src/datatypes/minecraft.js:L152-L169`. |
| **U09** | **Snapshot/live FIFO and activation:** snapshot through S while live records S+1…A+n arrive; vary scheduler order and worker startup delay; include bundle delimiters and PLAY→CONFIGURATION. | Every record applied exactly once in sequence; no prefix/tail overlap; `nextI=A+1`; commit precedes A+1; no pre-COMMIT remote output. Any seq/state/hash gap aborts activation. Snapshot never freezes Tier0 keepalive/configuration replies. |
| **U10** | **SRV policy:** mock `dns.resolveSrv` returning one/multiple records with different priorities/weights, `[]`, a `.` target, and errors; mock `net.connect`; cases default port, explicit port, IPv4/IPv6 and `localhost`. | Stock behavior attempts lookup only at default 25565/non-IP/non-localhost, takes the first record without priority/weight ordering, otherwise direct-connects; no lookup for explicit port/IP/localhost. [V-L] `minecraft-protocol@1.68.0:src/client/tcp_dns.js:L4-L43`. The proposed planner instead follows [RFC 2782 priority/weight rules](https://www.rfc-editor.org/rfc/rfc2782) (accessed 2026-12-15), rejects `.` as unavailable, never silently downgrades a proxied attempt to direct, and preserves original hostname separately for virtual-host `set_protocol.serverHost` because stock SRV mutates host/port. [V-L] `minecraft-protocol@1.68.0:src/client/setProtocol.js:L15-L26`. |
| **U11** | **Proxy URI parser:** table of `http`, `https`, `socks`, `socks4`, `socks4a`, `socks5`, `socks5h`, userinfo with percent-encoded `@:/?#`, IPv6 brackets, missing/explicit port, empty credentials, query/fragment, invalid port/scheme and malformed percent escapes. | Exact normalized scheme/host/port/credentials or typed rejection; decode once; never accept unsupported scheme silently; credentials never appear in error/log snapshots. Query/fragment policy is explicit. Proxy failure closes only the attempted socket and cannot retry direct. Match installed DNS semantics: `socks4:`/`socks5:` perform local destination lookup, while `socks4a:`, `socks5h:` and bare `socks:` pass the hostname through; default SOCKS port is 1080 and userinfo is URL-decoded. [V-L] `socks-proxy-agent@10.1.0:dist/index.js:L20-L69,L86-L120`. NMP supplies a custom `connect` hook, not URI parsing. [V-L] `minecraft-protocol@1.68.0:src/createClient.js:L37-L43,L57-L76`; SOCKS example `minecraft-protocol@1.68.0:examples/client_socks_proxy/client_socks_proxy.js:L32-L58`. |
| **U12** | **JSON chat differential fixtures:** empty/plain text, numeric text, `translate`+`with`, fallback, selector, keybind, score, arrays, nested `extra`, `null`, invalid `with`/`extra`, empty key, section signs/NUL, depth 7/8/9 and length 4095/4096/4097. | Tiny parser matches `prismarine-chat` only for its declared subset; unsupported structures produce explicit structured fallback/rejection, never accidental `[object Object]`. Installed reference has depth 8/length 4096 guards. [V-L] `prismarine-chat@1.13.0:index.js:L6-L7,L65-L85,L113-L152,L339-L377,L446-L470`. Invalid shapes throw bounded typed errors rather than recurse without limit. |
| **U13** | **NBT/component golden buffers:** `nbt.comp({text:nbt.string('hello')})`, all numeric/list/array types, signed longs, nested compounds, empty root, big/little/littleVarint codecs, modern data components, trailing bytes and excessive depth. | Encode→decode value equality and checked-in byte equality where canonical. BigInt survives as decimal string, not lossy Number/JSON throw. Modern component-bearing chat is not parsed with `JSON.parse` by assumption. NBT parser input bounds reject trailing/truncated/excessive data before unbounded allocation. NMP's versioned component encoding is the oracle. |
| **U14** | **Serializer/golden versions:** for each requested version, serialize control, chat, login, position, chunk batch and a small chunk/entity/window sample using NMP with `isServer` chosen for direction; then parse with a fresh client/deserializer. | Params and exact raw body match golden. `writeRaw` input is body only; no extra outer VarInt frame. NMP's own cycle test uses this parse→serialize→byte-equality technique. [V-L] `minecraft-protocol@1.68.0:test/cyclePacketTest.js:L3-L33,L48-L56`; client `writeRaw` path at `minecraft-protocol@1.68.0:src/client.js:L240-L259`. |
| **U15** | **Compression/buffer ownership:** bodies crossing threshold −1/0/256, offset/pooled Buffers, shared ArrayBuffer, uniquely owned exact ArrayBuffer, and a view whose journal must remain readable. | Decompressed content and body boundaries are correct. Exclusive transfer detaches only intended sender storage; aliases/journal are never detached; nontransferable views copy exactly `byteOffset..byteOffset+byteLength`. No claim of universal zero-copy. |
| **U16** | **Chat chain state:** canned deterministic key/session fixtures (not live auth), last-seen history at capacity, old message replay, new message after hydration, and signing unavailable. | One chain owner, correct session index/ack checksum, no historical ACK, no duplicate retry after uncertain accepted chat, clear unsupported error when auth is absent. Offline NMP E2E cannot establish Mojang-signed verification, so that claim remains out of scope. |
| **U17** | **Durability adversaries:** process kill before/after every packet-blob/table/manifest write; duplicate manifest, old snapshot active, slow disk and disk full. | Only the last completely committed snapshot is selected. Partial new snapshot never becomes active. Secrets/auth keys are absent from journal/log artifacts. |
| **U18** | **Input/resource bounds:** deeply nested NBT/chat, huge counts, giant packet length, too many entities/chunks/windows, long channel names, cyclic JS task DTO and non-cloneable values. | Rejection precedes proportional allocation; no stack overflow, unbounded loop, function/socket/private-key crossing `workerData`, or silent tail drop. Error type identifies budget and scope without secrets. |

### 2.4 L1 acceptance invariants

A unit suite is complete only when all of these hold:

- `foreignListenersBefore === foreignListenersAfter`, `foreignTimersBefore === foreignTimersAfter`, and every owned record has a terminal disposition; listener/timer cleanup is asserted structurally rather than inferred from process exit.
- The compacted model either proves equality to full replay or explicitly retains raw records; partial replay never receives a success/completeness flag.
- All binary goldens pass on the exact installed `minecraft-protocol@1.68.0` / `minecraft-data@3.119.0` pair, and any dependency update is a deliberate golden-review event.
- Unit tests complete with no live DNS, no remote IP, no account, no real-time sleep, and no dependence on test order or shared singleton state.

### 2.5 L2 loopback NMP harness

NMP already supplies the necessary protocol endpoint: `createServer` installs handshake, keepalive, login and ping plugins, chooses an explicit version, and defaults registry codec from `minecraft-data`. [V-L] `minecraft-protocol@1.68.0:src/createServer.js:L5-L10,L14-L50,L66-L74`. Offline login derives a deterministic offline UUID, negotiates compression, emits `login`, handles CONFIGURATION on supporting versions and emits `playerJoin` after finish. [V-L] `minecraft-protocol@1.68.0:src/server/login.js:L173-L220,L224-L239`. Use these mechanisms rather than reimplementing a second protocol stack.

**Harness construction [P]:**

1. Create `{port:0,host:'127.0.0.1','online-mode':false,version:exactVersion,keepAlive:false}` and await `listening`; read the assigned port from `server.socketServer.address().port`. `keepAlive:false` disables only the fixture's autonomous timer, not Tier0's response logic, which is driven explicitly by scripted keepalives.
2. Set `beforeLogin` to assign a fixed UUID per bot. Instrument each server client before any application packet with a raw packet recorder and a **write gate**. The gate may hold `finish_configuration` to inject `feature_flags`, tags, `select_known_packs`, registry variants or resource-pack offers, then resume after the expected response. This avoids the stock server's immediate finish hiding the behavior under test.
3. For reconfiguration, send `start_configuration`; wait for exactly one `configuration_acknowledged`, move the server-side client to CONFIGURATION, inject a changed registry/tags generation, and gate `finish_configuration` again. Assert client/server serializers switch at the same journal boundary. NMP's real client writes the acknowledgements and settings automatically. [V-L] `minecraft-protocol@1.68.0:src/client/play.js:L34-L86`.
4. On `playerJoin`, send a version-valid PLAY `login` based on `mcData.loginPacket`, then scripted absolute position, health, chunks/entities/inventory as required. NMP's own server test shows version-specific login construction and offline client/server chat setup. [V-L] `minecraft-protocol@1.68.0:test/serverTest.js:L27-L78,L104-L127,L314-L379`.
5. Drive chunk batches manually: `chunk_batch_start` → zero or more valid map chunks → `chunk_batch_finished({batchSize:N})`, while logical time advances by an exact amount. Capture the response and parse `chunksPerTick` as f32.
6. On teardown, revoke workers first where applicable, await each Worker `exit`, close every client, await server `close`, then assert no new writes/handles. `Server.close()` ends connected clients before closing the listener. [V-L] `minecraft-protocol@1.68.0:src/server.js:L62-L68`.

The fixture server is intentionally scriptable rather than “realistic.” Its purpose is exact packet order and fault control, not vanilla game simulation.

### 2.6 L2 integration matrix

| ID | Scenario and scripted input | Required assertions |
|---|---|---|
| **I01 — Tier0 login/config/play** | Offline login at each matrix version; configuration gate sends registry/feature/tags plus known-packs request before finish; PLAY login and positive health follow. | Exactly one login ACK, settings, each known-packs/config ACK and finish ACK in schema-valid order; same offline UUID/entity identity reaches PLAY; no Mineflayer worker exists yet; Tier0 reserved-write journal is complete. NMP's one-shot known-pack response is empty by default and must occur once per request. [V-L] `minecraft-protocol@1.68.0:src/client/play.js:L63-L85`. |
| **I02 — Compression/raw/liveness** | Run threshold disabled and enabled cases, offset raw bodies, manual keepalive IDs, `ping`, and version-applicable `tick_end`. | Server sees one correctly framed/compressed packet and one response per request. Worker/replay duplicates are filtered. Socket/client identity remains unchanged across hydration. Compression threshold is applied once, not wrapped twice. |
| **I03 — Chunk ACK** | First batch with logical elapsed 20 ms and batchSize 5; second with elapsed/weight variation; batchSize 0 with elapsed 0 and >0; finish without start; backward wall clock. | Stock-parity case follows exact formula: initial A=2,w=1; c=4 for first example; A′=(2+4)/2=3; `chunksPerTick=7/3` as f32. Zero/zero and nonfinite values cannot poison future state; Tier0 guards open batch, positive size and finite rate. No extra response from hydrating/ACTIVE worker. Formula source [V-L] `mineflayer@4.39.0:lib/plugins/blocks.js:L277-L300`. |
| **I04 — Reconfiguration** | PLAY→CONFIGURATION→PLAY during snapshot transfer, live catch-up, ACTIVE, dehydration and worker crash; registry B differs from registry A. | One real ACK per transaction; no PLAY movement in CONFIGURATION; worker parser changes only at recorded STATE; replacement does not re-acknowledge; registry generation cannot leak across reset. Tier0 continues reserved configuration exchanges while worker is dead. |
| **I05 — Tier1 mount/coexistence** | Mount chat, chest observer, activity and interceptor scopes; generate listeners/timers/waiters; hydrate with `suspend`, `read-only`, and `unmount` policies. | Suspend drops rather than queues events and stops writes/timers; read-only receives observations but cannot write; unmount releases every owned resource before COMMIT. Revocation resumes only in the same epoch with no catch-up replay. Tier0 and sibling listeners remain. |
| **I06 — Cold Tier2 hydration** | Record a complete session, construct fresh VirtualNmpClient/worker with `physicsEnabled:false`, inject plugins, replay registry→login→world/entities/inventory→pose→health, then tail. | Zero historical remote writes/physics ticks before READY; injected registry/version/plugin order is correct; expected world/entity/window/cursor/pose/health match a stock reference bot fed the full journal. Hydrated boundary is exactly S/A and completeness flags are true only for covered scopes. |
| **I07 — Pathfinder block awareness** | Load pathfinder before replay. Tiny world has an open route and a wall route; provide water/lava and a missing-chunk case. Goal is a fixed nearby block. | Registry-derived block shapes and `bot.blockAt` are correct. A* finishes within deterministic budget, open route reaches goal, wall route avoids solid cells or reports partial according to settings, missing chunk is not treated as walkable air. No path goal/physics output occurs before COMMIT. Stop/dehydrate leaves no `physicsTick` or stale A* continuation. |
| **I08 — Atomic activation/writes** | Race worker ordinary writes, Tier1 calls and reserved copies immediately before/after COMMIT; include a worker write serialized in PLAY that arrives after real state became CONFIGURATION. | Only current `(epoch,generation)` ordinary writes after commit reach server, each once. Tier0 remains sole physical writer and sole reserved writer. Stale-state/generation writes are rejected with a disposition; no silent schema rewrite. |
| **I09 — Graceful dehydration** | Start path goal, chest operation and pending IPC; dehydrate at several inbound sequence points, including socket backpressure. | Reject new work, finish only documented watermarks, close/quiesce windows as policy requires, stop local bot physics, revoke before new Tier0 output, await termination/port close/listener cleanup, then IDLE. Same physical socket and journals remain; no stale generation work runs. |
| **I10 — Movement crash** | Throw/loop worker before and after authoritative `position`, forced movement response and routine accepted movement. | Teleport confirm stays singular; a missing required forced pose is completed once from authoritative data only when needed; no stale goal/tick replay; Tier0 latest-pose policy and keepalives continue. Actual server kick moves to DISCONNECTED, never hidden reconnect/replay. |
| **I11 — Window/chat crash** | Accepted/not-accepted click, close in flight, reused window ID, stateId reset, chat accepted before crash, channel registration changes. | No click/chat retransmission. Inventory authority or explicit quarantine precedes reactivation; optional close is at most one and only when journal proves ownership. Chat signing chain and registration journal do not duplicate. |
| **I12 — Worker fault containment** | Uncaught exception, explicit exit, port `messageerror`, deserializer error, infinite loop, bootstrap/READY/dehydration timeout, V8 heap limit, external-buffer pressure. | Generation revokes synchronously before awaiting exit; real socket stays open where protocol state is valid; dedicated Worker terminates/joins; shared-worker fault revokes the entire shard; queues cannot grow without a defined policy. Global process OOM is not claimed survivable. |
| **I13 — Rehydration/recovery** | After every crash point, create a new worker generation from the same epoch journal and compare against uninterrupted reference; separately corrupt Jin/Jout and kill the physical socket. | Valid recovery reaches exactly the same supported protocol-derived state without re-executing outbound effects. Corrupt journal leads to quarantine, not guessed state. Physical socket failure invalidates epoch and rejects old-generation requests; no replay onto a new connection. |
| **I14 — Chat/channels/NBT** | Offline unsigned chat, commands, system/player chat with JSON and NBT components, custom payload register/unregister, channel writes during replay/ACTIVE/revoke. | Component text/fallback matches reference; one outbound message and one registration transition; worker-local decoders reconstruct without a remote registration flood. Secure signed-chat verification is explicitly not claimed by this offline case. |
| **I15 — Local proxy transport** | Loopback fake SOCKS5 and HTTP CONNECT endpoints plus a destination NMP server; test refusal/auth failure/destination SRV fixture. | Requested destination reaches proxy, bytes flow only through tunnel, no direct fallback, proxy credentials are redacted, timeout cleans partial socket. HTTP `CONNECT` and SOCKS patterns follow NMP examples, not `proxy-agent` as a magical raw-TCP parser. [V-L] `minecraft-protocol@1.68.0:examples/client_http_proxy/client_http_proxy.js:L13-L30`; `client_socks_proxy.js:L32-L58`. |
| **I16 — 20-bot stress** | One NMP server/version at a time, usernames/UUIDs/entity IDs bot00…bot19, small distinct chunk/window fixtures. Start with bounded deterministic join concurrency, hydrate all with concurrency 2, kill workers 4/7/12, stall consumer on bot8, dehydrate all, repeat 25 cycles. | No cross-bot packet/state/listener leakage; exactly 20 liveness owners and at most one ordinary writer per active lease; killed sessions recover independently; bot8 overflow follows policy without affecting reserved replies; final server client count and worker/port count return to baseline. Record actual RSS/time without claiming a universal bot capacity. |
| **I17 — Soak/leak loop** | 100 mount/unmount cycles per bot and 25 hydrate→activate→dehydrate cycles, alternating graceful and forced exits, with a 20-bot subset for the longer job. | Owned listener/timer/port/worker counts exactly return to baseline each cycle; after designated GC checkpoints, retained heap/external bytes show no monotonic per-cycle growth beyond the reviewed tolerance. Any monotonic leak is a correctness failure even if the process remains below its hard cap. |

### 2.7 Protocol-version matrix

All five requested versions are in the installed NMP supported list and Mineflayer tested list; 1.20.2 and 1.21.3 are added because they isolate protocol boundaries. [V-L] `minecraft-protocol@1.68.0:src/version.js:L3-L5`; `mineflayer@4.39.0:lib/version.js:L1-L6`. Presence in these arrays is only the reason to schedule tests, not evidence of Lite compatibility.

| Version | Why this fixture is required | L1 golden | L2 required coverage | L3 artifact policy |
|---|---|---|---|---|
| **1.20.2** | First CONFIGURATION-generation boundary in this set; pre-tick-end behavior and legacy/modern state mixtures. | Login/config/state, chunk batch, inventory/entity/window, reconfiguration. | Full I01–I14 smoke plus crash during initial and later reconfiguration. | Optional only if exact Vanilla/Paper artifact is pre-provisioned. |
| **1.20.4** | Required older target; 1.20.5+ cookie/component/known-pack differences must not leak backward. | Full packet families, raw chunk/entity/window, chat. | Full PR smoke; nightly all fault classes and 20 bots. | Vanilla and Paper candidates; offline only. |
| **1.21.1** | Required pre-1.21.2 target: no tick-end scheduler, pre-cursor changes. | Full packet families plus legacy inventory/cursor assumptions. | Full PR smoke; verify zero `tick_end` writes; nightly crash/pathfinder/stress. | Vanilla and Paper candidates; offline only. |
| **1.21.3** | Added boundary for tick-end, cursor/set-player-inventory and schema transitions. | Inventory/cursor/click and tick-end goldens. | Reconfiguration, window crash, tick ownership and replay. | Optional targeted artifact; not required for minimum five-version release gate. |
| **1.21.4** | Required current-era target with tick-end and newer inventory behavior. | Full packet families, cursor, chat/components, tick-end. | Full PR smoke; nightly all fault classes, pathfinder and 20 bots. | Vanilla and Paper candidates; offline only. |
| **1.21.11** | Required latest 1.21.x target; catches “tested only latest 26.1” mistakes. | Full packet families, multi-block/entity/window/schema edge cases. | Full PR smoke; nightly all fault classes, reconfiguration and 20 bots. | Vanilla/Paper if exact artifacts exist locally; otherwise explicit not-run status, never fake pass. |
| **26.1** | Installed NMP default/latest Mineflayer tested target; newest packet changes and schema coverage risk. | Full packet families, latest score/UI/chat/window forms and schema paths. | Full PR smoke; nightly all fault classes and 20 bots; packaging smoke uses this version. | Vanilla/Paper/Minestom only when exact local artifact and compatible JDK are supplied. |

Minimum release version gate is the five user-requested versions: **1.20.4, 1.21.1, 1.21.4, 1.21.11, 26.1**. The two added boundary versions may run nightly initially but cannot be removed silently if their corresponding code paths are claimed.

### 2.8 Race and fault-injection schedule [P]

| Injection point | Permutations | Safety oracle |
|---|---|---|
| Recorder ingress | Parser mutates input; duplicate bytes with different seq; packet/STATE/PACKET_END interleaving; bundle depth 0/1; backpressure before journal commit. | No seq gap, no detached journal view, no barrier inside a packet, no acknowledged state before atomic recorder commit. |
| Snapshot selection | Freeze before/after chunk base, entity spawn, window full base, reset marker and accepted output. | Incomplete dependency aborts exact hydration; snapshot S and tail S+1 partition the journal exactly. |
| Worker bootstrap | Delay module import, `inject_allowed`, plugin dependency timer, deserializer creation and first READY heartbeat. | Worker `online` is not readiness; no replay before plugin bodies/dependencies; no unbounded bootstrap wait. |
| Catch-up/COMMIT | Delay snapshot chunk, live tail, muted-output disposition, READY, COMMIT and first post-A packet; attempt stale writes from every generation. | Exactly one atomic owner transition; no remote hydration output; no A+1 before COMMIT; no skipped/duplicated record. |
| ACTIVE | Delay IPC, server writes, arbiter acceptance and ACK; inject PLAY→CONFIGURATION and real socket backpressure. | Every request has one disposition; wrong-state/stale writes rejected; reserved Tier0 replies continue; no silent queue overflow. |
| Dehydrate/REVOKE | Delay task rejection, window close, local `bot.end`, QUIESCED, output drain, REVOKE, `terminate`, port close and final cleanup. | No new work after revocation; cleanup completes before IDLE; a timeout revokes first rather than waiting forever. |
| Crash | At every await and immediately before/after accepted physical submission, throw, exit, infinite-loop or exceed configured heap. | At-most-once accepted submission; remote effect may be unknown but is never blindly replayed; physical session remains only if protocol state is valid. |
| Persistence/restart | Kill parent before/after each durable write and manifest rename; restart with old/new/corrupt manifests. | Atomic last-complete snapshot selection; no cross-epoch journal reuse or old worker acceptance. |
| Multi-bot | One hot loop in each worker in turn, one slow observer, one registry mismatch, one auth/proxy failure and activation burst. | Fault domain matches topology; no cross-bot stall except explicitly measured main-thread arbiter backpressure; no global unbounded queue. |

### 2.9 L3 optional local real-server E2E [P]

| Server | Pre-provisioned fixture | High-value scenarios | What passing does **not** prove |
|---|---|---|---|
| **Vanilla** | Exact server JAR + SHA-256 + compatible Java runtime already in a read-only CI cache; generated loopback offline config with fixed seed, tiny view distance and no public exposure. Test job performs no download. | Offline login/spawn/chunks, tier transitions while worker loops, keepalive/kick, movement/path around wall, chunk throttling, death/respawn, accepted-click uncertainty and clean shutdown. Capture server log and client trace. | Behavior on other Vanilla builds, modded/proxy networks, online-mode secure chat, production anti-cheat, or permission to run bots. |
| **Paper** | Exact Paper JAR + SHA-256/JDK, offline loopback; optional locally built test/anti-cheat plugin with immutable version/config and no metrics/update checks. | Vanilla scenarios plus plugin-facing windows/chat/resource policies, explicit movement correction, chunk ACK timing and selected AFK policy. If an anti-cheat plugin is supplied, record detections without claiming bypass. | Compatibility with arbitrary Paper plugins or anti-cheat products; a no-detection result can mean the scenario was not exercised. |
| **Minestom** | Pinned Minestom artifacts and JDK already cached; embed a loopback test server in a JVM harness with deterministic flat world and scriptable packet/registry controls. | Easier controlled reconfiguration/registries/chunk/entity/window fault cases against an independent implementation; compare NMP and Minestom oracles. | Vanilla internals, Paper plugin semantics or production anti-cheat. Minestom is a second oracle, not a Vanilla substitute. |

L3 rules:

- The job is **opt-in** (`RUN_REAL_SERVER_E2E=1`) and fails with a visible `NOT_PROVISIONED` result if artifact/JDK hash is absent; it never downloads or silently skips and reports success. Release reports distinguish pass/fail/not-run.
- Bind only loopback, disable public query/RCON and remote management, use offline mode and fixed accounts such as `e2e00`. Keep the existing egress guard so a server cannot fetch resources, auth, metrics or updates.
- Use real-time waits only at this layer, with monotonic timestamps and a hard process-tree deadline. Kill and reap Java/Node children on every exit path; record logs before classifying failure.
- For pathfinding, assert the actual observed route/pose and server corrections, not merely an A* result. For crash cases, never demand exactly-once remote effects after an accepted click/chat whose server outcome was not observed; require the documented `unknown` outcome.

**NMP harness limitation:** NMP validates codecs, state machines and the explicit fixture responses we program. It does not independently simulate Vanilla movement/gravity, combat, entity AI, anti-cheat heuristics, real chunk generation, secure-profile issuance, server plugin behavior, resource-pack downloads or every proxy transfer. A Tier0 “stay online” result against NMP is therefore evidence of protocol liveness only, **not evidence of anti-cheat acceptance or real-server behavioral fidelity**.

### 2.10 Initial resource budgets [P]

These are **CI safety caps, not expected consumption or performance claims**. They are sized for the tiny deterministic world fixture on the documented 7.86-GiB host and must be measured, not generalized to production worlds. A cap failure emits the resource trace; it is not fixed by silently raising the cap.

| Scope | Initial cap / budget | Measurement and failure action |
|---|---|---|
| L1 whole suite | 512 MiB process-tree RSS, 60 s, no Workers unless the test is specifically a Worker path case; zero live sockets except loopback URI tests. | Fail with seed/fixture and peak sample. Detect unbounded model traces with `maxSteps` before memory grows. |
| Single-bot L2 | 1.5 GiB total Node/NMP process-tree RSS, 90 s per scenario; Worker `maxOldGenerationSizeMb:128` for tiny world, 16 MiB journal, 4 MiB queued bridge bytes per bot. | Record parent+worker separately, including `external/arrayBuffers`. Exceeding V8 limit must revoke/terminate; exceeding queue/journal cap invokes explicit spill/revoke/disconnect policy. |
| 20-bot L2 | 4 GiB total process-tree RSS, 180 s per scenario, global queued bridge bytes ≤512 MiB, aggregate journals ≤320 MiB, activation concurrency 2; 25-cycle soak uses the same cap. | Abort activation admission before global OOM. Reserved keepalives continue until controlled quarantine. Capture per-bot and total peaks and retained counts after cleanup. |
| L3 real server | 5 GiB combined Node+Java process trees, 300 s hard deadline per scenario, one real-server family at a time. | Kill/reap entire process tree on timeout. Compare only runs on the same CI host/class; no cross-host latency claim. |
| Handles/leaks | Exact zero owned Workers, MessagePorts, bridge timers/listeners and open client sockets after each teardown; no monotonic retained-byte trend across 25 cycles beyond a pre-registered tolerance explained by caches. | Structural assertion always applies, even when GC timing makes heap thresholds noisy. A leak fails correctness independently of RSS caps. |

Node documents that Worker `resourceLimits` affect only the JS engine and exclude external data including ArrayBuffers; global OOM can still abort the process. Command-line old/young generation flags can override corresponding limits. [Node `v22.24.0` Worker constructor](https://nodejs.org/download/release/v22.24.0/docs/api/worker_threads.html#new-workerfilename-options), accessed 2026-12-15. Therefore the parent-side queue/external/RSS budgets above are mandatory, and per-worker 128 MiB is only a test fixture setting—not a recommended production default without measurement.

---

## 3. Packaging audit and recommendation

### 3.1 Actual dependency formats, entry points, exports and types

The format column follows each package's manifest and file extension, not whether its source was originally TypeScript. “No `exports`” means deep paths are not encapsulated by that field; it does not make private internals a supported API.

| Package/source identity | Runtime format and entry | Types / `exports` evidence | Packaging consequence |
|---|---|---|---|
| `mineflayer@4.39.0` | **CJS**, no `type`; `main:index.js`; `index.js` delegates to `lib/loader.js`. | `types:index.d.ts`; no `exports`. [V-L] `mineflayer@4.39.0:package.json:L2-L7,L15-L21`; `index.js:L1-L7`; declaration `index.d.ts:L15-L36`. | ESM can reliably default-import the `module.exports` object; type-only named imports remain available. Do not depend on loader private paths when the public injection surface suffices. |
| `minecraft-protocol@1.68.0` | **CJS**, no `type`; `main:src/index.js`. | `types:src/index.d.ts`; no `exports`; browser remap present. [V-L] `minecraft-protocol@1.68.0:package.json:L2-L7,L31-L35`; exports object at `src/index.js:L3-L20`. | Default import plus destructuring avoids relying on CJS named-export static analysis. Pin NMP and Mineflayer together with the virtual-client surface audit. |
| `mineflayer-pathfinder@2.4.5` | **CJS**, no `type`; `main:index.js`. | No manifest `types`/`exports`, but root `index.d.ts` exists. [V-L] `mineflayer-pathfinder@2.4.5:package.json:L1-L23`; `index.d.ts:L1-L12`; runtime export object `index.js:L639-L643`. | Use documented `pathfinder`, `Movements`, `goals` properties. Do not assume every manifest without `types` lacks declarations. |
| `mineflayer-pvp`, manifest `1.3.2` at [`82e19b6`](https://github.com/TheDudeFromCI/mineflayer-pvp/tree/82e19b6ac66555f81d1e8e2f749233b4ae0bac4f) | **CJS** (`module:commonjs`), `main:lib/index.js`. | `types:lib/index.d.ts`; no `exports`; `files:lib/**/*`. [Manifest](https://github.com/TheDudeFromCI/mineflayer-pvp/blob/82e19b6ac66555f81d1e8e2f749233b4ae0bac4f/package.json#L1-L10,L27-L40), [tsconfig](https://github.com/TheDudeFromCI/mineflayer-pvp/blob/82e19b6ac66555f81d1e8e2f749233b4ae0bac4f/tsconfig.json#L1-L20). | Dynamic import works, but plugin lifecycle and broad Mineflayer dependency matter more than module format. |
| `mineflayer-collectblock`, manifest `1.7.0` at [`2e3a79c`](https://github.com/TheDudeFromCI/mineflayer-collectblock/tree/2e3a79cc1ba6d233272287cb8eb54cd74b599099) | **CJS**, `main:lib/index.js`. | `types:lib/index.d.ts`; no `exports`; `files:lib/**/*`. [Manifest](https://github.com/TheDudeFromCI/mineflayer-collectblock/blob/2e3a79cc1ba6d233272287cb8eb54cd74b599099/package.json#L1-L10,L30-L39). **HEAD is ahead of the registry 1.6.0 identified in report 05.** | Test the exact release/commit loaded, not HEAD by implication. Queue PF and TOOL explicitly rather than relying on timer auto-loading. |
| `mineflayer-tool`, manifest `1.3.0` at [`8e5aab7`](https://github.com/TheDudeFromCI/mineflayer-tool/tree/8e5aab7cabed475cfbdcf4bfbf7d27fe9ee8f521) | **CJS**, `main:lib/index.js`. | `types:lib/index.d.ts`; no `exports`; `files:lib/**/*`. [Manifest](https://github.com/TheDudeFromCI/mineflayer-tool/blob/8e5aab7cabed475cfbdcf4bfbf7d27fe9ee8f521/package.json#L1-L10,L30-L39). **HEAD is ahead of registry 1.2.0.** | Same exact-version rule; avoid assuming HEAD declarations describe a published tarball. |
| `mineflayer-auto-eat@5.0.3` source at [`9d45ea9`](https://github.com/linkle69/mineflayer-auto-eat/tree/9d45ea9f2fbe0425739141e73a22c0027d259054) | **ESM-only**, `type:module`; `main:dist/index.js`; NodeNext output. | `types:dist/index.d.ts`; no `exports`. [Manifest](https://github.com/linkle69/mineflayer-auto-eat/blob/9d45ea9f2fbe0425739141e73a22c0027d259054/package.json#L1-L17), [tsconfig](https://github.com/linkle69/mineflayer-auto-eat/blob/9d45ea9f2fbe0425739141e73a22c0027d259054/tsconfig.json#L1-L15). | A CJS-only package would need async `import()` and could not transparently support synchronous `bot.loadPlugin(require(...))`. ESM-only avoids this whole class. |
| `mineflayer-armor-manager`, manifest `2.0.1` at [`59b307b`](https://github.com/G07cha/MineflayerArmorManager/tree/59b307bea59e8ad0dfb5c01583268340a7730c85) | **CJS**, `main:dist/index.js`. | No manifest `types`/`exports`; `tsconfig` emits declarations to `dist`; `files:dist/**/*`; Mineflayer is a peer. [Manifest](https://github.com/G07cha/MineflayerArmorManager/blob/59b307bea59e8ad0dfb5c01583268340a7730c85/package.json#L1-L16,L43-L50), [tsconfig](https://github.com/G07cha/MineflayerArmorManager/blob/59b307bea59e8ad0dfb5c01583268340a7730c85/tsconfig.json#L1-L13). | Prefer peer declarations for host plugins to avoid a second Mineflayer installation, and test declaration discovery from the actual tarball. |
| `mineflayer-web-inventory`, manifest `2.2.1` at [`1028555`](https://github.com/imharvol/mineflayer-web-inventory/tree/102855559ff5df5b54f3b5770961a13ecb8784a7) | **Dual**: package ESM, import `dist/index.mjs`, require `dist/index.cjs`. | Explicit conditional `import`/`require` plus `.d.mts`/`.d.cts`, `files:[dist,client/dist]`; Node `>=22`. [Manifest](https://github.com/imharvol/mineflayer-web-inventory/blob/102855559ff5df5b54f3b5770961a13ecb8784a7/package.json#L1-L52). Its build deliberately uses two formats, shims and CJS default interop. [tsdown config](https://github.com/imharvol/mineflayer-web-inventory/blob/102855559ff5df5b54f3b5770961a13ecb8784a7/tsdown.config.ts#L1-L35). | This is evidence that dual packaging is achievable, but also that it requires entry/types/interop/assets testing—not a free `format:['esm','cjs']` switch. |
| `minecrafthawkeye@1.3.9` at [`ffbc863`](https://github.com/sefirosweb/minecraftHawkEye/tree/ffbc863b8c78406f27269f83af592f0c32083e7b) | **CJS**, `main:dist/index.js`; Babel runtime plus `tsc` declarations. | No manifest `types`/`exports`; `files:dist/*`; separate `build:types`. [Manifest](https://github.com/sefirosweb/minecraftHawkEye/blob/ffbc863b8c78406f27269f83af592f0c32083e7b/package.json#L1-L20,L37-L51), [tsconfig](https://github.com/sefirosweb/minecraftHawkEye/blob/ffbc863b8c78406f27269f83af592f0c32083e7b/tsconfig.json#L1-L20). | Validate that published declaration files exist and that `@/*` aliases were rewritten correctly. Do not copy its TS path-alias approach into a library. |
| `mineflayer-plugin-manager@1.0.1` at [`423f552`](https://github.com/JungleDome/mineflayer-plugin-manager/tree/423f55204b067e0bb2d99b2a9a4d097c5c8adb53) | **CJS**, `main:lib/index.js`; `prepare:tsc`. | `types:lib/index.d.ts`; `files:lib/**/*`; no `exports`. [Manifest](https://github.com/JungleDome/mineflayer-plugin-manager/blob/423f55204b067e0bb2d99b2a9a4d097c5c8adb53/package.json#L1-L10,L29-L38). | `require.cache` clearing is CJS-specific and not an ESM invalidation strategy; another reason to use fresh workers rather than hot reload. |
| `proxy-agent@8.0.3` | **ESM-only**, `type:module`; conditional root object with default `dist/index.js`. | `exports.types:dist/index.d.ts`; `files:dist`; Node `>=20`. [V-L] `proxy-agent@8.0.3:package.json:L1-L15,L31-L39`. Runtime exports named `ProxyAgent`, not a default constructor. `dist/index.js:L47-L64`. | NMP's example does `require('proxy-agent')` then `new ProxyAgent(...)`, which is not a safe contract for this installed ESM shape. Use `const {ProxyAgent}=await import('proxy-agent')`; test rather than copying the example. [V-L example] `minecraft-protocol@1.68.0:examples/client_socks_proxy/client_socks_proxy.js:L1-L4,L15-L20,L55-L58`. The example itself declares `proxy-agent:^3.1.1`, so this is a version mismatch in my probe—not a claim that it fails with its declared 3.x dependency (`minecraft-protocol@1.68.0:examples/client_socks_proxy/package.json:L1-L10`). |
| `socks@2.8.11` | **CJS**, `main:build/index.js`. | `typings:typings/index.d.ts`; no `exports`; Node `>=10`. [V-L] `socks@2.8.11:package.json:L1-L8,L25-L28`. `SocksClient.createConnection` supports callback/Promise at `build/client/socksclient.js:L31-L80`. | Safe to default-import/require for raw TCP tunnels. Proxy-agent's HTTP agent does not replace this destination-aware `connect` hook. |

Node documents that CJS `module.exports` is the ESM default export and named exports are only best-effort static analysis. [Node `v22.24.0` ESM interop](https://nodejs.org/download/release/v22.24.0/docs/api/esm.html#interoperability-with-commonjs), accessed 2026-12-15. Therefore the implementation should prefer default imports for CJS dependencies and documented properties, not assume TypeScript's optimistic named-import check proves runtime success.

### 3.2 Exact build decision: ESM-only, Node `>=22`, `tsc` + NodeNext

**Recommendation [I]:** publish one standards-compliant ESM implementation. Do not publish CJS, a dual build, TypeScript source as the runtime entry, or a single-file bundle. The evidence favors this because:

- Both essential host packages declare Node `>=22`, so there is no older-Node CJS requirement. [V-L] `mineflayer@4.39.0:package.json:L19-L21`; `minecraft-protocol@1.68.0:package.json:L31-L33`.
- ESM handles CJS Mineflayer/NMP/pathfinder and ESM auto-eat/proxy-agent through one dynamic-import path. A CJS-only build would make ESM plugins/proxy-agent unnecessarily special.
- `import.meta.url` gives a stable file URL for workers/assets in an installed package. CJS would need a separate `__dirname` launcher and CJS declarations anyway.
- The adapter depends on exact source internals and runtime assets more than on minification. No size/latency evidence justifies bundling or dual hazard. Keep protocol/plugin dependencies external and explicit.

TypeScript recommends NodeNext for modern Node applications/libraries, emits according to package `type`, and warns that NodeNext follows evolving Node behavior. [TypeScript Modules Reference](https://www.typescriptlang.org/docs/handbook/modules/reference.html#node16node18node20nodenext), accessed 2026-12-15. Use a lockfile and CI to make that floating behavior reviewable. The auto-eat package is a concrete NodeNext/ES2022 precedent; web-inventory is the more complex alternative if a future dual requirement is proven.

**Proposed `tsconfig.json` [P, 24 lines]:**

```jsonc
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "moduleDetection": "force",
    "rootDir": "src",
    "outDir": "dist",
    "strict": true,
    "noEmitOnError": true,
    "declaration": true,
    "sourceMap": true,
    "inlineSources": true,
    "verbatimModuleSyntax": true,
    "isolatedModules": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": false
  },
  "include": ["src/**/*.ts"],
  "exclude": ["dist", "node_modules", "test", "research"]
}
```

Use `.js` in relative source import specifiers so NodeNext resolves `.ts` at development and emitted `.js` at runtime. **Do not use `paths` aliases:** TypeScript explicitly says they do not affect emitted imports and warns against them in published libraries. [TypeScript `paths`](https://www.typescriptlang.org/tsconfig/paths.html), accessed 2026-12-15. `inlineSources` keeps source maps useful without shipping `src`; declarations are emitted but declaration maps are not required.

**Proposed manifest fragment [P, 18 lines]:**

```jsonc
{
  "type": "module",
  "engines": { "node": ">=22" },
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" },
    "./worker-entry": "./dist/tier2/worker-entry.js",
    "./package.json": "./package.json"
  },
  "files": ["dist", "assets", "README.md", "LICENSE"],
  "scripts": {
    "build": "tsc -p tsconfig.json && node scripts/copy-assets.mjs",
    "check:package": "npm run build && npm test && npm pack --dry-run",
    "prepack": "npm run build"
  }
}
```

There is deliberately **no `require` export**. Node's conditional exports are ordered and `types` should be first; `exports` also encapsulates unlisted subpaths. [Node `v22.24.0` packages](https://nodejs.org/download/release/v22.24.0/docs/api/packages.html#conditional-exports), accessed 2026-12-15. `./worker-entry` is for resolving a Worker filename, not for importing as an ordinary side-effect-free API. Internal `new URL('./worker-entry.js', import.meta.url)` does not need package exports, but the file must still be present in the tarball.

`copy-assets.mjs` is an explicit allowlist copy step, not an invitation to copy the repository. Include only runtime fixtures/schemas/templates that are not JS imports, with their relative layout intact. Never include `research`, test recordings with credentials, auth caches, `node_modules`, local journals, logs or CI-only JARs. npm recommends testing `files`/ignore behavior with `npm pack`; it also warns that hoisted development dependencies can hide phantom imports. [npm Developers guide](https://docs.npmjs.com/cli/v11/using-npm/developers), accessed 2026-12-15.

### 3.3 Why `tsc` rather than `tsup` here

| Build approach | Worker/module behavior | Decision |
|---|---|---|
| **`tsc` NodeNext** | Preserves module/directory layout, emits declarations and source maps, leaves dependencies external, and makes `new URL('./worker-entry.js', import.meta.url)` refer to the actual emitted sibling. Arbitrary assets still need an allowlist copy. | **Recommended.** Minimal runtime transformation and easiest path reasoning. |
| **`tsup` unbundled/multiple entry** | Can preserve ESM/CJS entry structure, but worker entry, external dependencies, declarations and `publicDir` must be configured and checked. Its docs explicitly recommend avoiding unnecessary dependency bundling for Node. [tsup docs](https://github.com/egoist/tsup/tree/198479b814f5981032dc0b7cd52c4b9e4b699ac3#excluding-all-packages), accessed 2026-12-15. | Acceptable only if another requirement proves it necessary; no current evidence does. |
| **`tsup`/esbuild single bundle or dual ESM+CJS** | A runtime `new URL(...)` is a filesystem operation, not a normal module import to bundle. CJS requires shims or `__dirname`, each format needs its own worker artifact, and dynamic plugins/assets still live on disk. `shims:true` can emulate `__dirname`/import.meta but is an explicit option, not proof of correct worker paths. [tsup shims/publicDir](https://github.com/egoist/tsup/tree/198479b814f5981032dc0b7cd52c4b9e4b699ac3#inject-cjs-and-esm-shims), accessed 2026-12-15. | **Reject for this package.** More artifacts and interop tests without a demonstrated benefit. |
| **Publish TS and require consumers to run tsx/ts-node** | Consumer needs the runner/config and correct worker loader flags; tsx does not type-check, and ts-node explicitly does not recommend its ESM loader for production. [tsx TypeScript docs](https://github.com/privatenumber/tsx/blob/1cf040bd70669f726953ca2029d376b1756e8906/docs/typescript.md), [ts-node ESM docs](https://github.com/TypeStrong/ts-node/blob/ddb05ef23be92a90c3ecac5a0220435c65ebbd2a/website/docs/commonjs-vs-native-ecmascript-modules.md), accessed 2026-12-15. | **Reject as production contract.** Allow only development launchers with CI coverage. |

### 3.4 Dependency and peer-policy recommendation [I]

- Pin the source-audited protocol boundary exactly: `mineflayer@4.39.0`, `minecraft-protocol@1.68.0`, `minecraft-data@3.119.0`, and `mineflayer-pathfinder@2.4.5` when the built-in pathfinder task is enabled. Broad `^` ranges would silently move serializer/private-client behavior. A direct exact minecraft-data dependency is compatible with the installed declared ranges and prevents accidental schema drift in this package.
- Pin transport packages actually used (`socks@2.8.11`, `proxy-agent@8.0.3`) rather than `latest`; record their different module formats in interop tests. If proxy-agent is unnecessary for raw SOCKS, prefer the smaller explicit connector rather than carrying it solely because NMP's example does.
- Keep optional external plugins as **optional peers plus dev/test pins** where feasible, so the application chooses and installs them and the package manager can deduplicate against the application's Mineflayer instead of forcing another nested copy. Runtime compatibility is still limited to tested exact releases/commits. Do not label collectblock HEAD `1.7.0` or tool HEAD `1.3.0` as published packages.
- The package lockfile protects development/CI, not downstream consumers. Do not assume an app's dependency tree matches the probe or that npm `overrides` in a library will enforce versions downstream. Emit resolved package/schema identities at bootstrap and fail or quarantine mismatches before hydration.
- Import optional plugins through a trusted application-provided **file URL** resolved by the application (`import.meta.resolve` in ESM or `require.resolve` + `pathToFileURL` in CJS). Worker `import(fileUrl)` then loads ESM or CJS. Normalize `ns.default ?? ns` and select only documented plugin keys; never accept a module URL from packets or untrusted bot configuration. This avoids resolving consumer packages relative to mineflayer-lite's own `node_modules` accidentally.

### 3.5 Worker entry resolution across source, dist and installed package

Node accepts a Worker filename that is absolute, `./`/`../` relative to current working directory, or a WHATWG `file:`/`data:` URL; `execArgv` is inherited by default. [Node `v22.24.0` Worker constructor](https://nodejs.org/download/release/v22.24.0/docs/api/worker_threads.html#new-workerfilename-options), accessed 2026-12-15. A relative **module URL** is therefore not a relative **CWD filename**, and neither is a TypeScript compiler `paths` mapping.

| Execution mode | Correct worker entry and options | Expected failure if the wrong pattern is used |
|---|---|---|
| **Compiled ESM `dist`** | Caller `dist/tier2/manager.js` uses `new Worker(new URL('./worker-entry.js', import.meta.url), options)`. `dist/tier2/worker-entry.js` must exist and nearest package `type` must be `module`. | Bundling only `index.js`, excluding the worker from `files`, flattening directories, or renaming to `.ts`/`.cjs` breaks startup. URL still works when package path contains spaces/Windows backslashes because it is a file URL. |
| **Installed npm ESM package** | Same expression inside `node_modules/<pkg>/dist/tier2/manager.js`; optional external callers may resolve the documented `pkg/worker-entry` export and pass the resulting file URL. | `exports` does not include files in the tarball. Missing `dist/tier2/worker-entry.js` or `assets/**` fails even when root import works. Deep `pkg/dist/...` imports are blocked by exports unless explicitly exposed. |
| **`tsx` development, ESM source** | Explicit development launch spec uses `new URL('./worker-entry.ts', import.meta.url)` and Worker `execArgv:['--import','tsx']`; run `tsc --noEmit` separately. Alternatively, always run compiled dist and use the production spec. | Source `new URL('./worker-entry.js', import.meta.url)` points beside the `.ts` file and normally names a file that does not exist. A loader resolving ordinary `.js` imports to `.ts` does **not** prove that a physically missing Worker file is safe. Do not rely on implicit inherited flags; make them explicit and test. |
| **`ts-node --esm` development** | Explicit source entry `new URL('./worker-entry.ts', import.meta.url)` with `execArgv:['--loader','ts-node/esm']`; type-check separately and restrict to development. ts-node documents this loader flag and explicitly does not recommend its ESM support for production. [Usage](https://github.com/TypeStrong/ts-node/blob/ddb05ef23be92a90c3ecac5a0220435c65ebbd2a/website/docs/usage.md), [ESM guidance](https://github.com/TypeStrong/ts-node/blob/ddb05ef23be92a90c3ecac5a0220435c65ebbd2a/website/docs/commonjs-vs-native-ecmascript-modules.md), accessed 2026-12-15. | `./worker-entry.js` has the same missing-source-artifact problem. Omitting the loader gives unknown `.ts` extension/parse failures. Loader hooks and Node version changes require CI coverage. |
| **Compiled CJS alternative, not selected** | Use `new Worker(join(__dirname,'worker-entry.js'),options)` or `__filename`, not `import.meta.url`; CJS worker uses `.cjs` or package `type:commonjs`. | ESM has no `__dirname`/`__filename`; CJS has no standard `import.meta`. A shim can emulate some values but does not create the worker file or repair a flattened bundle. [Node ESM differences](https://nodejs.org/download/release/v22.24.0/docs/api/esm.html#no-__filename-or-__dirname), accessed 2026-12-15. |
| **`ts-node/register` CJS development, not selected** | Requires a dedicated CJS launcher and `execArgv:['-r','ts-node/register']`; cannot share the ESM `import.meta.url` launcher. | Supporting this as a fourth runtime path would create a second API/build contract for no demonstrated consumer requirement. Keep it out of scope. |

**Recommended launch-spec rule [I]:** do not auto-detect a runner by inspecting `process.execArgv`. Inject one of three reviewed specs—`compiled`, `tsx-dev`, or `ts-node-dev`—from the CLI/bootstrap. Production accepts only `compiled`. This makes a missing worker fail immediately and explicitly rather than after a physical bot has connected.

**Local runtime probe [E], Node `v24.22.3`:** built-in-only files in the external temp directory were run with `node --enable-source-maps main.mjs` and `main.cjs`. The ESM child loaded its sibling via `new URL('./worker.mjs',import.meta.url)`, reported `import.meta.dirname`, and had `typeof __dirname === 'undefined'`; the CJS child loaded via `join(__dirname,'worker.cjs')`. Both reported `execArgv:['--enable-source-maps']` and the supplied old/young heap limits plus default `codeRangeSizeMb:0`/`stackSizeMb:4`. This verifies emitted file-format and inheritance mechanics, **not tsx/ts-node behavior**, which was not installed or executed.

### 3.6 Worker `execArgv`, environment, limits and assets

| Concern | Required implementation policy [I] | Verification [P] |
|---|---|---|
| **Inherited flags/preloads** | Production uses an allowlist such as `execArgv:['--enable-source-maps']` or `[]`, not blind `process.execArgv`. Development substitutes only the exact runner flag from its launch spec. Sanitize `env` and omit `NODE_OPTIONS` plus auth/session secrets. | Parent started with tsx/ts-node and a dummy preload proves compiled workers neither load the TS runner nor recursively spawn Workers. Child logs the allowlisted `execArgv` only in tests. Node warns that inherited preload scripts can recursively launch Workers. [Worker notes](https://nodejs.org/download/release/v22.24.0/docs/api/worker_threads.html#notes), accessed 2026-12-15. |
| **Heap limits** | Set `resourceLimits` per dedicated Worker from measured baseline + reviewed headroom, never a universal “50 bots × X” formula. Keep tiny-fixture 128 MiB test cap separate from production configuration. | Force old-generation exhaustion and assert revoke→terminate→join→recovery. Parent with `--max-old-space-size` also tests documented CLI override behavior. |
| **External memory and descriptors** | Independently cap queued bodies, transferred ArrayBuffers, native/zlib allocations and process RSS; retain `trackUnmanagedFds:true`. Do not treat heap limits as an RSS ceiling. | Slow consumer plus large bodies exceeds external-byte budget while V8 heap remains low; admission stops/revokes and no global OOM is required to prove policy. File-descriptor count returns to baseline after exit. |
| **Worker data** | Structured-cloneable, size-checked trusted configuration only: bot/session IDs, schema identity, task bundle ID and serializable options. No functions, raw bot/client objects, sockets, private keys, auth tokens or AbortSignal as a cancellation mechanism. | Clone failure occurs before physical connection. Functions fail with `DataCloneError`; AbortSignal is replaced by explicit cancel messages and a worker-local controller, matching report 05's local probe. |
| **Runtime assets** | From `dist/tier2/manager.js`, resolve package-root assets via `new URL('../../assets/name.ext', import.meta.url)`; preserve that layout in `files`. Do not use CWD, `__dirname` in ESM, or a TS `paths` alias. | Run from a different CWD and from a directory containing spaces/non-ASCII characters. Every declared asset exists and bytes/hash match source allowlist. |
| **Dynamic plugins/task bundles** | Application resolves trusted package/file URLs before passing them to the worker. `await import(fileUrl)` handles both module systems; default-import CJS host packages rather than relying on named-export analysis. | Load one CJS plugin (pathfinder/PVP), one ESM plugin (auto-eat), and one dual package (web-inventory) in the same worker sequence, then assert cleanup. Proxy-agent named import is tested separately from the outdated NMP example shape. |
| **Multiple bots** | No mutable singleton configuration is stored in the worker entry. Each session receives an isolated channel, generation and disposal handle. Module-global plugins are either dedicated-isolate-only or rejected. | Two bots in a shared test worker demonstrate the HawkEye collision and prove the production guard rejects that topology; dedicated workers do not share plugin module instances. |

### 3.7 Package validation matrix [P]

| Gate | Commands/environment (illustrative, not yet run) | Required assertions |
|---|---|---|
| **P01 Type/build** | Clean checkout; `npm ci --offline`; `npm run build`; separate `tsc --noEmit` for development config. | No type errors, no unexpected emitted files, declarations exist, and build is reproducible after deleting `dist`. tsx success never substitutes for type checking. |
| **P02 Development workers** | Pinned tsx and ts-node development jobs start a bot-independent Worker handshake, then one 1.21.4 NMP hydration smoke; production compiled job runs without loaders. | Actual `.ts` worker starts exactly once, correct loader/entry is used, no recursive preload, and `tsc --noEmit` independently passes. |
| **P03 Dist worker/assets** | `node --enable-source-maps dist/index.js` from a different CWD; repeat on Windows and Linux with spaces/non-ASCII path. | Public import resolves, worker file exists/starts, assets hash correctly, no `NODE_OPTIONS` is required. |
| **P04 Tarball contents** | `npm pack --json --dry-run`; inspect file list and `package.json` exports. | Includes all dist worker modules/declarations/maps and allowlisted assets; excludes research/tests/auth/journals/logs/CI JARs/node_modules/secrets. No phantom imports from undeclared packages. |
| **P05 Installed consumer** | Build tarball, install it with dependencies from the reviewed offline cache into a fresh consumer under a spaced path; execute its public ESM API and Worker. `npm link` alone is insufficient. | Packed artifact, not repository source, passes login/hydration/dehydration smoke. `exports` blocks undocumented deep imports, root declarations work, and no prepare/postinstall network access is needed. |
| **P06 Consumer types/interops** | Fresh consumer `tsconfig` with NodeNext imports root API plus pathfinder/PVP, auto-eat, web-inventory types; runtime dynamic imports cover CJS/ESM/dual and proxy-agent named import. | Declarations resolve without custom paths, runtime plugin functions normalize correctly, and there is exactly one intended Mineflayer/NMP/schema stack or an explicit mismatch error. CJS `require(pkg)` is not advertised. |
| **P07 Update/reproducibility** | Repeat pack twice from clean checkout and compare normalized tarball file list/hashes; run dependency-candidate job separately. | Identical source/config yields identical artifacts. NMP/minecraft-data update cannot merge without golden-buffer and full version-matrix review. |

## 4. CI matrix [P]

All test commands run with external networking disabled. Dependency/JAR restoration comes only from reviewed immutable caches established before that network cut; the tests themselves never ping, resolve an external hostname, download a server, or log into an account. Jobs publish seeds, packet traces, dependency lock digest, package lock, resource peaks and logs on failure.

| Job / trigger | OS and runtime | Versions / scenarios | Required gate and artifacts |
|---|---|---|---|
| **`pr-static`** every PR | Ubuntu latest; Node 22 and 24 | `npm ci --offline`, lint/typecheck, L1 all five required versions, build + `npm pack --dry-run`. | P01/P04; zero unit/network regressions; golden diffs linked to schema changes. |
| **`pr-l2`** every PR | Ubuntu; Node 22 | 1.20.4, 1.21.1, 1.21.4, 1.21.11, 26.1 independently, serial per version | I01–I14 smoke, including one reconfiguration and one crash per version; no 20-bot requirement on every PR. |
| **`pr-pack`** every PR | Ubuntu + Windows; Node 22, 24, 26 | Dist worker, tarball fresh consumer, different CWD/spaced path, CJS/ESM/dual plugin imports; 26.1 NMP smoke | P01–P07. Node 22 is minimum-engine gate; 24/26 catch current runtime/API differences. |
| **`pr-dev-runner`** every PR when launcher/config changes; otherwise nightly | Ubuntu + Windows; Node 24; lock-pinned tsx and ts-node | Worker handshake + 1.21.4 hydration smoke for each development runner and compiled production | P02; proves the exact `.ts` entry and loader rather than assuming runner behavior. |
| **`nightly-protocol`** nightly | Ubuntu; Node 22, 24, 26 × all five required versions (15 jobs) | Full I01–I17, including 20-bot I16 per job; added 1.20.2/1.21.3 boundary jobs on Node 24 | No cross-version packet/golden differences unexplained; RSS/time/resource artifacts retained. |
| **`nightly-soak`** nightly | Ubuntu; Node 24; Windows Node 24 for worker paths | 1.21.1 and 26.1, 100 scope cycles + 25 hydration cycles; 20-bot subset | I17 retained-count/byte trend and final exact cleanup; 4-GiB/180-second scenario caps. |
| **`weekly-real-e2e`** weekly/release candidate | Linux; Node 24; JDK per supplied artifact manifest; no Internet | Vanilla all five when provisioned; Paper at least 1.20.4/1.21.1/1.21.4 plus other supplied targets; Minestom 1.21.11/26.1 when supplied | L3 scenarios and Java/Node logs. Explicit pass/fail/`NOT_PROVISIONED`; no hidden skip-as-pass. |
| **`release-stress`** release candidate | Dedicated documented runner, fixed CPU/RAM class; Node 22 and 24 | All five versions, 20 bots, activation bursts, worker loops/heap/external pressure, cold versus preloaded topology where benchmarks are claimed | All safety gates plus reproducible resource data. No “supports N bots” claim without this evidence and workload definition. |
| **`dependency-candidate`** scheduled/manual | Ubuntu; Node 22 and 24 | Proposed exact NMP/Mineflayer/minecraft-data/plugin update, never floating update silently merged | Regenerate candidate goldens for review only; full nightly matrix and plugin interop required before version pin changes. |
| **`real-server-provisioning`** separate maintenance job, not a test | Maintainer-controlled network/cache update | Verify exact Vanilla/Paper/Minestom/JDK URLs and SHA-256, licenses, startup offline/no metrics, then freeze artifact manifest | Produces the read-only cache. Test jobs cannot mutate it and never perform this network step. |

## 5. Implementation and release gates [P]

| Gate | Required code/evidence before proceeding | Explicitly forbidden claim until it passes |
|---|---|---|
| **G0 — Foundations** | U01–U18 pass; canonical trace/seed formats and input bounds are stable; egress guard proven. | “Scoped/no leaks,” deterministic parser/recorder, or robust URI/chat handling. |
| **G1 — Tier0 protocol** | I01–I04 pass on all five versions, including compression, raw body boundaries, keepalive, configuration, chunk ACK and tick ownership. | “Tier0 stays protocol-correct online” or broad NMP-version support. |
| **G2 — Scoped Tier1** | I05 plus mount/unmount/read-only/suspend and resource proofs on all target versions; reserved write arbiter cannot be bypassed. | Safe module lifecycle or compatibility with raw Mineflayer client consumers. |
| **G3 — Cold hydration** | I06–I07 and full-reference equivalence for declared recorder scopes; all U06–U09 model/golden cases pass. | Exact replay, compact replay, pathfinder awareness, or full default-bot state equivalence. |
| **G4 — Handoff/dehydration** | I08–I09 plus every COMMIT/REVOKE race permutation; queue/external caps and cleanup are enforced. | Atomic/seamless handoff, no dual writers, or graceful dehydration. |
| **G5 — Crash recovery** | I10–I13 and all fault scripts; remote-effect uncertainty is surfaced; journal corruption quarantines. | Crash-safe recovery, exactly-once actions, or transparent plugin state restoration. |
| **G6 — Multi-bot/resources** | I15–I17 on the required stress matrix; actual per-topology RSS/CPU/external data published; 20-bot leaks/faults closed. | Any RAM/CPU saving, bot-count capacity, or superiority to stock Mineflayer/Azalea/SoulFire. |
| **G7 — Real-server behavior** | L3 Vanilla/Paper/Minestom jobs for the claimed deployment targets pass; kick/correction logs are reviewed. | Real-server compatibility, production AFK reliability, or anti-cheat tolerance. Secure chat still needs a separately authorized online-mode fixture. |
| **G8 — Package/CI** | P01–P07 and all required CI rows pass on Node 22/24/26 and Windows/Linux; installed tarball runs Worker and assets. | Node `>=22` package support, tsx/ts-node development support, npm installation compatibility, or plugin format interoperability. |
| **G9 — Claim review/documentation** | Support matrix names exact package/server versions, unsupported scopes and `NOT_PROVISIONED` jobs; reports 04 C01–C16 and this report's relevant tests are mapped to evidence. | “Full Mineflayer compatibility,” arbitrary plugin migration, universal versions, zero-copy, zero downtime, or anti-cheat safety. |

### Final packaging and implementation recommendation [I]

Proceed with **one ESM-only Node `>=22` package built by `tsc` NodeNext**, protocol dependencies pinned to the audited versions, external plugins loaded as trusted file URLs, and no bundler/dual build. Ship `dist/tier2/worker-entry.js` and allowlisted assets through `files`, use a compiled-only production Worker launch spec with sanitized environment/execArgv and independently measured memory limits, and offer explicit tsx/ts-node development specs only behind CI. Build L1 and L2 before optimizing memory, treat L3 as an exact-artifact validation layer, and gate every claim on the tests above. This is the smallest packaging surface that preserves the A* architecture's runtime requirements without inventing unsupported performance or compatibility guarantees.

