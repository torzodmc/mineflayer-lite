# V5 Production-Router Capacity Report (`C16`, Gate `G6`)

- **Date:** 2026-12-26T17:20:58.491Z
- **Node:** v24.22.3 (win32/x64)
- **Protocol Version:** Minecraft 1.21.4 (real `PreProtodefRouter` + `PassiveStateRecorder` + 9 schema-valid chunks/bot + real `Tier0ControlPlane` + `BotPool`)
- **Honesty Note:** Loopback `LoopbackMcServer` runs in-process in this single-process benchmark, so RSS includes both server and client buffers plus retained native allocator pages after Worker termination (100% immediate OS RSS reclamation is NOT claimed).

| Bots (N) | Connect Time (ms) | Idle ΔRSS (MB) | Idle ΔRSS/Bot (MB) | Idle ΔHeapUsed (MB) | Post-Hydrate RSS (MB) | Post-Close RSS (MB) | Cold Hydrate Latency (ms) |
|---:|---:|---:|---:|---:|---:|---:|---|
| 1 | 910.3 | 56.82 | 56.82 | 27.71 | 214.85 | 215.27 | 816.6 |
| 10 | 1729.2 | 9.01 | 0.9 | -17.75 | 234.51 | 234.56 | 767.1, 751.8 |
| 25 | 3489.4 | 54.79 | 2.19 | 53.7 | 350.61 | 350.68 | 851.4, 779.8 |
| 50 | 6637.4 | 9.14 | 0.18 | -26.73 | 382.08 | 382.08 | 786.9, 744.2 |

## Raw Measurements (JSON)

```json
[
  {
    "botCount": 1,
    "connectElapsedMs": 910.3,
    "deltaRssIdleMb": 56.82,
    "deltaHeapIdleMb": 27.71,
    "deltaRssPerBotMb": 56.82,
    "hydrateLatenciesMs": [
      816.6
    ],
    "before": {
      "rssMb": 98.07,
      "heapUsedMb": 36.63,
      "heapTotalMb": 58.64,
      "externalMb": 4.35,
      "arrayBuffersMb": 0.33
    },
    "afterIdle": {
      "rssMb": 154.89,
      "heapUsedMb": 64.34,
      "heapTotalMb": 107.09,
      "externalMb": 5.56,
      "arrayBuffersMb": 1.6
    },
    "afterHydrate": {
      "rssMb": 214.85,
      "heapUsedMb": 65.49,
      "heapTotalMb": 107.09,
      "externalMb": 5.77,
      "arrayBuffersMb": 1.81
    },
    "afterClose": {
      "rssMb": 215.27,
      "heapUsedMb": 65.33,
      "heapTotalMb": 107.09,
      "externalMb": 5.77,
      "arrayBuffersMb": 1.81
    }
  },
  {
    "botCount": 10,
    "connectElapsedMs": 1729.2,
    "deltaRssIdleMb": 9.01,
    "deltaHeapIdleMb": -17.75,
    "deltaRssPerBotMb": 0.9,
    "hydrateLatenciesMs": [
      767.1,
      751.8
    ],
    "before": {
      "rssMb": 215.85,
      "heapUsedMb": 65.52,
      "heapTotalMb": 107.25,
      "externalMb": 5.77,
      "arrayBuffersMb": 1.81
    },
    "afterIdle": {
      "rssMb": 224.86,
      "heapUsedMb": 47.77,
      "heapTotalMb": 119.27,
      "externalMb": 11.37,
      "arrayBuffersMb": 7.41
    },
    "afterHydrate": {
      "rssMb": 234.51,
      "heapUsedMb": 51.64,
      "heapTotalMb": 119.27,
      "externalMb": 11.79,
      "arrayBuffersMb": 7.83
    },
    "afterClose": {
      "rssMb": 234.56,
      "heapUsedMb": 52.39,
      "heapTotalMb": 119.27,
      "externalMb": 11.79,
      "arrayBuffersMb": 7.83
    }
  },
  {
    "botCount": 25,
    "connectElapsedMs": 3489.4,
    "deltaRssIdleMb": 54.79,
    "deltaHeapIdleMb": 53.7,
    "deltaRssPerBotMb": 2.19,
    "hydrateLatenciesMs": [
      851.4,
      779.8
    ],
    "before": {
      "rssMb": 234.56,
      "heapUsedMb": 52.42,
      "heapTotalMb": 119.27,
      "externalMb": 11.79,
      "arrayBuffersMb": 7.83
    },
    "afterIdle": {
      "rssMb": 289.35,
      "heapUsedMb": 106.12,
      "heapTotalMb": 204.21,
      "externalMb": 39.1,
      "arrayBuffersMb": 35.14
    },
    "afterHydrate": {
      "rssMb": 350.61,
      "heapUsedMb": 114.31,
      "heapTotalMb": 204.21,
      "externalMb": 39.52,
      "arrayBuffersMb": 35.56
    },
    "afterClose": {
      "rssMb": 350.68,
      "heapUsedMb": 115.76,
      "heapTotalMb": 204.21,
      "externalMb": 39.52,
      "arrayBuffersMb": 35.56
    }
  },
  {
    "botCount": 50,
    "connectElapsedMs": 6637.4,
    "deltaRssIdleMb": 9.14,
    "deltaHeapIdleMb": -26.73,
    "deltaRssPerBotMb": 0.18,
    "hydrateLatenciesMs": [
      786.9,
      744.2
    ],
    "before": {
      "rssMb": 350.68,
      "heapUsedMb": 115.79,
      "heapTotalMb": 204.21,
      "externalMb": 39.52,
      "arrayBuffersMb": 35.56
    },
    "afterIdle": {
      "rssMb": 359.82,
      "heapUsedMb": 89.06,
      "heapTotalMb": 222.33,
      "externalMb": 47.8,
      "arrayBuffersMb": 43.84
    },
    "afterHydrate": {
      "rssMb": 382.08,
      "heapUsedMb": 103.58,
      "heapTotalMb": 222.58,
      "externalMb": 48.22,
      "arrayBuffersMb": 44.27
    },
    "afterClose": {
      "rssMb": 382.08,
      "heapUsedMb": 106.12,
      "heapTotalMb": 222.58,
      "externalMb": 48.22,
      "arrayBuffersMb": 44.27
    }
  }
]
```
