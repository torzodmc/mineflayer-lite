# Persistent-state recorder and deterministic hydration replay specification

**Audit basis.** Direct inspection of installed `mineflayer@4.39.0`, `minecraft-protocol@1.68.0`, `minecraft-data@3.119.0`, `prismarine-world@3.7.0`, and `prismarine-chunk@1.41.0` on 2026-12-14–15. **V** means verified at the cited package/schema lines; **I** means a recorder/replay design inference; **U** means an unresolved compatibility question requiring an executable/live test. No compatibility, memory reduction, compression ratio, or throughput result is inferred from source alone.

## 0. Version/schema identity and normative state model

The audit traverses the actual `packet` VarInt mapper and the `params` switch for CONFIGURATION and PLAY in each schema, rather than treating an orphan `packet_*` type declaration as proof that a packet is emitted. Schema inheritance is explicit in `minecraft-data`: 1.18/1.18.1 use `pc/1.18`, 1.18.2 uses `pc/1.18.2`; 1.20.1 uses `pc/1.20`; 1.20.4 uses `pc/1.20.3`; 1.20.6 uses `pc/1.20.5`; 1.21/1.21.1 use `pc/1.21.1`; 1.21.8 uses the same-shaped `pc/1.21.8` file as 1.21.6 for the fields tabulated below; and 26.1 uses `pc/26.1` (`minecraft-data@3.119.0:minecraft-data/data/dataPaths.json:L1089-L1104,L1115-L1130,L1139-L1154,L1294-L1309,L1372-L1386,L1426-L1441,L1453-L1468,L1480-L1495,L1615-L1635,L1723-L1748`). The independently named 1.19, 1.19.2, 1.19.3, 1.19.4, 1.20, 1.20.2, 1.21.3, 1.21.4, 1.21.5, 1.21.6, 1.21.9, and 1.21.11 schemas were also traversed (`minecraft-data@3.119.0:minecraft-data/data/dataPaths.json:L1165-L1180,L1191-L1206,L1217-L1232,L1242-L1257,L1268-L1283,L1319-L1344,L1507-L1527,L1534-L1554,L1561-L1581,L1588-L1608,L1642-L1662,L1696-L1716`).

**I — normative distinction.** A *persistent* value is one that can change the decoded Mineflayer/world/UI state observed after the recorder boundary without another copy of the packet that established it. Request/response packets, one-shot sounds/particles/display events, and connection-control packets are retained only when they have a live correlation, phase effect, or persistent protocol-history role; they are not relabelled persistent merely because they can be logged. Signed/chat-history state is assessed separately in G rather than treated as a one-shot message event. “Latest-only” never means “safe to reorder”: construction, full overwrite, patch, delete, and phase packets retain their dependencies and original sequence numbers.

```text
RECORDING (one ordered ingress stream per connection epoch)
  │ seq at the post-compression ordered tap; byte-exact mode taps pre-ProtoDef
  ├─ static/configuration journal ─┐
  ├─ latest-value singleton states ├─ snapshot S at boundary b
  ├─ keyed overwrite/patch maps    │
  ├─ chunk/entity/window stores    │
  └─ reset markers / live tail L   ┘
                                    ▼
HYDRATING (new virtual client + plugins loaded, outbound sink muted)
  configuration/registries → PLAY login/reset → world base
  → entity bases → entity patches → player/tab/score/UI bases
  → inventory bases and cursor → authoritative pose/health/abilities
  → atomically publish boundary b → unmute only required automatic replies
  → apply live tail in seq order → LIVE (physics enabled only after gates)
```

The state-machine stages and muting policy are **I**. The underlying hazards are **V**: `blocks.login` creates/switches the world (`mineflayer@4.39.0:lib/plugins/blocks.js:L523-L561`), `entities.login` clears all entity/player maps and creates `bot.entity` (`mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`), `game` loads registries before it derives dimension height (`mineflayer@4.39.0:lib/plugins/game.js:L66-L83,L95-L101`), and physics refuses to tick outside PLAY, before a finite entity position, or over an unloaded block (`mineflayer@4.39.0:lib/plugins/physics.js:L79-L90`).

## 1. Exhaustive persistent-state clientbound catalog

The tables use NMP/schema names, not wiki aliases. `replace` means an overwrite-latest singleton; `journal` means preserve an ordered base plus later patches; `keyed` means a map/set keyed by the stated identity; `correlated` means only an unresolved live request needs it. Persistence classification and recorder action are **I**; listed wire names/fields and state membership are **V** at each row's citations. A field list is explicitly version-scoped; it is not a claim that earlier releases have the same layout.

### A. Configuration and static/dynamic registries

| Packet / scope | Persistent fields and reduction | Exact evidence |
|---|---|---|
| `registry_data` C, 1.20.2+ | **Ordered journal, not a blind singleton.** 1.20.2–1.20.4 carries one anonymous-NBT `codec`; 1.20.5+ carries `id` + `entries[]` (`key`, optional NBT value). Preserve every distinct registry and the original order; replay before PLAY `login`. Mineflayer passes `packet.codec || packet` to `loadDimensionCodec`. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1788-L1796`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L3272-L3305`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5548-L5581`; `mineflayer@4.39.0:lib/plugins/game.js:L95-L98`; entry shape at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L3272-L3305`. |
| `tags` C and P | Full tag-registry snapshot keyed by `tagType`, with tag names and numeric entry IDs; retain the phase. Before 1.20.2 it is PLAY-only; from 1.20.2 the mapper contains both CONFIGURATION and PLAY forms. PLAY tags are overwritten only by a later PLAY tags packet, never assumed equivalent to the CONFIGURATION set. | 1.18 PLAY fields at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L4298-L4324`; C and P definitions at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1836-L1862,L5166-L5192`; 26.1 C/P at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5597-L5623,L9978-L10004`; nested tag shape at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L3924-L3947`. |
| `feature_flags` C, 1.20.2+ | Replace the enabled feature identifier set; gate registries/blocks/items that depend on it. The schema name is **`feature_flags`**, not `enabled_features`. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1821-L1835`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5582-L5596`. |
| `select_known_packs` C, 1.20.5+ | Correlated phase state: requested `{namespace,id,version}` packs plus the actual response. Do not treat the request itself as registry contents. NMP responds with the same name and an empty `packs` array; a recorder that needs server-selected data must verify what that response produces empirically. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L2696-L2726`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L4851-L4881`; automatic response at `minecraft-protocol@1.68.0:src/client/play.js:L49-L56`. |
| `custom_payload` C/P and registered channels | Preserve arbitrary channel payloads in the raw journal because channel-specific persistence is unknowable generically. `minecraft:brand`/`MC|Brand` may be reduced to overwrite-latest brand; legacy trade/book/command channels need their own schema and correlation. NMP dispatches a registered channel by decoding its schema. | C/P fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5500-L5512,L6642-L6654`; registration/dispatch at `minecraft-protocol@1.68.0:src/client/pluginChannels.js:L15-L35,L51-L81`; brand listener at `mineflayer@4.39.0:lib/plugins/game.js:L21-L28,L92-L94,L138-L140`. |
| `minecraft:register` / `minecraft:unregister` carried by `custom_payload` | Ordered channel-registration set mutations, not independent mapper packets. NMP registers both payload decoders, parses a sequence of NUL-terminated channel names, and emits the channel event. Retain remote registrations separately from the locally registered codec list. | channel registration at `minecraft-protocol@1.68.0:src/client/pluginChannels.js:L19-L35`; payload array parser at `minecraft-protocol@1.68.0:src/client/pluginChannels.js:L51-L67,L83-L107`; enclosing custom-payload schema at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5500-L5512`. |
| LOGIN `success` | Persistent connection identity (`uuid`,`username`,`properties[]`) and the gate into CONFIGURATION/PLAY. Do not replace it with PLAY `login`, which has the different entity/world role. NMP assigns UUID/username before entering configuration. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5281-L5322`; transition/mutation at `minecraft-protocol@1.68.0:src/client/play.js:L32-L47`. |
| LOGIN `login_plugin_request` | Request-correlated channel payload keyed by `messageId`; retain the channel/data and actual response only when the login transaction is in flight. NMP answers as not-understood rather than treating it as persistent world data. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5332-L5348`; automatic response at `minecraft-protocol@1.68.0:src/client/pluginChannels.js:L69-L73`. |
| `declare_recipes` P | Recipe declaration base. Store the latest complete declaration packet plus any later recipe-book changes; do not confuse it with recipe unlock state. 1.21.3+ also has `stoneCutterRecipes`; older declarations have only `recipes`. | 1.18 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L4148-L4297`; boundary at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L7736-L7790`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9923-L9977`. |
| `unlock_recipes` P through 1.21.1 | Apply action add/remove/init plus recipe IDs and book flags in order. Preserve a base action that establishes the set and subsequent deltas; do not replace it with the later packet names when hydrating an older protocol. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3308-L3377`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L5751-L5820`; replacement-family boundary shown by `recipe_book_*` at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L6288-L6432`. |
| `recipe_book_add` / `recipe_book_remove` / `recipe_book_settings` P, 1.21.3+ | Add has `entries[]` and `replace`; remove has `recipeIds[]`; settings are a separate overwrite-latest set. Honor `replace` before adds, apply removals, and retain all four book categories. 1.21.6+ encodes each category as `RecipeBookSetting{open,filtering}`. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L6288-L6432`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.6/protocol.json:L6785-L6877,L6878-L6892,L6906-L6926`; nested setting at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8499-L8511`. |
| `declare_commands` P | Replace command-tree `nodes[]` and `rootIndex`; required before any live tab-completion correlation and before NMP derives message-argument slices for outbound signed commands. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L1956-L1974`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6517-L6535`; node flags/children/redirect/extra data at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L4207-L4277`; NMP command-tree validation/signing-slice derivation at `minecraft-protocol@1.68.0:src/client/chat.js:L303-L375`. |
| `server_data`, `custom_report_details`, `server_links` C/P where mapped | Overwrite-latest server MOTD/icon, report-detail map, and ordered link list respectively; these are persistent server metadata even though they are not world physics. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8653-L8668,L4882-L4908,L4967-L5017`; PLAY mapper/switch membership is evidenced at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10172-L10484` and CONFIGURATION membership at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5633-L5703`. |
| `resource_pack_send` / `add_resource_pack`, `remove_resource_pack` C/P | Key active packs by UUID where present; remove without UUID clears the set. Retain URL/hash/forced/prompt and the phase, plus response correlation. Legacy hash-only packs cannot be safely keyed by an invented UUID. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L4909-L4948`; actual add/remove mutation at `mineflayer@4.39.0:lib/plugins/resource_pack.js:L17-L41`; legacy hash handling at `mineflayer@4.39.0:lib/plugins/resource_pack.js:L43-L55`. |
| `code_of_conduct`, `reset_chat`, `finish_configuration` C | Phase journal, not world singletons. Code of conduct requires acceptance in NMP; reset-chat is a clear marker; finish is the dependency barrier after all configuration state. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5491-L5499,L5522-L5525`; reset-chat definition and CONFIGURATION mapper at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5544-L5547,L5633-L5703`; NMP accept/finish order at `minecraft-protocol@1.68.0:src/client/play.js:L58-L86`. |
| `store_cookie`, `cookie_request` C/P and login-state request | Key stored cookies by `store_cookie.key` and retain bytes across transfer epochs; `cookie_request.cookie` is the lookup identifier and requests are correlated control, not world state. Never put cookies in a publicly shareable replay. | request/store fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L4780-L4821`; play mapping evidence at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10190-L10205`. The complete NMP setup/play handlers contain no cookie listener, so response/retention is a recorder obligation (`minecraft-protocol@1.68.0:src/createClient.js:L68-L77`; `minecraft-protocol@1.68.0:src/client/play.js:L32-L113`). |

**V — dynamic-registry coverage gap.** Mineflayer's PC registry loader handles only chat type, dimension type, and biome registries; it replaces dimension/biome maps from packet entries and uses array indices as numeric IDs for segmented packets (`prismarine-registry@1.12.0:lib/pc/index.js:L9-L78`). It has no `tags` subscriber (`mineflayer@4.39.0:lib/plugins/game.js:L90-L148`). **I:** a recorder must therefore retain the original raw registries/tags even if its own normalized registry model supports more types; otherwise a later Mineflayer or plugin consumer cannot recover data that core ignored.

### B. Overwrite-latest singleton state (with explicit exceptions)

| Packet(s) | State / reduction | Exact evidence |
|---|---|---|
| `login` P | Base, **not merely a singleton**. Fields include entity ID, hardcore, world names, max players, view/simulation distances, respawn flags, limited crafting, `worldState`, secure-chat flag. Keep the original for reset/initialization and derive later values from subsequent packets. | 26.1 direct fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7443-L7497`; nested `SpawnInfo{dimension,name,hashedSeed,gamemode,previousGamemode,isDebug,isFlat,death,portalCooldown,seaLevel}` at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6090-L6147`; older direct layout at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2676-L2750`; initialization mutations at `mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`, `mineflayer@4.39.0:lib/plugins/game.js:L100-L116`. |
| `respawn` P | Ordered world/reset base after login; retain `worldState` and `copyMetadata`. Do not collapse it into login: chunk retention/reset depends on it. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8577-L8589`; 1.18 layout at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3430-L3466`; world-switch checks at `mineflayer@4.39.0:lib/plugins/blocks.js:L563-L580`. |
| `game_state_change` P | One packet has several independent persistent projections: game mode, rain start/stop, rain level, thunder level, limited crafting, and spawn-reset notification. Reduce by reason, not one wholesale “latest game event.” | 26.1 mapper/value fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7010-L7043`; game-mode mutation at `mineflayer@4.39.0:lib/plugins/game.js:L124-L132`; weather mutations at `mineflayer@4.39.0:lib/plugins/rain.js:L14-L29`; spawn-reset event at `mineflayer@4.39.0:lib/plugins/bed.js:L169-L174`. |
| `difficulty` P | Overwrite difficulty and retain `difficultyLocked`; Mineflayer stores only the mapped difficulty. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6402-L6425`; `mineflayer@4.39.0:lib/plugins/game.js:L134-L136`. |
| `abilities` P | Overwrite flags, flying speed, walking speed. Core has no direct `abilities` listener among its client consumers, so raw retention is required for a vanilla/extended model rather than claiming a Mineflayer mutation. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3086-L3102`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7960-L7976`; complete core listener set includes no abilities handler (`mineflayer@4.39.0:lib/loader.js:L4-L46`; inventory/physics listener bodies at `mineflayer@4.39.0:lib/plugins/inventory.js:L34-L38,L707-L851` and `mineflayer@4.39.0:lib/plugins/physics.js:L314-L329,L367-L454,L492-L498`). |
| `held_item_slot` P + serverbound same name | Effective selected hotbar slot is reconciled from both directions; see §E. The clientbound field changes from `i8` in 1.18 to `varint` in 26.1. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3489-L3497`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8892-L8900`; inbound handler at `mineflayer@4.39.0:lib/plugins/inventory.js:L712-L715`; mutation plus outbound echo at `mineflayer@4.39.0:lib/plugins/simple_inventory.js:L51-L60`. |
| `position`, `player_rotation`, `vehicle_move` P | Overwrite the respective local-player/vehicle transform only after resolving relative flags against the correct previous transform. Latest `position` starts with `teleportId`, then position, delta velocity, yaw/pitch, and a nine-flag relative set; `player_rotation` has independent relative booleans, but core assigns its yaw/pitch directly without testing those booleans (`mineflayer@4.39.0:lib/plugins/physics.js:L367-L371`); retain raw values and distinguish core-effective from vanilla-relative interpretation. Preserve teleport IDs as correlation, not as dedup keys. Core's position handler uses relative flags to keep/zero prior velocity rather than assigning the packet's `dx/dy/dz` fields, so effective velocity must be folded from actual handlers (`mineflayer@4.39.0:lib/plugins/physics.js:L379-L420`). | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8325-L8390`; relative flags at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8308-L8324`; vehicle fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7856-L7880`; relative application/ACK/physics enable at `mineflayer@4.39.0:lib/plugins/physics.js:L373-L454`. |
| `update_health` P | Overwrite health, food, saturation. Positive first health emits spawn; zero/nonpositive health drives death/respawn state. Preserve original sign/zero rather than normalizing to alive/dead only. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8875-L8891`; mutation and spawn/death order at `mineflayer@4.39.0:lib/plugins/health.js:L13-L45`. |
| `experience` P | Overwrite bar progress, level, total experience as one packet. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8858-L8874`; `mineflayer@4.39.0:lib/plugins/experience.js:L4-L14`. |
| `update_view_position`, `update_view_distance`, `simulation_distance` P | Independently overwrite chunk-center X/Z, render distance, simulation distance; login contains initial distances but does not obsolete these updates. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8744-L8765,L9271-L9279`; initial login fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7443-L7497`. |
| `update_time`, `set_ticking_state`, `step_tick` P | Keep world age, per-dimension clocks, tick rate/frozen state, and queued step count as distinct values. Latest clock updates are keyed by registry dimension ID and contain `totalTicks`, `partialTick`, `rate`; 1.18 uses `age`,`time`; 1.21.3 adds `tickDayTime:bool`; 26.1 instead uses `clockUpdates`. Do not advance hydrated clocks while physics is gated. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9289-L9327,L9582-L9603`; 1.18 time fields at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3883-L3895`; 1.21.3 variant at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L7147-L7163`; Mineflayer mutation/tick advancement at `mineflayer@4.39.0:lib/plugins/time.js:L16-L52`. |
| `spawn_position` P | Overwrite respawn position; latest also identifies dimension/yaw/pitch through `RespawnData`. Mineflayer stores only the block position. | Alias at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8775-L8775`; `RespawnData`/`GlobalPos` at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L2433-L2462`; mutation at `mineflayer@4.39.0:lib/plugins/spawn_point.js:L5-L11`; 1.18 location/angle at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3870-L3882`. |
| `initialize_world_border`, `world_border_center`, `world_border_size`, `world_border_lerp_size`, `world_border_warning_delay`, `world_border_warning_reach` P | One initialized border base followed by independently overwrite-latest center, diameter/lerp, warning time, warning blocks. Do not use the nonexistent schema name `world_border_warning_distance`. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7102-L7138,L8678-L8734`; 1.18 shows the older `speed:varlong` representation at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L4386-L4479`. |
| `game_rule_values` P, 26.1 | Replace/update the named string-valued game-rule set as one versioned payload; retain raw until a live test establishes whether proxies send full or partial lists. Each entry is `{name:string,value:string}`. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7044-L7058`; entry type at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L4194-L4206`. |
| `statistics` P | Latest raw statistics payload, keyed on normalized `{categoryId,statisticId}` only after confirming full-versus-delta behavior on the target server. No core Mineflayer statistics model is initialized by the listed plugins. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6211-L6241`; default plugin list at `mineflayer@4.39.0:lib/loader.js:L4-L46`. |
| `playerlist_header` P | Overwrite header **and** footer together, including explicit empty values. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9474-L9486`; both mutations at `mineflayer@4.39.0:lib/plugins/tablist.js:L10-L30`. |
| `server_data` / resource-pack state | Server metadata is a singleton; active resource packs are keyed as specified in A. Do not discard hashes/UUIDs merely because a headless bot does not render textures. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8653-L8668,L4909-L4948`; active pack mutations at `mineflayer@4.39.0:lib/plugins/resource_pack.js:L17-L41`. |

### C. Chunk columns, block entities, light, and block/map deltas

| Packet | Required recorder treatment | Exact evidence |
|---|---|---|
| `map_chunk` | Per-dimension/per-column full base keyed by decoded `(x,z)`; retain chunk data, heightmaps, block entities, light masks/arrays. A later full column starts a new checkpoint; apply only subsequent block/light/tile deltas. Heightmaps are NBT through 1.21.4 and an array from 1.21.5; `chunkData` becomes the `ByteArray` alias but remains VarInt-length-prefixed. | 1.18 complete shape at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2400-L2511`; 1.21.5 shape at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L5480-L5606`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7148-L7287`; `ByteArray` inheritance at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L35-L40`; Mineflayer column/block-entity mutation at `mineflayer@4.39.0:lib/plugins/blocks.js:L301-L335`. |
| `unload_chunk` | Evict the whole column atomically: block/light state, block entities, paintings at that location, and queued deltas. Coordinate order changes at 1.20.2; see the raw matrix below. | 1.18 `(chunkX,chunkZ)` at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2329-L2341`; 1.20.2 `(chunkZ,chunkX)` at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L2966-L2978`; deletion at `mineflayer@4.39.0:lib/plugins/blocks.js:L40-L42,L242-L244`. |
| `update_light` | Per-column light patch/base; do not allocate a fictional full block column on replay unless Mineflayer compatibility requires it. Core creates an empty `Chunk` when light arrives first, then loads parsed light. | 26.1 fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7358-L7442`; core allocation/mutation at `mineflayer@4.39.0:lib/plugins/blocks.js:L263-L275`. |
| `block_change` | Ordered point mutation keyed by absolute packed position; overwrite-latest per point only after all preceding full-column bases are fixed. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6306-L6318`; packed position inheritance at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L3616-L3635`; state mutation at `mineflayer@4.39.0:lib/plugins/blocks.js:L396-L399`. |
| `multi_block_change` | Ordered section mutation. Decode signed section `(x,z,y)` from the 22/22/20 bitfield; fold each record to its absolute point. Pre-1.20 has an extra trust/suppression boolean; 1.18 uses `varlong` records while 1.19+ uses `varint`, so raw offsets must be schema-driven. | 1.18 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2056-L2097`; 1.19 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.19/protocol.json:L2175-L2216`; boolean removal at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20/protocol.json:L2405-L2442`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8603-L8640`; coordinate/point mutation at `mineflayer@4.39.0:lib/plugins/blocks.js:L363-L394`. |
| `tile_entity_data` (the audited target-family block-entity update name) | Ordered per-block-entity overwrite keyed by absolute position; includes action and optional anonymous NBT. `block_entity_data` is not a mapped target-family name, and `update_tile` is not either; use the actual schema mapper. | 1.18 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L1756-L1772`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6268-L6284`; complete 1.18/26.1 PLAY mappers at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L4542-L4780` and `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10172-L10484`; core mutation at `mineflayer@4.39.0:lib/plugins/blocks.js:L452-L469`. |
| `map_chunk.blockEntities[]` | Preserve within the full column base. Each entry packs local X/Z in one byte, then `y:i16`, `type:varint`, optional NBT; it is not an absolute position and cannot be found by a fixed offset after the two chunk ints without parsing heightmaps/chunkData. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L3949-L3983`; placement into columns at `mineflayer@4.39.0:lib/plugins/blocks.js:L320-L333`. |
| `chunk_biomes` P, 1.20.2+ | Ordered biome deltas keyed by each entry's chunk coordinates. After the array-count VarInt, each entry starts with `z:i32,x:i32` (`packedChunkPos`), followed by length-prefixed data; the coordinates are not at packet-body offset zero and no Y field exists in this type. Omission from a block-state-only compactor must mark the snapshot biome-incomplete. | packet at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L5376-L5407`; inherited coordinate type at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L414-L426`; latest packet/type at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6439-L6465,L3655-L3667`. |
| `explosion` | **Journal when it mutates blocks.** Through 1.21.1, `affectedBlockOffsets[]` produces air updates in core. From 1.21.3 the schema instead has optional `playerKnockback` and no offsets; 26.1 adds center/radius/blockCount/blockParticles but still no `affectedBlockOffsets`. Keep knockback for local velocity and never invent block removals for the newer shape. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L4451-L4525`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L4945-L4976`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6955-L6996`; core block/velocity mutations at `mineflayer@4.39.0:lib/plugins/blocks.js:L401-L411` and `mineflayer@4.39.0:lib/plugins/physics.js:L314-L329`. |
| `block_action` | Not a general block-state overwrite. Retain chest/trapped-chest `byte2` open count if reproducing core's `openCountByPos`; note/piston events are transient notifications. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6285-L6305`; core stored count versus event-only branches at `mineflayer@4.39.0:lib/plugins/block_actions.js:L58-L97`. |
| `block_break_animation` | Optional transient overlay keyed by `(entityId,location)`, stage 0–9; out-of-range removes it. It does not change block state and may be excluded from a headless persistent snapshot only with `transientVisuals:false`. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6251-L6266`; core behavior at `mineflayer@4.39.0:lib/plugins/block_actions.js:L99-L112`. |
| `map` | Persistent map-content state keyed by `itemDamage`: scale, locked, icons, and optional patch rows/columns/data. Keep a full base plus patches unless the implementation proves every payload is full. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2751-L2868`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7502-L7619`. |
| `bundle_delimiter`, `chunk_batch_start`, `chunk_batch_finished` | Ordered grouping/correlation markers, not additional block state. Snapshot compaction may remove a batch only after retaining every state mutation inside it; live-tail replay must preserve delimiter order. Core computes and writes `chunk_batch_received` on finished, so snapshot replay must suppress that historical response. | Batch fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6426-L6438`; bundle mapper/switch at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10172-L10190,L10327-L10340`; core response at `mineflayer@4.39.0:lib/plugins/blocks.js:L277-L300`; NMP bundle queue at `minecraft-protocol@1.68.0:src/client.js:L89-L115`. |

**V — batch/bundle continuation state is not block state but still affects the live protocol.** Chunk batch start records wall time; finish updates `weightedAverage`/`oldSampleWeight` and computes the next `chunksPerTick` (`mineflayer@4.39.0:lib/plugins/blocks.js:L277-L300`). Replaying those historical timings cannot reproduce the next response deterministically, so `ProtocolLocalState.chunkBatch` must be restored through an adapter rather than recomputed from hydration wall time. NMP permanently disables bundle queuing after its queue exceeds 32 (`minecraft-protocol@1.68.0:src/client.js:L89-L115`); preserve `bundleParserEnabled` and choose snapshot boundaries with `bundleDepth=0`, or checkpoint the entire bundle queue explicitly. **I:** deferring a boundary to the bundle end is simpler and loses no state because later packets remain in the live tail.

`update_sign` has a core client listener and mutates sign text (`mineflayer@4.39.0:lib/plugins/blocks.js:L428-L445`), but the audited 1.18–26.1 PLAY mappers use `tile_entity_data` for the persistent block-entity path and do not map clientbound `update_sign`; the complete endpoint mappers are cited in the tile row. **I:** retain the listener for older/out-of-scope protocols, but do not synthesize `update_sign` for this audit's versions.

#### Raw-body coordinate extraction: every audited schema family

**Mapper evidence for every numeric ID in both raw matrices** (field layouts use the per-cell definition citations): 1.18 `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L4542-L4780`; 1.18.2 `minecraft-data@3.119.0:minecraft-data/data/pc/1.18.2/protocol.json:L4542-L4780`; 1.19 `minecraft-data@3.119.0:minecraft-data/data/pc/1.19/protocol.json:L4792-L5032`; 1.19.2 `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.2/protocol.json:L4952-L5198`; 1.19.3 `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L4997-L5241`; 1.19.4 `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.4/protocol.json:L5220-L5472`; 1.20/1.20.1 `minecraft-data@3.119.0:minecraft-data/data/pc/1.20/protocol.json:L5199-L5451`; 1.20.2 `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L5453-L5709`; 1.20.3/1.20.4 `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L5723-L5987`; 1.20.5/1.20.6 `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L7147-L7421`; 1.21/1.21.1 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L7336-L7614`; 1.21.3 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L7831-L8123`; 1.21.4 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L7863-L8155`; 1.21.5 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L8252-L8544`; 1.21.6 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.6/protocol.json:L8556-L8854`; 1.21.8 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.8/protocol.json:L8556-L8854`; 1.21.9 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.9/protocol.json:L9686-L9994`; 1.21.11 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L9921-L10229`; 26.1 `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10172-L10484`.

“Body” below means packet bytes **after decoding the leading packet-ID VarInt**. NMP's public `raw` buffer contains ID + params after decompression, not an outer TCP frame (`minecraft-protocol@1.68.0:src/client.js:L82-L90`; `protodef@1.19.0:src/compiler.js:L110-L121`). `i32` is signed big-endian four bytes (`protodef@1.19.0:src/datatypes/numeric.js:L103-L111`). **V:** `map_chunk` begins with `x:i32,z:i32` in every row, so `x=readInt32BE(idWidth+0)` and `z=readInt32BE(idWidth+4)` relative to the ID-inclusive raw buffer. **V:** the same two-int premise is false as an X/Z assumption for `unload_chunk` from 1.20.2 onward: the first int is Z and the second X. `update_light` instead begins with two VarInts and has no fixed eight-byte coordinate prefix.

| Release/schema | `map_chunk` ID; first body fields | `unload_chunk` ID; first body fields | `update_light` first body fields |
|---|---|---|---|
| 1.18, 1.18.1 / `pc/1.18` | `0x22`; `x:i32, z:i32`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2400-L2511` | `0x1d`; `chunkX:i32, chunkZ:i32`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2329-L2341` | `chunkX:varint, chunkZ:varint`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2587-L2675` |
| 1.18.2 / `pc/1.18.2` | `0x22`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18.2/protocol.json:L2400-L2511` | `0x1d`; `chunkX:i32, chunkZ:i32`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18.2/protocol.json:L2329-L2341` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18.2/protocol.json:L2587-L2675` |
| 1.19 / `pc/1.19` | `0x1f`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19/protocol.json:L2523-L2634` | `0x1a`; `chunkX:i32, chunkZ:i32`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19/protocol.json:L2452-L2464` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19/protocol.json:L2710-L2798` |
| 1.19.2 / `pc/1.19.2` | `0x21`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.2/protocol.json:L2594-L2705` | `0x1c`; `chunkX:i32, chunkZ:i32`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.2/protocol.json:L2523-L2535` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.2/protocol.json:L2781-L2869` |
| 1.19.3 / `pc/1.19.3` | `0x20`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L2673-L2784` | `0x1b`; `chunkX:i32, chunkZ:i32`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L2602-L2614` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L2860-L2948` |
| 1.19.4 / `pc/1.19.4` | `0x24`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.4/protocol.json:L2782-L2893` | `0x1e`; `chunkX:i32, chunkZ:i32`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.4/protocol.json:L2711-L2723` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.4/protocol.json:L2969-L3057` |
| 1.20, 1.20.1 / `pc/1.20` | `0x24`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20/protocol.json:L2782-L2889` | `0x1e`; `chunkX:i32, chunkZ:i32`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20/protocol.json:L2711-L2723` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20/protocol.json:L2965-L3049` |
| 1.20.2 / `pc/1.20.2` | `0x25`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L3038-L3145` | `0x1f`; **`chunkZ:i32, chunkX:i32`**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L2966-L2978` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L3221-L3305` |
| 1.20.3, 1.20.4 / `pc/1.20.3` | `0x25`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L3185-L3292` | `0x1f`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L3112-L3124` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L3368-L3452` |
| 1.20.5, 1.20.6 / `pc/1.20.5` | `0x27`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L4469-L4576` | `0x21`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L4346-L4358` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L4643-L4727` |
| 1.21, 1.21.1 / `pc/1.21.1` | `0x27`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L4649-L4756` | `0x21`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L4526-L4538` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L4823-L4907` |
| 1.21.3 / `pc/1.21.3` | `0x28`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L5100-L5207` | `0x22`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L4977-L4989` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L5274-L5358` |
| 1.21.4 / `pc/1.21.4` | `0x28`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L5114-L5221` | `0x22`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L4991-L5003` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L5292-L5376` |
| 1.21.5 / `pc/1.21.5` | `0x27`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L5480-L5606` | `0x21`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L5357-L5369` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L5677-L5761` |
| 1.21.6 / `pc/1.21.6` | `0x27`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.6/protocol.json:L5563-L5702` | `0x21`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.6/protocol.json:L5440-L5452` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.6/protocol.json:L5773-L5857` |
| 1.21.8 / `pc/1.21.8` | `0x27`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.8/protocol.json:L5563-L5702` | `0x21`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.8/protocol.json:L5440-L5452` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.8/protocol.json:L5773-L5857` |
| 1.21.9 / `pc/1.21.9` | `0x2c`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.9/protocol.json:L6697-L6836` | `0x25`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.9/protocol.json:L6561-L6573` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.9/protocol.json:L6907-L6991` |
| 1.21.11 / `pc/1.21.11` | `0x2c`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L6932-L7071` | `0x25`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L6796-L6808` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L7142-L7226` |
| 26.1 / `pc/26.1` | `0x2d`; same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7148-L7287` | `0x25`; **Z then X**; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6997-L7009` | same fields; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7358-L7442` |

**I — safe implementation rule.** Use the loaded schema's mapper and field descriptors, not these IDs as hard-coded constants. For `block_change`/`tile_entity_data`, decode the first eight payload bytes as the schema's packed position: signed 26-bit X, signed 26-bit Z, signed 12-bit Y (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L3616-L3635`). For `multi_block_change`, use signed 22/22/20 section coordinates and then parse the version-specific optional boolean and record array (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8603-L8640`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2056-L2097`). ProtoDef's bitfield reader consumes high bits sequentially from successive bytes (`protodef@1.19.0:src/datatypes/utils.js:L142-L166`), but using the compiled per-version parser for these compound packets is safer than duplicating signed-shift logic.

#### Eviction, bounds, compression, and disk policy (**I** except where cited)

* Key every column by `(epoch,dimension,x,z)`; a reset changes the dimension key before any new column is admitted. Evict on `unload_chunk` and on the exact world-switch branch used by core (`mineflayer@4.39.0:lib/plugins/blocks.js:L523-L580`).
* Enforce configurable `maxColumns`, `maxUncompressedBytes`, `maxCompressedBytes`, `maxBlockEntitiesPerColumn`, and `maxJournalEntriesPerColumn`. A byte-based LRU evicts base, light, block-entity, and delta records as one unit. Pinning the player's current column is a policy option, not a guarantee; if it cannot be retained, mark `worldComplete=false` and keep physics gated. Core refuses physics while `bot.blockAt(bot.entity.position)` is null (`mineflayer@4.39.0:lib/plugins/physics.js:L79-L90`).
* Validate array counts, chunk-data lengths, NBT depth/size, and dimension height against registry data before allocating. The current dimension's `minY`/`height` are derived only after registry/login handling (`mineflayer@4.39.0:lib/plugins/game.js:L66-L83`). Never infer a constant 256/384-high allocation for every version/server.
* A full-column record may store the original raw `map_chunk`, parsed light/block-entity sidecars, and a delta journal. Optional `gzip` or Brotli compression through Node's `node:zlib` is a storage choice; this audit provides **no measured ratio or CPU benefit**. Store uncompressed length and a checksum, and decompress asynchronously outside the ordered mutation critical section.
* `MemoryChunkStore` is the minimal implementation. `FileChunkStore` may use append-only versioned segments plus an atomically committed manifest; fsync/rename semantics and crash recovery must be tested. SQLite/RocksDB backends require new dependencies and are not claimed available in the installed probe. Disk eviction never silently turns a partial snapshot into a “complete replay.”

### D. Entities, players, vehicles, effects, and tab-list identity

| Packet family / audited presence | Persistent mutation and compaction key | Exact evidence |
|---|---|---|
| `spawn_entity` | Entity-incarnation base keyed by `(entityId,incarnation)`; retain UUID, registry type, absolute pose, velocity, head pitch, object data. Latest velocity uses `lpVec3`; older schemas use `vec3i16`. From 1.20.2 this is also the player-spawn path. | 1.18 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L1313-L1357`; 1.20.2 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L2038-L2086`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6149-L6197`; player/general construction at `mineflayer@4.39.0:lib/plugins/entities.js:L226-L238`. |
| `spawn_entity_living`, through 1.18.x | Legacy living-entity base with UUID/type/pose/head pitch/velocity; do not synthesize it on 1.19+, where the general spawn packet carries those entities. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L1383-L1427`; 1.19 complete mapper lacking the legacy name at `minecraft-data@3.119.0:minecraft-data/data/pc/1.19/protocol.json:L4792-L5032`; core cutoff comment/mutation at `mineflayer@4.39.0:lib/plugins/entities.js:L259-L283`. |
| `named_entity_spawn`, through 1.20.1 | Legacy player base keyed by entity ID + UUID. Player-info UUID→name must exist first or core ignores this spawn. 1.20.2+ uses `spawn_entity`. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L1453-L1485`; guard at `mineflayer@4.39.0:lib/plugins/entities.js:L215-L224`; 1.20.2 complete mapper at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L5453-L5709`. |
| `spawn_entity_experience_orb`, through 1.21.4 | Legacy orb base with position and count. It is absent from the 1.21.5 mapper; general `spawn_entity` handles subsequent orb state. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L4255-L4279`; 1.21.5 complete mapper at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L8252-L8544`; core comment/mutation at `mineflayer@4.39.0:lib/plugins/entities.js:L240-L257`. |
| `spawn_entity_painting`, 1.18.x target branch | Painting entity and block-position/title/direction side state. Later general entity handling applies; do not drop painting position merely because it is visual when `blockAt(...).painting` compatibility is required. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L1428-L1452`; painting maps and deletion at `mineflayer@4.39.0:lib/plugins/blocks.js:L27-L38,L413-L426`. |
| `entity_destroy` | Delete every listed entity incarnation and its pose/metadata/equipment/effect/passenger state; retain player-info independently. A later spawn of the same numeric ID starts a new incarnation. | 26.1 count + VarInt IDs at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8533-L8547`; core deletion at `mineflayer@4.39.0:lib/plugins/entities.js:L292-L303`. Singular `destroy_entity` is a 1.17 compatibility translation, not a 1.18–26.1 mapped packet (`mineflayer@4.39.0:lib/plugins/entities.js:L39-L43`; endpoint mappers cited above). |
| `rel_entity_move`, `entity_look`, `entity_move_look` | Ordered pose deltas: signed relative movement, latest yaw/pitch, onGround. Compact only after folding all deltas to a fixed absolute pose; never keep only the last relative packet. | 26.1 fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7734-L7791,L7835-L7855`; old 1.18 layouts at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2951-L3008`; core divisors/mutations at `mineflayer@4.39.0:lib/plugins/entities.js:L305-L335`. |
| `entity_teleport` | Absolute/relative pose depending on version. In 1.21.3+ it also carries delta velocity, float yaw/pitch, and `PositionUpdateRelatives`; the older packet has byte angles/onGround. It remains mapped alongside `sync_entity_position`, so do not delete its listener/state. | old at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L4021-L4053`; new at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L7353-L7401`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9517-L9565`; core handler at `mineflayer@4.39.0:lib/plugins/entities.js:L337-L349`. |
| `sync_entity_position`, 1.21.3+ | Absolute entity position + velocity + float yaw/pitch + onGround; a suitable overwrite-latest pose component, subject to live verification of server selection between this and `entity_teleport`. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L4900-L4944`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6880-L6924`; core mutation at `mineflayer@4.39.0:lib/plugins/entities.js:L351-L359`. |
| `move_minecart`, 1.21.3+ | Ordered entity movement steps. Each step has position, yaw, pitch, weight, and `movement` in 1.21.3 (`velocity` in 26.1); raw journal unless interpolation/step semantics are explicitly implemented. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L5724-L5766`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7792-L7834`. |
| `vehicle_move` | Absolute vehicle transform without an entity ID; associate with the currently mounted vehicle, not every entity. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7856-L7880`; mount/vehicle relations at `mineflayer@4.39.0:lib/plugins/entities.js:L750-L803`. |
| `entity_head_rotation`, `entity_velocity` | Independent overwrite-latest head yaw and velocity components; do not require a full pose packet to retain them. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8590-L8602,L8815-L8827`; core mutations at `mineflayer@4.39.0:lib/plugins/entities.js:L285-L290,L361-L366`. |
| `entity_metadata` | **Patch**, not a complete snapshot. Fold entries by numeric metadata key, retaining `{key,type,value}`; core merges values into existing metadata and derives crouch/sleep/elytra/air state. A latest-raw-only compactor is incorrect when two packets touch different keys. | 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8789-L8801`; metadata terminator at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L3917-L3923`; core merge/derived mutations at `mineflayer@4.39.0:lib/plugins/entities.js:L453-L549,L931-L944`; fallback oxygen at `mineflayer@4.39.0:lib/plugins/breath.js:L3-L19`. |
| `entity_equipment` | Fold by equipment slot, then emit all latest slots or retain the full journal. The wire array is top-bit terminated, not a simple VarInt-count array. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8828-L8857`; old shape at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3572-L3601`; array codec at `minecraft-protocol@1.68.0:src/datatypes/minecraft.js:L152-L180`; core slot updates at `mineflayer@4.39.0:lib/plugins/entities.js:L115-L124`. |
| `entity_update_attributes` (`update_attributes` legacy outside this range) | Fold properties by attribute key with value and complete modifier list; core merges keys rather than replacing the whole entity. Latest mapper maps keys to named attributes and modifiers have UUID/amount/operation. | 1.18 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L4054-L4110`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9799-L9897`; core merge at `mineflayer@4.39.0:lib/plugins/entities.js:L580-L593`. |
| `entity_effect`, `remove_entity_effect` | Effects keyed by entity ID + effect ID; add/update includes amplifier, duration, flags; removal deletes. Core retains only id/amplifier/duration, so raw flags are needed for full protocol fidelity. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9898-L9922,L8548-L8560`; core mutations at `mineflayer@4.39.0:lib/plugins/entities.js:L551-L578`. |
| `set_passengers`, `attach_entity` | Separate full-passenger-list state per vehicle from leash/attach state. Hydrate after all referenced entities exist. `set_passengers` uses VarInt entity ID + VarInt passenger IDs; `attach_entity` instead uses two signed i32 values. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8996-L9014,L8802-L8814`; core relation mutations at `mineflayer@4.39.0:lib/plugins/entities.js:L387-L398,L750-L822`. |
| `player_info`, `player_remove` | UUID-keyed tab/profile state. 1.18–1.19.2 uses a single mapped action; 1.19.3+ uses an action bitfield and adds `player_remove`. Fold add-profile, chat session, game mode, listed, latency, display name, hat, and list order independently. Core handles through display name but not the newer hat/order projections. `player_remove` deletes UUIDs in Mineflayer and removes NMP's per-player chat-validation entry (`minecraft-protocol@1.68.0:src/client/chat.js:L109-L113`). | legacy action at `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.2/protocol.json:L3445-L3601`; bitfield/remove boundary at `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L3512-L3526,L3527-L3647`; 26.1 actions/data at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8108-L8256`; remove at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8093-L8107`; core add/update/remove at `mineflayer@4.39.0:lib/plugins/entities.js:L608-L748`; legacy action switch at `mineflayer@4.39.0:lib/plugins/entities.js:L662-L735`. |
| `entity_status` | Usually an event, but status 55 swaps main/offhand equipment in core and is therefore state-bearing; status 9 also ends item use for the local player. Other status codes need only transient-event retention. | Core equipment swap at `mineflayer@4.39.0:lib/plugins/entities.js:L368-L379`; item-use mutation at `mineflayer@4.39.0:lib/plugins/inventory.js:L74-L79`; status fields, including the exceptional fixed `entityId:i32`, at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6867-L6878`. |
| `set_projectile_power`, 1.20.5+ | Entity/projectile keyed `id`; 1.20.5 carries vector `power:vec3f64`, while 26.1 carries scalar `accelerationPower:f64`. Raw side state because core has no listener. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L7134-L7146`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10005-L10017`; core entity listener list at `mineflayer@4.39.0:lib/plugins/entities.js:L39-L43,L99-L150,L215-L398,L453-L602,L735-L822`. |
| `tracked_waypoint`, 1.21.9+ | Track/update/untrack keyed by waypoint UUID when `hasUUID=true`, otherwise the schema's string ID; retain icon and typed location/chunk/azimuth data. It is persistent locator state, not a particle. | First audited definition at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.9/protocol.json:L9532-L9667`; latest at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10018-L10153`. |

**Exclusions with justification (V for core behavior, I for persistence classification).** `animation`, `collect`, `damage_event`, `hurt_animation`, entity sounds, and ordinary `entity_status` values emit hurt/collect/animation notifications but do not alter the persistent core entity model; their sources are `mineflayer@4.39.0:lib/plugins/entities.js:L133-L155,L368-L385`. They can be omitted from a state-only replay, but not from an event-history replay. `bed` and `spawn_entity_weather` listeners remain in core for legacy protocols (`mineflayer@4.39.0:lib/plugins/entities.js:L126-L131,L594-L602`) but are not mapped in the audited 1.18/26.1 PLAY mappers (`minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L4542-L4780`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10172-L10484`).

#### Entity-ID raw offsets across all schemas

**V:** for every row, the first `entity_metadata` and `spawn_entity` payload field is `entityId:varint`. Read it at payload offset zero with a partial-read-aware VarInt decoder; its byte width is data-dependent, not a fixed one/four-byte field. The packet-ID width is a separate preceding VarInt. **V exceptions:** `entity_status` and `attach_entity` use fixed `entityId:i32` (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6867-L6878,L8802-L8814`), PLAY `login.entityId` is i32 (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7443-L7453`), and `entity_destroy` starts with a VarInt array count followed by VarInt IDs (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8533-L8547`).

| Release/schema | `entity_metadata` ID + first field evidence | `spawn_entity` first field evidence |
|---|---|---|
| 1.18, 1.18.1 / `pc/1.18` | `0x4d`, `entityId:varint`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3533-L3545` | `entityId:varint`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L1313-L1357` |
| 1.18.2 / `pc/1.18.2` | `0x4d`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18.2/protocol.json:L3533-L3545` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.18.2/protocol.json:L1313-L1357` |
| 1.19 / `pc/1.19` | `0x4d`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19/protocol.json:L3775-L3787` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19/protocol.json:L1499-L1547` |
| 1.19.2 / `pc/1.19.2` | `0x50`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.2/protocol.json:L3892-L3904` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.2/protocol.json:L1537-L1585` |
| 1.19.3 / `pc/1.19.3` | `0x4e`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L3929-L3941` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.3/protocol.json:L1632-L1680` |
| 1.19.4 / `pc/1.19.4` | `0x52`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.4/protocol.json:L4034-L4046` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.4/protocol.json:L1741-L1789` |
| 1.20, 1.20.1 / `pc/1.20` | `0x52`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20/protocol.json:L4030-L4042` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20/protocol.json:L1741-L1789` |
| 1.20.2 / `pc/1.20.2` | `0x54`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L4286-L4298` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L2038-L2086` |
| 1.20.3, 1.20.4 / `pc/1.20.3` | `0x56`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L4465-L4477` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L2168-L2216` |
| 1.20.5, 1.20.6 / `pc/1.20.5` | `0x58`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L5909-L5921` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L3573-L3621` |
| 1.21, 1.21.1 / `pc/1.21.1` | `0x58`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L6089-L6101` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L3743-L3791` |
| 1.21.3 / `pc/1.21.3` | `0x5d`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L6701-L6713` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L4192-L4240` |
| 1.21.4 / `pc/1.21.4` | `0x5d`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L6733-L6745` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L4206-L4254` |
| 1.21.5 / `pc/1.21.5` | `0x5c`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L7102-L7114` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.5/protocol.json:L4597-L4645` |
| 1.21.6 / `pc/1.21.6` | `0x5c`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.6/protocol.json:L7195-L7207` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.6/protocol.json:L4680-L4728` |
| 1.21.8 / `pc/1.21.8` | `0x5c`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.8/protocol.json:L7195-L7207` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.8/protocol.json:L4680-L4728` |
| 1.21.9 / `pc/1.21.9` | `0x61`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.9/protocol.json:L8325-L8337` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.9/protocol.json:L5713-L5761` |
| 1.21.11 / `pc/1.21.11` | `0x61`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L8560-L8572` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L5948-L5996` |
| 26.1 / `pc/26.1` | `0x63`, same; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8789-L8801` | same; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6149-L6197` |

#### Bounded entity compaction and replay synthesis (**I**, with verified mutation constraints)

```text
ABSENT ──spawn──► ALIVE(n) ──despawn──► ABSENT
                   │  └──────new spawn same numeric ID──────► ALIVE(n+1)
                   ├─ move/look/teleport/sync ─► update fixed pose
                   ├─ metadata/equipment/attributes ─► merge by key/slot
                   ├─ effect add/remove ─► mutate effect set
                   └─ passengers/attach ─► replace corresponding relation
ALIVE(n) state is publishable only after spawn base + all folded patches exist
```

| Mode | Stored state | Guarantee / explicit loss |
|---|---|---|
| `none` | Ordered raw journal for every state-bearing D packet, bounded by count/bytes; no movement compaction. | Closest to source-observable state and event order. If the bound truncates a spawn or any non-associative patch, the snapshot is incomplete; never silently jump to a later pose without its base. |
| `players-only` | Raw journal for non-players; for player entities retain spawn/profile base, fixed pose, folded metadata/equipment/attributes/effects/passengers, and a bounded raw fallback. | Compacts only entities positively identified as players from the player-spawn/registry path. Numeric entity ID alone is not a type proof. Historical movement/animation events are intentionally not reproduced. |
| `compact-all` | Same normalized representation for every live entity, plus per-component raw overwrite where available and raw journal for `move_minecart`, waypoints, unknown packets, or encoder failure. | Feasible only for current-state hydration, not event-history equivalence. Any unhandled metadata value, item component, attribute, or relative-flag case forces `raw-fallback` or `complete=false`. |

1. **Pose folding.** Start with the spawn's absolute transform; apply relative moves in sequence, replace on absolute teleport/sync, and independently fold look/head yaw/velocity/onGround. For Tier2, store the effective values produced by the actual handlers (which do not apply every wire onGround/velocity field), and retain those raw fields separately for an extended/vanilla model (`mineflayer@4.39.0:lib/plugins/entities.js:L305-L359`). Re-emit the original spawn to establish type/UUID/objectData, then a synthetic absolute pose. Pre-1.21.3 uses the old absolute teleport shape; 1.21.3+ can use `sync_entity_position`. Serialize normalized radians back to the version's angle representation with Mineflayer's explicit conversions rather than writing radians into float-degree or byte fields (`mineflayer@4.39.0:lib/conversions.js:L6-L20,L22-L35`). The old/new shapes and core handlers are cited in D. **U:** a live test must prove server/proxy use of `entity_teleport` versus `sync_entity_position`; core's old teleport handler still converts `packet.yaw/pitch` with byte-angle helpers even though the 1.21.3+ schema makes them floats (`mineflayer@4.39.0:lib/plugins/entities.js:L337-L358`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L7353-L7401`).
2. **Metadata folding.** Merge `{key,type,value}` by numeric key and deterministically serialize ascending keys, followed by the `0xff` terminator. Core itself merges by key (`mineflayer@4.39.0:lib/plugins/entities.js:L936-L944`); the wire terminator/serializer is at `minecraft-protocol@1.68.0:src/datatypes/minecraft.js:L116-L149`. Do not keep only the newest raw metadata packet.
3. **Equipment/attributes/effects.** Merge equipment by slot, attributes by key with complete modifiers, and effects by effect ID. Emit after spawn/pose. **V raw-capture caveat:** NMP's top-bit-terminated equipment reader clears each continuation bit **in the input Buffer** (`minecraft-protocol@1.68.0:src/datatypes/minecraft.js:L152-L169`). A byte-exact recorder must clone before that parser or reserialize parsed equipment; a post-parse `raw.entity_equipment` Buffer is not guaranteed to be the original wire bytes.
4. **Players.** Replay UUID add-profile information before legacy `named_entity_spawn`, because core explicitly ignores a named spawn without a UUID mapping (`mineflayer@4.39.0:lib/plugins/entities.js:L215-L223`). Keep player-info alive independently of entity despawns; `player_remove`, not `entity_destroy`, is the tab-profile deletion (`mineflayer@4.39.0:lib/plugins/entities.js:L292-L303,L737-L748`).
5. **Relations.** Emit every spawn before `set_passengers`/attach records so `fetchEntity` cannot create placeholder entities with missing type/UUID. The placeholder constructor is at `mineflayer@4.39.0:lib/plugins/entities.js:L931-L933`; relation handlers are at `mineflayer@4.39.0:lib/plugins/entities.js:L750-L822`.
6. **Self entity.** PLAY `login` already creates `bot.entity`; do not spawn a duplicate self from another entity record (`mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`). Apply self metadata/equipment/attributes/effects and the authoritative local-player transform through their own singleton paths.
7. **Raw-overwrite fallback.** Where a packet is genuinely a full replacement for one component, retaining its latest raw form is valid; where it is a delta (`entity_metadata`, relative movement, multi-slot equipment patches), raw-latest alone is not. Encoder failure is fatal to compact-all completeness, not a reason to emit approximate metadata.

### E. Player inventory, windows, cursor, trades, and interaction accounting

| Packet | Persistent recorder treatment | Exact evidence |
|---|---|---|
| `open_window`, `open_horse_window` | Create the active window descriptor before exposing it: ID, inventory type/title; horse also slot count and entity ID. Preserve an early `window_items` buffer or normalize to open→full-items because core supports both arrival orders. | 1.18 fields at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2107-L2123,L2374-L2390`; latest fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7072-L7088,L7899-L7915`; open/buffer logic at `mineflayer@4.39.0:lib/plugins/inventory.js:L717-L750,L820-L851`. |
| `window_items` | Full checkpoint for one window: `stateId`, all slots, `carriedItem` cursor. Store every subsequent slot/cursor delta after it. Core also updates its global `stateId` from this packet. | 1.18 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2124-L2150`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6545-L6571`; state-ID listeners at `mineflayer@4.39.0:lib/plugins/inventory.js:L30-L38`; slot/cursor mutation at `mineflayer@4.39.0:lib/plugins/inventory.js:L820-L851`. |
| `set_slot` | Ordered slot patch with window ID, `stateId`, signed slot, item. Window 0 routes to player inventory; a `windowId=-1` cursor update requires a separately verified adapter because core otherwise selects only window 0/currentWindow and returns on mismatch. Core updates global `stateId` even when the packet targets another window. | 1.18 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2168-L2188`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6589-L6609`; routing and trailing-close behavior at `mineflayer@4.39.0:lib/plugins/inventory.js:L777-L799`. |
| `set_player_inventory`, mapped from 1.21.3 in the installed schemas | Server-initiated player-inventory slot patch using vanilla inventory indices. Core maps hotbar 0–8→window 36–44, armor 36–39→window 8–5, offhand 40→45. **The source comment saying “1.21.9+” is not the schema cutoff:** 1.21.3 and 1.21.4 mappers already contain it. | first audited boundary at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L6927-L6939`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9015-L9027`; mapping/mutation at `mineflayer@4.39.0:lib/plugins/inventory.js:L800-L814`. |
| `set_cursor_item`, 1.21.3+ | Independent overwrite-latest cursor. Core 4.39.0 has no listener for it, so emitting it alone will **not** hydrate `bot.inventory.selectedItem`; an adapter must apply the cursor or synthesize an equivalent full `window_items.carriedItem` update without losing slots/stateId. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L6666-L6674`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8766-L8774`; complete inventory listener registrations at `mineflayer@4.39.0:lib/plugins/inventory.js:L34-L38,L74-L102,L707-L851`; cursor updates that core does handle at `mineflayer@4.39.0:lib/plugins/inventory.js:L843-L850`. |
| `close_window` + serverbound close | Deactivate the current window but preserve player inventory. Record who initiated closing: only core's client-side `closeWindow` establishes `lastClosedWindow`, which routes trailing slot sync into player inventory. | server fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6536-L6544`; outbound fields at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10834-L10842`; client close state at `mineflayer@4.39.0:lib/plugins/inventory.js:L433-L455`; server close at `mineflayer@4.39.0:lib/plugins/inventory.js:L751-L756`; trailing sync at `mineflayer@4.39.0:lib/plugins/inventory.js:L784-L840`. |
| `craft_progress_bar` | Per-window/property latest value. Furnace properties 0–3 become fuel/progress; enchantment properties 0–9 become levels/seed/enchantment options. These specialized states exist only after their open helper attaches a listener. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6572-L6588`; furnace mutation at `mineflayer@4.39.0:lib/plugins/furnace.js:L21-L39,L43-L73`; enchantment mutation at `mineflayer@4.39.0:lib/plugins/enchantment_table.js:L15-L27,L30-L72`. |
| `trade_list` (and legacy registered trade channel) | Per-window offers plus villager level/experience/regular/restock. Store offers and selection separately; core attaches `gotTrades` only during `openVillager`, so raw replay alone does not prove specialized villager readiness. | 1.18 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2869-L2950`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7620-L7733`; attachment/mutation at `mineflayer@4.39.0:lib/plugins/villager.js:L61-L89,L98-L123`. |
| `set_cooldown` | Cooldown keyed by item ID in older protocols and cooldown-group string in newer protocols, with ticks. Core uses it only to finish/cancel current item use and does not maintain a cooldown map. | old at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L2189-L2201`; new at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L4678-L4690`; core mutation at `mineflayer@4.39.0:lib/plugins/inventory.js:L96-L102`. |
| `craft_recipe_response`, `nbt_query_response`, `chat_suggestions` | Correlated responses, not standalone persistent inventory/world state. Retain only with their outstanding request and request ID/window ID; do not replay a stale response as a new server push. | recipe response at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7947-L7959`; NBT response at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9487-L9498`; chat suggestions at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6626-L6641`. |
| `tab_complete` P | Request-scoped transaction/start/length/matches. Core writes a completion request then waits for the next same-named event and returns `matches`; this is not a persistent singleton. Store `{requestOrdinal,transactionId,response}` only for an in-flight UI snapshot. | 1.18 response fields at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L1914-L1955`; request/wait at `mineflayer@4.39.0:lib/plugins/chat.js:L188-L206`; queued-command barrier rationale at `mineflayer@4.39.0:lib/plugins/chat.js:L145-L162`. |

#### Tier1/Tier2 outbound reconciliation, `stateId`, and interaction sequences

Here **Tier1** means the loader with zero internal plugin bodies and **Tier2** means default internals, matching the architectural labels established by direct loader analysis; the labels are not upstream terminology (`mineflayer@4.39.0:lib/loader.js:L66-L102`; `mineflayer@4.39.0:lib/plugin_loader.js:L15-L43`). The reconciliation algorithm is **I**; the mutation facts are **V**.

| Concern | Verified behavior | Recorder/hydration rule |
|---|---|---|
| Two state tracks | Tier2 computes `changedSlots` by calling `window.acceptClick` **before** serializing a state-ID click, then sends `stateId`, changed slots, and predicted cursor (`mineflayer@4.39.0:lib/plugins/inventory.js:L572-L638`). Tier1 has no such core inventory model. Inbound `window_items`/`set_slot` mutate server-observed slots (`mineflayer@4.39.0:lib/plugins/inventory.js:L777-L851`). | Keep `authoritativeWindows` from S→C packets and a separate `predictionOverlay` from C→S writes/local mutation hooks. Never promote outbound changed slots to authoritative state. At a server full-state packet, drop that window's older prediction overlay and replay subsequent deltas. |
| Outbound payload sufficiency | 1.18 clicks carry full `slot` values for changed slots/cursor (`minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L5099-L5148`); 26.1 instead carries optional `HashedSlot` for both (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10777-L10832`). | A raw outbound log is insufficient to reconstruct authoritative item components, especially with hashes. Persist parsed predictions only as hints and require the inbound full/delta stream for exact inventory. |
| `stateId` lifetime | Core initializes `stateId=-1`, then assigns every `window_items.stateId` and `set_slot.stateId` through listeners registered before the main slot handlers (`mineflayer@4.39.0:lib/plugins/inventory.js:L30-L38`). Clicks send that single current value (`mineflayer@4.39.0:lib/plugins/inventory.js:L628-L638`). | Store the arrival-ordered base/deltas needed to reproduce the **last received** state ID; do not choose the numerically largest ID, deduplicate equal IDs, or maintain only one ID per window when reproducing core's global variable. A forced resync deliberately sends `stateId:-1` (`mineflayer@4.39.0:lib/plugins/inventory.js:L853-L869`). |
| Legacy transactions | `transactionPacketExists` ends at 1.16.5 in installed feature data (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L1218-L1225`). Core's action-number/transaction queue is therefore not the 1.18+ reconciliation mechanism (`mineflayer@4.39.0:lib/plugins/inventory.js:L32-L39,L509-L556`). | Do not invent transaction ACKs or action IDs in the target range. Use outbound ordinal + window ID + sent stateId for pending-click bookkeeping; inbound arrival order resolves/rebases it. |
| Held slot | Server `held_item_slot` calls `setQuickBarSlot`; that method mutates `quickBarSlot`, writes serverbound `held_item_slot`, and emits the held-item event (`mineflayer@4.39.0:lib/plugins/inventory.js:L712-L715`; `mineflayer@4.39.0:lib/plugins/simple_inventory.js:L51-L60`). | Assign one recorder ordinal to both directions. On either inbound slot or observed outbound slot intent, update `effectiveSelectedSlot` in arrival/write order; also retain `lastServerSelectedSlot` separately. Hydrate the effective slot with outbound writes muted so core's echo is not sent. Pending intent is not proof that the server accepted it. |
| Use-item sequence | Core's private `sequence` starts at zero and increments before each modern `use_item`; it is sent with hand and rotation (`mineflayer@4.39.0:lib/plugins/inventory.js:L29-L31,L120-L141`). The serverbound schema confirms those fields (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L11742-L11767`). | Store `(outboundOrdinal,sequence,hand,action)` for pending ACK interpretation and preserve the last emitted sequence so the next live use item is N+1; do not resend old use-item packets or let the new plugin's counter restart at zero during hydration. The recorder's global seq and inventory `stateId` are different namespaces. |
| Place/dig sequence and ACK | Core modern block-place branches currently write `sequence:0` (`mineflayer@4.39.0:lib/plugins/inventory.js:L221-L241`; `mineflayer@4.39.0:lib/plugins/generic_place.js:L74-L85`), and item deactivation writes `block_dig.sequence=0` (`mineflayer@4.39.0:lib/plugins/inventory.js:L145-L158`). Wire `block_place` and `block_dig` both have a trailing VarInt sequence; clientbound `acknowledge_player_digging` has only `sequenceId` (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L11181-L11200,L11692-L11740,L6242-L6249`). | Sequence zero is not a unique key. Match ACKs by server arrival plus an outbound FIFO/action context, and retain unresolved ambiguity when multiple zero-sequence actions are pending. Core has no `acknowledge_player_digging` listener in digging/blocks (`mineflayer@4.39.0:lib/plugins/digging.js:L8-L263`; `mineflayer@4.39.0:lib/plugins/blocks.js:L242-L469`), so no core mutation should be invented for it. |
| Cursor | Full window items carries a cursor; `set_cursor_item` has no core listener, and `set_slot` has no special `windowId=-1` route in core (E citations above). | Store cursor in every `WindowState`; hydration must use an adapter or a synthesized full carried-item update. Raw packet replay alone is not exact Tier2 cursor hydration on 1.21.3+ or for a `-1` cursor update. |
| Close/trailing sync | Core client close copies player slots, sets `lastClosedWindow`, and clears currentWindow; server close only clears currentWindow (`mineflayer@4.39.0:lib/plugins/inventory.js:L433-L455,L751-L756`). | Persist close initiator and the closed window shape until no trailing sync can arrive. To reproduce Tier2 trailing routing, restore that descriptor through the same muted client-close path or an explicit adapter; replaying only S→C close is insufficient. |

#### Inventory hydration order and failure gates (**I**)

1. Hydrate window 0 full items/cursor first, then its later slot deltas; apply `set_player_inventory` through core's index map. Set effective quick-bar slot only after the referenced slots exist; an uninitialized `null` selection remains `null` rather than being defaulted to slot 0.
2. For a currently open window, emit open/open-horse, then the full item checkpoint, then later slot/property/trade/cursor deltas. This normalized order exercises core's `prepareWindow` path without depending on whether the original items arrived early (`mineflayer@4.39.0:lib/plugins/inventory.js:L717-L750`).
3. Do not reopen a window closed by the boundary. Preserve only its effects on player inventory and, when required for future trailing packets, the recorded client-close descriptor.
4. Replay pending outbound interactions as **metadata only**: no clicks, placements, digs, held-slot echoes, respawn commands, or creative writes are sent again. New inbound state after the boundary rebases predictions in recorder order.
5. `stateId` equality is not a dedup rule; recorder `(epoch,seq)` is. Likewise interaction sequence, teleport ID, transaction ID, and window ID are protocol-scoped fields, not global event identities.

**Digging/placement prediction boundary (V behavior, I storage consequence).** Finishing a dig writes the finish packet, clears the target, and optimistically sets the block to air (`mineflayer@4.39.0:lib/plugins/digging.js:L143-L159`). Keep such local predictions in a separate point overlay until an inbound block/column update resolves them; do not write them into authoritative chunks. `targetDigBlock`, `targetDigFace`, timers, and `lastDigTime` are local state (`mineflayer@4.39.0:lib/plugins/digging.js:L12-L17,L212-L218`); cancel in-flight timers for hydration rather than firing another dig, and mark behavioral continuation incomplete if an application requires an active dig. Placement tracks per-destination in-flight counts and waits for reference/destination block updates (`mineflayer@4.39.0:lib/plugins/place_block.js:L5-L45`); these unresolved promises cannot be reconstructed from persistent world packets alone and require an application-level checkpoint or explicit cancellation.

### F. Dimension, login, configuration, transfer, and death reset rules

| Trigger | Verified state transition | Recorder rule (**I**, except explicitly noted) |
|---|---|---|
| Fresh TCP/HANDSHAKING | NMP's normal login handshake writes `nextState:2`, switches to LOGIN, then sends `login_start` (`minecraft-protocol@1.68.0:src/client/setProtocol.js:L15-L41`). | Increment `connectionEpoch`; clear every prior world/entity/window/config generation. Carry only explicitly requested client settings/identity and cookies belonging to a verified transfer context. Never mix packet seq or entity/window IDs across epochs. |
| Initial `success` → CONFIGURATION, 1.20.2+ | NMP writes `login_acknowledged`, enters CONFIGURATION, sends settings, then installs known-pack/code-of-conduct/finish handlers (`minecraft-protocol@1.68.0:src/client/play.js:L32-L47,L49-L86`). | Start `configurationGeneration=0`; collect A state before allowing PLAY `login`. No world snapshot is publishable during this phase. For pre-1.20.2, go directly to PLAY and let login's codec initialize the registry (`minecraft-protocol@1.68.0:src/client/play.js:L44-L47`). |
| PLAY `start_configuration` | NMP writes `configuration_acknowledged` while still PLAY, then sets CONFIGURATION and sends settings again (`minecraft-protocol@1.68.0:src/client/play.js:L49-L73`). Mineflayer disables physics on this packet (`mineflayer@4.39.0:lib/plugins/physics.js:L492-L498`). | Increment configuration generation; quarantine the old PLAY snapshot, clear pending request correlations and old configuration registries/tags/features, and stop publication/physics. Keep cookies/client identity. Require new finish→PLAY→login initialization before reusing world state. |
| C `finish_configuration` | NMP writes the empty finish ACK before setting PLAY (`minecraft-protocol@1.68.0:src/client/play.js:L82-L86`). | Replay configuration dependencies first, then the finish barrier. The ACK is suppressed during historical hydration; state transition still occurs in the virtual client. A supplied virtual client that did not run `success` needs an explicit equivalent driver—packet emission alone does not prove these NMP once-listeners exist. |
| PLAY `login` | Core creates/switches world, clears players/entities and creates self, updates game/registry, closes buffered/current window state, and starts the physics interval with `shouldUsePhysics=false` (`mineflayer@4.39.0:lib/plugins/blocks.js:L549-L561`; `mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`; `mineflayer@4.39.0:lib/plugins/game.js:L100-L116`; `mineflayer@4.39.0:lib/plugins/inventory.js:L760-L769`; `mineflayer@4.39.0:lib/plugins/physics.js:L485-L491`). | Increment `playGeneration`; clear all server-scoped keyed state before applying the new base, including scoreboards/teams/boss bars/titles/tab list/recipes/advancements that those individual core plugins do **not** reset themselves (`mineflayer@4.39.0:lib/plugins/scoreboard.js:L3-L75`; `mineflayer@4.39.0:lib/plugins/team.js:L6-L90`; `mineflayer@4.39.0:lib/plugins/boss_bar.js:L3-L63`). A fresh virtual bot avoids stale-core-state differences. |
| `respawn`, changed dimension/world | Core compares the previous dimension/world and unloads all columns on a world switch (`mineflayer@4.39.0:lib/plugins/blocks.js:L509-L580`). Health marks not-alive and physics disables itself (`mineflayer@4.39.0:lib/plugins/health.js:L6-L9`; `mineflayer@4.39.0:lib/plugins/physics.js:L478-L484`). | Increment dimension generation and atomically evict chunks/block entities/predicted block overlays. Do not infer that core clears all remote entities/player-info or inventory on respawn; it does not register such a reset (`mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`; `mineflayer@4.39.0:lib/plugins/inventory.js:L759-L776`). Wait for authoritative spawn/destroy/window packets. |
| `respawn`, same world + copy metadata | Core has an early return intended to preserve chunks when world name and `copyMetadata===true` match (`mineflayer@4.39.0:lib/plugins/blocks.js:L567-L575`). However 1.20.5+ schema declares `copyMetadata:u8`, not bool (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L5685-L5697`; latest same at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8577-L8589`). | **V:** numeric `1` is not strict-equal to `true` in the source check. **U:** test actual core behavior on each target rather than assuming retention. Recorder can preserve its semantic snapshot until the observed core branch is reproduced, but must mark the same-world/copyMetadata replay gate unresolved. |
| `update_health<=0` → respawn request → `respawn` | Health sets `isAlive=false`, emits death, and may write `client_command`; physics disables on death/respawn (`mineflayer@4.39.0:lib/plugins/health.js:L24-L45`; `mineflayer@4.39.0:lib/plugins/physics.js:L478-L484`). | Clear in-flight digs, placements, item use, pending clicks/teleports and prediction overlays at the observed death/reset policy; do not clear persistent inventory or titles without a packet/reset rule. Do not replay the old respawn command during hydration. |
| `transfer` C/P, 1.20.5+ | NMP core does not automatically reconnect; its transfer example closes, waits for end, and creates a new client (`minecraft-protocol@1.68.0:examples/client_transfer/client_transfer.js:L22-L39`). The packet has host/port (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L4822-L4834`). | Commit the old epoch, then start a fresh epoch with only transfer-scoped cookies/settings. Do not hydrate old registries/world/entities into the new endpoint. Vanilla transfer handshake intent is 3; stable protocol revision 3488593, Handshake/Transfer sections, https://minecraft.wiki/w/Java_Edition_protocol/Packets?oldid=3488593 (accessed 2026-12-14). NMP's ordinary intent-2 helper therefore needs an explicit transfer-aware driver. |
| `kick_disconnect` / socket end | Core emits `kicked(reason,true/false)` on those packets; `bot.quit` separately delegates to `bot.end` (`mineflayer@4.39.0:lib/plugins/kick.js:L3-L13`). | Mark the epoch terminal and retain only an explicit offline snapshot. Disconnect reason/chat is terminal metadata, not a packet to replay into a live bot. |

**Protocol-local reset distinction.** Core's use-item `sequence` is initialized once at injection and its login/respawn handlers do not reset it (`mineflayer@4.39.0:lib/plugins/inventory.js:L29-L38,L759-L776`); chunk-batch averaging variables likewise sit outside the login/world-switch handlers (`mineflayer@4.39.0:lib/plugins/blocks.js:L277-L300,L549-L580`). **I:** for same-client configuration/login continuation, preserve these counters unless an observed implementation resets them; for a fresh TCP/bot, initialize documented defaults. Whether a new backend accepts continued interaction sequence values is **U** and belongs in U9 rather than being assumed.

**Hypixel/Velocity/Bungee policy.** **V:** NMP's configuration comments explicitly note that some servers, including Hypixel, wait for Client Information (`minecraft-protocol@1.68.0:src/client/play.js:L56-L72`), and Mineflayer explicitly disables physics during proxy reconfiguration (`mineflayer@4.39.0:lib/plugins/physics.js:L492-L498`). **I:** reset on observed `start_configuration`/login/new TCP markers, not on the `serverBrand` string. **U:** Hypixel, Velocity, and Bungee deployments differ: test configuration re-entry, same-name login, plugin-channel proxy handoff, kick/reconnect, cookie reuse, and whether a second PLAY login arrives before declaring any of them compatible. Arbitrary `bungeecord:main` payloads remain opaque channel data unless a separately versioned channel contract is supplied; no reset is inferred merely from a channel name.

### G. Additional persistent keyed/UI state often omitted by chunk+entity recorders

| Packet family | Recorder treatment | Exact evidence |
|---|---|---|
| `scoreboard_objective` | Key by objective name; action 0 create, 1 delete, 2 title/update. Retain display type plus newer number format/styling even though core's simpler model does not expose all of it. Display-slot assignment is separate. | 1.18 fields at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3636-L3676`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8901-L8995`; core mutations at `mineflayer@4.39.0:lib/plugins/scoreboard.js:L7-L39`. |
| `scoreboard_display_objective` | Overwrite objective per display position; deleting an objective also removes its displayed position in core. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8776-L8788`; `mineflayer@4.39.0:lib/plugins/scoreboard.js:L16-L29,L63-L74`. |
| `scoreboard_score`, `reset_score` | Older score packets use action set/remove and key `(objective,item)`. From 1.20.5 the set packet has no `action`; `reset_score` removes an entity's scores, optionally only for one objective. Preserve display name/number format. **Compatibility gap:** core 4.39.0 still requires `packet.action===0/1`, so a no-action latest score packet does not perform its old mutations. | old at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3840-L3869`; boundary definitions at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L5669-L5684,L6270-L6314`; latest at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8561-L8576,L9226-L9270`; core checks at `mineflayer@4.39.0:lib/plugins/scoreboard.js:L41-L61`. |
| `teams` (not target `scoreboard_team`) | Key by team name; add/remove/change/join/leave modes mutate properties and member→team map. Preserve all visibility/collision/formatting/prefix/suffix fields, including anonymous container fields. | 1.18 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L3696-L3839`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9028-L9225`; feature-selected listener and mutation at `mineflayer@4.39.0:lib/plugins/team.js:L3-L90`. |
| `boss_bar` (not target `bossbar`/`boss_bar_update`) | Key by UUID; action add/remove/health/title/style/flags. A removal deletes the keyed bar. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6319-L6401`; aliases and mutations at `mineflayer@4.39.0:lib/plugins/boss_bar.js:L14-L63`; target PLAY mapper at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10172-L10484`. |
| `set_title_text`, `set_title_subtitle`, `set_title_time`, `clear_titles` | Track current title, subtitle, and timing independently; clear is not a text overwrite. To continue a live UI, store receive timestamp plus fade/stay/fade-out ticks and compute remaining time at hydration; exact scheduler behavior is **U**. Core emits events but does not retain a title object. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9280-L9288,L9328-L9353,L6466-L6474`; core event-only handling at `mineflayer@4.39.0:lib/plugins/title.js:L12-L36`. |
| `advancements` | Apply `reset` before the same packet's maps; add/update advancement definitions keyed by ID, remove `identifiers[]`, and merge progress/criteria. Retain `showAdvancements` where present. Keep the latest reset base and subsequent deltas. | 1.18 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L1530-L1738`; 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L9604-L9798`. |
| `select_advancement_tab` | Overwrite selected optional advancement-tab ID for UI replay; it does not change advancement progress. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8641-L8652`. |
| `camera`, `face_player` | Optional camera/UI model: current camera entity ID and latest look-at instruction with entity/position target. Core has no direct listener, so raw replay does not establish a Mineflayer camera property. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8257-L8307,L8735-L8743`; core physics/entity listener registrations cited in D and at `mineflayer@4.39.0:lib/plugins/physics.js:L314-L329,L367-L454`. |
| `enter_combat_event`, `end_combat_event`, `death_combat_event` | Optional combat/death-screen state: active flag, duration, player ID, death message until respawn. Health state alone does not preserve the death message. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8067-L8092`. |
| `clear_dialog`, `show_dialog` C/P | Optional current-dialog state: show replaces, clear removes. CONFIGURATION show carries anonymous NBT; PLAY show uses a registry-entry holder, so phase must be retained. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5018-L5021,L5624-L5632,L10154-L10171`; C/P mapper membership at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5633-L5703,L10172-L10484`. |
| `open_book`, `open_sign_entity` | Optional active-editor state (hand, or sign position/front side). Core sign handling emits `signOpen` but stores no editor object; omit only when UI replay is out of scope. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L7881-L7898,L7916-L7928`; core sign event at `mineflayer@4.39.0:lib/plugins/blocks.js:L447-L450`. |
| `player_chat`, `profileless_chat`, `system_chat`, `hide_message`, `reset_chat`, and legacy `message_header` | For a chat-UI replay, retain an ordered transcript, signature-chain headers, and deletion markers keyed by message ID/signature; reset-chat clears it. Mineflayer's chat plugin only parses/emits and has no transcript array, but NMP signed-chat state is persistent: player chain integrity, last-seen/last-rejected messages, a 128-entry signature cache, 1024-entry report history, and outbound signature state. Restore `ChatProtocolState` rather than calling all chat cosmetic. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6843-L6866,L7977-L8066,L9461-L9473,L6750-L6776,L5544-L5547`; legacy header fields at `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.2/protocol.json:L4913-L4951`; Mineflayer emission at `mineflayer@4.39.0:lib/plugins/chat.js:L111-L143`; NMP state/mutations at `minecraft-protocol@1.68.0:src/client/chat.js:L21-L47,L49-L141,L143-L235,L236-L300,L586-L634`. |
| `chat_preview`, `should_display_chat_preview` | Preview response is keyed by `queryId` with optional message; the boolean is an overwrite-latest chat-preview UI preference. NMP also keeps `pendingChatRequest` and increments `lastPreviewRequestId`, so restore/cancel that correlation rather than replaying a response into a new signed message. | `minecraft-data@3.119.0:minecraft-data/data/pc/1.19/protocol.json:L2034-L2049,L3753-L3761`; 1.19.2 corresponding definitions at `minecraft-data@3.119.0:minecraft-data/data/pc/1.19.2/protocol.json:L2072-L2087,L3870-L3878`; NMP pending/outgoing behavior at `minecraft-protocol@1.68.0:src/client/chat.js:L378-L384,L462-L490`. |
| `action_bar` | One-shot overlay event with no timing field; do not invent a persistent duration. Retain only for event/UI history. | `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8669-L8677`. |

**Cosmetic/control exclusions, explicitly justified.** `world_particles`, `world_event`, `named_sound_effect`, `sound_effect`, `entity_sound_effect`, and ordinary `stop_sound` are presentations/events, not later-readable Mineflayer world state; core sound/particle listeners immediately emit constructs/events (`mineflayer@4.39.0:lib/plugins/particle.js:L3-L8`; `mineflayer@4.39.0:lib/plugins/sound.js:L5-L48`). `keep_alive`, `ping`, `ping_response`, `pong`, and bundle framing are live control/correlation and must be handled, but are not hydrated as historical world values (`minecraft-protocol@1.68.0:src/client/keepalive.js:L9-L23`; `mineflayer@4.39.0:lib/plugins/game.js:L142-L147`). LOGIN `encryption_begin` and `compress` establish transport security/framing rather than world state: a real new connection renegotiates them, while a virtual replay consumes already decrypted/decompressed bytes; record threshold/phase diagnostics, never replay credentials (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5250-L5280,L5323-L5331`). LOGIN `disconnect` is terminal phase metadata like PLAY `kick_disconnect` (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5241-L5249`). `debug_block_value`, `debug_chunk_value`, `debug_entity_value`, `debug_event`, `debug_sample`, `game_test_highlight_pos`, `test_instance_block_status`, and `low_disk_space_warning` are diagnostics/UI notices, not server world state; their fields remain in the raw journal only when debug replay is requested (`minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6683-L6749,L7059-L7071,L9566-L9581`; 26.1 complete mapper at `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10172-L10484`). Legacy `sculk_vibration_signal` is a scheduled presentation event (`sourcePosition`, destination, `arrivalTicks`), not a persistent block/entity overwrite; an event-accurate simulation would need a remaining-tick scheduler, while the state-only recorder excludes it (`minecraft-data@3.119.0:minecraft-data/data/pc/1.18/protocol.json:L4346-L4375`). No cosmetic packet is used as a substitute for a persistent block/entity mutation.

### Client-local settings and derived state

`settings` is a C→S Client Information write, not an S→C world packet in this range. Mineflayer initializes locale/view/chat/skin/hand/filter/listing/particle options and writes them on client `login` (`mineflayer@4.39.0:lib/plugins/settings.js:L23-L99`); NMP also writes settings on CONFIGURATION entry (`minecraft-protocol@1.68.0:src/client/play.js:L49-L73`). **I:** store the desired options in the replay manifest and suppress duplicate historical writes. Physics control states, look targets, delayed respawn-move timers, active digging/placement/fishing promises, and custom chat-pattern histories are application-local checkpoints, not inferable from server packets (`mineflayer@4.39.0:lib/plugins/physics.js:L25-L54,L247-L304`; `mineflayer@4.39.0:lib/plugins/digging.js:L8-L17`; `mineflayer@4.39.0:lib/plugins/place_block.js:L5-L10`; `mineflayer@4.39.0:lib/plugins/fishing.js:L6-L18`; `mineflayer@4.39.0:lib/plugins/chat.js:L13-L107`). Self firework metadata can additionally set a randomized `fireworkRocketDuration` and a `knownFireworks` set (`mineflayer@4.39.0:lib/plugins/entities.js:L400-L429,L453-L480`); restore `ProtocolLocalState.firework` instead of accepting a new random duration. A replay lacking these must declare `applicationTransientState=false` rather than claiming full bot equivalence.

**Secure-chat continuation (V mechanics, I checkpoint requirement).** NMP verifies session messages against the current wall clock, appends to last-seen state, and may write `message_acknowledgement` (`minecraft-protocol@1.68.0:src/client/chat.js:L195-L232,L236-L287`). Replaying an old signed packet can therefore change `verified` to false through expiry and can emit a historical ACK. Outbound signing also increments `client._session.index` and uses the prior signature/last-seen acknowledgements (`minecraft-protocol@1.68.0:src/client/chat.js:L407-L485,L494-L535`). The initial session UUID is generated locally (`minecraft-protocol@1.68.0:src/client/play.js:L17-L28`), so restore its recorded UUID/index rather than generating a new one. Restore `ProtocolLocalState.chat` through the adapter, keep private keys only in an existing auth context, and suppress historical chat ACKs; alternatively use a virtual clock and accept that this is a different verification time, not byte-for-byte live equivalence.

## 2. Exact TypeScript storage model

These interfaces are **I** and are deliberately versioned/raw-first. `unknown` is used only for versioned ProtoDef/NBT/item values; it is not a license to discard their bytes. Persist raw blobs separately with length/checksum and store their references in JSON metadata. `seq` is a decimal unsigned-64 string so JSON cannot lose precision.

```ts
export type Seq = string
export type Phase = 'login' | 'configuration' | 'play'
export type Bytes = Uint8Array
export type EntityId = number
export type WindowId = number
export type DimensionKey = string

export interface PacketRef {
  epoch: string
  seq: Seq
  observedMonoMs: number
  observedWallMs: number
  phase: Phase
  name: string                 // exact minecraft-data mapper name
  numericId: number
  idBytes: Bytes               // original leading VarInt bytes
  payload: Bytes               // bytes immediately after idBytes
  params?: unknown             // optional decoded form; schema-validated
  bundleDepth: number
}

export interface BlobRef {
  codec: 'none' | 'gzip' | 'brotli'
  segment: string
  offset: string
  compressedLength: string
  uncompressedLength: string
  sha256: string
}
```

```ts
export interface StoredPacket extends Omit<PacketRef, 'payload' | 'idBytes'> {
  blob: BlobRef
  idByteLength: number
}

export interface Completeness {
  configuration: boolean
  world: boolean
  entities: boolean
  inventory: boolean
  keyedServerState: boolean
  applicationTransients: boolean
  transientVisuals: boolean
  notes: string[]
}
```

```ts
export interface ConfigurationState {
  generation: number
  ordered: PacketRef[]         // registries/features/tags/finish dependencies
  playTags?: PacketRef
  featureFlags?: PacketRef
  knownPacks?: { request: PacketRef; responseName?: string; responsePacks: unknown }
  commandTree?: PacketRef
  recipeDeclaration?: PacketRef
  recipeJournal: PacketRef[]   // unlock_recipes or recipe_book_* after declaration
  brand?: PacketRef
  opaqueChannels: PacketRef[]
  serverMetadata: Partial<Record<string, PacketRef>>
  resourcePacks: Record<string, PacketRef>
  cookies: Record<string, { value: Bytes; sourceSeq: Seq }>
  cookieJournal: PacketRef[]   // request/response correlation, including LOGIN
  finishBarrier?: PacketRef
}
```

```ts
export interface SingletonState {
  values: Partial<Record<string, PacketRef>> // health, xp, difficulty, view, time, etc.
  gameEvents: Partial<Record<string, PacketRef>> // keyed by reason, not one latest event
  worldBorder: Partial<Record<string, PacketRef>>
  localPose: ResolvedLocalPose
  selfMetadata: MetadataEntry[]
  selfEquipment: Record<string, EquipmentEntry>
  selfAttributes: Record<string, AttributeState>
  selfEffects: Record<string, EffectState>
  selfRelations: PacketRef[]
}

export interface Vec3State { x: number; y: number; z: number }

export interface ResolvedLocalPose {
  position: Vec3State
  velocity: Vec3State
  yawRad: number
  pitchRad: number
  onGround: boolean
  teleportId?: number
  source?: PacketRef            // raw basis for flags/audit
  absolute: boolean             // must be true before compact replay
}
```

```ts
export interface ChunkColumnState {
  dimension: DimensionKey
  x: number
  z: number
  baseKind: 'map_chunk' | 'light-only'
  base?: PacketRef              // map_chunk when one was observed
  orderedDeltas: PacketRef[]    // light/block/tile/biome/explosion after base
  syntheticDeltas?: PacketRef[] // validated replacement for orderedDeltas
  firstSeq: Seq
  lastSeq: Seq
  lastAccessSeq: Seq
  storedBytes: string
  complete: boolean
}

export interface ChunkStoreOptions {
  maxColumns: number
  maxUncompressedBytes: string
  maxCompressedBytes: string
  maxDeltasPerColumn: number
  pinLocalPlayerColumn: boolean
  persistence: 'memory' | 'append-only-file'
  compression: 'none' | 'gzip' | 'brotli'
}
```

```ts
export interface ChunkStore {
  get(dimension: DimensionKey, x: number, z: number): Promise<ChunkColumnState | undefined>
  put(column: ChunkColumnState): Promise<void>
  delete(dimension: DimensionKey, x: number, z: number): Promise<void>
  resetDimension(dimension: DimensionKey): Promise<void>
  touch(dimension: DimensionKey, x: number, z: number, seq: Seq): Promise<void>
  evictToLimits(options: ChunkStoreOptions): Promise<{ complete: boolean; evicted: number }>
}

export interface MetadataEntry { key: number; type: string | number; value: unknown }
export interface EquipmentEntry { slot: number; item: unknown }
export interface AttributeState { key: string; value: number; modifiers: unknown[] }
export interface EffectState {
  effectId: number
  amplifier: number
  duration: number
  flags?: number
  sourceSeq: Seq
}
```

```ts
export interface EntityPose {
  position: Vec3State
  velocity: Vec3State
  yawRad: number
  pitchRad: number
  headYawRad: number
  onGround: boolean
  absolute: boolean
  source?: PacketRef
}

export interface EntityState {
  id: EntityId
  incarnation: number
  kind: 'player' | 'non-player' | 'unknown'
  spawn: PacketRef
  pose: EntityPose
  metadata: Record<string, MetadataEntry>
  equipment: Record<string, EquipmentEntry>
  attributes: Record<string, AttributeState>
  effects: Record<string, EffectState>
  passengers?: PacketRef
  attach?: PacketRef
  projectilePower?: PacketRef
  rawFallback: PacketRef[]
  lastSeq: Seq
}
```

```ts
export interface PlayerInfoState {
  uuid: string
  addPlayer?: PacketRef
  actions: Partial<Record<string, PacketRef>>
  lastSeq: Seq
}

export interface ClickIntent {
  outboundOrdinal: Seq
  windowId: WindowId
  sentStateId: number
  slot: number
  mouseButton: number
  mode: number
  changedSlots?: unknown
  cursorItem?: unknown
}

export interface InteractionIntent {
  outboundOrdinal: Seq
  action: 'use_item' | 'block_place' | 'block_dig'
  sequence: number
  hand?: number
  location?: Vec3State
}
```

```ts
export interface WindowState {
  id: WindowId
  open?: PacketRef
  fullBase?: PacketRef           // window_items checkpoint
  orderedDeltas: PacketRef[]     // set_slot/property/cursor/trade updates
  slots: Record<string, unknown> // authoritative normalized slots, optional if raw replay is used
  cursor: unknown
  stateId: number
  properties: Record<string, number>
  trades?: PacketRef
  active: boolean
  closeInitiator?: 'client' | 'server'
}

export interface InventoryState {
  playerWindow: WindowState
  activeWindow?: WindowState
  lastClosedWindow?: WindowState
  globalStateId: number
  useItemSequence: number       // last emitted use_item sequence; initial 0
  effectiveSelectedSlot: number | null
  lastServerSelectedSlot: number | null
  pendingClicks: ClickIntent[]
  pendingInteractions: InteractionIntent[]
  cooldowns: Record<string, { ticks: number; sourceSeq: Seq }>
  predictionOverlay: PacketRef[]
}
```

```ts
export interface KeyedServerState {
  objectives: Record<string, PacketRef[]>
  scoreJournal: PacketRef[]
  displayObjectives: Record<string, PacketRef>
  teams: Record<string, PacketRef[]>
  bossBars: Record<string, PacketRef[]>
  advancements: PacketRef[]
  selectedAdvancementTab?: PacketRef
  title: Partial<Record<'text' | 'subtitle' | 'times' | 'clear', PacketRef>>
  titleReceivedMonoMs?: number
  playerListHeader?: PacketRef
  statistics?: PacketRef
  maps: Record<string, PacketRef[]>
  waypoints: Record<string, PacketRef>
  dialog?: PacketRef
  camera?: PacketRef
  combat: PacketRef[]
  chatJournal: PacketRef[]
}
```

```ts
export interface ChatProtocolState {
  authContextRef?: string       // external secret reference; never private-key bytes
  session?: { uuid: string; index: number }
  lastChatSignature?: Bytes
  lastRejectedMessage?: unknown
  players: Record<string, {
    publicKeyDER: Bytes
    sessionUuid?: string
    lastSignature?: Bytes
    sessionIndex?: number | boolean
    hasChainIntegrity: boolean
  }>
  lastSeen: { kind: 'invalidation-20' | 'unique-sender-5'; offset?: number; pending: number; entries: Array<Record<string, unknown> | null> }
  signatureCache: { capacity: 128; index: number; entries: Array<Bytes | undefined> }
  history: { capacity: 1024; entries: Array<Record<string, unknown>> }
  pendingPreview?: { id: number; message: string; options: Record<string, unknown> }
  lastPreviewRequestId: number
}
```

```ts
export interface ProtocolLocalState {
  chat: ChatProtocolState
  bundleParserEnabled: boolean // false after NMP bundle overflow
  chunkBatch: { weightedAverage: number; oldSampleWeight: number; startMonoMs?: number }
  firework: { durationTicks: number; knownEntityIds: number[] }
  pendingRespawnMove?: { dueMonoMs: number; pose: ResolvedLocalPose }
  physics?: { lastSentMonoMs: number; deadTicks: number }
  nextQuickBarSlot?: number
}

export interface ResetMarker {
  seq: Seq
  kind: 'connection' | 'start-configuration' | 'finish-configuration' |
    'play-login' | 'respawn' | 'transfer' | 'death' | 'end'
  connectionEpoch: string
  configurationGeneration: number
  playGeneration: number
  dimensionGeneration: number
  packet?: PacketRef
}
```

```ts
export interface ReplaySnapshotBase {
  formatVersion: 1
  mineflayerVersion: '4.39.0'
  protocolLibraryVersion: '1.68.0'
  minecraftDataVersion: '3.119.0'
  minecraftVersion: string
  protocolVersion: number
  schemaPath: string
  registryDigest?: string
  connectionEpoch: string
  boundarySeq: Seq
  phase: Phase
  playGeneration: number
  dimensionGeneration: number
  configuration: ConfigurationState
  loginSuccess: PacketRef
  login: PacketRef
  clientOptions: { username: string; settings: Record<string, unknown>; physicsEnabled: boolean; respawn: boolean }
}
```

```ts
export interface ReplaySnapshot extends ReplaySnapshotBase {
  applicationTransientState?: Record<string, unknown>
  protocolLocal: ProtocolLocalState
  respawnJournal: PacketRef[]
  singletons: SingletonState
  worldCrossDeltas: PacketRef[] // e.g. one explosion spanning columns; emit once
  chunks: ChunkStore
  entities: Record<string, EntityState>
  players: Record<string, PlayerInfoState>
  inventory: InventoryState
  keyed: KeyedServerState
  resets: ResetMarker[]
  completeness: Completeness
  liveTail: PacketRef[]         // every seq is > boundarySeq before catch-up
}
```

```ts
export type Serialized<T> =
  T extends PacketRef ? StoredPacket :
  T extends Uint8Array ? string : // base64
  T extends (infer U)[] ? Serialized<U>[] :
  T extends object ? { [K in keyof T]: Serialized<T[K]> } : T

export interface ReplayManifest {
  snapshot: Serialized<Omit<ReplaySnapshot, 'chunks' | 'liveTail'>>
  columns: Serialized<ChunkColumnState>[]
  liveTail: Serialized<PacketRef>[]
  manifestSha256: string
}
```

`ReplaySnapshot` is the runtime view; `ReplayManifest` is the durable JSON view with the `ChunkStore` expanded into columns. `Serialized<T>` recursively replaces packet bytes with blob references and standalone bytes with base64.

**I — invariants.** `login` belongs to the same epoch/play generation as all world records. Every chunk/entity/window record's `lastSeq <= boundarySeq` at commit, and every tail packet's `seq > boundarySeq`. `PacketRef.payload` excludes only `idBytes`, not outer framing (already removed); see the NMP pipeline citation in §C. `absolute=true` is mandatory before a compact pose is used. A missing spawn, full window base, registry dependency, or non-associative delta sets the corresponding completeness flag false. Disk JSON stores `StoredPacket`/base64 or blob references, never the lossy default JSON representation of `Uint8Array`. Optional `params` is persisted only through a version-aware codec for BigInt/NBT/Buffer values; raw blobs remain authoritative when no such canonical codec exists.

## 3. Deterministic hydration and live-delta handoff

Everything in this section is **I** unless a source behavior is explicitly cited. It specifies a virtual client hydrating a bot that observes an existing/offline stream; it does **not** claim that replaying old packets into a new real server connection is valid. A new real connection must be initialized by that server's fresh login/configuration stream.

```text
FREEZE(b) → VALIDATE/PRELOAD → INJECT PLUGINS → CONFIG BASE (1.20.2+)
  → FINISH/PLAY → LOGIN + RESPAWN RESETS → SINGLETON BASES
  → CHUNK BASES → ORDERED WORLD DELTAS
  → PLAYER INFO → ENTITY BASES → ENTITY PATCHES/RELATIONS
  → INVENTORY/WINDOWS → KEYED SERVER/UI STATE
  → ABSOLUTE LOCAL POSE → HEALTH/SPAWN → SELF METADATA/EFFECTS
  → VERIFY + PUBLISH b → ORDERED LIVE TAIL → ENABLE PHYSICS/LIVE
                 └─ reset in tail → INVALIDATE; rebuild at newer boundary
```

### 3.1 Boundary freeze and preloading

1. Assign `(connectionEpoch,seq)` at one ordered ingress/egress observation point. At `b`, synchronously select immutable packet references and start buffering every later packet before any asynchronous read. Snapshot inclusion is `seq<=b`; tail is `seq>b`. A single ordered writer must commit chunk/entity/window mutations and their seq atomically. Choose `b` with `bundleDepth=0` and no in-progress reset (or checkpoint that entire queue explicitly), and capture `ProtocolLocalState` plus the last use-item sequence for future replies.
2. Validate protocol number, Minecraft version, exact schema path, registry digest when available, and the completeness scopes required by the caller; optional exclusions must be explicit rather than silently called full equivalence. Missing registries, login, current dimension, entity spawn bases, or window full bases aborts exact hydration; it never triggers best-effort substitution from static `minecraft-data`.
3. Preload/decompress and schema-validate every packet needed through local pose and the live tail **before PLAY login starts Mineflayer's interval**. Login starts that interval (`mineflayer@4.39.0:lib/plugins/physics.js:L485-L491`), while ticks return unless PLAY/entity/chunk gates pass (`mineflayer@4.39.0:lib/plugins/physics.js:L79-L90`). Preloading makes the critical emission sequence synchronous and prevents disk I/O from interleaving with hydration.
4. Construct the virtual client with the recorded version/username and `wait_connect` falsy, create the bot with `physicsEnabled:false` and historical auto-respawn disabled, mute every outbound write/channel/chat, and wait until all selected internal plugin bodies have injected. Mineflayer defers internal bodies to `inject_allowed` and executes them in declaration order (`mineflayer@4.39.0:lib/loader.js:L115-L135`; `mineflayer@4.39.0:lib/plugin_loader.js:L8-L13,L39-L43`). Emitting earlier loses listeners. Load application/external plugins only after boundary publication where possible.

### 3.2 Exact emission order

| Order | Emit/apply | Race avoided / source constraint |
|---:|---|---|
| 1 | For 1.20.2+, enter CONFIGURATION and emit the generation's ordered `registry_data`, `feature_flags`, `tags`, channel/server metadata and resource-pack bases. Keep known-pack/resource/config ACK writes muted. | `game.registry_data` must populate dynamic dimensions/biomes/chat before login derives height (`mineflayer@4.39.0:lib/plugins/game.js:L66-L83,L95-L101`). Registries also supply entity types and the dimension IDs used by latest clocks (`mineflayer@4.39.0:lib/plugins/entities.js:L157-L178,L206-L213`; `mineflayer@4.39.0:lib/plugins/time.js:L20-L25`). |
| 2 | Emit `finish_configuration` and transition to PLAY only after step 1; pre-1.20.2 enters PLAY directly. | NMP's real order writes finish ACK then changes PLAY (`minecraft-protocol@1.68.0:src/client/play.js:L82-L86`). Hydration suppresses only the write, not the virtual state transition. |
| 3 | Emit PLAY `login` exactly once, then the ordered `respawn` journal required to reach the current world. Use a fresh bot with no preexisting world/storage builder; otherwise explicitly await world switching because the listener does not await `switchWorld()` (`mineflayer@4.39.0:lib/plugins/blocks.js:L523-L561`). | Default core login-listener order is `blocks`→`entities`→`game`→`inventory`→`settings`, from plugin declaration/injection order (`mineflayer@4.39.0:lib/loader.js:L4-L46,L91-L102`; listeners at `mineflayer@4.39.0:lib/plugins/blocks.js:L549-L561`, `mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`, `mineflayer@4.39.0:lib/plugins/game.js:L100-L116`, `mineflayer@4.39.0:lib/plugins/inventory.js:L760-L769`, `mineflayer@4.39.0:lib/plugins/settings.js:L95-L99`). This initializes world/self/game before chunks/entities/inventory. |
| 4 | Apply current non-pose singleton bases: PLAY tags/command tree/recipe declarations, difficulty, game mode/weather events, view/simulation distances, spawn position, world border, recipe-book/advancement bases, statistics, server metadata, time/ticking bases. | Time may now read `bot.game.dimension` and registry dimensions (`mineflayer@4.39.0:lib/plugins/time.js:L20-L41`). Physics remains disabled so its `physicsTick` clock advancement cannot run (`mineflayer@4.39.0:lib/plugins/time.js:L45-L52`). |
| 5 | Emit each current `map_chunk` base in deterministic original-column order (or dimension,X,Z order for a normalized snapshot), then merge single-column deltas and `worldCrossDeltas` by recorder seq. For a light-only incarnation, emit its initial `update_light` so core creates the empty chunk, but require a map-chunk base under the player before enabling physics. Emit each cross-column packet once. | Game has now supplied minY/height and login has created the world (`mineflayer@4.39.0:lib/plugins/game.js:L70-L83`; `mineflayer@4.39.0:lib/plugins/blocks.js:L523-L561`). Core map/light/delta mutations are at `mineflayer@4.39.0:lib/plugins/blocks.js:L242-L275,L301-L411`. Omit base+unload pairs already absent at `b`. |
| 6 | Apply player-info add/update bases. Then emit entity spawn bases in original spawn order, excluding self and incarnations despawned by `b`. | Legacy named spawn is ignored unless UUID→username exists (`mineflayer@4.39.0:lib/plugins/entities.js:L215-L223`). Self already exists from login (`mineflayer@4.39.0:lib/plugins/entities.js:L99-L113`). |
| 7 | For each live entity, apply fixed absolute pose, folded metadata, equipment, attributes, effects, projectile/waypoint side state. Apply passengers/attach only after every referenced spawn exists. | Merge/placeholder/relation behavior is at `mineflayer@4.39.0:lib/plugins/entities.js:L453-L593,L750-L822,L931-L944`. Deterministic key order is numeric entity ID, then numeric metadata/equipment/effect key; original incarnation order breaks any cross-entity ties. |
| 8 | Hydrate player window 0 full base+deltas, effective selected slot, then the active window's open→full-items→deltas. Restore a recorded client-close descriptor if future trailing sync needs it. Apply cursor through the explicit 1.21.3+ adapter. | Core held-item getter reads inventory+quickBarSlot (`mineflayer@4.39.0:lib/plugins/inventory.js:L47-L58`); full/cursor/open behavior is at `mineflayer@4.39.0:lib/plugins/inventory.js:L712-L851`. No historical click/held echo leaves the mute sink. |
| 9 | Apply scoreboards/scores/display slots, teams, boss bars, title/times, tab header/footer, maps, waypoints, combat/dialog/camera state in their stored dependency order. | Their mutations do not create chunk/entity bases; core handlers are cited in G. For the no-action scoreboard and no-listener cursor/camera cases, “raw emit” and “normalized model apply” are separate acceptance tests, not assumed equivalents. |
| 10 | Emit a **synthetic absolute** local-player position/rotation derived from `ResolvedLocalPose`, with relative flags clear and the recorded teleport ID only as metadata; keep its ACK/forced-move writes muted. Then restore the stored effective velocity through a version-valid self `entity_velocity` or explicit adapter. | Relative position handling adds flagged components, enables physics, and zeroes velocity components whose flags are clear (`mineflayer@4.39.0:lib/plugins/physics.js:L373-L454`). Self velocity updates use `entity_velocity` (`mineflayer@4.39.0:lib/plugins/entities.js:L285-L290`). Starting from a synthetic absolute pose avoids dependence on an omitted pre-snapshot position; convert stored radians to the schema's degree/byte units (`mineflayer@4.39.0:lib/conversions.js:L6-L20,L22-L35`). Chunks are already resident. If the replayed death/respawn path armed `respawnTimer`, the position handler can schedule a delayed write after 1500 ms; the hydration adapter must suppress that historical timer or explicitly checkpoint/cancel it before opening the sink (`mineflayer@4.39.0:lib/plugins/physics.js:L426-L443`). |
| 11 | Before health, if a respawn was replayed, restore the current alive flag through the adapter (alive for positive latest health, false otherwise); otherwise a replayed respawn makes `isAlive=false` and the first positive packet can invoke spawn through both the one-shot and persistent listeners. Emit latest `update_health` once, then apply self metadata/equipment/attributes/effects/relations and any final look/pose metadata so crouch/pose is not left overwritten by the position handler. | First positive health calls `spawn()` before the persistent health listener assigns health/food (`mineflayer@4.39.0:lib/plugins/health.js:L13-L40`). Inventory's spawn listener installs the self-equipment getter (`mineflayer@4.39.0:lib/plugins/inventory.js:L60-L72`). Position resets entity height to 1.8 (`mineflayer@4.39.0:lib/plugins/physics.js:L373-L378`), hence final self metadata follows it. |
| 12 | Restore protocol-local counters through an adapter: last use-item sequence, chunk-batch weighted average/sample weight, bundle parser enable flag, firework duration/known IDs, signed-chat session/acknowledgement/history state, and any explicitly owned pending respawn-move deadline; when strict network/application continuity is requested, also restore last-sent physics time/deadTicks and the quick-bar round-robin cursor (`mineflayer@4.39.0:lib/plugins/physics.js:L37-L77,L150-L205`; `mineflayer@4.39.0:lib/plugins/simple_inventory.js:L8-L10,L117-L125`). Then verify all gates synchronously: PLAY state, expected login/entity ID, finite pose, current dimension/minY/height, required current chunk resident with a map-chunk base (not merely light), expected inventory/window/cursor, no unresolved reset, and required completeness scopes still satisfied. Publish one `hydrated(b)` notification rather than replaying historical application events. | Physics requires PLAY, finite position, and a loaded block (`mineflayer@4.39.0:lib/plugins/physics.js:L79-L90`). External plugins loaded now cannot observe earlier internal-only hydration events; plugin loading after initial injection executes immediately (`mineflayer@4.39.0:lib/plugin_loader.js:L15-L27`). |

**Private-state adapter requirement.** `sequence`, `respawnTimer`, chunk-batch averages, and `knownFireworks` are closure/private state (`mineflayer@4.39.0:lib/plugins/inventory.js:L29-L39`; `mineflayer@4.39.0:lib/plugins/physics.js:L39-L44,L478-L498`; `mineflayer@4.39.0:lib/plugins/blocks.js:L277-L300`; `mineflayer@4.39.0:lib/plugins/entities.js:L400-L429`). Mineflayer allows a function under an internal plugin name to replace that implementation (`mineflayer@4.39.0:lib/loader.js:L92-L102`). **I:** exact continuation therefore needs replay-aware plugin variants/instrumentation or a new state-restoration API; raw packet emission into unmodified stock internals restores only packet-derived state and must not claim full protocol-local equivalence.

**Dead-player exception.** If latest health is nonpositive, do not manufacture a positive health packet or a spawn event. Preserve the dead state and wait for a real tail respawn/positive health transition; core only calls initial spawn for `packet.health>0` (`mineflayer@4.39.0:lib/plugins/health.js:L18-L22,L29-L39`). The `player_loaded` write caused by a historical spawn is muted (`mineflayer@4.39.0:lib/plugins/health.js:L11-L16`).

### 3.3 Live tail, deduplication, and physics release

1. While muted and with physics still disabled, apply tail packets strictly by `(epoch,seq)`. Do not sort by packet type, entity ID, `stateId`, teleport ID, interaction sequence, or timestamp. The first `start_configuration`, new PLAY `login`, transfer, or incompatible reset in the tail invalidates the old snapshot; rebuild from a checkpoint at/after that reset instead of leaking pre-reset keyed state.
2. Deduplicate only on the recorder key `(epoch,seq)`. Repeated bytes, repeated teleport IDs, equal `stateId`, and sequence-zero placements can all be distinct events. Outbound ordinals are correlated to pending intents but are never used as inbound dedup keys.
3. For tail packets, selectively permit only protocol replies caused by that **new** packet (keepalive/pong, configuration ACKs, resource-pack replies, teleport confirmation/forced move, chunk-batch reply). Snapshot-generated replies remain suppressed. Core teleport writes are at `mineflayer@4.39.0:lib/plugins/physics.js:L422-L446`; batch writes at `mineflayer@4.39.0:lib/plugins/blocks.js:L284-L300`.
4. After the last buffered seq is applied, atomically advance the published boundary, restore the requested respawn/physics options, open the ordinary outbound sink, then return to live ingress. The first physics simulation is allowed only when step 12's gates still hold. Core separately stops physics during reconfiguration and on death/respawn (`mineflayer@4.39.0:lib/plugins/physics.js:L478-L498`).
5. Offline replay never opens the sink and does not advance physics unless the caller intentionally starts a new simulation timeline. It must label that simulation as derived, not server-recorded state.

**U — handoff race test.** Instrument every outbound packet and `physicsTick` while chunks/entities/inventory are slowly read and live deltas arrive. Required result: zero historical writes, zero physics ticks before `hydrated(b)`, each tail seq applied once, and no old-state packet emitted after a tail reset. Source inspection alone cannot prove a particular virtual-client implementation satisfies this schedule.

## 4. Internal-plugin audit coverage (all 41 default bodies)

The default list/order is **V** at `mineflayer@4.39.0:lib/loader.js:L4-L46`; injection follows that array order (`mineflayer@4.39.0:lib/plugin_loader.js:L29-L43`). This table is a coverage index for the packet/mutation rules above, not a claim that every plugin has independent persistent state.

| Plugin | Direct audit result and recorder disposition | Evidence |
|---|---|---|
| `bed` | `isSleeping` is derived from self `entitySleep`/`entityWake`; reason 0 emits spawn reset. Store self sleep metadata plus optional local sleep flag and spawn-reset event; bed geometry/time checks are derived, not separate server state. | `mineflayer@4.39.0:lib/plugins/bed.js:L169-L193`. |
| `title` | Modern/legacy packets are translated to events only. Current title/timing needs the optional UI store in G. | `mineflayer@4.39.0:lib/plugins/title.js:L12-L36`. |
| `block_actions` | Chest open count is keyed persistent side state; block-break stage is transient keyed overlay; notes/pistons are events. | `mineflayer@4.39.0:lib/plugins/block_actions.js:L22-L24,L58-L113`. |
| `blocks` | Owns columns, block entities, light, paintings, block mutations, dimension/world switches; covered by C/F. | `mineflayer@4.39.0:lib/plugins/blocks.js:L23-L68,L242-L469,L509-L615`. |
| `book` | No inbound listener. It optimistically modifies inventory/book data, changes held slot, sends edit/sign, and waits for a matching server slot update. Keep predictions/outbound intents separate from authoritative inventory. | `mineflayer@4.39.0:lib/plugins/book.js:L37-L68,L76-L106`. |
| `boss_bar` | UUID-keyed bars with add/delete/update actions; target mapper name is `boss_bar`, while other listener aliases are compatibility paths. | `mineflayer@4.39.0:lib/plugins/boss_bar.js:L14-L63`. |
| `breath` | Oxygen is derived from self entity metadata; newer handling is inside entities. No independent packet family. | `mineflayer@4.39.0:lib/plugins/breath.js:L3-L19`; `mineflayer@4.39.0:lib/plugins/entities.js:L497-L501`. |
| `chat` | Emits messages; `tab_complete` is request-correlated; custom chat patterns and pending command chain are local transient state. | `mineflayer@4.39.0:lib/plugins/chat.js:L13-L107,L111-L162,L188-L206`. |
| `chest` | Validates/opens container windows only; all persistent contents belong to E, with chest lid count in C. | `mineflayer@4.39.0:lib/plugins/chest.js:L5-L33`. |
| `command_block` | C→S plugin-channel or update-command-block writes only. Resulting authoritative block entity comes through C. | `mineflayer@4.39.0:lib/plugins/command_block.js:L7-L25,L105-L128`. |
| `craft` | Uses `prismarine-recipe` static lookup and inventory clicks; it has no `unlock_recipes`/`declare_recipes` listener. Preserve A recipe data for other consumers but do not claim it changes `bot.recipesFor`. | `mineflayer@4.39.0:lib/plugins/craft.js:L6-L9,L206-L246`. |
| `creative` | Sends creative slot writes; one branch applies an optimistic `_setSlot`, and flight helpers alter local physics. Track prediction/local transient state separately. | `mineflayer@4.39.0:lib/plugins/creative.js:L21-L65,L72-L109`. |
| `digging` | Local target/timers/last-dig state plus optimistic air mutation; authoritative block state remains C. | `mineflayer@4.39.0:lib/plugins/digging.js:L8-L17,L125-L218,L258-L263`. |
| `enchantment_table` | `craft_progress_bar` properties mutate per-open-window enchantment options; listener is attached only by the helper. | `mineflayer@4.39.0:lib/plugins/enchantment_table.js:L10-L72`. |
| `entities` | Owns self/remote entities, player info, pose, metadata, equipment, effects, attributes, passengers; covered by D. | `mineflayer@4.39.0:lib/plugins/entities.js:L74-L124,L180-L398,L453-L603,L608-L822,L931-L944`. |
| `experience` | Overwrites level/points/progress from `experience`; B singleton. | `mineflayer@4.39.0:lib/plugins/experience.js:L3-L15`. |
| `explosion` | Damage-exposure calculation utility only; actual block/velocity mutations are in blocks/physics. No independent persistent store. | `mineflayer@4.39.0:lib/plugins/explosion.js:L5-L56,L58-L93`. |
| `fishing` | Bobber entity is covered by D, but active fishing task/lastBobber and particle-triggered reel-in are application transients; cancel or checkpoint explicitly. | `mineflayer@4.39.0:lib/plugins/fishing.js:L6-L61`. |
| `furnace` | Window-property updates derive fuel/progress values only for an open furnace helper; E covers raw properties. | `mineflayer@4.39.0:lib/plugins/furnace.js:L15-L73`. |
| `game` | Dynamic codec load, game/world metadata, difficulty/game mode/brand; A/B. Tags are not consumed here. | `mineflayer@4.39.0:lib/plugins/game.js:L20-L28,L30-L140`. |
| `health` | Health/food/saturation, alive/death/respawn and initial spawn gate; B/F and hydration order. | `mineflayer@4.39.0:lib/plugins/health.js:L3-L48`. |
| `inventory` | Owns quickBarSlot, player/current/last-closed windows, cursor, global stateId and click predictions; E. | `mineflayer@4.39.0:lib/plugins/inventory.js:L25-L72,L419-L455,L572-L675,L707-L870`. |
| `kick` | Emits terminal kicked reason/flag; quit is a separate outbound/local action. No world state to hydrate from the reason. | `mineflayer@4.39.0:lib/plugins/kick.js:L3-L14`. |
| `physics` | Relative local pose/teleport ACK, velocity knockback, movement enable/disable, and local control/last-sent state; B/F and §3. Application control state is optional checkpoint data. | `mineflayer@4.39.0:lib/plugins/physics.js:L17-L90,L247-L329,L367-L454,L478-L500`. |
| `place_block` | Per-destination in-flight count and reference/destination response correlation; no independent authoritative block store. Cancel or checkpoint pending promises. | `mineflayer@4.39.0:lib/plugins/place_block.js:L5-L53`. |
| `rain` | Game-event reasons drive isRaining/rainState/thunderState; keyed by reason in B. | `mineflayer@4.39.0:lib/plugins/rain.js:L4-L30`. |
| `ray_trace` | Derived view/world queries only; no packets or persistent state. Requires hydrated world/entities/pose. | `mineflayer@4.39.0:lib/plugins/ray_trace.js:L4-L65`. |
| `resource_pack` | Active pack set by UUID, latest hash/UUID response context; A. Raw removal and response correlation must be preserved. | `mineflayer@4.39.0:lib/plugins/resource_pack.js:L5-L100`. |
| `scoreboard` | Objective/score/display maps; latest no-action score schema exposes a core compatibility gap in G. | `mineflayer@4.39.0:lib/plugins/scoreboard.js:L3-L75`. |
| `team` | Team properties/member map; target listener name is `teams`, with legacy scoreboard-team fallback. | `mineflayer@4.39.0:lib/plugins/team.js:L3-L90`. |
| `settings` | Client-local settings written on login; not an inbound server singleton. Manifest only, with duplicate writes muted. | `mineflayer@4.39.0:lib/plugins/settings.js:L23-L99`. |
| `simple_inventory` | Quick-bar selection writes and equipment slot mapping; E reconciliation and inventory base. | `mineflayer@4.39.0:lib/plugins/simple_inventory.js:L5-L20,L51-L60,L88-L156`. |
| `sound` | Immediately emits sound events; no persistent sound state. Optional event-history only. | `mineflayer@4.39.0:lib/plugins/sound.js:L5-L48`. |
| `spawn_point` | Overwrites `bot.spawnPoint` from location/globalPos.location; B. | `mineflayer@4.39.0:lib/plugins/spawn_point.js:L5-L12`. |
| `tablist` | Overwrites header/footer from `playerlist_header`; B. Player entries themselves are D `player_info`. | `mineflayer@4.39.0:lib/plugins/tablist.js:L7-L31`. |
| `time` | Update-time state plus physicsTick clock advancement; hydration freezes then releases physics explicitly. | `mineflayer@4.39.0:lib/plugins/time.js:L3-L57`. |
| `villager` | Per-window trades/selected trade and outbound trade selection; listener exists only around openVillager. Generic raw replay needs a specialized-helper acceptance test. | `mineflayer@4.39.0:lib/plugins/villager.js:L61-L123,L126-L205`. |
| `anvil` | No inbound listener beyond shared inventory/experience; sends item name and performs clicks. Predictions and pending XP wait are local transients. | `mineflayer@4.39.0:lib/plugins/anvil.js:L12-L115`. |
| `place_entity` | Sends place/use-item then awaits a nearby entity spawn. D covers spawned entity; pending placement correlation is local transient state. | `mineflayer@4.39.0:lib/plugins/place_entity.js:L14-L57,L64-L109`. |
| `generic_place` | Version-selected outbound placement fields, currently sequence zero on modern path; no independent server state. | `mineflayer@4.39.0:lib/plugins/generic_place.js:L12-L90`. |
| `particle` | Immediately emits a particle value; cosmetic/event history only except fishing's separate transient particle trigger. | `mineflayer@4.39.0:lib/plugins/particle.js:L3-L9`; `mineflayer@4.39.0:lib/plugins/fishing.js:L24-L39`. |

## 5. Implementation-ready recorder tables

All schemas below are **I**. `BIGINT`/`U64` values are stored as decimal strings when exposed through JSON. `PK` means primary key; every packet-bearing foreign key includes `epoch` so cross-epoch reuse is impossible. Commit packet blob, normalized mutation, and boundary seq in one transaction/critical section.

| Table | Columns / PK | Write and retention rule |
|---|---|---|
| `connection_epoch` | **PK `epoch`**; `protocolVersion`, `minecraftVersion`, `schemaPath`, `packageVersionsJson`, `registryDigest?`, `successPacketSeq?`, `startedMonoMs`, `endedMonoMs?`, `status` | One row per TCP/transfer epoch. Freeze package/schema identity before accepting packets. |
| `packet_blob` | **PK `sha256`**; `codec`, `segment`, `uncompressedLength`, `compressedLength`, `bytesOrFileOffset` | Content-addressed ID+payload bytes. Clone before any parser that can mutate input; validate length/hash on read. |
| `packet_journal` | **PK `(epoch,seq)`**; `direction`, `phase`, `name`, `numericId`, `idByteLength`, `blobSha256`, `bundleDepth`, `monoMs`, `wallMs`, `paramsJson?` | Append every state-bearing S→C packet and outbound intent; retain control only when phase/correlation requires it. `seq` is recorder identity, independent of every protocol ID. |
| `configuration_state` | **PK `(epoch,generation,ordinal)`**; `kind`, `packetSeq`, `registryId?`, `phase`, `requiredBeforeFinish` | Ordered registry/features/tags/channel/known-pack/finish dependencies. Start a new generation on initial success and every `start_configuration`. |
| `singleton_state` | **PK `(epoch,playGeneration,scope,key)`**; `packetSeq`, `resolvedJson?` | `scope` distinguishes packet singleton, game-event reason, world-border component, time clock, and server metadata. Never overwrite one reason with another. |
| `chunk_column` | **PK `(epoch,playGeneration,dimension,x,z)`**; `baseKind`, `basePacketSeq?`, `lastPacketSeq`, `lastAccessSeq`, `storedBytes`, `complete` | One live column incarnation. Replace a map-chunk base only with a new map chunk; a light-only incarnation starts with `update_light` and is replaced by a later map chunk. Unload/reset removes the row and all dependent deltas. LRU metadata has no effect on logical ordering. |
| `chunk_delta` | **PK `(epoch,playGeneration,dimension,x,z,seq)`**; `kind`, `crossDeltaId?`, `blobSha256` | Ordered post-base light/block/tile/biome rows. Multi-column effects share one `crossDeltaId` and are emitted once during hydration; compact only with an encoder-tested replacement. |
| `entity_state` | **PK `(epoch,playGeneration,entityId,incarnation)`**; `kind`, `spawnPacketSeq`, `poseJson`, `lastPacketSeq`, `alive` | Despawn marks/deletes the exact incarnation; same-ID respawn increments incarnation. No record is publishable without spawn and absolute pose. |
| `entity_component` | **PK `(epoch,playGeneration,entityId,incarnation,component,key)`**; `valueJson?`, `packetSeq`, `blobSha256?` | Component is metadata/equipment/attribute/effect/passengers/attach/projectile/waypoint/raw-fallback. Merge by component key as specified in D. |
| `player_info_state` | **PK `(epoch,playGeneration,uuid,action)`**; `packetSeq`, `profileJson?` | Add-profile and each update action are independent; `player_remove` deletes all actions for that UUID, not the entity row. |
| `window_state` | **PK `(epoch,playGeneration,windowIncarnation)`**; `windowId`, `role`, `openPacketSeq?`, `fullBasePacketSeq?`, `stateId`, `slotsJson`, `cursorJson`, `active`, `closeInitiator?` | Role is player/active/lastClosed. A new open after close/respawn increments window incarnation; never attach early items to an older incarnation with the same numeric ID. |
| `window_delta` | **PK `(epoch,playGeneration,windowIncarnation,seq)`**; `kind`, `slotOrProperty?`, `blobSha256`, `valueJson?` | Ordered slot/cursor/property/trade updates after full base. Player inventory has a mandatory full base before exact hydration. |
| `keyed_collection` | **PK `(epoch,playGeneration,kind,key,subkey,ordinal)`**; `packetSeq`, `valueJson?` | Objectives/scores/teams/boss bars/advancements/titles/maps/waypoints/combat/chat. Kind-specific create/update/delete semantics are in G; no generic “latest packet per kind” shortcut. |
| `outbound_intent` | **PK `(epoch,outboundOrdinal)`**; `action`, `windowId?`, `sentStateId?`, `interactionSequence?`, `slot?`, `predictionJson?`, `status`, `resolvedBySeq?` | Records clicks, held-slot intent, use/place/dig, creative/book predictions. Prediction is never authoritative; zero/reused sequence values use ordinal/FIFO context. |
| `protocol_local_state` | **PK `epoch`**; `bundleParserEnabled`, `useItemSequence`, `chunkBatchJson`, `fireworkJson`, `chatProtocolJson`, `physicsJson`, `pendingRespawnMoveJson?`, `nextQuickBarSlot?` | One row per client lifetime, not blindly reset per play generation. Store public/session state only; auth private keys stay in an external secret context. Update atomically with the corresponding outbound intent/inbound acknowledgement. |
| `reset_marker` | **PK `(epoch,seq)`**; `kind`, `configurationGeneration`, `playGeneration`, `dimensionGeneration`, `packetSeq?` | Start/finish/login/respawn/transfer/death/end barriers. Tail processing stops and rebuilds when a reset exceeds the hydrated boundary's scope. |
| `live_tail` | **PK `(epoch,seq)`**; `blobSha256`, `appliedAtSeq?`, `droppedReason?` | Backpressure-bounded queue for `seq>b`. No tail row is dropped silently; overflow aborts exact handoff and requests a fresh checkpoint. |
| `snapshot_manifest` | **PK `snapshotId`**; `epoch`, `boundarySeq`, `phase`, `generationsJson`, `completenessJson`, `tableHighWatermarksJson`, `manifestSha256`, `previousSnapshotId?` | Atomically published after all table rows/blobs are durable. A crash before manifest commit leaves the prior complete snapshot active. |

### Mandatory recorder invariants

* `packet_journal.seq` increases strictly within an epoch across both observed directions; packet IDs and all protocol sequence fields remain payload data.
* A snapshot's high-watermark equals `boundarySeq`; every included record is at/below it and every tail record above it. A later reset cannot be included without advancing the appropriate generation and clearing scoped rows.
* A map-backed column's delta seq always exceeds its map-base seq; a light-only incarnation starts with its first light seq and has no map base. An entity component cannot predate its incarnation spawn; a window delta cannot predate its full base. Cross-column deltas have one identity even if indexed under several columns.
* No LRU eviction, compression failure, parse failure, unknown mandatory packet, or tail overflow is reported as success. Set the affected completeness flag false and retain a diagnostic reason.
* Replay input is treated as untrusted: bound packet length, array counts, metadata/NBT depth, entities, columns, windows, and tail bytes before allocation. Raw preservation does not validate safety.

## 6. Unresolved feasibility gates and required empirical tests

No gate below is marked passed by static inspection. **U** means the implementation must supply the stated evidence before claiming exact replay/compaction for that scope.

| Gate | Why static evidence is insufficient / known hazard | Required acceptance test |
|---|---|---|
| **U1 — raw byte identity and coordinate fixtures** | Public raw emission follows parsing; equipment parsing mutates continuation bits in the input (`minecraft-protocol@1.68.0:src/datatypes/minecraft.js:L152-L169`). Map/unload coordinate order changes at 1.20.2 (§C). | Capture pre-parse and post-parse Buffers for every schema family, including negative X/Z/Y, multi-byte entity IDs, empty/light-only columns, bundled chunks, and equipment with multiple slots. Assert map `(x,z)`, pre-1.20.2 unload `(x,z)`, later unload `(z,x)`, VarInt light coordinates, block position, multi-block section, count-prefixed `chunk_biomes(z,x)`, and entity ID against NMP parsed values. Verify original bytes are retained or deliberately reserialized. |
| **U2 — multi-block record/schema boundaries** | 1.18 declares records `varlong`, 1.19+ `varint`; NMP's current `varlong` aliases its VarInt functions (`minecraft-protocol@1.68.0:src/datatypes/minecraft.js:L20-L29`). Schema correctness on real 26.1 traffic cannot be inferred from the alias. | Decode captured multi-block packets on 1.18.2, 1.19, 1.20.2, 1.21.11, and 26.1; compare every record and the next-packet boundary. Include high block-state IDs and negative section coordinates. |
| **U3 — configuration/registry hydration** | Core ignores tags and most registry types; known-pack response is empty; virtual clients may miss early listeners (`prismarine-registry@1.12.0:lib/pc/index.js:L9-L78`; `minecraft-protocol@1.68.0:src/client/play.js:L49-L86`). | On vanilla and modded/custom-registry servers at 1.20.2, 1.20.4, 1.20.6, 1.21.1, 1.21.11, and 26.1, record actual packet order; inject after capture and compare dimensions/biomes/chat types/entities/items/tags against the live reference. Repeat reconfiguration with different registry contents. |
| **U4 — initial spawn and physics race** | Login alone does not emit core spawn; positive health does. Position enables movement and writes replies (`mineflayer@4.39.0:lib/plugins/health.js:L13-L40`; `mineflayer@4.39.0:lib/plugins/physics.js:L373-L454`). | With artificially slow disk, fake timers, and arriving live deltas (including death→respawn→position), assert no historical or delayed-timer outbound packet and no `physicsTick` before `hydrated(b)`, exactly one expected spawn for alive replay, none for dead replay, valid current chunk/pose/velocity before release (including relative `player_rotation` and position velocity flags), and one application of every tail seq. |
| **U5 — entity compact-all correctness** | Metadata/equipment/attributes are patches; movement has old relative, new sync, new teleport, and minecart forms. Core's new teleport angle handling needs validation (§D). | For each schema generation compare a reference bot fed the original journal against compact replay: entity IDs/types/UUIDs, final position/velocity/yaw/pitch/head pose, every metadata key/item component, all equipment slots, attributes/modifiers, effects, passengers, player-info actions, and ID-reuse. Include players-only as a separate mode and require raw fallback on any mismatch. |
| **U6 — inventory stateId/cursor/click handoff** | Outbound predictions are not authority; latest clicks may contain hashes. `set_cursor_item` has no core listener, and source's set-player-inventory comment disagrees with the schema cutoff (§E). | Exercise early/late window items, early villager sync, rejected/stale clicks, forced `stateId:-1` sync, trailing client-close packets, window-ID reuse, cursor-only changes (both `set_cursor_item` and `set_slot.windowId=-1`), set-player-inventory on 1.21.3/1.21.4, 26.1 hashed clicks, and inbound/outbound held-slot races. Compare slots, cursor, global stateId, current/last-closed window, next outbound click, and the next use-item sequence (last recorded N must produce N+1, not a reset to 1). |
| **U7 — scoreboard/title/specialized UI behavior** | Latest score packets lack `action` while core requires it; titles expire in real time; furnace/enchant/villager listeners attach only through helpers. | On 1.20.4, 1.20.6, 1.21.11, and 26.1 compare raw replay versus a normalized adapter for scores/reset_score. Measure title remaining-time behavior. Open each specialized window through its real helper and verify readiness/properties/trades; otherwise mark those specialized models unsupported rather than hydrated. |
| **U8 — respawn/copyMetadata semantics** | 1.20.5+ schema uses numeric u8 while core checks strict boolean true (§F). | Test death respawn, same-world copyMetadata=0/1, dimension change, and proxy reconfiguration on 1.20.6, 1.21.4, 1.21.11, and 26.1. Compare retained columns/entities/inventory with a vanilla/reference Mineflayer client and document actual core behavior before choosing reset policy. |
| **U9 — Hypixel/Velocity/Bungee transfers** | Transfer can be configuration re-entry, a new TCP handshake, or opaque proxy/plugin behavior; NMP's ordinary handshake is not transfer-aware. | For each target deployment capture start_configuration→finish→login, transfer→end→new handshake intent, cookies/settings/resource packs, and any Bungee plugin-channel handoff. Assert no cross-server registry/chunk/entity/window leakage. Server-specific success must not be generalized to all proxies. |
| **U10 — local prediction and application transients** | Digging writes optimistic air; placement/fishing/book/creative operations have promises/timers/local overlays not represented by S→C state. | Snapshot during each operation and during chunk batches/firework metadata. Either restore promise/intent plus batch/firework counters without retransmitting or re-randomizing them and reconcile the next server update, or explicitly cancel it and set `applicationTransients=false`. Compare both authoritative server state and reference bot's predicted state. |
| **U11 — bounded/durable storage** | No compression ratio, memory saving, crash recovery, or backend performance is established by source review. | Fault-inject full LRU, tail overflow, truncated/corrupt blob, process kill before/after manifest commit, and restart under slow disk. Publish measured bytes/latency only from those tests; exact replay must abort rather than silently use a partial column/entity/window. |
| **U12 — arbitrary channels and future schemas** | `custom_payload` has only channel + opaque bytes; plugin/mod persistence is unknowable without a separate contract. Unknown fields cannot be compacted safely. | Register per-channel/version tests for every supported proxy/mod. Unknown mandatory channels/packets force raw journal mode and `keyedServerState=false` if omitted. Re-run the full mapper/schema audit on every minecraft-data upgrade; never assume latest layout from an older constant. |
| **U13 — signed-chat continuation** | NMP's verification depends on current time and persistent chain/acknowledgement state; old replay can expire messages or emit duplicate acknowledgements (`minecraft-protocol@1.68.0:src/client/chat.js:L195-L232`). | On 1.19.2, 1.19.3, 1.20.6, 1.21.5, and 26.1, restore chat state and send a new command/message. Assert preserved session index/last-signature/last-seen checksum, no historical ACK, correct report history, no duplicate preview response, and no new message signed with an old index. Test both with the original auth context and with signing deliberately unavailable. |

**Feasibility conclusion.** **V:** the installed schemas and plugin handlers provide enough information to build a raw, ordered, reset-aware recorder and to identify every core mutation point. **I:** deterministic current-state hydration is implementable with the storage/order/gating above, and bounded entity/chunk compaction is implementable only behind schema-tested raw fallbacks. **U:** exact live-server handoff, compact-all equivalence, proxy transfer behavior, specialized-window/UI equivalence, signed-chat continuation, and any performance benefit remain unproven until U1–U13 pass on the intended versions and deployments.

