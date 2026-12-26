# Compatibility & Gate Verification Matrix (`G0`–`G9`, `V2-G01`–`V2-G14`)

**Package:** `mineflayer-lite@2.0.0`  
**Node.js:** `>=22` (verified locally on `v24.22.3`, Windows 11 x64)  
**Pinned Stack:** `mineflayer@4.39.0`, `minecraft-protocol@1.68.0`, `minecraft-data@3.119.0`, `mineflayer-pathfinder@2.4.5`, `socks@2.8.11`, `proxy-agent@8.0.3`

---

## 1. Minecraft Protocol Matrix

| Version | Tier 0 Zero-Parse + Control Plane (`G1`) | Tier 1 Extended Modules (`G2`, `V2-G04`) | Tier 2 Option A\* & A\*\* SAB Ring (`G3`–`G5`, `V2-G06`) | `compact-all` (`U5`) | `HashedSlot` CRC32C (`V2-G08`) | Real Vanilla/Paper/Velocity L3 (`G7`) |
|---|---|---|---|---|---|---|
| `1.20.2` (boundary) | PASS (L1/L2) | PASS (JSON chat + sign/book) | Boundary covered | N/A | N/A (legacy NBT) | `NOT_PROVISIONED` |
| `1.20.4` | PASS (L1/L2) | PASS (L1/L2) | PASS (MessagePort & SAB Ring) | PASS (L2) | N/A (legacy NBT) | `NOT_PROVISIONED` |
| `1.21.1` | PASS (L1/L2) | PASS (L1) | Covered via matrix | Covered | N/A (full components) | `NOT_PROVISIONED` |
| `1.21.3` (boundary) | PASS (L1/L2) | PASS (cursor/inv) | Covered via matrix | Covered | N/A (full components) | `NOT_PROVISIONED` |
| `1.21.4` | PASS (L1/L2) | PASS (L1/L2) | PASS (MessagePort, SAB Ring, Pathfinder, 8-Plugin Pack) | PASS (L2) | N/A (full components) | `NOT_PROVISIONED` |
| `1.21.5` | Protocol cutoff & drift guard PASS | PASS (guard & CRC32C) | Covered | Covered | PASS (primitives; opt-in spec complex; unmapped fail-closed) | `NOT_PROVISIONED` |
| `1.21.11` | PASS (L1/L2 + drift guard) | PASS | Covered | Covered | PASS (primitives; opt-in spec complex; unmapped fail-closed) | `NOT_PROVISIONED` |
| `26.1` | PASS (L1/L2 + drift guard) | PASS (L1/L2) | PASS (MessagePort, SAB Ring & Packed Consumer) | PASS (L2) | PASS (primitives; opt-in spec complex; unmapped fail-closed) | `NOT_PROVISIONED` |

---

## 2. Release Gate Ledger (`G0`–`G9` & `V2-G01`–`V2-G14`)

| Gate | Scope | Status | Evidence |
|---|---|---|---|
| `G0`–`G6` | Foundations, Tier 0/1/2 core, `BotPool`, `compact-all` (`U5`), 50-bot baseline (`C16`) | **PASS** | `test/l1/*`, `test/l2/*`, `benchmarks/v5-capacity-report.md` |
| `G7` | Real Vanilla/Paper/Minestom/Velocity JAR E2E + Live Proxy & Live Microsoft Auth | **`NOT_PROVISIONED`** | `test/l3/{real-server-e2e,live-proxy-auth-and-transfer}.test.ts`, `scripts/l3-provision.mjs`, `test/l3/docker-compose.l3.yml` |
| `G8`–`G9` | Packaging (`Pkg P01`–`P07`), CI matrix, zero parent `mineflayer` runtime imports, honest claims | **PASS** | `scripts/check-package.mjs`, `test/packaging/package-validation.test.ts`, `.github/workflows/ci.yml` |
| `V2-G01` | Outbound token-bucket rate limiter (Tier 0 liveness-exempt) & kinematic pacing | **PASS** | `test/l1/rate-limiter-and-pacing.test.ts`, `test/l2/v7-safety-shared-chunks-flight.test.ts` |
| `V2-G02` | SHA-256 content-addressed `SharedChunkPool` + per-bot delta isolation (98.0% 50-bot dedup) | **PASS** | `test/l1/shared-chunk-store.test.ts`, `test/l2/v7-safety-shared-chunks-flight.test.ts`, `benchmarks/v7-shared-chunk-report.md` |
| `V2-G03` | Bounded `.mflite` flight recorder, secret redaction, SHA-256 verification & offline replay | **PASS** | `test/l1/flight-recorder.test.ts`, `test/l2/v7-safety-shared-chunks-flight.test.ts` |
| `V2-G04` | Expanded zero-Mineflayer Tier 1 modules (`ui-state`, `radar`, `merchant`, `anvil`, `sign-book`, `micro-auto`) | **PASS** | `test/l1/{tier1-ui-state-and-radar,tier1-extended-gui,tier1-micro-auto}.test.ts`, `test/l2/tier1-extended-modules.test.ts` |
| `V2-G05` | Fail-closed `ProxyPoolManager`, AES-256-GCM `EncryptedTokenVault`, `GlobalAuthPacer` & Auto `U9` Transfer | **PASS** | `test/l1/proxy-pool-and-vault.test.ts`, `test/l2/{auto-transfer-u9,fleet-proxy-pool-integration}.test.ts` |
| `V2-G06` | Lock-free `SharedArrayBuffer` SPSC ring bridge (`Option A**`) with `outSeq` fence & crash safety | **PASS** | `test/l1/sab-ring.test.ts`, `test/l2/sab-ring-hydration.test.ts`, `benchmarks/v10-sab-bridge-report.md` |
| `V2-G07` | Pluggable `NativeAccelerator` pure-JS fallback + optional Rust `napi-rs` crate (`native/`) | **PASS (JS) / `NOT_PROVISIONED` (Rust)** | `test/l1/native-accelerator-parity.test.ts`, `test/l3/native-rust-parity.test.ts` |
| `V2-G08` | Multi-server L3 orchestrator, KAT capture tool & provenance-tagged complex `HashedSlot` codecs | **PASS (Unit/KAT-tool) / `NOT_PROVISIONED` (Live JARs)** | `test/l1/hashed-slot-complex-codecs.test.ts`, `test/l3/kat-capture.ts`, `scripts/l3-provision.mjs` |
| `V2-G09` | 7-plugin ecosystem teardown/quiesce pack, `protocol-drift-guard.mjs` (`12` MC versions) & upstream NMP patch | **PASS** | `test/l2/plugin-ecosystem-pack.test.ts`, `test/l1/protocol-drift-guard.test.ts`, `docs/upstream-nmp-patch.diff` |
| `V2-G10` | Zero-dep Prometheus 0.0.4 + OpenTelemetry sink `MetricsRegistry` | **PASS** | `test/l1/metrics-registry.test.ts` |
| `V2-G11` | Multi-process `ClusterPool` shard supervisor, rolling OS-RSS shard recycling & `SIGKILL` isolation | **PASS** | `test/l2/cluster-pool-sharding.test.ts` |
| `V2-G12` | Native `node:sqlite` WAL `SpatialWorldDb` & work-stealing `SwarmBrain` spatial DAG | **PASS** | `test/l1/world-db.test.ts`, `test/l2/swarm-brain-coordination.test.ts` |
| `V2-G13` | Authenticated REST/WS/gRPC-ready `DaemonServer`, zero-dep Python SDK & `mflite` CLI / `mflite top` | **PASS** | `test/l2/{daemon-api,python-sdk-contract}.test.ts`, `test/l1/cli-and-top-view.test.ts` |
| `V2-G14` | Zero-bundler live 2D fleet minimap + 100x `.mflite` visual replay UI & `v2.0.0` packaging audit | **PASS** | `test/l2/dashboard-and-replay-ui.test.ts`, `test/packaging/package-validation.test.ts` |

---

## 3. Explicit Non-Claims (`G9` Honesty Boundary)

1. **No single-process 100% immediate Worker OS RSS reclamation claim:** Terminating a `worker_threads` Worker inside a single Node process isolates faults and frees JS heap, but native/allocator pages may stay resident. True OS-level RSS page return is achieved via **multi-process shard recycling (`ClusterPool.recycleShard()`)**, where the old child OS process exits completely.
2. **No arbitrary third-party plugin compatibility claim:** Pre-replay teardown wrappers cover the 7 audited ecosystem plugin contracts + real `mineflayer-pathfinder@2.4.5`; arbitrary un-audited plugins remain unverified.
3. **No anti-cheat bypass guarantee:** No live server anti-cheat testing was run (`G7` is `NOT_PROVISIONED`). Outbound rate-limiting & smooth look pacing are protocol hygiene tools, not anti-cheat bypass guarantees.
4. **No unverified complex `HashedSlot` silent guessing:** Complex `1.21.5+` DFU `HashOps` codecs (`enchantments`, `lore`, `custom_data`, `dyed_color`, `potion_contents`, `attribute_modifiers`) are explicitly tagged `'hashops-spec'` and **disabled by default** (`allowSpecDerivedComplexCodecs: false`) until opted in or verified via `test/l3/kat-capture.ts` against a live vanilla JAR; unmapped components always throw `MissingHashAdapterError`.
5. **No silent proxy direct fallback & no unauthenticated remote daemon bind:** `ProxyPoolManager` and `AuthRouter` default strictly to fail-closed (`ProxyPoolExhaustedError`); `DaemonServer` refuses non-loopback bind without a `>= 32`-char Bearer token.
