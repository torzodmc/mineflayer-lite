import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { writeDurableManifest, readDurableManifest, type BlobCodec } from '../../src/recorder/manifest-codec.js'
import { HydrationError } from '../../src/core/errors.js'
import type { ChunkColumnState, ChunkStore, PacketRef, ReplaySnapshot } from '../../src/recorder/types.js'

function makePacket(seq: string, name: string, payloadBytes: number[]): PacketRef {
  return {
    epoch: 'e-dur',
    seq,
    observedMonoMs: 100,
    observedWallMs: 1700000000000,
    phase: 'play',
    name,
    numericId: 0x28,
    idBytes: new Uint8Array([0x28]),
    payload: new Uint8Array(payloadBytes),
    bundleDepth: 0,
  }
}

function makeMinimalSnapshot(): { snapshot: ReplaySnapshot; columns: ChunkColumnState[] } {
  const pkt = makePacket('5', 'map_chunk', [1, 2, 3, 4, 5, 6, 7, 8])
  const tailPkt = makePacket('6', 'keep_alive', [0, 0, 0, 0, 0, 0, 0, 9])
  const col: ChunkColumnState = {
    dimension: 'minecraft:overworld',
    x: 0,
    z: 0,
    baseKind: 'map_chunk',
    base: pkt,
    orderedDeltas: [],
    firstSeq: '5',
    lastSeq: '5',
    lastAccessSeq: '5',
    storedBytes: '9',
    complete: true,
  }
  const snapshot: ReplaySnapshot = {
    formatVersion: 1,
    mineflayerVersion: '4.39.0',
    protocolLibraryVersion: '1.68.0',
    minecraftDataVersion: '3.119.0',
    minecraftVersion: '1.21.4',
    protocolVersion: 769,
    schemaPath: 'pc/1.21.4',
    connectionEpoch: 'e-dur',
    boundarySeq: '5',
    phase: 'play',
    playGeneration: 1,
    dimensionGeneration: 1,
    configuration: {
      generation: 1,
      ordered: [],
      recipeJournal: [],
      opaqueChannels: [],
      serverMetadata: {},
      resourcePacks: {},
      cookies: {},
      cookieJournal: [],
    },
    clientOptions: { username: 'bot0', settings: {}, physicsEnabled: false, respawn: true },
    protocolLocal: {
      chat: {
        authContextRef: 'session:safe-ref-only',
        players: {},
        lastSeen: { kind: 'invalidation-20', pending: 0, entries: [] },
        signatureCache: { capacity: 128, index: 0, entries: [] },
        history: { capacity: 1024, entries: [] },
        lastPreviewRequestId: 0,
      },
      bundleParserEnabled: true,
      chunkBatch: { weightedAverage: 2, oldSampleWeight: 1 },
      firework: { durationTicks: 0, knownEntityIds: [] },
    },
    respawnJournal: [],
    singletons: {
      values: {},
      gameEvents: {},
      worldBorder: {},
      localPose: {
        position: { x: 0, y: 64, z: 0 },
        velocity: { x: 0, y: 0, z: 0 },
        yawRad: 0,
        pitchRad: 0,
        onGround: true,
        absolute: true,
      },
      selfMetadata: [],
      selfEquipment: {},
      selfAttributes: {},
      selfEffects: {},
      selfRelations: [],
    },
    worldCrossDeltas: [],
    chunks: {} as ChunkStore,
    entities: {},
    players: {},
    inventory: {
      playerWindow: { id: 0, orderedDeltas: [], slots: {}, cursor: null, stateId: 0, properties: {}, active: true },
      globalStateId: 0,
      useItemSequence: 0,
      effectiveSelectedSlot: 0,
      lastServerSelectedSlot: 0,
      pendingClicks: [],
      pendingInteractions: [],
      cooldowns: {},
      predictionOverlay: [],
    },
    keyed: {
      objectives: {},
      scoreJournal: [],
      displayObjectives: {},
      teams: {},
      bossBars: {},
      advancements: [],
      title: {},
      maps: {},
      waypoints: {},
      combat: [],
      chatJournal: [],
    },
    resets: [],
    completeness: {
      configuration: true,
      world: true,
      entities: true,
      inventory: true,
      keyedServerState: true,
      applicationTransients: false,
      transientVisuals: false,
      notes: [],
    },
    liveTail: [tailPkt],
  }
  return { snapshot, columns: [col] }
}

test('U11/U17: durable manifest round-trips under none/gzip/brotli and rejects corrupt blobs or manifests', async () => {
  for (const codec of ['none', 'gzip', 'brotli'] as BlobCodec[]) {
    const dir = await mkdtemp(path.join(os.tmpdir(), `mflite-dur-${codec}-`))
    try {
      const { snapshot, columns } = makeMinimalSnapshot()
      const written = await writeDurableManifest(dir, snapshot, columns, codec)
      assert.equal(written.liveTail.length, 1)

      // Leave a truncated .tmp manifest beside committed manifest (simulating kill mid-write)
      await writeFile(path.join(dir, 'manifest.json.tmp'), '{"partial":', 'utf8')

      const loaded = await readDurableManifest(dir)
      assert.equal(loaded.manifest.manifestSha256, written.manifestSha256)
      const decodedTail = await loaded.decodeStoredPacket(loaded.manifest.liveTail[0]!)
      assert.deepEqual(Array.from(decodedTail.payload), [0, 0, 0, 0, 0, 0, 0, 9])

      // Corrupt 1 byte inside liveTail[0]'s exact blob slice -> must reject with HydrationError
      const tailBlob = loaded.manifest.liveTail[0]!.blob
      const segPath = path.join(dir, tailBlob.segment)
      const segBuf = await readFile(segPath)
      const targetOffset = Number(BigInt(tailBlob.offset))
      segBuf[targetOffset] = segBuf[targetOffset]! ^ 0xff
      await writeFile(segPath, segBuf)
      const loaded2 = await readDurableManifest(dir)
      await assert.rejects(() => loaded2.decodeStoredPacket(loaded2.manifest.liveTail[0]!), HydrationError)

      // Corrupt manifest JSON hash -> must reject
      const mPath = path.join(dir, 'manifest.json')
      const mObj = JSON.parse(await readFile(mPath, 'utf8'))
      mObj.manifestSha256 = '0'.repeat(64)
      await writeFile(mPath, JSON.stringify(mObj))
      await assert.rejects(() => readDurableManifest(dir), HydrationError)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  }
})
