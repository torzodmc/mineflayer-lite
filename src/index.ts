export const PACKAGE_NAME = 'mineflayer-lite' as const
export const PACKAGE_VERSION = '0.3.0' as const

export * from './core/types.js'
export * from './core/errors.js'
export * from './core/version-matrix.js'
export * from './core/memory-accounting.js'
export * from './core/varint.js'
export * from './core/buffer-ownership.js'

export * from './tier0/schema-cache.js'
export * from './tier0/pre-protodef-router.js'
export * from './tier0/lite-nmp-client.js'
export * from './tier0/control-plane.js'
export * from './tier0/write-arbiter.js'
export * from './tier0/chat-service.js'

export * from './recorder/types.js'
export * from './recorder/manifest-codec.js'
export * from './recorder/chunk-store.js'
export * from './recorder/entity-store.js'
export * from './recorder/inventory-store.js'
export * from './recorder/state-recorder.js'

export * from './tier1/scoped-client-proxy.js'
export * from './tier1/component-parser.js'
export * from './tier1/hashed-slot.js'
export * from './tier1/modules/chat.js'
export * from './tier1/modules/chest.js'
export * from './tier1/modules/respawn.js'
export * from './tier1/modules/activity.js'
export * from './tier1/modules/interceptor.js'
export { createRespawnModule, type RespawnCapability, type RespawnStatus, type RespawnModuleOptions } from './tier1/modules/respawn.js'

export * from './transport/proxy-uri.js'
export * from './transport/srv-planner.js'
export * from './transport/raw-tunnel.js'
export * from './transport/auth-router.js'
export * from './transport/connection-supervisor.js'

export * from './bot/lite-bot.js'
