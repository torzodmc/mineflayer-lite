# mineflayer-lite

A 3-tier, lazy-hydration Minecraft Java Edition bot framework built on `node-minecraft-protocol` and Node.js `worker_threads` (ESM-only, Node `>=22`).

## Architecture Overview

1. **Tier 0 — Permanent Physical Session & Pre-ProtoDef Selective Router (`src/tier0/`, `src/recorder/`)**
   - Permanently owns the real TCP socket, encryption, compression, `keep_alive`, `pong`, `teleport_confirm`, NaN-guarded `chunk_batch_received`, `1.21.2+` `tick_end`, `1.21.4+` `player_loaded`, `1.20.5+` cookies & transfer intent `3`, single-UUID resource pack policy, singular `Tier0ChatService`, and `WriteArbiter`.
   - Routes heavy packets (`map_chunk`, `update_light`, `entity_metadata`, etc.) **before** ProtoDef deserialization into a bounded `PassiveStateRecorder` (`MemoryChunkStore` or gzip/brotli SHA-256 `AppendOnlyChunkStore`, plus `players-only`, `raw-journal`, or `compact-all` entity modes).
2. **Tier 1 — Leak-Proof Scoped Protocol Modules (`src/tier1/`, `src/transport/`)**
   - Zero runtime `mineflayer` or `prismarine-chat` imports in the parent process.
   - `ScopedClientProxy` isolates listeners, timers (non-resurrectable), abort signals, child scopes, and memory reservations with deterministic Tier 2 coexistence (`suspend`, `read-only`, `unmount`).
   - Built-in modules: JSON/anonymous-NBT `chat`, `chest` (with Castagnoli CRC32C `HashedSlot` support for `1.21.5–26.1`), edge-triggered `respawn`, version-adaptive `activity`, and `interceptor`.
   - Custom fail-closed proxy/SRV/auth transport coordinator (`socks4`/`4a`/`5`/`5h`, HTTP/HTTPS `CONNECT`, RFC 2782 SRV preserving `originalServerHost`, per-account serialized `profilesFolder`, fail-closed `ProxyAgent` + proxied `fetchImpl` with zero silent direct fallback).
3. **Tier 2 — Option A\* Isolated Worker Hydration (`src/tier2/`, `src/bot/bot-pool.ts`, `src/tasks.ts`)**
   - Spawns cold, dedicated 1-bot-per-Worker isolates hosting real `mineflayer@4.39.0` + pre-replay trusted plugins (e.g. `mineflayer-pathfinder@2.4.5`) behind a full 219-site `VirtualNmpClient`.
   - `S`/`A`/`D` handoff barriers, generation-fenced `WriteArbiter`, credit/byte backpressure, heartbeat watchdog, synchronous lease revocation on Worker crash/infinite-loop/OOM, protocol-specific recovery + `needsInventoryResync` quarantine, and graceful dehydration back to Tier 0/1 on the exact same physical socket & epoch.
   - `BotPool` orchestrates multi-bot fleets with `maxConcurrentWorkers`, FIFO/priority scheduling, reject/wait backpressure, `MemoryLedger` admission, and idle TTL dehydration.

## Quick Start

```ts
import { createLiteBot, createBotPool } from 'mineflayer-lite'
import { WORKFLOW_INTERPRETER_V1_REF } from 'mineflayer-lite/tasks'

const bot = await createLiteBot({
  host: '127.0.0.1',
  port: 25565,
  username: 'litebot',
  version: '1.21.4',
  auth: 'offline',
})

await bot.chat.runCommand('/ping')

// Lazily hydrate a full isolated Mineflayer Worker only when needed
const handle = await bot.hydrate({ enablePhysics: true })
const task = handle.runTask(WORKFLOW_INTERPRETER_V1_REF, {
  steps: [{ op: 'wait', ms: 100 }],
})
await task.result
await handle.dehydrate() // returns to Tier 0/1 on the same physical connection
await bot.disconnect()
```

## Exact Pinned Dependencies & Supported Versions

- **Pinned Runtime Stack:** `mineflayer@4.39.0`, `minecraft-protocol@1.68.0`, `minecraft-data@3.119.0`, `prismarine-chunk@1.41.0`, `prismarine-world@3.7.0`, `prismarine-item@1.18.0`, `prismarine-registry@1.12.0`, `prismarine-chat@1.13.0`, `socks@2.8.11`, `proxy-agent@8.0.3`, optional peer `mineflayer-pathfinder@2.4.5`.
- **Automated L1/L2 Matrix Versions:** `1.20.4`, `1.21.1`, `1.21.4`, `1.21.11`, `26.1` plus protocol boundary cutoffs `1.20.2` and `1.21.3`.

## Honest Scope & Known Limitations

See [docs/COMPATIBILITY_MATRIX.md](docs/COMPATIBILITY_MATRIX.md) and [benchmarks/v5-capacity-report.md](benchmarks/v5-capacity-report.md) for the full Gate `G0`–`G9` verification matrix. In particular:
- **Worker OS RSS retention:** Terminating a Node.js `Worker` provides strict isolate containment and releases JS heap/buffers, but does **not** guarantee 100% immediate OS RSS return to pre-spawn baseline due to native allocator page retention.
- **`1.21.5–26.1` `HashedSlot` clicks:** Absent cursors (`undefined`), plain zero-component stacks, pre-hashed components, and canonical primitive/unit/text components are implemented via Castagnoli CRC32C (`Crc32cHashedSlotAdapter`). Unmapped complex component codecs intentionally fail closed with `MissingHashAdapterError` rather than guessing unverified wire hashes.
- **L3 Real-Server & Live Microsoft Auth:** Opt-in harnesses (`test/l3/`) explicitly report `NOT_PROVISIONED` when external Vanilla/Paper/Minestom JARs or live Microsoft credentials/proxies are not supplied. No anti-cheat bypass guarantee is claimed.
- **Plugin Compatibility:** Pre-replay trusted plugins are verified on `mineflayer-pathfinder@2.4.5` and CJS/ESM/dual mocks; arbitrary third-party plugins that mutate shared state or rely on unrecorded custom packets are not guaranteed compatible.

## Scripts

```bash
npm run build           # Compile ESM + declarations + sourcemaps + assets
npm run typecheck       # Strict TypeScript check across src + tests
npm test                # Full offline L1 + L2 suite
npm run test:pkg        # Packaging, tarball allowlist & fresh-consumer smoke (Pkg P01-P07)
npm run test:l3         # Opt-in L3 real-server & live proxy/auth harnesses
node scripts/benchmark-50bots.mjs  # Reproducible 50-bot capacity benchmark
```
