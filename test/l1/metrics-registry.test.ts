import test from 'node:test'
import assert from 'node:assert/strict'
import { MetricsRegistry, type MetricsSink } from '../../src/observability/metrics.js'

test('MetricsRegistry renders valid Prometheus 0.0.4 text with escaped labels, cumulative histogram buckets, process metrics, and OTel sink callbacks (V2-G10)', () => {
  const sinkCalls: Array<{ kind: string; name: string; val: number }> = []
  const sink: MetricsSink = {
    onCounter: (name, delta) => sinkCalls.push({ kind: 'counter', name, val: delta }),
    onGauge: (name, value) => sinkCalls.push({ kind: 'gauge', name, val: value }),
    onHistogram: (name, value) => sinkCalls.push({ kind: 'histogram', name, val: value }),
  }

  const reg = new MetricsRegistry({ sink })
  reg.incCounter('mflite_worker_crashes_total', 1, { bot: 'b"1', reason: 'oom\nkill' })
  reg.incCounter('mflite_worker_crashes_total', 2, { bot: 'b"1', reason: 'oom\nkill' })
  reg.setGauge('mflite_bots_active', 12, { shard: 's0' })
  reg.observeHistogram('mflite_hydration_duration_ms', 45, { version: '1.21.4' })
  reg.observeHistogram('mflite_hydration_duration_ms', 350, { version: '1.21.4' })
  reg.observeHistogram('mflite_hydration_duration_ms', 1200, { version: '1.21.4' })
  reg.collectProcessMetrics('s0')

  const text = reg.renderPrometheusText()
  assert.ok(text.includes('# TYPE mflite_worker_crashes_total counter'))
  assert.ok(text.includes('mflite_worker_crashes_total{bot="b\\"1",reason="oom\\nkill"} 3'))
  assert.ok(text.includes('# TYPE mflite_bots_active gauge'))
  assert.ok(text.includes('mflite_bots_active{shard="s0"} 12'))
  assert.ok(text.includes('# TYPE mflite_hydration_duration_ms histogram'))
  assert.ok(text.includes('mflite_hydration_duration_ms_bucket{version="1.21.4",le="50"} 1'))
  assert.ok(text.includes('mflite_hydration_duration_ms_bucket{version="1.21.4",le="500"} 2'))
  assert.ok(text.includes('mflite_hydration_duration_ms_bucket{version="1.21.4",le="+Inf"} 3'))
  assert.ok(text.includes('mflite_hydration_duration_ms_sum{version="1.21.4"} 1595'))
  assert.ok(text.includes('mflite_hydration_duration_ms_count{version="1.21.4"} 3'))
  assert.ok(text.includes('mflite_process_rss_bytes{shard="s0"}'))
  assert.ok(text.includes('mflite_process_heap_used_bytes{shard="s0"}'))
  assert.ok(text.includes('mflite_process_external_bytes{shard="s0"}'))
  assert.ok(text.includes('mflite_process_array_buffers_bytes{shard="s0"}'))

  assert.ok(sinkCalls.some((c) => c.kind === 'counter' && c.name === 'mflite_worker_crashes_total'))
  assert.ok(sinkCalls.some((c) => c.kind === 'histogram' && c.name === 'mflite_hydration_duration_ms'))
})
