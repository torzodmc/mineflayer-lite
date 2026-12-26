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
