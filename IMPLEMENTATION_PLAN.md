# `mineflayer-lite` Master Implementation Plan (Chronicle V1 → V6 / `v1.0.0`)

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Every task must respect `.chronicle/projects/mineflayer-lite/graveyard_of_traps.md` and `master_evolution.md` invariants.

**Goal:** Build and ship `mineflayer-lite` `v1.0.0` — a source-verified, 3-tier lazy-hydration Minecraft Java Edition bot framework in TypeScript/ESM (Node `>=22`) where Tier 0 permanently owns the physical NMP connection via a pre-ProtoDef selective router and bounded binary state recorder, Tier 1 provides leak-proof scoped raw protocol modules + fail-closed proxy/auth transport, and Tier 2 hydrates full Mineflayer + unmodified third-party plugins inside disposable `worker_threads` isolates via an Option A\* `VirtualNmpClient` bridge.

**Architecture:** Integrated **Option A\*** over a pinned dependency stack (`mineflayer@4.39.0`, `minecraft-protocol@1.68.0`, `minecraft-data@3.119.0`). Tier 0 never hands the physical socket to a Worker; it intercepts post-decompression frames before ProtoDef to parse a small control whitelist while recording heavy raw bodies into a bounded checkpoint + ordered tail store. Tier 1 modules run behind a lease-fenced `ScopedClientProxy`, and Tier 2 Workers run Mineflayer with pre-queued plugins behind a generation-fenced `VirtualNmpClient` coordinated by atomic `S`/`A`/`D` barriers, credit backpressure, and fail-closed crash recovery.

**Tech Stack:** TypeScript (`tsc` + `NodeNext`, strict, ESM-only, no bundler), Node.js `>=22` (`worker_threads`, `MessageChannel`, `node:test`, `node:dns`, `node:net`, `node:tls`, `node:crypto`), exact pinned `minecraft-protocol@1.68.0`, `mineflayer@4.39.0`, `minecraft-data@3.119.0`, `prismarine-world@3.7.0`, `prismarine-chunk@1.41.0`, `prismarine-registry@1.12.0`, `prismarine-chat@1.13.0`, `mineflayer-pathfinder@2.4.5`, `socks@2.8.11`, `proxy-agent@8.0.3`.

**Specs & Chronicle Authority (Executors MUST read alongside each task):**
- Master synthesis: `research/00-MASTER-SYNTHESIS.md`
- Environment & exact pins: `research/00-ENV-AND-VERSIONS.md`
- Tier 0 NMP pipeline & protocol matrix: `research/01-nmp-pipeline-and-protocol.md`
- Mineflayer internals & `bot._client` contract: `research/02-mineflayer-internals-and-client-contract.md`
- State recorder & deterministic replay spec: `research/03-state-recorder-and-replay-spec.md`
- Worker bridge, Option A\* state machine & handoff: `research/04-worker-bridge-and-handoff.md`
- Plugin ecosystem audit & cross-thread DX: `research/05-plugin-ecosystem-audit.md`
- Tier 1 scoped modules, `LiteBot` & `BotPool` API: `research/06-tier1-modules-and-api.md`
- Proxy/SRV/Auth transport & benchmark methodology: `research/07-proxy-transport-and-benchmarks.md`
- Prior art, L1/L2/L3 tests, CI & packaging: `research/08-prior-art-testing-and-packaging.md`
- Living axioms & failure traps: `.chronicle/projects/mineflayer-lite/master_evolution.md`, `.chronicle/projects/mineflayer-lite/graveyard_of_traps.md`, `.chronicle/projects/mineflayer-lite/versions/v1.md`

---

## Locked Architectural Defaults (Pending Final Sign-Off Before Task 1)

These six defaults come directly from `research/00-MASTER-SYNTHESIS.md` §5.2. Override any of them before starting V2 if desired:

1. **NMP Integration:** Prototype and ship V2–V5 behind a pinned `LiteNmpClient extends Client` subclass (`options.Client`) + conformance suite; pursue a minimal upstream `minecraft-protocol` selectable-deserializer / `packetBuffer` hook in V5. Never ship an unversioned monkey-patch.
2. **Recorder Compaction Mode:** Start V2–V4 with raw configuration/chunk bases + ordered deltas + `players-only` entity compaction; enable `compact-all` only in V5 after golden equivalence (`U5`) passes, with automatic raw fallback on mismatch.
3. **Worker Topology:** Default to cold dedicated one-active-bot-per-Worker with bounded activation concurrency (`maxConcurrentWorkers: 2`, `maxConcurrentHydrations: 2`). Evaluate a small preloaded pool only in V5 after real 50-bot measurements. Never colocate 50 untrusted/buggy-plugin bots in one shared Worker.
4. **Target Minecraft Versions:** Release gate covers the 5 primary versions (**`1.20.4`**, **`1.21.1`**, **`1.21.4`**, **`1.21.11`**, **`26.1`**) plus 2 protocol-boundary versions (**`1.20.2`**, **`1.21.3`**) and schema cutoffs (**`1.20.5`**, **`1.21.5`**, **`1.21.6`**, **`1.21.9`**). General component-bearing `window_click` on `1.21.5–26.1` stays disabled (observation/close-only) until V5 Task 31 proves `HashedSlot` CRC32C known-answer vectors.
5. **Transport & Auth Policy:** Custom fail-closed transport coordinator. Prefer `socks5h:` / proxy-side DNS; preserve `originalServerHost` separately from SRV/proxy destination; route every Live/Xbox/Java Microsoft auth HTTP request independently through the proxy; unique per-account `profilesFolder` + serialized cache lock. Direct TCP fallback is explicit user policy only, never automatic recovery.
6. **Packaging & Naming:** ESM-only, Node `>=22`, `tsc` + `NodeNext`, exact protocol pins, optional peer pins for third-party plugins, no bundler, no dual CJS/ESM build. Verify npm/trademark availability before publishing (`GoogleSites/mineflayer-lite` abandoned repo exists).

---

## Global Constraints

Every single task in V2–V6 implicitly inherits these non-negotiable constraints:

1. **Node & Module Format:** Node `>=22` (audited on `v24.22.3`); `"type": "module"`; `tsc` with `"module": "NodeNext"`, `"moduleResolution": "NodeNext"`, `"target": "ES2022"`, `"strict": true`, `"verbatimModuleSyntax": true`, `"isolatedModules": true`, `"skipLibCheck": false`; zero TypeScript `paths` aliases; relative imports always end in `.js`.
2. **Exact Dependency Pins:** `mineflayer`=`4.39.0`, `minecraft-protocol`=`1.68.0`, `minecraft-data`=`3.119.0`, `prismarine-world`=`3.7.0`, `prismarine-chunk`=`1.41.0`, `prismarine-registry`=`1.12.0`, `prismarine-chat`=`1.13.0`, `mineflayer-pathfinder`=`2.4.5`, `socks`=`2.8.11`, `proxy-agent`=`8.0.3` (named `import { ProxyAgent } from 'proxy-agent'`, never CJS default constructor).
3. **Single Physical Owner:** Tier 0 permanently owns the physical NMP socket, encryption, compression, keepalive, teleport confirm, `tick_end`, `chunk_batch_received`, `pong`, `player_loaded`, LOGIN/CONFIGURATION ACKs, resource-pack policy, chat signing/last-seen chain, and physical `end`. Workers and Tier 1 scopes NEVER call physical `client.end`.
4. **Generation Fencing:** Every bridge envelope and write disposition carries `(epoch, generation, seq, state)`. Stale-generation or wrong-protocol-state writes are rejected with typed dispositions.
5. **Muted Replay & No Duplicate Remote Effects:** Replay runs with `physicsEnabled: false` and every outbound write/channel/chat muted until atomic `COMMIT`. Accepted remote effects are NEVER replayed after crashes or rehydration; uncertain state enters explicit quarantine.
6. **Zero Silent Truncation / Fallback / Leaks:** Unknown mandatory state or required-chunk eviction sets completeness `false` and blocks exact hydration. Proxy/auth failure fails closed. Owned listeners/timers/ports/workers/reservations must return strictly to baseline on cleanup.
7. **Zero Hard-Coded Packet IDs:** All inbound/outbound packet IDs resolve dynamically from loaded `minecraft-data` for the active `state` and `version`. Never hard-code numeric IDs or assume fixed pre-1.20.2 coordinate layouts.
8. **Buffer Ownership Safety:** Never transfer pooled (`Buffer.allocUnsafe`), offset (`byteOffset !== 0`), or journal-aliased `ArrayBuffer`s. Transfer only uniquely owned exact `ArrayBuffer`s; copy all other views.
9. **Worker `execArgv` & `AbortSignal` Safety:** Never inherit `--expose-gc`, `NODE_OPTIONS`, or parent preload scripts into Workers. Never send `AbortSignal` or functions over `MessagePort`/`workerData`; use serializable cancel envelopes + worker-local `AbortController`.
10. **Honest Evidence & Egress Guard:** L1 and L2 tests run with zero external Internet, zero real accounts, and an active non-loopback network egress guard. Never claim 100% plugin compatibility, 100% immediate Worker RSS reclamation, RAM superiority over default NMP, anti-cheat bypass, or 50-bot capacity without passing the owning empirical gate.

---

## Review Focus (High-Probability Edge Cases Pinned to Owning Tasks)

These 8 failure modes are implied by the research corpus and most likely to cause silent production bugs if left untested. Each line is pinned to a mandatory test in its owning task:

1. **Buffer mutation during `entity_equipment` parsing (`minecraft-protocol@1.68.0:src/datatypes/minecraft.js:L152-L169`):** NMP clears continuation bits in-place on the input `Buffer`, silently corrupting any raw journal view sharing that backing buffer. -> **Pinned to Task 10 (`EntityRecorder` pre-parse clone test, Gate `U1`/`U08`).**
2. **`chunk_batch_finished` with `batchSize === 0` and `elapsed === 0` (`0/0 → NaN`):** Permanently poisons `weightedAverage` to `NaN` and serializes IEEE `7fc00000` (`NaN`) as `chunksPerTick` on every future batch. -> **Pinned to Task 6 (`ControlPlane` chunk-batch singularity test, Gate `I03`).**
3. **1.20.2 `unload_chunk` coordinate flip (`X/Z` → `Z/X`) and `update_light` VarInt coords:** Reading two `Int32BE` values in `(x, z)` order evicts the transposed chunk on 1.20.2+ and corrupts light coordinates on every version. -> **Pinned to Task 3 & Task 9 (`varint`/coord golden fixtures across 1.20.2..26.1, Gate `U1`).**
4. **Mid-hydration `PLAY → CONFIGURATION → PLAY` reconfiguration during snapshot/tail transfer:** A Worker write serialized in PLAY that arrives after Tier 0 transitioned to CONFIGURATION—or a Worker parser that fails to switch serializers on the exact `STATE` record—causes protocol desync or server kick. -> **Pinned to Task 27 & Task 28 (`C05` & `I04` reconfiguration-during-hydration/crash tests).**
5. **NMP `customPackets` cache-key collision (`state;direction;version;compiled` omits `customPackets`):** A second client with different custom packet overlays silently reuses the first client's compiled protocol. -> **Pinned to Task 5 (`SchemaIdentity` cache isolation test).**
6. **Mineflayer `1.20.3+` `denyResourcePack()` double-write bug & `1.21.3+` missing `set_cursor_item` listener:** Copying Mineflayer's denial sends an invalid second packet lacking `uuid`; omitting a cursor adapter drops cursor updates silently on 1.21.3–26.1. -> **Pinned to Task 6 (single UUID denial test) & Task 23 (`VirtualNmpClient` cursor adapter test, Gate `U6`).**
7. **Hostile listener unmounting a sibling listener mid-`emit` + `AbortSignal` across `MessagePort`:** Node iterates a copied listener array during `emit`, invoking an already-unmounted sibling unless gated by active generation; passing `AbortSignal` over `MessagePort` turns it into a dead plain object. -> **Pinned to Task 13 (`U02` unmount-during-emit test) & Task 26 (`P10` serializable cancel + worker-local `AbortController` test).**
8. **Silent direct TCP / global-`fetch` Microsoft auth leak when proxy fails or is configured:** `prismarine-auth@3.1.1` calls global `fetch` without NMP's `agent`, and stock `tcp_dns` falls back directly and mutates `serverHost`. -> **Pinned to Task 17, Task 18 & Task 19 (`U10`, `U11`, `I15` fail-closed proxy & auth-dispatcher tests with egress guard).**

---

## Graveyard of Traps Quick-Guard (Forbidden Patterns)

Executors must reject any design drift toward these 12 highest-risk retired ideas from `.chronicle/projects/mineflayer-lite/graveyard_of_traps.md`:

| Forbidden Anti-Pattern | Permanent Counter-Rule |
|---|---|
| Direct `createClient({ stream })` (Option B) | Use Option A\* (`VirtualNmpClient` + Tier 0 permanent physical owner). |
| Using `packetsToParse` or `raw` for selective parsing | Intercept before ProtoDef (`splitter`/`decompressor` → `PreProtodefRouter`). |
| Unbounded whole-epoch journal | Use checkpoint + bounded live tail + explicit overflow/incomplete/quarantine. |
| Latest-raw-only entity compaction | Use incarnation + folded pose + keyed components; start `players-only`/raw. |
| Late plugin loading as compatibility shortcut | Queue required plugins in `options.plugins` before muted replay after `inject_allowed`. |
| Promising 100% immediate Worker RSS reclamation | Treat `worker.terminate()` as containment; budget retained native/runtime pages. |
| One shared Worker for 50 bots | Default 1 active bot per dedicated disposable Worker (`maxConcurrentWorkers: 2`). |
| Stock NMP SRV / `proxy-agent` raw tunnel / silent direct fallback | Custom RFC 2782 SRV + custom SOCKS/CONNECT tunnel + independent auth dispatcher; fail closed. |
| Inheriting `--expose-gc` / `NODE_OPTIONS` in Workers | Explicit sanitized `execArgv` & `env` allowlists via `WorkerLaunchSpec`. |
| Assuming Mineflayer `4.39.0` handles `tick_end`, `set_cursor_item`, or `HashedSlot` | Tier 0 owns `tick_end`; add cursor adapter; gate 1.21.5+ component clicks on CRC32C KATs. |
| Dual CJS/ESM build or single-file bundle | Ship ESM-only, `tsc` + `NodeNext`, external deps, compiled `dist/tier2/worker-entry.js`. |
| Transferring pooled/offset/aliased `ArrayBuffer`s | Verify exclusive ownership via `buffer-ownership.ts`; copy otherwise. |

---

## Complete Repository File Structure

```text
E:\mineflayer\mineflayer-lite\
├── package.json                                # ESM, Node >=22, exact pins, exports (., ./tasks, ./worker-entry)
├── tsconfig.json                               # ES2022, NodeNext, strict, declaration, inlineSources
├── tsconfig.test.json                          # Test type-check config (noEmit)
├── LICENSE                                     # MIT (confirm before V6 publish)
├── README.md                                   # Honest architecture, exact support matrix, examples (V6)
├── IMPLEMENTATION_PLAN.md                      # This master plan
├── .github/workflows/ci.yml                    # Full offline CI matrix (V6)
├── scripts/
│   ├── copy-assets.mjs                         # Explicit allowlist asset copy into dist/assets
│   └── check-package.mjs                       # Packed tarball fresh-consumer smoke script
├── assets/
│   └── manifest.json                           # Runtime asset allowlist + SHA-256 metadata
├── src/
│   ├── index.ts                                # Public ESM barrel (BotPool, LiteBot, Tier 1, errors, types)
│   ├── tasks.ts                                # Parent-safe ./tasks entry (moduleRef, InlineStep DSL, types only)
│   ├── core/
│   │   ├── types.ts                            # Shared domain types, Seq, Phase, MemoryCost, WriteReceipt, WireData
│   │   ├── errors.ts                           # Full OperationalError / ScopeError / HydrationError hierarchy
│   │   ├── version-matrix.ts                   # Exact pinned versions, schema aliases & protocol feature cutoffs
│   │   ├── varint.ts                           # Bounded VarInt codec + versioned chunk/light/entity raw coord readers
│   │   ├── buffer-ownership.ts                 # Exclusive ArrayBuffer check, safe slice copy & transfer prep
│   │   └── memory-accounting.ts                # 5-category exclusive MemoryLedger + idempotent MemoryReservation
│   ├── tier0/
│   │   ├── schema-cache.ts                     # SchemaIdentity + customPackets cache-key isolation guard
│   │   ├── pre-protodef-router.ts              # State-aware VarInt ID router before FullPacketParser
│   │   ├── lite-nmp-client.ts                  # Custom NMP Client subclass rebinding router across state/compression
│   │   ├── control-plane.ts                    # Permanent Tier 0 protocol kernel (keepalive/pos/batch/tick/config/etc.)
│   │   ├── chat-service.ts                     # Singular Tier 0 chat signing, last-seen ring, 1.21.5+ checksum & ACK
│   │   └── write-arbiter.ts                    # Single physical writer, reserved filter R, lease fence, Jout ordinal o
│   ├── recorder/
│   │   ├── types.ts                            # Report 03 ReplaySnapshot / ReplayManifest / store interfaces
│   │   ├── manifest-codec.ts                   # Atomic JSON + SHA-256 binary blob persistence (BigInt/NBT/Bytes safe)
│   │   ├── chunk-store.ts                      # MemoryChunkStore & AppendOnlyChunkStore with LRU + worldComplete
│   │   ├── entity-store.ts                     # EntityRecorder (none / raw-journal / players-only / V5 compact-all)
│   │   ├── inventory-store.ts                  # InventoryRecorder (stateId, cursor, 1.21.3+ player inv, predictions)
│   │   └── state-recorder.ts                   # PassiveStateRecorder (checkpoint + bounded live tail + reset markers)
│   ├── tier1/
│   │   ├── scoped-client-proxy.ts              # ScopedClientProxyImpl & ScopeManager (leak-proof listeners/timers/lease)
│   │   ├── component-parser.ts                 # Standalone bounded JSON + anonymous-NBT ComponentParser
│   │   ├── hashed-slot.ts                      # SlotHashAdapter seam (stub -> V5 CRC32C verified implementation)
│   │   └── modules/
│   │       ├── chat.ts                         # Raw chat & command module (delegate / unsigned-raw / disabled)
│   │       ├── chest.ts                        # Generic 9x1..9x6 chest GUI module (open/items/click/cursor/close)
│   │       ├── respawn.ts                      # Edge-triggered single-flight auto-respawn module
│   │       ├── activity.ts                     # Disabled-by-default look / arm / micro-sneak module
│   │       └── interceptor.ts                  # Read-only scoped raw packet observer with auto-unmount
│   ├── transport/
│   │   ├── proxy-uri.ts                        # Strict URI parser (socks4/4a/5/5h/http/https) + secret redaction
│   │   ├── srv-planner.ts                      # RFC 2782 priority/weight SRV planner preserving originalServerHost
│   │   ├── raw-tunnel.ts                       # Custom SOCKS + HTTP/HTTPS CONNECT raw TCP adapter for NMP connect
│   │   ├── auth-router.ts                      # Fail-closed Microsoft/Yggdrasil fetch dispatcher + profilesFolder lock
│   │   └── connection-supervisor.ts            # Unified progress watchdog, attempt tokens, backoff & full cleanup
│   ├── tier2/
│   │   ├── protocol.ts                         # Bridge & Task RPC wire envelopes with (epoch, generation, seq, state)
│   │   ├── launch-spec.ts                      # Explicit WorkerLaunchSpec (compiled / tsx-dev / ts-node-dev) & sanitizer
│   │   ├── virtual-nmp-client.ts               # Full 219-site VirtualNmpClient over MessagePort
│   │   ├── mineflayer-adapters.ts              # Replay-aware internal adapters (cursor/scores/copyMetadata/counters/WEB)
│   │   ├── replay-driver.ts                    # Deterministic 12-step muted replay sequence + dead-player handling
│   │   ├── plugin-loader.ts                    # Pre-replay trusted file:// plugin queue, ordering & dependency gate
│   │   ├── task-runner.ts                      # Worker TaskRunner, local AbortController, callMain RPC, workflowInterpreterV1
│   │   ├── worker-entry.ts                     # Worker thread bootstrap & disposal entry point
│   │   └── handoff-manager.ts                  # Option A* state machine, S/A/D barriers, credits & crash recovery
│   └── bot/
│       ├── lite-bot.ts                         # Unified LiteBot facade (Tier 0 + Tier 1 + Tier 2 + diagnostics)
│       └── bot-pool.ts                         # Multi-bot BotPool (concurrency limits, FIFO/priority queue, TTL, budget)
└── test/
    ├── helpers/
    │   ├── egress-guard.ts                     # Blocks all non-loopback sockets/DNS/fetch in L1 & L2
    │   ├── loopback-server.ts                  # Scriptable NMP createServer L2 fixture with write gates
    │   ├── fake-proxies.ts                     # Loopback SOCKS4/4a/5/5h + HTTP/HTTPS CONNECT + fake auth server
    │   ├── resource-probe.ts                   # RSS/heap/external/listeners/handles/workers/ports assertion probe
    │   └── goldens.ts                          # Versioned binary packet/NBT/component golden fixtures
    ├── l1/                                     # Unit & model tests (U01–U18)
    ├── l2/                                     # Loopback protocol, bridge, plugin, fault & stress tests (I01–I17, C01–C16, P01–P11)
    ├── l3/                                     # Opt-in real-server E2E (Vanilla/Paper/Minestom) & live proxy/auth harness
    └── packaging/                              # Build, dev-worker, tarball & fresh-consumer tests (Pkg P01–P07)
```

---

## Chronicle Version Progression Map (V1 → V6)

| Chronicle Version | Title | Tasks Covered | Primary Release Gates | Chronicle Exit Action |
|---|---|---|---|---|
| **V1 (Current)** | Foundation & Research Feasibility Audit | V1 Seal Checklist | Research Audit Complete (`1,619` citations, A 15/15, B 5/5 workloads) | Seal V1 via `/chronicle:complete` → advance to V2 |
| **V2** | Foundations, Tier 0 Pre-ProtoDef Core & Bounded Recorder | Tasks 1–12 | `G0` (`U01`–`U18` core), `G1` (`I01`–`I04`, `C14`), Recorder `U1`–`U4`, `U6`–`U12` | Verify all V2 gates → `/chronicle:update` + `/chronicle:complete` → V3 |
| **V3** | Tier 1 Scoped Modules, `LiteBot` Core & Fail-Closed Transport | Tasks 13–20 | `G2` (`U01`–`U05`, `U10`–`U13`, `I05`, `I14`, `I15`) | Verify all V3 gates → `/chronicle:update` + `/chronicle:complete` → V4 |
| **V4** | Tier 2 Worker Bridge (Option A\*), Handoff & Plugin Hydration | Tasks 21–28 | `G3`, `G4`, `G5` (`C01`–`C15`, `I06`–`I13`, Plugin `P01`–`P11`) | Verify all V4 gates → `/chronicle:update` + `/chronicle:complete` → V5 |
| **V5** | `BotPool`, 50-Bot Capacity Proof & Release-Blocker Unlocks | Tasks 29–33 | `G6` (`I16`, `I17`, `C16`), `HashedSlot` CRC32C, `U5` (`compact-all`), `U13`/`U16` | Verify all V5 gates → `/chronicle:update` + `/chronicle:complete` → V6 |
| **V6 (`v1.0.0`)** | Real-Server L3 E2E, Live Proxy/Auth, Packaging, CI & Release | Tasks 34–37 | `G7` (L3 + live proxy/auth + `U9`), `G8` (Pkg `P01`–`P07` + CI), `G9` (Claim Audit) | Verify all V6 gates → `/chronicle:complete` → Publish `v1.0.0` |

---

# CHRONICLE V1 — Research Audit Seal & Pre-Build Gate

> **Purpose:** Cleanly close out the completed research audit in `.chronicle/` before creating library source code, so research evidence and implementation versions stay cleanly separated.

- [ ] **V1-Step 1: Confirm the 6 Locked Architectural Defaults** (above) with the project owner and record any modifications in `.chronicle/projects/mineflayer-lite/versions/v1.md`.
- [ ] **V1-Step 2: Package Name & Trademark Check:** Verify availability of `mineflayer-lite` (or choose an alternate scoped/unscoped npm name given the abandoned `GoogleSites/mineflayer-lite` repository). Record the chosen package name in `master_evolution.md`.
- [ ] **V1-Step 3: Initialize Git Baseline:** Run `git init` in `E:\mineflayer\mineflayer-lite`, create `.gitignore` (excluding `node_modules/`, `dist/`, `*.tgz`, `.auth-cache/`, `tmp/`, `research/_probe/node_modules/`), and commit the research corpus + Chronicle baseline (`chore: initial research corpus and implementation plan`).
- [ ] **V1-Step 4: Seal Chronicle V1:** Run `/chronicle:complete` on V1 citing `research/00-MASTER-SYNTHESIS.md`, `research/FULL_RESEARCH_DUMP.md` (`SHA-256: 4644e133912b419b47599b783e1e13b2b556d446659f3f23f0ab765c142955ec`), and Benchmark A/B validator outputs, advancing active Chronicle pointer to **V2**.

---

# CHRONICLE V2 — Foundations, Tier 0 Pre-ProtoDef Core & Bounded Recorder (`Gates G0, G1`)

**Version Goal:** Deliver a working, multi-version (`1.20.2`, `1.20.4`, `1.21.1`, `1.21.3`, `1.21.4`, `1.21.11`, `26.1`) Tier 0 protocol engine with a state-aware pre-ProtoDef router, permanent control-plane liveness (`keep_alive`, `ping`/`pong`, teleport confirm+echo, NaN-safe chunk-batch ACK, 1.21.2+ `tick_end`, 1.21.4+ `player_loaded`, reconfiguration, cookies/transfer), singular `Tier0ChatService`, `WriteArbiter`, and bounded checkpoint + ordered tail `PassiveStateRecorder` (`players-only`/raw mode) verified against an offline loopback NMP server.

---

### Task 1: Project Scaffolding, Exact Pins & Network Egress-Guarded Test Harness

**Gates:** Foundation for `G0`, `Pkg P01`

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `tsconfig.test.json`
- Create: `scripts/copy-assets.mjs`
- Create: `assets/manifest.json`
- Create: `src/index.ts`
- Create: `src/tasks.ts`
- Create: `test/helpers/egress-guard.ts`
- Create: `test/helpers/resource-probe.ts`
- Test: `test/l1/egress-and-probe.test.ts`

**Interfaces:**
- Consumes: Pinned versions from `research/00-ENV-AND-VERSIONS.md` and `research/_probe/package-lock.json`
- Produces:
  - `installEgressGuard(): () => void` in `test/helpers/egress-guard.ts` (throws `EgressBlockedError` on non-loopback `net.connect`, `tls.connect`, `dns.lookup`/`resolve*`, `http.request`/`https.request`, `globalThis.fetch`)
  - `captureResourceSnapshot(extra?: { workers?: number; ports?: number; queuedBytes?: number; journalBytes?: number }): ResourceSnapshot` and `assertResourcesReturned(before: ResourceSnapshot, after: ResourceSnapshot, opts?: { allowExternalDelta?: number }): void` in `test/helpers/resource-probe.ts`

- [ ] **Step 1: Create `package.json`, `tsconfig.json`, `tsconfig.test.json`, `scripts/copy-assets.mjs`, and `assets/manifest.json`**
  - `package.json` matches `research/08-prior-art-testing-and-packaging.md:L313-L331`: `"type": "module"`, `"engines": { "node": ">=22" }`, `"exports"` for `.`, `./tasks`, `./worker-entry`, `./package.json`, `"files": ["dist", "assets", "README.md", "LICENSE"]`.
  - Exact dependencies (no `^`/`~`): `"minecraft-protocol": "1.68.0"`, `"minecraft-data": "3.119.0"`, `"mineflayer": "4.39.0"`, `"prismarine-world": "3.7.0"`, `"prismarine-chunk": "1.41.0"`, `"prismarine-registry": "1.12.0"`, `"prismarine-chat": "1.13.0"`, `"socks": "2.8.11"`, `"proxy-agent": "8.0.3"`.
  - Exact optional peer/devDependencies: `"mineflayer-pathfinder": "2.4.5"`, `"typescript"`, `"tsx"`, `"ts-node"`, `"@types/node"`.
  - Scripts: `"build": "tsc -p tsconfig.json && node scripts/copy-assets.mjs"`, `"typecheck": "tsc -p tsconfig.test.json"`, `"test:l1": "node --test dist-test/..."` or compiled `node --import tsx --test test/l1/**/*.test.ts` (keep production test script running against built `dist/` too).
  - Run `npm install` and confirm `package-lock.json` matches exact resolved protocol versions (`mineflayer@4.39.0`, `minecraft-protocol@1.68.0`, `minecraft-data@3.119.0`).

- [ ] **Step 2: Write failing test `test/l1/egress-and-probe.test.ts`**
```ts
import test from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import { installEgressGuard } from '../helpers/egress-guard.js'
import { captureResourceSnapshot } from '../helpers/resource-probe.js'

test('egress guard blocks non-loopback TCP and global fetch while permitting 127.0.0.1', async () => {
  const restore = installEgressGuard()
  try {
    assert.throws(() => net.connect({ host: '1.1.1.1', port: 443 }), /EgressBlockedError/)
    await assert.rejects(() => fetch('https://example.com'), /EgressBlockedError/)
  } finally {
    restore()
  }
})

test('resource probe captures separate rss, heapUsed, heapTotal, external, arrayBuffers', () => {
  const snap = captureResourceSnapshot({ workers: 0, ports: 0, queuedBytes: 0, journalBytes: 0 })
  assert.ok(snap.rss > 0 && snap.heapUsed > 0 && typeof snap.external === 'number' && typeof snap.arrayBuffers === 'number')
})
```

- [ ] **Step 3: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/egress-and-probe.test.ts`
  - Expected: FAIL (`Cannot find module '../helpers/egress-guard.js'`)

- [ ] **Step 4: Implement `test/helpers/egress-guard.ts`, `test/helpers/resource-probe.ts`, `src/index.ts`, `src/tasks.ts`**
  - `egress-guard.ts`: patches `net.Socket.prototype.connect`, `dns.promises.resolveSrv`, `dns.lookup`, `globalThis.fetch` to allow only `127.0.0.1`, `::1`, `localhost`, and restore cleanly on teardown.
  - `resource-probe.ts`: reads `process.memoryUsage()` (`rss`, `heapUsed`, `heapTotal`, `external`, `arrayBuffers`), active handles/requests count, and caller-provided counters; never merges `external` into `heapUsed`.

- [ ] **Step 5: Verify build, typecheck, and test pass**
  - Run: `npm run build; npm run typecheck; npm run test:l1 -- test/l1/egress-and-probe.test.ts`
  - Expected: Exit 0, all assertions PASS.

- [ ] **Step 6: Commit**
  - `git add package.json package-lock.json tsconfig.json tsconfig.test.json scripts assets src/index.ts src/tasks.ts test/helpers test/l1/egress-and-probe.test.ts`
  - `git commit -m "chore(v2): scaffold ESM NodeNext package, exact pins, and egress-guarded test harness"`

---

### Task 2: Core Types, Error Taxonomy, Version Matrix & Memory Accounting Ledger

**Gates:** `U18` (input/memory bounds), foundation for all tiers

**Files:**
- Create: `src/core/types.ts`
- Create: `src/core/errors.ts`
- Create: `src/core/version-matrix.ts`
- Create: `src/core/memory-accounting.ts`
- Test: `test/l1/core-version-and-memory.test.ts`

**Interfaces:**
- Consumes: `minecraft-data@3.119.0`
- Produces:
  - `src/core/types.ts`: `EpochId` (`string` — unified JSON-safe connection epoch ID across Tier 0, Recorder, Tier 1, Transport, Tier 2, and `LiteBot`, resolving Report 03 `string` vs Report 06 `bigint` cleanly), `Seq`, `Phase`, `ProtocolState`, `Bytes`, `EntityId`, `WindowId`, `DimensionKey`, `RemoteDisposition`, `WriteReceipt`, `BotLifecycle`, `Coexistence`, `MemoryCost`, `MemoryBudget`, `MemoryReservation`, `WireData`, `WireError`
  - `src/core/errors.ts`: `OperationalError` + all 27 typed subclasses (`ScopeUnmountedError`, `ScopePausedError`, `ScopeStateError`, `LeaseRevokedError`, `DisconnectedError`, `SharedMutationError`, `ProtocolCapabilityError`, `ConnectError`, `UnsupportedVersionError`, `QueueFullError`, `AdmissionQueueFullError`, `MemoryBudgetError`, `PayloadBudgetError`, `HydrationError`, `SchemaMismatchError`, `WorkerError`, `WorkerTerminatedError`, `TaskTimeoutError`, `TaskCancelledError`, `RemoteOutcomeUnknownError`, `UnsupportedClickModeError`, `MissingHashAdapterError`, `PluginBootstrapError`, `InterceptorTimeoutError`, `InterceptorPredicateError`, `InterceptorStoppedError`, `SerializationError`) + `serializeWireError(err, opts?)`
  - `src/core/version-matrix.ts`: `TARGET_VERSIONS = ['1.20.4','1.21.1','1.21.4','1.21.11','26.1'] as const`, `BOUNDARY_VERSIONS = ['1.20.2','1.21.3'] as const`, `PINNED_STACK`, `getProtocolCapabilities(version: string): ProtocolCapabilities`, `assertSupportedVersion(version: string): void`
  - `src/core/memory-accounting.ts`: `class MemoryLedger { constructor(budget: MemoryBudget); reserve(botId: string, cost: Partial<MemoryCost>): MemoryReservation; getPoolUsage(): MemoryCost; getBotUsage(botId: string): MemoryCost }`

- [ ] **Step 1: Write failing test `test/l1/core-version-and-memory.test.ts`**
  - Assert exact feature cutoffs across `1.20.2`, `1.20.4`, `1.20.6`, `1.21.1`, `1.21.3`, `1.21.4`, `1.21.5`, `1.21.6`, `1.21.9`, `1.21.11`, `26.1`:
    - `1.20.2`: `hasConfigurationState: true`, `unloadChunkIsZX: true`, `resourcePackUsesUuid: false`, `hasTickEnd: false`
    - `1.20.4`: `schemaPath: 'pc/1.20.3'`, `resourcePackUsesUuid: true`, `chatComponentsAreNbt: true`, `hasTransferAndCookies: false`
    - `1.21.1`: `hasTransferAndCookies: true`, `chatTypeIsHolder: true`, `hasTickEnd: false`, `usesMovementFlags: false`
    - `1.21.3`: `hasTickEnd: true`, `usesMovementFlags: true`, `hasDirectInventoryAndCursor: true`, `hasPlayerLoaded: false`
    - `1.21.4`: `hasPlayerLoaded: true`, `usesHashedSlots: false`
    - `1.21.5`: `usesHashedSlots: true`, `chatHasChecksum: true`, `sneakUsesPlayerInput: false`
    - `1.21.6`: `sneakUsesPlayerInput: true`
    - `1.21.9`: `hasCodeOfConduct: true`
    - `26.1`: `armHandIsNamedMapper: true`, `hasCodeOfConduct: true`, `usesHashedSlots: true`
  - Assert `MemoryLedger` enforces all 5 exclusive categories (`isolateBytes`, `modelBytes`, `queuedBytes`, `journalBytes`, `externalBytes`) independently for both `perBotLimits` and `poolLimits`, rejects overflows with `MemoryBudgetError` without mutating usage, and makes `reservation.release()` strictly idempotent.
  - Assert `serializeWireError` redacts secrets/credentials and preserves `code`, `remoteDisposition`, `retryable`.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/core-version-and-memory.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `types.ts`, `errors.ts`, `version-matrix.ts`, `memory-accounting.ts`**
  - Derive every cutoff in `version-matrix.ts` directly from `research/01-nmp-pipeline-and-protocol.md` §2.1 & `research/06-tier1-modules-and-api.md` §13.1; verify against `minecraft-data(version)` protocol version numbers (`764, 765, 767, 768, 769, 774, 775`).
  - Reject negative, `NaN`, or non-finite numbers in `MemoryLedger` upfront.

- [ ] **Step 4: Verify test & typecheck pass**
  - Run: `npm run typecheck; npm run test:l1 -- test/l1/core-version-and-memory.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/core/types.ts src/core/errors.ts src/core/version-matrix.ts src/core/memory-accounting.ts test/l1/core-version-and-memory.test.ts`
  - `git commit -m "feat(v2): add core types, error taxonomy, version capability matrix, and memory ledger"`

---

### Task 3: Bounded VarInt Codec, Versioned Raw Coordinate Extractors, Buffer Ownership & Golden Harness

**Gates:** `U1`, `U2`, `U14`, `U15`, `U18` (Review Focus #3)

**Files:**
- Create: `src/core/varint.ts`
- Create: `src/core/buffer-ownership.ts`
- Create: `test/helpers/goldens.ts`
- Test: `test/l1/varint-coords-buffers-goldens.test.ts`

**Interfaces:**
- Consumes: `src/core/version-matrix.ts`, `minecraft-protocol@1.68.0` (`createSerializer`, `createDeserializer`), `minecraft-data@3.119.0`
- Produces:
  - `readUnsignedVarInt(buf: Uint8Array, offset?: number): { value: number; size: number }` (throws `PayloadBudgetError` if >5 bytes or truncated)
  - `readSignedVarInt(buf: Uint8Array, offset?: number): { value: number; size: number }`
  - `writeVarInt(value: number): Uint8Array`
  - `readMapChunkCoords(bodyAfterId: Uint8Array): { x: number; z: number }` (`Int32BE(0), Int32BE(4)`)
  - `readUnloadChunkCoords(bodyAfterId: Uint8Array, version: string): { x: number; z: number }` (`X/Z` pre-1.20.2; **`Z/X` from 1.20.2 onward**)
  - `readUpdateLightCoords(bodyAfterId: Uint8Array): { x: number; z: number }` (two signed VarInts, NOT Int32BE)
  - `readLeadingVarIntEntityId(bodyAfterId: Uint8Array): number`
  - `isTransferableExclusive(view: Uint8Array): boolean` (`view.byteOffset === 0 && view.byteLength === view.buffer.byteLength && !(view.buffer instanceof SharedArrayBuffer)`)
  - `cloneExactView(view: Uint8Array): Uint8Array` (always returns freshly allocated `new Uint8Array(view.byteLength)` with `byteOffset === 0`)
  - `prepareBridgeBytes(view: Uint8Array, retainedBySender: boolean): { bytes: Uint8Array; transferList: ArrayBuffer[] }`

- [ ] **Step 1: Write failing test `test/l1/varint-coords-buffers-goldens.test.ts`**
  - **VarInt adversarial tests:** 1-byte..5-byte valid values, 6-byte continuation bomb (throws), truncated buffer (throws), empty buffer (throws).
  - **Coordinate golden tests (`U1`, `U14`, Review Focus #3):** For every version in `['1.20.2','1.20.4','1.21.1','1.21.3','1.21.4','1.21.11','26.1']`, use NMP's real `createSerializer({ isServer: true, state: 'play', version })` to serialize:
    - `map_chunk` with negative `x: -17, z: -42` → strip leading VarInt ID → `readMapChunkCoords` equals `{ x: -17, z: -42 }`.
    - `unload_chunk` with `chunkX: -17, chunkZ: 42` → verify `readUnloadChunkCoords` returns `{ x: -17, z: 42 }` (explicitly proving Z/X order on 1.20.2+ and X/Z on a 1.20.1 control fixture).
    - `update_light` with negative VarInt `chunkX: -300, chunkZ: 512` → `readUpdateLightCoords` returns `{ x: -300, z: 512 }`.
    - `multi_block_change` (`U2`) with negative section coords & high block-state IDs → round-trip parse equals serializer input.
  - **Buffer ownership tests (`U15`):**
    - Pooled `Buffer.allocUnsafe(16)` (non-zero `byteOffset` or oversized backing `ArrayBuffer`) → `isTransferableExclusive` is `false`; `prepareBridgeBytes` copies exact slice and leaves sender buffer undetached and intact.
    - `retainedBySender = true` on an exact `Uint8Array` → `prepareBridgeBytes` clones and leaves journal bytes untouched (`transferList` has the clone's `ArrayBuffer`, never the journal's).
    - `retainedBySender = false` on an unaliased exact `Uint8Array` → transfers without copying (`transferList` length 1).

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/varint-coords-buffers-goldens.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/core/varint.ts`, `src/core/buffer-ownership.ts`, `test/helpers/goldens.ts`**
  - `test/helpers/goldens.ts`: helper functions producing deterministic version-valid `login`, `registry_data`, `map_chunk` (valid column), `unload_chunk`, `update_light`, `position`, `window_items`, `entity_equipment` (multi-slot with continuation bit), and `chat` packets across all 7 versions.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run typecheck; npm run test:l1 -- test/l1/varint-coords-buffers-goldens.test.ts`
  - Expected: PASS across all 7 versions.

- [ ] **Step 5: Commit**
  - `git add src/core/varint.ts src/core/buffer-ownership.ts test/helpers/goldens.ts test/l1/varint-coords-buffers-goldens.test.ts`
  - `git commit -m "feat(v2): add bounded VarInt codec, versioned raw coord readers, buffer ownership guard, and versioned goldens"`

---

### Task 4: Schema Cache Isolation & State-Aware Pre-ProtoDef Selective Router

**Gates:** `G1` foundation, Review Focus #5 (customPackets cache collision)

**Files:**
- Create: `src/tier0/schema-cache.ts`
- Create: `src/tier0/pre-protodef-router.ts`
- Test: `test/l1/pre-protodef-router.test.ts`

**Interfaces:**
- Consumes: `src/core/varint.ts`, `src/core/types.ts`, `src/core/errors.ts`, `minecraft-data@3.119.0`, `minecraft-protocol@1.68.0`
- Produces:
  - `computeSchemaIdentity(version: string, customPackets?: unknown): SchemaIdentity` (`{ version, protocolVersion, schemaPath, customPacketsDigest, cacheKey }`)
  - `DEFAULT_TIER0_CONTROL_WHITELIST: Readonly<Record<Phase, ReadonlySet<string>>>` (includes all LOGIN/CONFIGURATION control packets + PLAY: `keep_alive`, `ping`, `position`, `player_rotation`, `login`, `respawn`, `update_health`, `chunk_batch_start`, `chunk_batch_finished`, `start_configuration`, `transfer`, `cookie_request`, `store_cookie`, `add_resource_pack`, `remove_resource_pack`, `resource_pack_send`, `kick_disconnect`, `disconnect`, `bundle_delimiter`, `player_chat`, `system_chat`, `profileless_chat`, `declare_commands`, `open_window`, `close_window`, `window_items`, `set_slot`, `set_cursor_item`, `set_player_inventory`, `held_item_slot`, `game_state_change`)
  - `interface RawFrameEvent { epoch: string; seq: Seq; phase: Phase; numericId: number; name: string; idBytes: Uint8Array; payload: Uint8Array; fullBody: Uint8Array; observedMonoMs: number; observedWallMs: number }`
  - `class PreProtodefRouter extends Transform` emitting `'rawFrame'` for bypassed heavy packets (`map_chunk`, `update_light`, `entity_metadata`, `registry_data` when raw-routed, etc.) and pushing original intact `idBytes + payload` downstream to NMP's `deserializer` for whitelisted control packets, while recording every frame's monotonic `Seq` at this uniform pre-parser boundary.

- [ ] **Step 1: Write failing test `test/l1/pre-protodef-router.test.ts`**
  - Verify `computeSchemaIdentity('1.21.4', customA).cacheKey !== computeSchemaIdentity('1.21.4', customB).cacheKey` (Review Focus #5) and reject conflicting per-client `customPackets` overlays unless isolated.
  - Feed serialized `map_chunk`, `update_light`, `entity_metadata`, and `keep_alive` frames into `PreProtodefRouter` for `1.20.4`, `1.21.4`, and `26.1`:
    - `map_chunk`, `update_light`, `entity_metadata` emit `'rawFrame'` with exact `name`, `numericId`, intact `idBytes`, `payload`, and `fullBody === originalBuffer`, and produce **0** downstream pushes into the mock ProtoDef deserializer.
    - `keep_alive` pushes the exact untouched `Buffer` downstream to the mock deserializer and still assigns a contiguous monotonic `Seq` at the pre-parser boundary.
  - Feed a frame exceeding `maxDecompressedFrameBytes` → router emits `PayloadBudgetError` without buffering/parsing.
  - Switch router state (`login` → `configuration` → `play` → `configuration` → `play`) and verify ID lookup tables swap atomically using `minecraft-data` (never stale IDs).

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/pre-protodef-router.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/tier0/schema-cache.ts` and `src/tier0/pre-protodef-router.ts`**
  - Copy the state-specific `mcData.protocol[state].toClient.types.packet[1][0].type[1].mappings` into an immutable `Map<number, string>` per state/version.
  - Reject malformed >5-byte VarInts or unknown packet IDs explicitly (`SchemaMismatchError` or raw-unknown policy when configured for `U12`).
  - Never mutate the input chunk buffer; emit copies or immutable views per caller ownership rules.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run typecheck; npm run test:l1 -- test/l1/pre-protodef-router.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/tier0/schema-cache.ts src/tier0/pre-protodef-router.ts test/l1/pre-protodef-router.test.ts`
  - `git commit -m "feat(v2): implement customPackets cache-isolation guard and state-aware pre-ProtoDef router"`

---

### Task 5: Pinned `LiteNmpClient` Subclass (Compression & State-Transition Rebinding)

**Gates:** `G1`, `C01`, `I01`, `I02`, `I04`

**Files:**
- Create: `src/tier0/lite-nmp-client.ts`
- Test: `test/l2/lite-nmp-client.test.ts`

**Interfaces:**
- Consumes: `minecraft-protocol@1.68.0` (`Client`, `createClient`, `states`), `src/tier0/pre-protodef-router.ts`, `src/tier0/schema-cache.ts`
- Produces:
  - `interface LiteNmpClientOptions` (extends NMP `ClientOptions` with `epoch: string`, `controlWhitelist?`, `maxFrameBytes?`, `schemaIdentity`)
  - `class LiteNmpClient extends Client`:
    - Intercepts `splitter → router → deserializer` (compression off) and `splitter → decompressor → router → deserializer` (compression on).
    - Rebinds pipes cleanly on `setCompressionThreshold(threshold)` and every `state` setter transition (`handshaking → login → configuration → play → configuration → play`) without leaking listeners or dropping buffered frames.
    - Emits ordered `tier0:record` events covering `PACKET` (at pre-parser seq), `STATE(old, new)`, `LIFECYCLE(playerJoin|connect|end)`, and `PACKET_END` (immediately after `raw.<name>` / `raw` complete for control packets, or immediately after `rawFrame` for bypassed heavy packets).
    - Tracks `physicalEpoch`, `schemaIdentity`, and `bundleDepth`.
    - Exposes `writeRawBody(body: Uint8Array): void` delegating directly to `Client.prototype.writeRaw` (which applies compression + outer VarInt framing + encryption once).

- [ ] **Step 1: Write failing test `test/l2/lite-nmp-client.test.ts`**
  - Spin up a local loopback NMP `createServer({ port: 0, host: '127.0.0.1', 'online-mode': false, version: '1.21.4' })` with compression threshold `256` AND a second run with compression disabled (`-1`).
  - Connect via `mc.createClient({ ..., Client: LiteNmpClient })`.
  - Send `login`, `keep_alive`, and 10 valid `map_chunk` packets.
  - Assert:
    - `deserializer` parsed `login` and `keep_alive`, and parsed **0** `map_chunk` packets (counted by wrapping/observing `deserializer` `'data'` output).
    - `LiteNmpClient` emitted 10 `rawFrame` records for `map_chunk` with exact SHA-256 match to the server's serialized packet body (`idBytes + payload`).
    - Every `PACKET` record has a matching `PACKET_END` and strictly contiguous `Seq` (`1, 2, 3, ...`), with `STATE` transitions ordered between `PACKET` and `PACKET_END` on `start_configuration` / `finish_configuration`.
    - Calling `client.writeRawBody(body)` delivers a single valid serverbound packet without double framing or double compression (`C01`).

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l2 -- test/l2/lite-nmp-client.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/tier0/lite-nmp-client.ts`**
  - Carefully mirror `minecraft-protocol@1.68.0:src/client.js:L119-L147,L224-L237`: unpipe old router/deserializer, update router state table, re-pipe active edge (`decompressor ?? splitter`) → `router` → `deserializer`.
  - Ensure `setEncryption` leaves `splitter → (decompressor?) → router → deserializer` intact.
  - Ensure `end` detaches router and destroys internal streams cleanly.

- [ ] **Step 4: Verify test passes on compression ON & OFF and across `1.20.4`, `1.21.4`, `26.1`**
  - Run: `npm run typecheck; npm run test:l2 -- test/l2/lite-nmp-client.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/tier0/lite-nmp-client.ts test/l2/lite-nmp-client.test.ts`
  - `git commit -m "feat(v2): implement LiteNmpClient subclass with compression/state-safe pre-ProtoDef routing"`

---

### Task 6: Permanent Tier 0 Control Plane (Liveness, Teleport, NaN-Safe Chunk Batch, `tick_end`, `player_loaded`, Cookies/Transfer/Resource Packs)

**Gates:** `G1`, `I01`, `I02`, `I03`, `I04`, `C06`, `C14`, Review Focus #2 & #6

**Files:**
- Create: `src/tier0/control-plane.ts`
- Test: `test/l1/control-plane.test.ts`

**Interfaces:**
- Consumes: `src/tier0/lite-nmp-client.ts`, `src/core/version-matrix.ts`, `src/core/types.ts`
- Produces:
  - `interface ResourcePackPolicy { onConfiguration: 'accept' | 'decline' | 'ignore'; onPlay: 'accept' | 'decline' | 'manual' }`
  - `interface TransferCookieStore { get(key: string): Uint8Array | undefined; set(key: string, value: Uint8Array): void }`
  - `interface ControlPlaneOptions { version: string; clientSettings?: Record<string, unknown>; resourcePackPolicy?: ResourcePackPolicy; cookieStore?: TransferCookieStore; maxChunksPerTick?: number; clock?: () => number; onTransferRequest?: (target: { host: string; port: number }) => void }`
  - `class Tier0ControlPlane`:
    - `attach(client: LiteNmpClient, writeReserved: (name: string, params: unknown) => void): void`
    - `setMovementLease(owner: 'tier0' | 'worker'): void` (teleport_confirm, keep_alive, ping/pong, tick_end, chunk_batch_received, player_loaded, config ACKs, cookies remain Tier 0 ALWAYS; only routine movement & post-teleport forced `position_look` follow lease)
    - `getAuthoritativePose(): ResolvedLocalPose | undefined`
    - `getChunkBatchState(): { weightedAverage: number; oldSampleWeight: number; batchOpen: boolean; startMonoMs?: number }`
    - `dispose(): void` (clears 50 ms `tick_end` timer, 60-tick `player_loaded` fallback timer, and all listeners)

- [ ] **Step 1: Write failing test `test/l1/control-plane.test.ts`**
  - **Chunk-batch formula & NaN singularity (Review Focus #2, Gate `I03`):**
    - `batchSize: 5`, logical elapsed `20 ms`: assert `A = 2 -> c = 4 -> A' = 3 -> chunksPerTick = Math.fround(7 / 3)`.
    - `batchSize: 0`, logical elapsed `0 ms`: assert `weightedAverage` stays finite (`3`), `chunksPerTick` is finite (NOT `NaN`), and subsequent batch computes cleanly.
    - `chunk_batch_finished` without prior `chunk_batch_start`, or backward clock: assert finite capped `chunksPerTick` and no state corruption.
  - **`position` → `teleport_confirm` + resolved `position_look`:**
    - `1.20.4`: sends `teleport_confirm { teleportId }` then `position_look { x, y, z, yaw, pitch, onGround: false }` applying relative `i8` flags.
    - `1.21.4` / `26.1`: reads `teleportId` first + `PositionUpdateRelatives(u32)` flags + `dx/dy/dz`, sends `teleport_confirm` then `position_look { x, y, z, yaw, pitch, flags: { onGround: false, hasHorizontalCollision: false } }`.
    - When `movementLease === 'worker'`: Tier 0 STILL immediately sends `teleport_confirm` and suppresses its own duplicate forced `position_look` unless crash recovery triggers.
  - **`tick_end` cadence (1.21.2+):**
    - `1.21.1`: emits **0** `tick_end` packets.
    - `1.21.4` / `26.1`: emits `tick_end` every 50 ms in PLAY while chunks are unparsed, suspends immediately on `start_configuration` (0 `tick_end` in CONFIGURATION), resumes on PLAY `login`/pose, clears timer on `dispose()`.
  - **`player_loaded` (1.21.4+):** sends once on first positive `update_health` and once on positive `update_health` after `respawn` (or 60-tick fallback if configured), never on `1.21.1`.
  - **Resource packs (Review Focus #6):**
    - `1.20.4+` decline emits **exactly ONE** `resource_pack_receive { uuid, result: 1 }` (never Mineflayer's invalid second write without `uuid`).
    - `1.20.2` decline emits `resource_pack_receive { result: 1 }`.
    - Accept in CONFIGURATION emits `result: 3` then `result: 0`.
  - **Cookies, settings, `ping`/`pong`, `code_of_conduct`:**
    - `ping { id: 42 }` in CONFIG and PLAY → `pong { id: 42 }` in same state.
    - `store_cookie { key, value }` persists across `TransferCookieStore`; `cookie_request { cookie }` replies `cookie_response { key: cookie, value }`.
    - `settings` explicitly includes `particleStatus: 'all'` on `1.21.2+`.
    - `1.21.9+` `code_of_conduct` → `accept_code_of_conduct`.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/control-plane.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/tier0/control-plane.ts`**
  - Use injected monotonic clock (`performance.now` default) everywhere.
  - Never depend on `map_chunk` parsing for chunk-batch replies or `tick_end`.
  - Keep `onTransferRequest` emitting target `{ host, port }` without silently reconnecting directly; intent `3` is driven by `ConnectionSupervisor`.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run typecheck; npm run test:l1 -- test/l1/control-plane.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/tier0/control-plane.ts test/l1/control-plane.test.ts`
  - `git commit -m "feat(v2): implement permanent Tier 0 control plane across 1.20.2-26.1"`

---

### Task 7: Singular `Tier0ChatService` & Physical `WriteArbiter`

**Gates:** `G1`, `C03`, `C06`, `C15`, `U16` foundation

**Files:**
- Create: `src/tier0/chat-service.ts`
- Create: `src/tier0/write-arbiter.ts`
- Test: `test/l1/chat-service-and-arbiter.test.ts`

**Interfaces:**
- Consumes: `src/tier0/lite-nmp-client.ts`, `src/core/version-matrix.ts`, `src/core/types.ts`, `src/core/errors.ts`
- Produces:
  - `RESERVED_PACKETS: ReadonlySet<string>` (`keep_alive`, `pong`, `teleport_confirm`, `tick_end`, `chunk_batch_received`, `player_loaded`, `login_acknowledged`, `finish_configuration`, `configuration_acknowledged`, `select_known_packs`, `accept_code_of_conduct`, `cookie_response`, `login_plugin_response`, `message_acknowledgement`, `chat_session_update`)
  - `type LeaseOwner = { kind: 'tier0' } | { kind: 'tier1'; mountId: string } | { kind: 'worker'; generation: bigint }`
  - `interface ArbiterRequest { epoch: string; generation?: bigint; mountId?: string; state: ProtocolState; requestId: string; name: string; params?: unknown; rawBody?: Uint8Array; recoverySummary?: Record<string, unknown> }`
  - `interface ArbiterDisposition { requestId: string; status: 'accepted' | 'rejected'; ordinal?: bigint; afterIn?: Seq; reasonCode?: string }`
  - `class WriteArbiter`:
    - `setLease(owner: LeaseOwner): void`
    - `submitReserved(name: string, params: unknown, afterIn: Seq): ArbiterDisposition`
    - `submitApplication(req: ArbiterRequest, afterIn: Seq): ArbiterDisposition` (rejects any `RESERVED_PACKETS` attempt from Tier 1 / Worker; enforces exact `(epoch, generation/mountId, state)`; deduplicates by `requestId` so retries return cached disposition without re-submitting; records into `Jout` before calling `client.write` / `client.writeRawBody`)
    - `drainWritable(timeoutMs: number): Promise<void>`
    - `getJournalOut(): readonly OutboundJournalEntry[]`
  - `class Tier0ChatService`:
    - `attach(client: LiteNmpClient, arbiter: WriteArbiter): void`
    - `sendChat(text: string, mode: 'delegate' | 'unsigned-raw', afterIn: Seq): Promise<WriteReceipt>`
    - `runCommand(command: string, mode: 'delegate' | 'unsigned-raw', afterIn: Seq): Promise<WriteReceipt>` (strips at most one leading `/`; rejects empty command; emits `chat_command` vs `chat_command_signed` per 1.20.5+ split; appends `checksum: u8` on 1.21.5+ with Java `Arrays.hashCode` 31-mult & `0 -> 1` coercion)
    - `exportState(): ChatProtocolState` / `restoreState(state: ChatProtocolState): void`

- [ ] **Step 1: Write failing test `test/l1/chat-service-and-arbiter.test.ts`**
  - Verify `WriteArbiter` rejects `keep_alive`, `teleport_confirm`, `tick_end`, `chunk_batch_received`, `configuration_acknowledged` from any Tier 1 or Worker lease (`code: 'PROTOCOL_CAPABILITY'`).
  - Verify stale `generation`, wrong `epoch`, or PLAY request arriving after real `client.state === 'configuration'` is rejected (`code: 'LEASE_REVOKED'` / `'SCOPE_STATE'`) with **0** physical writes.
  - Verify submitting the same `requestId` twice returns the exact original `ordinal` and performs **1** physical submission (`I5`).
  - Verify `Tier0ChatService` across `1.20.4`, `1.21.4`, `1.21.5`, `26.1`:
    - `1.20.4` `/say hi` → `chat_command { command: 'say hi', timestamp, salt, argumentSignatures: [], messageCount, acknowledged }`
    - `1.21.4` `/say hi` unsigned → `chat_command { command: 'say hi' }` only (no extra fields)
    - `1.21.5` / `26.1` `chat_message` includes valid `checksum: u8` (nonzero — 0 coerced to 1) and tracks 20-entry last-seen ring without double-acking.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/chat-service-and-arbiter.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/tier0/write-arbiter.ts` and `src/tier0/chat-service.ts`**
  - Keep `WriteArbiter` strictly synchronous at the admission/journal step so barrier transitions (`COMMIT`/`REVOKE`) execute in one main-thread turn (`I4`, `I8`).
  - Keep `Jout` bounded via configurable rolling cap aligned with recorder checkpoints; never drop un-checkpointed accepted entries silently.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run typecheck; npm run test:l1 -- test/l1/chat-service-and-arbiter.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/tier0/write-arbiter.ts src/tier0/chat-service.ts test/l1/chat-service-and-arbiter.test.ts`
  - `git commit -m "feat(v2): implement physical WriteArbiter and singular Tier0ChatService"`

---

### Task 8: Recorder Storage Types & Atomic Durable Manifest Codec

**Gates:** `U11`, `U17`, `U18`

**Files:**
- Create: `src/recorder/types.ts`
- Create: `src/recorder/manifest-codec.ts`
- Test: `test/l1/manifest-codec-durability.test.ts`

**Interfaces:**
- Consumes: `src/core/types.ts`, `src/core/errors.ts`, `node:crypto`, `node:fs/promises`, `node:zlib`
- Produces:
  - `src/recorder/types.ts`: All verbatim interfaces from `research/03-state-recorder-and-replay-spec.md:L313-L664` (`PacketRef`, `BlobRef`, `StoredPacket`, `Completeness`, `ConfigurationState`, `SingletonState`, `Vec3State`, `ResolvedLocalPose`, `ChunkColumnState`, `ChunkStoreOptions`, `ChunkStore`, `MetadataEntry`, `EquipmentEntry`, `AttributeState`, `EffectState`, `EntityPose`, `EntityState`, `PlayerInfoState`, `ClickIntent`, `InteractionIntent`, `WindowState`, `InventoryState`, `KeyedServerState`, `ChatProtocolState`, `ProtocolLocalState`, `ResetMarker`, `ReplaySnapshotBase`, `ReplaySnapshot`, `Serialized<T>`, `ReplayManifest`)
  - `writeDurableManifest(dir: string, snapshot: ReplaySnapshot, columns: ChunkColumnState[], codec: 'none' | 'gzip' | 'brotli'): Promise<ReplayManifest>` (writes blob segments + fsync + temp manifest JSON + atomic rename; computes SHA-256 per blob and `manifestSha256`)
  - `readDurableManifest(dir: string): Promise<{ manifest: ReplayManifest; resolveBlob(ref: BlobRef): Promise<Uint8Array> }>` (validates SHA-256 of manifest and every blob; never selects a partially written temp manifest; rejects corrupt/truncated blobs with `HydrationError`)

- [ ] **Step 1: Write failing test `test/l1/manifest-codec-durability.test.ts`**
  - Round-trip a snapshot containing `Uint8Array` payloads, `BigInt` values, `Seq` strings, and multiple chunk columns under `'none'`, `'gzip'`, and `'brotli'` codecs; assert byte-exact equality.
  - **Durability adversaries (`U17`):**
    - Corrupt 1 byte in a blob segment → `resolveBlob` rejects with SHA-256 mismatch (`HydrationError`).
    - Truncate a `.tmp` manifest left beside a valid committed manifest → `readDurableManifest` selects the last committed manifest and ignores the partial `.tmp`.
    - Corrupt committed `manifestSha256` → rejects explicitly; never falls back to guessed state.
    - Verify no auth token / private key field can be serialized (`authContextRef` string only).

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/manifest-codec-durability.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/recorder/types.ts` and `src/recorder/manifest-codec.ts`**
  - Encode `Uint8Array` strictly as `BlobRef` (for `PacketRef`) or base64 (for standalone bytes); never use default `JSON.stringify(Uint8Array)`.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run typecheck; npm run test:l1 -- test/l1/manifest-codec-durability.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/recorder/types.ts src/recorder/manifest-codec.ts test/l1/manifest-codec-durability.test.ts`
  - `git commit -m "feat(v2): add recorder storage types and atomic SHA-256 manifest codec"`

---

### Task 9: Bounded Chunk Store (`MemoryChunkStore` & `AppendOnlyChunkStore`)

**Gates:** `U1`, `U2`, `U07`, `U08`, `U11`

**Files:**
- Create: `src/recorder/chunk-store.ts`
- Test: `test/l1/chunk-store.test.ts`

**Interfaces:**
- Consumes: `src/recorder/types.ts`, `src/recorder/manifest-codec.ts`, `src/core/varint.ts`, `src/core/memory-accounting.ts`
- Produces:
  - `class MemoryChunkStore implements ChunkStore` (stores `(dimension, x, z)` columns, base `map_chunk` or `light-only`, ordered deltas `update_light`/`block_change`/`multi_block_change`/`tile_entity_data`/`chunk_biomes`, `worldCrossDeltas` for multi-column explosions, LRU eviction respecting `pinLocalPlayerColumn`, `maxColumns`, `maxUncompressedBytes`, `maxDeltasPerColumn`)
  - `class AppendOnlyChunkStore implements ChunkStore` (disk-backed spill store using `manifest-codec.ts` blob segments for bounded RAM)
  - `applyChunkPacket(store: ChunkStore, packet: PacketRef, version: string, dimension: DimensionKey, localPlayerChunk?: { x: number; z: number }): Promise<{ mutated: boolean; complete: boolean }>`

- [ ] **Step 1: Write failing test `test/l1/chunk-store.test.ts`**
  - Verify `map_chunk` → `block_change` → `update_light` → `unload_chunk` (both 1.20.1 `X/Z` and 1.20.4+ `Z/X`) → fresh `map_chunk` at same `(x, z)` drops old deltas cleanly and keeps only post-reload deltas (`U08`).
  - Verify `light-only` column (when `update_light` arrives without `map_chunk`) is marked `baseKind: 'light-only'` and does NOT satisfy `hasMapChunkBase` for player-column physics readiness.
  - Verify LRU eviction (`U07`):
    - Evicting a non-pinned column under `maxColumns` cap returns `{ complete: false, evicted: 1 }` and sets `worldComplete = false` (never silently claims exact world completeness).
    - Pinned local-player column is protected ahead of distant columns; if only pinned column remains and still exceeds budget, eviction refuses silent drop and flags incomplete.
  - Verify `resetDimension(dim)` clears all columns in `dim` without affecting other dimensions.
  - Verify `AppendOnlyChunkStore` spills raw `map_chunk` bytes to disk and reloads byte-identical `PacketRef`s with SHA-256 check.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/chunk-store.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/recorder/chunk-store.ts`**
  - Coordinate extraction uses `src/core/varint.ts` (`readMapChunkCoords`, `readUnloadChunkCoords`, `readUpdateLightCoords`); never hard-codes offsets.
  - Track exact byte usage in `MemoryLedger` (`journalBytes`).

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run typecheck; npm run test:l1 -- test/l1/chunk-store.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/recorder/chunk-store.ts test/l1/chunk-store.test.ts`
  - `git commit -m "feat(v2): implement memory and append-only chunk stores with versioned coords and LRU completeness"`

---

### Task 10: `EntityRecorder` (`players-only`/Raw) & `InventoryRecorder` (Authoritative `stateId` + 1.21.3+ Cursor/Direct Inventory)

**Gates:** `U1`, `U6`, `U08`, Review Focus #1 (equipment buffer mutation)

**Files:**
- Create: `src/recorder/entity-store.ts`
- Create: `src/recorder/inventory-store.ts`
- Test: `test/l1/entity-and-inventory-recorder.test.ts`

**Interfaces:**
- Consumes: `src/recorder/types.ts`, `src/core/varint.ts`, `src/core/buffer-ownership.ts`, `src/core/version-matrix.ts`
- Produces:
  - `type EntityRecordMode = 'none' | 'raw-journal' | 'players-only' | 'compact-all'` (V2 default: `'players-only'`; `'compact-all'` throws `ProtocolCapabilityError` until V5 Task 32 enables it behind `U5`)
  - `class EntityRecorder`:
    - `applyInbound(packet: PacketRef, parsedParams?: unknown): void` (tracks incarnations per `EntityId`, `player_info`/`player_remove`, spawns, destroys including ID reuse, passengers/attach, raw fallback; **ALWAYS clones raw bytes before any `entity_equipment` parser invocation**)
    - `resetWorld(): void` / `snapshot(): { entities: Record<string, EntityState>; players: Record<string, PlayerInfoState>; complete: boolean }`
  - `class InventoryRecorder`:
    - `applyInbound(packet: PacketRef, parsedParams: unknown): void` (handles `window_items` before `open_window`, `open_window`, `set_slot`, `set_cursor_item`, `set_player_inventory` with exact slot mapping `0..8 -> 36..44`, `9..35 -> 9..35`, `36..39 -> 44 - slotId`, `40 -> 45`, `held_item_slot`, `close_window`, `window_property`, `craft_progress_bar`, `set_cooldown`, `trade_list`, `respawn`/`login`)
    - `recordOutbound(intent: ClickIntent | InteractionIntent | { kind: 'held_item_slot'; slot: number } | { kind: 'close_window'; windowId: number }): void` (tracks `useItemSequence` monotonically, `effectiveSelectedSlot`, `closeInitiator: 'client'`, and keeps outbound predictions in a separate non-authoritative overlay)
    - `snapshot(): InventoryState`

- [ ] **Step 1: Write failing test `test/l1/entity-and-inventory-recorder.test.ts`**
  - **Review Focus #1 (`entity_equipment` mutation guard):** Feed a real multi-slot `entity_equipment` packet buffer (continuation bit `0x80` set on slot 0) through `EntityRecorder` alongside NMP's `createDeserializer`; assert the stored raw `PacketRef.payload` still has bit `0x80` intact (identical SHA-256 to pre-parse wire bytes) even after NMP mutated its parsed input copy!
  - **Entity ID reuse & players-only mode:** Spawn player ID `10`, update metadata, destroy ID `10`, spawn new entity ID `10` → assert `incarnation` incremented (`1 -> 2`) and zero stale metadata leaked from incarnation 1. Verify non-player entities in `'players-only'` mode are explicitly excluded and `completeness.entities` documents `players-only` scope.
  - **Inventory `U6` edge cases:**
    - `window_items` arriving *before* `open_window` for `windowId: 3` → retained and merged when `open_window(3)` arrives.
    - `set_cursor_item` (1.21.3+) updates `cursor` independently of `window_items` and does NOT corrupt `globalStateId`.
    - `set_player_inventory` (1.21.3+) maps slot `0 -> 36`, `8 -> 44`, `9 -> 9`, `36 -> 8`, `39 -> 5`, `40 -> 45` on window 0 without changing `globalStateId`.
    - Outbound `use_item` with sequence `7` → snapshot records `useItemSequence === 7` so next post-hydration `use_item` emits `8` (never resets to `1`).
    - Server `window_items` with `stateId: 12` overrides outbound prediction overlay as authoritative `globalStateId = 12`.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/entity-and-inventory-recorder.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/recorder/entity-store.ts` and `src/recorder/inventory-store.ts`**
  - Clone buffer via `cloneExactView` prior to any mutating parser call.
  - Reject any out-of-range slot index explicitly instead of growing sparse arrays unboundedly.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run typecheck; npm run test:l1 -- test/l1/entity-and-inventory-recorder.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/recorder/entity-store.ts src/recorder/inventory-store.ts test/l1/entity-and-inventory-recorder.test.ts`
  - `git commit -m "feat(v2): implement EntityRecorder (equipment-safe) and InventoryRecorder (stateId/cursor/1.21.3+)"`

---

### Task 11: `PassiveStateRecorder` (Checkpoint + Bounded Live Tail + Reset Semantics)

**Gates:** `U3`, `U4`, `U7`, `U8`, `U9`, `U10`, `U12`, `U06`, `U07`, `U09`

**Files:**
- Create: `src/recorder/state-recorder.ts`
- Test: `test/l1/state-recorder-model.test.ts`

**Interfaces:**
- Consumes: `src/recorder/types.ts`, `src/recorder/chunk-store.ts`, `src/recorder/entity-store.ts`, `src/recorder/inventory-store.ts`, `src/core/memory-accounting.ts`, `src/tier0/schema-cache.ts`
- Produces:
  - `interface RecorderOptions { epoch: string; schema: SchemaIdentity; chunkStore: ChunkStore; chunkOptions: ChunkStoreOptions; entityMode: EntityRecordMode; maxTailRecords: number; maxTailBytes: number; checkpointIntervalRecords: number; memoryLedger?: MemoryLedger; botId?: string }`
  - `interface FrozenSnapshotBoundary { boundarySeq: Seq; snapshot: ReplaySnapshot; liveFifo: PacketRef[]; releaseFifo(): void }`
  - `class PassiveStateRecorder`:
    - `recordInbound(packet: PacketRef, parsedParams?: unknown): void` (updates config/singletons/chunks/entities/inventory/keyed/resets/protocolLocal atomically; appends to active live FIFO if a hydration freeze is open; enforces `maxTailRecords`/`maxTailBytes` overflow policy without silent drop)
    - `recordStateTransition(from: ProtocolState, to: ProtocolState, seq: Seq): void`
    - `recordLifecycle(event: 'connect' | 'playerJoin' | 'end', seq: Seq): void`
    - `recordOutboundAccepted(entry: OutboundJournalEntry): void`
    - `freezeBoundary(): FrozenSnapshotBoundary` (atomic synchronous freeze at `S`: requires `bundleDepth === 0`, captures immutable snapshot refs at `seq <= S`, opens live FIFO for `seq > S`)
    - `advanceCheckpoint(): Promise<void>` (bounds tail growth periodically)
    - `getCompleteness(): Completeness`

- [ ] **Step 1: Write failing test `test/l1/state-recorder-model.test.ts`**
  - **Model-based reduction (`U06`):** Run 100 deterministic seeded streams × 2,000 mixed operations (config registries/tags, PLAY login, respawn, dimension switch, chunks/unloads/block/light deltas, player spawns/updates/despawns/ID reuse, windows/items/cursor/direct-inventory, scoreboards/teams/bossbars, accepted outbound clicks/moves/held-slots). Assert canonical state digest after checkpoint + tail matches full uncompacted model at every boundary.
  - **Reset semantics (`U07`, `U8`):**
    - `start_configuration` bumps `configurationGeneration`, clears old pre-PLAY registries for the new generation without leaking old dimension/chunk/entity/window state.
    - `respawn` preserves/resets columns/entities/inventory per versioned `copyMetadata` numeric `u8` semantics (noting Mineflayer's `=== true` quirk for adapter handling in V4).
    - `game_state_change` is keyed by `reason` (rain level does NOT overwrite game mode).
  - **Snapshot freeze & FIFO (`U09`):** Freeze at `S = 50` while records `51..75` arrive; assert `snapshot.boundarySeq === '50'`, every chunk/entity/window `lastSeq <= 50`, `liveFifo` contains exact contiguous `51..75` with zero overlap and zero gap.
  - **Tail overflow (`U11`):** Exceed `maxTailRecords` / `maxTailBytes` → throws/emits explicit `MemoryBudgetError` / `journalOverflow` (never silently drops mandatory packets).
  - **Unknown mandatory custom channel (`U12`):** Receiving an undeclared mandatory `custom_payload` forces raw journal retention or marks `completeness.keyedServerState = false`.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/state-recorder-model.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/recorder/state-recorder.ts`**
  - Enforce `localPose.absolute === true` before compact pose usage; fold relative `position` flags using versioned `PositionUpdateRelatives` masks.
  - Record `ResetMarker` for every `connection`, `start-configuration`, `finish-configuration`, `play-login`, `respawn`, `transfer`, `death`, `end`.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run typecheck; npm run test:l1 -- test/l1/state-recorder-model.test.ts`
  - Expected: PASS (all 100 seeds × 2,000 ops).

- [ ] **Step 5: Commit**
  - `git add src/recorder/state-recorder.ts test/l1/state-recorder-model.test.ts`
  - `git commit -m "feat(v2): implement PassiveStateRecorder with checkpoint+tail, resets, and U06 model verification"`

---

### Task 12: L2 Loopback NMP Server Harness & V2 Five-Version Conformance Suite (`Gate G1`)

**Gates:** `G0`, `G1`, `I01`, `I02`, `I03`, `I04`, `C14`

**Files:**
- Create: `test/helpers/loopback-server.ts`
- Test: `test/l2/tier0-protocol-matrix.test.ts`

**Interfaces:**
- Consumes: `minecraft-protocol@1.68.0` (`createServer`), `test/helpers/egress-guard.ts`, `test/helpers/goldens.ts`, `src/tier0/*`, `src/recorder/*`
- Produces:
  - `class LoopbackMcServer` in `test/helpers/loopback-server.ts`:
    - `{ port: 0, host: '127.0.0.1', 'online-mode': false, version, keepAlive: false, compressionThreshold }`
    - `beforeLogin` fixed deterministic UUID assignment
    - `holdConfigurationFinish()` / `releaseConfigurationFinish()` write gate to inject `registry_data`, `feature_flags`, `tags`, `select_known_packs`, `add_resource_pack`, `code_of_conduct`
    - `triggerReconfiguration(newRegistryPackets)` (`start_configuration` → await exact 1 `configuration_acknowledged` → switch server client to CONFIGURATION → inject registry B → `finish_configuration` → PLAY)
    - `sendChunkBatch(chunks, opts)` & `sendKeepAlive(id)` & `sendPosition(params)`
    - `getRecordedClientbound()` & `getRecordedServerbound()` (exact raw + parsed server logs)
    - `close(): Promise<void>` (closes clients + socket server + asserts zero dangling handles)

- [ ] **Step 1: Write failing test `test/l2/tier0-protocol-matrix.test.ts`**
  - Run across ALL 7 matrix versions (`1.20.2`, `1.20.4`, `1.21.1`, `1.21.3`, `1.21.4`, `1.21.11`, `26.1`) under `installEgressGuard()`:
    - **`I01` (Login/Config/Play):** Hold config finish → inject registries/tags/known-packs/code-of-conduct → verify exact 1 `login_acknowledged`, `settings` (with `particleStatus` on 1.21.3+), `select_known_packs` (`packs:[]`), `accept_code_of_conduct` (1.21.9+), `finish_configuration`, and zero Mineflayer Workers spawned.
    - **`I02` (Compression/Raw/Liveness):** Run with compression ON (`256`) and OFF (`-1`), manual `keep_alive` in CONFIG & PLAY, `ping`/`pong`, `tick_end` (strictly 0 on `<=1.21.1`, >=1 in PLAY on `>=1.21.3`), `player_loaded` (strictly 0 on `<=1.21.3`, 1 on positive health on `>=1.21.4`), and verify 10 `map_chunk` packets bypassed ProtoDef into `PassiveStateRecorder` with exact SHA-256 identity.
    - **`I03` (Chunk ACK):** Drive `batchSize: 5` (20 ms), `batchSize: 0` (0 ms), `batchSize: 0` (10 ms), finish-without-start → assert finite `f32 chunksPerTick` every time and exact `7/3` on first batch.
    - **`I04` (Reconfiguration):** Trigger `PLAY → CONFIGURATION → PLAY` with Registry B → verify 1 `configuration_acknowledged`, 0 `tick_end` during CONFIGURATION, 1 `finish_configuration`, and `PassiveStateRecorder` bumped `configurationGeneration` cleanly with zero leaked Registry A data.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l2 -- test/l2/tier0-protocol-matrix.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `test/helpers/loopback-server.ts`**
  - Follow `research/08-prior-art-testing-and-packaging.md` §2.5 verbatim.

- [ ] **Step 4: Run full V2 verification suite**
  - Run: `npm run build; npm run typecheck; npm run test:l1; npm run test:l2 -- test/l2/tier0-protocol-matrix.test.ts`
  - Expected: 100% PASS across all 7 versions, zero egress violations, zero dangling handles.

- [ ] **Step 5: Commit & Chronicle V2 Completion**
  - `git add test/helpers/loopback-server.ts test/l2/tier0-protocol-matrix.test.ts`
  - `git commit -m "test(v2): add L2 loopback server harness and pass G0/G1/I01-I04 across 1.20.2-26.1"`
  - **Chronicle V2 Exit Gate:** Update `.chronicle` via `/chronicle:update` (capturing any epistemic diffs discovered against real NMP codecs) and seal V2 via `/chronicle:complete` → advance to **V3**.

---

# CHRONICLE V3 — Tier 1 Scoped Modules, `LiteBot` Core & Fail-Closed Transport (`Gate G2`)

**Version Goal:** Deliver leak-proof `ScopedClientProxy`, standalone bounded `ComponentParser`, all 5 built-in Tier 1 modules (`chat`, `chest`, `respawn`, `activity`, `interceptor`), the complete custom fail-closed proxy/SRV/Microsoft-auth transport coordinator (`ConnectionSupervisor`), and the unified Tier 0 + Tier 1 `LiteBot` facade, passing `U01`–`U05`, `U10`–`U13`, `I05`, `I14`, and `I15`.

---

### Task 13: Leak-Proof `ScopedClientProxy` & `ScopeManager`

**Gates:** `G2`, `U01`, `U02`, `U03`, `U04`, `U05`, Review Focus #7

**Files:**
- Create: `src/tier1/scoped-client-proxy.ts`
- Test: `test/l1/scoped-client-proxy.test.ts`

**Interfaces:**
- Consumes: `src/core/types.ts`, `src/core/errors.ts`, `src/core/memory-accounting.ts`, `src/tier0/write-arbiter.ts`, `src/tier0/lite-nmp-client.ts`
- Produces:
  - `class ScopedClientProxyImpl implements ScopedClientProxy` (verbatim API from `research/06-tier1-modules-and-api.md:L170-L246`: `on`, `addListener`, `once`, `prependListener`, `prependOnceListener`, `off`, `removeListener`, `removeAllListeners`, `listeners`, `rawListeners`, `listenerCount`, `eventNames`, `setTimeout`, `setInterval`, `setImmediate`, `clearTimeout`, `clearInterval`, `clearImmediate`, `write`, `writeRaw`, `writeChannel`, `end`, `state`, `activeGeneration`, `signal`)
  - `class ScopeManager`:
    - `createRootScope(epoch: EpochId, client: EventEmitter, arbiter: WriteArbiter, ledger: MemoryLedger, botId: string): MountHandle<ScopedClientProxyImpl>`
    - `createChildScope(parentMountId: string, opts: { moduleId: string; coexistence: Coexistence; allowedPackets: ReadonlySet<string>; allowRawWrite?: boolean; allowedChannels?: ReadonlySet<string> }): { proxy: ScopedClientProxyImpl; handle: MountHandle<unknown> }`
    - `applyCoexistence(mode: 'enter-tier2' | 'exit-tier2'): Promise<void>` (`suspend` drops events & pauses timers with zero backlog; `read-only` validates zero outbound capabilities; `unmount` cleans up before COMMIT)
    - `teardownAll(reason: unknown, physicalDisconnect: boolean): Promise<MountReport[]>`

- [ ] **Step 1: Write failing test `test/l1/scoped-client-proxy.test.ts`**
  - **`U01` (Listener identity & foreign survival):** Attach Tier 0 sentinel `t0`, sibling scope `B`, and scope `A` registering same `fn` twice on `'x'`, once on `'y'`, prepended variants, and `Symbol('packet')`. Assert `A.off('x', fn)` removes ONLY `A`'s most recent matching record; `A.removeAllListeners()` touches ONLY `A`; `t0` and `B` listener counts are strictly unchanged (`foreignListenersBefore === foreignListenersAfter`).
  - **`U02` (Once/prepend/unmount-during-emit — Review Focus #7):** Listener `L1` unmounts `L2` mid-`emit`; assert `L2` is suppressed by active/generation guard even inside Node's copied listener array. Pause → resume increments `activeGeneration` and replaces `signal`; stale-generation callbacks never run; registering while `PAUSED`/`UNMOUNTING`/`UNMOUNTED` throws `ScopeStateError`.
  - **`U03` (Parent/child hierarchy & meta-events):** Child unmount is local; parent unmount recursively releases children. Raw `emit`, `setMaxListeners`, and raw `unregisterChannel` are deliberately absent/rejected (`SharedMutationError`).
  - **`U04` (Timers & async settlement):** Timeout, interval, immediate, `refresh` after unmount (cannot resurrect), `clearTimeout(unknownHandle)` (no-op), pause causes zero catch-up burst on resume, `done` always settles within bound.
  - **`U05` (Error containment & outbound guard):** Sync throw, rejected async listener, hostile thenable `{ then() { throw new Error('boom') } }` never unwind the NMP deserializer; calling `write('keep_alive', ...)` rejects `ProtocolCapabilityError`; calling `write` after unmount rejects `ScopeUnmountedError` before touching bytes; calling `proxy.end()` unmounts only the scope and NEVER calls physical `client.end()`.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/scoped-client-proxy.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/tier1/scoped-client-proxy.ts`**
  - Store owned listener wrappers in ordered arrays per event key so `listeners()` returns originals, `rawListeners()` returns wrappers with `.listener = original`, and returned arrays are defensive copies.
  - Wrap every timer handle behind an opaque token or tracked `WeakMap` so raw Node timer handles cannot be resurrected via `.refresh()` after unmount.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run typecheck; npm run test:l1 -- test/l1/scoped-client-proxy.test.ts`
  - Expected: PASS (`U01`–`U05`).

- [ ] **Step 5: Commit**
  - `git add src/tier1/scoped-client-proxy.ts test/l1/scoped-client-proxy.test.ts`
  - `git commit -m "feat(v3): implement leak-proof ScopedClientProxy and ScopeManager (U01-U05)"`

---

### Task 14: Standalone Bounded `ComponentParser` (JSON + Anonymous NBT)

**Gates:** `G2`, `U12`, `U13`, `U18`

**Files:**
- Create: `src/tier1/component-parser.ts`
- Test: `test/l1/component-parser.test.ts`

**Interfaces:**
- Consumes: `src/core/types.ts`, `prismarine-chat@1.13.0` (in test differential oracle only — `src/tier1/component-parser.ts` MUST NOT import `prismarine-chat` or `prismarine-registry`!)
- Produces:
  - `ComponentIssue`, `ComponentView`, `ComponentParserOptions`, `ComponentParser` (verbatim interfaces from `research/06-tier1-modules-and-api.md:L308-L333`)
  - `createComponentParser(options?: ComponentParserOptions): ComponentParser` (`maxDepth = 8`, `maxNodes = 4096`, `maxOutputCodeUnits = 4096`, `stripLegacyFormatting = false`, optional `translate`)

- [ ] **Step 1: Write failing test `test/l1/component-parser.test.ts`**
  - **JSON differential suite (`U12`):** Empty/plain text, numeric text, `translate`+`with`+`fallback`, `selector`, `keybind`, `score`, root arrays, nested `extra`, `null`, malformed JSON (never throws — returns `complete: false`, `issues: [{ code: 'invalid', ... }]`, preserves `rawComponent`), empty-key `""`, legacy `§` strip toggle, depth `7/8/9` (`depth-limit` at >8), output length `4095/4096/4097` (`output-limit` at >4096). Compare plain-text subset against `prismarine-chat@1.13.0` oracle.
  - **Anonymous NBT suite (`U13`):** Root NBT string, nested compound `{ type: 'compound', value: { text: { type: 'string', value: 'hi' }, extra: { type: 'list', ... } } }`, signed `BigInt` longs (survive as decimal string, no lossy Number / `JSON.stringify` throw), excessive depth (rejects cleanly before stack overflow), and verify `src/tier1/component-parser.ts` has zero runtime imports of `prismarine-chat` or `minecraft-data`.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/component-parser.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/tier1/component-parser.ts`**
  - Iterative/depth-counted traversal enforcing `maxDepth`, `maxNodes`, and `maxOutputCodeUnits` before string concatenation.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run typecheck; npm run test:l1 -- test/l1/component-parser.test.ts`
  - Expected: PASS (`U12`, `U13`).

- [ ] **Step 5: Commit**
  - `git add src/tier1/component-parser.ts test/l1/component-parser.test.ts`
  - `git commit -m "feat(v3): implement standalone bounded JSON/anonymous-NBT ComponentParser (U12-U13)"`

---

### Task 15: Built-in Tier 1 Protocol Modules (`chat`, `chest`, `respawn`, `activity`, `interceptor`) & `SlotHashAdapter` Seam

**Gates:** `G2`, `I05`, `I14`

**Files:**
- Create: `src/tier1/hashed-slot.ts`
- Create: `src/tier1/modules/chat.ts`
- Create: `src/tier1/modules/chest.ts`
- Create: `src/tier1/modules/respawn.ts`
- Create: `src/tier1/modules/activity.ts`
- Create: `src/tier1/modules/interceptor.ts`
- Test: `test/l1/tier1-modules.test.ts`

**Interfaces:**
- Consumes: `src/tier1/scoped-client-proxy.ts`, `src/tier1/component-parser.ts`, `src/tier0/chat-service.ts`, `src/core/version-matrix.ts`, `src/core/errors.ts`
- Produces:
  - `src/tier1/hashed-slot.ts`: `interface SlotHashAdapter { readonly version: string; hashSlot(slot: LiteItemStack | null): unknown }` + `class UnverifiedHashSlotAdapter implements SlotHashAdapter` (permits `null` → `undefined` absent cursor and plain empty-component stacks; throws `MissingHashAdapterError` on any component-bearing stack on `1.21.5–26.1` until V5 Task 31 supplies the verified CRC32C implementation)
  - `src/tier1/modules/chat.ts`: `createChatModule(opts?: { mode?: 'delegate' | 'unsigned-raw' | 'disabled'; parserOptions?: ComponentParserOptions; onMessage?: (ev: LiteChatEvent) => void }): Tier1Module<ChatCapability>`
  - `src/tier1/modules/chest.ts`: `createChestModule(opts?: { unmountPolicy?: 'discard' | 'close-if-owned'; clickTimeoutMs?: number; hashAdapter?: SlotHashAdapter }): Tier1Module<ChestCapability>` (`inventoryType` 0..5 → `generic_9x1..9x6`, rejects unsupported window types, supports `mode: 0` left/right pickup, outside-drop, `mode: 1` shift-click, throws `UnsupportedClickModeError` for other modes; enforces `MissingHashAdapterError` for component-bearing clicks on `1.21.5+`)
  - `src/tier1/modules/respawn.ts`: `createRespawnModule(opts?: { auto?: boolean }): Tier1Module<{ respawn(opts?: { signal?: AbortSignal }): Promise<WriteReceipt>; readonly status: 'UNKNOWN' | 'ALIVE' | 'DEAD_REQUESTED' | 'AWAITING_POSITIVE_HEALTH' }>`
  - `src/tier1/modules/activity.ts`: `createActivityModule(opts?: ActivityOptions): Tier1Module<ActivityCapability>` (defaults `enabled: false`; version-correct `look` `MovementFlags` on `1.21.3+`, `player_input.shift` preserving other bits on `1.21.6+`, named `arm_animation` hand mapper `'main_hand'` on `26.1`; cleanup-only owned sneak restore before pause/unmount)
  - `src/tier1/modules/interceptor.ts`: `createInterceptorModule(opts: InterceptOptions): Tier1Module<InterceptorHandle>` (read-only over Tier 0 stream, `includeBody` reserves explicit copied bytes, pauses remaining active-time timeout on Tier 2 suspend, zero unhandled rejections)

- [ ] **Step 1: Write failing test `test/l1/tier1-modules.test.ts`**
  - **Chat:** `system_chat`, `player_chat`, `profileless_chat` across `1.20.2` (JSON), `1.20.4` (anonymous NBT), `1.21.4` (`ChatTypesHolder`), `26.1` (`globalIndex`); verify `delegate` mode calls `Tier0ChatService` without creating a second signing chain.
  - **Chest:**
    - `window_items` arriving before `open_window(type: 2 -> 27 slots, playerStart: 27)` emits ready with full immutable `LiteWindow`.
    - `set_cursor_item` & `set_player_inventory` (1.21.3+) update cursor and mapped player slots without mutating `stateId`.
    - On `1.21.4`: `click({ slot: 0, mouseButton: 0, mode: 0 })` serializes full `Slot` and settles on server update; `mode: 4` throws `UnsupportedClickModeError`.
    - On `1.21.5` & `26.1`: observation and `close()` succeed; `click()` on a component-bearing item rejects with `MissingHashAdapterError` (enforcing the V1 release blocker).
    - `unmountPolicy: 'close-if-owned'` sends at most 1 `close_window` when owned; sends 0 on physical disconnect.
  - **Respawn:** Repeated `health: 0` emits `client_command { actionId: 0 }` **once** (`DEAD_REQUESTED`); `health: NaN` does NOT trigger; `health: 20` rearms.
  - **Activity:** Disabled by default; on `1.21.1` sneak sends `entity_action { actionId: 0/1 }`; on `1.21.6+` sneak sets/clears `player_input.inputs.shift` while preserving `forward: true`; on `26.1` arm sends `{ hand: 'main_hand' }`; pause restores owned sneak bit and emits zero catch-up burst on resume.
  - **Interceptor:** Predicate match + `autoUnmount: true` cleans up all listeners/timers/reservations; timeout rejects `InterceptorTimeoutError`; predicate throw rejects `InterceptorPredicateError` without crashing emitter; body copy is isolated from recorder storage.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/tier1-modules.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/tier1/hashed-slot.ts` and `src/tier1/modules/{chat,chest,respawn,activity,interceptor}.ts`**
  - Follow exact state machines and capability restrictions in `research/06-tier1-modules-and-api.md` §§3–6 & §12.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run typecheck; npm run test:l1 -- test/l1/tier1-modules.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/tier1/hashed-slot.ts src/tier1/modules test/l1/tier1-modules.test.ts`
  - `git commit -m "feat(v3): implement Tier 1 chat, chest, respawn, activity, and interceptor modules"`

---

### Task 16: Proxy URI Parser & RFC 2782 SRV Planner

**Gates:** `U10`, `U11`

**Files:**
- Create: `src/transport/proxy-uri.ts`
- Create: `src/transport/srv-planner.ts`
- Test: `test/l1/proxy-uri-and-srv.test.ts`

**Interfaces:**
- Consumes: `node:dns/promises`, `node:net`, `src/core/errors.ts`
- Produces:
  - `type ProxyScheme = 'http' | 'https' | 'socks' | 'socks4' | 'socks4a' | 'socks5' | 'socks5h'`
  - `interface ParsedProxyUri { readonly scheme: ProxyScheme; readonly host: string; readonly port: number; readonly username?: string; readonly password?: string; readonly remoteDns: boolean; readonly redactedUrl: string }`
  - `parseProxyUri(uri: string): ParsedProxyUri` (decodes userinfo **once**; handles IPv6 brackets; rejects password on `socks4`/`socks4a` or explicitly warns/rejects per policy; default ports: SOCKS=1080, HTTP=8080/80, HTTPS=443; `remoteDns: true` for `socks:`, `socks4a:`, `socks5h:`, `http:`, `https:`; `remoteDns: false` for `socks4:`, `socks5:`; never includes password in thrown errors or `redactedUrl`)
  - `interface SrvTarget { readonly transportHost: string; readonly transportPort: number; readonly originalServerHost: string; readonly handshakePort: number; readonly fromSrv: boolean }`
  - `planConnectionTargets(host: string, port: number | undefined, opts?: { resolveSrv?: (name: string) => Promise<SrvRecord[]>; rng?: () => number; allowSrv?: boolean }): Promise<SrvTarget[]>` (only queries `_minecraft._tcp.<host>` when `port === undefined || port === 25565`, `!net.isIP(host)`, and `host !== 'localhost'`; sorts ascending priority; applies RFC 2782 zero-weight-first running-sum weighted ordering; rejects target `'.'` as service unavailable (`ConnectError`); ALWAYS preserves `originalServerHost: host`)

- [ ] **Step 1: Write failing test `test/l1/proxy-uri-and-srv.test.ts`**
  - **`U11` Proxy URI table:** Test `http`, `https`, `socks`, `socks4`, `socks4a`, `socks5`, `socks5h`, percent-encoded `@:/?#` in userinfo (decoded exactly once), IPv6 `[::1]:1080`, missing/explicit port, malformed percent escape (typed reject), unsupported scheme `ftp://` (reject), and assert secret password NEVER appears in any error message or `redactedUrl`. Assert `remoteDns` flags match `socks-proxy-agent@10.1.0` semantics (`socks5:`=false, `socks5h:`/`socks:`=true).
  - **`U10` RFC 2782 SRV planner:**
    - Multiple records with priorities `[20, 10, 10]` and weights `[0, 30, 70]` → priority `10` precedes `20`; deterministic RNG verifies RFC 2782 weighted order.
    - Target `'.'` → throws `ConnectError` (`SRV_UNAVAILABLE`), does NOT connect to `'.'` or silently fall back.
    - Explicit port `25566`, IPv4 `127.0.0.1`, IPv6 `::1`, `'localhost'` → skips SRV lookup.
    - Selected SRV target `node1.mc.example:25577` for original host `play.example.com` → returns `transportHost: 'node1.mc.example'`, `transportPort: 25577`, **`originalServerHost: 'play.example.com'`**.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/proxy-uri-and-srv.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/transport/proxy-uri.ts` and `src/transport/srv-planner.ts`**
  - Implement exact RFC 2782 selection algorithm from `research/07-proxy-transport-and-benchmarks.md` §1.1.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run typecheck; npm run test:l1 -- test/l1/proxy-uri-and-srv.test.ts`
  - Expected: PASS (`U10`, `U11`).

- [ ] **Step 5: Commit**
  - `git add src/transport/proxy-uri.ts src/transport/srv-planner.ts test/l1/proxy-uri-and-srv.test.ts`
  - `git commit -m "feat(v3): implement strict Proxy URI parser and RFC 2782 SRV planner (U10-U11)"`

---

### Task 17: Custom Raw TCP Tunnel Adapter (SOCKS4/4a/5/5h & HTTP/HTTPS `CONNECT`)

**Gates:** `I15` foundation

**Files:**
- Create: `src/transport/raw-tunnel.ts`
- Test: `test/helpers/fake-proxies.ts`
- Test: `test/l2/raw-tunnel.test.ts`

**Interfaces:**
- Consumes: `socks@2.8.11` (`SocksClient`), `node:net`, `node:tls`, `src/transport/proxy-uri.ts`, `src/core/errors.ts`
- Produces:
  - `interface TunnelConnectOptions { proxy: ParsedProxyUri; targetHost: string; targetPort: number; timeoutMs: number; signal?: AbortSignal; tlsOptions?: tls.ConnectionOptions }`
  - `createRawTunnelSocket(opts: TunnelConnectOptions): Promise<net.Socket>` (uses `SocksClient.createConnection` for SOCKS 4/4a/5/5h — resolving DNS locally ONLY when `!proxy.remoteDns`, otherwise passing hostname through; uses custom raw `net.connect` / `tls.connect` + `CONNECT host:port HTTP/1.1` + optional `Proxy-Authorization: Basic` for HTTP/HTTPS, verifying HTTP status `200` and preserving any leftover buffered bytes after `\r\n\r\n`; destroys socket and clears all listeners on timeout/abort/error; redacts credentials)
  - `createNmpProxyConnector(opts: { proxy?: ParsedProxyUri; target: SrvTarget; timeoutMs: number; directFallbackPolicy: 'never' | 'explicit-allow'; signal?: AbortSignal }): (client: LiteNmpClient) => void`

- [ ] **Step 1: Write failing test `test/l2/raw-tunnel.test.ts` + loopback `test/helpers/fake-proxies.ts`**
  - Spin up loopback fake SOCKS5 (with user/pass auth), fake SOCKS4/4a, and fake HTTP `CONNECT` (with Basic auth) servers + a loopback TCP echo target.
  - Assert:
    - Successful SOCKS5 + auth and HTTP `CONNECT` + auth tunnel traffic strictly through proxy to target.
    - Wrong proxy password → rejects `ConnectError` with redacted message (password absent), closes partial socket, and **never falls back directly** to target (`directFallbackPolicy: 'never'`).
    - HTTP `CONNECT` returning `407` or `502` or hanging past `timeoutMs` → rejects and destroys socket cleanly.
    - `socks5h:` sends the destination hostname to the proxy (never local DNS); `socks5:` resolves locally before sending IP.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l2 -- test/l2/raw-tunnel.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `test/helpers/fake-proxies.ts` and `src/transport/raw-tunnel.ts`**
  - Handle leftover bytes after HTTP `CONNECT` `\r\n\r\n` by `socket.unshift(rest)` before handing the socket to `client.setSocket(socket)`.
  - Ensure `fakeHost: target.originalServerHost` (and custom handshake hook if needed) preserves virtual-host identity in `set_protocol.serverHost`.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run typecheck; npm run test:l2 -- test/l2/raw-tunnel.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/transport/raw-tunnel.ts test/helpers/fake-proxies.ts test/l2/raw-tunnel.test.ts`
  - `git commit -m "feat(v3): implement fail-closed SOCKS/HTTP-CONNECT raw TCP tunnel adapter"`

---

### Task 18: Fail-Closed Microsoft/Yggdrasil Auth Router & Per-Account `profilesFolder` Isolation

**Gates:** `G2`, Review Focus #8

**Files:**
- Create: `src/transport/auth-router.ts`
- Test: `test/l2/auth-router.test.ts`

**Interfaces:**
- Consumes: `proxy-agent@8.0.3` (named `import { ProxyAgent } from 'proxy-agent'`), `src/transport/proxy-uri.ts`, `node:crypto`, `node:fs/promises`, `node:path`
- Produces:
  - `interface AuthRouteConfig { auth: 'offline' | 'microsoft' | 'mojang'; accountKey: string; baseProfilesDir?: string; proxy?: ParsedProxyUri; directFallbackPolicy?: 'never' | 'explicit-allow' }`
  - `interface IsolatedAuthContext { readonly profilesFolder: string; readonly httpAgent?: ProxyAgent; readonly fetchImpl: typeof fetch; withCacheLock<T>(fn: () => Promise<T>): Promise<T>; dispose(): Promise<void> }`
  - `createIsolatedAuthContext(config: AuthRouteConfig): Promise<IsolatedAuthContext>`:
    - Computes deterministic unique `profilesFolder = path.join(baseProfilesDir, sha256(accountKey).slice(0, 24))` with mode `0o700` (POSIX) and an in-process + file-level serialized async mutex so concurrent refreshes NEVER corrupt `prismarine-auth`'s synchronous `FileCache`.
    - When `proxy` is configured and `auth !== 'offline'`: constructs BOTH a named `ProxyAgent` (for Yggdrasil `node-fetch`) AND a proxied `fetchImpl` (tunneling HTTP/HTTPS requests over `createRawTunnelSocket` / proxy agent so Live/Xbox/Minecraft Java token calls NEVER call unproxied global `fetch`). Fails closed with `ConnectError('AUTH_PROXY_UNROUTABLE')` if an auth request cannot route through the proxy and `directFallbackPolicy !== 'explicit-allow'`.

- [ ] **Step 1: Write failing test `test/l2/auth-router.test.ts`**
  - Verify two distinct accounts (`acct-A`, `acct-B`) get distinct `profilesFolder` directories; concurrent `withCacheLock` calls on the same account serialize strictly (no interleaved read/write races).
  - Under `installEgressGuard()` + loopback fake HTTP `CONNECT` proxy + fake local auth HTTP endpoint:
    - Assert `ctx.fetchImpl` routes through the proxy and returns the proxied response.
    - Stop the fake proxy → assert `ctx.fetchImpl` rejects fail-closed and makes **0** direct connections to the target auth server (Review Focus #8).
  - Verify `proxy-agent@8.0.3` uses named `ProxyAgent` import (no `TypeError: LegacyConstructor is not a constructor`).

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l2 -- test/l2/auth-router.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/transport/auth-router.ts`**
  - Never allow `profilesFolder` to default to NMP's shared `<minecraft-folder>/nmp-cache` when `auth === 'microsoft'`.
  - Redact all proxy/token secrets from thrown errors and logs.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run typecheck; npm run test:l2 -- test/l2/auth-router.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/transport/auth-router.ts test/l2/auth-router.test.ts`
  - `git commit -m "feat(v3): implement fail-closed auth router and per-account serialized profilesFolder isolation"`

---

### Task 19: Unified `ConnectionSupervisor` (Progress Watchdog, Attempt Tokens, Backoff & Transfer Intent `3`)

**Gates:** `I15`, `U9` foundation

**Files:**
- Create: `src/transport/connection-supervisor.ts`
- Test: `test/l2/connection-supervisor.test.ts`

**Interfaces:**
- Consumes: `src/transport/proxy-uri.ts`, `src/transport/srv-planner.ts`, `src/transport/raw-tunnel.ts`, `src/transport/auth-router.ts`, `src/tier0/lite-nmp-client.ts`, `src/tier0/control-plane.ts`
- Produces:
  - `type ConnectPhase = 'dns-or-proxy-connecting' | 'tcp-connected' | 'protocol-login' | 'configured' | 'play' | 'spawned' | 'backoff' | 'stopped'`
  - `interface SupervisorOptions { host: string; port?: number; username: string; version: string; auth: 'offline' | 'microsoft' | 'mojang'; proxyUri?: string; directFallbackPolicy?: 'never' | 'explicit-allow'; connectTimeoutMs?: number; handshakeIntent?: 2 | 3; reconnect?: { enabled: boolean; initialDelayMs: number; maxDelayMs: number; maxAttempts?: number }; cookieStore?: TransferCookieStore }`
  - `class ConnectionSupervisor`:
    - `connect(signal?: AbortSignal): Promise<{ client: LiteNmpClient; epoch: string; phase: ConnectPhase }>`
    - `transferTo(target: { host: string; port: number }): Promise<{ client: LiteNmpClient; epoch: string }>` (closes old socket, awaits teardown, allocates new epoch, reconnects using **handshake intent `3`** while preserving `TransferCookieStore`)
    - `disconnect(reason?: unknown): Promise<void>` (sets `stopped`, clears watchdog + backoff timers, destroys socket & proxy agent, suppresses reconnect)

- [ ] **Step 1: Write failing test `test/l2/connection-supervisor.test.ts`**
  - Verify single watchdog timer cancels a stalled server that never finishes `CONFIGURATION` within `connectTimeoutMs`, destroys the socket, removes listeners, and allocates a fresh `epoch` on retry.
  - Verify stale attempt events (an old socket emitting `'end'` late) cannot spawn a second parallel connection (attempt-generation token check).
  - Verify `transferTo({ host: '127.0.0.1', port: server2Port })` closes server 1, awaits `end`, connects to server 2 with `set_protocol.nextState === 3`, and serves previously stored cookies from `TransferCookieStore` on `cookie_request`.
  - Verify `disconnect()` during backoff cancels timers and never reconnects.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l2 -- test/l2/connection-supervisor.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/transport/connection-supervisor.ts`**
  - Override handshake `nextState` cleanly when `handshakeIntent === 3` (since stock NMP `setProtocol.js` hard-codes `nextState: 2`) while preserving `originalServerHost` in `set_protocol.serverHost`.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run typecheck; npm run test:l2 -- test/l2/connection-supervisor.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/transport/connection-supervisor.ts test/l2/connection-supervisor.test.ts`
  - `git commit -m "feat(v3): implement ConnectionSupervisor with watchdog, backoff, cleanup, and transfer intent 3"`

---

### Task 20: `LiteBot` Tier 0 + Tier 1 Facade & V3 L2 Conformance Suite (`Gate G2`, `I05`, `I14`, `I15`)

**Gates:** `G2`, `I05`, `I14`, `I15`

**Files:**
- Create: `src/bot/lite-bot.ts` (Tier 0 + Tier 1 complete; `hydrate()` wired to pluggable `HandoffManager` interface filled in V4)
- Modify: `src/index.ts` (export `LiteBot`, Tier 1 modules, errors, types, transport helpers)
- Test: `test/l2/tier1-and-proxy-integration.test.ts`

**Interfaces:**
- Consumes: `src/tier0/*`, `src/recorder/*`, `src/tier1/*`, `src/transport/*`
- Produces:
  - `class LiteBotImpl implements LiteBot` (verbatim surface from `research/06-tier1-modules-and-api.md:L767-L785`: `botId`, `state`, `epoch`, `version`, `protocolState`, `client`, `events`, `chat`, `chest`, `activity`, `respawn()`, `intercept()`, `mount()`, `hydrate()`, `dehydrate()`, `disconnect()`)
  - `createLiteBot(options: ConnectOptions, ledger?: MemoryLedger): Promise<LiteBot>`

- [ ] **Step 1: Write failing test `test/l2/tier1-and-proxy-integration.test.ts`**
  - **`I05` (Tier 1 mount & coexistence):** Connect `LiteBot` to `LoopbackMcServer` across `1.20.4`, `1.21.4`, `26.1`. Mount `chat`, `chest`, `respawn`, `activity`, and `interceptor` scopes. Exercise `suspend`, `read-only`, and `unmount` coexistence transitions; assert suspend drops events (zero backlog) and stops timers/writes, read-only receives observations but cannot write, unmount frees every owned listener/timer/reservation, and Tier 0 keepalives/tick_end never miss a beat.
  - **`I14` (Chat/channels/NBT):** Send/receive unsigned chat, commands, JSON & anonymous-NBT system/player/profileless chat, and verify `LiteChatEvent` matches reference while keeping single `Tier0ChatService` ownership.
  - **`I15` (Loopback proxy end-to-end):** Connect `LiteBot` through fake SOCKS5 (with auth) and fake HTTP `CONNECT` (with auth) proxies to `LoopbackMcServer` with virtual-host SRV fixture; verify `set_protocol.serverHost === originalServerHost`, traffic flows exclusively through proxy tunnel, proxy refusal fails closed with zero direct fallback, credentials redacted, and disconnect cleans up all sockets/timers/listeners (`assertResourcesReturned`).

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l2 -- test/l2/tier1-and-proxy-integration.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/bot/lite-bot.ts` and update `src/index.ts`**
  - Ensure `LiteBot.events` uses a separate error-isolated dispatcher so user listener exceptions never unwind NMP packet parsing.
  - Ensure `disconnect()` is idempotent, revokes all scopes/work before calling physical `client.end()`, and releases all `MemoryLedger` reservations.

- [ ] **Step 4: Run full V3 verification suite**
  - Run: `npm run build; npm run typecheck; npm run test:l1; npm run test:l2`
  - Expected: 100% PASS across `U01`–`U18` (core + Tier 1 + transport), `I01`–`I05`, `I14`, `I15`.

- [ ] **Step 5: Commit & Chronicle V3 Completion**
  - `git add src/bot/lite-bot.ts src/index.ts test/l2/tier1-and-proxy-integration.test.ts`
  - `git commit -m "feat(v3): wire LiteBot Tier 0+1 facade and pass G2/I05/I14/I15 integration gates"`
  - **Chronicle V3 Exit Gate:** Run `/chronicle:update` + `/chronicle:complete` on V3 → advance to **V4**.

---

# CHRONICLE V4 — Tier 2 Worker Bridge (Option A\*), Zero-Desync Handoff & Plugin Hydration (`Gates G3, G4, G5`)

**Version Goal:** Deliver the complete integrated Option A\* Tier 2 Worker bridge (`VirtualNmpClient`, replay-aware Mineflayer adapters, 12-step deterministic `ReplayDriver`, pre-replay `PluginLoader`, typed `TaskRunner` + `workflowInterpreterV1` DSL, and `HandoffManager` with `S`/`A`/`D` barriers & crash recovery), passing `C01`–`C15`, `I06`–`I13`, and Plugin `P01`–`P11`.

---

### Task 21: Bridge Wire Protocol & Sanitized `WorkerLaunchSpec`

**Gates:** `G3` foundation, `C01`, `C12`, `Pkg P02`, `Pkg P03`

**Files:**
- Create: `src/tier2/protocol.ts`
- Create: `src/tier2/launch-spec.ts`
- Test: `test/l1/bridge-protocol-and-launch-spec.test.ts`

**Interfaces:**
- Consumes: `src/core/types.ts`, `src/core/buffer-ownership.ts`, `src/core/errors.ts`, `node:worker_threads`
- Produces:
  - `src/tier2/protocol.ts`:
    - `interface BridgeEnvelope<K extends BridgeMessageKind, P> { readonly v: 1; readonly epoch: string; readonly generation: bigint; readonly seq: bigint; readonly state: ProtocolState; readonly type: K; readonly payload: P }`
    - All Tier 0→Worker kinds: `HELLO`, `SNAPSHOT_BEGIN`, `PACKET`, `PACKET_END`, `STATE`, `LIFECYCLE`, `SNAPSHOT_END`, `COMMIT`, `REVOKE`, `DISPOSITION`, `CHAT_RPC_RESULT`, `TASK_RUN`, `TASK_CANCEL`, `MAIN_RESPONSE`, `MAIN_ERROR`, `MAIN_PROGRESS`, `DISPOSE`
    - All Worker→Tier 0 kinds: `BOOTSTRAPPED`, `APPLIED`, `READY`, `WRITE`, `CHAT_RPC`, `QUIESCED`, `HEARTBEAT`, `ERROR`, `TASK_PROGRESS`, `TASK_RESULT`, `TASK_ERROR`, `TASK_CANCELLED`, `TASK_CANCEL_ACK`, `MAIN_REQUEST`
  - `src/tier2/launch-spec.ts`:
    - `type LaunchMode = 'compiled' | 'tsx-dev' | 'ts-node-dev'`
    - `interface WorkerLaunchSpec { readonly mode: LaunchMode; readonly entryUrl: URL; readonly execArgv: readonly string[]; readonly resourceLimits?: ResourceLimits }`
    - `createWorkerLaunchSpec(mode: LaunchMode, opts?: { resourceLimits?: ResourceLimits; enableSourceMaps?: boolean }): WorkerLaunchSpec`
      - `'compiled'` (production only): `new URL('./worker-entry.js', import.meta.url)`, `execArgv: enableSourceMaps ? ['--enable-source-maps'] : []`
      - `'tsx-dev'`: `new URL('./worker-entry.ts', import.meta.url)`, `execArgv: ['--import', 'tsx']`
      - `'ts-node-dev'`: `new URL('./worker-entry.ts', import.meta.url)`, `execArgv: ['--loader', 'ts-node/esm']`
    - `sanitizeWorkerEnv(env: NodeJS.ProcessEnv): Record<string, string>` (strips `NODE_OPTIONS`, auth tokens, proxy credentials, arbitrary preload vars)
    - `spawnIsolatedWorker(spec: WorkerLaunchSpec, workerData: WireData): Worker` (explicitly passes `execArgv: [...spec.execArgv]`, sanitized `env`, `trackUnmanagedFds: true`, NEVER inherits `--expose-gc` or arbitrary `process.execArgv`)

- [ ] **Step 1: Write failing test `test/l1/bridge-protocol-and-launch-spec.test.ts`**
  - Verify `createWorkerLaunchSpec('compiled')` never includes `--expose-gc` even if parent `process.execArgv` contains `--expose-gc` (guarding against Benchmark B's `ERR_WORKER_INVALID_EXEC_ARGV`).
  - Verify `sanitizeWorkerEnv({ PATH: '/usr/bin', NODE_OPTIONS: '--import ./bad.js', MINEFLAYER_PROXY_PASS: 'secret' })` removes `NODE_OPTIONS` and secret env keys.
  - Verify `spawnIsolatedWorker` rejects non-cloneable `workerData` (functions, raw sockets, `AbortSignal`) BEFORE spawning a Worker (`DataCloneError` / `SerializationError`).
  - Verify `BridgeEnvelope` validator rejects wrong `v`, mismatched `epoch`/`generation`, or out-of-order `seq`.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/bridge-protocol-and-launch-spec.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/tier2/protocol.ts` and `src/tier2/launch-spec.ts`**
  - Do NOT auto-detect tsx/ts-node from `process.execArgv`; require explicit `LaunchMode` selection (`research/08-prior-art-testing-and-packaging.md:L372`).

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run typecheck; npm run test:l1 -- test/l1/bridge-protocol-and-launch-spec.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/tier2/protocol.ts src/tier2/launch-spec.ts test/l1/bridge-protocol-and-launch-spec.test.ts`
  - `git commit -m "feat(v4): define Option A* bridge wire protocol and sanitized WorkerLaunchSpec"`

---

### Task 22: Full 219-Site `VirtualNmpClient` (Worker-Side NMP Contract)

**Gates:** `G3`, `C01`, `C15`

**Files:**
- Create: `src/tier2/virtual-nmp-client.ts`
- Test: `test/l1/virtual-nmp-client.test.ts`

**Interfaces:**
- Consumes: `minecraft-protocol@1.68.0` (`createDeserializer`, `createSerializer`), `protodef@1.19.0`, `src/tier2/protocol.ts`, `src/core/buffer-ownership.ts`, `src/core/errors.ts`
- Produces:
  - `class VirtualNmpClient extends EventEmitter`:
    - Immutable epoch metadata: `readonly version`, `readonly username`, `readonly uuid`, `readonly protocolVersion`, `readonly customPackets`, `readonly wait_connect = false`, `latency`, `profile`, `serverFeatures`
    - Read-only `get state(): ProtocolState` (transitions strictly via `applyStateRecord(from, to)` which disposes old serializer/deserializer and builds new state-specific transforms)
    - Inbound replay/live driver hooks:
      - `deliverPacketBody(seq: Seq, state: ProtocolState, rawBody: Uint8Array): void` (deserializes via worker-local `FullPacketParser`; reproduces NMP 32-entry `bundle_delimiter` queue & `_hasBundlePacket` overflow flip; emits `packet` → `<name>` now, defers `raw.<name>` → `raw` until `finishPacket(seq)`)
      - `finishPacket(seq: Seq): void` (flushes deferred `raw.<name>` → `raw`)
      - `deliverLifecycle(event: 'connect' | 'playerJoin' | 'end', reason?: string): void`
    - Muted/active output controls: `setMuted(muted: boolean): void`, `getMutedWatermark(): bigint`, `getLastWseq(): bigint`
    - Outbound NMP contract:
      - `write(name: string, params: unknown): void` (serializes via `serializer.createPacketBuffer({ name, params })`, assigns monotonic `wseq`, drops locally while muted or forwards `WRITE` envelope to Tier 0 arbiter when active, stamps current `(epoch, generation, state)`)
      - `writeRaw(body: Uint8Array): void` (validates ownership, forwards raw body without second length frame)
      - `registerChannel(name: string, schema: unknown, custom?: boolean): void` / `unregisterChannel(name: string): void` / `writeChannel(name: string, params: unknown): void` (worker-local ProtoDef channel codecs decoding `custom_payload` into channel-named events, suppressing remote registration flood during replay)
      - `chat(message: string): void` (issues correlated Tier 0 `CHAT_RPC`, never creates a second signing chain)
      - `end(reason?: string): void` (worker-local cleanup ONLY: emits local `'end'` to stop Mineflayer's 50 ms physics interval; NEVER touches physical socket)

- [ ] **Step 1: Write failing test `test/l1/virtual-nmp-client.test.ts`**
  - Verify `createBot({ client: virtualClient, physicsEnabled: false })` initializes `bot.registry`, schedules and completes `inject_allowed` cleanly, and attaches all 41 internal plugins without error.
  - Verify exact event emission order: `packet` → `start_configuration` → `STATE(play -> configuration)` → `PACKET_END` (`raw.start_configuration` → `raw`), proving serializer swaps at the exact boundary.
  - Verify `bundle_delimiter` queues up to 32 packets and flushes cleanly; 33rd packet flushes and disables `_hasBundlePacket` exactly like `minecraft-protocol@1.68.0:src/client.js:L82-L115`.
  - Verify `setMuted(true)` suppresses all outbound `write`, `writeRaw`, `writeChannel`, and `chat` emissions (0 messages posted to Tier 0 port) while incrementing `mutedWatermark`.
  - Verify `registerChannel('minecraft:brand', ['string', []])` + inbound `custom_payload` decodes and emits `'minecraft:brand'`; `writeChannel` sends encoded `custom_payload` when unmuted.
  - Verify `virtualClient.end('dehydrate')` emits local `'end'`, stops Mineflayer's physics interval, and posts **0** physical disconnect commands.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/virtual-nmp-client.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/tier2/virtual-nmp-client.ts`**
  - Satisfy every checkbox in `research/02-mineflayer-internals-and-client-contract.md` §5 and `research/04-worker-bridge-and-handoff.md` §10.1.
  - Adapt inbound `player_chat`/`system_chat`/`profileless_chat` to Mineflayer's expected `playerChat`/`systemChat` events while keeping all signing/ACK output suppressed (delegated to Tier 0).

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run typecheck; npm run test:l1 -- test/l1/virtual-nmp-client.test.ts`
  - Expected: PASS across `1.20.4`, `1.21.4`, `26.1`.

- [ ] **Step 5: Commit**
  - `git add src/tier2/virtual-nmp-client.ts test/l1/virtual-nmp-client.test.ts`
  - `git commit -m "feat(v4): implement full 219-site VirtualNmpClient for Option A* workers"`

---

### Task 23: Replay-Aware Mineflayer Internal Adapters (`set_cursor_item`, Scores, `copyMetadata`, Counters, Web Inventory)

**Gates:** `G3`, `U6`, `U7`, `U8`, `U10`, `P07`, Review Focus #6

**Files:**
- Create: `src/tier2/mineflayer-adapters.ts`
- Test: `test/l1/mineflayer-adapters.test.ts`

**Interfaces:**
- Consumes: `mineflayer@4.39.0`, `prismarine-item@1.18.0`, `src/recorder/types.ts`, `src/core/version-matrix.ts`
- Produces:
  - `buildReplayAdapterPlugins(opts: { version: string; protocolLocal: ProtocolLocalState; inventory: InventoryState }): Record<string, (bot: Bot, options: BotOptions) => void>`:
    - **`set_cursor_item` adapter (1.21.3–26.1, Review Focus #6):** attaches listener updating `bot.inventory.selectedItem` & `bot.currentWindow.selectedItem` from `Item.fromNotch(packet.contents)`.
    - **`scoreboard_score` adapter (latest no-`action` packets, `U7`):** normalizes missing `action` field on modern schemas so Mineflayer core's `scoreboard.js` doesn't ignore updates, and handles `reset_score`.
    - **`respawn.copyMetadata` adapter (`U8`):** normalizes 1.20.5+ numeric `u8` `copyMetadata` (`0/1` / bitmask) for core checks that compare `=== true`.
    - **Protocol-local state restorer (`U6`, `U10`):** restores `useItemSequence` (so next `use_item` emits `N + 1`, not `1`), suppresses historical 1500 ms `respawnTimer` forced-move write during replay, restores `isAlive` flag before health replay when respawn was replayed, and tracks `knownFireworks`.
    - **`web-inventory` lifecycle adapter (`P07`):** wraps `mineflayer-web-inventory` forcing `{ startOnLoad: false }`, binding current window updates, and ensuring `stop()` is awaited cleanly on dehydration/exit with zero orphan HTTP/Socket.IO sockets.

- [ ] **Step 1: Write failing test `test/l1/mineflayer-adapters.test.ts`**
  - Verify `set_cursor_item` on `1.21.4` and `26.1` updates `bot.inventory.selectedItem` accurately (which stock Mineflayer `4.39.0` drops!).
  - Verify `scoreboard_score` without legacy `action` field updates `bot.scoreboards` cleanly on `1.21.11` and `26.1` (`U7`).
  - Verify `respawn` with numeric `copyMetadata: 1` on `1.21.4` behaves consistently with `U8` rather than silently failing `=== true`.
  - Verify restored `useItemSequence: 9` causes the next post-COMMIT `use_item` call to emit `sequence: 10`, and that replaying `respawn` + `position` never fires a delayed 1500 ms historical `position_look` write after unmuting (`U4`, `U6`).

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/mineflayer-adapters.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/tier2/mineflayer-adapters.ts`**
  - Keep adapter hooks strictly scoped to documented `mineflayer@4.39.0` gaps; never silently swallow unsupported specialized windows (furnace/enchant/villager without active helper stay explicitly flagged).

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run typecheck; npm run test:l1 -- test/l1/mineflayer-adapters.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/tier2/mineflayer-adapters.ts test/l1/mineflayer-adapters.test.ts`
  - `git commit -m "feat(v4): implement replay-aware Mineflayer adapters (cursor, scores, copyMetadata, counters)"`

---

### Task 24: Deterministic 12-Step `ReplayDriver`

**Gates:** `G3`, `U3`, `U4`, `I06`, `P03`

**Files:**
- Create: `src/tier2/replay-driver.ts`
- Test: `test/l1/replay-driver.test.ts`

**Interfaces:**
- Consumes: `src/tier2/virtual-nmp-client.ts`, `src/tier2/mineflayer-adapters.ts`, `src/recorder/types.ts`, `mineflayer@4.39.0`
- Produces:
  - `interface ReplayValidationReport { boundarySeq: Seq; playState: boolean; entityId: number; dimension: string; localChunkHasMapBase: boolean; alive: boolean; spawnCount: number; historicalRemoteWrites: number; physicsTicksDuringReplay: number; completeness: Completeness; recoveryDigest: string }`
  - `class ReplayDriver`:
    - `validateSnapshot(snapshot: ReplaySnapshot, requiredScopes: Partial<Completeness>): void` (checks exact `mineflayerVersion`, `protocolLibraryVersion`, `minecraftDataVersion`, `protocolVersion`, `schemaPath`, `completeness`; aborts with `HydrationError` on missing registries, login, player chunk map base, or window full base)
    - `applySnapshot(bot: Bot, client: VirtualNmpClient, snapshot: ReplaySnapshot, columns: readonly ChunkColumnState[]): Promise<ReplayValidationReport>` (executes the exact 12-step order from `research/03-state-recorder-and-replay-spec.md` §3.2 while `client.setMuted(true)` and `bot.physicsEnabled = false`)
    - `applyLiveTailRecord(bot: Bot, client: VirtualNmpClient, record: TailRecord): { invalidatedByReset: boolean }` (applies `seq > S` strictly in order through `A`; detects incompatible reset/transfer in tail and flags rebuild)

- [ ] **Step 1: Write failing test `test/l1/replay-driver.test.ts`**
  - **12-Step Ordering & Zero-Write Proof (`U4`, `P03`):**
    - Replay a recorded `1.21.4` session (CONFIGURATION `registry_data` + `tags` → `finish_configuration` → PLAY `login` → singletons → 9 `map_chunk` columns + `block_change` → `player_info` + entity spawn/metadata → `window_items` + `set_cursor_item` → scoreboards → synthetic absolute pose + velocity → `update_health(20)` → self metadata).
    - Assert: `historicalRemoteWrites === 0`, `physicsTicksDuringReplay === 0`, `spawnCount === 1`, `bot.world` has all 9 columns with `block_change` applied, `bot.entity.position` matches `ResolvedLocalPose`, `bot.inventory.slots` and `selectedItem` match recorded state, and `bot.registry.dimensionsByName` matches server dynamic `registry_data`.
  - **Dead-Player Exception (`P03`):** Replay snapshot with `health: 0` → assert `spawnCount === 0`, `bot.isAlive === false`, and no fabricated positive health emitted.
  - **Missing Player Chunk / Incomplete Scope Abort (`U4`, `U07`):** Snapshot missing `map_chunk` under player (or light-only column) when `requiredScopes.world === true` → `applySnapshot` rejects `HydrationError` and never releases physics.
  - **Tail Reset Invalidation (`U09`):** Live tail contains `start_configuration` or new PLAY `login` → returns `{ invalidatedByReset: true }`.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/replay-driver.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/tier2/replay-driver.ts`**
  - Strictly follow the 12-step emission table in `research/03-state-recorder-and-replay-spec.md:L693-L712`.
  - Emit synthetic absolute `position` with all relative flags cleared, then self `entity_velocity`, then `update_health` once (for living players), then final self metadata/effects so crouch/pose is not overwritten by `position`'s 1.8 height reset.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run typecheck; npm run test:l1 -- test/l1/replay-driver.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/tier2/replay-driver.ts test/l1/replay-driver.test.ts`
  - `git commit -m "feat(v4): implement deterministic 12-step muted ReplayDriver"`

---

### Task 25: Pre-Replay Trusted `PluginLoader` (Ordering, CJS/ESM/Dual Interop & Dependency Gate)

**Gates:** `G3`, `P01`, `P02`, `P06`, `P07`, `P09`

**Files:**
- Create: `src/tier2/plugin-loader.ts`
- Test: `test/l1/plugin-loader.test.ts`

**Interfaces:**
- Consumes: `src/core/errors.ts`, `src/core/types.ts`, `node:url`, `node:fs/promises`, `node:crypto`
- Produces:
  - `PluginSpec` (verbatim from `research/05-plugin-ecosystem-audit.md:L282-L290`: `package`, `version`, `fileUrl`, `export?`, `options?`, `integrity?`, `after?`)
  - `KNOWN_PLUGIN_ORDER: readonly string[]` (`mineflayer-pathfinder`, `mineflayer-tool`, `mineflayer-collectblock`, `mineflayer-pvp`, `@nxg-org/mineflayer-util-plugin`, `mineflayer-auto-eat`, `mineflayer-armor-manager`, `mineflayer-web-inventory`, `minecrafthawkeye`)
  - `resolveAndOrderPlugins(specs: readonly PluginSpec[], opts: { trustedRoots: readonly string[]; dedicatedIsolate: boolean }): Promise<ResolvedPluginPlan>` (rejects path escapes, untrusted URLs, semver ranges `^`/`~`/`latest`, version/integrity mismatch, dependency cycles, missing prerequisites like `collectblock` without `pathfinder`+`tool`, or `minecrafthawkeye` in a non-dedicated isolate; imports via `await import(fileUrl)` normalizing CJS/ESM/dual `ns.default ?? ns`; wraps plugins with per-plugin `options` cleanly; forces `{ startOnLoad: false }` for `mineflayer-web-inventory`)
  - `buildCreateBotPluginsMap(plan: ResolvedPluginPlan, adapterPlugins: Record<string, PluginFn>): Record<string, PluginFn>` (non-numeric, non-internal keys in exact topological order)
  - `awaitInjectionAndAssertProviders(bot: Bot, plan: ResolvedPluginPlan, timeoutMs: number): Promise<void>` (waits for complete `inject_allowed` pass, verifies providers e.g. `bot.pathfinder`, `bot.tool`, `bot.collectBlock`, `bot.pvp`, `bot.autoEat`, `bot.armorManager`, throws `PluginBootstrapError` if any required provider is missing)
  - `guardLatePluginLoad(spec: PluginSpec, requiresContinuity: boolean): void` (throws `PluginBootstrapError` if continuity is required; otherwise warns/tags new-work-only and NEVER emits duplicate `login`/`spawn`)

- [ ] **Step 1: Write failing test `test/l1/plugin-loader.test.ts`**
  - **`P01` (Injection trace):** Queue internal plugins + mock CJS, ESM, and dual plugins via `buildCreateBotPluginsMap` → verify exact internal-first then external topological order (`PF → TOOL → CB → PVP → UTIL → AE → ARMOR → WEB → HAWK`), `bot.registry` and `bot.version` exist in every body, and replay does not start until `awaitInjectionAndAssertProviders` resolves.
  - **`P02` (Dependency gate):** Request `collectblock` without `pathfinder`/`tool` → rejects `PluginBootstrapError` before `createBot`. Request explicit order with installed `mineflayer-pathfinder@2.4.5` → `bot.pathfinder` exists immediately with zero duplicate invocations.
  - **`P06` (Late-load policy):** Calling `guardLatePluginLoad(spec, true)` rejects `PluginBootstrapError` with exact package/version/missing-event details.
  - **`P09` (HawkEye isolation):** Request `minecrafthawkeye` with `dedicatedIsolate: false` → rejects `PluginBootstrapError('DEDICATED_ISOLATE_REQUIRED')`.
  - Verify semver ranges (`^2.4.5`), untrusted URLs, and integrity hash mismatches reject before `import()`.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/plugin-loader.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/tier2/plugin-loader.ts`**
  - Implement topological sort respecting both `KNOWN_PLUGIN_ORDER` and explicit `spec.after` edges.
  - Read sibling `package.json` to assert exact resolved `version === spec.version`.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run typecheck; npm run test:l1 -- test/l1/plugin-loader.test.ts`
  - Expected: PASS (`P01`, `P02`, `P06`, `P09`).

- [ ] **Step 5: Commit**
  - `git add src/tier2/plugin-loader.ts test/l1/plugin-loader.test.ts`
  - `git commit -m "feat(v4): implement pre-replay trusted PluginLoader with CJS/ESM interop and dependency gate"`

---

### Task 26: Worker `TaskRunner`, `workflowInterpreterV1` Inline DSL, `src/tasks.ts` & `worker-entry.ts`

**Gates:** `G3`, `P10`, Review Focus #7 (`AbortSignal` across `MessagePort`)

**Files:**
- Modify: `src/tasks.ts`
- Create: `src/tier2/task-runner.ts`
- Create: `src/tier2/worker-entry.ts`
- Test: `test/l1/task-runner-and-rpc.test.ts`

**Interfaces:**
- Consumes: `src/tier2/protocol.ts`, `src/tier2/virtual-nmp-client.ts`, `src/tier2/replay-driver.ts`, `src/tier2/plugin-loader.ts`, `src/core/errors.ts`, `node:worker_threads`
- Produces:
  - `src/tasks.ts` (parent-safe — zero `mineflayer` runtime imports!): `TaskDefinition<A,R,P,M>`, `ModuleRef<D>`, `TaskContext<P,M>`, `TaskHandle<R,P>`, `InlineStep` (`goto` | `dig` | `wait`), `moduleRef<D>(spec)`, `WORKFLOW_INTERPRETER_V1_REF`
  - `src/tier2/task-runner.ts`:
    - `class WorkerTaskRunner`:
      - Loads trusted `ModuleRef` by `file://` URL + integrity check; executes `def.run(ctx, args, localController.signal)`.
      - Drives worker-local `AbortController` exclusively from parent `TASK_CANCEL` envelope (Review Focus #7 — NEVER expects `AbortSignal` over `MessagePort`).
      - Enforces `progress` credit backpressure, allowlisted `callMain(method, ...args)` with per-RPC timeouts/cancellation, and single terminal outcome (`TASK_RESULT` | `TASK_ERROR` | `TASK_CANCELLED`).
      - Built-in `workflowInterpreterV1`: validates every `InlineStep` upfront before execution, constructs worker-local `mineflayer-pathfinder` goals, checks `signal.throwIfAborted()` between steps, stops active goals/controls on cancel.
  - `src/tier2/worker-entry.ts`:
    - Worker thread entry wired to `parentPort`: validates `HELLO`, creates `VirtualNmpClient` + `PluginLoader` + `ReplayDriver` + `WorkerTaskRunner`, responds to `HEARTBEAT`, executes `QUIESCED` cleanup (`clearControlStates`, stop pathfinder/web-inventory/auto-eat, `bot.end('dehydrate')`, reject new writes), and exits cleanly on `DISPOSE`.

- [ ] **Step 1: Write failing test `test/l1/task-runner-and-rpc.test.ts`**
  - **`P10` (RPC, Clone, Cancel, DSL):**
    - Run a typed `TaskDefinition` in a `MessageChannel` pair: assert `progress` streams with credit bounds, `callMain` invokes an allowlisted parent handler and rejects unlisted methods (`ProtocolCapabilityError`), thrown Error arrives as sanitized `WireError`.
    - Trigger `TASK_CANCEL` while task is awaiting a cooperative wait → worker-local `signal.aborted === true`, pending `callMain` aborts, and terminal outcome is `TASK_CANCELLED` (single terminal outcome; late `TASK_RESULT` discarded).
    - Pass unknown `InlineStep` op `{ op: 'eval', code: '...' }` to `workflowInterpreterV1` → rejected upfront before any execution.
    - Verify `import('./dist/tasks.js')` does NOT load `mineflayer` into `require.cache` / module graph.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/task-runner-and-rpc.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/tasks.ts`, `src/tier2/task-runner.ts`, and `src/tier2/worker-entry.ts`**
  - Never serialize functions or `fn.toString()` in `tasks.ts` or `task-runner.ts`.
  - Guarantee `SerializationError` on uncloneable results rather than silent stringification.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build; npm run typecheck; npm run test:l1 -- test/l1/task-runner-and-rpc.test.ts`
  - Expected: PASS (`P10`).

- [ ] **Step 5: Commit**
  - `git add src/tasks.ts src/tier2/task-runner.ts src/tier2/worker-entry.ts test/l1/task-runner-and-rpc.test.ts`
  - `git commit -m "feat(v4): implement WorkerTaskRunner, workflowInterpreterV1 DSL, and worker-entry"`

---

### Task 27: Parent-Side Option A\* `HandoffManager` (State Machine, `S`/`A`/`D` Barriers, Credits & Crash Recovery)

**Gates:** `G3`, `G4`, `G5`, `C02`–`C13`, Review Focus #4

**Files:**
- Create: `src/tier2/handoff-manager.ts`
- Modify: `src/bot/lite-bot.ts` (connect `hydrate()`, `dehydrate()`, and `disconnect()` to `HandoffManager`)
- Test: `test/l2/handoff-state-machine.test.ts`

**Interfaces:**
- Consumes: `src/tier0/*`, `src/recorder/state-recorder.ts`, `src/tier1/scoped-client-proxy.ts`, `src/tier2/protocol.ts`, `src/tier2/launch-spec.ts`, `src/core/memory-accounting.ts`, `src/core/buffer-ownership.ts`
- Produces:
  - `type QuarantineReason = 'needsInventoryResync' | 'corruptJournal' | 'unresolvedProtocolState' | 'legacyTransactionPending'`
  - `interface HandoffManagerOptions { launchSpec: WorkerLaunchSpec; memoryLedger: MemoryLedger; botId: string; inboundCreditWindow: number; outboundCreditWindow: number; maxInFlightBytes: number; bootstrapTimeoutMs: number; readyTimeoutMs: number; drainTimeoutMs: number; heartbeatIntervalMs: number; heartbeatMissLimit: number; crashCloseWindowPolicy: 'none' | 'close-once-if-owned' }`
  - `class HandoffManager`:
    - `readonly state: 'IDLE_TIER0' | 'HYDRATING' | 'ACTIVE_TIER2' | 'DEHYDRATING' | 'CRASH_RECOVERY' | 'DISCONNECTED'`
    - `readonly quarantineReason: QuarantineReason | null`
    - `hydrate<T extends TaskSchema>(options: HydrateOptions<T>): Promise<HydrationHandle<T>>`:
      1. Validate `state === 'IDLE_TIER0'`, `!quarantineReason`, contiguous journal, and reserve `MemoryLedger` upfront.
      2. Allocate `generation = ++g`; synchronously freeze boundary `S` (`recorder.freezeBoundary()`) + live FIFO BEFORE spawning Worker.
      3. Spawn dedicated Worker via `spawnIsolatedWorker`, transfer one `MessagePort`, send `HELLO`, stream `SNAPSHOT_BEGIN` → ordered records → `SNAPSHOT_END(S)` under byte/packet credit flow control.
      4. Stream live FIFO `S+1..A`; quiesce at `A`; await `READY(e, g, A, mutedWatermark, recoveryDigest)`.
      5. In one atomic main-thread turn: apply Tier 1 coexistence (`suspend`/`read-only`/`unmount`), switch `WriteArbiter` lease + `ControlPlane` movement lease to `worker(g)`, set `ACTIVE_TIER2`, post `COMMIT(e, g, A, o)`, then release `A+1..`.
    - `dehydrate(opts?: { timeoutMs?: number; reason?: unknown }): Promise<void>`:
      1. Choose `D = lastSentI`; reject new work; send `DISPOSE`/quiesce request; await `QUIESCED(e, g, D, wMax)`.
      2. Drain accepted output watermark `oD` on `WriteArbiter` + writable stream.
      3. Atomically revoke `g` (`WriteArbiter.setLease({ kind: 'tier0' })`, `ControlPlane.setMovementLease('tier0')`), send `REVOKE(e, g, D, oD)`.
      4. Await `worker.terminate()` (resolving at `exit`), close `MessagePort`, remove all forwarding listeners & timers, release queue buffers & `MemoryLedger` reservations, resume eligible Tier 1 scopes without replay → `IDLE_TIER0`.
    - `recoverFromWorkerFault(cause: unknown): Promise<void>`:
      1. **Synchronously revoke `g` BEFORE awaiting `worker.terminate()`** (`C09`).
      2. Execute protocol-specific recovery (`research/04-worker-bridge-and-handoff.md` §9.3):
         - **CONFIG:** keep Tier 0 config exchanges running; discard partial worker.
         - **Teleport/Movement:** if an authoritative `position` at `i` has no accepted forced `position_look` with `afterIn >= i`, Tier 0 sends ONE authoritative `position_look`; otherwise sends none.
         - **Window/Inventory:** NEVER replay clicks; if container open & no close accepted and policy permits, send at most ONE `close_window`; if full inventory authority cannot be confirmed within deadline, enter `IDLE_TIER0` with `quarantineReason = 'needsInventoryResync'`.
         - **Chat:** mark pending RPC `unknown`; NEVER retry.
      3. Terminate/join Worker, clean ports/listeners/timers, release reservations → `IDLE_TIER0` (recoverable or quarantined).

- [ ] **Step 1: Write failing test `test/l2/handoff-state-machine.test.ts`**
  - Verify full `IDLE_TIER0 → HYDRATING → ACTIVE_TIER2 → DEHYDRATING → IDLE_TIER0` cycle against `LoopbackMcServer` (`1.20.4`, `1.21.4`, `26.1`) using compiled `dist/tier2/worker-entry.js`:
    - Continuous packet flood arriving during Worker startup (`S+1..A`) is delivered to Worker **exact-once** in strict order (`C02`).
    - Zero historical writes leave before `COMMIT`; ordinary write immediately after `COMMIT` reaches server once; reserved packet (`keep_alive`/`tick_end`) from Worker is filtered (`C03`, `C06`).
    - `dehydrate()` drains accepted output, stops physics, terminates Worker (`exit` joined), closes port, removes listeners, returns `IDLE_TIER0` while keeping the **exact same physical socket & epoch** (`C04`, `C13`).
    - Re-hydrating generation `g+1` on the same physical epoch sees Tier 2's prior accepted movements/held-slot changes recorded continuously during `g` (`I6`).

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run build; npm run test:l2 -- test/l2/handoff-state-machine.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/tier2/handoff-manager.ts` and wire into `src/bot/lite-bot.ts`**
  - Enforce timeout escalation on every single barrier wait (bootstrap, snapshot ack, READY, quiesce, drain, exit) → synchronous revoke + `worker.terminate()` + `CRASH_RECOVERY`.
  - Mirror configured PLAY brand/settings/auto-respawn on real leased events; never replay historical copies.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build; npm run typecheck; npm run test:l2 -- test/l2/handoff-state-machine.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/tier2/handoff-manager.ts src/bot/lite-bot.ts test/l2/handoff-state-machine.test.ts`
  - `git commit -m "feat(v4): implement Option A* HandoffManager with S/A/D barriers, credits, and crash recovery"`

---

### Task 28: Full V4 Bridge, Fault-Injection, Reconfiguration & Plugin Conformance Suite (`Gates G3, G4, G5`)

**Gates:** `G3`, `G4`, `G5`, `C01`–`C15`, `I06`–`I13`, `P01`–`P11`, Review Focus #4

**Files:**
- Create: `test/fixtures/tasks/pathfinder-walk.ts` (trusted task module using installed `mineflayer-pathfinder@2.4.5`)
- Create: `test/fixtures/tasks/fault-tasks.ts` (uncaught throw, infinite `while(true){}`, heap exhaustion, external buffer flood, click-in-flight crash, slow consumer)
- Test: `test/l2/bridge-faults-and-reconfig.test.ts` (`C05`, `C07`–`C13`, `I08`–`I13`)
- Test: `test/l2/plugin-hydration-and-pathfinder.test.ts` (`I06`, `I07`, `P03`–`P05`, `P07`–`P11`)

**Interfaces:**
- Consumes: `dist/index.js`, `dist/tasks.js`, `dist/tier2/worker-entry.js`, `mineflayer-pathfinder@2.4.5`, `test/helpers/loopback-server.ts`, `test/helpers/resource-probe.ts`
- Produces: Complete passing automated proof of `G3`, `G4`, `G5` across `1.20.4`, `1.21.1`, `1.21.4`, `1.21.11`, `26.1`.

- [ ] **Step 1: Write `test/fixtures/tasks/pathfinder-walk.ts`, `test/fixtures/tasks/fault-tasks.ts`, and both L2 test suites**
  - **`I07` (Pathfinder block awareness):** Build a tiny deterministic chunk fixture with an open route, a solid stone wall route, water/lava hazard, and a missing-chunk edge. Hydrate with `mineflayer-pathfinder@2.4.5` pre-queued in `options.plugins`. Assert:
    - `bot.blockAt` matches chunk blocks; A* routes cleanly around the wall; missing chunk is NOT treated as walkable air; zero movement packets before `COMMIT`; `dehydrate()` stops A* and leaves zero physics ticks.
  - **`C05` / `I04` (Mid-hydration & mid-crash reconfiguration — Review Focus #4):** Trigger `PLAY → CONFIGURATION → PLAY` during snapshot transfer, during live tail catch-up, during `ACTIVE_TIER2`, and while killing the Worker → assert exact 1 `configuration_acknowledged`, 0 PLAY writes in CONFIGURATION, Worker parser switches on exact `STATE` record, replacement Worker does NOT re-acknowledge.
  - **`C07` / `I10` (Movement crash):** Kill Worker with infinite loop immediately before and after authoritative `position` → assert singular `teleport_confirm`, single authoritative `position_look` completion when missing, zero stale goal replay, physical keepalive uninterrupted.
  - **`C08` / `I11` (Window/chat crash):** Kill Worker mid-click and mid-chat → assert 0 click retries, 0 chat retries, container close at most once if owned, and `quarantineReason === 'needsInventoryResync'` when full `window_items` is withheld (blocking re-hydration until authoritative resync).
  - **`C09` / `C10` / `C11` / `I12` / `I13` (Fault containment, backpressure & rehydration):** Exercise uncaught exception, explicit `process.exit(1)`, infinite loop (terminated by parent heartbeat deadline!), V8 `resourceLimits` heap OOM, external-buffer backpressure flood, and corrupt journal → assert physical socket survives healthy crashes, corrupt journal quarantines, rehydration `g+1` reaches exact protocol state matching an uninterrupted stock reference bot, and `assertResourcesReturned` confirms 0 leaked ports/workers/listeners/timers.
  - **`P04`–`P11` (Plugin gates):** Verify pathfinder/auto-eat/web-inventory/cancel/RPC/remote-effect recovery behaviors on the installed dependency tree and mock harnesses for non-installed optional plugins.

- [ ] **Step 2: Run full V4 verification suite (against compiled `dist/`!)**
  - Run: `npm run build; npm run typecheck; npm run test:l1; npm run test:l2`
  - Expected: 100% PASS across `G0`–`G5`, `C01`–`C15`, `I01`–`I15`, `P01`–`P11`.

- [ ] **Step 3: Fix any surfaced race/bug before proceeding** (never paper over timing races with arbitrary sleeps; fix the underlying barrier/credit invariant).

- [ ] **Step 4: Commit & Chronicle V4 Completion**
  - `git add test/fixtures test/l2/bridge-faults-and-reconfig.test.ts test/l2/plugin-hydration-and-pathfinder.test.ts`
  - `git commit -m "test(v4): pass G3/G4/G5 bridge, reconfiguration, crash recovery, and pathfinder plugin gates"`
  - **Chronicle V4 Exit Gate:** Run `/chronicle:update` (recording any new traps/diffs) + `/chronicle:complete` on V4 → advance to **V5**.

---

# CHRONICLE V5 — `BotPool`, 50-Bot Capacity Proof & Release-Blocker Unlocks (`Gate G6`)

**Version Goal:** Deliver the production multi-bot `BotPool` orchestrator with bounded concurrency & memory admission control, pass 20-bot stress (`I16`), leak soak (`I17`), and the honest 50+ bot production capacity benchmark (`C16`), and unlock the three major deferred protocol/fidelity gates (`HashedSlot` CRC32C for 1.21.5–26.1 clicks, `compact-all` entity mode `U5`, and signed-chat continuation `U13`/`U16`) plus the upstream NMP selectable-deserializer RFC.

---

### Task 29: Multi-Bot `BotPool` Orchestrator (Concurrency, FIFO/Priority Queue, Backpressure & Idle TTL)

**Gates:** `G6` foundation

**Files:**
- Create: `src/bot/bot-pool.ts`
- Modify: `src/index.ts` (export `createBotPool`, `BotPool`, `BotPoolOptions`, `QueueOptions`)
- Test: `test/l1/bot-pool-scheduler.test.ts`

**Interfaces:**
- Consumes: `src/bot/lite-bot.ts`, `src/core/memory-accounting.ts`, `src/core/errors.ts`, `src/core/types.ts`
- Produces:
  - `class BotPoolImpl implements BotPool` (verbatim surface from `research/06-tier1-modules-and-api.md:L753-L765,L925-L945`):
    - `connect(options: ConnectOptions): Promise<LiteBot>` (reserves base Tier 0/journal `MemoryLedger` budget before creating socket; rolls back atomically on failure)
    - `get(botId: string): LiteBot | undefined`
    - `disconnect(botId: string, reason?: unknown): Promise<void>`
    - `close(options?: { timeoutMs?: number; reason?: unknown }): Promise<PoolCloseReport>`
    - Internal scheduler managing:
      - `maxConcurrentWorkers` (default `2`) & `maxConcurrentHydrations <= maxConcurrentWorkers` (default `2`)
      - `discipline: 'fifo'` (monotonic `queueSequence`, rejects `priority` param) or `'priority'` (explicit opt-in; never preempts running tasks)
      - `perBotMaxQueuedTasks`, `maxQueuedTasks`, `maxAdmissionWaiters`, `defaultBackpressure: 'reject' | 'wait'`
      - `defaultWorkerIdleTtlMs` (graceful dehydration through `D` barrier on idle expiry, freeing worker slot; never abrupt kill)
      - Both `admitted` and `result` promises carry internal noop rejection observers so awaiting only one never emits unhandledRejection
      - Exact cancellation phase reporting (`admission` / `queued` / `hydrating` / `running` / `settled`) — never converts unknown remote outcome into `CANCELLED`

- [ ] **Step 1: Write failing test `test/l1/bot-pool-scheduler.test.ts`**
  - Verify `maxConcurrentWorkers: 2` with 6 queued hydrations runs strictly 2 at a time in FIFO `queueSequence` order.
  - Verify `discipline: 'fifo'` rejects a task passing `priority: 10`; `discipline: 'priority'` orders queued tasks by priority then `queueSequence` without preempting active tasks.
  - Verify `backpressure: 'reject'` throws `QueueFullError` when full; `backpressure: 'wait'` parks admission waiter up to `maxAdmissionWaiters` and throws `AdmissionQueueFullError` past cap.
  - Verify cancelling in `admission` and `queued` phases releases reservation immediately with `remoteDisposition: 'not-submitted'`; cancelling in `running` delivers cancel to worker and preserves `unknown` if worker exits mid-flight.
  - Verify `defaultWorkerIdleTtlMs` dehydrates idle bot gracefully and frees worker slot for waiting bots.
  - Verify `MemoryBudgetError` blocks hydration admission when `poolLimits` or `perBotLimits` would be exceeded while leaving existing Tier 0 sockets unaffected.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/bot-pool-scheduler.test.ts`
  - Expected: FAIL (`Cannot find module`)

- [ ] **Step 3: Implement `src/bot/bot-pool.ts` and export in `src/index.ts`**
  - Keep reserved Tier 0 liveness completely outside queue backpressure.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build; npm run typecheck; npm run test:l1 -- test/l1/bot-pool-scheduler.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/bot/bot-pool.ts src/index.ts test/l1/bot-pool-scheduler.test.ts`
  - `git commit -m "feat(v5): implement multi-bot BotPool orchestrator with bounded concurrency, backpressure, and TTL"`

---

### Task 30: Multi-Bot 20-Bot Stress (`I16`), Leak Soak (`I17`) & Real 50+ Bot Capacity Benchmark (`C16`, `Gate G6`)

**Gates:** `G6`, `I16`, `I17`, `C16`

**Files:**
- Test: `test/l2/stress-and-soak.test.ts` (`I16`, `I17`)
- Create: `scripts/benchmark-50bots.mjs` (production-router Tier 0 + real `PassiveStateRecorder` + required control packets + activation bursts at N=1, 10, 25, 50 bots)
- Create: `benchmarks/v5-capacity-report.md` (published honest results — RSS, `heapUsed`, `heapTotal`, `external`, `arrayBuffers`, hydration latency, soak trends; zero unverified claims)

**Interfaces:**
- Consumes: `dist/index.js`, `dist/tasks.js`, `dist/tier2/worker-entry.js`, `test/helpers/loopback-server.ts`, `test/helpers/resource-probe.ts`
- Produces: Empirical evidence for `G6` (`I16`, `I17`, `C16`) and data-driven decision on whether a small preloaded warm worker pool (`W <= 2`) is justified.

- [ ] **Step 1: Write `test/l2/stress-and-soak.test.ts`**
  - **`I16` (20-bot multi-fault stress):** Connect `bot00..bot19` to `LoopbackMcServer` with distinct chunk/window fixtures, `maxConcurrentWorkers: 2`, hydrate all, inject faults on bots `4` (uncaught throw), `7` (infinite loop), `12` (heap limit), stall consumer on `bot8`, dehydrate all, repeat across cycles. Assert: zero cross-bot state/listener leakage, exactly 20 liveness owners, killed bots recover independently, final server clients/workers/ports return strictly to baseline.
  - **`I17` (Soak & leak loop):** 100 Tier 1 mount/unmount cycles + 25 Tier 2 hydrate→activate→dehydrate cycles (alternating graceful and forced termination). Assert owned listener/timer/port/worker counts return strictly to baseline EVERY cycle, and after GC checkpoints retained `heapUsed`/`external` show no monotonic per-cycle leak beyond reviewed tolerance (separating retained allocator RSS pages from V8 heap leaks).

- [ ] **Step 2: Write & run `scripts/benchmark-50bots.mjs` (`C16`)**
  - Run separate server child process sending realistic `login`, `position`, `window_items`, 49 schema-valid `map_chunk` packets, periodic `keep_alive`, `tick_end`, and chunk batches.
  - Measure N=1, 10, 25, **50** connected `LiteBot` instances on the real `PreProtodefRouter` + `PassiveStateRecorder` (both in-memory and `AppendOnlyChunkStore` spill) + 50-bot activation bursts (`maxConcurrentWorkers: 2`) over repeated soak cycles.
  - Record exact `rss`, `heapUsed`, `heapTotal`, `external`, `arrayBuffers`, CPU time, and p50/p95/p99 hydration latency into `benchmarks/v5-capacity-report.md` with host caveats.
  - *(Optional conditional evaluation)* Only if `benchmarks/v5-capacity-report.md` shows cold Worker startup latency is a bottleneck AND retained RSS fits budget, benchmark a bounded warm pool (`W = 1..2`, clean session-only disposal) behind an opt-in flag; otherwise keep cold dedicated Worker as the sole production mode.

- [ ] **Step 3: Run tests & benchmark**
  - Run: `npm run build; npm run test:l2 -- test/l2/stress-and-soak.test.ts; node scripts/benchmark-50bots.mjs`
  - Expected: `I16` & `I17` PASS with zero handle/listener/worker leaks; `benchmarks/v5-capacity-report.md` generated with verified JSON + summary metrics.

- [ ] **Step 4: Commit**
  - `git add test/l2/stress-and-soak.test.ts scripts/benchmark-50bots.mjs benchmarks/v5-capacity-report.md`
  - `git commit -m "test(v5): pass I16/I17 multi-bot stress/soak and publish 50-bot C16 capacity benchmark"`

---

### Task 31: Release-Blocker Unlock — Verified `HashedSlot` CRC32C Adapter (`1.21.5–26.1`)

**Gates:** Synthesis §5.3 #4, Report 06 §4.6 & §13.2 release blocker

**Files:**
- Modify: `src/tier1/hashed-slot.ts` (implement `Crc32cHashedSlotAdapter` + pure Castagnoli CRC32C implementation matching Mojang's `HashOps` canonical encoding)
- Modify: `src/tier1/modules/chest.ts` (enable component-bearing clicks on `1.21.5–26.1` when `Crc32cHashedSlotAdapter` is wired & version-verified)
- Modify: `src/tier2/mineflayer-adapters.ts` (install `window_click` outbound `HashedSlot` serializer adapter so Tier 2 Mineflayer clicks on `1.21.5–26.1` emit valid CRC32C hashes and absent `undefined` empty cursors instead of `prismarine-item`'s broken `{ itemId: 0, hash: 0 }` shape!)
- Test: `test/l1/hashed-slot-crc32c.test.ts` (version-tagged known-answer test vectors!)

**Interfaces:**
- Consumes: `minecraft-data@3.119.0`, `prismarine-item@1.18.0`
- Produces:
  - `crc32cSignedInt32(bytes: Uint8Array): number` (Castagnoli polynomial `0x82F63B78`, signed 32-bit integer)
  - `class Crc32cHashedSlotAdapter implements SlotHashAdapter` (encodes canonical Mojang `HashOps` representation — tags for empty, map, list, boolean, byte/short/int/long/float/double, byte/int/long arrays, string — producing exact per-component `i32` hashes, returning `undefined` for empty/null stacks, and preserving `removeComponents`)

- [ ] **Step 1: Acquire & lock version-tagged known-answer test vectors (MANDATORY BEFORE ENABLING CLICKS)**
  - Capture or derive verified vanilla `1.21.5`, `1.21.11`, and `26.1` known-answer vectors covering:
    1. Absent/empty cursor (`null` → `undefined`, NOT `{ itemId: 0, itemCount: 0 }`)
    2. Plain stack with zero components (`stone`, count 1)
    3. Primitive component (`max_damage: 100`, `damage: 5`, `unbreakable`)
    4. Nested map/list components (`enchantments`, `attribute_modifiers`, `custom_data` compound)
    5. Text/NBT components (`custom_name`, `item_name`, `lore` list, empty list)
    6. Removed default components (`removeComponents: ['attribute_modifiers']`)
  - *(Hard safety rule)* If any vector cannot be independently confirmed against vanilla/reference server behavior, keep that component type explicitly blocked (`MissingHashAdapterError`) rather than guessing!

- [ ] **Step 2: Write failing test `test/l1/hashed-slot-crc32c.test.ts`**
  - Assert every known-answer vector matches expected `i32` hash across `1.21.5`, `1.21.11`, `26.1`, and round-trips cleanly through NMP's `createSerializer(isServer: false)` → `createDeserializer(isServer: true)` for `window_click`.

- [ ] **Step 3: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/hashed-slot-crc32c.test.ts`
  - Expected: FAIL (`MissingHashAdapterError`)

- [ ] **Step 4: Implement `Crc32cHashedSlotAdapter` and wire into Tier 1 `chest.ts` & Tier 2 `mineflayer-adapters.ts`**

- [ ] **Step 5: Verify tests pass**
  - Run: `npm run build; npm run typecheck; npm run test:l1 -- test/l1/hashed-slot-crc32c.test.ts; npm run test:l1 -- test/l1/tier1-modules.test.ts`
  - Expected: PASS (general component clicks now verified & unlocked for tested versions).

- [ ] **Step 6: Commit**
  - `git add src/tier1/hashed-slot.ts src/tier1/modules/chest.ts src/tier2/mineflayer-adapters.ts test/l1/hashed-slot-crc32c.test.ts`
  - `git commit -m "feat(v5): verify HashedSlot CRC32C with known-answer vectors and unlock 1.21.5-26.1 component clicks"`

---

### Task 32: `compact-all` Entity Compaction Mode & Golden Equivalence (`U5`)

**Gates:** `U5`, Synthesis §5.2 #2

**Files:**
- Modify: `src/recorder/entity-store.ts` (implement `'compact-all'` folding with automatic raw fallback on any unrecognized/mismatching packet)
- Modify: `src/tier2/replay-driver.ts` (emit compacted entity pose/metadata/equipment/attributes/effects/relations when mode is `'compact-all'`)
- Test: `test/l2/entity-compact-all-equivalence.test.ts` (`U5`)

**Interfaces:**
- Consumes: `src/recorder/types.ts`, `src/tier2/replay-driver.ts`, `mineflayer@4.39.0`
- Produces:
  - Folded entity reducer handling `spawn_entity`, `spawn_entity_experience_orb`, `rel_entity_move`, `entity_move_look`, `entity_look`, `entity_head_rotation`, `entity_teleport`, `sync_entity_position`, `entity_velocity`, `entity_metadata` (keyed patch/merge, never latest-raw-only), `entity_equipment` (keyed by slot, pre-parse cloned), `update_attributes`, `entity_effect`/`remove_entity_effect`, `set_passengers`, `attach_entity`, `entity_destroy` (incarnation bump), plus automatic raw fallback if any packet lacks a verified folder.

- [ ] **Step 1: Write failing test `test/l2/entity-compact-all-equivalence.test.ts`**
  - Across `1.20.4`, `1.21.1`, `1.21.4`, `1.21.11`, `26.1`:
    - Generate a 10,000-packet entity stream (players, mobs, minecarts, 5,000 relative moves, teleports, `sync_entity_position`, multi-key metadata patches, multi-slot equipment swaps, attributes, potion effects, passengers, and ID reuse).
    - Feed the full uncompacted journal to Reference Bot A; feed `'compact-all'` compacted snapshot to Hydrated Bot B.
    - Assert exact equality of: all live entity IDs, types, UUIDs, final `(x, y, z, vx, vy, vz, yaw, pitch, headYaw)`, every metadata key & component value, all 6 equipment slots, attributes/modifiers, active effects, passengers, and player-info entries — while verifying memory stored by `'compact-all'` stays `O(live_entities)` rather than `O(move_packets)`!
    - Inject an unknown/unmodeled entity packet → verify automatic fallback to `rawFallback` without losing fidelity.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l2 -- test/l2/entity-compact-all-equivalence.test.ts`
  - Expected: FAIL (`ProtocolCapabilityError: compact-all not implemented`)

- [ ] **Step 3: Implement `'compact-all'` in `src/recorder/entity-store.ts` and wire replay emission in `src/tier2/replay-driver.ts`**

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build; npm run typecheck; npm run test:l2 -- test/l2/entity-compact-all-equivalence.test.ts`
  - Expected: PASS (`U5`).

- [ ] **Step 5: Commit**
  - `git add src/recorder/entity-store.ts src/tier2/replay-driver.ts test/l2/entity-compact-all-equivalence.test.ts`
  - `git commit -m "feat(v5): implement compact-all entity reducer with U5 golden equivalence and raw fallback"`

---

### Task 33: Signed-Chat Continuation (`U13`, `U16`) & Upstream NMP Hook Proposal

**Gates:** `U13`, `U16`, Synthesis §5.2 #1

**Files:**
- Modify: `src/tier0/chat-service.ts` (full `ChatProtocolState` export/import + deterministic session index/last-signature/last-seen/checksum continuation)
- Test: `test/l1/signed-chat-continuation.test.ts` (`U13`, `U16`)
- Create: `docs/upstream-nmp-hook-rfc.md` (minimal upstream `minecraft-protocol` PR design for `createDeserializer` factory / pre-ProtoDef `packetBuffer` hook to eventually retire private `Client` pipe rebinding)

**Interfaces:**
- Consumes: `src/tier0/chat-service.ts`, `src/recorder/types.ts` (`ChatProtocolState`)
- Produces:
  - Verified deterministic `ChatProtocolState` persistence & continuation across hydration/dehydration without historical ACKs or duplicate message indices (with explicit unsupported error when auth context is unavailable — never faking signatures).

- [ ] **Step 1: Write failing test `test/l1/signed-chat-continuation.test.ts`**
  - Using canned deterministic RSA/Ed25519 key & session fixtures (zero live Mojang network calls) across `1.20.4`, `1.21.4`, `1.21.5`, `26.1`:
    - Send 25 signed messages (filling the 20-entry last-seen invalidation ring to capacity).
    - Export `ChatProtocolState`, hydrate/restore, and send message #26 + a signed command.
    - Assert: preserved `session.uuid`, strictly incremented `session.index` (`25 -> 26`, never reused), matching `lastSignature` & 1.21.5+ `checksum`, **0** historical `message_acknowledgement` duplicates, preserved 1024-entry report history, and clear `ProtocolCapabilityError` when signing keys are deliberately absent.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run test:l1 -- test/l1/signed-chat-continuation.test.ts`
  - Expected: FAIL on missing continuation assertions.

- [ ] **Step 3: Complete `ChatProtocolState` continuation in `src/tier0/chat-service.ts` and draft `docs/upstream-nmp-hook-rfc.md`**

- [ ] **Step 4: Run full V5 verification suite**
  - Run: `npm run build; npm run typecheck; npm run test:l1; npm run test:l2`
  - Expected: 100% PASS across `G0`–`G6`, `U1`–`U13`, `U01`–`U18`, `I01`–`I17`, `C01`–`C16`, `P01`–`P11`, and `HashedSlot` KATs.

- [ ] **Step 5: Commit & Chronicle V5 Completion**
  - `git add src/tier0/chat-service.ts test/l1/signed-chat-continuation.test.ts docs/upstream-nmp-hook-rfc.md`
  - `git commit -m "feat(v5): verify signed-chat continuation (U13/U16) and document upstream NMP hook RFC"`
  - **Chronicle V5 Exit Gate:** Run `/chronicle:update` + `/chronicle:complete` on V5 → advance to **V6**.

---

# CHRONICLE V6 (`v1.0.0`) — Real-Server L3 E2E, Live Proxy/Auth, Packaging, CI & Production Release (`Gates G7, G8, G9`)

**Version Goal:** Prove real-world server fidelity (Vanilla/Paper/Minestom L3 E2E + live proxy/Microsoft auth + proxy transfer `U9`), validate the exact packed npm tarball on fresh consumers across Windows & Linux and Node 22/24/26 (`Pkg P01`–`Pkg P07`), stand up the complete offline CI matrix, perform the honest Claim Audit (`G9`), and ship `mineflayer-lite` `v1.0.0`.

---

### Task 34: Opt-In L3 Real-Server E2E Harness (Vanilla / Paper / Minestom — `Gate G7`)

**Gates:** `G7`, `U9` (reconfiguration/transfer)

**Files:**
- Create: `test/l3/server-runner.ts` (launches pre-provisioned local Vanilla / Paper / Minestom JARs from a read-only SHA-256-verified artifact manifest on `127.0.0.1`, offline mode, fixed seed, tiny view distance, zero Internet/metrics, hard process-tree kill & reap on exit)
- Test: `test/l3/real-server-e2e.test.ts`

**Interfaces:**
- Consumes: `dist/index.js`, `dist/tasks.js`, `process.env.RUN_REAL_SERVER_E2E`, `process.env.L3_ARTIFACT_MANIFEST`
- Produces:
  - Explicit tri-state runner reporting `PASS` | `FAIL` | `NOT_PROVISIONED` (NEVER skips silently as pass when JAR/JDK cache is absent; never downloads JARs inside a test job).

- [ ] **Step 1: Write `test/l3/server-runner.ts` and `test/l3/real-server-e2e.test.ts`**
  - Verify artifact manifest SHA-256 before spawning Java; if `RUN_REAL_SERVER_E2E !== '1'` or manifest absent, emit explicit structured `NOT_PROVISIONED` report (exit code configurable for CI vs local).
  - When provisioned, run against Vanilla / Paper / Minestom across supplied target versions (`1.20.4`, `1.21.1`, `1.21.4`, `1.21.11`, `26.1`):
    - Tier 0 idle liveness for 60s (assert 0 kicks, `tick_end` + `chunk_batch_received` + `player_loaded` accepted by real server).
    - Tier 1 chat, chest open/click/close (including `1.21.5+` component item clicks via `Crc32cHashedSlotAdapter`!), auto-respawn on `/kill`.
    - Tier 2 cold hydration → `mineflayer-pathfinder` walk around real solid wall (assert observed server-accepted coordinates, not just A* output) → dehydrate → Worker crash containment (infinite loop killed while bot remains connected to real server!) → re-hydrate → clean shutdown.
    - Archive server logs + client packet trace on failure (and record any Paper anti-cheat observations without claiming bypass).

- [ ] **Step 2: Run L3 verification**
  - Local without JARs: `node --test test/l3/real-server-e2e.test.ts` → verify explicit `NOT_PROVISIONED` output (zero silent pass).
  - With pre-provisioned local Vanilla/Paper/Minestom JARs: `RUN_REAL_SERVER_E2E=1 L3_ARTIFACT_MANIFEST=./l3-cache/manifest.json node --test test/l3/real-server-e2e.test.ts` → verify `PASS` for every claimed deployment version.

- [ ] **Step 3: Commit**
  - `git add test/l3/server-runner.ts test/l3/real-server-e2e.test.ts`
  - `git commit -m "test(v6): add opt-in L3 real-server E2E suite (Vanilla/Paper/Minestom, explicit NOT_PROVISIONED)"`

---

### Task 35: Live Proxy, Live Microsoft Auth & Proxy-Transfer (`U9`) Validation Harness

**Gates:** `G7`, `U9`, Synthesis §5.3

**Files:**
- Create: `test/l3/live-proxy-auth-and-transfer.test.ts` (opt-in `RUN_LIVE_PROXY_AUTH_E2E=1`, explicit `NOT_PROVISIONED` when credentials/proxy endpoints are absent; zero secrets committed to repo!)

**Interfaces:**
- Consumes: `dist/index.js`, `src/transport/*`
- Produces: Live empirical verification of SOCKS5/SOCKS5h/HTTP CONNECT game + Microsoft auth proxy routing, per-account `profilesFolder` isolation, and Velocity/Bungee/Paper transfer (`start_configuration` & `transfer` intent `3`).

- [ ] **Step 1: Write `test/l3/live-proxy-auth-and-transfer.test.ts`**
  - Verify live SOCKS5h + HTTP `CONNECT` proxy connects to an authorized test server while external IP matches proxy IP (0 direct packets from host IP).
  - Verify live Microsoft auth routes every Live/Xbox/Java token request strictly through the proxy; point auth proxy to a closed port and assert fail-closed rejection with 0 direct fallback.
  - Verify two Microsoft accounts refresh concurrently under distinct `profilesFolder` paths with zero cache corruption.
  - Verify Velocity/Bungee/Paper transfer (`U9`): `start_configuration → finish → login`, `transfer → end → handshake intent 3` with preserved cookies, and zero cross-server registry/chunk/entity/window leakage.

- [ ] **Step 2: Execute opt-in live verification (maintainer-supplied endpoints/accounts) and record results**
  - Record exact PASS / `NOT_PROVISIONED` table for the G9 support matrix.

- [ ] **Step 3: Commit**
  - `git add test/l3/live-proxy-auth-and-transfer.test.ts`
  - `git commit -m "test(v6): add opt-in live proxy, Microsoft auth, and U9 proxy-transfer validation suite"`

---

### Task 36: Packaging, Dev-Worker & Fresh-Consumer Tarball Suite (`Gate G8`, `Pkg P01`–`Pkg P07`)

**Gates:** `G8`, Packaging `Pkg P01`–`Pkg P07`

**Files:**
- Create: `scripts/check-package.mjs`
- Test: `test/packaging/package-validation.test.ts`

**Interfaces:**
- Consumes: `package.json`, `tsconfig.json`, `scripts/copy-assets.mjs`, `dist/**`, `assets/**`
- Produces: Complete automated enforcement of `research/08-prior-art-testing-and-packaging.md` §3.7 (`P01`–`P07`):
  - **`Pkg P01` (Type/build):** Delete `dist/`, run `npm run build` and `npm run typecheck`; assert `.js`, `.d.ts`, `.js.map` exist for all entries and build is clean.
  - **`Pkg P02` (Dev workers):** Start real Worker handshake + `1.21.4` hydration smoke using `tsx-dev`, `ts-node-dev`, and `compiled` launch specs; assert no recursive preload and exact `.ts` vs `.js` worker entry used.
  - **`Pkg P03` (Dist worker & assets):** Execute `node --enable-source-maps dist/index.js` from an unrelated CWD and from a path containing spaces & non-ASCII characters (e.g. `tmp/space dir αβγ`); assert `dist/tier2/worker-entry.js` starts and `assets/manifest.json` SHA-256 matches without `NODE_OPTIONS`.
  - **`Pkg P04` (Tarball contents):** Parse `npm pack --json --dry-run`; assert `dist/tier2/worker-entry.js`, declarations, maps, and allowlisted assets ARE present; assert `research/`, `test/`, `.chronicle/`, `session-*.md`, `.auth-cache/`, `node_modules/`, logs, and JARs are STRICTLY EXCLUDED.
  - **`Pkg P05` (Installed fresh consumer):** Pack `.tgz`, install into a brand-new temp consumer directory with spaces in its path, run public ESM API + `LiteBot` login/hydrate/dehydrate against `LoopbackMcServer` on `26.1`; assert undocumented deep imports (`mineflayer-lite/dist/tier0/...`) are blocked by `exports`.
  - **`Pkg P06` (Consumer types & interop):** Compile a fresh consumer `tsconfig.json` (`NodeNext`) importing `mineflayer-lite` + `mineflayer-lite/tasks` + `mineflayer-pathfinder` types; verify runtime dynamic `import(fileUrl)` loads CJS, ESM, and dual plugins + named `import { ProxyAgent } from 'proxy-agent'`.
  - **`Pkg P07` (Reproducibility):** Pack twice from clean build and assert normalized file list & content hashes are identical.

- [ ] **Step 1: Write `scripts/check-package.mjs` and `test/packaging/package-validation.test.ts`**
- [ ] **Step 2: Run packaging validation suite**
  - Run: `npm run build; npm run typecheck; node --test test/packaging/package-validation.test.ts`
  - Expected: `Pkg P01`–`Pkg P07` 100% PASS on Windows (and Linux in CI).
- [ ] **Step 3: Commit**
  - `git add scripts/check-package.mjs test/packaging/package-validation.test.ts`
  - `git commit -m "test(v6): pass Pkg P01-P07 build, dev-worker, tarball, and fresh-consumer validation"`

---

### Task 37: Full Offline CI Matrix, Honest Documentation, Final Claim Audit (`Gate G9`) & `v1.0.0` Release

**Gates:** `G8`, `G9`

**Files:**
- Create: `.github/workflows/ci.yml`
- Create: `README.md`
- Create: `LICENSE`
- Create: `docs/COMPATIBILITY_MATRIX.md`
- Modify: `package.json` (set final verified version `1.0.0`, repository/bugs/homepage/license metadata)

**Interfaces:**
- Consumes: All verified test outputs from V2–V6 (`G0`–`G8`)
- Produces:
  - `.github/workflows/ci.yml` implementing every CI job in `research/08-prior-art-testing-and-packaging.md` §4 (`pr-static`, `pr-l2`, `pr-pack`, `pr-dev-runner`, `nightly-protocol`, `nightly-soak`, `weekly-real-e2e`, `release-stress`, `dependency-candidate`) with offline dependency restoration & artifact uploads on failure.
  - `docs/COMPATIBILITY_MATRIX.md` & `README.md` passing **Gate `G9` (Claim Review)**:
    - Names exact pinned package versions (`mineflayer@4.39.0`, `minecraft-protocol@1.68.0`, `minecraft-data@3.119.0`) and exact tested Minecraft versions (`1.20.4`, `1.21.1`, `1.21.4`, `1.21.11`, `26.1` + `1.20.2`/`1.21.3` boundaries).
    - Maps every gate (`G0`–`G9`, `U1`–`U13`, `C01`–`C16`, `P01`–`P11`, `Pkg P01`–`P07`) to real recorded pass/fail/`NOT_PROVISIONED` evidence.
    - Explicitly lists every honest limitation and **forbids unsupported claims** (no "100% arbitrary plugin compatibility", no "100% immediate Worker OS RSS reclamation", no "anti-cheat bypass guarantee", no unmeasured bot-count claims, no silent proxy fallback).

- [ ] **Step 1: Write `.github/workflows/ci.yml`, `README.md`, `docs/COMPATIBILITY_MATRIX.md`, and `LICENSE`**
- [ ] **Step 2: Run the entire local verification battery end-to-end**
  - Run: `npm run build; npm run typecheck; npm run test:l1; npm run test:l2; node --test test/packaging/package-validation.test.ts; npm pack --dry-run`
  - Expected: Every single gate passes with exit code `0`, zero warnings on tarball contents, and zero unbacked claims in `README.md` / `docs/COMPATIBILITY_MATRIX.md`.
- [ ] **Step 3: Commit, Seal Chronicle V6 & Tag `v1.0.0`**
  - `git add .github/workflows/ci.yml README.md docs/COMPATIBILITY_MATRIX.md LICENSE package.json`
  - `git commit -m "chore(v6): add CI matrix, verified compatibility docs, and release mineflayer-lite v1.0.0"`
  - Run `/chronicle:update` + `/chronicle:complete` on V6 with full verification evidence.
  - *(Only when user explicitly approves publication)* `git tag v1.0.0` and `npm publish`.

---

## Master Gate Traceability Matrix (Zero-Gap Audit)

Every single gate from `research/00-MASTER-SYNTHESIS.md` and reports `03`, `04`, `05`, `06`, `08` maps directly to a concrete Task and Chronicle Version:

| Gate Suite | Gate IDs | Owning Task(s) | Chronicle Version |
|---|---|---|---|
| **Master Release Gates (Report 08 §5)** | `G0` Foundations | Tasks 1–3, 8, 11, 13–14, 16 | V2–V3 |
| | `G1` Tier 0 Protocol | Tasks 4–7, 12 | V2 |
| | `G2` Scoped Tier 1 | Tasks 13–15, 20 | V3 |
| | `G3` Cold Hydration | Tasks 21–26, 28 | V4 |
| | `G4` Handoff / Dehydration | Tasks 27–28 | V4 |
| | `G5` Crash Recovery | Tasks 27–28 | V4 |
| | `G6` Multi-Bot / Resources | Tasks 29–30 | V5 |
| | `G7` Real-Server / Live Proxy & Auth | Tasks 34–35 | V6 |
| | `G8` Packaging / CI | Tasks 36–37 | V6 |
| | `G9` Claim Review / Docs | Task 37 | V6 |
| **L1 Unit Gates (Report 08 §2.3)** | `U01`–`U05` Scoped Proxy | Task 13 | V3 |
| | `U06`–`U09` Recorder & FIFO | Tasks 9–11 | V2 |
| | `U10`–`U11` SRV & Proxy URI | Task 16 | V3 |
| | `U12`–`U13` JSON & NBT Chat | Task 14 | V3 |
| | `U14`–`U15` Goldens & Buffers | Task 3 | V2 |
| | `U16` Signed Chat Chain | Tasks 7, 33 | V2, V5 |
| | `U17` Durability Adversaries | Task 8 | V2 |
| | `U18` Input / Memory Bounds | Tasks 2–4, 8, 14 | V2–V3 |
| **Recorder Gates (Report 03 §6)** | `U1`–`U2` Raw Coords & Multi-Block | Tasks 3, 9–10 | V2 |
| | `U3`–`U4` Config/Registry & Spawn Race | Tasks 11–12, 24 | V2, V4 |
| | `U5` Entity `compact-all` Equivalence | Task 32 | V5 |
| | `U6`–`U8`, `U10` Inv/Scores/Respawn/Transients | Tasks 10–11, 23–24 | V2, V4 |
| | `U9` Proxy Transfers (Velocity/Bungee/Paper) | Tasks 19, 34–35 | V3, V6 |
| | `U11`–`U12` Bounded Storage & Unknown Channels | Tasks 8–9, 11 | V2 |
| | `U13` Signed-Chat Continuation | Task 33 | V5 |
| **Bridge Gates (Report 04 §12.2)** | `C01`–`C15` Bridge, Barriers, Reconfig, Faults | Tasks 5–7, 12, 21–22, 27–28 | V2, V4 |
| | `C16` 50-Bot Topology & Capacity | Task 30 | V5 |
| **L2 Integration Gates (Report 08 §2.6)** | `I01`–`I04` Tier 0 Multi-Version Protocol | Task 12 | V2 |
| | `I05`, `I14`, `I15` Tier 1, Chat/NBT & Fake Proxy | Tasks 17, 20 | V3 |
| | `I06`–`I13` Hydration, Pathfinder, Faults & Recovery | Tasks 27–28 | V4 |
| | `I16`–`I17` 20-Bot Stress & Leak Soak | Task 30 | V5 |
| **Plugin Gates (Report 05 §7)** | `P01`–`P11` Plugin Order, Isolation, RPC & Recovery | Tasks 23–26, 28 | V4 |
| **Release Blocker (Report 06 §4.6)** | `HashedSlot` CRC32C (`1.21.5–26.1`) | Task 15 (guard) → Task 31 (unlock) | V3 → V5 |
| **Packaging Gates (Report 08 §3.7)** | `Pkg P01`–`Pkg P07` Build, Workers, Tarball & Consumer | Tasks 1, 21, 36–37 | V2, V4, V6 |
