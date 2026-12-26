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
