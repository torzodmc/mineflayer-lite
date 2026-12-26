# V7 Shared Chunk Pool Capacity & Memory Report

Generated: 2026-12-26T21:00:42.135Z  
Node: `v24.22.3` | Platform: `win32/x64`  
Workload: **50 connected `LiteBot` instances** on MC `1.21.4` (`chunkRadius = 2`, 25 columns/bot = **1,250 total chunk column references**), including in-process loopback server in the same process.

## Empirical Measurements (Separate Memory Metrics, Honest `G9` Reporting)

| Metric | Isolated `MemoryChunkStore` | `SharedChunkPool` (SHA-256 Dedup) |
|---|---:|---:|
| Connect + Ingest Elapsed | 15406 ms | 13990 ms |
| Process RSS (before -> after) | 98.64 MB -> 337.02 MB | 338.41 MB -> 363.47 MB |
| Heap Used (before -> after) | 36.79 MB -> 84.88 MB | 88.71 MB -> 93.91 MB |
| External (before -> after) | 4.36 MB -> 58.99 MB | 58.99 MB -> 65.36 MB |
| ArrayBuffers Delta | 54.69 MB | 6.38 MB |
| Unique Shared Chunk Bases | N/A (1,250 copies) | **25** |
| Total Bot Column Refs | 1,250 | **1250** |
| Unique Base Bytes Stored | N/A | **0.05 MB** |
| Deduplicated Chunk Bytes Saved | 0.00 MB | **2.64 MB** (98.0%) |

> **G9 Honesty Note:** Total process RSS includes the in-process `LoopbackMcServer`, Node/V8 runtime, and 50 NMP TCP clients in addition to chunk storage. `deduplicatedBytesSaved` measures exact raw `map_chunk` payload bytes avoided via SHA-256 content addressing across identical hub chunks.
