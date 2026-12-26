import test from 'node:test'
import assert from 'node:assert/strict'
import { Writable } from 'node:stream'
import {
  computeSchemaIdentity,
  assertSchemaCacheIsolation,
  resetSchemaCacheRegistryForTest,
} from '../../src/tier0/schema-cache.js'
import { PreProtodefRouter, type RawFrameEvent } from '../../src/tier0/pre-protodef-router.js'
import { PayloadBudgetError, SchemaMismatchError } from '../../src/core/errors.js'
import {
  serializeServerPacket,
  buildValidMapChunkParams,
  buildUpdateLightParams,
} from '../helpers/goldens.js'

test('Review Focus #5: SchemaIdentity hashes customPackets and detects conflicting isolate overlays', () => {
  resetSchemaCacheRegistryForTest()
  const idNone = computeSchemaIdentity('1.21.4')
  const idA = computeSchemaIdentity('1.21.4', { play: { toClient: { types: { foo: ['varint', []] } } } })
  const idB = computeSchemaIdentity('1.21.4', { play: { toClient: { types: { foo: ['string', []] } } } })

  assert.notEqual(idA.cacheKey, idNone.cacheKey)
  assert.notEqual(idA.cacheKey, idB.cacheKey)

  assertSchemaCacheIsolation(idA)
  assertSchemaCacheIsolation(idA) // identical overlay is permitted
  assert.throws(() => assertSchemaCacheIsolation(idB), SchemaMismatchError)
  resetSchemaCacheRegistryForTest()
})

test('PreProtodefRouter bypasses heavy packets (map_chunk, update_light, entity_metadata) and forwards control packets', async () => {
  for (const version of ['1.20.4', '1.21.4', '26.1'] as const) {
    const rawFrames: RawFrameEvent[] = []
    const allFrames: RawFrameEvent[] = []
    const forwarded: Buffer[] = []

    const router = new PreProtodefRouter({
      epoch: `e-${version}`,
      version,
      initialState: 'play',
      onFrame: (f) => allFrames.push(f),
    })
    router.on('rawFrame', (f: RawFrameEvent) => rawFrames.push(f))

    const mockDeserializer = new Writable({
      write(chunk: Buffer, _enc, cb) {
        forwarded.push(chunk)
        cb()
      },
    })
    router.pipe(mockDeserializer)

    const mapChunk = serializeServerPacket(version, 'play', 'map_chunk', buildValidMapChunkParams(version, 1, -2))
    const updateLight = serializeServerPacket(version, 'play', 'update_light', buildUpdateLightParams(1, -2))
    const entityMeta = serializeServerPacket(version, 'play', 'entity_metadata', { entityId: 7, metadata: [] })
    const keepAlive = serializeServerPacket(version, 'play', 'keep_alive', { keepAliveId: 12345n })

    router.write(mapChunk)
    router.write(updateLight)
    router.write(entityMeta)
    router.write(keepAlive)
    router.end()

    await new Promise<void>((resolve, reject) => {
      mockDeserializer.on('finish', resolve)
      mockDeserializer.on('error', reject)
      router.on('error', reject)
    })

    assert.equal(rawFrames.length, 3, `expected 3 rawFrames for ${version}`)
    assert.deepEqual(rawFrames.map((f) => f.name), ['map_chunk', 'update_light', 'entity_metadata'])
    assert.deepEqual(Buffer.from(rawFrames[0]!.fullBody), mapChunk)
    assert.equal(forwarded.length, 1, `expected only keep_alive forwarded for ${version}`)
    assert.deepEqual(forwarded[0], keepAlive)
    assert.deepEqual(allFrames.map((f) => f.seq), ['1', '2', '3', '4'])
  }
})

test('PreProtodefRouter enforces maxFrameBytes and swaps ID tables on state transitions', async () => {
  const router = new PreProtodefRouter({
    epoch: 'e-cap',
    version: '1.21.4',
    initialState: 'configuration',
    maxFrameBytes: 64,
  })
  const errPromise = new Promise<Error>((resolve) => router.once('error', resolve))
  router.write(Buffer.alloc(128, 0x01))
  const err = await errPromise
  assert.ok(err instanceof PayloadBudgetError)

  // State transition swaps lookup table cleanly
  const r2 = new PreProtodefRouter({ epoch: 'e-state', version: '1.21.4', initialState: 'configuration' })
  const seen: string[] = []
  r2.on('controlFrame', (f: RawFrameEvent) => seen.push(`${f.state}:${f.name}`))
  r2.on('rawFrame', (f: RawFrameEvent) => seen.push(`${f.state}:${f.name}`))
  r2.resume()

  const cfgFinish = serializeServerPacket('1.21.4', 'configuration', 'finish_configuration', {})
  r2.write(cfgFinish)
  r2.setState('play')
  const playKeepAlive = serializeServerPacket('1.21.4', 'play', 'keep_alive', { keepAliveId: 99n })
  r2.write(playKeepAlive)
  r2.end()
  await new Promise<void>((resolve) => r2.on('end', resolve))

  assert.deepEqual(seen, ['configuration:finish_configuration', 'play:keep_alive'])
})
