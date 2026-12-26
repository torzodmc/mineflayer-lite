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
