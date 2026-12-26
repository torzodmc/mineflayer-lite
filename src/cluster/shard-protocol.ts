import type { ModuleRef } from '../tasks.js'

export interface SerializableBotConnectSpec {
  readonly botId: string
  readonly host: string
  readonly port?: number
  readonly username: string
  readonly version: string
  readonly auth: 'offline' | 'microsoft' | 'mojang'
  readonly accountKey?: string
  readonly baseProfilesDir?: string
  readonly proxyUri?: string
  readonly directFallbackPolicy?: 'never' | 'explicit-allow'
  readonly allowSrv?: boolean
  readonly timeoutMs?: number
}

export type ParentToShardMessage =
  | {
      readonly kind: 'SHARD_CONNECT_BOT'
      readonly reqId: string
      readonly spec: SerializableBotConnectSpec
    }
  | {
      readonly kind: 'SHARD_DISCONNECT_BOT'
      readonly reqId: string
      readonly botId: string
      readonly reason?: string
    }
  | {
      readonly kind: 'SHARD_SUBMIT_TASK'
      readonly reqId: string
      readonly botId: string
      readonly ref: ModuleRef<unknown>
      readonly args: unknown
    }
  | {
      readonly kind: 'SHARD_GET_METRICS'
      readonly reqId: string
    }
  | {
      readonly kind: 'SHARD_DRAIN'
      readonly reqId: string
      readonly timeoutMs: number
    }

export type ShardToParentMessage =
  | {
      readonly kind: 'SHARD_HELLO'
      readonly shardId: string
      readonly pid: number
    }
  | {
      readonly kind: 'SHARD_RESPONSE'
      readonly reqId: string
      readonly ok: boolean
      readonly value?: unknown
      readonly error?: { readonly name: string; readonly message: string; readonly code?: string }
    }
  | {
      readonly kind: 'SHARD_STATS'
      readonly shardId: string
      readonly pid: number
      readonly botIds: readonly string[]
      readonly rssBytes: number
      readonly heapUsedBytes: number
      readonly activeWorkers: number
      readonly queuedTasks: number
    }
  | {
      readonly kind: 'SHARD_BOT_EVENT'
      readonly shardId: string
      readonly botId: string
      readonly eventType: string
      readonly detail?: unknown
    }
  | {
      readonly kind: 'SHARD_DRAINED'
      readonly reqId: string
      readonly shardId: string
    }
