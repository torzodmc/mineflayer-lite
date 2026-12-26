# V10 SharedArrayBuffer Ring Bridge (`Option A**`) Benchmark Report

Generated: 2026-12-26T21:29:13.687Z  
Node: `v24.22.3` | Platform: `win32/x64`  
Workload: **10 cold Worker hydrations** on MC `1.21.4` with `chunkRadius = 3` (**49 chunks / bot**).

| Transport Mode | p50 Hydrate (ms) | p95 Hydrate (ms) | Min / Max (ms) | Heap Delta (MB) | External Delta (MB) |
|---|---:|---:|---:|---:|---:|
| `message-port` (default) | 1043.2 | 1096.1 | 953.0 / 1096.1 | 6.32 | 3.80 |
| `sab-ring` (opt-in 2 MiB) | 1020.8 | 1053.5 | 962.0 / 1053.5 | -10.34 | -3.88 |

> **G9 Honesty Note:** Cold Worker hydration time is dominated by Node Worker thread startup + V8 module evaluation of `mineflayer` + `minecraft-data` (~550–700 ms). The `sab-ring` bridge eliminates per-packet structured-clone allocation overhead for heavy chunk/entity bursts while falling back transparently to `MessagePort` for oversize frames and control RPCs.
