# mineflayer-lite — Master Evolutionary Ledger

**Project:** mineflayer-lite  
**Date Initialized:** 2026-12-26 | **Last Updated:** 2026-12-26

---

## 1. Foundational Intent & Origin Thesis

### 1.1 The Core Problem & Origin Story

`mineflayer-lite` was conceived as a three-tier, lazy-hydration Mineflayer bot engine for running many Minecraft Java Edition bots without paying the full cost of a hydrated Mineflayer bot for every connection. The intended tiers are:

- **Tier 0:** a raw `minecraft-protocol` (NMP) connection that owns the physical session, protocol state, liveness, and passive recording.
- **Tier 1:** scoped lightweight modules and a small bot API for bots that do not need full Mineflayer.
- **Tier 2:** a full Mineflayer bot hydrated inside a disposable Worker behind a virtual NMP client.

The origin problem is operational: Mineflayer is powerful but heavy, eager, and plugin-coupled. Running a fleet of bots raises hard questions about per-bot memory, plugin compatibility, proxy and Microsoft authentication, protocol-version drift, and whether a Worker can be used as a clean memory boundary. Before writing library code, the project needed a source-verified feasibility audit that separated what is mechanically possible from what is merely plausible.

No earlier implementation or prototype exists in this workspace. The “prior attempt” in Version 1 is the research probe and benchmark harness: a pinned dependency graph, eight domain reports, two benchmark suites, a master synthesis, and a combined research dump. The project’s inception story is therefore a deliberate refusal to build on unverified assumptions.

The human/operational frustrations that shaped the audit were concrete:

- **Memory claims without equivalent retention models:** comparing a raw recorder that retains chunk bytes against a parser that discards them is not an apples-to-apples memory comparison.
- **“Zero-parse” ambiguity:** NMP’s public events and options do not necessarily provide selective parsing; a benchmark shim is not a production API.
- **Worker reclamation mythology:** terminating a Worker feels like freeing memory, but the OS and native allocators may retain pages.
- **Plugin hydration surprises:** loading a plugin after login/world/spawn cannot recreate listeners, timers, caches, goals, or module-global state that would have existed if the plugin had been present from the start.
- **Proxy/auth leakage:** a proxy that covers the game socket but not Microsoft authentication is not a proxy solution.
- **Version drift:** a version whitelist is not a feature-compatibility guarantee; packet layouts and required responses change across 1.20.2, 1.20.3, 1.20.5, 1.21.2, 1.21.3, 1.21.4, 1.21.5, 1.21.6, 1.21.9, and 26.1.

### 1.2 The Creator’s Mission

**Success looks like:** a source-verified architecture in which every technical claim resolves to installed source or pinned upstream evidence; every benchmark states its workload, retention model, and measurement boundary; the physical session has one unambiguous owner; replay is deterministic and muted until commit; plugins are hydrated in the correct order; proxy/auth routing fails closed; and unresolved protocol features are explicit release blockers rather than hidden assumptions.

**Catastrophic failure looks like:** shipping a bot engine that silently desynchronizes from the server, replays remote effects twice, leaks proxy traffic or Microsoft credentials around the proxy, loses inventory state, claims 100% Worker memory reclamation without evidence, or advertises broad version/plugin compatibility that was never tested.

**Why this system must exist:** Mineflayer is the mature ecosystem, but a fleet-oriented engine needs a disciplined boundary between the physical protocol session and the heavy simulation layer. `mineflayer-lite` exists to make that boundary explicit, testable, and honest.

### 1.3 Human vs. Machine Boundaries

**Delegated to automation/AI during Version 1:**

- Source inspection of installed packages and versioned `minecraft-data` schemas.
- Construction and execution of local benchmark harnesses.
- Cross-checking citations, line ranges, and package versions.
- Drafting the eight domain reports, master synthesis, and combined dump.
- Identifying contradictions between reports and proposing evidence-based resolutions.
- Running artifact validators and cleanup checks.

**Retained for human discretion:**

- Go/no-go approval of the six architectural decisions in the master synthesis: NMP integration strategy, recorder fidelity, Worker topology, claimed compatibility scope, transport/auth policy, and package/version policy.
- Approval of any release that depends on live-server, anti-cheat, proxy, or Microsoft-account behavior.
- Decisions about legal/name/trademark availability and publication.
- Acceptance of residual risk where empirical gates remain open.
- Any future decision to widen version or plugin compatibility beyond the exact tested matrix.

---

## 2. Core System Philosophy, Metaphors & Living Invariants

### 2.1 Core Mental Models & Metaphors

- **Tier 0 as the permanent embassy / control plane:** the real NMP client is the only entity that touches the physical socket. It handles encryption, compression, keepalive, teleport confirmation, tick-end, chunk-batch replies, configuration acknowledgements, chat-signing acknowledgements, and physical disconnect. Tier 0 never delegates physical ownership to a Worker.
- **Tier 2 Worker as a disposable simulation chamber:** Mineflayer runs behind a `VirtualNmpClient` in a dedicated Worker. The Worker can be terminated, but termination is containment—not an immediate OS memory eraser.
- **Recorder as checkpoint + ordered tail:** the recorder is not an infinite black-box tape. It keeps a compact checkpoint plus a strictly sequenced live tail, with periodic checkpoint advancement and explicit overflow/incomplete semantics.
- **Handoff as an airlock:** snapshot `S`, activation `A`, and dehydration `D` are barriers. Replay is muted and physics-disabled until `COMMIT`; stale generations and stale protocol states are rejected.
- **Plugin hydration as a pre-flight checklist:** required plugins are queued before replay, and replay waits for the complete `inject_allowed` pass and dependency assertions.
- **Proxy/auth as a fail-closed route:** if any game or authentication request cannot use the required proxy, the connection fails closed rather than silently falling back to direct TCP.
- **“Zero-parse is not zero-work”:** skipping ProtoDef parameter construction does not skip TCP reassembly, decryption, decompression, zlib allocation, or raw-byte retention.
- **“Worker termination is containment, not reclamation”:** a terminated Worker may leave retained native/runtime pages in the coordinator process.
- **“A version whitelist is not a feature matrix”:** package support lists prove only that a version string is recognized, not that a tier, module, or plugin works on it.

### 2.2 Non-Negotiable Living Axioms

1. **Single physical owner:** Tier 0 permanently owns the real NMP session. A Worker never touches the physical socket; worker `end` is local.
2. **Generation fencing:** every bridge message carries `(epoch,generation,sequence,state)`. Stale-generation or stale-state writes are rejected.
3. **Muted replay:** replay runs with physics disabled and all historical outbound effects muted until `COMMIT`.
4. **No duplicate remote effects:** accepted remote effects are never replayed; uncertain inventory/protocol state is quarantined.
5. **Explicit incompleteness:** unknown mandatory state, missing required chunks, or recorder overflow must produce incomplete/quarantine/revocation/disconnect—never silent success.
6. **No silent fallback:** a requested proxy must cover game and auth traffic or the connection fails closed; direct fallback is explicit user policy only.
7. **Exact evidence:** technical claims must resolve to installed source or pinned upstream evidence; benchmark claims must state workload, retention model, and measurement boundary.
8. **Exact version pins:** release only exact tested package/version scopes; reopen compatibility only through golden-buffer, version-matrix, and packed-consumer CI.
9. **Pre-replay plugin hydration:** required plugins are queued before replay and wait for complete `inject_allowed` and dependency checks.
10. **Bounded memory:** Tier 0 uses compact checkpoints and bounded live tails; unbounded whole-epoch journals are forbidden.
11. **Release blockers are real:** general component-bearing clicks on 1.21.5–26.1 remain disabled until `HashedSlot` CRC32C known-answer tests pass.
12. **No unsupported claims:** no “100% plugin compatibility,” anti-cheat tolerance, 50+ bot capacity, or full Mineflayer equivalence before the relevant empirical gates pass.

### 2.3 Boundary Guarantees

**Causal data protections:**

- The recorder assigns sequence numbers at a uniform pre-parser boundary; control-packet subrecords preserve NMP’s generic/named/raw and STATE/LIFECYCLE ordering.
- Snapshot `S` freezes immutable references and starts the live FIFO before asynchronous worker/disk work.
- Activation `A` requires snapshot+tail applied exactly once, plugins ready, replay muted, and completeness/state/hash checks passed; `COMMIT` is sent before record `A+1`.
- Dehydration `D` rejects new work, quiesces windows/controls, drains accepted output watermarks, revokes the generation, stops worker-local physics, and awaits termination/port cleanup.
- Accepted output means submitted to NMP, not acknowledged by the server. Accepted outbound movement/held-slot/click metadata is recorded with `afterIn`.
- Inventory uses the global last-received `stateId` as authoritative; outbound predictions are a separate non-authoritative overlay.

**Safety boundaries:**

- Tier 1 scopes track only their own listeners, once wrappers, timers, immediates, abort links, waiters, channel references, and memory reservations.
- `removeAllListeners` iterates scope-owned records only; raw client `end`, socket, emitter mutation, and unrestricted raw writes are never exposed.
- Every callback/write checks mount state, active generation, physical epoch, protocol state, and lease.
- Worker crash revokes output before `await worker.terminate()`.
- `AbortSignal` is not trusted across the MessagePort boundary; use a serializable cancel message and worker-local `AbortController`, with forced termination for non-cooperative code.

**Operational integrity laws:**

- Proxy negotiation, login, spawn, and reconnect run under one progress watchdog with stale-attempt tokens, bounded backoff, and full socket/timer/agent cleanup.
- Preserve `originalServerHost` separately from the selected SRV/proxy destination; implement RFC 2782 priority/weighted ordering and reject `.` as unavailable.
- Use unique per-account `profilesFolder` values and serialized cache access.
- Sanitize Worker `execArgv`/environment; do not inherit `--expose-gc`.
- Transfer only uniquely owned exact ArrayBuffers with no aliases; copy or clone offset/pooled/journal views.
- Include custom-schema identity in the architecture’s own cache/isolation policy because NMP’s protocol cache key omits `customPackets`.

---

## 3. The Epistemic History of Beliefs (Mental Model Progression)

Version 1 is a single research version, but its internal history is a sequence of belief collisions. Each stage began with an attractive assumption, encountered source or benchmark evidence, and adapted the architecture.

### 3.1 Probe and Version Ground Truth

- **Initial Belief:** The latest installed Mineflayer/NMP stack is a reasonable baseline, and published version whitelists indicate which Minecraft versions the proposed tiers can target.
- **Real-World Encounter:** The probe resolved `mineflayer@4.39.0`, `minecraft-protocol@1.68.0`, `minecraft-data@3.119.0`, and the Prismarine stack on Node `v24.22.3`. NMP defaults to `26.1`; both NMP and Mineflayer list a broad tested-version set. The environment is a memory-constrained Windows host (4 logical CPUs, 8,440,754,176 bytes RAM), so benchmark numbers cannot be generalized to a Linux VPS.
- **Philosophical Adaptation:** Treat the probe as an exact, pinned snapshot. Whitelist presence is not evidence that a tier works. Every protocol claim must cite versioned schemas or installed source, and benchmark results must carry host and workload caveats.

### 3.2 NMP Pipeline and “Zero-Parse”

- **Initial Belief:** NMP’s `packetsToParse` option or `raw` event can skip parsing for selected heavy packets.
- **Real-World Encounter:** Source inspection showed `raw` is post-parse; `skipValidation` controls Mojang session validation, not ProtoDef; `packetsToParse` is passed by `Client.setSerializer` but ignored by `createDeserializer`. NMP unpipes/replaces transforms on state transitions and compression setup.
- **Philosophical Adaptation:** “Zero-parse” means skipping ProtoDef parameter construction for selected packets via a state-aware pre-ProtoDef router after decompression (or before compression is installed). Tier 0 must decode only the leading VarInt packet ID, keep `idBytes + payload` intact, whitelist control packets for the stock parser, and emit a separate `rawFrame` event for bypassed heavy packets. A custom `options.Client` subclass is the cleanest current seam; a minimal upstream hook is the maintainable long-term path.

### 3.3 Mineflayer Internals and the Client Contract

- **Initial Belief:** A lightweight EventEmitter plus `write()` can stand in for NMP when injecting an already-connected PLAY client into Mineflayer.
- **Real-World Encounter:** An already-connected PLAY client with `wait_connect=false` does not make `createBot` wait for login or spawn; previously emitted registries, login, health, chunks, and lifecycle events are not replayed. The core audit found 219 literal `bot._client` occurrences across 37 files. All 41 internal plugin modules are eagerly required when `mineflayer/lib/loader.js` is evaluated, even when internal bodies are disabled. Mineflayer core hydrates chat type, dimension type, and biome, but has no `tags` listener.
- **Philosophical Adaptation:** `VirtualNmpClient` must provide a full EventEmitter contract, identity/protocol metadata, outbound routing, channel registration/writes, and state-specific replay. A bare EventEmitter is insufficient. Selective internal plugins can reduce runtime models/listeners but cannot deliver the raw-NMP Tier 1 dependency footprint.

### 3.4 State Recorder and Replay

- **Initial Belief:** A whole-epoch append journal can capture everything and replay it later; or, conversely, latest-raw-only compaction can represent state cheaply.
- **Real-World Encounter:** Whole-epoch retention conflicts with bounded Tier 0 RAM and creates unbounded tails. Latest-raw-only compaction is wrong for relative entity moves, metadata patches, equipment, inventory deltas, and keyed server/UI state. Raw layouts vary by version: `unload_chunk` coordinate order changed at 1.20.2; `update_light` uses VarInt coordinates; entity metadata is patch/merge; NMP equipment parsing can mutate the input Buffer.
- **Philosophical Adaptation:** Use checkpoint + ordered tail. Keep raw configuration/chunk bases and ordered deltas; compact singletons by key; use raw journal, players-only compaction, or compact-all with raw fallback for entities. Unknown mandatory state means incomplete, not success. Replay order is explicit: configuration registries → finish → PLAY login once → respawn/reset → singletons → chunks → player-info → entities → inventory/windows → keyed UI → synthetic pose → health → self metadata/effects → protocol-local adapters → live tail → `COMMIT`.

### 3.5 Worker Bridge and Handoff

- **Initial Belief:** A Worker can attach Mineflayer directly to the existing PLAY stream, or Tier 0 can fully parse everything and the Worker can parse it again.
- **Real-World Encounter:** `createClient({stream})` still writes `set_protocol(nextState:2)` and `login_start`, invalid on an established PLAY session. Full Tier 0 parsing plus Worker parsing doubles heavy work. Worker termination does not guarantee immediate RSS reclamation.
- **Philosophical Adaptation:** Choose integrated **Option A\***: Tier 0 owns the real NMP client, selectively parses controls, and journals raw heavy bodies; the Worker fully parses those bodies once behind `VirtualNmpClient`. Use `S`/`A`/`D` barriers, generation fencing, muted replay, and explicit ownership of control-plane packets. Default to one active bot per dedicated disposable Worker; reject one shared Worker for 50 bots.

### 3.6 Plugin Ecosystem and Hydration Order

- **Initial Belief:** Plugins can be loaded after login/world/spawn as long as the bot object exists.
- **Real-World Encounter:** Plugin audit showed event/registry dependencies, eager internal imports, listener/timer leaks, shared-listener mutation, and module-global state. Late loading cannot restore prior listeners, cached objects, goals, paths, eating promises, timers, HTTP sockets, or module-global state. HawkEye requires dedicated module isolation.
- **Philosophical Adaptation:** Queue required plugins before replay via `options.plugins`, wait for complete `inject_allowed` and dependency assertions, then replay with output muted and physics disabled. Late loading is new-work-only and never a compatibility shortcut. Tier 0 must mirror configured PLAY brand/settings and auto-respawn on real lifecycle events because replay-generated copies are muted.

### 3.7 Tier 1 Modules and API

- **Initial Belief:** Tier 1 can expose a thin wrapper over NMP events and timers.
- **Real-World Encounter:** Scoped cleanup, generation checks, protocol-state checks, and lease checks are required to prevent stale callbacks and writes. Version-specific gaps include missing `set_cursor_item` handling, `tick_end` absence in Mineflayer 4.39.0, and `HashedSlot` CRC32C uncertainty on 1.21.5–26.1.
- **Philosophical Adaptation:** Tier 1 scopes own only their listeners, timers, abort links, waiters, channel references, and memory reservations. Default modules suspend during Tier 2 without a backlog; only declared zero-write observers may coexist read-only. General component-bearing clicks on 1.21.5+ are release-blocked until CRC32C known-answer tests pass.

### 3.8 Proxy, Transport, and Authentication

- **Initial Belief:** NMP’s `proxy:` option, SRV handling, and `proxy-agent` can cover proxying, and NMP’s agent covers authentication.
- **Real-World Encounter:** Stock SRV uses only `addresses[0]` and mutates the handshake host. `proxy-agent@8.0.3` is ESM with named `ProxyAgent` and is an HTTP agent, not a raw NMP tunnel. `socks5:` uses local destination DNS; `socks5h:`/bare `socks:` preserve proxy-side DNS. Microsoft auth managers call global `fetch` without NMP’s `agent`.
- **Philosophical Adaptation:** Build a custom transport coordinator. Preserve `originalServerHost`, implement RFC 2782 ordering, use a custom SOCKS/HTTP CONNECT adapter for raw Minecraft TCP, route game and every auth HTTP request independently, use unique per-account `profilesFolder` values, and fail closed. Never silently fall back to direct TCP.

### 3.9 Prior Art, Testing, and Packaging

- **Initial Belief:** A dual CJS/ESM build or a single-file bundle would maximize compatibility; source inspection alone is enough to claim plugin compatibility.
- **Real-World Encounter:** Worker entry resolution, packed-artifact testing, `execArgv` sanitization, and exact version pins matter. An abandoned `GoogleSites/mineflayer-lite` repository exists. Source inspection cannot prove runtime plugin compatibility or anti-cheat tolerance.
- **Philosophical Adaptation:** Package ESM-only, Node >=22, `tsc` + NodeNext; production uses compiled `new Worker(new URL('./worker-entry.js', import.meta.url))`; tsx/ts-node development uses explicit `.ts` entries and loaders. Test the packed artifact from a fresh consumer. Use L1/L2/L3 tests, golden-buffer tests, version-matrix CI, and real-server L3 gates for claimed deployments. Perform name/trademark checks before publication.

### 3.10 Synthesis and Contradiction Resolution

- **Initial Belief:** The eight reports can be concatenated into a single recommendation without material contradictions.
- **Real-World Encounter:** Cross-report contradictions emerged: selective zero-parse vs. full Tier 0 parsing; whole-epoch journal vs. bounded RAM; late plugin loading vs. pre-replay plugin requirements; Worker “100% RAM reclamation” vs. measured RSS retention; original parsed-retention benchmark vs. default NMP; raw NMP APIs vs. true selective parsing; reduced-Mineflayer “Tier 1.5” vs. raw Tier 1.
- **Philosophical Adaptation:** Resolve every contradiction explicitly in the master synthesis, record the evidence-based decision, and keep unresolved empirical gates as release blockers. The synthesis becomes the project’s intellectual compass rather than a passive summary.

---

## 4. Universal Feature Lifecycle Matrix & Full Specifications

| Feature / Subsystem | Introduced | Current Status | Current Specification | Evolution History & Replacement Rationale |
|---|---|---|---|---|
| Research corpus and citation audit | V1 | ACTIVE | Ten documents: environment, master synthesis, eight domain reports, plus combined dump. 1,619 package citations validated against installed versions, paths, and line ranges before cleanup. | Foundational V1 deliverable. No implementation code. |
| Tier 0 physical NMP session | V1 | ACTIVE | Tier 0 permanently owns the real NMP client, socket, encryption, compression, state transitions, and physical disconnect. Worker never touches the socket. | Established as the central ownership invariant after Option B was rejected. |
| Pre-ProtoDef selective router | V1 | ACTIVE | Intercept at `splitter→deserializer` before compression or `decompressor→deserializer` afterward; decode leading VarInt packet ID; keep `idBytes + payload`; whitelist control packets; emit `rawFrame` for bypassed heavy packets; rebind after every state/compression transition. | Replaced the false assumption that `packetsToParse` or `raw` provides selective parsing. |
| `VirtualNmpClient` | V1 | MODIFIED in V4 (ACTIVE) | Implemented full 219-site worker-side `VirtualNmpClient` with state-switched NMP serializer/deserializer, 32-entry bundle overflow parity, deferred `raw.<name>`/`raw` flush, `mcData.protocol.types`-backed channel codecs, mute watermark, `CHAT_RPC`, and local-only `end()`. | Implemented and verified in V4 (`C01`, `C15`, `G3`) across `1.20.4`, `1.21.4`, and `26.1`. |
| Option A\* Tier 2 bridge | V1 | MODIFIED in V4 (ACTIVE) | Implemented versioned `BridgeEnvelope`, sanitized `WorkerLaunchSpec` (`compiled`/`tsx-dev`/`ts-node-dev`), replay-aware `mineflayer-adapters`, 12-step muted `ReplayDriver`, `WorkerTaskRunner` + `workflowInterpreterV1`, and `worker-entry.ts` with zero parent-side `mineflayer` runtime import. | Implemented and verified in V4 (`G3`, `G4`, `G5`, `C01`–`C15`, `P01`–`P11`). |
| Handoff state machine and barriers | V1 | MODIFIED in V4 (ACTIVE) | Implemented `HandoffManager` (`IDLE_TIER0 ↔ HYDRATING ↔ ACTIVE_TIER2 ↔ DEHYDRATING` + `CRASH_RECOVERY`) with `S`/`A`/`D` barriers, credit/byte backpressure, heartbeat watchdog, synchronous lease revocation before `worker.terminate()`, single-`position_look` movement crash recovery, and `needsInventoryResync` quarantine. | Implemented and verified in V4 (`C02`–`C13`, `I06`–`I12`) wired directly into `LiteBot`. |
| Bounded passive binary state recorder | V1 | ACTIVE | Checkpoint + ordered tail; configuration/base, keyed singletons, chunk bases/deltas/LRU, entity incarnations/components, inventory/window state with global `stateId`, keyed server/UI state, protocol-local/outbound metadata, bounded tail with periodic checkpoints. | Replaced unbounded whole-epoch journal. Rationale: “Use compact checkpoints, bounded live tails, periodic checkpoint advancement, and accepted-output reducers. Unknown mandatory state forces incomplete/quarantine rather than silent truncation.” |
| Plugin hydration queue | V1 | MODIFIED in V4 (ACTIVE) | Implemented pre-replay trusted `PluginLoader` (`KNOWN_PLUGIN_ORDER`, exact semver & SHA-256 integrity, `trustedRoots`, HawkEye `dedicatedIsolate` enforcement, CJS/ESM/dual normalization, `awaitInjectionAndAssertProviders`, and `guardLatePluginLoad`). | Implemented and verified in V4 (`P01`, `P02`, `P06`, `P09`, `I07`) with real `mineflayer-pathfinder@2.4.5`. |
| Tier 1 scoped modules and API | V1 | MODIFIED in V3 (ACTIVE) | Implemented `ScopedClientProxyImpl`, `ScopeManager` (synchronous `onUnmounted`, generation-fenced pause/resume, non-resurrectable timers, hostile-thenable containment), zero-dep JSON/NBT component parsers, Chat/Chest/Respawn/Activity/Interceptor modules, and `LiteBot` facade with zero `mineflayer` import. | Completed V3 implementation (Tasks 13–16, 20) verifying `U01`–`U05`, `U12`–`U13`, `I05`, `I14`, and `G2`. General `1.21.5+` component clicks remain blocked until V5 CRC32C tests pass. |
| Proxy/auth transport coordinator | V1 | MODIFIED in V3 (ACTIVE) | Implemented `proxy-uri.ts`, `srv-planner.ts` (RFC 2782), `raw-tunnel.ts` (`socks@2.8.11` + HTTP CONNECT), `auth-router.ts` (`ProxyAgent` + isolated `profilesFolder` + serialized lock + fail-closed `fetchImpl`), and `ConnectionSupervisor` (watchdog, attempt fencing, `transferTo` intent `3`, bounded teardown). | Completed V3 implementation (Tasks 17–19) verifying `U10`, `U11`, `I15`, and Review Focus #8 with zero direct fallback on proxy failure. |
| Packaging and test architecture | V1 | MODIFIED in V6 (ACTIVE) | Implemented ESM-only Node `>=22` `tsc` + NodeNext package (`v1.0.0`), `scripts/check-package.mjs`, `test/packaging/package-validation.test.ts` (`Pkg P01`–`Pkg P07`), opt-in L3 harnesses (`test/l3/*` with explicit `NOT_PROVISIONED`), `.github/workflows/ci.yml`, `README.md`, `LICENSE`, and `docs/COMPATIBILITY_MATRIX.md` (`G8`, `G9`). | Completed and verified in V6 (`76/76` L1/L2, `4/4` Pkg P01–P07, `2/2` L3 `NOT_PROVISIONED`, reproducible `137`-file tarball). |
| Benchmark harness and artifacts | V1 | ACTIVE | Original A (12 scenarios), default-NMP addendum (3 scenarios), Worker B (5 cycles), validators, summary scripts, raw JSON/CSV/stdout artifacts. | Created to test memory, zero-parse bypass, and Worker hydration/termination. All runnable workloads passed; RSS reclamation failed. |
| Raw whole-epoch journal | V1 | RETIRED in V1 | No longer used. Replaced by bounded checkpoint + ordered tail. | Rationale: “Use compact checkpoints, bounded live tails, periodic checkpoint advancement, and accepted-output reducers. Unknown mandatory state forces incomplete/quarantine rather than silent truncation.” |
| Direct `createClient({stream})` Option B | V1 | RETIRED in V1 | No longer used. Replaced by Option A\*. | Rationale: “Direct Option B is rejected because `createClient({stream})` still writes `set_protocol(nextState:2)` and `login_start`, which are invalid on an established PLAY session.” |
| Late plugin loading as compatibility path | V1 | RETIRED in V1 | No longer used as a compatibility shortcut. Replaced by pre-replay plugin queue; late loading is degraded new-work-only fallback. | Rationale: “Late loading after login/world/spawn is new-work-only: prior listeners, cached objects, goals, paths, eating promises, timers, HTTP sockets, and module-global state are not restored.” |
| 100% immediate RSS reclamation claim | V1 | RETIRED in V1 | No longer claimed. Worker termination is isolate containment; budget retained native/runtime pages. | Rationale: “Rejected as an immediate-RSS guarantee by the measured +64,942,080-byte final delta. Treat Worker termination as isolate containment and budget retained native/runtime pages.” |
| Public `packetsToParse` selective-parse assumption | V1 | RETIRED in V1 | No longer assumed. Replaced by pre-ProtoDef router and minimal upstream hook strategy. | Rationale: “No public switch exists in this snapshot. A custom Client/private composition or minimal upstream patch is required; benchmark instrumentation is not production API evidence.” |
| Stock NMP `proxy:` / SRV + `proxy-agent` raw tunnel | V1 | RETIRED in V1 | No longer used as the transport design. Replaced by custom transport coordinator. | Rationale: “Transport requires a custom coordinator, not a core NMP `proxy:` option.” |
| Shared Worker for 50 bots | V1 | RETIRED in V1 | Rejected for untrusted/buggy plugins. Default is one active bot per dedicated disposable Worker. | Rationale: “One shared Worker for 50 bots is rejected for untrusted/buggy plugins because one loop or crash faults every bot.” |
| Unversioned monkey-patch as long-term API | V1 | RETIRED in V1 | No longer the long-term strategy. Prototype behind pinned custom Client; pursue minimal upstream selectable-deserializer/packetBuffer hook. | Rationale: “Do not ship an unversioned monkey-patch as the long-term API.” |
| Claim of RAM superiority over default NMP | V1 | RETIRED in V1 | No longer claimed. Raw recorder retains bytes default NMP discards; benchmarks do not demonstrate RAM superiority. | Rationale: “The raw recorder does not show a RAM win against default NMP.” |
| Reduced-Mineflayer “Tier 1.5” as replacement for raw Tier 1 | V1 | RETIRED in V1 | Not adopted as a replacement. Selective internal bodies may be useful for API experiments, but eager Mineflayer imports remain. | Rationale: “Selective internal bodies can be useful for API experiments, but eager Mineflayer imports remain. It does not supersede the raw Tier 0/Tier 1 design.” |
| Dual CJS/ESM packaging | V1 | RETIRED in V1 | Not adopted without new evidence. ESM-only Node >=22 is the baseline. | Rationale: “Do not bundle a dual CJS/ESM build without new evidence.” |
| Implicit direct proxy fallback | V1 | RETIRED in V1 | Not allowed. Direct fallback is explicit user policy only. | Rationale: “Never silently fall back from a requested proxy to direct TCP.” |
| General 1.21.5–26.1 component-bearing clicks | V1 | MODIFIED in V5 (PARTIAL — VERIFIED PRIMITIVES + FAIL-CLOSED COMPLEX) | `Crc32cHashedSlotAdapter` (`src/tier1/hashed-slot.ts`) + Tier 2 `window_click` adapter (`src/tier2/mineflayer-adapters.ts`) implement RFC 3720 Castagnoli CRC32C + Mojang `HashOps` tags (`1..19`, little-endian Guava layout, sorted `MAP_ENTRY_ORDER`) for absent cursors (`undefined`), plain stacks, pre-hashed components, and primitive/unit/text components across `1.21.5`, `1.21.11`, and `26.1`. Unmapped complex component codecs remain fail-closed (`MissingHashAdapterError`) until confirmed against a vanilla server JAR in L3. | Implemented in V5 Task 31 honoring the Hard Safety Rule (never guess unverified complex component codecs). |
| 5–15 MB/bot and 50+ bots target | V1 | MODIFIED in V5 (MEASURED LOCAL `C16`) | `scripts/benchmark-50bots.mjs` (`benchmarks/v5-capacity-report.md`) measured 50 simultaneous real `LiteBot` connections on `1.21.4` (`PreProtodefRouter` + `PassiveStateRecorder` + 9 chunks/bot) in `6.64s`: `382.08 MB` total process RSS including in-process loopback server (`~7.64 MB/bot` gross, `heapUsed = 89.06 MB`, `arrayBuffers = 43.84 MB`), cold Worker hydration `744–851 ms`. Live external server & full proxy fleet remain L3 (`G7`). | Measured honestly in V5 Task 30; cold dedicated Workers confirmed fast enough without shared warm pools. |
| Outbound token-bucket rate limiter & pacing | V7 | ACTIVE | `OutboundRateLimiter` (`src/tier0/rate-limiter.ts`) wired into `WriteArbiter.submitApplication` strictly after state/lease fencing with unconditional `RESERVED_PACKETS` Tier 0 liveness bypass; `planSmoothLookPath` & `samplePacedDelayMs` (`src/tier1/pacing.ts`). | Added in V7 (`V2-G01`) to protect fleets from outbound bursts without ever starving keep-alive/tick liveness. |
| Content-addressed `SharedChunkPool` | V7 | ACTIVE | `SharedChunkPool` & `BotSharedChunkView` (`src/recorder/shared-chunk-store.ts`) deduplicate identical `map_chunk` payloads via SHA-256 across clustered bots with refcounting, pinned LRU eviction, and strictly isolated per-bot `orderedDeltas`. | Added in V7 (`V2-G02`); 50-bot benchmark measured 98.0% chunk payload deduplication (`25` unique bases across `1,250` column refs). |
| `.mflite` Flight Recorder & offline replay | V7 | ACTIVE | Bounded ring-buffer `FlightRecorder` (`src/diagnostics/flight-recorder.ts`) with hard byte/entry caps, secret redaction, atomic gzipped SHA-256 `.mflite` dumps, and deterministic `replayFlightIntoVirtualClient` (`src/diagnostics/flight-replay.ts`). | Added in V7 (`V2-G03`) for offline post-mortem debugging of kicks and desyncs. |
| Expanded Tier 1 Native Modules (`ui-state`, `radar`, `merchant`, `anvil`, `sign-book`, `micro-auto`) | V8 | ACTIVE | Zero-Mineflayer Tier 1 modules (`src/tier1/modules/{ui-state,radar,merchant,anvil,sign-book,micro-auto}.ts`); `bot.ui` and `bot.radar` mount read-only by default (live during `ACTIVE_TIER2`); merchant/anvil route clicks through `SlotHashAdapter`; `ScopedClientProxyImpl.resume()` clones listener arrays cleanly before re-binding. | Added in V8 (`V2-G04`), verified across `1.20.4`, `1.21.4`, and `26.1`. |
| Fleet Proxy Pool, AES-256-GCM Token Vault, Auth Pacer & Auto `U9` Transfer | V9 | ACTIVE | `ProxyPoolManager` (`src/transport/proxy-pool.ts`, fail-closed sticky health-scored rotation), `EncryptedTokenVault` (AES-256-GCM) & `GlobalAuthPacer` (`src/transport/{token-vault,auth-pacer}.ts`), and `TransferCoordinator` (`src/transport/transfer-coordinator.ts`) wired into `LiteBot` for mid-Tier-2 automatic intent-3 transfers preserving `TransferCookieStore`. | Added in V9 (`V2-G05`, `U9`). |
| Lock-Free `SharedArrayBuffer` SPSC Ring Bridge (`Option A**`) | V10 | ACTIVE | `SabRingProducer` & `SabRingConsumer` (`src/tier2/sab-ring.ts`) wired as opt-in `transportMode: 'sab-ring'` in `HandoffManager` & `worker-entry.ts` with `outSeq` fence ordering (`fenceSeq < env.seq`), oversize/full `MessagePort` fallback, and crash-safe `close()`. | Added in V10 (`V2-G06`), verified across `1.20.4`, `1.21.4`, `26.1` + crash tests. |
| Pluggable `NativeAccelerator` & Optional Rust `napi-rs` Crate | V10 | ACTIVE | `src/native/accelerator.ts` (pure-JS fallback + `MFLITE_DISABLE_NATIVE=1` + RFC 3720 self-check) wired into `HashedSlot` CRC32C & `SharedChunkPool` SHA-256; optional Rust workspace in `native/` + differential L3 parity test. | Added in V10 (`V2-G07`), keeping zero mandatory native compile deps for core install. |
| L3 Multi-Server Orchestrator, Complex `HashedSlot` Codecs, Plugin Pack & Protocol Drift Guard | V11 | ACTIVE | Offline `scripts/l3-provision.mjs` + `docker-compose.l3.yml` + `kat-capture.ts`; provenance-tagged complex `HashedSlot` codecs (`src/tier1/hashed-slot-codecs.ts`, fail-closed by default); 7-plugin teardown adapters (`src/tier2/plugin-adapters/*`); `scripts/protocol-drift-guard.mjs` (`npm run check:drift`) + `docs/upstream-nmp-patch.diff`. | Added in V11 (`V2-G08`, `V2-G09`). |
| Prometheus/OTel `MetricsRegistry` | V12 | ACTIVE | Zero-dep `MetricsRegistry` (`src/observability/metrics.ts`) with Prometheus 0.0.4 exposition, escaped labels, cumulative histograms, process memory metrics, and OTel `MetricsSink` hook wired into `LiteBot`, `BotPool`, and `ClusterPool`. | Added in V12 (`V2-G10`). |
| Multi-Process `ClusterPool` Sharding & Rolling OS-RSS Recycle | V12 | ACTIVE | `src/cluster/{shard-protocol,shard-host,cluster-pool}.ts` spawning isolated Node shard child processes with IPC routing, rolling OS-RSS shard exit/migration (`recycleShard`), `SIGKILL` crash isolation, and zero-zombie process-tree cleanup. | Added in V12 (`V2-G11`), providing honest OS-level RSS reclamation across process boundaries. |
| `node:sqlite` `SpatialWorldDb` & `SwarmBrain` Spatial Task DAG | V12 | ACTIVE | `src/swarm/{world-db,spatial-partitioner,swarm-brain}.ts` using native Node `node:sqlite` (`WAL`, `busy_timeout`, `BEGIN IMMEDIATE` TTL locks) + work-stealing DAG coordinator with strict `dependsOn` enforcement and failure recovery. | Added in V12 (`V2-G12`), zero native npm compile deps. |
| Authenticated REST/WS/gRPC Daemon, Python SDK, `mflite` CLI/TUI & Live 2D Minimap/Replay UI | V13 | ACTIVE | `proto/mineflayer_lite.proto`, `src/daemon/{auth,ws-hub,grpc-bridge,server}.ts` (fail-closed non-loopback 32+ char Bearer guard, RFC 6455 WS hub), `sdk/python/mineflayer_lite_client/*`, `src/cli/{top-view,index}.ts` (`bin: mflite`), and SHA-256 verified zero-bundler `assets/dashboard/*` (2D minimap + 100x `.mflite` replay scrubber). | Added in V13 (`v2.0.0`, `V2-G13`, `V2-G14`), verified with 111/111 L1/L2, 4/4 Pkg P01–P07, `check:drift`, and 0 parent `mineflayer` runtime imports. |

---

## 5. Comprehensive Version Progression Log














### Version 1 — Foundation & Initial Architecture (`in_progress`)

**Created:** 2026-12-26  
**Status:** `in_progress` — research audit complete; implementation not started.

**Milestones completed in V1:**

1. **Probe installation and environment capture:** installed the pinned dependency graph; recorded host, runtime, package versions, and version whitelists in `research/00-ENV-AND-VERSIONS.md`.
2. **Domain research reports:** produced `01-nmp-pipeline-and-protocol.md`, `02-mineflayer-internals-and-client-contract.md`, `03-state-recorder-and-replay-spec.md`, `04-worker-bridge-and-handoff.md`, `05-plugin-ecosystem-audit.md`, `06-tier1-modules-and-api.md`, `07-proxy-transport-and-benchmarks.md`, and `08-prior-art-testing-and-packaging.md`.
3. **Benchmark A:** original 12/12 scenarios passed; default-NMP addendum 3/3 passed; independent artifact validation passed; original evidence SHA-256 unchanged.
4. **Benchmark B:** 5/5 genuine Mineflayer Worker hydration/termination cycles passed; initial `--expose-gc` preflight failure preserved and excluded; 100% RSS reclamation failed/not demonstrated.
5. **Master synthesis:** resolved cross-report contradictions and locked the evidence-based architecture: Option A\*, bounded recorder, pre-replay plugin queue, dedicated Worker default, fail-closed proxy/auth, exact version pins, and release blockers.
6. **Combined research dump:** generated `research/FULL_RESEARCH_DUMP.md` with exact file headers for all 10 documents; 5,027 content lines; 783,565 bytes; SHA-256 `4644e133912b419b47599b783e1e13b2b556d446659f3f23f0ab765c142955ec`.
7. **Citation audit:** 1,619 package citations validated with 0 invalid before cleanup.
8. **Cleanup:** removed `research/_probe/node_modules/`; retained `package.json`, `package-lock.json`, and all 33 benchmark artifacts/scripts.
9. **Chronicle initialization:** project `mineflayer-lite` initialized in the vault with Version 1 `in_progress`.
10. **Chronicle update:** this dossier, `master_evolution.md`, and `graveyard_of_traps.md` updated from the current session.

**Open gates before Version 1 can be considered complete:**

- Implement the architecture and pass U1–U13 recorder/replay gates, C01–C16 bridge gates, P01–P11 plugin gates, and the five-version L1/L2 matrix plus boundary tests.
- Verify `HashedSlot` CRC32C with version-tagged known-answer vectors before general 1.21.5+ clicks.
- Run live-server L3 tests for claimed deployments, including anti-cheat behavior.
- Run live proxy and Microsoft-account authentication tests.
- Run a production-router Tier 0 benchmark with the real recorder and required control packets at 50+ bots, with repeated long soak cycles and separate RSS/heap/external measurements.
- **Version 1** (2026-12-26): Completed. (Active development advanced to Version 2).

### Version 2 — Foundations, Tier 0 Pre-ProtoDef Core & Bounded Recorder (`completed`)

**Created:** 2026-12-26 | **Completed:** 2026-12-26  
**Deliverables:** ESM NodeNext package scaffold with exact dependency pins; `src/core/*` (types with unified `EpochId = string`, 27-class error taxonomy, exact version capability matrix, bounded VarInt/coord readers, buffer ownership guard, 5-category `MemoryLedger`); `src/tier0/*` (`SchemaIdentity` cache-isolation guard, `PreProtodefRouter`, pinned `LiteNmpClient`, permanent `Tier0ControlPlane`, `WriteArbiter`, singular `Tier0ChatService`); `src/recorder/*` (atomic SHA-256 manifest codec, `MemoryChunkStore` & `AppendOnlyChunkStore`, equipment-clone-safe `EntityRecorder`, `InventoryRecorder`, `PassiveStateRecorder`); offline `egress-guard` and `LoopbackMcServer`.  
**Verification:** `npm run build` exit 0; `npm test` **39/39 PASS** (26 L1 + 13 L2 across `1.20.2`, `1.20.4`, `1.21.1`, `1.21.3`, `1.21.4`, `1.21.11`, `26.1` covering `G0`, `G1`, `I01`–`I04`, `C14`, `U1`–`U2`, `U6`, `U11`, `U14`–`U15`, `U17`, `U06`–`U09`).
- **Version 2** (2026-12-26): Completed. (Active development advanced to Version 3).

### Version 3 — Tier 1 Scoped Modules, Fail-Closed Proxy/SRV/Auth Transport & `LiteBot` (`completed`)

**Created:** 2026-12-26 | **Completed:** 2026-12-26  
**Deliverables:** `src/tier1/*` (`ScopedClientProxyImpl`, `ScopeManager`, standalone JSON/NBT component parsers, `HashedSlotGuard`, Chat/Chest/Respawn/Activity/Interceptor modules), `src/transport/*` (`proxy-uri`, RFC 2782 `srv-planner`, SOCKS/HTTP CONNECT `raw-tunnel`, fail-closed `auth-router`, `ConnectionSupervisor` with transfer intent `3`), `src/bot/lite-bot.ts`, fake loopback SOCKS5/HTTP proxies (`test/helpers/fake-proxies.ts`).  
**Verification:** `npm run build` exit 0; `npm test` **53/53 PASS** (39 V2 + 14 V3 tests covering `G2`, `I05`, `I14`, `I15`, `U01`–`U05`, `U10`–`U13`, Review Focus #7 & #8).
- **Version 3** (2026-12-26): Completed. (Active development advanced to Version 4).

### Version 4 — Option A\* Tier 2 Worker Bridge, Zero-Desync Handoff & Plugin Hydration (`completed`)

**Created:** 2026-12-26 | **Completed:** 2026-12-26  
**Deliverables:** `src/tier2/*` (`protocol.ts`, `launch-spec.ts`, `virtual-nmp-client.ts`, `mineflayer-adapters.ts`, `replay-driver.ts`, `plugin-loader.ts`, `task-runner.ts`, `worker-entry.ts`, `handoff-manager.ts`), parent-safe `src/tasks.ts`, early pre-CONFIGURATION recorder attachment via `ConnectionSupervisor.onClientCreated`, and `LiteBot.hydrate()`/`dehydrate()` wiring.  
**Verification:** `npm run build` exit 0; `npm test` **67/67 PASS** (53 V2+V3 + 14 V4 tests covering `G3`, `G4`, `G5`, `C01`–`C15`, `I06`–`I13`, `P01`–`P11` including real `mineflayer-pathfinder@2.4.5` A\* around recorded walls and crash/watchdog containment across `1.20.4`, `1.21.4`, `26.1`).
- **Version 4** (2026-12-26): Completed. (Active development advanced to Version 5).

### Version 5 — `BotPool`, 50-Bot Capacity Proof (`C16`) & Release-Blocker Unlocks (`completed`)

**Created:** 2026-12-26 | **Completed:** 2026-12-26  
**Deliverables:** `src/bot/bot-pool.ts` (`BotPoolImpl` with `maxConcurrentWorkers`, FIFO/priority scheduler, backpressure, cancellation phases, idle TTL dehydration); `src/tier1/hashed-slot.ts` (`crc32cSignedInt32`, `hashOpsCrc32c`, `Crc32cHashedSlotAdapter`) & Tier 2 `window_click` adapter; `compact-all` entity reducer unlocked + folded replay (`U5`); signed-chat continuation (`U13`/`U16`); `docs/upstream-nmp-hook-rfc.md`; `scripts/benchmark-50bots.mjs` & `benchmarks/v5-capacity-report.md` (`C16`).  
**Verification:** `node scripts/benchmark-50bots.mjs` (`N=50` on `1.21.4`, `382.08 MB` total RSS incl. server, `744–851 ms` cold hydrate); `npm run build` exit 0; `npm test` **76/76 PASS** (67 V2–V4 + 9 V5 tests covering `G6`, `I16`, `I17`, `U5`, `U13`/`U16`, CRC32C `HashedSlot`).
- **Version 5** (2026-12-26): Completed. (Active development advanced to Version 6).

### Version 6 (`v1.0.0`) — L3 Harnesses, Packaging (`Pkg P01`–`P07`), CI & Honest Release (`completed`)

**Created:** 2026-12-26 | **Completed:** 2026-12-27  
**Deliverables:** Opt-in L3 real-server & live proxy/Microsoft-auth harnesses (`test/l3/*` with explicit `NOT_PROVISIONED`); `scripts/check-package.mjs` & `test/packaging/package-validation.test.ts` (`Pkg P01`–`Pkg P07` incl. fresh consumer MC `26.1` tarball smoke & NodeNext TS type check); `.github/workflows/ci.yml`; `README.md`, `LICENSE`, `docs/COMPATIBILITY_MATRIX.md` (`G9` honest claim audit); `mineflayer-lite@1.0.0`.  
**Verification:** `npm run check:package` + `npm run test:l3` exit 0 (`76/76` L1/L2 PASS, `4/4` Pkg P01–P07 PASS, reproducible `137`-file tarball SHA-256 `68a6928727c74152486ffd6bccbafac82c20d9f4bbe5724eddfcc7173244163b`, `2/2` L3 explicit `NOT_PROVISIONED`, `39/39` parent `dist/` files verified zero runtime `mineflayer`/`prismarine-chat` import, `0` secrets).
- **Version 3** (2026-12-26): Completed. (Active development advanced to Version 4).
- **Version 4** (2026-12-26): Completed. (Active development advanced to Version 5).
- **Version 5** (2026-12-26): Completed. (Active development advanced to Version 6).
- **Version 6** (2026-12-26): Completed. (Active development advanced to Version 7).

### Version 7 (`v1.1.0`) — Tier 0 Safety Guardrails, Shared Chunks & `.mflite` Flight Recorder (`completed`)

**Created:** 2026-12-26 | **Completed:** 2026-12-27  
**Deliverables:** `src/tier0/rate-limiter.ts` (`OutboundRateLimiter`, liveness-exempt), `src/tier1/pacing.ts`, `src/recorder/shared-chunk-store.ts` (`SharedChunkPool` with SHA-256 dedup & isolated per-bot deltas), `src/diagnostics/{flight-recorder,flight-replay}.ts` (`.mflite` bounded ring dumps + offline replay), `scripts/benchmark-shared-chunks.mjs`, `benchmarks/v7-shared-chunk-report.md`.  
**Verification:** `npm run build && npm run typecheck && npm test` **81/81 PASS** (76 `v1.0.0` + 5 V7 L1/L2 tests covering `V2-G01`–`V2-G03`); 50-bot benchmark achieved 98.0% chunk deduplication (`25` unique bases across `1,250` column refs).

### Version 8 (`v1.2.0`) — Expanded Tier 1 Native Protocol Modules (`completed`)

**Created:** 2026-12-27 | **Completed:** 2026-12-27  
**Deliverables:** `src/tier1/modules/{ui-state,radar,merchant,anvil,sign-book,micro-auto}.ts`, read-only `bot.ui` & `bot.radar` wired into `LiteBot`, lightweight UI/entity control whitelist entries in `PreProtodefRouter`, and `ScopedClientProxyImpl.resume()` listener array snapshot fix.  
**Verification:** `npm run build && npm run typecheck && npm test` **90/90 PASS, 0 FAIL, 0 SKIPPED** (81 V7 + 9 V8 L1/L2 tests covering `V2-G04` across `1.20.4`, `1.21.4`, and `26.1`).

### Version 9 (`v1.3.0`) — Fleet Proxy Pool, Encrypted Auth Vault & Automatic `transfer` (`U9`) (`completed`)

**Created:** 2026-12-27 | **Completed:** 2026-12-27  
**Deliverables:** `src/transport/{proxy-pool,token-vault,auth-pacer,transfer-coordinator}.ts`, `AuthRouter`/`ConnectionSupervisor`/`LiteBotImpl` integration (`proxyPool` rotation, `autoTransfer`, `bot.transferTo()`), `InventoryRecorder.reset()`, `PassiveStateRecorder.resetForTransfer()`.  
**Verification:** `npm run build && npm run typecheck && npm test` **94/94 PASS, 0 FAIL, 0 SKIPPED** (90 V8 + 4 V9 L1/L2 tests covering `V2-G05` & `U9`).

### Version 10 (`v1.4.0`) — Lock-Free SAB Ring Bridge (`Option A**`) & Native Accelerator (`completed`)

**Created:** 2026-12-27 | **Completed:** 2026-12-27  
**Deliverables:** `src/tier2/sab-ring.ts` (`SabRingProducer`/`SabRingConsumer` with `outSeq` fence ordering), opt-in `transportMode: 'sab-ring'` in `HandoffManager` & `worker-entry.ts`, `src/native/accelerator.ts` + optional Rust `napi-rs` crate (`native/`), `test/l3/native-rust-parity.test.ts`, `scripts/benchmark-sab-bridge.mjs`, `benchmarks/v10-sab-bridge-report.md`.  
**Verification:** `npm run build && npm run typecheck && npm test` **100/100 PASS**, `npm run test:l3` **3/3 PASS** (`NOT_PROVISIONED` explicit), and SAB bridge benchmark generated (`p50 1020.8 ms`, negative heap/external delta vs `message-port`).

### Version 11 (`v1.5.0`) — L3 Orchestrator, Complex `HashedSlot` Codecs, Ecosystem Plugin Pack & Protocol Drift Guard (`completed`)

**Created:** 2026-12-27 | **Completed:** 2026-12-27  
**Deliverables:** `scripts/l3-provision.mjs`, `test/l3/{docker-compose.l3.yml,kat-capture.ts,server-runner.ts}`, `src/tier1/hashed-slot-codecs.ts`, `src/tier2/plugin-adapters/*`, `scripts/protocol-drift-guard.mjs` (`npm run check:drift`), `docs/upstream-nmp-patch.diff`.  
**Verification:** `npm run check:drift` **PASS** across 12 MC versions; `npm test` **103/103 PASS**; `npm run test:l3` **3/3 PASS** (`NOT_PROVISIONED` explicit).

### Version 12 (`v1.6.0`) — Multi-Process `ClusterPool`, Metrics, `node:sqlite` `WorldDB` & `SwarmBrain` (`completed`)

**Created:** 2026-12-27 | **Completed:** 2026-12-27  
**Deliverables:** `src/observability/metrics.ts`, `src/cluster/{shard-protocol,shard-host,cluster-pool}.ts`, `src/swarm/{world-db,spatial-partitioner,swarm-brain}.ts`.  
**Verification:** `npm run build && npm run typecheck && npm test` **107/107 PASS, 0 FAIL, 0 SKIPPED** (103 V11 + 4 V12 L1/L2 tests covering `V2-G10`, `V2-G11`, `V2-G12`).

### Version 13 (`v2.0.0`) — Authenticated Daemon, Python SDK, `mflite` CLI/TUI, 2D Minimap & Visual Replay UI (`completed`)

**Created:** 2026-12-27 | **Completed:** 2026-12-27  
**Deliverables:** `proto/mineflayer_lite.proto`, `src/daemon/{auth,ws-hub,grpc-bridge,server}.ts`, `sdk/python/mineflayer_lite_client/*`, `src/cli/{top-view,index}.ts`, `assets/dashboard/{index.html,styles.css,app.js}`, `v2.0.0` packaging (`Pkg P01`–`P07`), CI drift guard, and honest `G9` docs.  
**Verification:** `npm run check:package` + `npm run check:drift` + `npm run test:l3` exit `0` (**111/111** L1/L2 PASS, **4/4** Pkg P01–P07 PASS incl. automated zero-parent-`mineflayer`-import scan & `242`-file reproducible tarball SHA-256 `94084894b78f3a670593a906723f24584468e2c5adeb6228271b0461608a9d47`, **12/12** MC versions drift-clean, **3/3** L3 explicit `NOT_PROVISIONED`, `0` secrets across `247` files).
- **Version 7** (2026-12-26): Completed. (Active development advanced to Version 8).
- **Version 8** (2026-12-26): Completed. (Active development advanced to Version 9).
- **Version 9** (2026-12-26): Completed. (Active development advanced to Version 10).
- **Version 10** (2026-12-26): Completed. (Active development advanced to Version 11).
- **Version 11** (2026-12-26): Completed. (Active development advanced to Version 12).
- **Version 12** (2026-12-26): Completed. (Active development advanced to Version 13).
- **Version 13** (2026-12-26): Completed. (Active development advanced to Version 14).

---

## 6. Discoveries & Research Catalog

**Formal discovery entries in `state.json`:** 0. The following are validated research assets and empirical findings from Version 1; they are indexed here for future promotion via `/chronicle:discover` if desired.

| Research Asset / Finding | Date | Primary Asset Location | Breakthrough Edge & Summary |
|---|---|---|---|
| Environment and version ground truth | 2026-12-12 | `research/00-ENV-AND-VERSIONS.md` | Pins Node `v24.22.3`, npm `11.16.0`, Windows host, direct/transitive package versions, and NMP/Mineflayer version whitelists. |
| NMP pipeline and zero-parse feasibility | 2026-12-12 | `research/01-nmp-pipeline-and-protocol.md` | Proves `packetsToParse` is ignored by `createDeserializer`; specifies pre-ProtoDef router, control whitelist, six-version compliance matrices, chunk batch/tick-end/cookie/resource-pack/transfer rules, and shared-memory mechanics. |
| Mineflayer internals and client contract | 2026-12-12 | `research/02-mineflayer-internals-and-client-contract.md` | Documents `createBot` lifecycle, already-PLAY injected client behavior, registry/config handling, 219 `bot._client` occurrences, 41 internal plugins, and the `VirtualNmpClient` checklist. |
| State recorder and replay specification | 2026-12-12 | `research/03-state-recorder-and-replay-spec.md` | 41 plugin audits, 164 mapped packets, raw chunk/entity layouts, bounded compaction, inventory `stateId` reconciliation, transfer resets, deterministic replay ordering, and U1–U13 gates. |
| Worker bridge and handoff | 2026-12-12 | `research/04-worker-bridge-and-handoff.md` | Formal Option A\* state machine/invariants, FIFO barriers, ownership matrix, crash recovery, dehydration, and topology comparison. |
| Plugin ecosystem audit | 2026-12-12 | `research/05-plugin-ecosystem-audit.md` | Installed pathfinder plus seven pinned plugins; bootstrap requirements, timers/leaks, cross-thread DX, AbortSignal probe, and plugin-order specification. |
| Tier 1 modules and API | 2026-12-12 | `research/06-tier1-modules-and-api.md` | `ScopedClientProxy`, chat/GUI/respawn/anti-AFK modules, `LiteBot`/`BotPool` API, lifecycle contract, version risk matrix, and `HashedSlot` blocker. |
| Proxy, transport, and benchmarks | 2026-12-12 | `research/07-proxy-transport-and-benchmarks.md` | Proxy findings, exact benchmark tables, PASS/FAIL/BLOCKED matrix, and parsed-default addendum. |
| Prior art, testing, and packaging | 2026-12-12 | `research/08-prior-art-testing-and-packaging.md` | Commit-pinned prior art, L1/L2/L3 test architecture, CI matrix, packaging/worker analysis, and name-collision note. |
| Master technical synthesis | 2026-12-26 | `research/00-MASTER-SYNTHESIS.md` | Environment, exact benchmark tables, verified mechanisms, critical landmines, resolved contradictions, six architectural decisions, and release-blocking gates. |
| Combined research dump | 2026-12-26 | `research/FULL_RESEARCH_DUMP.md` | All 10 documents concatenated with `=== FILE: ... ===` headers; 5,027 content lines; 783,565 bytes; SHA-256 `4644e133912b419b47599b783e1e13b2b556d446659f3f23f0ab765c142955ec`. |
| Benchmark A — original | 2026-12-12 | `research/benchmarks/benchmark-a-results.json` | PASS 12/12 scenarios; 108 clients; 5,292 verified chunks; 36 zero-parse clients; 1,764 verified bypasses. |
| Benchmark A — default-NMP addendum | 2026-12-12 | `research/benchmarks/benchmark-a-parsed-default-results.json` | PASS 3/3 scenarios; 36 clients; 1,764 verified chunks; zero parsed/raw retention after validation; original evidence unchanged. |
| Benchmark B — Worker hydration/termination | 2026-12-12 | `research/benchmarks/benchmark-b-results.json` | PASS 5/5 hydration cycles; 49 columns + inventory each; server 5 joins/5 disconnects/0 errors; FAIL/not demonstrated 100% RSS reclamation (+64,942,080 bytes final delta). |
| Benchmark B preflight failure | 2026-12-12 | `research/benchmarks/benchmark-b-preflight-invalid-execargv.json` | Preserved `ERR_WORKER_INVALID_EXEC_ARGV` from inherited `--expose-gc`; corrected run excluded it. |
| Citation audit | 2026-12-26 | `research/00-MASTER-SYNTHESIS.md` and domain reports | 1,619 package citations resolved to installed versions, paths, and line ranges; 0 invalid before cleanup. |
| Reproducible benchmark harness | 2026-12-12 | `research/benchmarks/*.mjs` | 12 scripts retained: common utilities, local server, scenario runners, summarizers, validators, and proxy API probe. |
| Probe manifests | 2026-12-12 | `research/_probe/package.json`, `research/_probe/package-lock.json` | Exact dependency graph retained after `node_modules` cleanup. |
