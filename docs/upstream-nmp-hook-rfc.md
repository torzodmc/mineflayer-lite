# Upstream RFC: Selectable Pre-ProtoDef Deserializer Hook for `minecraft-protocol`

**Target Package:** `PrismarineJS/node-minecraft-protocol` (`1.68.0+`)  
**Status:** Proposed upstream design (`mineflayer-lite` V5 Task 33)

---

## 1. Problem Statement

`minecraft-protocol@1.68.0` exposes `Client.packetsToParse` and a `raw` event, neither of which performs true selective parsing:

1. `Client.setSerializer()` passes `packetsToParse` into `createDeserializer()`, which ignores it (`src/transforms/serializer.js` never inspects `packetsToParse`).
2. `Client` emits `raw.<name>` and `raw` **after** `FullPacketParser` has already deserialized the packet into JS objects.
3. Consequently, high-density idle clients (e.g. 50+ bots recording `map_chunk`, `update_light`, and `entity_metadata` in binary form) must either pay full ProtoDef decode/GC cost on every chunk/entity packet or rebind private `Client` stream pipes (`splitter`/`decompressor` → `deserializer`) behind a version-pinned subclass.
4. Additionally, `src/transforms/serializer.js` caches compiled protocols under `state;direction;version;compiled`, omitting `customPackets`, which causes cross-client cache collisions when custom overlays are used.

---

## 2. Proposed Minimal Upstream API

### 2.1 Optional `shouldParsePacket` / `onRawPacketBuffer` Hook on `Client`

```ts
export interface SelectiveParseHook {
  /**
   * Invoked synchronously on each decompressed packet body (`packetIdVarInt + payload`)
   * BEFORE `FullPacketParser` deserializes the payload.
   * Return `true` to parse normally through ProtoDef, or `false` to bypass ProtoDef.
   */
  shouldParsePacket?: (ctx: {
    state: States
    packetId: number
    packetName: string | undefined
    rawBuffer: Buffer
  }) => boolean
}
```

When `shouldParsePacket` returns `false`:
- `Client` does **not** pass `rawBuffer` into `FullPacketParser`.
- `Client` emits `'rawFrame'` with `(rawBuffer, { state, packetId, name: packetName })`.
- Rebinding across `setSerializer(state)` and `setCompressionThreshold(threshold)` is handled once inside `Client` itself, eliminating fragile subclass stream rewiring.

### 2.2 Schema-Safe `customPackets` Cache Key

Include a canonical hash of `customPackets` (or bypass the shared cache when `customPackets` is non-empty) in `src/transforms/serializer.js` so two clients in the same isolate with different custom packet definitions never overwrite each other's compiled ProtoDef parser.

### 2.3 Server Handshake Transfer Intent `3` (`1.20.5+`)

In `src/server/handshake.js`, treat `packet.nextState === 3` alongside `2` (transitioning `client.state = states.LOGIN` and exposing `client.isTransfer = true`) so local test servers and proxies can natively accept 1.20.5+ transfer handshakes.

---

## 3. Migration Path for `mineflayer-lite`

- **Today (`mineflayer-lite` v1.0.0):** Uses the version-pinned `LiteNmpClient` subclass (`src/tier0/lite-nmp-client.ts`) and `SchemaIdentity` isolate guard (`src/tier0/schema-cache.ts`), verified across `1.20.2`–`26.1` with both uncompressed and compressed sessions.
- **After Upstream Adoption:** `LiteNmpClient` can replace private `splitter`/`decompressor` rewiring with the public `shouldParsePacket` hook while preserving the exact same `PreProtodefRouter`, `PassiveStateRecorder`, and Option A\* Worker bridge contracts.
