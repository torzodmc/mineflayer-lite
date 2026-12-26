import { ProtocolCapabilityError } from '../../core/errors.js'
import { getProtocolCapabilities } from '../../core/version-matrix.js'
import type { Seq, Tier1Module, WriteReceipt } from '../../core/types.js'
import type { Tier0ChatService } from '../../tier0/chat-service.js'
import {
  createComponentParser,
  type ComponentParserOptions,
  type ComponentView,
} from '../component-parser.js'

export interface ChatCapability {
  sendChat(text: string, options?: { signal?: AbortSignal }): Promise<WriteReceipt>
  runCommand(command: string, options?: { signal?: AbortSignal }): Promise<WriteReceipt>
}

export interface LiteChatEvent {
  readonly kind: 'system' | 'player' | 'disguised'
  readonly actionBar: boolean
  readonly epoch: string
  readonly sequence: bigint
  readonly packet: Readonly<Record<string, unknown>>
  readonly component?: ComponentView
  readonly plainMessage?: string
  readonly senderName?: ComponentView
  readonly targetName?: ComponentView
  readonly senderUuid?: string
  readonly globalIndex?: number
  readonly verified?: boolean
}

export interface ChatModuleOptions {
  readonly mode?: 'delegate' | 'unsigned-raw' | 'disabled'
  readonly readOnly?: boolean
  readonly parserOptions?: ComponentParserOptions
  readonly chatService?: Tier0ChatService
  readonly getCurrentSeq?: () => Seq
  readonly onMessage?: (event: LiteChatEvent) => void
}

export function createChatModule(options: ChatModuleOptions = {}): Tier1Module<ChatCapability> {
  const mode = options.readOnly ? 'disabled' : (options.mode ?? 'delegate')
  return {
    id: 'chat',
    capabilities: options.readOnly ? ['chat:read'] : ['chat:read', 'chat:write'],
    defaultCoexistence: options.readOnly ? 'read-only' : 'suspend',
    create(ctx) {
      const caps = getProtocolCapabilities(ctx.version)
      const parser = createComponentParser(options.parserOptions)
      let eventSeq = 0n

      const parseField = (val: unknown): ComponentView | undefined => {
        if (val === undefined || val === null) return undefined
        return caps.chatComponentsAreNbt ? parser.parseAnonymousNbt(val) : parser.parseNormalized(val)
      }

      ctx.client.on('system_chat', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        const ev: LiteChatEvent = Object.freeze({
          kind: 'system',
          actionBar: Boolean(p.isActionBar),
          epoch: ctx.epoch,
          sequence: ++eventSeq,
          packet: Object.freeze({ ...p }),
          component: parseField(p.content),
        })
        options.onMessage?.(ev)
      })

      ctx.client.on('player_chat', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        const ev: LiteChatEvent = Object.freeze({
          kind: 'player',
          actionBar: false,
          epoch: ctx.epoch,
          sequence: ++eventSeq,
          packet: Object.freeze({ ...p }),
          plainMessage: typeof p.plainMessage === 'string' ? p.plainMessage : undefined,
          component: parseField(p.unsignedChatContent),
          senderName: parseField(p.networkName),
          targetName: parseField(p.networkTargetName),
          senderUuid: typeof p.senderUuid === 'string' ? p.senderUuid : undefined,
          globalIndex: typeof p.globalIndex === 'number' ? p.globalIndex : undefined,
        })
        options.onMessage?.(ev)
      })

      ctx.client.on('profileless_chat', (raw: unknown) => {
        const p = (raw ?? {}) as Record<string, unknown>
        const ev: LiteChatEvent = Object.freeze({
          kind: 'disguised',
          actionBar: false,
          epoch: ctx.epoch,
          sequence: ++eventSeq,
          packet: Object.freeze({ ...p }),
          component: parseField(p.message),
          senderName: parseField(p.name),
          targetName: parseField(p.target),
        })
        options.onMessage?.(ev)
      })

      const ensureWritable = (signal?: AbortSignal) => {
        if (signal?.aborted || ctx.signal.aborted || ctx.client.state !== 'MOUNTED') {
          throw new ProtocolCapabilityError(`Chat module not mounted (state=${ctx.client.state})`, {
            epoch: ctx.epoch,
          })
        }
        if (mode === 'disabled') {
          throw new ProtocolCapabilityError('Chat module is read-only / outbound disabled', { epoch: ctx.epoch })
        }
        if (!options.chatService) {
          throw new ProtocolCapabilityError('Singular Tier0ChatService is not attached', { epoch: ctx.epoch })
        }
      }

      return {
        async sendChat(text: string, callOpts?: { signal?: AbortSignal }): Promise<WriteReceipt> {
          ensureWritable(callOpts?.signal)
          return options.chatService!.sendChat(text, mode, options.getCurrentSeq?.() ?? '0')
        },
        async runCommand(command: string, callOpts?: { signal?: AbortSignal }): Promise<WriteReceipt> {
          ensureWritable(callOpts?.signal)
          return options.chatService!.runCommand(command, mode, options.getCurrentSeq?.() ?? '0')
        },
      }
    },
  }
}
