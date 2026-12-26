# NMP inbound pipeline, idle protocol compliance, and zero-parse feasibility

**Audit basis.** Installed `minecraft-protocol@1.68.0` (NMP), `minecraft-data@3.119.0`, `protodef@1.19.0`, and `mineflayer@4.39.0`; source inspection date 2026-12-14. **Status convention:** **V** = directly verified in the cited installed source/schema or an executable inspection of it; **I** = design inference from verified mechanics; **U** = unresolved without a live server/vanilla trace. No throughput or heap measurement is claimed.

## 1. Exact clientbound NMP pipeline

### 1.1 Transport to public events

**V — pipeline and ordering.** `Client` owns all stages; `createClient` selects `DefaultClientImpl` unless `options.Client` is supplied, constructs it once, then installs protocol/keepalive/encryption/play/compression/channel plugins (`minecraft-protocol@1.68.0:src/createClient.js:L21-L37,L68-L77`). The clientbound route is:

```text
TCP socket bytes
  │ socket.pipe(splitter)                         before encryption
  │ socket.pipe(decipher).pipe(splitter)          after setEncryption
  ▼
[optional AES-128-CFB8 decipher; key = IV = sharedSecret]
  ▼
[Splitter: buffer TCP fragments; consume outer VarInt frame length]
  │ one frame body: compression envelope, or packet bytes if compression off
  ▼
[optional Decompressor: read inner VarInt uncompressed length]
  │ value 0 → strip that VarInt, no inflate
  │ nonzero → zlib.unzipSync(payload, {finishFlush: 2})
  ▼
[FullPacketParser + compiled ProtoDef, type `packet`]
  │ parse leading VarInt packet ID through mapper, then switch on mapped name
  │ recursively parse the *entire* selected params schema
  ▼
Client deserializer `data` listener: metadata.name/state; bundle queue/reorder
  ├─ `packet`       (params, metadata, parsed.buffer, parsed.fullBuffer)
  ├─ `<name>`       (params, metadata)
  ├─ `raw.<name>`   (parsed.buffer, metadata)
  └─ `raw`          (parsed.buffer, metadata)
```

Evidence for wiring: socket/splitter/framer at `minecraft-protocol@1.68.0:src/client.js:L157-L193`; encryption rewire and algorithm selection at `minecraft-protocol@1.68.0:src/client.js:L212-L222` and `minecraft-protocol@1.68.0:src/transforms/encryption.js:L5-L17`; compression insertion at `minecraft-protocol@1.68.0:src/client.js:L224-L237`; state rewiring at `minecraft-protocol@1.68.0:src/client.js:L119-L146`. Splitter concatenation, outer VarInt consumption, and body slicing are at `minecraft-protocol@1.68.0:src/transforms/framing.js:L27-L35,L48-L72`. Inner compression behavior, including synchronous inflate and its warning-only length mismatch, is at `minecraft-protocol@1.68.0:src/transforms/compression.js:L43-L74`. Consequently the deserializer input and `fullBuffer` are decrypted, decompressed **packet-ID + params bytes**, with both outer frame length and compression data-length envelope removed; they are not raw TCP frames.

**V — deserializer is whole-packet, not incremental.** `createDeserializer` constructs `new FullPacketParser(createProtocol(...), 'packet', noErrorLogging)` with `compiled=true` by default (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L14-L16,L29-L36,L51-L53`). `FullPacketParser._transform` calls `parsePacketBuffer(chunk)` before pushing an object; a partial-read error drops that input attempt and other errors go to the stream callback (`protodef@1.19.0:src/serializer.js:L59-L90`). The compiled parse calls the generated reader, then returns `{data, metadata:{size}, buffer:buffer.slice(0,size), fullBuffer:buffer}` (`protodef@1.19.0:src/compiler.js:L110-L121`). `raw` is therefore not a pre-parse network tap: `parsed.buffer` is a slice made **after** ProtoDef returned, and all four public packet/raw emissions happen in `emitPacket` after the deserializer `data` event (`minecraft-protocol@1.68.0:src/client.js:L82-L90`).

**V — event order and bundle exception.** For ordinary packets, emission order is exactly `packet` → named event → `raw.<name>` → `raw`; there is no trailing-Buffer argument on the named event (`minecraft-protocol@1.68.0:src/client.js:L83-L88`). Bundle handling occurs after complete deserialization. On a start delimiter it queues the delimiter; subsequent fully parsed packets are queued; the end delimiter first flushes queued packets, then emits the end delimiter. If the queue exceeds 32 entries it flushes and permanently sets `_hasBundlePacket=false` for that client (`minecraft-protocol@1.68.0:src/client.js:L82-L115`). Thus listeners can observe delayed bundle members and >32-packet overflow changes later ordering; bundling does not avoid parsing.

### 1.2 Are heavy packets always deserialized before public emission?

| Packet | Before `packet`/named/`raw.*` emission? | Consequence | Evidence |
|---|---|---|---|
| `map_chunk` | **Yes, V** | Chunk columns, heightmaps/NBT, block entities and nested buffers are read by compiled `packet_map_chunk`; no lazy public form. | Whole-parser path above; 1.20.2 play.toClient ID/switch selection at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L5463-L5477,L5620-L5628`; other versions in §2.3. |
| `update_light` | **Yes, V** | All masks and light arrays are parsed before even `raw.update_light` fires. | Same whole-parser path. |
| `bundle_delimiter` | **Yes, V** | Its params are `void`, so cheap; it may be queued, but still traverses FullPacketParser and bundle logic. | `minecraft-protocol@1.68.0:src/client.js:L98-L115`; versioned play mapper in §2. |
| `entity_metadata` | **Yes, V** | Metadata loop/value variants are parsed before any public raw/named event. | Same whole-parser path. |

There is no special-case bypass for those names in `Client`, `createDeserializer`, or `FullPacketParser`; the only name special case in the inbound listener is `bundle_delimiter` **after** parsing (`minecraft-protocol@1.68.0:src/client.js:L89-L115`). Parse errors can prevent emission, but that is failure, not a raw delivery mode (`protodef@1.19.0:src/serializer.js:L71-L90`).

### 1.3 Options that do **not** provide selective parsing

| API/option | Verified behavior | Zero-parse relevance |
|---|---|---|
| `client.packetsToParse` | Initialized to `{}` and passed by `Client.setSerializer` (`minecraft-protocol@1.68.0:src/client.js:L17-L24,L43-L53`), but `createDeserializer` destructures no such argument and never forwards it (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L51-L53`). **V: dead plumbing in this installed implementation.** Mutating it cannot suppress a packet. The signature mentioning it in the old API document is not implementation evidence. | None. |
| `skipValidation` | Read only as Mojang-session validation control; when true, supplied session is trusted instead of calling Yggdrasil validate (`minecraft-protocol@1.68.0:src/client/mojangAuth.js:L25-L29,L145-L168`). **V: unrelated to ProtoDef validation or packet selection.** | None. |
| `customPackets` | Deep-merges caller data into `mcData.protocol` before compiler protocol generation (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L14-L35`). It can replace schemas, but is global to every serializer/deserializer created with that client and still constructs a full parser. | Potential coarse schema erasure (§1.5), not an event-level switch. |
| `setSerializer(state)` | Despite its name, creates **both** serializer and deserializer and replaces their listeners/pipes on each state (`minecraft-protocol@1.68.0:src/client.js:L43-L55,L119-L146`). There is no public `setDeserializer` method in `src/client.js`. | Subclass/wrapper point, but not a supported selective-parse option. |
| exported `createDeserializer` | Returns an ordinary full parser over selected state/direction; accepts `compiled` internally although typings/docs may omit it (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L47-L58`). | Useful to build a parallel parser, not to make NMP skip selected names. |
| `raw`, `raw.<name>` | Carry the post-parse `parsed.buffer`; emitted after `packet` and named event (`minecraft-protocol@1.68.0:src/client.js:L83-L88`). | Too late to save CPU/allocation. |

### 1.4 Pre-ProtoDef interception point

**V — no dedicated public decrypted+decompressed packet-hook API exists.** All official packet/raw events are downstream of ProtoDef. However, the actual stream edge is inspectable and composable in JavaScript:

* compression off: `client.splitter -> client.deserializer`;
* compression on: `client.splitter -> client.decompressor -> client.deserializer` (`minecraft-protocol@1.68.0:src/client.js:L123-L144,L224-L234`).

**I — minimal composition for observation only:** insert a pass-through `Transform` on the current input edge (`splitter` before compression is enabled; `decompressor` afterward), preserving object/byte semantics, then re-pipe into the existing deserializer. Reapply after every `state` transition because the state setter unpipes/repipes the deserializer. For compression handoff, install before `setCompressionThreshold` or explicitly move the splitter pipe. A `decompressor.on('data')` listener is only an observation tap, does not replace downstream parsing, and changes stream flowing behavior; it is not zero-parse. The `globalThis.debugNMP` logging branch itself demonstrates such a data listener but is not a packet API (`minecraft-protocol@1.68.0:src/client.js:L137-L143`).

**I — minimal real zero-parse composition:** replace the downstream `client.deserializer` with a byte Transform/router at that same edge. It must (a) read only the leading packet-ID VarInt, (b) route control packets to a schema parser, and (c) pass heavy packet Buffers to a raw consumer without calling the stock deserializer. Preserve the original stream only for packets intentionally sent to it. A `Client` subclass supplied as `options.Client` is the cleanest construction seam (`minecraft-protocol@1.68.0:src/createClient.js:L35-L37`), but `setSerializer`, `setEncryption`, `setCompressionThreshold`, and state rewiring must remain consistent. This is composition against implementation properties, not a semver-guaranteed NMP hook.

**I — smallest maintainable NMP patch:** add a deserializer-factory/selective-parser option consumed in `setSerializer`, or emit a documented `packetBuffer` event at the decompressed edge with a way to mark the buffer consumed. An event without consumption cannot prevent the subsequent FullPacketParser call. A simple `raw` listener, `packetsToParse`, or `skipValidation` patch elsewhere cannot meet the requirement.

### 1.5 Leading VarInt lookup and selective control parsing

**V — packet-ID mechanics.** For each state/direction, `types.packet` is a container whose `name` field is `mapper(varint)` and whose `params` field is `switch(compareTo:'name')`; `createProtocol` compiles exactly `[state,direction]` (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L29-L35`). For example, installed play.toClient data maps `0x25 → map_chunk`, `0x28 → update_light`, `0x00 → bundle_delimiter`, and `0x54 → entity_metadata` for 1.20.2; §2 gives the version matrix and exact schema citations. The ID begins at offset 0 **after** decompression/uncompressed-envelope stripping; it is not at offset 0 of a compressed TCP frame.

**I — safe router design.** Maintain a per-state, per-direction table copied from the same loaded `mcData.protocol[state].toClient.types.packet[1][0].type[1].mappings`, not hard-coded IDs. Read a partial-read-aware unsigned VarInt (reject >5-byte/malformed IDs), retain `idBytes` so control parsers see the original complete packet, and use `payload = buffer.slice(idSize)` only for explicit per-name parsers. Update tables on LOGIN/CONFIGURATION/PLAY transitions. For control names, either (1) forward the original Buffer to the stock state deserializer, or (2) invoke compiled `packet_<name>` on the payload and construct equivalent metadata/events. For heavy names, retain and deliver the original decrypted/decompressed Buffer; do not create params, NBT, arrays, or a second full concatenated copy.

| Router input/action | Control packet (keepalive, sync, config) | Heavy unneeded packet |
|---|---|---|
| Original post-compression Buffer | Parse ID + required params; enforce full consumption/size checks | Parse ID only |
| Public named params | Yes, needed by NMP/Mineflayer automatic handlers | No; expose `{name,id,buffer,metadata}` through a separate raw-router API |
| Original stock `packet` event | Can be preserved by forwarding to stock deserializer | Cannot be preserved with normal params without parsing; do not fake it |
| Original stock `raw` event | Available after parse | **Not** emitted by stock Client if deserializer is bypassed; router must emit its own pre-parse raw event |
| State/bundle semantics | Must reproduce state-specific writes and NMP bundle queue if compatibility is required | A bundle does not change framing; each member still has its own packet ID |

**I — coarse alternative, not true zero-parse:** `customPackets` can replace a heavy `packet_<name>` schema with a raw-buffer type, but the stock mapper and FullPacketParser still run and public event shape changes. Moreover the protocol cache key omits `customPackets` (§4), so differing schema overrides across clients can reuse the first compiled protocol. The explicit router is safer and provides genuinely untouched heavy Buffers.

**U — compatibility boundary:** bypassing `map_chunk`, `update_light`, or `entity_metadata` necessarily starves Mineflayer world/entity plugins that listen to their parsed events. Whether a particular server tolerates a client that sends no world-derived actions is server/anticheat-specific and cannot be proved from NMP source.

## 2. Versioned state machine and packet evidence

### 2.1 Protocol numbers, schema aliases, and cutoffs

**V — target protocol versions.** `minecraft-data` records 764/765/767/769/774/775 respectively for 1.20.2/1.20.4/1.21.1/1.21.4/1.21.11/26.1 (`minecraft-data@3.119.0:minecraft-data/data/pc/common/protocolVersions.json:L1699-L1705,L1571-L1577,L1259-L1265,L1043-L1049,L507-L513,L363-L369`). The 1.20.4 loader deliberately uses `pc/1.20.3/protocol.json`, not a nonexistent 1.20.4 schema (`minecraft-data@3.119.0:minecraft-data/data/dataPaths.json:L1372-L1397`). References below therefore say **1.20.4[schema 1.20.3]**.

| Feature/wire name | First applicable release in installed data | Boundary evidence and scope |
|---|---:|---|
| CONFIGURATION after login and re-entry from PLAY | **1.20.2** | Feature is explicitly `1.20.2..latest` (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L579-L586`). All six targets have it. |
| `bundle_delimiter` | 1.19.4; present in all targets | Feature range at `minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L571-L577`; NMP initializes `_hasBundlePacket` from it (`minecraft-protocol@1.68.0:src/client.js:L33-L37`). |
| `chunk_batch_start` / `chunk_batch_finished` → `chunk_batch_received` | **1.20.2** | 1.20.2 play mappings contain start/finished and serverbound received (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L5475-L5476,L6806-L6807`); the preceding 1.20 schema's corresponding mapper has no batch entries (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20/protocol.json:L5209-L5230,L6519-L6535`). |
| `add_resource_pack` replacing target-era `resource_pack_send`; UUID responses | **1.20.3** (therefore 1.20.4) | 1.20.2 still maps `resource_pack_send` in both CONFIGURATION and PLAY (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1879-L1880,L5529-L5530`); 1.20.3 maps `add_resource_pack` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L2004-L2005,L5801-L5802`). |
| `transfer`, `cookie_request`/`cookie_response`, `store_cookie`, `select_known_packs`; shared `packet_common_*` schemas | **1.20.5** | 1.20.5 CONFIGURATION maps cookie request `0x00`, transfer `0x0b`, known packs `0x0e`, and PLAY maps transfer/cookie request (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L3358-L3373,L7179-L7180,L7272-L7273`). These entries are absent from 1.20.3's configuration mapper (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L1997-L2010`). Protocol 766 identifies 1.20.5 (`minecraft-data@3.119.0:minecraft-data/data/pc/common/protocolVersions.json:L1387-L1393`). NMP's tested whitelist omits 1.20.5 but includes 1.20.6; this is a schema cutoff, not a new support claim. |
| serverbound **`tick_end`** (vanilla documentation calls it Client Tick End), `particleStatus` in Client Information, expanded position/velocity form | **1.21.2** | Feature explicitly says every-tick `tick_end`, range `1.21.2..latest` (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L994-L1000`). 1.21.2 and 1.21.3 share protocol 768 (`minecraft-data@3.119.0:minecraft-data/data/pc/common/protocolVersions.json:L1123-L1137`); installed 1.21.3 schema maps `tick_end=0x0b` and defines it (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L8344-L8347,L9263-L9266`), and carries the expanded position/flags form (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L6213-L6274`). 1.21.1 has no such entry between its chunk batch and settings mappings (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L8708-L8722`). NMP's whitelist omits 1.21.2 but includes 1.21.3; this is a schema cutoff, not a new support claim. |
| serverbound `player_loaded` | **1.21.4** | Feature is explicitly `1.21.4..latest` (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L1002-L1008`); mapping at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L9353-L9354`. |
| `code_of_conduct` → `accept_code_of_conduct` | **1.21.9** | Present in 1.21.9 CONFIGURATION at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.9/protocol.json:L5264-L5265,L5377-L5378`; absent from 1.21.8's corresponding mapper (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.8/protocol.json:L4205-L4225,L4318-L4338`). |
| container-click `transaction` | **Removed before all targets; last through 1.16.5** | Feature range ends at 1.16.5 (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L1218-L1225`). The 1.16.2 schema used by 1.16.5 (`minecraft-data@3.119.0:minecraft-data/data/dataPaths.json:L987-L1002`) has clientbound `0x11` and serverbound `0x07` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.16.2/protocol.json:L4373-L4374,L5452-L5453`); 1.17.1 has no transaction mappings. It is **not** an idle response obligation in any requested target. |

**V — naming disambiguation.** No installed target schema contains tokens `acknowledge_configuration`, `client_tick_end`, or `common_ping`. NMP calls those concepts `configuration_acknowledged`, `tick_end`, and `ping` (configuration/play, as distinct from status ping). Newer `packet_common_*` is a schema-sharing convention, not an emitted `common_ping` event. Do not register listeners solely under the documentation/newer-token spellings. This conclusion is from direct mapper inspection; positive target mappings are exhaustively cited below. For the later naming boundary, the stable 26.3 protocol revision uses `client_tick_end` (https://minecraft.wiki/w/Java_Edition_protocol/Packets?oldid=3941067#Client_Tick_End, accessed 2026-12-14), whereas installed 26.1 data uses `tick_end`; no 26.3 support or identical server behavior is inferred.

### 2.2 State transitions actually implemented by NMP

```text
TCP connect
  │ C→S set_protocol(nextState=2), local HANDSHAKING→LOGIN
  │ C→S login_start
  ▼
LOGIN ── S→C success ──► C→S login_acknowledged (still LOGIN serializer)
                           │ local LOGIN→CONFIGURATION
                           │ C→S settings / Client Information
                           ▼
                     CONFIGURATION
                       │  S→C select_known_packs → C→S same name, packs:[]
                       │  S→C code_of_conduct (1.21.9+) → C→S accept_code_of_conduct
                       │  S→C finish_configuration
                       │       C→S finish_configuration ACK (still CONFIGURATION)
                       │       local CONFIGURATION→PLAY
                       ▼
                     PLAY ── S→C start_configuration ──► C→S configuration_acknowledged
                                                           (still PLAY serializer)
                                                           │ local PLAY→CONFIGURATION
                                                           │ C→S settings again
                                                           └──────► CONFIGURATION …→PLAY

S→C transfer (CONFIGURATION or PLAY, 1.20.5+) ──► close + fresh TCP + HANDSHAKING
                                                  (vanilla intent 3, not NMP default 2)
```

**V — exact NMP sequencing.** Initial handshake always writes `nextState:2`, switches to LOGIN, then sends `login_start` (`minecraft-protocol@1.68.0:src/client/setProtocol.js:L15-L41`). On `success`, NMP writes `login_acknowledged`, enters configuration, and registers re-entry on `start_configuration`; on PLAY re-entry it writes `configuration_acknowledged` **before** changing state. It sends `settings` on every entry, answers known packs with an empty list, auto-accepts the code of conduct, and on finish writes the ack before setting PLAY (`minecraft-protocol@1.68.0:src/client/play.js:L32-L47,L49-L86`). State replacement/re-piping is synchronous in the setter and emits `state(new,old)` only after the new pipes exist (`minecraft-protocol@1.68.0:src/client.js:L119-L146`). Mineflayer separately stops physics on re-entry (`mineflayer@4.39.0:lib/plugins/physics.js:L485-L498`). The three acknowledgement payloads (`login_acknowledged`, `finish_configuration`, `configuration_acknowledged`) are empty containers in every target: `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1699-L1703,L1962-L1966,L6776-L6780`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L1807-L1811,L2088-L2092,L7066-L7070`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L3339-L3343,L3588-L3592,L7835-L7839`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L3564-L3568,L3813-L3817,L8393-L8397`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L5281-L5285,L5558-L5562,L10495-L10499`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5444-L5448,L5721-L5725,L10760-L10764`.

**V — transfer is not that state loop.** `transfer` asks for a *new connection*, not PLAY→CONFIGURATION on the existing socket. NMP core has no automatic `transfer` listener. Its example closes, waits for `end`, waits 500 ms, and reconnects (`minecraft-protocol@1.68.0:examples/client_transfer/client_transfer.js:L22-L39`), but ordinary `setProtocol` still hardcodes intent 2. Vanilla transfer semantics require closing/reconnecting with handshake intent 3 and preserving cookies; stable protocol revision 3488593, Handshake and Transfer sections, https://minecraft.wiki/w/Java_Edition_protocol/Packets?oldid=3488593 (accessed 2026-12-14). **I:** a Tier0 transfer implementation must override/parameterize that intent rather than merely copying the example; whether a server rejects intent 2 is server-specific.

### 2.3 Router-oriented ID matrices (all IDs hexadecimal)

These are **V** lookups, not recommended hard-coded constants. `C`=CONFIGURATION, `P`=PLAY, `L`=LOGIN; direction is explicit. A dash means no mapping. `RP` is `resource_pack_send` in 1.20.2 and `add_resource_pack` thereafter.

**Evidence anchors for this subsection:**

* **E20.2:** `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1876-L1880,L2003-L2008,L5463-L5565,L6799-L6839`.
* **E20.4:** `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L2000-L2005,L2133-L2139,L5733-L5837,L7106-L7147`.
* **E21.1:** `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L3259-L3259,L3357-L3357,L3520-L3534,L3633-L3640,L7346-L7462,L8708-L8752`.
* **E21.4:** `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L3484-L3484,L3582-L3582,L3745-L3757,L3858-L3865,L7873-L7996,L9311-L9359`.
* **E21.11:** `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L5201-L5201,L5299-L5299,L5480-L5492,L5603-L5610,L9931-L10059,L11502-L11551`.
* **E26.1:** `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5364-L5364,L5462-L5462,L5643-L5655,L5766-L5773,L10182-L10312,L11778-L11828`.

| S→C packet | 1.20.2 | 1.20.4 | 1.21.1 | 1.21.4 | 1.21.11 | 26.1 |
|---|---:|---:|---:|---:|---:|---:|
| `bundle_delimiter` P | 00 | 00 | 00 | 00 | 00 | 00 |
| `keep_alive` C / P | 03 / 24 | 03 / 24 | 04 / 26 | 04 / 27 | 04 / 2b | 04 / 2c |
| `ping` C / P | 04 / 33 | 04 / 33 | 05 / 35 | 05 / 37 | 05 / 3b | 05 / 3d |
| `position` P | 3e | 3e | 40 | 42 | 46 | 48 |
| `chunk_batch_start` / `chunk_batch_finished` P | 0d / 0c | 0d / 0c | 0d / 0c | 0d / 0c | 0c / 0b | 0c / 0b |
| `start_configuration` P | 65 | 67 | 69 | 70 | 74 | 76 |
| `transfer` C / P | — | — | 0b / 73 | 0b / 7a | 0b / 7f | 0b / 81 |
| `cookie_request` L / C / P | — | — | 05 / 00 / 16 | 05 / 00 / 16 | 05 / 00 / 15 | 05 / 00 / 15 |
| RP C / P | 06 / 42 | 07 / 44 | 09 / 46 | 09 / 4b | 09 / 4f | 09 / 51 |
| `map_chunk` P | 25 | 25 | 27 | 28 | 2c | 2d |
| `update_light` P | 28 | 28 | 2a | 2b | 2f | 30 |
| `entity_metadata` P | 54 | 56 | 58 | 5d | 61 | 63 |

| C→S packet | 1.20.2 | 1.20.4 | 1.21.1 | 1.21.4 | 1.21.11 | 26.1 |
|---|---:|---:|---:|---:|---:|---:|
| `teleport_confirm` P | 00 | 00 | 00 | 00 | 00 | 00 |
| `keep_alive` C / P | 03 / 14 | 03 / 15 | 04 / 18 | 04 / 1a | 04 / 1b | 04 / 1c |
| `pong` C / P | 04 / 23 | 04 / 24 | 05 / 27 | 05 / 2b | 05 / 2c | 05 / 2d |
| `chunk_batch_received` P | 07 | 07 | 08 | 09 | 0a | 0b |
| `tick_end` P | — | — | — | 0b | 0c | 0d |
| `configuration_acknowledged` P | 0b | 0b | 0c | 0e | 0f | 10 |
| `settings` C / P | 00 / 09 | 00 / 09 | 00 / 0a | 00 / 0c | 00 / 0d | 00 / 0e |
| `cookie_response` L / C / P | — | — | 04 / 01 / 11 | 04 / 01 / 13 | 04 / 01 / 14 | 04 / 01 / 15 |
| `resource_pack_receive` C / P | 05 / 27 | 05 / 28 | 06 / 2b | 06 / 2f | 06 / 30 | 06 / 31 |
| `player_loaded` P | — | — | — | 2a | 2b | 2c |

All matrix entries are covered by E20.2–E26.1 above. Login/configuration transition IDs not tabulated: `login_acknowledged` L=`03` in all six (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1716-L1716`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L1824-L1824`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L3356-L3356`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L3581-L3581`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L5298-L5298`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L5461-L5461`); `finish_configuration` C=`02` in 1.20.2/1.20.4 and `03` in the other four (E20.2–E26.1 and `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L3517-L3540,L3630-L3658`). `select_known_packs` C=`0e` clientbound and `07` serverbound from 1.20.5 onward (1.20.5 boundary citation above).

## 3. Idle-client response compliance

### 3.1 NMP versus Mineflayer versus a minimal Tier0

Legend: **N** = automatic in bare NMP `createClient`; **M** = automatic only with Mineflayer 4.39's default plugins; **T** = neither stock stack supplies it, so Tier0 must; **M/T** = Mineflayer handles only the stated phase/condition, Tier0 must complete the policy; **—** = packet absent. Every **N/M/T** label is **V** from the cited listeners; the Tier0 action is **I** unless it merely restates that verified listener. “Automatic” describes bytes sent, not proof that a live server accepts every semantic choice.

| Trigger / required response | 1.20.2 | 1.20.4 | 1.21.1 | 1.21.4 | 1.21.11 | 26.1 | Tier0 minimum |
|---|---|---|---|---|---|---|---|
| `success` → `login_acknowledged`, enter C; `start_configuration` → `configuration_acknowledged`, re-enter C | N | N | N | N | N | N | Keep NMP's write-before-state-switch order; no heavy params. |
| `finish_configuration` → serverbound `finish_configuration`, enter P | N | N | N | N | N | N | Parse empty packet, ack before PLAY serializer. Registry validation is a separate semantic gap (§3.6). |
| C and P `keep_alive` → same state/name and same `keepAliveId` | N* | N* | N* | N* | N* | N* | Preserve signed 64-bit value exactly. `*N` only with default `keepAlive:true`. |
| C and P common `ping` → `pong(id)` | M | M | M | M | M | M | Parse `i32 id`; respond in the same state. NMP alone does not. |
| P `position` → `teleport_confirm` then position+rotation echo | M | M | M | M | M | M | Parse teleport ID/coordinates/flags; apply relatives and echo resolved x/y/z/yaw/pitch plus movement flags. |
| P chunk batch start/finished → `chunk_batch_received` | M | M | M | M | M | M | Time batch and send finite `f32 chunksPerTick`; chunk payload parsing is not needed for this response. |
| P every client tick → `tick_end` | — | — | — | **T** | **T** | **T** | 1.21.2+ vanilla cadence: once per client tick, after that tick's movement packet; no stock 4.39 handler. |
| L/C/P `cookie_request` → `cookie_response` | — | — | T | T | T | T | Return request `cookie` as response `key`, with stored `value` or null; retain `store_cookie` entries across transfer. |
| C `select_known_packs` → same name | — | — | N | N | N | N | NMP sends `packs:[]`; parse list only if returning an actual known subset. |
| C/P resource-pack request → `resource_pack_receive` | M/T | M/T | M/T | M/T | M/T | M/T | Mineflayer auto-accepts only in C; in P application must call accept/deny. Tier0 needs an explicit policy in both states. |
| C Client Information (`settings`) on each entry | N | N | N | N | N | N | Send valid fields immediately after entering C; do not wait for PLAY login. |
| P Client Information after play `login` | M | M | M | M | M | M | Needed for Mineflayer parity/settings changes; not a response to an inbound request. |
| `player_loaded` after terrain/respawn readiness | — | — | — | M | M | M | Bare NMP does not; Mineflayer sends on first positive `update_health` and on positive health after respawn. |
| C `code_of_conduct` → `accept_code_of_conduct` | — | — | — | — | N | N | NMP auto-accepts; account for it if configuration must finish. |
| L `login_plugin_request` → `login_plugin_response` | N | N | N | N | N | N | NMP responds “not understood” with matching message ID and absent data. |
| S→C `transfer` → close/reconnect | — | — | T | T | T | T | New HANDSHAKING with intent 3; carry cookies/auth/session deliberately. Not an in-place state transition. |
| old container `transaction` | — | — | — | — | — | — | No target-version idle response; removed in 1.17. |

Sources for NMP rows: configuration/login/known-packs/settings/finish/code-of-conduct at `minecraft-protocol@1.68.0:src/client/play.js:L32-L86`; keepalive at `minecraft-protocol@1.68.0:src/client/keepalive.js:L3-L24`; login plugin response at `minecraft-protocol@1.68.0:src/client/pluginChannels.js:L19-L22,L69-L73`. Sources for Mineflayer rows: ping at `mineflayer@4.39.0:lib/plugins/game.js:L142-L147`; position at `mineflayer@4.39.0:lib/plugins/physics.js:L373-L454`; batch at `mineflayer@4.39.0:lib/plugins/blocks.js:L277-L300`; resource packs at `mineflayer@4.39.0:lib/plugins/resource_pack.js:L17-L27,L43-L99`; play settings at `mineflayer@4.39.0:lib/plugins/settings.js:L55-L66,L69-L97`; player-loaded at `mineflayer@4.39.0:lib/plugins/health.js:L6-L22,L24-L39`.

### 3.2 Keepalive, common ping, transaction: exact payload/state rules

**V — both keepalive states share one NMP listener but not one wire ID.** The plugin subscribes to the named `keep_alive` event independently of state and calls `client.write('keep_alive',{keepAliveId:packet.keepAliveId})`; the active state's serializer selects C or P (`minecraft-protocol@1.68.0:src/client/keepalive.js:L9-L24`). All target schemas use `i64 keepAliveId` in both states; representative definitions and both sets of mappings are at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1770-L1778,L1966-L1974,L3029-L3037,L6293-L6301` and E20.2–E26.1. NMP also starts/resets a 30-second timeout only on received keepalives; setting `keepAlive:false` removes both response and timer (`minecraft-protocol@1.68.0:src/client/keepalive.js:L3-L20`). Tier0 must not accidentally respond with a PLAY ID while still in CONFIGURATION.

**V — common ping is not keepalive and not status ping.** CONFIGURATION and PLAY `ping` each carry signed `i32 id`; serverbound `pong` carries the same field (for example `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L3421-L3432,L5358-L5369,L3601-L3609,L8324-L8332`). Bare NMP has no client `ping` handler. Mineflayer's ungated named listener writes `pong({id:data.id})`, so the current state's mapper handles either phase (`mineflayer@4.39.0:lib/plugins/game.js:L142-L147`). There is no `common_ping` NMP event in these schemas.

**V — transaction is not a universal ping/idle response.** The legacy container-click transaction was feature-gated only through 1.16.5 (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L1218-L1225`). Mineflayer's transaction replies are inventory-click confirmation/rejection logic, not a keepalive substitute (`mineflayer@4.39.0:lib/plugins/inventory.js:L511-L549,L707-L716`). All requested versions lack that packet; do not send it.

### 3.3 Position synchronization, movement echo, tick end, and player-loaded

| Target schema | Clientbound `position` fields in wire order | Serverbound confirmation |
|---|---|---|
| 1.20.2, 1.20.4[1.20.3] | `x:f64,y:f64,z:f64,yaw:f32,pitch:f32,flags:i8,teleportId:varint` | `teleport_confirm{teleportId:varint}` |
| 1.21.1 | `x,y,z,yaw,pitch,flags:PositionUpdateRelatives(u8),teleportId` | same |
| 1.21.4, 1.21.11, 26.1 | **`teleportId` first**, then `x,y,z,dx,dy,dz,yaw,pitch,flags:PositionUpdateRelatives(u32)` | same; no position fields in `teleport_confirm` through installed 26.1 |

Direct schema evidence: 1.20.2 `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L4005-L4037,L5710-L5718`; 1.20.3 `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L4152-L4187,L5988-L5996`; 1.21.1 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L5718-L5750,L7615-L7623`; 1.21.4 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L6262-L6306,L8156-L8164`; 1.21.11 `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L8096-L8141,L10230-L10238`; 26.1 `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L8325-L8370,L10485-L10493`. `PositionUpdateRelatives` is `u8[x,y,z,yaw,pitch]` in 1.21.1 and `u32[x,y,z,yaw,pitch,dx,dy,dz,yawDelta]` in 1.21.4+ (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L5705-L5717`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L6245-L6261`).

**V — exact outgoing echo schema.** NMP/Mineflayer's `position_look` is Set Player Position and Rotation. Through 1.21.1 it is `{x:f64,y:f64,z:f64,yaw:f32,pitch:f32,onGround:bool}` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L6332-L6360`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L6610-L6638`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L8116-L8144`). Starting with protocol 768 (1.21.2/1.21.3), the final field becomes `flags:MovementFlags`, a `u8` bitflags object `{onGround,hasHorizontalCollision}` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L8621-L8630,L8652-L8680`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L8653-L8662,L8684-L8712`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L10767-L10776,L10798-L10826`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10992-L11001,L11023-L11051`). Tier0 must use the version's serverbound `position_look` mapper and set onGround false; vanilla's synchronize-position response also has horizontal collision false, as the stable protocol section below states.

**V — stock behavior and exact echo order.** Bare NMP does not respond to PLAY `position`. Mineflayer applies relative position/rotation, sets `onGround=false`, writes `teleport_confirm` using the received ID (feature exists for 1.9+), then normally calls `sendPacketPositionAndLook` with the resolved position/rotation (`mineflayer@4.39.0:lib/plugins/physics.js:L373-L424,L426-L454`; feature range at `minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L1170-L1176`). Its special respawn path can delay that forced echo by 1500 ms when the position arrives within 2000 ms of respawn (`mineflayer@4.39.0:lib/plugins/physics.js:L426-L446`). The stable 1.21.10 protocol revision explains why: the server ignores movement until matching Confirm Teleportation, and vanilla sends Set Player Position and Rotation after confirmation, with horizontal-collision/on-ground false (https://minecraft.wiki/w/Java_Edition_protocol/Packets?oldid=3384087#Synchronize_Player_Position, accessed 2026-12-14). Tier0 should preserve confirm→echo order and current movement-flag schema, not send only `teleport_confirm`.

**V — tick cutoff and installed gap.** `tick_end` is a zero-field serverbound PLAY packet (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L8376-L8380`; same name/shape in 1.21.11 and 26.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L10478-L10482` and `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L10743-L10747`). The documented feature starts at **1.21.2**, not 1.21.3/1.21.4 (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L994-L1000`). Bare NMP has no ticker, and installed Mineflayer's 50 ms loop only simulates/emits/updatePosition; it never writes `tick_end` (`mineflayer@4.39.0:lib/plugins/physics.js:L14-L23,L56-L91`).

**V — cadence and movement relation.** Upstream PR #4137 states vanilla sends it **every tick after that tick's movement packet**, including while terrain is unloaded, and that the server resets known movement on ticks without movement. The merged implementation writes it at the end of `tickPhysics` whenever state is PLAY and the entity position is finite, after any `updatePosition`, gated by `sendsClientTickEndPacket`. Stable merged commit: https://github.com/PrismarineJS/mineflayer/commit/f2b236a35facc0614e43578a26fd476564a1a1e5 (accessed 2026-12-14). That commit is on upstream master but is **not present** in the installed 4.39.0 file just cited; do not credit the installed package with the fix.

**I — Tier0 scheduling.** Use a 50 ms client-tick scheduler independent of chunk parsing. In each PLAY tick with a valid entity: emit any movement/teleport echo first, then exactly one `tick_end`; continue the cadence while chunks are deliberately unparsed, and suspend it outside PLAY (including reconfiguration). This mirrors the verified upstream fix rather than inventing a keepalive timer. **U:** no live-server kick is asserted for 1.21.2–26.1 merely from its absence. A newer 26.3 enforcement report is outside the requested targets and must not be retroactively treated as the 26.1 cutoff; it is tracked separately at https://github.com/PrismarineJS/mineflayer/issues/4189 (accessed 2026-12-14).

**V — `player_loaded` is a separate 1.21.4+ obligation.** It is a zero-field serverbound PLAY packet (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L8919-L8923`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L11031-L11035`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L11256-L11260`). It is not `tick_end`: the feature says it is sent after terrain loading or respawning (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L1002-L1008`). Mineflayer sends it when initial health becomes positive and when health becomes positive after death/respawn (`mineflayer@4.39.0:lib/plugins/health.js:L11-L22,L24-L39`). The 1.21.10 protocol revision documents a 60-tick fallback after Login/Respawn and interactions with player ticking (https://minecraft.wiki/w/Java_Edition_protocol/Packets?oldid=3384087#Player_Loaded, accessed 2026-12-14). **I:** a zero-world-parse Tier0 can either retain small `login`/`respawn`/`update_health` control parsing and copy Mineflayer's trigger or implement the 60-tick fallback; it cannot claim terrain-aware timing if it discards every readiness signal. **U:** immediate unconditional `player_loaded` was not verified as vanilla-equivalent.

### 3.4 Chunk batch response: exact Mineflayer formula and singularities

**V — wire fields.** `chunk_batch_start` has no fields; `chunk_batch_finished` has `batchSize:varint`; `chunk_batch_received` has `chunksPerTick:f32` in every requested version (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L2522-L2534,L6767-L6775`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L2652-L2664,L7057-L7065`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L4045-L4057,L7795-L7803`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L4508-L4520,L8349-L8357`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L6225-L6237,L10451-L10459`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L6426-L6438,L10715-L10723`). Bare NMP does not answer batches; Mineflayer does so in `blocks.js`.

**V — exact installed formula.** Let `A` be `weightedAverage`, initially **2 ms/chunk**, and `w=oldSampleWeight`, initially **1**. On start, `t0=Date.now()`. On finished (`mineflayer@4.39.0:lib/plugins/blocks.js:L277-L300`):

```text
m = (Date.now() - t0) / batchSize
c = min(max(m, A / 3), A * 3)
A' = (A*w + c) / (w + 1)
w' = min(49, w + 1)
send chunk_batch_received { chunksPerTick: 7 / A' }  // serialized f32
```

The constant is **7 ms in this implementation**, and the old sample weight caps at 49 (at most 50 samples including the new one). This is the exact code path to reproduce for Mineflayer parity, not a guessed `50 / batchSize` response. The response is required to unblock/adapt server chunk flow; stable protocol documentation describes the server waiting for batch acknowledgement before further chunk data (https://minecraft.wiki/w/Java_Edition_protocol/Packets?oldid=3941067#Chunk_Batch_Received, accessed 2026-12-14). The current documentation's vanilla estimator may differ by release; it does not alter the installed Mineflayer formula above.

| Edge reaching installed code | JavaScript result | Next emission/state | Assessment |
|---|---|---|---|
| `batchSize=0`, elapsed `>0` | `m=+Infinity`; clamp yields `c=3A` | `A' = A*(w+3)/(w+1)`; finite if `A` was finite; sends `7/A'` | **V derived** from the cited arithmetic. No NaN yet, but sample jumps to the upper clamp. |
| `batchSize=0`, elapsed `=0` | `0/0 → NaN`; both `Math.max`/`Math.min` propagate NaN | `A'=NaN`; sends `chunksPerTick=NaN`; every later weighted average remains NaN | **V derived; persistent poisoning.** A direct serializer probe wrote `NaN` successfully (payload float bits `7fc00000`), so this is not caught by NMP serialization. |
| `batchSize` itself allegedly NaN | Impossible from a successfully decoded ProtoDef `varint`; wire produces an integer, not IEEE NaN | Only relevant if a caller manually emits a forged local event | **V schema/type constraint.** The realistic wire route is zero-size `0/0`, not a NaN VarInt. |
| finished without prior start | `t0=0`, producing a very large positive elapsed for ordinary clocks; upper clamp dominates for positive batch size | Usually finite, but measures the wrong interval | **I robustness gap.** Track explicit batch-open state. |
| system clock moves backward | Negative `m`; lower clamp ordinarily dominates for positive batch size | Skews estimate downward | **I reason to prefer a monotonic clock.** Installed code uses `Date.now`, not `performance.now`. |

**I — Tier0 safe implementation.** Keep the formula for compatibility but guard `batchSize > 0`, an actually open batch, and finite `A/m/c/chunksPerTick` before writing. For `0/0`, retaining the last finite `A` and sending `7/A` (or delaying the response until a valid sample) avoids NaN; this is a deliberately hardened policy, not verified vanilla behavior. Parsing only start/finish is sufficient: do **not** parse every `map_chunk` merely to count them because `batchSize` is supplied. Conversely, immediately acknowledging unparsed chunks reports fast processing and can increase inbound rate; use a deliberate finite cap/backpressure policy rather than accidentally advertising unlimited capacity.

### 3.5 Cookies and known packs

| Item | Verified fields / behavior | Tier0 consequence |
|---|---|---|
| `cookie_request` L/C/P, 1.20.5+ | Clientbound field is **`cookie:string`**, not `key` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L2645-L2653`; same common schema at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L2711-L2719`). | Parse just the identifier. |
| `cookie_response` L/C/P | Serverbound fields are **`key:string`**, **`value:option(ByteArray)`**; absent option means no stored cookie (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L2680-L2695`; 1.21.1 at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L2746-L2759`). | Write request `cookie` into response `key`; return stored bytes or null. NMP/Mineflayer installed sources have no cookie listener. |
| `store_cookie` C/P | `key:string,value:ByteArray`, distinct from request's `cookie` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L2654-L2666`). | Store by key across reconnects if implementing transfer semantics; a per-socket map loses them. |
| `select_known_packs` C, 1.20.5+ | Both directions contain `packs:varint[]` of `{namespace:string,id:string,version:string}` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L2696-L2726`). | NMP's empty response is valid schema and asks server to supply needed registry data rather than claiming knowledge. Preserve one response per request. |

**V — NMP known-packs behavior and stall rationale.** On each configuration entry, NMP installs a one-shot handler returning `packs:[]` (`minecraft-protocol@1.68.0:src/client/play.js:L49-L76`). Stable protocol documentation says the vanilla server does not continue configuration until Known Packs receives a response (https://minecraft.wiki/w/Java_Edition_protocol/Packets?oldid=3488593#Clientbound_Known_Packs, accessed 2026-12-14). **I:** zero-parsing `registry_data` does not eliminate the need for this small response. Advertising a nonempty known-pack list without actually having exactly matching registry data is unsafe; empty is the conservative stock-compatible choice.

### 3.6 Resource packs, settings, finish, and transfer details

| Trigger | NMP automatic? | Mineflayer 4.39 addition | Exact Tier0 field/policy |
|---|---|---|---|
| 1.20.2 `resource_pack_send` C/P | No | Request is `{url:string,hash:string,forced:bool,promptMessage:option(string)}` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1797-L1820`). In CONFIGURATION only, Mineflayer sends result `ACCEPTED=3`, then `SUCCESSFULLY_LOADED=0`; response has **only `result:varint`** in 1.20.2 (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1984-L1992,L6548-L6556`). PLAY waits for `bot.acceptResourcePack()`/`denyResourcePack()` (`mineflayer@4.39.0:lib/plugins/resource_pack.js:L43-L55,L57-L99`). | Choose accept/decline policy in both states. For stock-compatible config acceptance send 3 then 0. Forced-pack acceptance/download semantics are server-specific; no HTTP download is performed by this plugin. |
| 1.20.4+ `add_resource_pack` C/P | No | Request is `{uuid:UUID,url:string,hash:string,forced:bool,promptMessage:option(anonymousNbt)}` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L1917-L1944`; shared later form at `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L2739-L2766`). Same two-result config path, but each response is `{uuid,result}`; Mineflayer tracks request UUID (`mineflayer@4.39.0:lib/plugins/resource_pack.js:L17-L27,L67-L75`). UUID feature cutoff is 1.20.3 (`minecraft-data@3.119.0:minecraft-data/data/pc/common/features.json:L938-L945`). | Echo the **request UUID**, not a newly generated one. In PLAY call the same explicit policy; in C answer promptly so finish can proceed. |
| C `settings` / Client Information | **Yes**: locale `en_us`, view distance 10, chat flags 0, colors true, skin 127, main hand 1, text filtering false, server listing true, overridable with `options.clientSettings` (`minecraft-protocol@1.68.0:src/client/play.js:L55-L73`). | PLAY `login` sends settings again, including `particleStatus:'all'` (`mineflayer@4.39.0:lib/plugins/settings.js:L55-L65,L69-L97`). | Send C settings on initial *and every* re-entry. The upstream Hypixel timeout and fix are documented at https://github.com/PrismarineJS/mineflayer/issues/3623 (accessed 2026-12-14); this is server compatibility evidence, not a claim every vanilla server requires it. |
| `particleStatus` cutoff | NMP does not explicitly list it. | Mineflayer explicitly supplies `all`. | It is required in schema starting 1.21.2 and mapped VarInt 0=all/1=decreased/2=minimal (`minecraft-data@3.119.0:minecraft-data/data/pc/1.21.3/protocol.json:L2875-L2924`). Tier0 should explicitly write `particleStatus:'all'` or 0 rather than depend on compiled JavaScript coercion of `undefined`. |
| `finish_configuration` | **Yes**, writes empty ack then sets PLAY (`minecraft-protocol@1.68.0:src/client/play.js:L80-L86`). | No additional requirement. | Do not defer ack behind `map_chunk` parsing. NMP does not itself validate accumulated registry/tag semantics before ack; a zero-registry-parse client is wire-compatible with NMP but not proven vanilla-semantics-equivalent (**U** for strict servers). |
| `transfer` C/P, 1.20.5+ | **No core handler**; example only. | No default transfer follower. | Fields are `host:string,port:varint` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.5/protocol.json:L2667-L2679`). Close old socket, wait for teardown, reconnect with intent 3, preserve cookies. The example's 500 ms delay is example policy, not a protocol constant (`minecraft-protocol@1.68.0:examples/client_transfer/client_transfer.js:L31-L38`). |
| `code_of_conduct`, 1.21.9+ | **Yes**, empty `accept_code_of_conduct` (`minecraft-protocol@1.68.0:src/client/play.js:L77-L79`; empty schema at `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.9/protocol.json:L5306-L5310`). | None needed. | Keep this small control packet in selective parser or configuration can stall. Auto-accept is NMP behavior, not a legal/policy endorsement. |

**V — UUID denial bug not to copy.** `denyResourcePack()` first writes `{uuid,result:1}` for UUID versions and then unconditionally writes a second `{result:1}` without UUID (`mineflayer@4.39.0:lib/plugins/resource_pack.js:L86-L95`). The 1.20.3+ response schema requires both fields (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L2110-L2122`). Direct installed-serializer probes for 1.20.4, 1.21.1 and 26.1 rejected the second object (`Cannot read properties of undefined (reading 'length')`), whereas 1.20.2's result-only form serialized. Tier0 should send exactly one denial containing the request UUID on 1.20.4+ rather than duplicating this fallback.

**V — settings schema cutoff detail.** 1.20.2/1.20.4/1.21.1 Client Information ends after `enableServerListing`; 1.21.4/1.21.11/26.1 append `particleStatus` (`minecraft-data@3.119.0:minecraft-data/data/pc/1.20.2/protocol.json:L1912-L1952`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.20.3/protocol.json:L2038-L2078`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.1/protocol.json:L2674-L2709`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.4/protocol.json:L2889-L2938`; `minecraft-data@3.119.0:minecraft-data/data/pc/1.21.11/protocol.json:L4586-L4635`; `minecraft-data@3.119.0:minecraft-data/data/pc/26.1/protocol.json:L4749-L4798`). A direct installed-serializer inspection showed omitted `particleStatus` becoming numeric zero in the compiled mapper path, but explicit Tier0 output is clearer and avoids relying on that implementation detail (`protodef@1.19.0:src/datatypes/compiler-utils.js:L160-L163`; `protodef@1.19.0:src/datatypes/varint.js:L31-L48`).

## 4. Fifty same-version clients in one process

### 4.1 Shared module/data/compiler objects versus per-client objects

Scope: 50 clients in **one Node.js process**, all using one pinned, identical version string (not autoVersion/status probing) and identical `customPackets`. Worker threads/processes have separate module registries and therefore separate caches. This is an ownership audit, **not a heap benchmark**.

| Object | Sharing at 50 clients | Direct evidence / consequence |
|---|---|---|
| Node modules and JSON loaded with `require` | Process-shared | NMP and Mineflayer use ordinary CommonJS imports. `minecraft-data` additionally indexes version metadata once at module initialization (`minecraft-data@3.119.0:index.js:L4-L25`). |
| `minecraft-data(version)` result | **One cached object per cache key**, reused by all 50 identical calls | Cache lookup/insert is explicit at `minecraft-data@3.119.0:index.js:L53-L72`; key includes type, major version and data version. Alias releases that share files do not necessarily share this higher-level object. |
| Compiled NMP protocol for each `{state,direction,version,compiled}` | **Shared** by all 50; compiled synchronously on first use | `protocols` is module-global and the key is exactly those four components (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L11-L16,L29-L36`). NMP's ordinary HANDSHAKING/LOGIN/CONFIGURATION/PLAY transitions can populate at most 8 compiled direction/state entries per exact version, not 50 copies of each. Entries have no eviction in this source. |
| `ProtoDefCompiler` and generated protocol construction work | Compiler instance is per cache miss; resulting compiled proto is retained/shared | New compiler and `compileProtoDefSync()` occur only after cache miss (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L29-L36`). Fifty identical clients do **not** imply fifty compilations. Different exact version strings still get different NMP cache keys even if dataPaths aliases one schema file. |
| Serializer/deserializer stream objects | **Per client, recreated per state**; their `.proto` points to the shared compiled object | `Client.setSerializer` creates both each time (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L47-L53`; `minecraft-protocol@1.68.0:src/client.js:L43-L53`). Old state streams are unpiped and have listeners removed before replacement (`minecraft-protocol@1.68.0:src/client.js:L123-L144`). |
| Plugin-channel ProtoDef/type registry | **Per client**, separate from compiled full-packet cache | Plugin setup constructs `new ProtoDef`, adds NBT, all protocol types and Minecraft types, and creates a channels array/listeners (`minecraft-protocol@1.68.0:src/client/pluginChannels.js:L6-L26,L28-L49`). Mineflayer sets `validateChannelProtocol=false` before creating its client (`mineflayer@4.39.0:lib/loader.js:L102-L105`). |
| Splitter/framer/compressor/decompressor/cipher/decipher/socket | **Per client** | Ownership and initial fields at `minecraft-protocol@1.68.0:src/client.js:L17-L37`; socket pipe at `minecraft-protocol@1.68.0:src/client.js:L157-L193`; encryption/compression objects at `minecraft-protocol@1.68.0:src/client.js:L212-L237`. |
| Mineflayer registry | Cached `minecraft-data` underneath, but a **new shallow data object and new registry methods per bot** | `prismarine-registry` calls cached `minecraft-data`, then its loader and PC factory and `Object.assign`s the result (`prismarine-registry@1.12.0:lib/index.js:L1-L18`); loader returns `Object.assign({},mcData)` (`prismarine-registry@1.12.0:lib/loader.js:L1-L4`). Mineflayer invokes this per bot (`mineflayer@4.39.0:lib/loader.js:L117-L134`). It is not a second full NMP compiler cache. |
| Mineflayer default plugin closures/listeners | **Per bot** | There are 41 internal plugin entries and they load by default; options can disable/replace them (`mineflayer@4.39.0:lib/loader.js:L4-L46,L91-L105`). |

**V — custom-packets cache caveat.** The NMP protocol cache key does **not** include `customPackets`, although that argument changes the merged protocol before compilation (`minecraft-protocol@1.68.0:src/transforms/serializer.js:L14-L16,L27-L35`). Therefore the first compiled protocol for a key can be reused by a later client with different custom schemas. The table's sharing conclusion is valid only for the stated identical-`customPackets` fleet; isolate or fix the cache key before allowing per-client schema overrides.

### 4.2 Per-client buffers, timers, closures, and actual memory-pressure sites

| Site | Lifetime / scaling | Why it matters at 50; no invented byte counts |
|---|---|---|
| TCP reassembly `splitter.buffer` | Persistent per client; `Buffer.concat([old,incoming])`, then slices off consumed bytes | Fragmentation causes allocation/copying before ProtoDef; retained partial frame remains until completed (`minecraft-protocol@1.68.0:src/transforms/framing.js:L27-L35,L48-L72`). A selective parser cannot remove this framing cost. |
| Compression output | One uncompressed Buffer per compressed frame, produced synchronously | `zlib.unzipSync` returns `newBuf` before any ID parse (`minecraft-protocol@1.68.0:src/transforms/compression.js:L50-L63`). Heavy-packet zero-ProtoDef does not avoid inflate CPU, output allocation, bandwidth, or a malicious expansion ratio. The source has no configured expansion cap and only logs uncompressed-length mismatch unless errors are hidden. |
| Full parsed params | Transient per packet, but retained by listeners, bundle queues, world/entity stores | ProtoDef builds the entire data object before returning a buffer view (`protodef@1.19.0:src/compiler.js:L110-L121`). `map_chunk`, registry NBT and metadata are therefore CPU/allocation sites, not just network byte sites. |
| Deserializer queue | **No persistent packet queue in `FullPacketParser`** | Unlike the separate incremental `Parser`, `FullPacketParser` has no `queue`; it parses each supplied frame once (`protodef@1.19.0:src/serializer.js:L27-L65,L67-L90`). Do not falsely budget a second reassembly queue here; NMP reassembly belongs to Splitter. |
| Bundle queue `_mcBundle` | Per client, holds fully parsed objects until delimiter/overflow | NMP queues bundle members and flushes above 32 entries, then disables subsequent bundle handling for that client (`minecraft-protocol@1.68.0:src/client.js:L82-L115`). Heavy bundled packets can therefore remain live beyond their initial emission would have allowed. |
| Debug formatting | Transient but potentially very large strings/work per parsed packet | When debug is enabled and name not in `DEBUG_SKIP`, NMP runs `JSON.stringify(parsed.data,null,2)` before emission (`minecraft-protocol@1.68.0:src/client.js:L89-L97`). This can dominate otherwise reasonable memory/CPU on heavy packets; no debug measurement is asserted. |
| NMP keepalive timer | At most one live timeout per client after keepalives; cleared/replaced on each packet and cleared on end | Closure and timer at `minecraft-protocol@1.68.0:src/client/keepalive.js:L7-L23`. Fifty responding clients can therefore have 50 such timers, plus close timers during teardown (`minecraft-protocol@1.68.0:src/client.js:L195-L209`). |
| Mineflayer physics interval | One `setInterval(...,50)` per bot after PLAY login; cleared on bot end | Setup/cleanup at `mineflayer@4.39.0:lib/plugins/physics.js:L478-L499`. Nominal arithmetic is 50×20=1000 interval callbacks/second before simulation/work; this is scheduling math, **not a measured rate** under event-loop lag. |
| World/chunk columns | **Per bot**, no cross-client world sharing; columns persist until unload/dimension cleanup | Each bot constructs its own `World` (`mineflayer@4.39.0:lib/plugins/blocks.js:L523-L545`); each World owns `columns={}` and unload deletes entries (`prismarine-world@3.7.0:src/world.js:L15-L28,L126-L141`). `map_chunk` allocates/loads a Chunk and inserts it (`mineflayer@4.39.0:lib/plugins/blocks.js:L44-L67,L301-L318`). Fifty full bots can multiply live terrain data; source alone does not establish total bytes. |
| Entities/players/metadata | **Per bot**, reset on login, expanded by entity traffic | Per-bot maps at `mineflayer@4.39.0:lib/plugins/entities.js:L74-L105`; every `entity_metadata` packet is parsed and merged into entity state (`mineflayer@4.39.0:lib/plugins/entities.js:L453-L463`). Selectively dropping these events changes behavior and removes this store's reason to grow. |
| Encryption/compression natives | Cipher/decipher state per client; no persistent zlib stream was created by this implementation | AES objects are installed per client (`minecraft-protocol@1.68.0:src/client.js:L212-L222`); compression calls synchronous one-shot `deflateSync`/`unzipSync` (`minecraft-protocol@1.68.0:src/transforms/compression.js:L21-L39,L50-L63`). Budget Transform/closure ownership, but do not invent a persistent zlib context per bot. |

**I — likely optimization order from ownership, not a measured ranking:** (1) prevent heavy ProtoDef params and Mineflayer world/entity population for idle clients; (2) avoid debug stringify; (3) bound bundle and decompressed-frame retention; (4) keep protocol compilation/data shared; (5) reduce timers/plugin surface. Whether the remaining per-client stream/listener floor fits a particular deployment requires an actual heap/GC and live-protocol test. The host described in report 00 must not be used to promise a 50-client production capacity.

## 5. Implementation findings and zero-parse feasibility limits

| Finding | Verdict |
|---|---|
| Stock NMP `raw` listeners provide a cheap way to skip parsing | **False — V.** They fire after whole-packet deserialization and after `packet` and named events (`minecraft-protocol@1.68.0:src/client.js:L82-L90`). |
| `packetsToParse` enables selective parsing | **False — V.** Passed but ignored by the installed factory (`minecraft-protocol@1.68.0:src/client.js:L43-L53`; `minecraft-protocol@1.68.0:src/transforms/serializer.js:L51-L53`). |
| `skipValidation` disables protocol parsing | **False — V.** It is Mojang session-validation control only (`minecraft-protocol@1.68.0:src/client/mojangAuth.js:L25-L29,L145-L168`). |
| A pre-ProtoDef decrypted/decompressed interception edge exists | **True with composition, not a dedicated public hook — V/I.** Insert/replace at `splitter→deserializer` or `decompressor→deserializer`, handling compression setup and every state rewire. An `options.Client` subclass is the clean construction seam (`minecraft-protocol@1.68.0:src/createClient.js:L35-L37`). |
| “Zero parse” can mean zero network/decompression/copy work | **False — V.** Outer framing and inflation necessarily precede readable packet ID; synchronous `unzipSync` has already allocated the full output (`minecraft-protocol@1.68.0:src/transforms/compression.js:L50-L63`). It can mean **zero ProtoDef params parsing for selected heavy packets**, while retaining their post-decompression Buffers. |
| Stock `packet`/named/raw APIs can all remain unchanged while heavy packets are never parsed | **False — V/I.** Their contract includes fully parsed `data`. A bypassed heavy packet cannot have a genuine normal params event. Expose a separate raw-router event/API; forward selected control packets to the stock deserializer or explicitly reproduce required event metadata/bundle behavior. |
| ID-based routing works across requested versions | **Feasible — V/I.** Read the leading VarInt after decompression and resolve through current `state.toClient` mapper. Never hard-code one version's IDs; the matrices in §2.3 demonstrate changes. Preserve the original Buffer for control parsing and reject malformed/unknown IDs deliberately. |
| Idle Tier0 needs only keepalive | **False — V.** At minimum it also needs configuration transitions/settings/finish, common ping, teleport confirm+echo, chunk-batch response, 1.21.2+ tick cadence, and version-gated known packs/cookies/resource packs/player-loaded/code-of-conduct/transfer policy as enumerated in §3. |
| Full Mineflayer can be combined with discarded world/entity params without behavior changes | **False — V.** Its block/physics path requires loaded chunks (`mineflayer@4.39.0:lib/plugins/physics.js:L79-L90`), world listeners consume `map_chunk`/`update_light` (`mineflayer@4.39.0:lib/plugins/blocks.js:L263-L275,L301-L318`), and entities consume metadata (`mineflayer@4.39.0:lib/plugins/entities.js:L453-L463`). Use a separate Tier0 rather than pretending this is transparent. |
| 50 same-version clients require 50 full compiler/data copies | **False for NMP compiled protocol and `minecraft-data`; true for active streams and much of Mineflayer state — V.** See ownership matrix. This improves feasibility but proves no capacity number. |
| Zero-heavy-parse idle client is feasible | **Conditionally feasible — I.** Implement a selective pre-ProtoDef router plus the §3 control state machine and conservative batch/backpressure handling. Keep `login`, `position`, health/readiness, configuration and all small response packets; bypass only payloads the Tier0 genuinely does not use. |
| Zero-heavy-parse client is proven server-compatible and 50-client capacity is proven | **Unresolved — U.** Strict registry/resource-pack/anticheat behavior and real heap/GC/CPU/network load require live tests. In particular, faster batch acknowledgements can raise traffic, and no installed-source audit can establish a safe fleet size. |

**Minimal implementation boundary (I):** retain NMP transport/encryption/framing/compression and shared version data; insert one state-aware packet-ID router before FullPacketParser; fully parse only the control whitelist; leave `map_chunk`, `update_light`, `entity_metadata`, unwanted registry/NBT and other heavy payloads as intact post-decompression Buffers or discard them under an explicit policy; implement the exact response/cadence table above; add hard decompressed-size/backpressure limits before trusting untrusted servers. That is the narrow defensible meaning of “zero-parse” for this audit.
