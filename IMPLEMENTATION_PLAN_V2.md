# `mineflayer-lite` v2.0.0 Master Implementation Plan (Chronicle V7 → V13)

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Every task MUST preserve all `v1.0.0` invariants in `.chronicle/projects/mineflayer-lite/master_evolution.md` and `.chronicle/projects/mineflayer-lite/graveyard_of_traps.md`, and keep all 76 existing `v1.0.0` L1/L2 tests + 4 packaging tests passing with zero regressions.

**Goal:** Evolve `mineflayer-lite` from `v1.0.0` (single-process 3-tier engine) into `v2.0.0` — an industrial-scale Minecraft Java Edition bot platform adding Tier 0 rate-limiting, content-addressed cross-bot shared chunks, `.mflite` crash flight recording, expanded zero-Mineflayer Tier 1 modules, fail-closed proxy pools + encrypted staggered Microsoft auth + automatic server transfer (`U9`), zero-copy `SharedArrayBuffer` Worker bridge + optional Rust (`napi-rs`) native acceleration, real-server L3 + complex `HashedSlot` KATs + ecosystem plugin pack + protocol drift guard, multi-process fleet sharding (`ClusterPool`) + rolling OS-RSS recycling + observability + `node:sqlite` shared `WorldDB` + `SwarmBrain` work-stealing DAG, and a cross-language REST/WS/gRPC daemon + Python SDK + `mflite` CLI/TUI + live 2D minimap & offline visual replay simulator.

**Architecture:** Strictly additive, layered expansion over `v1.0.0`'s proven **Option A\*** core. Every existing public API (`createLiteBot`, `createBotPool`, `LiteBot`, `BotPool`, `mineflayer-lite/tasks`, `Crc32cHashedSlotAdapter`) remains 100% backward-compatible. New capabilities plug cleanly into existing seams (`ChunkStore`, `WriteArbiter`, `Tier0ControlPlane`, `Tier1Module`, `HandoffManager`, `BotPool`, `SlotHashAdapter`) without ever pulling `mineflayer` or `prismarine-chat` into parent runtime code or breaking zero-network L1/L2 offline testing.

**Tech Stack:**
- **Core Runtime:** Node.js `>=22` (ESM-only, `tsc` + `NodeNext`, strict TypeScript, zero bundler), built-in `node:sqlite` (`DatabaseSync` with WAL), `node:worker_threads` (`SharedArrayBuffer`, `Atomics`), `node:child_process` (`fork`), `node:http`, `node:crypto` (`AES-256-GCM`, `scrypt`, `SHA-256`), `node:zlib`.
- **Pinned Minecraft Stack (unchanged from `v1.0.0` unless explicitly tested by Task 58 Drift Guard):** `mineflayer@4.39.0`, `minecraft-protocol@1.68.0`, `minecraft-data@3.119.0`, `prismarine-world@3.7.0`, `prismarine-chunk@1.41.0`, `prismarine-registry@1.12.0`, `prismarine-chat@1.13.0`, `prismarine-item@1.18.0`, `socks@2.8.11`, `proxy-agent@8.0.3`, optional peer `mineflayer-pathfinder@2.4.5`.
- **Optional Acceleration / Ecosystem Addons:** Optional workspace Rust N-API package `native/` (`napi-rs` + `crc32c` + `flate2`/`libdeflate` + `sha2`, always optional with 100% identical pure-JS fallback); zero-dependency HTTP/WS daemon (RFC 6455 WebSocket framing built cleanly in TS or optional pinned `ws` — locked below); zero-bundler vanilla ESM + HTML5 `<canvas>` dashboard UI.

**Baseline & Chronicle Authority (Executors MUST read alongside each task):**
- Completed `v1.0.0` plan & traceability: `IMPLEMENTATION_PLAN.md`
- Verified `v1.0.0` compatibility & honesty ledger: `docs/COMPATIBILITY_MATRIX.md`
- Upstream NMP RFC: `docs/upstream-nmp-hook-rfc.md`
- V5 50-bot empirical baseline: `benchmarks/v5-capacity-report.md`
- Chronicle vault (currently at `active_version: 7`): `.chronicle/projects/mineflayer-lite/master_evolution.md`, `.chronicle/projects/mineflayer-lite/graveyard_of_traps.md`, `.chronicle/projects/mineflayer-lite/versions/v6.md`

---

## Locked Architectural Decisions (v2.0.0 Defaults)

Override any of these before starting Task 38 if you want a different tradeoff:

1. **Zero Mandatory Native Dependencies for Core Install:** Core `mineflayer-lite` remains 100% pure TypeScript/ESM with zero `node-gyp` or `cargo` requirement at `npm install` time. `WorldDB` uses Node 22+'s built-in `node:sqlite`, and Rust acceleration lives in an optional package (`@mineflayer-lite/native` in `native/`) with automatic detection + `MFLITE_DISABLE_NATIVE=1` override + bit-exact pure-JS fallback.
2. **Zero-Bundler Dashboard & Minimal Runtime Dependencies:** The live 2D fleet minimap and `.mflite` visual replay UI ship as clean static HTML/CSS/vanilla-ESM `<canvas>` files in `assets/dashboard/` copied by `scripts/copy-assets.mjs` (no React/Webpack/Vite build chain). The daemon uses Node's built-in `node:http` + a minimal RFC 6455 WebSocket framer in `src/daemon/ws-hub.ts` (avoiding dependency bloat).
3. **Fail-Closed Security Everywhere:**
   - `ProxyPoolManager` defaults to `directFallbackPolicy: 'never'` — full proxy pool exhaustion rejects `ConnectError('PROXY_POOL_EXHAUSTED')`, never leaks the host IP.
   - `TokenVault` encrypts all Microsoft/Xbox/Java auth artifacts at rest with AES-256-GCM + random 12-byte IV + 16-byte auth tag; refuses plaintext fallback unless `allowUnencryptedDevMode: true` is passed explicitly.
   - `DaemonServer` binds `127.0.0.1` by default and refuses any non-loopback bind (`0.0.0.0`, `::`, LAN IP) unless an explicit `authToken` (`>= 32` chars) is configured.
4. **Zero Parent-Side `mineflayer` Runtime Imports Preserved:** Every new parent-side module (`src/diagnostics/*`, `src/recorder/shared-chunk-store.ts`, `src/tier1/modules/*`, `src/transport/*`, `src/native/*`, `src/observability/*`, `src/cluster/*`, `src/swarm/*`, `src/daemon/*`, `src/cli/*`) MUST maintain **0** runtime imports of `mineflayer` or `prismarine-chat`, enforced automatically by `test/packaging/package-validation.test.ts`.
5. **Chronicle Discipline Across V7 → V13:** Each milestone seals its own Chronicle version (`chronicle_helper.py validate` + `complete`), updates `master_evolution.md` and `graveyard_of_traps.md` with any real epistemic diffs/traps encountered, and commits cleanly before advancing to the next milestone.
6. **Honest `G9` Claims Preserved:** Never claim anti-cheat bypass, 100% arbitrary plugin compatibility, or single-process OS RSS reclamation; rolling OS-RSS reclamation is achieved ONLY via multi-process shard exit (`ClusterPool`), and unverified `1.21.5+` complex `HashedSlot` codecs stay fail-closed until a version-tagged vanilla KAT passes.

---

## Global Constraints

Every task (Tasks 38–67) inherits all 10 `v1.0.0` Global Constraints from `IMPLEMENTATION_PLAN.md` plus:

11. **Zero Regression Against `v1.0.0`:** Every milestone exit gate MUST run `npm run build && npm run typecheck && npm test` (confirming all 76 baseline tests + all newly added tests pass with 0 failures and 0 skipped).
12. **Non-Interference Audit Before Editing Shared Files:** Whenever modifying an existing `v1.0.0` file (`write-arbiter.ts`, `control-plane.ts`, `state-recorder.ts`, `lite-bot.ts`, `bot-pool.ts`, `handoff-manager.ts`, `worker-entry.ts`, `hashed-slot.ts`, `mineflayer-adapters.ts`, `index.ts`, `package.json`), preserve all existing default parameter behaviors so callers that don't opt into new features observe identical behavior.
13. **Deterministic Offline L1/L2 Testing:** All new L1 and L2 tests MUST pass offline under `installEgressGuard()` with `--test-concurrency=2` on Windows 11 x64 and Linux without Docker, Java, Rust `cargo`, or Internet access. External tools (`docker`, `java`, `cargo`, live proxies) belong strictly in opt-in L3 / native-build suites with explicit tri-state `PASS` | `FAIL` | `NOT_PROVISIONED` reporting.
14. **Windows & POSIX Path/Process Hygiene:** Any child process (`ClusterPool` shards, L3 Java servers, CLI tests) MUST reap its entire process tree cleanly (`taskkill /T /F` on Windows, negative-PID group kill on POSIX) and handle paths with spaces and non-ASCII characters.

---

## Review Focus (10 High-Probability Edge Cases Pinned to Owning Tasks)

1. **Outbound rate limiter starving Tier 0 liveness packets:** Throttling `keep_alive`, `pong`, `teleport_confirm`, `tick_end`, or `chunk_batch_received` under a Tier 1/2 write flood causes fatal server disconnect. → **Pinned to Task 38 (`rate-limiter.test.ts` liveness-bypass assertion).**
2. **`SharedChunkStore` cross-bot delta bleed or premature eviction:** Local `block_change` deltas or Bot A disconnecting must never mutate Bot B's view or evict a chunk while Bot B still stands on it. → **Pinned to Task 39 (`shared-chunk-store.test.ts` isolation & multi-bot pin assertion).**
3. **`.mflite` Flight Recorder OOM or credential leak:** Unbounded ring accumulation under chunk flood or unredacted proxy/auth headers inside dumps turns diagnostics into a liability. → **Pinned to Task 40 (`flight-recorder.test.ts` hard byte-cap & secret-redaction assertion).**
4. **New Tier 1 modules (`ui-state`, `radar`, `merchant`, `anvil`, `sign-book`, `micro-auto`) leaking timers/listeners or bypassing `SlotHashAdapter` / Tier 2 `suspend`:** Any raw client registration or unhashed `1.21.5+` merchant click violates `v1.0.0` safety guarantees. → **Pinned to Tasks 42–46 (`tier1-extended-modules.test.ts`).**
5. **`ProxyPoolManager` silent direct fallback or `TokenVault` plaintext write on cipher error:** Exhausting all proxies or decrypting with the wrong master key must fail closed with typed errors and zero plaintext leakage. → **Pinned to Tasks 47–48 (`proxy-pool-and-vault.test.ts`).**
6. **Mid-transfer (`U9`) Worker zombie or cross-server chunk/entity leak:** A `transfer` packet arriving during `ACTIVE_TIER2` must revoke & terminate the old Worker, wipe old world/entity/inventory state, preserve `TransferCookieStore`, and reconnect with handshake intent `3`. → **Pinned to Task 49 (`auto-transfer-u9.test.ts`).**
7. **`SharedArrayBuffer` ring buffer wrap-around tear, oversize packet, or deadlocked consumer on Worker crash:** Wrap-around headers split across ring end, frames larger than `ringBytes / 4`, or a Worker dying mid-read must never corrupt framing or deadlock parent teardown. → **Pinned to Task 51 (`sab-ring.test.ts` + Task 54 L2 crash-during-ring test).**
8. **Missing or ABI-mismatched Rust native addon breaking runtime startup:** Consumers without Rust binaries or with `MFLITE_DISABLE_NATIVE=1` must load pure-JS fallback transparently with bit-exact CRC32C/zlib/SHA-256/VarInt parity. → **Pinned to Tasks 52–53 (`native-accelerator-parity.test.ts`).**
9. **`ClusterPool` rolling shard recycle dropping active tasks or orphaning zombie shards:** Recycling a shard to reclaim OS RSS must drain active tasks up to deadline, migrate bots cleanly, and reap child processes on parent exit. → **Pinned to Task 60 (`cluster-pool-sharding.test.ts`).**
10. **Daemon unauthenticated non-loopback bind or `WorldDB` `SQLITE_BUSY` lock errors:** Binding `0.0.0.0` without a 32+ char token must throw at startup; concurrent multi-bot writes to `WorldDB` must succeed under WAL + `busy_timeout`. → **Pinned to Tasks 61 & 63 (`world-db.test.ts` & `daemon-api.test.ts`).**

---

## Complete Target File Topology (New & Modified Files for V7 → V13)

| Layer | New Files to Create | Existing `v1.0.0` Files Modified (with Non-Interference Guarantee) |
|---|---|---|
| **V7 Core/Tier0/Diagnostics** | `src/tier0/rate-limiter.ts`, `src/tier1/pacing.ts`, `src/recorder/shared-chunk-store.ts`, `src/diagnostics/flight-recorder.ts`, `src/diagnostics/flight-replay.ts`, `scripts/benchmark-shared-chunks.mjs`, `benchmarks/v7-shared-chunk-report.md` | `src/core/errors.ts` (+`RateLimitError`, `ProxyPoolExhaustedError`, `VaultError`), `src/tier0/write-arbiter.ts` (optional `rateLimiter`), `src/bot/lite-bot.ts` (optional `rateLimiter`, `flightRecorder`, `sharedChunkStore`), `src/bot/bot-pool.ts` (optional `sharedChunkStore`), `src/index.ts` |
| **V8 Tier 1 Expansion** | `src/tier1/modules/ui-state.ts`, `src/tier1/modules/radar.ts`, `src/tier1/modules/merchant.ts`, `src/tier1/modules/anvil.ts`, `src/tier1/modules/sign-book.ts`, `src/tier1/modules/micro-auto.ts` | `src/bot/lite-bot.ts` (add allowed-packet entries in `MODULE_ALLOWED_PACKETS` + convenience accessors `ui`, `radar`), `src/index.ts` |
| **V9 Fleet Transport** | `src/transport/proxy-pool.ts`, `src/transport/token-vault.ts`, `src/transport/auth-pacer.ts`, `src/transport/transfer-coordinator.ts` | `src/transport/auth-router.ts` (wire optional `TokenVault` & `AuthPacer`), `src/tier0/control-plane.ts` (wire transfer callback hook), `src/bot/lite-bot.ts` (wire `TransferCoordinator` & `ProxyPoolManager`), `src/index.ts` |
| **V10 SAB & Native** | `src/tier2/sab-ring.ts`, `src/native/accelerator.ts`, `native/Cargo.toml`, `native/package.json`, `native/src/lib.rs`, `scripts/benchmark-sab-bridge.mjs`, `benchmarks/v10-sab-bridge-report.md` | `src/tier2/protocol.ts` (+`SabRingDescriptor`), `src/tier2/handoff-manager.ts` (opt-in `transportMode: 'sab-ring'`), `src/tier2/worker-entry.ts` (attach SAB ring consumer), `src/tier1/hashed-slot.ts` (delegate `crc32cUnsigned` through `getAccelerator()`), `src/index.ts` |
| **V11 L3, KATs, Plugins, Drift** | `scripts/l3-provision.mjs`, `test/l3/docker-compose.l3.yml`, `test/l3/kat-capture.ts`, `src/tier1/hashed-slot-codecs.ts`, `src/tier2/plugin-adapters/{index,auto-eat,armor-manager,collectblock,pvp,tool}.ts`, `scripts/protocol-drift-guard.mjs`, `docs/upstream-nmp-patch.diff` | `test/l3/server-runner.ts` (+Velocity proxy & multi-backend support), `src/tier1/hashed-slot.ts` (register KAT-verified complex codecs), `src/tier2/plugin-loader.ts` (wire ecosystem adapters), `src/index.ts` |
| **V12 Sharding, Metrics, Swarm** | `src/observability/metrics.ts`, `src/cluster/shard-protocol.ts`, `src/cluster/shard-host.ts`, `src/cluster/cluster-pool.ts`, `src/swarm/world-db.ts`, `src/swarm/spatial-partitioner.ts`, `src/swarm/swarm-brain.ts` | `src/bot/lite-bot.ts` & `src/bot/bot-pool.ts` (optional `metrics` collector hooks), `src/index.ts` |
| **V13 Daemon, CLI, SDK, UI** | `proto/mineflayer_lite.proto`, `src/daemon/auth.ts`, `src/daemon/ws-hub.ts`, `src/daemon/grpc-bridge.ts`, `src/daemon/server.ts`, `src/cli/index.ts`, `src/cli/top-view.ts`, `assets/dashboard/{index.html,app.js,styles.css}`, `sdk/python/mineflayer_lite_client/{__init__.py,client.py,pyproject.toml}` | `scripts/copy-assets.mjs` (copy `assets/dashboard/`), `package.json` (`version: 2.0.0`, `bin`, `exports` for `./daemon`, `./cluster`, `./swarm`, `./cli`), `README.md`, `docs/COMPATIBILITY_MATRIX.md`, `.github/workflows/ci.yml`, `test/packaging/package-validation.test.ts` |

---

# CHRONICLE V7 (`v1.1.0`) — Tier 0 Safety Guardrails, Content-Addressed Shared Chunks & `.mflite` Flight Recorder

**Version Goal:** Protect every bot from accidental outbound packet floods without ever stalling Tier 0 liveness (`Item #8`), cut clustered multi-bot idle chunk RAM by 10x–40x via SHA-256 content-addressed shared chunk storage (`Item #2`), and capture crash/kick-proof `.mflite` post-mortem flight traces replayable offline (`Item #5`).

**Gates:** `V2-G01` (Rate Limiter & Pacing), `V2-G02` (Shared Chunk Deduplication), `V2-G03` (Flight Recorder & Deterministic Offline Replay).

---

### Task 38: Outbound Token-Bucket Rate Limiter (`WriteArbiter`) & Kinematic Pacing Helper

**Gates:** `V2-G01`, Review Focus #1

**Files:**
- Modify: `src/core/errors.ts` (add `RateLimitError extends OperationalError`)
- Create: `src/tier0/rate-limiter.ts`
- Modify: `src/tier0/write-arbiter.ts` (integrate optional `rateLimiter` strictly inside `submitApplication`, NEVER inside `submitReserved`)
- Create: `src/tier1/pacing.ts`
- Modify: `src/bot/lite-bot.ts` (accept optional `rateLimit?: OutboundRateLimitConfig` on `ConnectOptions`)
- Test: `test/l1/rate-limiter-and-pacing.test.ts`

**Interfaces:**
- Consumes: `src/core/errors.ts`, `src/tier0/write-arbiter.ts` (`RESERVED_PACKETS`, `ArbiterRequest`, `ArbiterDisposition`)
- Produces:
  - `src/core/errors.ts`: `class RateLimitError extends OperationalError` (`code = 'RATE_LIMITED'`, `retryable = true`, `details: { packetName, retryAfterMs, bucket }`)
  - `src/tier0/rate-limiter.ts`:
    - `export type PacketRateClass = 'global' | 'chat' | 'window_click' | 'movement' | 'action' | 'custom'`
    - `export interface BucketConfig { readonly capacity: number; readonly refillPerSec: number }`
    - `export interface OutboundRateLimitConfig { readonly enabled: boolean; readonly mode: 'reject' | 'drop'; readonly global: BucketConfig; readonly classes?: Readonly<Partial<Record<PacketRateClass, BucketConfig>>>; readonly clock?: () => number }`
    - `export class OutboundRateLimiter`:
      - `classify(packetName: string): PacketRateClass` (maps `chat_*`→`'chat'`, `window_click`/`close_window`→`'window_click'`, `position*`/`look`→`'movement'`, `arm_animation`/`use_item`/`block_dig`/`block_place`/`entity_action`→`'action'`, else `'custom'`)
      - `tryConsume(packetName: string): { allowed: true } | { allowed: false; bucket: PacketRateClass; retryAfterMs: number }` (returns `{ allowed: true }` unconditionally if `RESERVED_PACKETS.has(packetName)` — defense-in-depth!)
      - `getStats(): Readonly<{ consumed: number; rejected: number; byClass: Record<PacketRateClass, number> }>`
  - `src/tier1/pacing.ts`:
    - `export interface LookStep { readonly yaw: number; readonly pitch: number; readonly delayMs: number }`
    - `export function planSmoothLookPath(from: { yaw: number; pitch: number }, to: { yaw: number; pitch: number }, opts?: { maxDegPerStep?: number; stepMs?: number; rng?: () => number; jitterDeg?: number }): LookStep[]` (shortest-arc yaw wrap `[-180, 180]`, pitch clamped `[-90, 90]`, smoothstep easing, deterministic when `rng` injected)
    - `export function samplePacedDelayMs(baseMs: number, spreadMs: number, rng?: () => number): number` (bounded triangular distribution in `[Math.max(0, baseMs - spreadMs), baseMs + spreadMs]`)

- [ ] **Step 1: Write failing test `test/l1/rate-limiter-and-pacing.test.ts`**
  - With a synthetic monotonic clock: configure `global: { capacity: 5, refillPerSec: 10 }` and `window_click: { capacity: 2, refillPerSec: 1 }`.
  - Assert 2 `window_click` submissions succeed via `WriteArbiter.submitApplication`; 3rd returns `{ status: 'rejected', reasonCode: 'RATE_LIMITED' }` with deterministic `retryAfterMs` and writes `0` bytes to the physical sink.
  - **Review Focus #1 (Liveness bypass):** Exhaust `global` bucket to `0` tokens using `arm_animation` flood; immediately invoke `arbiter.submitReserved('keep_alive', ...)`, `submitReserved('teleport_confirm', ...)`, and `submitReserved('tick_end', ...)` → assert **100% accepted** with zero throttling!
  - Advance synthetic clock by `1000ms` → assert token bucket refills accurately without exceeding `capacity`.
  - Assert `planSmoothLookPath({ yaw: 170, pitch: 0 }, { yaw: -170, pitch: 45 })` rotates across `+180/-180` shortest arc (`+20°`, not `-340°`), never exceeds `[-90, 90]` pitch, and ends exactly at target `(yaw, pitch)`.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run build:test; node --test dist-test/test/l1/rate-limiter-and-pacing.test.js`
  - Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `RateLimitError`, `src/tier0/rate-limiter.ts`, `src/tier1/pacing.ts`, and wire optional `rateLimiter` into `src/tier0/write-arbiter.ts` & `src/bot/lite-bot.ts`**
  - In `WriteArbiter.submitApplication`, check `rateLimiter.tryConsume(req.name)` AFTER `RESERVED_PACKETS`, state, and lease checks (so invalid/stale requests never burn legitimate tokens!).
  - Do NOT alter default `WriteArbiter` behavior when `rateLimiter` is omitted (`undefined`).

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build; npm run typecheck; node --test dist-test/test/l1/rate-limiter-and-pacing.test.js dist-test/test/l1/chat-service-and-arbiter.test.js`
  - Expected: PASS (0 regressions in `WriteArbiter`).

- [ ] **Step 5: Commit**
  - `git add src/core/errors.ts src/tier0/rate-limiter.ts src/tier0/write-arbiter.ts src/tier1/pacing.ts src/bot/lite-bot.ts test/l1/rate-limiter-and-pacing.test.ts`
  - `git commit -m "feat(v7): add outbound token-bucket rate limiter (liveness-exempt) and kinematic pacing"`

---

### Task 39: Content-Addressed Shared Chunk Store (`SharedChunkStore`)

**Gates:** `V2-G02`, Review Focus #2

**Files:**
- Create: `src/recorder/shared-chunk-store.ts`
- Modify: `src/recorder/state-recorder.ts` (support releasing a bot's shared chunk references on `dispose()`)
- Modify: `src/bot/lite-bot.ts` (call `this.recorder.dispose()` inside `disconnect()`)
- Modify: `src/bot/bot-pool.ts` (add optional `sharedChunks?: SharedChunkPoolOptions` creating a pool-scoped `SharedChunkPool` injected into every connected bot)
- Test: `test/l1/shared-chunk-store.test.ts`

**Interfaces:**
- Consumes: `src/recorder/types.ts` (`ChunkStore`, `ChunkColumnState`, `ChunkStoreOptions`, `PacketRef`), `src/core/memory-accounting.ts` (`MemoryLedger`), `node:crypto` (`createHash`)
- Produces:
  - `export interface SharedChunkPoolStats { readonly uniqueBases: number; readonly totalColumnRefs: number; readonly deduplicatedBytesSaved: number; readonly uniqueBaseBytes: number; readonly activeBots: number }`
  - `export class SharedChunkPool`:
    - `constructor(opts?: { readonly clusterId?: string; readonly maxUniqueBases?: number; readonly maxUniqueBytes?: number; readonly ledger?: MemoryLedger })`
    - `createBotView(botId: string): ChunkStore & { dispose(): Promise<void> }`
    - `getStats(): SharedChunkPoolStats`
  - Internals:
    - Base `map_chunk` payloads are hashed via SHA-256 (`baseSha256`) and stored **once** in `uniqueBases: Map<string, { idBytes: Uint8Array; payload: Uint8Array; byteLength: number; refCount: number; lastAccessSeq: bigint }>`.
    - Each bot's `BotSharedChunkView` stores only `{ dimension, x, z, baseKind, baseSha256, baseMeta, orderedDeltas: PacketRef[], firstSeq, lastSeq, lastAccessSeq, complete }` — **per-bot `orderedDeltas` are strictly isolated**.
    - Eviction respects EVERY active bot's pinned local chunk coordinates before evicting any shared base (`refCount === 0` immediately releases the base entry and `MemoryLedger` reservation).

- [ ] **Step 1: Write failing test `test/l1/shared-chunk-store.test.ts`**
  - Create one `SharedChunkPool` and attach 20 bot views (`b0..b19`), all receiving the exact same 9 `map_chunk` columns (180 total columns).
  - Assert `stats.uniqueBases === 9`, `stats.totalColumnRefs === 180`, and `stats.deduplicatedBytesSaved === 171 * baseColumnBytes` (**95% deduplication**).
  - **Review Focus #2 (Delta isolation & multi-bot pinning):**
    - Apply a `block_change` delta to column `(0, 0)` on `b0` ONLY → assert `b0.get('minecraft:overworld', 0, 0)` has `orderedDeltas.length === 1` while `b1.get('minecraft:overworld', 0, 0)` still has `orderedDeltas.length === 0` and identical `base.payload`.
    - Dispose `b0` (`await view0.dispose()`) → assert `refCount` decrements cleanly, `b1..b19` retain byte-identical chunk `(0, 0)`, and disposing all 20 bots returns `stats.uniqueBases === 0` and `stats.uniqueBaseBytes === 0`!
    - Evict under tight `maxColumns` while `b1` pins `(0, 0)` → `(0, 0)` is NEVER evicted for `b1`.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run build:test; node --test dist-test/test/l1/shared-chunk-store.test.js`
  - Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `src/recorder/shared-chunk-store.ts` and wire `dispose()` into `PassiveStateRecorder`, `LiteBotImpl`, and `BotPoolImpl`**
  - Ensure `BotSharedChunkView.get()` returns a fresh `ChunkColumnState` referencing the immutable shared `Uint8Array` (never transferring or mutating it; `cloneExactView` handles Worker copy safety).

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build; npm run typecheck; node --test dist-test/test/l1/shared-chunk-store.test.js dist-test/test/l1/chunk-store.test.js`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/recorder/shared-chunk-store.ts src/recorder/state-recorder.ts src/bot/lite-bot.ts src/bot/bot-pool.ts test/l1/shared-chunk-store.test.ts`
  - `git commit -m "feat(v7): implement SHA-256 content-addressed SharedChunkStore with per-bot delta isolation"`

---

### Task 40: Kick & Desync Flight Recorder (`.mflite` Post-Mortem Ring Buffer & Offline Replay)

**Gates:** `V2-G03`, Review Focus #3

**Files:**
- Create: `src/diagnostics/flight-recorder.ts`
- Create: `src/diagnostics/flight-replay.ts`
- Modify: `src/bot/lite-bot.ts` (attach optional `FlightRecorder` listening to `tier0:record`, `WriteArbiter` `onAccepted`, `kick_disconnect`, and fatal `HandoffManager` faults)
- Test: `test/l1/flight-recorder.test.ts`

**Interfaces:**
- Consumes: `src/core/errors.ts` (`redactSecrets`), `src/tier0/lite-nmp-client.ts` (`Tier0Record`), `src/tier0/write-arbiter.ts` (`OutboundJournalEntry`), `src/tier2/virtual-nmp-client.ts`, `node:zlib` (`gzipSync`, `gunzipSync`), `node:crypto` (`createHash`)
- Produces:
  - `export interface FlightRecorderOptions { readonly maxEntries?: number; readonly maxBytes?: number; readonly windowMs?: number; readonly dumpDir?: string; readonly autoDumpOn?: readonly ('kick' | 'quarantine' | 'worker-crash' | 'disconnect')[] }`
  - `export interface FlightEntry { readonly tsMonoMs: number; readonly tsWallMs: number; readonly dir: 's2c' | 'c2s' | 'state' | 'lifecycle' | 'diagnostic'; readonly seq: string; readonly protocolState: ProtocolState; readonly name: string; readonly rawBase64?: string; readonly summary?: Record<string, unknown> }`
  - `export interface FlightDumpFile { readonly format: 'mflite-flight-v1'; readonly botId: string; readonly epoch: string; readonly version: string; readonly protocolVersion: number; readonly trigger: string; readonly createdAtIso: string; readonly droppedEntries: number; readonly entries: readonly FlightEntry[]; readonly sha256: string }`
  - `export class FlightRecorder`:
    - `recordInbound(rec: Tier0Record): void` (enforces strict O(1) ring eviction on `maxEntries`, `maxBytes`, and `windowMs`; redacts credentials from any summary/diagnostic text)
    - `recordOutbound(entry: OutboundJournalEntry): void`
    - `recordDiagnostic(trigger: string, summary: Record<string, unknown>): void`
    - `exportDump(trigger: string): FlightDumpFile`
    - `writeDumpFile(trigger: string, targetPath?: string): Promise<string>` (writes gzipped `.mflite` atomically via `.tmp` + `rename` with verified SHA-256)
  - `src/diagnostics/flight-replay.ts`:
    - `export function loadFlightDump(filePath: string): Promise<FlightDumpFile>` (verifies `format === 'mflite-flight-v1'` and SHA-256 integrity; rejects corrupt/tampered dumps with `ManifestCorruptionError`)
    - `export function replayFlightIntoVirtualClient(dump: FlightDumpFile, client: VirtualNmpClient, opts?: { stopBeforeSeq?: string; onEntry?: (e: FlightEntry) => void }): { replayedPackets: number; stateTransitions: number }`

- [ ] **Step 1: Write failing test `test/l1/flight-recorder.test.ts`**
  - **Review Focus #3 (Hard byte cap & redaction):** Configure `maxBytes: 4096, maxEntries: 50`. Push 200 packets of 256 bytes each plus a diagnostic message containing `socks5h://user:SUPERSECRET99@proxy.test:1080`.
  - Assert retained byte count NEVER exceeds `4096`, `droppedEntries > 0`, and the serialized `.mflite` file contains ZERO occurrences of `SUPERSECRET99`!
  - Write `.mflite` to temp dir, reload via `loadFlightDump()`, assert SHA-256 passes, flip 1 byte in `.mflite` → assert `loadFlightDump()` throws `ManifestCorruptionError`.
  - Feed a valid captured dump into `replayFlightIntoVirtualClient()` on a `VirtualNmpClient` → assert exact `STATE` transitions and packet emissions match original sequence without any network socket!

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run build:test; node --test dist-test/test/l1/flight-recorder.test.js`
  - Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `src/diagnostics/flight-recorder.ts`, `src/diagnostics/flight-replay.ts`, and wire opt-in `flightRecorder` into `LiteBotImpl`**

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build; npm run typecheck; node --test dist-test/test/l1/flight-recorder.test.js`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/diagnostics src/bot/lite-bot.ts test/l1/flight-recorder.test.ts`
  - `git commit -m "feat(v7): add bounded .mflite flight recorder with secret redaction and offline replay"`

---

### Task 41: V7 Integration Suite & 50-Bot Shared-Chunk RAM Multiplier Benchmark (`V2-G01`–`V2-G03`)

**Gates:** `V2-G01`, `V2-G02`, `V2-G03`

**Files:**
- Test: `test/l2/v7-safety-shared-chunks-flight.test.ts`
- Create: `scripts/benchmark-shared-chunks.mjs`
- Create: `benchmarks/v7-shared-chunk-report.md` (generated by running the real benchmark!)
- Modify: `src/index.ts` (export `OutboundRateLimiter`, `planSmoothLookPath`, `samplePacedDelayMs`, `SharedChunkPool`, `FlightRecorder`, `loadFlightDump`, `replayFlightIntoVirtualClient`)

- [ ] **Step 1: Write `test/l2/v7-safety-shared-chunks-flight.test.ts`**
  - Connect 10 bots via `BotPool` with `sharedChunks: { clusterId: 'hub-1' }`, `rateLimit`, and `flightRecorder` against `LoopbackMcServer` (`1.21.4`, `chunkRadius: 1`):
    - Assert `sharedChunkPool.getStats().uniqueBases === 9` and `totalColumnRefs === 90`.
    - Hydrate `bot0` while `bot1` is disconnected mid-test → assert `bot0` hydrates cleanly with all 9 chunks intact.
    - Flood `arm_animation` past `rateLimit` → assert rate limiter rejects excess writes while `keep_alive` / `tick_end` stay 100% uninterrupted.
    - Server sends `kick_disconnect` to `bot2` → assert `.mflite` dump is automatically written, loads with valid SHA-256, and replays cleanly offline!

- [ ] **Step 2: Write & run `scripts/benchmark-shared-chunks.mjs`**
  - Measure 50 connected `LiteBot`s on `1.21.4` (`chunkRadius: 2` = 25 chunks/bot = 1,250 total columns) in two clean runs: (A) isolated `MemoryChunkStore` vs (B) `SharedChunkPool`.
  - Write honest separate `rss`, `heapUsed`, `external`, `arrayBuffers`, and `deduplicatedBytesSaved` into `benchmarks/v7-shared-chunk-report.md`.

- [ ] **Step 3: Full V7 verification & Chronicle V7 seal**
  - Run: `npm run build; npm run typecheck; npm test; node scripts/benchmark-shared-chunks.mjs`
  - Expected: **100% PASS** (all 76 `v1.0.0` tests + all V7 L1/L2 tests) and empirical `benchmarks/v7-shared-chunk-report.md`.
  - Update `.chronicle/projects/mineflayer-lite/versions/v7.md`, `master_evolution.md`, `graveyard_of_traps.md` → run `chronicle_helper.py validate` & `complete` (advances to **V8**).
  - Commit V7 cleanly.

---

# CHRONICLE V8 (`v1.2.0`) — Expanded Tier 1 Native Protocol Modules

**Version Goal:** Eliminate the need to hydrate Tier 2 Mineflayer Workers for 95% of routine SMP/AFK/economy workloads by delivering 4 production-grade, zero-Mineflayer, leak-proof Tier 1 modules (`ui-state`, `radar`, `merchant`/`anvil`/`sign-book`, and `micro-auto`) running strictly on `ScopedClientProxy` (`Item #7`).

**Gates:** `V2-G04`, Review Focus #4.

---

### Task 42: Tier 1 Server-UI State Module (`ui-state.ts`)

**Gates:** `V2-G04`, Review Focus #4

**Files:**
- Create: `src/tier1/modules/ui-state.ts`
- Test: `test/l1/tier1-ui-state-and-radar.test.ts` (Part 1: `ui-state`)

**Interfaces:**
- Consumes: `src/tier1/scoped-client-proxy.ts`, `src/tier1/component-parser.ts`, `src/core/types.ts`
- Produces:
  - `export interface LiteScoreboardLine { readonly entry: string; readonly displayText: string; readonly score: number }`
  - `export interface LiteScoreboardSnapshot { readonly name: string; readonly title: string; readonly lines: readonly LiteScoreboardLine[] }`
  - `export interface LiteBossBarSnapshot { readonly uuid: string; readonly title: string; readonly health: number; readonly color: number; readonly dividers: number }`
  - `export interface LiteUiSnapshot { readonly sidebar: LiteScoreboardSnapshot | null; readonly scoreboards: Readonly<Record<string, LiteScoreboardSnapshot>>; readonly tabHeader: string; readonly tabFooter: string; readonly bossBars: Readonly<Record<string, LiteBossBarSnapshot>>; readonly title: string; readonly subtitle: string; readonly actionBar: string }`
  - `export interface UiStateCapability { getSnapshot(): LiteUiSnapshot; waitForSidebarMatch(pattern: RegExp, opts?: { timeoutMs?: number; signal?: AbortSignal }): Promise<LiteScoreboardLine>; onUpdate(fn: (snap: LiteUiSnapshot) => void): () => void }`
  - `export function createUiStateModule(opts?: { parserOptions?: ComponentParserOptions }): Tier1Module<UiStateCapability>` (`defaultCoexistence: 'read-only'` — zero outbound capabilities, safe to stay active during Tier 2!)

- [ ] **Step 1: Write failing test `test/l1/tier1-ui-state-and-radar.test.ts` (UI-State cases)**
  - Feed `scoreboard_objective` (create/update/remove), `scoreboard_display_objective` (sidebar position `1`), `scoreboard_score` (both legacy `action: 0/1` on `1.20.2` and modern no-`action` + `reset_score` on `1.21.4`/`26.1`), `teams` (applying prefix + entry + suffix formatting cleanly!), `playerlist_header`, `boss_bar` (add/update_health/update_title/remove), `set_title_text`, `set_title_subtitle`, and `system_chat(isActionBar: true)` (both JSON on `1.20.2` and anonymous NBT on `1.21.4`/`26.1`).
  - Assert `sidebar.lines` sorted descending by `score` with team prefix/suffix merged; `waitForSidebarMatch(/Balance: \$(\d+)/)` resolves on live update and rejects cleanly on timeout or scope unmount with zero leaked timers/listeners!

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run build:test; node --test dist-test/test/l1/tier1-ui-state-and-radar.test.js`
  - Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `src/tier1/modules/ui-state.ts`**
  - Strictly use `ctx.client.on(...)` and `ctx.client.setTimeout(...)` so every listener/timer unmounts cleanly on scope teardown. Zero imports of `mineflayer` or `prismarine-chat`.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build:test; node --test dist-test/test/l1/tier1-ui-state-and-radar.test.js`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/tier1/modules/ui-state.ts test/l1/tier1-ui-state-and-radar.test.ts`
  - `git commit -m "feat(v8): implement read-only Tier 1 Server-UI state module (scoreboards, teams, tab, bossbar, titles)"`

---

### Task 43: Tier 1 Entity Proximity Radar Module (`radar.ts`)

**Gates:** `V2-G04`, Review Focus #4

**Files:**
- Create: `src/tier1/modules/radar.ts`
- Modify: `test/l1/tier1-ui-state-and-radar.test.ts` (Part 2: `radar`)

**Interfaces:**
- Consumes: `src/recorder/entity-store.ts` (`EntityRecorder`), `src/tier0/control-plane.ts` (`AuthoritativePose`), `src/tier1/scoped-client-proxy.ts`
- Produces:
  - `export interface RadarContact { readonly entityId: number; readonly kind: 'player' | 'non-player' | 'unknown'; readonly uuid?: string; readonly username?: string; readonly position: { readonly x: number; readonly y: number; readonly z: number }; readonly distance: number }`
  - `export interface RadarZoneConfig { readonly id: string; readonly radius: number; readonly kindFilter?: 'player' | 'all'; readonly ignoreUuids?: ReadonlySet<string>; readonly ignoreUsernames?: ReadonlySet<string> }`
  - `export interface RadarEvent { readonly type: 'enter' | 'exit'; readonly zoneId: string; readonly contact: RadarContact }`
  - `export interface RadarCapability { getContacts(radius?: number): readonly RadarContact[]; addZone(zone: RadarZoneConfig, onEvent: (ev: RadarEvent) => void): () => void }`
  - `export function createRadarModule(opts: { readonly getEntitySnapshot: () => ReturnType<EntityRecorder['snapshot']>; readonly getSelfPose: () => AuthoritativePose | undefined; readonly pollIntervalMs?: number }): Tier1Module<RadarCapability>` (`defaultCoexistence: 'read-only'`)

- [ ] **Step 1: Add failing radar tests to `test/l1/tier1-ui-state-and-radar.test.ts`**
  - Register a 16-block player radar zone ignoring friend UUID `'friend-1'`.
  - Move stranger player from distance `24` → `10` → `20` and move friend `'friend-1'` to distance `3`.
  - Assert `'enter'` fires ONCE for stranger at distance `10`, `'exit'` fires ONCE at distance `20`, friend triggers `0` events, and `unmount()` clears the owned poll timer cleanly.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run build:test; node --test dist-test/test/l1/tier1-ui-state-and-radar.test.js`
  - Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `src/tier1/modules/radar.ts`**
  - Register poll interval strictly through `ctx.client.setInterval(...)` so pause/unmount stops polling deterministically.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build:test; node --test dist-test/test/l1/tier1-ui-state-and-radar.test.js`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/tier1/modules/radar.ts test/l1/tier1-ui-state-and-radar.test.ts`
  - `git commit -m "feat(v8): implement Tier 1 Entity Proximity Radar module"`

---

### Task 44: Tier 1 Extended GUI Modules (`merchant.ts`, `anvil.ts`, `sign-book.ts`)

**Gates:** `V2-G04`, Review Focus #4

**Files:**
- Create: `src/tier1/modules/merchant.ts`
- Create: `src/tier1/modules/anvil.ts`
- Create: `src/tier1/modules/sign-book.ts`
- Test: `test/l1/tier1-extended-gui.test.ts`

**Interfaces:**
- Consumes: `src/tier1/scoped-client-proxy.ts`, `src/tier1/hashed-slot.ts` (`SlotHashAdapter`), `src/tier1/component-parser.ts`, `src/core/version-matrix.ts`
- Produces:
  - `src/tier1/modules/merchant.ts`: `createMerchantModule(opts?: { hashAdapter?: SlotHashAdapter })` — tracks `open_window` (villager type) + `trade_list` offers (`inputItem1`, `inputItem2`, `outputItem`, `tradeDisabled`, `nbTradeUses`, `maximumNbTradeUses`), exposes `getOffers()`, `selectTrade(slotIndex: number)` (writes `select_trade { slot }`), `executeTrade(index: number)` (selects trade & clicks output slot `2` via `SlotHashAdapter` — failing closed on unverified `1.21.5+` complex outputs!).
  - `src/tier1/modules/anvil.ts`: `createAnvilModule(opts?: { hashAdapter?: SlotHashAdapter })` — tracks anvil window + `craft_progress_bar` repair cost property `0`, exposes `rename(text: string)` (writes `name_item { name }`, bounded `<= 50` chars), `takeOutput()` (clicks slot `2` through `SlotHashAdapter`).
  - `src/tier1/modules/sign-book.ts`: `createSignBookModule()` — handles `open_sign_editor` → `writeSign(lines: [string, string, string, string], opts?: { isFrontText?: boolean })` (writes version-accurate `update_sign`), plus `extractBookPages(slot: LiteItemStack): readonly string[]` parsing `written_book_content` / `writable_book_content` components (`1.20.5+`) and legacy NBT `pages` (`1.20.2–1.20.4`) through standalone `ComponentParser`.

- [ ] **Step 1: Write failing test `test/l1/tier1-extended-gui.test.ts`**
  - Merchant: emit `open_window` + `trade_list` (2 trades, 1 disabled) → assert disabled trade rejected locally (`ProtocolCapabilityError`), enabled trade sends `select_trade` + `window_click` (and on `1.21.5+` fails closed with `MissingHashAdapterError` if an unmapped complex component is present without a verified codec!).
  - Anvil: emit `open_window` + `craft_progress_bar(property=0, value=7)` → assert `getRepairCost() === 7`, `rename('Sharp V')` writes `name_item { name: 'Sharp V' }`, and `rename('x'.repeat(60))` rejects `PayloadBudgetError`.
  - Sign & Book: emit `open_sign_editor` at `{ x: 1, y: 64, z: 2 }` → `writeSign(['Line1', 'Line2', '', ''])` writes `update_sign` with `isFrontText: true`; `extractBookPages` parses both `1.20.2` JSON-string pages and `1.21.4` `written_book_content` components cleanly!

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run build:test; node --test dist-test/test/l1/tier1-extended-gui.test.js`
  - Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `merchant.ts`, `anvil.ts`, and `sign-book.ts`**

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build:test; node --test dist-test/test/l1/tier1-extended-gui.test.js`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/tier1/modules/merchant.ts src/tier1/modules/anvil.ts src/tier1/modules/sign-book.ts test/l1/tier1-extended-gui.test.ts`
  - `git commit -m "feat(v8): implement Tier 1 merchant, anvil, and sign/book protocol modules"`

---

### Task 45: Tier 1 Physics-Free Micro-Automation Module (`micro-auto.ts`)

**Gates:** `V2-G04`, Review Focus #4

**Files:**
- Create: `src/tier1/modules/micro-auto.ts`
- Test: `test/l1/tier1-micro-auto.test.ts`

**Interfaces:**
- Consumes: `src/tier1/scoped-client-proxy.ts`, `src/tier1/pacing.ts`, `src/core/version-matrix.ts`
- Produces:
  - `export interface MicroAutoCapability { selectHotbarSlot(slot: number): Promise<WriteReceipt>; useHeldItem(hand?: 0 | 1): Promise<WriteReceipt>; startAutoFish(opts?: { recastDelayMs?: number; maxWaitMs?: number }): void; stopAutoFish(): void; eatHeldFood(opts?: { timeoutMs?: number; signal?: AbortSignal }): Promise<{ completed: boolean; foodAfter: number }> }`
  - `export function createMicroAutoModule(opts: { readonly getNextUseSequence: () => number; readonly getSelfPose: () => AuthoritativePose | undefined }): Tier1Module<MicroAutoCapability>` (`defaultCoexistence: 'suspend'`)

- [ ] **Step 1: Write failing test `test/l1/tier1-micro-auto.test.ts`**
  - Verify `selectHotbarSlot(9)` rejects `PayloadBudgetError` (valid range `0..8`), `selectHotbarSlot(3)` writes `held_item_slot { slotId: 3 }`.
  - Verify `startAutoFish()` casts rod (`use_item`), listens for `spawn_entity` (bobber) + splash (`entity_velocity` downward impulse or `sound_effect` splash), reels in (`use_item`) and recasts after bounded delay — and **pauses cleanly with zero catch-up burst** when scope enters `PAUSED` (Tier 2 coexistence) and clears all timers on `unmount()`!
  - Verify `eatHeldFood()` sends `use_item` and resolves `{ completed: true, foodAfter: 20 }` when `update_health` reports increased `food` (or rejects cleanly on timeout/abort).

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run build:test; node --test dist-test/test/l1/tier1-micro-auto.test.js`
  - Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `src/tier1/modules/micro-auto.ts`**
  - Serialize version-accurate `use_item` (`rotation: { x: yaw, y: pitch }` on `1.21.1+` vs `{ hand, sequence }` on `1.20.4`).

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build:test; node --test dist-test/test/l1/tier1-micro-auto.test.js`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/tier1/modules/micro-auto.ts test/l1/tier1-micro-auto.test.ts`
  - `git commit -m "feat(v8): implement Tier 1 physics-free micro-automation (auto-fish, hotbar, eat)"`

---

### Task 46: Wire V8 Tier 1 Modules into `LiteBot` & Run Multi-Version L2 Integration Suite (`V2-G04`)

**Gates:** `V2-G04`

**Files:**
- Modify: `src/bot/lite-bot.ts` (update `MODULE_ALLOWED_PACKETS` for `merchant`, `anvil`, `sign-book`, `micro-auto`, `ui-state`, `radar`; mount read-only `bot.ui` and `bot.radar` by default)
- Modify: `src/index.ts` (export all V8 Tier 1 modules & types)
- Test: `test/l2/tier1-extended-modules.test.ts`

- [ ] **Step 1: Write `test/l2/tier1-extended-modules.test.ts`**
  - Across `1.20.4`, `1.21.4`, `26.1` on `LoopbackMcServer`:
    - Verify `bot.ui` tracks live sidebar scoreboard + bossbar **even while `bot` is hydrated in `ACTIVE_TIER2`** (`read-only` coexistence!).
    - Verify `bot.radar` detects a spawned stranger player entering 16 blocks and triggers lazy `bot.hydrate()` cleanly.
    - Verify mounting `micro-auto` (`suspend`) pauses on `bot.hydrate()` and resumes cleanly on `bot.dehydrate()`, with 0 leaked scopes/listeners on disconnect.

- [ ] **Step 2: Wire into `src/bot/lite-bot.ts` and `src/index.ts`**

- [ ] **Step 3: Full V8 verification & Chronicle V8 seal**
  - Run: `npm run build; npm run typecheck; npm test`
  - Verify zero `mineflayer` runtime imports in parent `dist/`.
  - Update `.chronicle/projects/mineflayer-lite/versions/v8.md`, `master_evolution.md`, `graveyard_of_traps.md` → `chronicle_helper.py validate` & `complete` (advances to **V9**).
  - Commit V8 cleanly.

---

# CHRONICLE V9 (`v1.3.0`) — Fleet Proxy Pool, Encrypted Staggered MS Auth Vault & Automatic `transfer` (`U9`)

**Version Goal:** Make large proxy/Microsoft-account fleets resilient under real production failure modes: health-scored fail-closed `ProxyPoolManager`, AES-256-GCM encrypted `TokenVault` + global 429-preventing `AuthPacer`, and automatic end-to-end Velocity/Bungee/Paper server transfers (`U9`) (`Item #4`).

**Gates:** `V2-G05`, `U9`, Review Focus #5 & #6.

---

### Task 47: Health-Scored Fail-Closed `ProxyPoolManager`

**Gates:** `V2-G05`, Review Focus #5

**Files:**
- Modify: `src/core/errors.ts` (add `ProxyPoolExhaustedError extends ConnectError`)
- Create: `src/transport/proxy-pool.ts`
- Test: `test/l1/proxy-pool-and-vault.test.ts` (Part 1: `ProxyPoolManager`)

**Interfaces:**
- Consumes: `src/transport/proxy-uri.ts` (`parseProxyUri`, `ParsedProxyUri`), `src/core/errors.ts`
- Produces:
  - `export interface ProxyEndpointState { readonly id: string; readonly uri: ParsedProxyUri; readonly status: 'healthy' | 'degraded' | 'quarantined'; readonly ewmaLatencyMs: number; readonly consecutiveFailures: number; readonly quarantinedUntilMonoMs: number; readonly activeAssignments: number }`
  - `export interface ProxyPoolOptions { readonly proxies: readonly string[]; readonly maxConsecutiveFailures?: number; readonly quarantineCooldownMs?: number; readonly maxBotsPerProxy?: number; readonly stickyAffinity?: boolean; readonly clock?: () => number }`
  - `export class ProxyPoolManager`:
    - `acquire(accountKey: string, opts?: { excludeProxyIds?: ReadonlySet<string> }): { proxyId: string; proxy: ParsedProxyUri; release(): void }` (prefers sticky proxy for `accountKey` if healthy & under `maxBotsPerProxy`; otherwise chooses lowest-score `(activeAssignments, ewmaLatencyMs)`; if zero healthy proxies remain, **MUST throw `ProxyPoolExhaustedError` — NEVER returns `undefined` or direct fallback!**)
    - `reportSuccess(proxyId: string, latencyMs: number): void`
    - `reportFailure(proxyId: string, kind: 'auth-407' | 'timeout' | 'refused' | 'banned'): void` (`auth-407` or `banned` immediately quarantines; `timeout`/`refused` quarantines at `maxConsecutiveFailures`)
    - `getHealthSnapshot(): readonly ProxyEndpointState[]`

- [ ] **Step 1: Write failing tests in `test/l1/proxy-pool-and-vault.test.ts` (ProxyPool cases)**
  - Register 3 proxies with `stickyAffinity: true`, `maxConsecutiveFailures: 2`, `quarantineCooldownMs: 5000`.
  - Verify `acct-A` consistently gets the same sticky proxy while healthy.
  - Report `auth-407` on `acct-A`'s proxy → immediately quarantined; next `acquire('acct-A')` rotates cleanly to healthy proxy #2.
  - **Review Focus #5 (Fail-closed exhaustion):** Quarantine all 3 proxies → `acquire('acct-A')` throws `ProxyPoolExhaustedError` (redacting every password!) with zero direct fallback.
  - Advance synthetic clock past `quarantineCooldownMs` → proxy becomes eligible for half-open probe again!

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run build:test; node --test dist-test/test/l1/proxy-pool-and-vault.test.js`
  - Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `ProxyPoolExhaustedError` and `src/transport/proxy-pool.ts`**

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build:test; node --test dist-test/test/l1/proxy-pool-and-vault.test.js`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/core/errors.ts src/transport/proxy-pool.ts test/l1/proxy-pool-and-vault.test.ts`
  - `git commit -m "feat(v9): implement health-scored fail-closed ProxyPoolManager with sticky affinity"`

---

### Task 48: Encrypted Microsoft `TokenVault` (AES-256-GCM) & Global Staggered `AuthPacer`

**Gates:** `V2-G05`, Review Focus #5

**Files:**
- Modify: `src/core/errors.ts` (add `VaultError extends OperationalError`)
- Create: `src/transport/token-vault.ts`
- Create: `src/transport/auth-pacer.ts`
- Modify: `src/transport/auth-router.ts` (integrate optional `tokenVault` & `authPacer` cleanly without breaking existing `createIsolatedAuthContext`)
- Modify: `test/l1/proxy-pool-and-vault.test.ts` (Part 2: `TokenVault` & `AuthPacer`)

**Interfaces:**
- Consumes: `node:crypto` (`scryptSync`, `randomBytes`, `createCipheriv`, `createDecipheriv`), `node:fs/promises`
- Produces:
  - `src/transport/token-vault.ts`:
    - `export interface TokenVaultOptions { readonly vaultDir: string; readonly masterSecret: string | Uint8Array; readonly kdfSaltHex?: string }`
    - `export class EncryptedTokenVault`:
      - `put(accountKey: string, payload: Record<string, unknown>): Promise<void>` (encrypts with AES-256-GCM + fresh 12-byte random IV per write, writes atomic `.tmp` + `rename` with mode `0o600`, zero plaintext written to disk!)
      - `get(accountKey: string): Promise<Record<string, unknown> | null>` (verifies GCM auth tag; throws `VaultError('VAULT_DECRYPT_FAILED')` on wrong key or tampered ciphertext)
      - `delete(accountKey: string): Promise<void>`
      - `listAccountHashes(): Promise<string[]>`
  - `src/transport/auth-pacer.ts`:
    - `export interface AuthPacerOptions { readonly maxConcurrent?: number; readonly minSpacingMs?: number; readonly jitterMs?: number; readonly rng?: () => number }`
    - `export class GlobalAuthPacer`:
      - `schedule<T>(accountKey: string, fn: () => Promise<T>, signal?: AbortSignal): Promise<T>` (enforces global concurrency cap + minimum spacing + bounded jitter across an entire fleet, abortable while queued!)

- [ ] **Step 1: Add failing `TokenVault` & `AuthPacer` tests to `test/l1/proxy-pool-and-vault.test.ts`**
  - Store `{ msaToken: 'TOP_SECRET_MSA_XYZ', expiresAt: 9999 }` in `EncryptedTokenVault` → inspect raw bytes on disk and assert `TOP_SECRET_MSA_XYZ` does NOT appear anywhere in the file!
  - Read back with same secret → exact deep equality.
  - **Review Focus #5:** Read with wrong master secret OR flip 1 byte in ciphertext → throws `VaultError('VAULT_DECRYPT_FAILED')` (never returns partial/corrupt data).
  - Schedule 6 concurrent auth refreshes on `GlobalAuthPacer({ maxConcurrent: 2, minSpacingMs: 30, jitterMs: 0 })` → assert peak concurrency NEVER exceeds `2` and start timestamps are spaced by `>= 25ms`!

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run build:test; node --test dist-test/test/l1/proxy-pool-and-vault.test.js`
  - Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `VaultError`, `src/transport/token-vault.ts`, `src/transport/auth-pacer.ts`, and wire into `src/transport/auth-router.ts`**

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build:test; node --test dist-test/test/l1/proxy-pool-and-vault.test.js`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/core/errors.ts src/transport/token-vault.ts src/transport/auth-pacer.ts src/transport/auth-router.ts test/l1/proxy-pool-and-vault.test.ts`
  - `git commit -m "feat(v9): add AES-256-GCM TokenVault and GlobalAuthPacer for 429-safe fleet auth"`

---

### Task 49: End-to-End Automatic Server Transfer Coordinator (`U9`)

**Gates:** `V2-G05`, `U9`, Review Focus #6

**Files:**
- Create: `src/transport/transfer-coordinator.ts`
- Modify: `src/recorder/state-recorder.ts` (add `resetForTransfer(newEpoch: EpochId): Promise<void>` wiping world/entity/inventory while preserving `TransferCookieStore` & cookies!)
- Modify: `src/bot/lite-bot.ts` (wire `autoTransfer?: boolean` + `onTransfer` event into `Tier0ControlPlane.onTransferRequest` → `TransferCoordinator`, rebinding `rawClient`, `recorder`, `arbiter`, `controlPlane`, `chatService`, `scopeManager`, and `handoff` seamlessly onto the new transferred epoch!)
- Test: `test/l2/auto-transfer-u9.test.ts`

**Interfaces:**
- Consumes: `src/transport/connection-supervisor.ts` (`transferTo`), `src/tier2/handoff-manager.ts`, `src/recorder/state-recorder.ts`, `src/tier0/control-plane.ts`
- Produces:
  - `export interface TransferEvent { readonly fromEpoch: EpochId; readonly toEpoch: EpochId; readonly targetHost: string; readonly targetPort: number; readonly rehydrated: boolean }`
  - `export class TransferCoordinator`:
    - `executeTransfer(target: { host: string; port: number }, opts?: { rehydrateAfter?: boolean }): Promise<TransferEvent>`
      1. Serializes concurrent transfer requests (if a transfer is already in flight, rejects duplicate/stale trigger).
      2. If `bot.state === 'ACTIVE_TIER2'` or `'HYDRATING'`: synchronously revokes & dehydrates/terminates the old Worker first (**Review Focus #6**).
      3. Suspends Tier 1 writable scopes, closes old physical socket via `supervisor.transferTo(target)` using **handshake intent `3`** (preserving `TransferCookieStore`), attaches new `PassiveStateRecorder`/`WriteArbiter`/`ControlPlane` via `onClientCreated` so destination server `CONFIGURATION` `registry_data` is captured from sequence #1!
      4. Resumes Tier 1 scopes on the new epoch (and optionally re-hydrates Tier 2 cleanly with zero stale chunks/entities from server 1!).

- [ ] **Step 1: Write failing L2 test `test/l2/auto-transfer-u9.test.ts`**
  - Spin up TWO `LoopbackMcServer` instances (`server1` with a stone wall at `(10, 64, 8)` and entity ID `555`; `server2` with flat world, no wall, no entity `555`, requesting cookie `mc:xfer-token`).
  - Connect `LiteBot` with `autoTransfer: true` to `server1`, store cookie `mc:xfer-token = [1, 2, 3, 4]`, AND **hydrate a live Tier 2 Worker on `server1`**!
  - Have `server1` send `transfer { host: '127.0.0.1', port: server2Port }` while the bot is in `ACTIVE_TIER2`!
  - Assert:
    - Old Worker on `server1` is cleanly revoked & terminated (zero zombie writes!).
    - `server2` receives `set_protocol.nextState === 3` AND `cookie_response` returning `[1, 2, 3, 4]`.
    - `bot.epoch` advances to a new epoch while `bot` remains live on `server2`.
    - Hydrating a fresh Worker on `server2` sees `server2`'s clean world (**NO** leftover stone wall from `server1`, **NO** leftover entity `555`!).

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run build:test; node --test dist-test/test/l2/auto-transfer-u9.test.js`
  - Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `src/transport/transfer-coordinator.ts` and wire into `PassiveStateRecorder` & `LiteBotImpl`**

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build; npm run typecheck; node --test dist-test/test/l2/auto-transfer-u9.test.js`
  - Expected: PASS (`U9`).

- [ ] **Step 5: Commit**
  - `git add src/transport/transfer-coordinator.ts src/recorder/state-recorder.ts src/bot/lite-bot.ts test/l2/auto-transfer-u9.test.ts`
  - `git commit -m "feat(v9): wire automatic U9 transfer coordinator across Tier 0, Tier 1, and Tier 2"`

---

### Task 50: V9 Fleet Proxy/Auth Integration Suite & Chronicle V9 Seal (`V2-G05`)

**Gates:** `V2-G05`

**Files:**
- Modify: `src/index.ts` (export `ProxyPoolManager`, `EncryptedTokenVault`, `GlobalAuthPacer`, `TransferCoordinator`, `ProxyPoolExhaustedError`, `VaultError`)
- Test: `test/l2/fleet-proxy-pool-integration.test.ts`

- [ ] **Step 1: Write `test/l2/fleet-proxy-pool-integration.test.ts`**
  - Spin up 2 fake HTTP `CONNECT` proxies (Proxy A with broken auth/407, Proxy B healthy) + `LoopbackMcServer`.
  - Connect `LiteBot` via `ProxyPoolManager` → first attempt hits Proxy A (407 → immediately quarantined), automatic pool retry routes cleanly through Proxy B, succeeds, and when Proxy B is stopped next connect throws `ProxyPoolExhaustedError` with **0** direct connections (`installEgressGuard()`).

- [ ] **Step 2: Full V9 verification & Chronicle V9 seal**
  - Run: `npm run build; npm run typecheck; npm test`
  - Expected: **100% PASS** across all V2–V9 L1/L2 tests.
  - Update `.chronicle/projects/mineflayer-lite/versions/v9.md`, `master_evolution.md`, `graveyard_of_traps.md` → `chronicle_helper.py validate` & `complete` (advances to **V10**).
  - Commit V9 cleanly.

---

# CHRONICLE V10 (`v1.4.0`) — Zero-Copy `SharedArrayBuffer` Ring Bridge (`Option A**`) & Optional Rust (`napi-rs`) Native Accelerator

**Version Goal:** Cut large-world Tier 0 ↔ Tier 2 hydration copy overhead via an opt-in lock-free `SharedArrayBuffer` SPSC ring bridge (`Item #9`), and provide an optional Rust (`napi-rs`) native acceleration package for Castagnoli CRC32C, zlib inflate/deflate, SHA-256, and VarInt frame scanning with 100% transparent, bit-exact pure-JS fallback (`Item #11`).

**Gates:** `V2-G06` (SAB Ring Bridge & Crash Safety), `V2-G07` (Native Accelerator & Bit-Exact Pure-JS Parity), Review Focus #7 & #8.

---

### Task 51: Lock-Free `SharedArrayBuffer` SPSC Ring Buffer Bridge (`Option A**`)

**Gates:** `V2-G06`, Review Focus #7

**Files:**
- Create: `src/tier2/sab-ring.ts`
- Modify: `src/tier2/protocol.ts` (add `SabRingDescriptor` + `SAB_NOTIFY` / `SAB_DRAIN_ACK` message kinds)
- Modify: `src/tier2/handoff-manager.ts` (support opt-in `transportMode?: 'message-port' | 'sab-ring'`, `sabRingBytes?: number` default `2 * 1024 * 1024`)
- Modify: `src/tier2/worker-entry.ts` (attach `SabRingConsumer` when `workerData.sabRing` is present, falling back to `MessagePort` for control/RPC and oversize frames)
- Test: `test/l1/sab-ring.test.ts`

**Interfaces:**
- Consumes: `SharedArrayBuffer`, `Atomics`, `Int32Array`, `DataView`, `Uint8Array`
- Produces:
  - **Binary Ring Layout (`src/tier2/sab-ring.ts`):**
    - Control header (`Int32Array`, 16 bytes = 4 × `i32` slots):
      - `CTRL_WRITE_POS = 0` (producer byte offset in `[0, capacity)`)
      - `CTRL_READ_POS = 1` (consumer byte offset in `[0, capacity)`)
      - `CTRL_CLOSED = 2` (`0 = open`, `1 = closed/revoked`)
      - `CTRL_NOTIFY_SEQ = 3` (monotonic wakeup counter for `Atomics.notify` / `Atomics.waitAsync`)
    - Data region (`Uint8Array` starting at byte offset `64`, cache-line aligned, power-of-2 capacity `>= 65536`).
    - Per-frame record header (20 bytes, little-endian, written only when contiguous space or wrap-pad sentinel `0xFFFFFFFF` is available — zero torn headers!):
      - `u32 payloadLen` (`0xFFFFFFFF` = wrap-to-0 pad marker)
      - `u8 kind` (`1 = PACKET`, `2 = STATE`, `3 = LIFECYCLE`)
      - `u8 stateCode` (`0=handshaking, 1=status, 2=login, 3=configuration, 4=play`)
      - `u16 flags` (`bit 0 = isSnapshot`)
      - `u64 seq` (`BigUint64`)
      - `u32 nameIdOrLen`
  - `export class SabRingProducer`:
    - `static allocate(capacityBytes?: number): { producer: SabRingProducer; descriptor: SabRingDescriptor }`
    - `tryWriteFrame(frame: SabFrameInput): 'written' | 'full' | 'oversize' | 'closed'` (returns `'oversize'` for any payload `> capacity / 4` so `HandoffManager` routes it cleanly over `MessagePort`!)
    - `close(): void` (sets `CTRL_CLOSED = 1` + `Atomics.notify` so any awaiting consumer wakes immediately and never deadlocks!)
  - `export class SabRingConsumer`:
    - `constructor(descriptor: SabRingDescriptor)`
    - `drainAvailable(onFrame: (frame: SabFrameOutput) => void, maxFrames?: number): number`
    - `startAsyncLoop(onFrame: (frame: SabFrameOutput) => void): () => void` (uses `Atomics.waitAsync` on `CTRL_NOTIFY_SEQ`; exits cleanly when `CTRL_CLOSED === 1`)

- [ ] **Step 1: Write failing test `test/l1/sab-ring.test.ts`**
  - Allocate a minimal `65536`-byte ring; write 5,000 variable-size frames forcing **100+ wrap-arounds** across the end of the ring buffer (including boundary lengths `capacity - 20`, `capacity - 19`, `1`, `0`).
  - Assert consumer reads every single frame bit-for-bit in strict order with zero corruption.
  - **Review Focus #7 (Oversize, full, and crash-close):**
    - Frame of size `capacity / 4 + 1` → returns `'oversize'` cleanly without advancing `CTRL_WRITE_POS`.
    - Fill ring without reading → returns `'full'` without overwriting unread bytes.
    - Call `producer.close()` while `consumer.startAsyncLoop()` is parked in `Atomics.waitAsync` → loop terminates cleanly in `< 50ms` with zero dangling handles!

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run build:test; node --test dist-test/test/l1/sab-ring.test.js`
  - Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `src/tier2/sab-ring.ts` and integrate opt-in `transportMode: 'sab-ring'` into `protocol.ts`, `handoff-manager.ts`, and `worker-entry.ts`**
  - Keep `transportMode: 'message-port'` as the untouched default so all existing `v1.0.0` callers remain 100% identical unless opting into `'sab-ring'`.

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build; npm run typecheck; node --test dist-test/test/l1/sab-ring.test.js`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/tier2/sab-ring.ts src/tier2/protocol.ts src/tier2/handoff-manager.ts src/tier2/worker-entry.ts test/l1/sab-ring.test.ts`
  - `git commit -m "feat(v10): implement lock-free SharedArrayBuffer SPSC ring bridge (Option A**)"`

---

### Task 52: Pluggable Native Accelerator Contract & Zero-Dependency Pure-JS Fallback

**Gates:** `V2-G07`, Review Focus #8

**Files:**
- Create: `src/native/accelerator.ts`
- Modify: `src/tier1/hashed-slot.ts` (delegate `crc32cUnsigned` through `getNativeAccelerator().crc32cUnsigned`)
- Modify: `src/recorder/shared-chunk-store.ts` (delegate chunk hashing through `getNativeAccelerator().sha256Hex`)
- Test: `test/l1/native-accelerator-parity.test.ts`

**Interfaces:**
- Consumes: `node:crypto`, `node:zlib`, `src/core/varint.ts`
- Produces:
  - `export interface NativeAccelerator { readonly backend: 'pure-js' | 'rust-napi'; readonly version: string; crc32cUnsigned(bytes: Uint8Array): number; sha256Hex(bytes: Uint8Array): string; inflateSync(bytes: Uint8Array): Uint8Array; deflateSync(bytes: Uint8Array): Uint8Array; peekLeadingVarInt(bytes: Uint8Array): { readonly value: number; readonly size: number } | null }`
  - `export function createPureJsAccelerator(): NativeAccelerator`
  - `export function getNativeAccelerator(): NativeAccelerator` (respects `process.env.MFLITE_DISABLE_NATIVE === '1'`; probes optional `@mineflayer-lite/native` once safely in `try/catch`; NEVER throws if missing or ABI-incompatible; falls back to `createPureJsAccelerator()`)
  - `export function setNativeAcceleratorForTesting(acc: NativeAccelerator | null): void`

- [ ] **Step 1: Write failing test `test/l1/native-accelerator-parity.test.ts`**
  - **Review Focus #8 (Fallback & override):**
    - Assert `getNativeAccelerator()` succeeds even when `@mineflayer-lite/native` is not installed (`backend === 'pure-js'`).
    - Assert setting `MFLITE_DISABLE_NATIVE=1` forces `backend === 'pure-js'`.
    - Run 1,000 deterministic pseudo-random buffers (lengths `0`, `1`, `7`, `64`, `4096`, `65536`) through `crc32cUnsigned` (verifying RFC 3720 `'123456789' -> 0xE3069283`), `sha256Hex`, `deflateSync -> inflateSync` round-trip, and `peekLeadingVarInt` (verifying rejection of >5-byte continuation bombs!).

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run build:test; node --test dist-test/test/l1/native-accelerator-parity.test.js`
  - Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `src/native/accelerator.ts` and wire into `hashed-slot.ts` & `shared-chunk-store.ts`**

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build; npm run typecheck; node --test dist-test/test/l1/native-accelerator-parity.test.js dist-test/test/l1/hashed-slot-crc32c.test.js`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/native/accelerator.ts src/tier1/hashed-slot.ts src/recorder/shared-chunk-store.ts test/l1/native-accelerator-parity.test.ts`
  - `git commit -m "feat(v10): add pluggable NativeAccelerator seam with guaranteed pure-JS fallback"`

---

### Task 53: Optional Rust (`napi-rs`) Native Addon Package (`native/`)

**Gates:** `V2-G07`, Review Focus #8

**Files:**
- Create: `native/Cargo.toml` (`napi = 2`, `napi-derive = 2`, `crc32c = 0.6`, `flate2 = 1`, `sha2 = 0.10`)
- Create: `native/build.rs` (`napi_build::setup()`)
- Create: `native/src/lib.rs` (exports `crc32c_unsigned`, `sha256_hex`, `inflate_sync`, `deflate_sync`, `peek_leading_varint` with exact 5-byte VarInt limit matching `src/core/varint.ts`)
- Create: `native/package.json` (`name: "@mineflayer-lite/native"`, N-API build scripts, excluded from core tarball via `package.json` `files`)
- Test: `test/l3/native-rust-parity.test.ts` (opt-in when compiled `.node` binary exists; emits explicit `NOT_PROVISIONED` when `cargo` / `.node` binary is absent; when present, asserts **10,000-vector bit-exact parity** between `rust-napi` and `pure-js`!)

- [ ] **Step 1: Scaffold `native/Cargo.toml`, `native/build.rs`, `native/src/lib.rs`, and `native/package.json`**
- [ ] **Step 2: Write `test/l3/native-rust-parity.test.ts`**
  - If `@mineflayer-lite/native` compiled binary exists: run 10,000 differential vectors comparing `rust-napi` vs `pure-js` on `crc32cUnsigned`, `sha256Hex`, `inflateSync`/`deflateSync`, and `peekLeadingVarInt` (including malformed >5-byte continuation bombs returning `null`).
  - If binary absent: emit structured `{ gate: 'V2-G07-RUST-NAPI', status: 'NOT_PROVISIONED' }` diagnostic and pass cleanly (never breaking pure-JS hosts!).
- [ ] **Step 3: Verify `npm run build` + `npm run test:l3` + `node scripts/check-package.mjs` (confirming `native/` is strictly excluded from core npm tarball!)**
- [ ] **Step 4: Commit**
  - `git add native test/l3/native-rust-parity.test.ts`
  - `git commit -m "feat(v10): add optional Rust napi-rs accelerator workspace and differential parity test"`

---

### Task 54: V10 `sab-ring` L2 Hydration, Crash Containment & Bridge Benchmark (`V2-G06`, `V2-G07`)

**Gates:** `V2-G06`, `V2-G07`, Review Focus #7

**Files:**
- Modify: `src/index.ts` (export `SabRingProducer`, `SabRingConsumer`, `getNativeAccelerator`, `createPureJsAccelerator`)
- Test: `test/l2/sab-ring-hydration.test.ts`
- Create: `scripts/benchmark-sab-bridge.mjs`
- Create: `benchmarks/v10-sab-bridge-report.md`

- [ ] **Step 1: Write `test/l2/sab-ring-hydration.test.ts`**
  - Across `1.20.4`, `1.21.4`, `26.1` against `LoopbackMcServer`:
    - Hydrate with `transportMode: 'sab-ring'`, `sabRingBytes: 65536` (intentionally tiny so snapshot chunks exercise BOTH wrap-around AND oversize `MessagePort` fallback!), run `inspectAndWriteTask`, verify `dehydrate()`, and re-hydrate generation 2.
    - **Review Focus #7 (Crash mid-ring):** Inject `exitWorkerTask` and `infiniteLoopTask` while flooding chunks over `sab-ring` → assert parent calls `producer.close()`, revokes synchronously, tears down with zero deadlock, and physical socket survives!

- [ ] **Step 2: Write & run `scripts/benchmark-sab-bridge.mjs`**
  - Benchmark 10 cold hydrations with 49 chunks/bot (`chunkRadius: 3`) comparing `transportMode: 'message-port'` vs `transportMode: 'sab-ring'` (p50/p95 hydration ms, heap delta, external delta) and save honest results to `benchmarks/v10-sab-bridge-report.md`.

- [ ] **Step 3: Full V10 verification & Chronicle V10 seal**
  - Run: `npm run build; npm run typecheck; npm test; node scripts/benchmark-sab-bridge.mjs`
  - Update `.chronicle/projects/mineflayer-lite/versions/v10.md`, `master_evolution.md`, `graveyard_of_traps.md` → `chronicle_helper.py validate` & `complete` (advances to **V11**).
  - Commit V10 cleanly.

---

# CHRONICLE V11 (`v1.5.0`) — Real-Server L3 Orchestrator, Complex `HashedSlot` KATs, Ecosystem Plugin Pack & Protocol Drift Guard

**Version Goal:** Close the remaining real-world compatibility and maintenance frontiers: reproducible Docker/local-JDK Vanilla/Paper/Velocity L3 runner + vanilla `HashedSlot` KAT capture (`Item #1`), KAT-locked complex `1.21.5–26.1` component codecs (`Item #1`), first-class ecosystem plugin adapters (`Item #6`), and an automated Protocol Drift Guard + upstream NMP patch kit (`Item #12` & `Item #6`).

**Gates:** `V2-G08` (L3 Orchestrator & KAT-Locked Complex `HashedSlot`), `V2-G09` (Ecosystem Plugin Pack & Protocol Drift Guard).

---

### Task 55: Multi-Server L3 Orchestrator (Vanilla / Paper / Velocity + Optional Anti-Cheat) & Vanilla `HashedSlot` KAT Extractor

**Gates:** `V2-G08`, `G7`

**Files:**
- Create: `scripts/l3-provision.mjs` (helper CLI verifying/generating local SHA-256 `l3-cache/manifest.json` from user-supplied local JARs or Docker images; NEVER downloads JARs inside tests)
- Create: `test/l3/docker-compose.l3.yml` (offline-configurable local loopback stack: `paper-1-21-4`, `paper-backend-2`, `velocity-proxy` on `127.0.0.1` ports for opt-in `G7` + `U9` testing)
- Modify: `test/l3/server-runner.ts` (add `flavor: 'velocity'`, multi-server backend wiring, and `.mflite` flight dump export on any L3 failure)
- Create: `test/l3/kat-capture.ts` (connects a diagnostic client to a provisioned vanilla `1.21.5`/`1.21.11`/`26.1` server, `/give`s test items with `enchantments`, `attribute_modifiers`, `custom_data`, `lore`, `potion_contents`, `dyed_color`, records exact server-accepted `window_click` component hashes into a version-tagged JSON KAT fixture)

- [ ] **Step 1: Implement `scripts/l3-provision.mjs`, `test/l3/docker-compose.l3.yml`, `server-runner.ts` Velocity extension, and `test/l3/kat-capture.ts`**
- [ ] **Step 2: Verify offline safety**
  - Run: `npm run build:test; npm run test:l3`
  - Expected: Zero network traffic, explicit structured `NOT_PROVISIONED` output when `RUN_REAL_SERVER_E2E !== '1'`.
- [ ] **Step 3: Commit**
  - `git add scripts/l3-provision.mjs test/l3`
  - `git commit -m "feat(v11): add multi-server L3 orchestrator (Vanilla/Paper/Velocity) and HashedSlot KAT capture tool"`

---

### Task 56: KAT-Locked Complex `1.21.5–26.1` `HashedSlot` Component Codecs

**Gates:** `V2-G08`

**Files:**
- Create: `src/tier1/hashed-slot-codecs.ts`
- Modify: `src/tier1/hashed-slot.ts` (expose `Crc32cHashedSlotAdapterOptions.enableVerifiedComplexCodecs` + register version-tagged codecs from `hashed-slot-codecs.ts` while STILL throwing `MissingHashAdapterError` on any unverified/unmapped component!)
- Test: `test/l1/hashed-slot-complex-codecs.test.ts`

**Interfaces:**
- Consumes: `src/tier1/hashed-slot.ts` (`hashOpsCrc32c`, `nbtToHashOpsValue`, `ComponentHashCodec`)
- Produces:
  - `export interface VersionedCodecRegistry { readonly version: string; readonly provenance: 'hashops-spec' | 'vanilla-kat'; readonly codecs: Readonly<Record<string, ComponentHashCodec>> }`
  - Codecs encoding canonical Mojang DFU `HashOps` structures for:
    - `lore` (`list` of text components)
    - `custom_data` (NBT compound via `nbtToHashOpsValue`)
    - `enchantments` / `stored_enchantments` (`map` of `{ enchantmentId: int(level) }` — order-independent via `MAP_ENTRY_ORDER`!)
    - `dyed_color` (`int(rgb)`)
    - `potion_contents` (`map` of `{ potion?, custom_color?, custom_effects? }`)
    - `attribute_modifiers` (`list` of modifier maps `{ type, id, amount: double, operation, slot }`)
  - **Honesty invariant:** Every codec is tagged with its exact provenance (`'hashops-spec'` until confirmed by a live `kat-capture.ts` vanilla JAR fixture, then upgraded to `'vanilla-kat'`), and `Crc32cHashedSlotAdapter` requires `{ allowSpecDerivedComplexCodecs: true }` or a loaded KAT verification table before enabling complex codecs!

- [ ] **Step 1: Write failing test `test/l1/hashed-slot-complex-codecs.test.ts`**
  - Assert map-order invariance for `enchantments` (`{ sharpness: 5, unbreaking: 3 }` === `{ unbreaking: 3, sharpness: 5 }`), `lore` list ordering sensitivity (`['a', 'b'] !== ['b', 'a']`), `custom_data` nested compound determinism, and `window_click` ProtoDef round-trip across `1.21.5`, `1.21.11`, and `26.1`.
  - Assert default strict mode still throws `MissingHashAdapterError` for any unmapped component (`'my_mod_component'`), and when `allowSpecDerivedComplexCodecs: false` throws on un-KAT'd complex components.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run build:test; node --test dist-test/test/l1/hashed-slot-complex-codecs.test.js`
  - Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `src/tier1/hashed-slot-codecs.ts` and wire into `src/tier1/hashed-slot.ts`**

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build; npm run typecheck; node --test dist-test/test/l1/hashed-slot-complex-codecs.test.js dist-test/test/l1/hashed-slot-crc32c.test.js`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/tier1/hashed-slot-codecs.ts src/tier1/hashed-slot.ts test/l1/hashed-slot-complex-codecs.test.ts`
  - `git commit -m "feat(v11): add provenance-tagged complex HashedSlot HashOps codecs with fail-closed guard"`

---

### Task 57: Ecosystem Plugin Compatibility Pack (`src/tier2/plugin-adapters/*`)

**Gates:** `V2-G09`, `P01`–`P11`

**Files:**
- Create: `src/tier2/plugin-adapters/index.ts`
- Create: `src/tier2/plugin-adapters/lifecycle-wrappers.ts` (typed teardown/quiesce adapters for `mineflayer-tool`, `mineflayer-collectblock`, `mineflayer-pvp`, `mineflayer-auto-eat`, `mineflayer-armor-manager`, `mineflayer-web-inventory`, and `minecrafthawkeye`)
- Modify: `src/tier2/plugin-loader.ts` (automatically apply matching ecosystem teardown wrapper from `plugin-adapters` when loading any of those 7 packages, and expose `quiesceAll(bot)` called by `worker-entry.ts` inside `handleDispose()`)
- Modify: `src/tier2/worker-entry.ts` (invoke `pluginPlan.quiesceAll(bot)` on `DISPOSE`/`REVOKE`)
- Test: `test/l2/plugin-ecosystem-pack.test.ts`

**Interfaces:**
- Consumes: `src/tier2/plugin-loader.ts`, `src/tier2/mineflayer-adapters.ts`
- Produces:
  - `export interface PluginQuiesceAdapter { readonly package: string; wrap(rawFn: PluginFn, options?: Readonly<Record<string, unknown>>): PluginFn; quiesce(bot: Bot): Promise<void> | void }`
  - Per-plugin guarantees:
    - `mineflayer-pvp`: calls `bot.pvp?.stop()` + clears combat target before Worker `end`.
    - `mineflayer-collectblock`: cancels active collect loop + `bot.pathfinder?.stop()` on `DISPOSE`.
    - `mineflayer-auto-eat`: disables `bot.autoEat?.disableAuto?.()` / clears internal eating timers so no post-quiesce `use_item` fires.
    - `mineflayer-armor-manager`: strips leaked inventory listeners on `end`.
    - `mineflayer-web-inventory`: enforces `{ startOnLoad: false }` and awaits `webInventory.stop()`.
    - `minecrafthawkeye`: strictly enforces `dedicatedIsolate === true` and clears trajectory timers on `end`.

- [ ] **Step 1: Write failing L2 test `test/l2/plugin-ecosystem-pack.test.ts`**
  - Hydrate a compiled Worker against `LoopbackMcServer` (`1.21.4`) queuing real `mineflayer-pathfinder@2.4.5` + faithful mock CJS/ESM modules for `mineflayer-tool`, `mineflayer-collectblock`, `mineflayer-pvp`, `@nxg-org/mineflayer-util-plugin`, `mineflayer-auto-eat`, `mineflayer-armor-manager`, `mineflayer-web-inventory` (with an active interval timer & local HTTP server!).
  - Assert topological order `PF → TOOL → CB → PVP → UTIL → AE → ARMOR → WEB` (`P01`), all providers attached (`P02`), and on `bot.dehydrate()` EVERY plugin's `quiesce()` runs cleanly so **0** post-quiesce writes fire and **0** orphan HTTP servers/timers keep the Worker alive (`P07`)!

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run build:test; node --test dist-test/test/l2/plugin-ecosystem-pack.test.js`
  - Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `src/tier2/plugin-adapters/*` and wire into `plugin-loader.ts` & `worker-entry.ts`**

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build; npm run typecheck; node --test dist-test/test/l2/plugin-ecosystem-pack.test.js dist-test/test/l1/plugin-loader.test.js`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/tier2/plugin-adapters src/tier2/plugin-loader.ts src/tier2/worker-entry.ts test/l2/plugin-ecosystem-pack.test.ts`
  - `git commit -m "feat(v11): add ecosystem plugin lifecycle/quiesce compatibility pack"`

---

### Task 58: Automated Protocol Drift Guard CLI & Upstream NMP Patch Kit (`V2-G09`)

**Gates:** `V2-G09`

**Files:**
- Create: `scripts/protocol-drift-guard.mjs`
- Create: `docs/upstream-nmp-patch.diff` (clean reference patch against `minecraft-protocol@1.68.0` implementing `shouldParsePacket`, `customPackets` cache-key fix, and server handshake intent `3` from `docs/upstream-nmp-hook-rfc.md`)
- Modify: `package.json` (add `"check:drift": "node scripts/protocol-drift-guard.mjs"`)
- Test: `test/l1/protocol-drift-guard.test.ts`

**Interfaces:**
- Consumes: `minecraft-data`, `src/core/version-matrix.ts` (`SUPPORTED_PROTOCOL_VERSIONS`, `getProtocolCapabilities`)
- Produces:
  - `scripts/protocol-drift-guard.mjs` inspecting every version in `SUPPORTED_PROTOCOL_VERSIONS` (plus optional `--candidate-version <ver>`):
    - Verifies every Tier 0 control-plane packet (`keep_alive`, `ping`, `pong`, `position`, `position_look`, `teleport_confirm`, `chunk_batch_start/finished/received`, `tick_end`, `player_loaded`, `start_configuration`, `finish_configuration`, `transfer`, `store_cookie`, `cookie_request/response`, `window_click`, `set_cursor_item`, `set_player_inventory`, `spawn_entity`, `map_chunk`, `unload_chunk`, `update_light`, `chat_message`, `chat_command`) exists with expected field types & cutoffs.
    - Outputs structured JSON report `{ status: 'PASS' | 'DRIFT_DETECTED', versionsChecked, diffs: [...] }` and exits `0` on `PASS` or `2` on `DRIFT_DETECTED`.

- [ ] **Step 1: Write `scripts/protocol-drift-guard.mjs`, `docs/upstream-nmp-patch.diff`, and `test/l1/protocol-drift-guard.test.ts`**
  - Assert running `protocol-drift-guard.mjs` against our pinned `minecraft-data@3.119.0` exits `0` with `status === 'PASS'` and `diffs.length === 0`.
  - Assert synthetic schema drift (e.g., missing `tick_end` on `1.21.4` or changed `unload_chunk` field order) produces `status === 'DRIFT_DETECTED'` with exact field path!

- [ ] **Step 2: Full V11 verification & Chronicle V11 seal**
  - Run: `npm run build; npm run typecheck; npm test; npm run check:drift`
  - Update `.chronicle/projects/mineflayer-lite/versions/v11.md`, `master_evolution.md`, `graveyard_of_traps.md` → `chronicle_helper.py validate` & `complete` (advances to **V12**).
  - Commit V11 cleanly.

---

# CHRONICLE V12 (`v1.6.0`) — Multi-Process Fleet Sharding (`ClusterPool`), Observability, Shared `node:sqlite` `WorldDB` & `SwarmBrain`

**Version Goal:** Scale cleanly beyond single-process V8/OS-RSS ceilings to **500–5,000+ bots** via multi-process sharding with rolling OS-RSS reclamation (`Item #3`), expose Prometheus/OpenTelemetry observability (`Item #3`), persist cross-bot spatial knowledge in Node's native `node:sqlite` (`Item #10`), and coordinate multi-bot swarms via a work-stealing spatial Task DAG (`Item #10`).

**Gates:** `V2-G10` (Prometheus/OTel Metrics), `V2-G11` (Multi-Process `ClusterPool` & Rolling OS-RSS Recycle), `V2-G12` (`WorldDB` & `SwarmBrain`), Review Focus #9 & #10.

---

### Task 59: Zero-Dependency Prometheus & OpenTelemetry Metrics Registry

**Gates:** `V2-G10`

**Files:**
- Create: `src/observability/metrics.ts`
- Modify: `src/bot/lite-bot.ts` & `src/bot/bot-pool.ts` (emit optional metric updates when `metrics?: MetricsRegistry` is passed)
- Test: `test/l1/metrics-registry.test.ts`

**Interfaces:**
- Consumes: `process.memoryUsage()`
- Produces:
  - `export interface MetricsSink { onCounter?(name: string, delta: number, labels: Record<string, string>): void; onGauge?(name: string, value: number, labels: Record<string, string>): void; onHistogram?(name: string, value: number, labels: Record<string, string>): void }` (direct hook for OpenTelemetry SDKs without adding OTel as a mandatory dependency!)
  - `export class MetricsRegistry`:
    - `incCounter(name: string, delta?: number, labels?: Record<string, string>): void`
    - `setGauge(name: string, value: number, labels?: Record<string, string>): void`
    - `observeHistogram(name: string, value: number, labels?: Record<string, string>): void`
    - `collectProcessMetrics(shardId?: string): void` (updates `mflite_process_rss_bytes`, `mflite_process_heap_used_bytes`, `mflite_process_external_bytes`, `mflite_process_array_buffers_bytes`)
    - `renderPrometheusText(): string` (valid Prometheus text exposition format `0.0.4` with `# HELP`, `# TYPE`, escaped label values, histogram `_bucket`/`_sum`/`_count`)

- [ ] **Step 1: Write failing test `test/l1/metrics-registry.test.ts`**
  - Record counters (`mflite_worker_crashes_total`), gauges (`mflite_bots_active`), and histogram samples (`mflite_hydration_duration_ms`).
  - Assert `renderPrometheusText()` outputs strictly valid Prometheus exposition syntax with escaped quotes/newlines in labels and accurate histogram bucket cumulative counts.
  - Assert external `MetricsSink` (OTel adapter mock) receives every observation synchronously.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run build:test; node --test dist-test/test/l1/metrics-registry.test.js`
  - Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `src/observability/metrics.ts` and wire optional `metrics` into `LiteBotImpl` & `BotPoolImpl`**

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build; npm run typecheck; node --test dist-test/test/l1/metrics-registry.test.js`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/observability/metrics.ts src/bot/lite-bot.ts src/bot/bot-pool.ts test/l1/metrics-registry.test.ts`
  - `git commit -m "feat(v12): add Prometheus/OpenTelemetry MetricsRegistry and wire into LiteBot/BotPool"`

---

### Task 60: Multi-Process Fleet Shard Supervisor (`ClusterPool`) & Rolling OS-RSS Recycler

**Gates:** `V2-G11`, Review Focus #9

**Files:**
- Create: `src/cluster/shard-protocol.ts` (typed IPC messages between supervisor and child shard processes: `SHARD_HELLO`, `SHARD_CONNECT_BOT`, `SHARD_DISCONNECT_BOT`, `SHARD_SUBMIT_TASK`, `SHARD_BOT_EVENT`, `SHARD_STATS`, `SHARD_DRAIN`, `SHARD_DRAINED`)
- Create: `src/cluster/shard-host.ts` (child process entrypoint running a local `BotPoolImpl` + `SharedChunkPool` + `MetricsRegistry`, reporting periodic RSS/heap/bot stats over IPC)
- Create: `src/cluster/cluster-pool.ts`
- Test: `test/l2/cluster-pool-sharding.test.ts`

**Interfaces:**
- Consumes: `node:child_process` (`fork`), `src/bot/bot-pool.ts`, `src/recorder/shared-chunk-store.ts`, `src/observability/metrics.ts`, `src/tier2/launch-spec.ts` (`sanitizeWorkerEnv`)
- Produces:
  - `export interface ClusterPoolOptions { readonly maxBotsPerShard?: number; readonly maxShards?: number; readonly maxConcurrentWorkersPerShard?: number; readonly shardMaxRssBytes?: number; readonly recycleDrainTimeoutMs?: number; readonly shardEntryPath?: string; readonly sharedChunksPerShard?: boolean }`
  - `export interface ShardStatus { readonly shardId: string; readonly pid: number; readonly state: 'starting' | 'active' | 'draining' | 'exited'; readonly botIds: readonly string[]; readonly rssBytes: number; readonly heapUsedBytes: number; readonly activeWorkers: number }`
  - `export class ClusterPool`:
    - `connect(options: ConnectOptions): Promise<{ botId: string; shardId: string; epoch: string }>` (places bot onto least-loaded active shard under `maxBotsPerShard`, spawning a fresh child shard process via sanitized `fork()` when needed)
    - `submitTask(opts: SubmitPoolTaskOptions): Promise<unknown>` (routes task strictly to the shard owning `opts.botId`)
    - `recycleShard(shardId: string, opts?: { reconnectOnFreshShard?: boolean }): Promise<{ migratedBots: number; oldPid: number; newShardId?: string }>`
      1. Marks old shard `'draining'` (blocks new bot placements).
      2. Awaits in-flight tasks on old shard up to `recycleDrainTimeoutMs`.
      3. Disconnects old shard bots, reconnects them on a fresh shard if `reconnectOnFreshShard: true`, terminates old child process (**genuinely returning 100% of old shard OS RSS pages to the OS kernel!**), and verifies exit!
    - `getShardStatuses(): readonly ShardStatus[]`
    - `renderClusterPrometheusMetrics(): string`
    - `close(): Promise<void>` (drains and hard-reaps every child shard process tree on shutdown, zero zombies!)

- [ ] **Step 1: Write failing L2 test `test/l2/cluster-pool-sharding.test.ts`**
  - Configure `ClusterPool({ maxBotsPerShard: 2, maxShards: 4 })` against `LoopbackMcServer` (`1.21.4`).
  - Connect 4 bots → assert **2 distinct child shard processes** (`pid1 !== pid2`) spawn, holding 2 bots each!
  - Dispatch a real Tier 2 task through `cluster.submitTask({ botId: 'cbot0', ... })` → succeeds end-to-end across Supervisor → Shard Child Process → Tier 2 Worker!
  - **Review Focus #9 (Rolling OS-RSS recycle & crash isolation):**
    - Call `cluster.recycleShard(shard1Id, { reconnectOnFreshShard: true })` → assert old `pid1` exits completely, fresh shard `shard3` spawns with `pid3 !== pid1`, both bots reconnect cleanly on `shard3`, and bots on untouched `shard2` stay connected with **0** interruption!
    - Kill `shard2` abruptly (`process.kill(pid2, 'SIGKILL')`) → assert supervisor detects unexpected exit, cleans dead shard state, and `shard3` stays 100% healthy!
    - Call `await cluster.close()` → assert all child shard PIDs exit cleanly (zero orphans!).

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run build:test; node --test dist-test/test/l2/cluster-pool-sharding.test.js`
  - Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `src/cluster/{shard-protocol,shard-host,cluster-pool}.ts`**
  - Register cleanup hooks so child shards exit cleanly if IPC channel disconnects (`process.on('disconnect', ...)`).

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build; npm run typecheck; node --test dist-test/test/l2/cluster-pool-sharding.test.js`
  - Expected: PASS (`V2-G11`).

- [ ] **Step 5: Commit**
  - `git add src/cluster test/l2/cluster-pool-sharding.test.ts`
  - `git commit -m "feat(v12): implement multi-process ClusterPool shard supervisor with rolling OS-RSS recycling"`

---

### Task 61: Shared Persistent Spatial World Knowledge DB (`node:sqlite`)

**Gates:** `V2-G12`, Review Focus #10

**Files:**
- Create: `src/swarm/world-db.ts`
- Test: `test/l1/world-db.test.ts`

**Interfaces:**
- Consumes: `node:sqlite` (`DatabaseSync` — built into Node `>=22.5`, zero native npm compile deps!)
- Produces:
  - `export interface ContainerSnapshotRecord { readonly dimension: string; readonly x: number; readonly y: number; readonly z: number; readonly kind: string; readonly itemsJson: string; readonly observedByBotId: string; readonly observedAtMs: number }`
  - `export interface PoiRecord { readonly id: string; readonly dimension: string; readonly x: number; readonly y: number; readonly z: number; readonly category: 'ore' | 'chest' | 'sign' | 'waypoint' | 'hazard'; readonly label: string; readonly metaJson?: string; readonly observedByBotId: string; readonly observedAtMs: number }`
  - `export class SpatialWorldDb`:
    - `constructor(dbPath: string)` (sets `PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL;` and runs idempotent schema migrations for `chunks_meta`, `containers`, `pois`, `resource_locks`)
    - `upsertChunkMeta(entry: { dimension: string; cx: number; cz: number; baseSha256: string; observedByBotId: string; observedAtMs: number }): void`
    - `upsertContainer(record: ContainerSnapshotRecord): void`
    - `upsertPoi(record: PoiRecord): void`
    - `queryPoisInBox(dimension: string, min: Vec3, max: Vec3, category?: PoiRecord['category']): PoiRecord[]`
    - `findNearestPoi(dimension: string, origin: Vec3, category: PoiRecord['category'], limit?: number): Array<PoiRecord & { distance: number }>`
    - `acquireSpatialLock(lockKey: string, ownerBotId: string, ttlMs: number, nowMs?: number): boolean` (atomic SQLite transaction preventing two bots from claiming the same chest/chunk/block!)
    - `releaseSpatialLock(lockKey: string, ownerBotId: string): void`
    - `close(): void`

- [ ] **Step 1: Write failing test `test/l1/world-db.test.ts`**
  - Create temp SQLite DB file; insert POIs (chests, signs, diamond ore veins) from Bot A, then open from a second `SpatialWorldDb` handle (simulating Bot B / Shard 2) → verify `queryPoisInBox` and `findNearestPoi` return exact sorted distances!
  - **Review Focus #10 (Concurrent WAL writes & atomic locks):** Run interleaved writes from 2 separate `SpatialWorldDb` connections on the same file with zero `SQLITE_BUSY` errors; verify `acquireSpatialLock('chest:0,64,0', 'botA', 5000)` returns `true`, second call by `'botB'` returns `false`, and after TTL expiry `'botB'` acquires cleanly!

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run build:test; node --test dist-test/test/l1/world-db.test.js`
  - Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `src/swarm/world-db.ts`**

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build; npm run typecheck; node --test dist-test/test/l1/world-db.test.js`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/swarm/world-db.ts test/l1/world-db.test.ts`
  - `git commit -m "feat(v12): implement WAL-backed node:sqlite SpatialWorldDb with atomic spatial locks"`

---

### Task 62: Multi-Bot `SwarmBrain` & Work-Stealing Spatial Task DAG (`V2-G12`)

**Gates:** `V2-G12`

**Files:**
- Create: `src/swarm/spatial-partitioner.ts` (partitions 3D bounding boxes into non-overlapping quarry/strip/scout region tiles with deterministic ordering and minimum bot separation)
- Create: `src/swarm/swarm-brain.ts`
- Modify: `src/index.ts` (export `MetricsRegistry`, `ClusterPool`, `SpatialWorldDb`, `partitionBoundingBox`, `SwarmBrain`)
- Test: `test/l2/swarm-brain-coordination.test.ts`

**Interfaces:**
- Consumes: `src/swarm/world-db.ts`, `src/bot/bot-pool.ts`, `src/cluster/cluster-pool.ts`
- Produces:
  - `export interface SwarmJobUnit { readonly unitId: string; readonly region: { readonly minX: number; readonly minY: number; readonly minZ: number; readonly maxX: number; readonly maxY: number; readonly maxZ: number }; readonly dependsOn?: readonly string[]; readonly taskRef: ModuleRef<unknown>; readonly extraArgs?: Record<string, unknown> }`
  - `export interface SwarmJobReport { readonly jobId: string; readonly completedUnits: number; readonly failedUnits: number; readonly stolenUnits: number; readonly unitOutcomes: Readonly<Record<string, { botId: string; status: 'completed' | 'failed'; attempts: number }>> }`
  - `export class SwarmBrain`:
    - `constructor(opts: { readonly pool: BotPool; readonly worldDb: SpatialWorldDb; readonly maxAttemptsPerUnit?: number; readonly leaseTtlMs?: number })`
    - `runDag(jobId: string, botIds: readonly string[], units: readonly SwarmJobUnit[], signal?: AbortSignal): Promise<SwarmJobReport>`
      - Respects DAG `dependsOn` edges strictly.
      - Acquires `worldDb.acquireSpatialLock(unitId, botId, leaseTtlMs)` before dispatching.
      - Automatically **steals & reassigns** any unit whose assigned bot disconnects, enters quarantine, or throws a retryable worker crash — up to `maxAttemptsPerUnit`!

- [ ] **Step 1: Write failing L2 test `test/l2/swarm-brain-coordination.test.ts`**
  - Create a 6-unit spatial DAG (`u1..u4` parallel leaf regions, `u5` depends on `u1+u2`, `u6` depends on `u3+u4+u5`) across 3 live `LiteBot`s on `LoopbackMcServer`.
  - Force `bot1` to fail/disconnect mid-`u2` → assert `SwarmBrain` detects failure, steals `u2` onto `bot0`/`bot2` (`stolenUnits >= 1`), respects DAG dependency ordering (`u5` starts strictly after `u1` and `u2` finish), and completes all 6/6 units with zero duplicate concurrent region execution!

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run build:test; node --test dist-test/test/l2/swarm-brain-coordination.test.js`
  - Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `src/swarm/spatial-partitioner.ts`, `src/swarm/swarm-brain.ts`, and export in `src/index.ts`**

- [ ] **Step 4: Full V12 verification & Chronicle V12 seal**
  - Run: `npm run build; npm run typecheck; npm test`
  - Update `.chronicle/projects/mineflayer-lite/versions/v12.md`, `master_evolution.md`, `graveyard_of_traps.md` → `chronicle_helper.py validate` & `complete` (advances to **V13**).
  - Commit V12 cleanly.

---

# CHRONICLE V13 (`v2.0.0`) — Cross-Language Daemon (REST/WS/gRPC), Python SDK, `mflite` CLI/TUI, Live 2D Fleet Minimap & Visual Replay Simulator

**Version Goal:** Make the entire platform operable from any language, terminal, or browser via an authenticated HTTP/WebSocket/gRPC daemon (`Item #13`), a clean Python client SDK (`Item #13`), an interactive `mflite` CLI + `mflite top` ANSI dashboard (`Item #13`), and a zero-bundler live 2D fleet minimap + 100x offline `.mflite` visual replay web UI (`Item #14`), culminating in `mineflayer-lite@2.0.0`.

**Gates:** `V2-G13` (Daemon, Python SDK & `mflite` CLI/TUI), `V2-G14` (2D Minimap, Replay UI, Packaging & Honest `v2.0.0` Release Audit), Review Focus #10.

---

### Task 63: Authenticated HTTP REST + RFC 6455 WebSocket + gRPC-Ready Daemon Server

**Gates:** `V2-G13`, Review Focus #10

**Files:**
- Create: `proto/mineflayer_lite.proto` (canonical gRPC service contract: `MineflayerLiteService` with `ConnectBot`, `DisconnectBot`, `ListBots`, `SendChat`, `GetUiSnapshot`, `SubmitTask`, `StreamEvents`, `GetMetrics`)
- Create: `src/daemon/auth.ts` (constant-time `timingSafeEqual` bearer token verification + loopback bind guard!)
- Create: `src/daemon/ws-hub.ts` (zero-dependency RFC 6455 WebSocket upgrade, text frame encode/decode, masked client frames, ping/pong keepalive, topic subscription filtering, backpressure slow-client disconnect!)
- Create: `src/daemon/grpc-bridge.ts` (JSON/Protobuf handler router matching `proto/mineflayer_lite.proto` so optional `@grpc/grpc-js` consumers bind directly without duplicating business logic)
- Create: `src/daemon/server.ts`
- Test: `test/l2/daemon-api.test.ts`

**Interfaces:**
- Consumes: `node:http`, `node:crypto`, `src/bot/bot-pool.ts`, `src/cluster/cluster-pool.ts`, `src/observability/metrics.ts`, `src/swarm/world-db.ts`
- Produces:
  - `export interface DaemonServerOptions { readonly host?: string; readonly port?: number; readonly authToken?: string; readonly pool: BotPool; readonly cluster?: ClusterPool; readonly metrics?: MetricsRegistry; readonly worldDb?: SpatialWorldDb; readonly enableDashboard?: boolean; readonly flightDumpDir?: string }`
  - **Security invariant (Review Focus #10):** If `host` is not `'127.0.0.1'` / `'::1'` / `'localhost'` AND `(!authToken || authToken.length < 32)`, constructor MUST throw `ProtocolCapabilityError('DAEMON_AUTH_REQUIRED_FOR_NON_LOOPBACK')` before calling `server.listen()`!
  - REST Endpoints:
    - `GET /health`
    - `GET /metrics` (Prometheus text exposition)
    - `GET /api/v1/bots`, `POST /api/v1/bots`, `DELETE /api/v1/bots/:botId`
    - `POST /api/v1/bots/:botId/chat`, `GET /api/v1/bots/:botId/ui`, `GET /api/v1/bots/:botId/radar`, `GET /api/v1/bots/:botId/inventory`
    - `POST /api/v1/bots/:botId/tasks`
    - `GET /api/v1/world/pois`
    - `GET /api/v1/flights`, `GET /api/v1/flights/:filename` (serves parsed `.mflite` timeline JSON for visual replay UI)
    - `WS /ws` (live filtered stream of `bot.state`, `bot.chat`, `bot.radar`, `bot.pose`, `cluster.stats`)

- [ ] **Step 1: Write failing L2 test `test/l2/daemon-api.test.ts`**
  - **Review Focus #10:** Assert `new DaemonServer({ host: '0.0.0.0', pool })` throws `ProtocolCapabilityError` synchronously (refuses unauthenticated non-loopback bind!).
  - Start authenticated daemon (`authToken: 'a'.repeat(32)`) on `127.0.0.1:0` wired to a `BotPool` + `LoopbackMcServer`:
    - Unauthenticated `GET /api/v1/bots` → `401 Unauthorized`.
    - Authenticated `POST /api/v1/bots` connects a live `LiteBot`, `POST /api/v1/bots/:id/chat` sends `/ping` (verified on `LoopbackMcServer`), `GET /metrics` returns valid Prometheus text, and a real WebSocket client on `/ws` receives live chat & state events!
    - Verify no proxy password or `authToken` ever appears in any JSON response.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run build:test; node --test dist-test/test/l2/daemon-api.test.js`
  - Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `proto/mineflayer_lite.proto` and `src/daemon/{auth,ws-hub,grpc-bridge,server}.ts`**

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build; npm run typecheck; node --test dist-test/test/l2/daemon-api.test.js`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add proto src/daemon test/l2/daemon-api.test.ts`
  - `git commit -m "feat(v13): add authenticated REST/WebSocket/gRPC-ready DaemonServer"`

---

### Task 64: Cross-Language Python Client SDK (`sdk/python/mineflayer_lite_client/`)

**Gates:** `V2-G13`

**Files:**
- Create: `sdk/python/mineflayer_lite_client/pyproject.toml`
- Create: `sdk/python/mineflayer_lite_client/__init__.py`
- Create: `sdk/python/mineflayer_lite_client/client.py` (zero-external-dependency Python 3.10+ client using stdlib `urllib.request` + `json` exposing `MineflayerLiteClient(base_url, auth_token)` with `health()`, `list_bots()`, `connect_bot(...)`, `disconnect_bot(bot_id)`, `send_chat(bot_id, message)`, `get_ui(bot_id)`, `get_radar(bot_id)`, `submit_task(bot_id, ref, args)`, `query_pois(...)`)
- Test: `test/l2/python-sdk-contract.test.ts` (spawns `python` against a live loopback `DaemonServer` + `LoopbackMcServer` to verify real cross-language Python → Node Daemon → Minecraft Bot round-trip!)

- [ ] **Step 1: Write Python SDK files and `test/l2/python-sdk-contract.test.ts`**
- [ ] **Step 2: Run contract test**
  - Run: `npm run build:test; node --test dist-test/test/l2/python-sdk-contract.test.js`
  - Expected: PASS (Python connects bot, sends chat, reads UI snapshot, disconnects cleanly through live loopback daemon!).
- [ ] **Step 3: Commit**
  - `git add sdk/python test/l2/python-sdk-contract.test.ts`
  - `git commit -m "feat(v13): add zero-dep Python client SDK and live daemon contract test"`

---

### Task 65: `mflite` CLI & Live ANSI `mflite top` Terminal Dashboard

**Gates:** `V2-G13`

**Files:**
- Create: `src/cli/top-view.ts` (pure ANSI renderer taking `FleetTopSnapshot` → deterministic terminal table string showing shards, RSS/heap/arrayBuffers, per-bot tier `T0`/`T1`/`T2`, health, proxy, queue depth, and rolling chat/kick log — 100% unit-testable without a TTY!)
- Create: `src/cli/index.ts` (`#!/usr/bin/env node` CLI supporting: `mflite daemon start [--host] [--port] [--token] [--dashboard]`, `mflite bots list|connect|disconnect`, `mflite top [--url] [--token]`, `mflite replay <file.mflite> [--summary]`, `mflite drift-check`, `mflite --version`, `mflite --help`)
- Modify: `package.json` (add `"bin": { "mflite": "./dist/cli/index.js" }`)
- Test: `test/l1/cli-and-top-view.test.ts`

- [ ] **Step 1: Write failing test `test/l1/cli-and-top-view.test.ts`**
  - Verify `renderTopView(snapshot)` formats bot tiers (`T0`/`T1`/`T2`), quarantine flags, shard RSS/heap MB, and rolling kick log cleanly within specified terminal width (`cols: 100`).
  - Spawn `node dist/cli/index.js --version`, `--help`, and `replay <temp.mflite> --summary` → verify exit `0` and structured summary output!

- [ ] **Step 2: Run test to verify failure**
  - Run: `npm run build:test; node --test dist-test/test/l1/cli-and-top-view.test.js`
  - Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `src/cli/top-view.ts`, `src/cli/index.ts`, and update `package.json` `bin`**

- [ ] **Step 4: Verify tests pass**
  - Run: `npm run build; npm run typecheck; node --test dist-test/test/l1/cli-and-top-view.test.js`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/cli package.json test/l1/cli-and-top-view.test.ts`
  - `git commit -m "feat(v13): add mflite CLI and live ANSI mflite top fleet dashboard"`

---

### Task 66: Live 2D Fleet Minimap & Offline High-Speed `.mflite` Visual Replay Simulator

**Gates:** `V2-G14`

**Files:**
- Create: `assets/dashboard/index.html` (clean zero-bundler HTML5 `<canvas>` 2D fleet minimap + bot inspector panel + `.mflite` flight replay scrubber with 1x/10x/50x/100x playback controls)
- Create: `assets/dashboard/styles.css`
- Create: `assets/dashboard/app.js` (vanilla ESM browser script connecting to `/ws` + `/api/v1/bots` + `/api/v1/flights/:filename`, rendering chunk coverage grid, bot markers + facing cones, entity radar dots, inventory/scoreboard/chat inspector, and timeline scrubber!)
- Modify: `scripts/copy-assets.mjs` (verify & include `assets/dashboard/*` in `assets/manifest.json` SHA-256 inventory)
- Modify: `src/daemon/server.ts` (serve `assets/dashboard/*` at `/dashboard/` when `enableDashboard: true`, with strict path-traversal protection!)
- Test: `test/l2/dashboard-and-replay-ui.test.ts`

- [ ] **Step 1: Write `assets/dashboard/{index.html,styles.css,app.js}`, update `scripts/copy-assets.mjs` & `src/daemon/server.ts`, and write `test/l2/dashboard-and-replay-ui.test.ts`**
  - Verify `GET /dashboard/` serves valid HTML (`200`), `GET /dashboard/app.js` serves valid ESM (`application/javascript`, zero syntax errors verified via `node --check`), `GET /dashboard/../../package.json` returns `403`/`404` (path-traversal blocked!), and `GET /api/v1/flights/:file` streams a real recorded `.mflite` trace ready for 1x–100x playback!

- [ ] **Step 2: Run test & verify**
  - Run: `npm run build; npm run typecheck; node --test dist-test/test/l2/dashboard-and-replay-ui.test.js`
  - Expected: PASS.

- [ ] **Step 3: Commit**
  - `git add assets/dashboard scripts/copy-assets.mjs src/daemon/server.ts test/l2/dashboard-and-replay-ui.test.ts`
  - `git commit -m "feat(v13): add zero-bundler live 2D fleet minimap and 100x .mflite visual replay UI"`

---

### Task 67: `v2.0.0` Packaging Audit (`Pkg P01`–`P07`), CI Matrix, Honest `G9` Docs & Chronicle V13 Seal (`V2-G14`)

**Gates:** `V2-G14`, `G8`, `G9`, `Pkg P01`–`Pkg P07`

**Files:**
- Modify: `package.json` (bump `version` to `"2.0.0"`, expose clean subpath `exports` for `.`, `./tasks`, `./worker-entry`, `./daemon`, `./cluster`, `./swarm`, `./cli`, `./package.json`; keep `native/`, `sdk/`, `research/`, `test/`, `.chronicle/`, `benchmarks/` strictly excluded from core tarball `files`)
- Modify: `src/index.ts` (`PACKAGE_VERSION = '2.0.0'`)
- Modify: `scripts/check-package.mjs` & `test/packaging/package-validation.test.ts` (extend `Pkg P01`–`P07` to assert: `dist/cli/index.js`, `assets/dashboard/index.html`, zero `native/`/`sdk/` leak in core `.tgz`, **zero** runtime `mineflayer`/`prismarine-chat` import across ALL parent `dist/` files, and fresh-consumer TypeScript compilation of `v2.0.0` APIs!)
- Modify: `README.md`, `docs/COMPATIBILITY_MATRIX.md`, `.github/workflows/ci.yml` (add `check:drift` job, update honest `V2-G01`–`V2-G14` ledger, preserve every `G9` non-claim explicitly!)

- [ ] **Step 1: Update `package.json`, `src/index.ts`, packaging validators, docs, and CI workflow**
- [ ] **Step 2: Execute the complete `v2.0.0` end-to-end verification battery**
  - Run: `npm run check:package; npm run check:drift; npm run test:l3`
  - Expected:
    - `npm run build` & `npm run typecheck`: exit `0`.
    - `npm test` (ALL V2–V13 L1 + L2 suites): **100% PASS, 0 FAIL, 0 SKIPPED**.
    - `npm run test:pkg` (`Pkg P01`–`P07`): **100% PASS**, zero parent `mineflayer` runtime import, reproducible double-pack SHA-256.
    - `npm run check:drift`: exit `0` (`PASS`).
    - `npm run test:l3`: explicit `PASS` (if provisioned) or structured `NOT_PROVISIONED` (never silent pass).
- [ ] **Step 3: Fresh whole-branch code & secret review**
  - Audit every changed/added file for zero leaked credentials, zero parent `mineflayer` imports, zero broken types, and strict `G9` honesty.
- [ ] **Step 4: Seal Chronicle V13 & Commit `v2.0.0`**
  - Update `.chronicle/projects/mineflayer-lite/versions/v13.md`, `master_evolution.md`, `graveyard_of_traps.md` → run `chronicle_helper.py validate` & `complete`.
  - Commit cleanly (`git tag -a v2.0.0` / push / `npm publish` only upon explicit user sign-off).

---

## Non-Interference Matrix for Existing `v1.0.0` Files

Before modifying any existing `v1.0.0` file, executors MUST verify these exact backward-compatibility contracts:

| Existing `v1.0.0` File | Modified In | Non-Interference Rule |
|---|---|---|
| `src/tier0/write-arbiter.ts` | Task 38 | `rateLimiter` option is optional (`undefined` = zero behavioral change); `submitReserved()` NEVER invokes rate limiter. |
| `src/recorder/state-recorder.ts` | Tasks 39, 49 | `dispose()` and `resetForTransfer()` are purely additive; existing `freezeBoundary()` / `recordInbound()` unchanged. |
| `src/bot/lite-bot.ts` | Tasks 38–40, 46, 49, 59 | All new `ConnectOptions` (`rateLimit`, `flightRecorder`, `autoTransfer`, `metrics`, `proxyPool`) are optional with backward-compatible defaults; `bot.ui` & `bot.radar` mount read-only with zero outbound capability. |
| `src/bot/bot-pool.ts` | Tasks 39, 59 | `sharedChunks` and `metrics` options are optional; default isolated `MemoryChunkStore` behavior unchanged. |
| `src/transport/auth-router.ts` | Task 48 | `tokenVault` and `authPacer` options are optional; existing `createIsolatedAuthContext()` fail-closed proxy routing unchanged. |
| `src/tier2/handoff-manager.ts` & `worker-entry.ts` | Tasks 51, 57 | `transportMode` defaults to `'message-port'`; `'sab-ring'` is strictly opt-in; existing `MessagePort` protocol v1 unchanged. |
| `src/tier1/hashed-slot.ts` | Tasks 52, 56 | Default `Crc32cHashedSlotAdapter` preserves exact fail-closed `MissingHashAdapterError` for unmapped/unverified complex components. |
| `src/tier2/plugin-loader.ts` | Task 57 | Existing `resolveAndOrderPlugins` / `awaitInjectionAndAssertProviders` order and error codes preserved; teardown adapters strictly additive. |

---

## Master Traceability Matrix (All 14 Large-Scale Items → Tasks 38–67 → Chronicle V7–V13)

| # | Large-Scale Feature Suggested | Owning Tasks | Chronicle Version | Release Gate |
|---:|---|---|---|---|
| **1** | Real-Server L3 Matrix (Vanilla/Paper/Velocity/GrimAC) & Complex `1.21.5–26.1` `HashedSlot` KAT Unlock | Tasks 55–56 | **V11** (`v1.5.0`) | `V2-G08` / `G7` |
| **2** | Content-Addressed Shared Chunk Store (`SharedChunkStore`) + 50-Bot RAM Benchmark | Tasks 39, 41 | **V7** (`v1.1.0`) | `V2-G02` |
| **3** | Multi-Process Fleet Sharding (`ClusterPool`), Rolling OS-RSS Recycle & Prometheus/OTel Metrics | Tasks 59–60 | **V12** (`v1.6.0`) | `V2-G10`, `V2-G11` |
| **4** | Health-Scored `ProxyPoolManager`, AES-256-GCM `TokenVault` + `AuthPacer`, Automatic `U9` Transfer | Tasks 47–50 | **V9** (`v1.3.0`) | `V2-G05`, `U9` |
| **5** | Kick & Desync Flight Recorder (`.mflite` Ring Buffer & Deterministic Offline Replay) | Tasks 40–41 | **V7** (`v1.1.0`) | `V2-G03` |
| **6** | Verified Ecosystem Plugin Compatibility Pack & Upstream `minecraft-protocol` Patch Kit | Tasks 57–58 | **V11** (`v1.5.0`) | `V2-G09` |
| **7** | Expanded Tier 1 Native Modules (`ui-state`, `radar`, `merchant`, `anvil`, `sign-book`, `micro-auto`) | Tasks 42–46 | **V8** (`v1.2.0`) | `V2-G04` |
| **8** | Outbound Token-Bucket Rate Limiter (`WriteArbiter`, Liveness-Exempt) & Kinematic Pacing | Tasks 38, 41 | **V7** (`v1.1.0`) | `V2-G01` |
| **9** | Lock-Free `SharedArrayBuffer` SPSC Ring Bridge (`Option A**`) | Tasks 51, 54 | **V10** (`v1.4.0`) | `V2-G06` |
| **10** | Shared Persistent `node:sqlite` `SpatialWorldDb` & Work-Stealing `SwarmBrain` Task DAG | Tasks 61–62 | **V12** (`v1.6.0`) | `V2-G12` |
| **11** | Optional Rust (`napi-rs`) Native Accelerator (`native/`) + Bit-Exact Pure-JS Fallback | Tasks 52–54 | **V10** (`v1.4.0`) | `V2-G07` |
| **12** | Automated Protocol Drift Guard CLI (`scripts/protocol-drift-guard.mjs`) | Task 58 | **V11** (`v1.5.0`) | `V2-G09` |
| **13** | Authenticated REST/WS/gRPC Daemon, Zero-Dep Python SDK & `mflite` CLI / `mflite top` TUI | Tasks 63–65 | **V13** (`v2.0.0`) | `V2-G13` |
| **14** | Zero-Bundler Live 2D Fleet Minimap & Offline 100x `.mflite` Visual Replay Web UI + `v2.0.0` Release | Tasks 66–67 | **V13** (`v2.0.0`) | `V2-G14` |
