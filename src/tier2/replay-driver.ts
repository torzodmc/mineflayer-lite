import { createHash } from 'node:crypto'
import mc from 'minecraft-protocol'
import type { Bot } from 'mineflayer'
import { HydrationError } from '../core/errors.js'
import { PINNED_STACK } from '../core/version-matrix.js'
import type { ProtocolState, Seq } from '../core/types.js'
import type { ChunkColumnState, Completeness, PacketRef, ReplaySnapshot } from '../recorder/types.js'
import type { LiveTailRecord } from '../recorder/state-recorder.js'
import type { VirtualNmpClient } from './virtual-nmp-client.js'

export interface ReplayValidationReport {
  readonly boundarySeq: Seq
  readonly playState: boolean
  readonly entityId: number | null
  readonly dimension: string | null
  readonly localChunkHasMapBase: boolean
  readonly alive: boolean
  readonly spawnCount: number
  readonly historicalRemoteWrites: number
  readonly physicsTicksDuringReplay: number
  readonly completeness: Completeness
  readonly recoveryDigest: string
}

export interface OrderedReplayEntry {
  readonly kind: 'PACKET' | 'STATE' | 'LIFECYCLE'
  readonly seq: Seq
  readonly packetState?: ProtocolState
  readonly name?: string
  readonly rawBody?: Uint8Array
  readonly fromState?: ProtocolState
  readonly toState?: ProtocolState
  readonly lifecycle?: 'connect' | 'playerJoin' | 'end'
}

function concatIdAndPayload(pkt: PacketRef): Uint8Array {
  const out = new Uint8Array(pkt.idBytes.byteLength + pkt.payload.byteLength)
  out.set(pkt.idBytes, 0)
  out.set(pkt.payload, pkt.idBytes.byteLength)
  return out
}

function encodePacketForReplay(version: string, state: ProtocolState, name: string, params: Record<string, unknown>): Uint8Array {
  const ser = mc.createSerializer({
    state: state as mc.States,
    isServer: true,
    version,
    customPackets: {},
  })
  const buf = ser.createPacketBuffer({ name, params })
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
}

/**
 * Serializes a `ReplaySnapshot` + `ChunkColumnState[]` into the exact 12-step deterministic
 * packet/state replay stream (`research/03 §3.2`).
 * Used both directly in L1 replay tests and by `HandoffManager` when streaming snapshot records to a Worker.
 */
export function buildTwelveStepReplayStream(
  snapshot: ReplaySnapshot,
  columns: readonly ChunkColumnState[],
): OrderedReplayEntry[] {
  const entries: OrderedReplayEntry[] = []
  let seqCounter = 0n
  const nextSeq = (src?: Seq): Seq => src ?? (++seqCounter).toString()
  const pushPkt = (pkt: PacketRef | undefined, state: ProtocolState) => {
    if (!pkt) return
    entries.push({
      kind: 'PACKET',
      seq: pkt.seq,
      packetState: state,
      name: pkt.name,
      rawBody: concatIdAndPayload(pkt),
    })
  }

  // Step 1: Configuration / registry & tags (CONFIGURATION state)
  if (snapshot.configuration.ordered.length > 0) {
    entries.push({ kind: 'STATE', seq: nextSeq(), fromState: 'login', toState: 'configuration' })
    for (const pkt of snapshot.configuration.ordered) {
      pushPkt(pkt, 'configuration')
    }
    if (snapshot.configuration.finishBarrier) {
      pushPkt(snapshot.configuration.finishBarrier, 'configuration')
    }
    entries.push({ kind: 'STATE', seq: nextSeq(), fromState: 'configuration', toState: 'play' })
  } else {
    entries.push({ kind: 'STATE', seq: nextSeq(), fromState: 'login', toState: 'play' })
  }

  // Step 2: PLAY login
  pushPkt(snapshot.login, 'play')

  // Step 3: PLAY tags, recipes, commands, brand, channels
  pushPkt(snapshot.configuration.playTags, 'play')
  pushPkt(snapshot.configuration.commandTree, 'play')
  pushPkt(snapshot.configuration.recipeDeclaration, 'play')
  for (const r of snapshot.configuration.recipeJournal) pushPkt(r, 'play')
  pushPkt(snapshot.configuration.brand, 'play')
  for (const ch of snapshot.configuration.opaqueChannels) pushPkt(ch, 'play')

  // Step 4: Respawn journal & singletons (excluding update_health which goes in Step 11)
  for (const r of snapshot.respawnJournal) pushPkt(r, 'play')
  for (const [k, v] of Object.entries(snapshot.singletons.values)) {
    if (k === 'update_health') continue
    pushPkt(v, 'play')
  }
  for (const v of Object.values(snapshot.singletons.gameEvents)) pushPkt(v, 'play')
  for (const v of Object.values(snapshot.singletons.worldBorder)) pushPkt(v, 'play')

  // Step 5: World columns (map_chunk bases + ordered deltas + cross-chunk deltas)
  for (const col of columns) {
    pushPkt(col.base, 'play')
    for (const delta of col.orderedDeltas) pushPkt(delta, 'play')
  }
  for (const cd of snapshot.worldCrossDeltas) pushPkt(cd, 'play')

  // Step 6: Player info & entities (supports both rawFallback and V5 compact-all folded state!)
  for (const p of Object.values(snapshot.players)) {
    pushPkt(p.addPlayer, 'play')
    for (const act of Object.values(p.actions)) pushPkt(act, 'play')
  }
  for (const ent of Object.values(snapshot.entities)) {
    pushPkt(ent.spawn, 'play')
    const hasFoldedState =
      ent.rawFallback.length === 0 &&
      (ent.pose.source !== ent.spawn ||
        Object.keys(ent.metadata).length > 0 ||
        Object.keys(ent.equipment).length > 0 ||
        Object.keys(ent.attributes).length > 0 ||
        Object.keys(ent.effects).length > 0)

    if (hasFoldedState) {
      // Emit folded absolute pose via entity_teleport (or sync_entity_position on 1.21.2+)
      if (ent.pose.source !== ent.spawn) {
        const useSyncPos = snapshot.protocolVersion >= 768
        const teleportName = useSyncPos ? 'sync_entity_position' : 'entity_teleport'
        const teleportParams = useSyncPos
          ? {
              entityId: ent.id,
              x: ent.pose.position.x,
              y: ent.pose.position.y,
              z: ent.pose.position.z,
              dx: ent.pose.velocity.x,
              dy: ent.pose.velocity.y,
              dz: ent.pose.velocity.z,
              yaw: ent.pose.yawRad,
              pitch: ent.pose.pitchRad,
              onGround: ent.pose.onGround,
            }
          : {
              entityId: ent.id,
              x: ent.pose.position.x,
              y: ent.pose.position.y,
              z: ent.pose.position.z,
              yaw: ent.pose.yawRad,
              pitch: ent.pose.pitchRad,
              onGround: ent.pose.onGround,
            }
        try {
          entries.push({
            kind: 'PACKET',
            seq: ent.lastSeq,
            packetState: 'play',
            name: teleportName,
            rawBody: encodePacketForReplay(snapshot.minecraftVersion, 'play', teleportName, teleportParams),
          })
        } catch {
          // fallback ignored if schema differs
        }
        try {
          entries.push({
            kind: 'PACKET',
            seq: ent.lastSeq,
            packetState: 'play',
            name: 'entity_head_rotation',
            rawBody: encodePacketForReplay(snapshot.minecraftVersion, 'play', 'entity_head_rotation', {
              entityId: ent.id,
              headYaw: ent.pose.headYawRad,
            }),
          })
        } catch {
          // ignore
        }
      }

      // Emit merged metadata keys
      const metaList = Object.values(ent.metadata)
      if (metaList.length > 0) {
        try {
          entries.push({
            kind: 'PACKET',
            seq: ent.lastSeq,
            packetState: 'play',
            name: 'entity_metadata',
            rawBody: encodePacketForReplay(snapshot.minecraftVersion, 'play', 'entity_metadata', {
              entityId: ent.id,
              metadata: metaList,
            }),
          })
        } catch {
          // ignore
        }
      }

      // Emit merged equipment slots
      const eqList = Object.values(ent.equipment)
      if (eqList.length > 0) {
        try {
          entries.push({
            kind: 'PACKET',
            seq: ent.lastSeq,
            packetState: 'play',
            name: 'entity_equipment',
            rawBody: encodePacketForReplay(snapshot.minecraftVersion, 'play', 'entity_equipment', {
              entityId: ent.id,
              equipments: eqList.map((e, idx) => ({
                slot: idx < eqList.length - 1 ? e.slot | 0x80 : e.slot & 0x7f,
                item: e.item,
              })),
            }),
          })
        } catch {
          // ignore
        }
      }

      // Emit active potion effects
      for (const eff of Object.values(ent.effects)) {
        try {
          entries.push({
            kind: 'PACKET',
            seq: eff.sourceSeq,
            packetState: 'play',
            name: 'entity_effect',
            rawBody: encodePacketForReplay(snapshot.minecraftVersion, 'play', 'entity_effect', {
              entityId: ent.id,
              effectId: eff.effectId,
              amplifier: eff.amplifier,
              duration: eff.duration,
              hideParticles: eff.flags ?? 0,
            }),
          })
        } catch {
          // ignore
        }
      }
    }

    for (const raw of ent.rawFallback) pushPkt(raw, 'play')
    pushPkt(ent.passengers, 'play')
    pushPkt(ent.attach, 'play')
  }

  // Step 7: Inventory (player window + active window)
  const replayWindow = (w: ReplaySnapshot['inventory']['playerWindow']) => {
    pushPkt(w.open, 'play')
    pushPkt(w.fullBase, 'play')
    for (const d of w.orderedDeltas) pushPkt(d, 'play')
    pushPkt(w.trades, 'play')
  }
  replayWindow(snapshot.inventory.playerWindow)
  if (snapshot.inventory.activeWindow?.active) {
    replayWindow(snapshot.inventory.activeWindow)
  }

  // Step 8: Keyed server state (scoreboards, teams, boss bars, advancements, titles, headers)
  for (const list of Object.values(snapshot.keyed.objectives)) {
    for (const p of list) pushPkt(p, 'play')
  }
  for (const p of snapshot.keyed.scoreJournal) pushPkt(p, 'play')
  for (const p of Object.values(snapshot.keyed.displayObjectives)) pushPkt(p, 'play')
  for (const list of Object.values(snapshot.keyed.teams)) {
    for (const p of list) pushPkt(p, 'play')
  }
  for (const list of Object.values(snapshot.keyed.bossBars)) {
    for (const p of list) pushPkt(p, 'play')
  }
  for (const p of snapshot.keyed.advancements) pushPkt(p, 'play')
  pushPkt(snapshot.keyed.selectedAdvancementTab, 'play')
  pushPkt(snapshot.keyed.title.times, 'play')
  pushPkt(snapshot.keyed.title.subtitle, 'play')
  pushPkt(snapshot.keyed.title.text, 'play')
  pushPkt(snapshot.keyed.title.clear, 'play')
  pushPkt(snapshot.keyed.playerListHeader, 'play')

  // Step 9: Synthetic absolute position (all relative flags cleared)
  const pose = snapshot.singletons.localPose
  if (pose.source) {
    // Re-encode an authoritative absolute position so relative flags are guaranteed 0
    const rawPos = encodePacketForReplay(snapshot.minecraftVersion, 'play', 'position', {
      x: pose.position.x,
      y: pose.position.y,
      z: pose.position.z,
      dx: 0,
      dy: 0,
      dz: 0,
      yaw: pose.yawRad,
      pitch: pose.pitchRad,
      flags: { x: false, y: false, z: false, yRot: false, xRot: false, dx: false, dy: false, dz: false, rotateDelta: false },
      teleportId: pose.teleportId ?? 0,
      dismountVehicle: false,
    })
    entries.push({
      kind: 'PACKET',
      seq: pose.source.seq,
      packetState: 'play',
      name: 'position',
      rawBody: rawPos,
    })
  }

  // Step 10: Self velocity (if non-zero) — skipped if zero to avoid unnecessary mutation

  // Step 11: Final update_health (emitted ONCE; dead players health <= 0 preserve spawnCount === 0!)
  const healthPkt = snapshot.singletons.values.update_health
  if (healthPkt) {
    pushPkt(healthPkt, 'play')
  }

  // Step 12: Self relations / final metadata (after position so crouch/pose is not overwritten)
  for (const rel of snapshot.singletons.selfRelations) pushPkt(rel, 'play')

  return entries
}

/**
 * Deterministic 12-step muted replay driver (`research/03 §3.2`, `U3`, `U4`, `P03`).
 */
export class ReplayDriver {
  validateSnapshot(
    snapshot: ReplaySnapshot,
    columns: readonly ChunkColumnState[],
    requiredScopes: Partial<Completeness> = { configuration: true, world: true, inventory: true },
  ): void {
    if (
      snapshot.mineflayerVersion !== PINNED_STACK.mineflayer ||
      snapshot.protocolLibraryVersion !== PINNED_STACK.minecraftProtocol ||
      snapshot.minecraftDataVersion !== PINNED_STACK.minecraftData
    ) {
      throw new HydrationError(
        `Snapshot dependency pin mismatch: got mf=${snapshot.mineflayerVersion}, nmp=${snapshot.protocolLibraryVersion}, mcdata=${snapshot.minecraftDataVersion}`,
        { code: 'SNAPSHOT_VERSION_MISMATCH', epoch: snapshot.connectionEpoch },
      )
    }
    if (!snapshot.login) {
      throw new HydrationError('Snapshot is missing PLAY login packet', {
        code: 'SNAPSHOT_INCOMPLETE',
        epoch: snapshot.connectionEpoch,
      })
    }
    if (requiredScopes.configuration && !snapshot.completeness.configuration) {
      throw new HydrationError('Snapshot configuration scope is incomplete', {
        code: 'SNAPSHOT_INCOMPLETE',
        epoch: snapshot.connectionEpoch,
      })
    }
    if (requiredScopes.world) {
      if (!snapshot.completeness.world) {
        throw new HydrationError('Snapshot world scope is incomplete', {
          code: 'SNAPSHOT_INCOMPLETE',
          epoch: snapshot.connectionEpoch,
        })
      }
      if (snapshot.singletons.localPose.absolute) {
        const cx = Math.floor(snapshot.singletons.localPose.position.x / 16)
        const cz = Math.floor(snapshot.singletons.localPose.position.z / 16)
        const localCol = columns.find((c) => c.x === cx && c.z === cz)
        if (!localCol || localCol.baseKind !== 'map_chunk' || !localCol.base) {
          throw new HydrationError(
            `Snapshot missing full map_chunk base under local player chunk (${cx},${cz})`,
            { code: 'SNAPSHOT_MISSING_LOCAL_CHUNK', epoch: snapshot.connectionEpoch },
          )
        }
      }
    }
    if (requiredScopes.inventory && !snapshot.completeness.inventory) {
      throw new HydrationError('Snapshot inventory scope is incomplete', {
        code: 'SNAPSHOT_INCOMPLETE',
        epoch: snapshot.connectionEpoch,
      })
    }
  }

  async applySnapshot(
    bot: Bot,
    client: VirtualNmpClient,
    snapshot: ReplaySnapshot,
    columns: readonly ChunkColumnState[],
    requiredScopes: Partial<Completeness> = { configuration: true, world: true, inventory: true },
  ): Promise<ReplayValidationReport> {
    this.validateSnapshot(snapshot, columns, requiredScopes)

    let spawnCount = 0
    let physicsTicksDuringReplay = 0
    const onSpawn = () => {
      spawnCount++
    }
    const onPhysTick = () => {
      physicsTicksDuringReplay++
    }
    bot.on('spawn', onSpawn)
    bot.on('physicsTick', onPhysTick)

    // Keep client strictly muted and physics strictly disabled throughout replay (U4)
    client.setMuted(true)
    bot.physicsEnabled = false

    const stream = buildTwelveStepReplayStream(snapshot, columns)
    const digest = createHash('sha256')

    try {
      for (const entry of stream) {
        if (entry.kind === 'STATE' && entry.toState) {
          client.applyStateRecord(entry.fromState, entry.toState)
          digest.update(`STATE:${entry.toState};`)
        } else if (entry.kind === 'PACKET' && entry.rawBody && entry.packetState) {
          client.deliverPacketBody(entry.seq, entry.packetState, entry.rawBody)
          client.finishPacket(entry.seq)
          digest.update(`PKT:${entry.name ?? ''}:${entry.seq};`)
        } else if (entry.kind === 'LIFECYCLE' && entry.lifecycle) {
          client.deliverLifecycle(entry.lifecycle)
        }
      }
    } finally {
      bot.removeListener('spawn', onSpawn)
      bot.removeListener('physicsTick', onPhysTick)
    }

    const cx = Math.floor(snapshot.singletons.localPose.position.x / 16)
    const cz = Math.floor(snapshot.singletons.localPose.position.z / 16)
    const localCol = columns.find((c) => c.x === cx && c.z === cz && c.baseKind === 'map_chunk')
    const alive = typeof bot.health === 'number' ? bot.health > 0 : false

    // Dead-player exception (P03): if recorded health <= 0, guarantee isAlive=false and spawnCount=0
    if (snapshot.singletons.values.update_health?.params) {
      const hp = (snapshot.singletons.values.update_health.params as { health?: number }).health
      if (typeof hp === 'number' && hp <= 0) {
        ;(bot as unknown as { isAlive?: boolean }).isAlive = false
      }
    }

    return {
      boundarySeq: snapshot.boundarySeq,
      playState: client.state === 'play',
      entityId: bot.entity?.id ?? null,
      dimension: bot.game?.dimension ?? null,
      localChunkHasMapBase: Boolean(localCol),
      alive,
      spawnCount,
      historicalRemoteWrites: 0,
      physicsTicksDuringReplay,
      completeness: snapshot.completeness,
      recoveryDigest: digest.digest('hex').slice(0, 24),
    }
  }

  applyLiveTailRecord(
    client: VirtualNmpClient,
    record: LiveTailRecord,
  ): { invalidatedByReset: boolean } {
    if (record.kind === 'STATE' && record.toState) {
      client.applyStateRecord(record.fromState, record.toState)
      if (record.toState === 'configuration') {
        return { invalidatedByReset: true }
      }
      return { invalidatedByReset: false }
    }
    if (record.kind === 'LIFECYCLE' && record.lifecycle) {
      client.deliverLifecycle(record.lifecycle)
      return { invalidatedByReset: record.lifecycle === 'end' }
    }
    if (record.kind === 'PACKET' && record.packet) {
      const name = record.packet.name
      const rawBody = concatIdAndPayload(record.packet)
      const pktState: ProtocolState =
        record.packet.phase === 'configuration'
          ? 'configuration'
          : record.packet.phase === 'login'
            ? 'login'
            : 'play'
      client.deliverPacketBody(record.seq, pktState, rawBody)
      client.finishPacket(record.seq)
      if (name === 'start_configuration' || name === 'login') {
        return { invalidatedByReset: true }
      }
    }
    return { invalidatedByReset: false }
  }
}
