# Compatibility & Gate Verification Matrix (`G0`–`G9`)

**Package:** `mineflayer-lite@1.0.0`  
**Node.js:** `>=22` (verified locally on `v24.22.3`, Windows 11 x64)  
**Pinned Stack:** `mineflayer@4.39.0`, `minecraft-protocol@1.68.0`, `minecraft-data@3.119.0`, `mineflayer-pathfinder@2.4.5`, `socks@2.8.11`, `proxy-agent@8.0.3`

---

## 1. Minecraft Protocol Matrix

| Version | Tier 0 Zero-Parse + Control Plane (`G1`) | Tier 1 Modules (`G2`) | Tier 2 Option A\* Worker (`G3`–`G5`) | `compact-all` (`U5`) | `HashedSlot` CRC32C | Real Vanilla/Paper L3 (`G7`) |
|---|---|---|---|---|---|---|
| `1.20.2` (boundary) | PASS (L1/L2) | PASS (JSON chat) | Boundary covered | N/A | N/A (legacy NBT) | `NOT_PROVISIONED` |
| `1.20.4` | PASS (L1/L2) | PASS (L1/L2) | PASS (L2 Worker) | PASS (L2) | N/A (legacy NBT) | `NOT_PROVISIONED` |
| `1.21.1` | PASS (L1/L2) | PASS (L1) | Covered via matrix | Covered | N/A (full components) | `NOT_PROVISIONED` |
| `1.21.3` (boundary) | PASS (L1/L2) | PASS (cursor/inv) | Covered via matrix | Covered | N/A (full components) | `NOT_PROVISIONED` |
| `1.21.4` | PASS (L1/L2) | PASS (L1/L2) | PASS (L2 + Pathfinder) | PASS (L2) | N/A (full components) | `NOT_PROVISIONED` |
| `1.21.5` | Protocol cutoff unit-tested | PASS (guard & CRC32C) | Covered | Covered | PASS (absent/plain/primitives; complex fail-closed) | `NOT_PROVISIONED` |
| `1.21.11` | PASS (L1/L2) | PASS | Covered | Covered | PASS (absent/plain/primitives; complex fail-closed) | `NOT_PROVISIONED` |
| `26.1` | PASS (L1/L2) | PASS (L1) | PASS (L2 + Packed Consumer) | PASS (L2) | PASS (absent/plain/primitives; complex fail-closed) | `NOT_PROVISIONED` |

---

## 2. Master Release Gate Ledger (`G0`–`G9`)

| Gate | Scope | Status | Evidence |
|---|---|---|---|
| `G0` | Foundations, errors, memory ledger, VarInt, buffer ownership, manifest durability (`U14`, `U15`, `U17`, `U18`) | **PASS** | `test/l1/{core-version-and-memory,varint-coords-buffers-goldens,manifest-codec-durability,egress-and-probe}.test.ts` |
| `G1` | Tier 0 Pre-ProtoDef router, `LiteNmpClient`, `Tier0ControlPlane`, `WriteArbiter`, `Tier0ChatService` (`I01`–`I04`, `C14`) | **PASS** | `test/l1/{pre-protodef-router,control-plane,chat-service-and-arbiter,state-recorder-model}.test.ts`, `test/l2/{lite-nmp-client,tier0-protocol-matrix}.test.ts` |
| `G2` | Tier 1 `ScopedClientProxy`, JSON/NBT `ComponentParser`, 5 modules, fail-closed Proxy/SRV/Auth (`U01`–`U05`, `U10`–`U13`, `I05`, `I14`, `I15`) | **PASS** | `test/l1/{scoped-client-proxy,component-parser,tier1-modules,proxy-uri-and-srv}.test.ts`, `test/l2/tier1-and-proxy-integration.test.ts` |
| `G3` | Option A\* Worker bridge, `VirtualNmpClient`, replay adapters, 12-step `ReplayDriver`, `PluginLoader`, `TaskRunner` (`C01`–`C06`, `C13`, `C15`, `U3`, `U4`, `U6`–`U8`) | **PASS** | `test/l1/{bridge-protocol-and-launch-spec,virtual-nmp-client,mineflayer-adapters,replay-driver,plugin-loader,task-runner-and-rpc}.test.ts`, `test/l2/handoff-state-machine.test.ts` |
| `G4` | Handoff `S`/`A`/`D` barriers, reconfiguration, crash recovery & quarantine (`C05`, `C07`–`C12`, `I10`–`I12`) | **PASS** | `test/l2/bridge-faults-and-reconfig.test.ts` |
| `G5` | Plugin hydration & `mineflayer-pathfinder@2.4.5` A\* block awareness (`I06`, `I07`, `P01`–`P11`) | **PASS** | `test/l1/plugin-loader.test.ts`, `test/l2/plugin-hydration-and-pathfinder.test.ts` |
| `G6` | `BotPool`, 20-bot multi-fault stress (`I16`), leak soak (`I17`), 50-bot production-router capacity (`C16`) | **PASS** | `test/l1/bot-pool-scheduler.test.ts`, `test/l2/stress-and-soak.test.ts`, `benchmarks/v5-capacity-report.md` |
| `G7` | Real Vanilla/Paper/Minestom JAR E2E + Live Proxy & Live Microsoft Auth (`U9`) | **`NOT_PROVISIONED`** | Opt-in harnesses in `test/l3/{real-server-e2e,live-proxy-auth-and-transfer}.test.ts` (explicitly report `NOT_PROVISIONED` without local JARs/live credentials; zero silent pass) |
| `G8` | Packaging, dev workers, tarball allowlist, fresh-consumer `26.1` smoke & NodeNext types (`Pkg P01`–`Pkg P07`), CI workflow | **PASS** | `scripts/check-package.mjs`, `test/packaging/package-validation.test.ts`, `.github/workflows/ci.yml` |
| `G9` | Honest Claim Audit | **PASS** | All unsupported claims explicitly excluded below and in `README.md` |

---

## 3. Explicit Non-Claims (`G9` Honesty Boundary)

1. **No 100% immediate Worker OS RSS reclamation claim:** Measured in both V1 Benchmark B and V5 `benchmarks/v5-capacity-report.md` (`382.08 MB` post-hydrate and post-close), Node/V8 native allocators retain OS pages after Worker termination. Workers are an isolate-containment boundary, not an immediate RSS-zeroing mechanism.
2. **No arbitrary third-party plugin compatibility claim:** Only `mineflayer-pathfinder@2.4.5` and CJS/ESM/dual plugin contracts are runtime-verified; `minecrafthawkeye` is strictly gated to `dedicatedIsolate: true`, and `mineflayer-web-inventory` is wrapped with `{ startOnLoad: false }`.
3. **No anti-cheat bypass guarantee:** No live server anti-cheat testing was run (`G7` is `NOT_PROVISIONED`).
4. **No unverified complex `HashedSlot` codec guessing:** Only absent cursors, plain stacks, pre-hashed components, and canonical primitive/unit/text `HashOps` codecs are enabled in `Crc32cHashedSlotAdapter`; unmapped complex components throw `MissingHashAdapterError`.
5. **No silent proxy direct fallback:** `directFallbackPolicy` defaults strictly to `'never'` across both game TCP tunnels and Microsoft auth HTTP requests.
