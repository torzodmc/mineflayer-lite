import assert from 'node:assert/strict'

export interface ResourceSnapshot {
  readonly rss: number
  readonly heapUsed: number
  readonly heapTotal: number
  readonly external: number
  readonly arrayBuffers: number
  readonly activeResources: number
  readonly workers: number
  readonly ports: number
  readonly listeners: number
  readonly queuedBytes: number
  readonly journalBytes: number
  readonly timestampMs: number
}

export interface ResourceExtra {
  workers?: number
  ports?: number
  listeners?: number
  queuedBytes?: number
  journalBytes?: number
}

export function captureResourceSnapshot(extra: ResourceExtra = {}): ResourceSnapshot {
  const mem = process.memoryUsage()
  const activeResources =
    typeof process.getActiveResourcesInfo === 'function'
      ? process.getActiveResourcesInfo().length
      : 0
  return {
    rss: mem.rss,
    heapUsed: mem.heapUsed,
    heapTotal: mem.heapTotal,
    external: mem.external,
    arrayBuffers: mem.arrayBuffers,
    activeResources,
    workers: extra.workers ?? 0,
    ports: extra.ports ?? 0,
    listeners: extra.listeners ?? 0,
    queuedBytes: extra.queuedBytes ?? 0,
    journalBytes: extra.journalBytes ?? 0,
    timestampMs: performance.now(),
  }
}

export function assertResourcesReturned(
  before: ResourceSnapshot,
  after: ResourceSnapshot,
  opts: { allowResourceDelta?: number } = {},
): void {
  const allowDelta = opts.allowResourceDelta ?? 0
  assert.equal(after.workers, before.workers, `Worker count did not return to baseline: ${before.workers} -> ${after.workers}`)
  assert.equal(after.ports, before.ports, `MessagePort count did not return to baseline: ${before.ports} -> ${after.ports}`)
  assert.equal(after.listeners, before.listeners, `Owned listener count did not return to baseline: ${before.listeners} -> ${after.listeners}`)
  assert.equal(after.queuedBytes, before.queuedBytes, `Queued bytes did not return to baseline: ${before.queuedBytes} -> ${after.queuedBytes}`)
  assert.ok(
    after.activeResources <= before.activeResources + allowDelta,
    `Active resources grew unexpectedly: before=${before.activeResources}, after=${after.activeResources} (allowDelta=${allowDelta})`,
  )
}
