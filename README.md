# mineflayer-lite (`v2.0.0`)

An industrial-scale, 3-tier lazy-hydration Minecraft Java Edition bot platform built on `node-minecraft-protocol`, `worker_threads`, and native Node `>=22` primitives (ESM-only, zero mandatory native compile dependencies).

## Architecture Overview

1. **Tier 0 — Permanent Physical Session, Pre-ProtoDef Selective Router & Guardrails (`src/tier0/`, `src/recorder/`, `src/diagnostics/`)**
   - Permanently owns the real TCP socket, encryption, compression, `keep_alive`, `pong`, `teleport_confirm`, NaN-guarded `chunk_batch_received`, `1.21.2+` `tick_end`, `1.21.4+` `player_loaded`, `1.20.5+` cookies & automatic `transfer` (`U9`), single-UUID resource pack policy, singular `Tier0ChatService`, and `WriteArbiter`.
   - **Outbound Rate Limiter (`OutboundRateLimiter`):** Per-class & global token buckets that **never** throttle Tier 0 liveness packets.
   - **Content-Addressed Shared Chunks (`SharedChunkPool`):** SHA-256 deduplication across clustered bots (98.0% chunk payload savings across 50 hub bots) with strictly isolated per-bot deltas.
   - **`.mflite` Flight Recorder (`FlightRecorder` / `loadFlightDump` / `replayFlightIntoVirtualClient`):** Hard-capped, secret-redacted, SHA-256 verified gzipped post-mortem dumps replayable offline.
2. **Tier 1 — Zero-Mineflayer Scoped Protocol Modules & Resilient Fleet Transport (`src/tier1/`, `src/transport/`)**
   - **0** runtime `mineflayer` or `prismarine-chat` imports in parent-process modules (enforced automatically in packaging tests).
   - Built-in modules: `chat`, `chest`, `respawn`, `activity`, `interceptor`, read-only `ui-state` (scoreboards, teams, tab, bossbars, titles, action bar — stays live during Tier 2!), read-only `radar` (proximity zones), `merchant`, `anvil`, `sign-book`, `micro-auto` (hotbar, auto-fish, eat), and kinematic `pacing`.
   - Fail-closed `ProxyPoolManager` (sticky affinity, EWMA scoring, `auth-407` quarantine, zero direct fallback), AES-256-GCM `EncryptedTokenVault`, 429-safe `GlobalAuthPacer`, and automatic `TransferCoordinator` (`U9`).
3. **Tier 2 — Isolated Worker Hydration (`Option A*` & `Option A**`), Ecosystem Plugins & Native Acceleration (`src/tier2/`, `src/native/`)**
   - Dedicated disposable 1-bot-per-Worker isolates hosting real `mineflayer@4.39.0` behind a 219-site `VirtualNmpClient` with `S`/`A`/`D` barriers, heartbeat watchdog, crash recovery, and reverse-order teardown wrappers for 7 ecosystem plugins + `mineflayer-pathfinder@2.4.5`.
   - Opt-in lock-free `SharedArrayBuffer` SPSC ring bridge (`transportMode: 'sab-ring'`) with `outSeq` FIFO fencing and oversize `MessagePort` fallback.
   - Pluggable `NativeAccelerator` with bit-exact pure-JS fallback and optional Rust `napi-rs` workspace (`native/`).
4. **Fleet Operations — Multi-Process `ClusterPool`, Observability, `SpatialWorldDb`, `SwarmBrain`, Daemon, Python SDK, CLI/TUI & Web UI (`src/cluster/`, `src/observability/`, `src/swarm/`, `src/daemon/`, `src/cli/`, `assets/dashboard/`, `sdk/python/`)**
   - **`ClusterPool`:** Multi-process child shard supervisor with IPC task routing, `SIGKILL` isolation, and **rolling OS-RSS shard recycling** returning 100% of old shard pages to the OS kernel.
   - **`MetricsRegistry`:** Zero-dep Prometheus 0.0.4 + OpenTelemetry sink hook.
   - **`SpatialWorldDb` & `SwarmBrain`:** Built-in `node:sqlite` WAL spatial DB with atomic TTL resource locks + work-stealing multi-bot spatial Task DAG.
   - **`DaemonServer`, Python SDK, `mflite` CLI/TUI & 2D Minimap/Replay UI:** Authenticated HTTP REST + RFC 6455 WebSocket + gRPC-ready daemon (`proto/mineflayer_lite.proto`), zero-dep Python 3.10+ client (`sdk/python/`), `mflite top` ANSI dashboard, and zero-bundler live 2D fleet minimap + 100x `.mflite` visual replay UI (`/dashboard/`).

## Quick Start

```ts
import { createLiteBot, createBotPool, ClusterPool, DaemonServer } from 'mineflayer-lite'
import { WORKFLOW_INTERPRETER_V1_REF } from 'mineflayer-lite/tasks'

const pool = createBotPool({
  maxConcurrentWorkers: 2,
  sharedChunks: { clusterId: 'hub-1' },
})

const bot = await pool.connect({
  host: '127.0.0.1',
  port: 25565,
  username: 'litebot',
  version: '1.21.4',
  auth: 'offline',
  autoTransfer: true,
})

console.log('Sidebar:', bot.ui.getSnapshot().sidebar?.title)

// Lazily hydrate a full isolated Mineflayer Worker (MessagePort or opt-in sab-ring)
const handle = await bot.hydrate({ transportMode: 'sab-ring', enablePhysics: true })
const task = handle.runTask(WORKFLOW_INTERPRETER_V1_REF, { steps: [{ op: 'wait', ms: 100 }] })
await task.result
await handle.dehydrate()
await pool.close()
```

## CLI Usage

```bash
npx mflite daemon start --host 127.0.0.1 --port 8787 --dashboard
npx mflite top --url http://127.0.0.1:8787
npx mflite replay ./flight-bot-kick-1.mflite --summary
```

## Scripts & Verification

```bash
npm run build           # Compile ESM + declarations + sourcemaps + verified dashboard assets
npm run typecheck       # Strict TypeScript check across src + tests
npm run check:drift     # Automated protocol drift guard across 12 MC versions (1.20.2 - 26.1)
npm test                # Full offline L1 + L2 suite
npm run test:pkg        # Packaging, tarball allowlist, parent import guard & fresh-consumer smoke
npm run test:l3         # Opt-in L3 real-server, live proxy/auth & optional Rust parity harnesses
npm run check:package   # End-to-end release gate (build + typecheck + test + test:pkg + tarball check)
```

See [docs/COMPATIBILITY_MATRIX.md](docs/COMPATIBILITY_MATRIX.md) for the complete `G0`–`G9` and `V2-G01`–`V2-G14` verification ledger and explicit `G9` honesty boundaries.
