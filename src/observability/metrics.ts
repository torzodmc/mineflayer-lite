export interface MetricsSink {
  onCounter?(name: string, delta: number, labels: Readonly<Record<string, string>>): void
  onGauge?(name: string, value: number, labels: Readonly<Record<string, string>>): void
  onHistogram?(name: string, value: number, labels: Readonly<Record<string, string>>): void
}

export interface MetricsRegistryOptions {
  readonly sink?: MetricsSink
  readonly defaultHistogramBuckets?: readonly number[]
}

const DEFAULT_HISTOGRAM_BUCKETS: readonly number[] = [
  5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000,
]

function escapeLabelValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')
}

function serializeLabels(labels: Readonly<Record<string, string>>): string {
  const keys = Object.keys(labels).sort()
  if (keys.length === 0) return ''
  return keys.map((k) => `${k}="${escapeLabelValue(labels[k]!)}"`).join(',')
}

interface HistogramEntry {
  readonly labelsKey: string
  readonly buckets: readonly number[]
  readonly counts: number[]
  sum: number
  count: number
}

/**
 * Zero-dependency Prometheus 0.0.4 & OpenTelemetry-sink MetricsRegistry (`V2-G10`).
 */
export class MetricsRegistry {
  private readonly sink?: MetricsSink
  private readonly defaultBuckets: readonly number[]
  private readonly counters = new Map<string, Map<string, number>>()
  private readonly gauges = new Map<string, Map<string, number>>()
  private readonly histograms = new Map<string, Map<string, HistogramEntry>>()
  private readonly helps = new Map<string, string>()

  constructor(options: MetricsRegistryOptions = {}) {
    this.sink = options.sink
    this.defaultBuckets = options.defaultHistogramBuckets ?? DEFAULT_HISTOGRAM_BUCKETS
  }

  registerHelp(name: string, help: string): void {
    this.helps.set(name, help)
  }

  incCounter(name: string, delta = 1, labels: Readonly<Record<string, string>> = {}): void {
    const key = serializeLabels(labels)
    let map = this.counters.get(name)
    if (!map) {
      map = new Map()
      this.counters.set(name, map)
    }
    map.set(key, (map.get(key) ?? 0) + delta)
    this.sink?.onCounter?.(name, delta, labels)
  }

  setGauge(name: string, value: number, labels: Readonly<Record<string, string>> = {}): void {
    const key = serializeLabels(labels)
    let map = this.gauges.get(name)
    if (!map) {
      map = new Map()
      this.gauges.set(name, map)
    }
    map.set(key, value)
    this.sink?.onGauge?.(name, value, labels)
  }

  observeHistogram(
    name: string,
    value: number,
    labels: Readonly<Record<string, string>> = {},
    buckets: readonly number[] = this.defaultBuckets,
  ): void {
    const key = serializeLabels(labels)
    let map = this.histograms.get(name)
    if (!map) {
      map = new Map()
      this.histograms.set(name, map)
    }
    let entry = map.get(key)
    if (!entry) {
      entry = {
        labelsKey: key,
        buckets,
        counts: new Array<number>(buckets.length).fill(0),
        sum: 0,
        count: 0,
      }
      map.set(key, entry)
    }
    for (let i = 0; i < entry.buckets.length; i++) {
      if (value <= entry.buckets[i]!) {
        entry.counts[i]!++
      }
    }
    entry.sum += value
    entry.count++
    this.sink?.onHistogram?.(name, value, labels)
  }

  collectProcessMetrics(shardId = 'main'): void {
    const mem = process.memoryUsage()
    const labels = { shard: shardId }
    this.setGauge('mflite_process_rss_bytes', mem.rss, labels)
    this.setGauge('mflite_process_heap_used_bytes', mem.heapUsed, labels)
    this.setGauge('mflite_process_heap_total_bytes', mem.heapTotal, labels)
    this.setGauge('mflite_process_external_bytes', mem.external, labels)
    this.setGauge('mflite_process_array_buffers_bytes', mem.arrayBuffers, labels)
  }

  renderPrometheusText(): string {
    const lines: string[] = []

    for (const [name, map] of this.counters.entries()) {
      const help = this.helps.get(name)
      if (help) lines.push(`# HELP ${name} ${help}`)
      lines.push(`# TYPE ${name} counter`)
      for (const [lk, val] of map.entries()) {
        lines.push(lk ? `${name}{${lk}} ${val}` : `${name} ${val}`)
      }
    }

    for (const [name, map] of this.gauges.entries()) {
      const help = this.helps.get(name)
      if (help) lines.push(`# HELP ${name} ${help}`)
      lines.push(`# TYPE ${name} gauge`)
      for (const [lk, val] of map.entries()) {
        lines.push(lk ? `${name}{${lk}} ${val}` : `${name} ${val}`)
      }
    }

    for (const [name, map] of this.histograms.entries()) {
      const help = this.helps.get(name)
      if (help) lines.push(`# HELP ${name} ${help}`)
      lines.push(`# TYPE ${name} histogram`)
      for (const entry of map.values()) {
        const baseLabels = entry.labelsKey
        for (let i = 0; i < entry.buckets.length; i++) {
          const le = `le="${entry.buckets[i]!}"`
          const full = baseLabels ? `${baseLabels},${le}` : le
          lines.push(`${name}_bucket{${full}} ${entry.counts[i]!}`)
        }
        const infFull = baseLabels ? `${baseLabels},le="+Inf"` : 'le="+Inf"'
        lines.push(`${name}_bucket{${infFull}} ${entry.count}`)
        lines.push(baseLabels ? `${name}_sum{${baseLabels}} ${entry.sum}` : `${name}_sum ${entry.sum}`)
        lines.push(baseLabels ? `${name}_count{${baseLabels}} ${entry.count}` : `${name}_count ${entry.count}`)
      }
    }

    return lines.join('\n') + (lines.length > 0 ? '\n' : '')
  }
}
