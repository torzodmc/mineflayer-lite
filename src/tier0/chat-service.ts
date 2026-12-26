import { randomBytes, createSign } from 'node:crypto'
import type { EventEmitter } from 'node:events'
import { ProtocolCapabilityError, PayloadBudgetError } from '../core/errors.js'
import { getProtocolCapabilities, type ProtocolCapabilities } from '../core/version-matrix.js'
import type { EpochId, Seq, WriteReceipt } from '../core/types.js'
import type { ChatProtocolState } from '../recorder/types.js'
import type { WriteArbiter } from './write-arbiter.js'

export interface ChatSigningContext {
  readonly profileUuid: string
  readonly sessionUuid: string
  readonly privateKeyPem: string
}

export interface Tier0ChatServiceOptions {
  readonly epoch: EpochId
  readonly version: string
  readonly arbiter: WriteArbiter
  readonly signingContext?: ChatSigningContext
  readonly ackBatchThreshold?: number
}

interface LastSeenEntry {
  readonly signature: Uint8Array
  pending: boolean
}

/**
 * Computes Minecraft 1.21.5+ last-seen checksum (Java Arrays.hashCode * 31 over signatures, 0 coerced to 1).
 * Mirrors minecraft-protocol@1.68.0:src/datatypes/checksums.js:L1-L20.
 */
export function computeLastSeenChecksum(signatures: readonly Uint8Array[]): number {
  let acc = 1
  for (const sig of signatures) {
    let h = 1
    for (let i = 0; i < sig.byteLength; i++) {
      // Signed 8-bit byte matching Java byte[]
      const b = sig[i]! > 127 ? sig[i]! - 256 : sig[i]!
      h = Math.imul(31, h) + b
    }
    acc = Math.imul(31, acc) + (h | 0)
  }
  const byte = acc & 0xff
  return byte === 0 ? 1 : byte
}

function uuidToBytes(uuid: string): Uint8Array {
  const hex = uuid.replace(/-/g, '')
  if (hex.length !== 32) {
    throw new PayloadBudgetError(`Invalid UUID for chat signing: ${uuid}`)
  }
  return Uint8Array.from(Buffer.from(hex, 'hex'))
}

/**
 * Singular Tier 0 chat & command service.
 * Owns the single last-seen invalidation ring (capacity 20), signature cache (128),
 * report history (1024), session index, and 1.21.5+ checksum across Tier 0, Tier 1, and Tier 2.
 */
export class Tier0ChatService {
  readonly epoch: EpochId
  readonly version: string
  readonly caps: ProtocolCapabilities
  private readonly arbiter: WriteArbiter
  private readonly signingContext?: ChatSigningContext
  private readonly ackBatchThreshold: number

  private sessionIndex = 0
  private lastChatSignature?: Uint8Array
  private pendingAckCount = 0
  private readonly lastSeenRing: Array<LastSeenEntry | null> = new Array(20).fill(null)
  private readonly signatureCache: Array<Uint8Array | undefined> = new Array(128).fill(undefined)
  private signatureCacheIndex = 0
  private readonly history: Array<Record<string, unknown>> = []
  private readonly signedCommandArgs = new Map<string, string[]>()
  private readonly players: ChatProtocolState['players'] = {}
  private reqCounter = 0

  private client: EventEmitter | null = null
  private readonly boundHandlers: Array<[string, (...args: unknown[]) => void]> = []

  constructor(options: Tier0ChatServiceOptions) {
    this.epoch = options.epoch
    this.version = options.version
    this.caps = getProtocolCapabilities(options.version)
    this.arbiter = options.arbiter
    this.signingContext = options.signingContext
    this.ackBatchThreshold = options.ackBatchThreshold ?? 64
  }

  attach(client: EventEmitter): void {
    this.client = client
    const listen = (ev: string, fn: (...args: unknown[]) => void) => {
      client.on(ev, fn)
      this.boundHandlers.push([ev, fn])
    }

    listen('player_chat', (raw: unknown) => {
      const p = raw as {
        signature?: Uint8Array | Buffer
        senderUuid?: string
        plainMessage?: string
        timestamp?: bigint | number
      }
      if (p?.signature instanceof Uint8Array && p.signature.byteLength > 0) {
        const sigCopy = new Uint8Array(p.signature)
        this.pushLastSeen(sigCopy)
        this.signatureCache[this.signatureCacheIndex] = sigCopy
        this.signatureCacheIndex = (this.signatureCacheIndex + 1) % 128
        this.history.push({
          senderUuid: p.senderUuid ?? '',
          plainMessage: p.plainMessage ?? '',
          timestamp: typeof p.timestamp === 'bigint' ? p.timestamp.toString() : String(p.timestamp ?? 0),
        })
        if (this.history.length > 1024) this.history.shift()

        this.pendingAckCount++
        if (this.pendingAckCount >= this.ackBatchThreshold) {
          const count = this.pendingAckCount
          this.pendingAckCount = 0
          this.arbiter.submitReserved('message_acknowledgement', { count }, '0')
        }
      }
    })

    listen('declare_commands', (raw: unknown) => {
      const p = raw as { nodes?: Array<{ flags?: { node_type?: number }; extraNodeData?: { name?: string; parser?: string }; children?: number[] }> }
      if (!Array.isArray(p?.nodes)) return
      this.signedCommandArgs.clear()
      const nodes = p.nodes
      const root = nodes[0]
      if (!root?.children) return
      for (const cmdIdx of root.children) {
        const cmdNode = nodes[cmdIdx]
        const cmdName = cmdNode?.extraNodeData?.name
        if (!cmdName) continue
        const signable: string[] = []
        const queue = [...(cmdNode.children ?? [])]
        const visited = new Set<number>()
        while (queue.length > 0) {
          const idx = queue.shift()!
          if (visited.has(idx)) continue
          visited.add(idx)
          const node = nodes[idx]
          if (!node) continue
          if (node.extraNodeData?.parser === 'minecraft:message' && node.extraNodeData.name) {
            signable.push(node.extraNodeData.name)
          }
          if (node.children) queue.push(...node.children)
        }
        if (signable.length > 0) {
          this.signedCommandArgs.set(cmdName, signable)
        }
      }
    })
  }

  dispose(): void {
    if (this.client) {
      for (const [ev, fn] of this.boundHandlers) {
        this.client.removeListener(ev, fn)
      }
    }
    this.boundHandlers.length = 0
    this.client = null
  }

  get canSign(): boolean {
    return this.signingContext !== undefined
  }

  async sendChat(
    text: string,
    mode: 'delegate' | 'unsigned-raw' | 'disabled',
    afterIn: Seq,
    reqMeta: { generation?: bigint; mountId?: string; requireSigned?: boolean } = {},
  ): Promise<WriteReceipt> {
    if (mode === 'disabled') {
      throw new ProtocolCapabilityError('Chat sending is disabled', { epoch: this.epoch })
    }
    if (text.length === 0) {
      throw new PayloadBudgetError('Chat message must not be empty', { epoch: this.epoch })
    }
    if (text.startsWith('/')) {
      return this.runCommand(text, mode, afterIn, reqMeta)
    }

    const wantSigned = mode === 'delegate' && this.canSign
    if (reqMeta.requireSigned && !wantSigned) {
      throw new ProtocolCapabilityError('Signed chat requested but signing context is unavailable', {
        epoch: this.epoch,
      })
    }

    const { acknowledged, signatures, offset } = this.collectAcknowledgements()
    const timestamp = BigInt(Date.now())
    const salt = randomBytes(8).readBigInt64BE(0)

    let signature: Buffer | undefined
    if (wantSigned && this.signingContext) {
      signature = this.signMessage(text, timestamp, salt, signatures)
      this.lastChatSignature = new Uint8Array(signature)
      this.sessionIndex++
    }

    const params: Record<string, unknown> = {
      message: text,
      timestamp,
      salt,
      signature,
      offset,
      acknowledged,
    }
    if (this.caps.chatHasChecksum) {
      params.checksum = computeLastSeenChecksum(signatures)
    }

    const disp = this.arbiter.submitApplication(
      {
        epoch: this.epoch,
        generation: reqMeta.generation,
        mountId: reqMeta.mountId,
        state: 'play',
        requestId: `chat-${++this.reqCounter}`,
        name: 'chat_message',
        params,
        recoverySummary: { kind: 'chat_message', signed: wantSigned },
      },
      afterIn,
    )

    if (disp.status !== 'accepted' || disp.ordinal === undefined) {
      throw new ProtocolCapabilityError(`Chat write rejected by arbiter: ${disp.reasonCode ?? 'unknown'}`, {
        epoch: this.epoch,
      })
    }

    this.pendingAckCount = 0
    return {
      epoch: this.epoch,
      sequence: disp.ordinal,
      packetName: 'chat_message',
      signed: wantSigned ? 'yes' : 'no',
      remoteDisposition: 'accepted',
    }
  }

  async runCommand(
    rawCommand: string,
    mode: 'delegate' | 'unsigned-raw' | 'disabled',
    afterIn: Seq,
    reqMeta: { generation?: bigint; mountId?: string; requireSigned?: boolean } = {},
  ): Promise<WriteReceipt> {
    if (mode === 'disabled') {
      throw new ProtocolCapabilityError('Command execution is disabled', { epoch: this.epoch })
    }
    const command = rawCommand.startsWith('/') ? rawCommand.slice(1) : rawCommand
    if (command.trim().length === 0) {
      throw new PayloadBudgetError('Command must not be empty', { epoch: this.epoch })
    }

    const wantSigned = mode === 'delegate' && this.canSign
    if (reqMeta.requireSigned && !wantSigned) {
      throw new ProtocolCapabilityError('Signed command requested but signing context is unavailable', {
        epoch: this.epoch,
      })
    }

    let packetName: string
    let params: Record<string, unknown>

    if (this.caps.signedCommandSplit && !wantSigned) {
      // 1.20.5–26.1 unsigned command has ONLY `{ command }`
      packetName = 'chat_command'
      params = { command }
    } else {
      const { acknowledged, signatures, offset } = this.collectAcknowledgements()
      const timestamp = BigInt(Date.now())
      const salt = randomBytes(8).readBigInt64BE(0)
      const argumentSignatures: Array<{ argumentName: string; signature: Buffer }> = []

      if (wantSigned && this.signingContext) {
        const parts = command.split(' ')
        const cmdName = parts[0] ?? ''
        const signableNames = this.signedCommandArgs.get(cmdName) ?? []
        const argSlice = parts.slice(1).join(' ')
        for (const argName of signableNames) {
          if (argSlice.length > 0) {
            const sig = this.signMessage(argSlice, timestamp, salt, signatures)
            argumentSignatures.push({ argumentName: argName, signature: sig })
            this.lastChatSignature = new Uint8Array(sig)
            this.sessionIndex++
          }
        }
      }

      packetName = this.caps.signedCommandSplit ? 'chat_command_signed' : 'chat_command'
      params = {
        command,
        timestamp,
        salt,
        argumentSignatures,
        messageCount: offset,
        acknowledged,
      }
      if (this.caps.chatHasChecksum) {
        params.checksum = computeLastSeenChecksum(signatures)
      }
      this.pendingAckCount = 0
    }

    const disp = this.arbiter.submitApplication(
      {
        epoch: this.epoch,
        generation: reqMeta.generation,
        mountId: reqMeta.mountId,
        state: 'play',
        requestId: `cmd-${++this.reqCounter}`,
        name: packetName,
        params,
        recoverySummary: { kind: packetName, signed: wantSigned },
      },
      afterIn,
    )

    if (disp.status !== 'accepted' || disp.ordinal === undefined) {
      throw new ProtocolCapabilityError(`Command write rejected by arbiter: ${disp.reasonCode ?? 'unknown'}`, {
        epoch: this.epoch,
      })
    }

    return {
      epoch: this.epoch,
      sequence: disp.ordinal,
      packetName,
      signed: wantSigned ? 'yes' : 'no',
      remoteDisposition: 'accepted',
    }
  }

  exportState(): ChatProtocolState {
    return {
      authContextRef: this.signingContext ? `session:${this.signingContext.sessionUuid}` : undefined,
      session: this.signingContext
        ? { uuid: this.signingContext.sessionUuid, index: this.sessionIndex }
        : undefined,
      lastChatSignature: this.lastChatSignature ? new Uint8Array(this.lastChatSignature) : undefined,
      players: { ...this.players },
      lastSeen: {
        kind: 'invalidation-20',
        offset: 0,
        pending: this.pendingAckCount,
        entries: this.lastSeenRing.map((e) =>
          e ? { signature: Buffer.from(e.signature).toString('base64'), pending: e.pending } : null,
        ),
      },
      signatureCache: {
        capacity: 128,
        index: this.signatureCacheIndex,
        entries: this.signatureCache.map((e) => (e ? new Uint8Array(e) : undefined)),
      },
      history: {
        capacity: 1024,
        entries: this.history.map((h) => ({ ...h })),
      },
      lastPreviewRequestId: 0,
    }
  }

  restoreState(state: ChatProtocolState): void {
    if (state.session) {
      this.sessionIndex = state.session.index
    }
    this.lastChatSignature = state.lastChatSignature ? new Uint8Array(state.lastChatSignature) : undefined
    this.pendingAckCount = state.lastSeen.pending
    this.lastSeenRing.fill(null)
    for (let i = 0; i < Math.min(20, state.lastSeen.entries.length); i++) {
      const entry = state.lastSeen.entries[i]
      if (entry && typeof entry.signature === 'string') {
        this.lastSeenRing[i] = {
          signature: Uint8Array.from(Buffer.from(entry.signature, 'base64')),
          pending: Boolean(entry.pending),
        }
      }
    }
    this.signatureCacheIndex = state.signatureCache.index % 128
    for (let i = 0; i < 128; i++) {
      const s = state.signatureCache.entries[i]
      this.signatureCache[i] = s ? new Uint8Array(s) : undefined
    }
    this.history.length = 0
    for (const h of state.history.entries.slice(-1024)) {
      this.history.push({ ...h })
    }
  }

  private pushLastSeen(sig: Uint8Array): void {
    // Shift ring (newest at index 0, capacity 20)
    for (let i = 19; i > 0; i--) {
      this.lastSeenRing[i] = this.lastSeenRing[i - 1]!
    }
    this.lastSeenRing[0] = { signature: sig, pending: false }
  }

  private collectAcknowledgements(): {
    acknowledged: Buffer
    signatures: Uint8Array[]
    offset: number
  } {
    const bitset = Buffer.alloc(3, 0)
    const signatures: Uint8Array[] = []
    for (let i = 0; i < 20; i++) {
      const entry = this.lastSeenRing[i]
      if (entry && !entry.pending) {
        bitset[i >> 3]! |= 1 << (i & 7)
        signatures.push(entry.signature)
      }
    }
    return {
      acknowledged: bitset,
      signatures,
      offset: this.pendingAckCount,
    }
  }

  private signMessage(
    message: string,
    timestampMs: bigint,
    salt: bigint,
    lastSeenSignatures: readonly Uint8Array[],
  ): Buffer {
    if (!this.signingContext) {
      throw new ProtocolCapabilityError('No signing context available', { epoch: this.epoch })
    }
    const signer = createSign('RSA-SHA256')
    const header = Buffer.alloc(4)
    header.writeInt32BE(1, 0)
    signer.update(header)
    signer.update(uuidToBytes(this.signingContext.profileUuid))
    signer.update(uuidToBytes(this.signingContext.sessionUuid))
    const idxBuf = Buffer.alloc(4)
    idxBuf.writeInt32BE(this.sessionIndex, 0)
    signer.update(idxBuf)
    const saltBuf = Buffer.alloc(8)
    saltBuf.writeBigInt64BE(salt, 0)
    signer.update(saltBuf)
    const tsSecBuf = Buffer.alloc(8)
    tsSecBuf.writeBigInt64BE(timestampMs / 1000n, 0)
    signer.update(tsSecBuf)
    const msgBytes = Buffer.from(message, 'utf8')
    const lenBuf = Buffer.alloc(4)
    lenBuf.writeInt32BE(msgBytes.byteLength, 0)
    signer.update(lenBuf)
    signer.update(msgBytes)
    const countBuf = Buffer.alloc(4)
    countBuf.writeInt32BE(lastSeenSignatures.length, 0)
    signer.update(countBuf)
    for (const sig of lastSeenSignatures) {
      signer.update(sig)
    }
    return signer.sign(this.signingContext.privateKeyPem)
  }
}
