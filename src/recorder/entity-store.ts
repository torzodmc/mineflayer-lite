import { ProtocolCapabilityError } from '../core/errors.js'
import { cloneExactView } from '../core/buffer-ownership.js'
import { readLeadingVarIntEntityId } from '../core/varint.js'
import type { EntityId } from '../core/types.js'
import type { EntityState, PacketRef, PlayerInfoState } from './types.js'

export type EntityRecordMode = 'none' | 'raw-journal' | 'players-only' | 'compact-all'

const ENTITY_VARINT_ID_PACKETS = new Set([
  'spawn_entity',
  'spawn_entity_experience_orb',
  'named_entity_spawn',
  'spawn_entity_living',
  'rel_entity_move',
  'entity_move_look',
  'entity_look',
  'entity_head_rotation',
  'entity_teleport',
  'sync_entity_position',
  'entity_velocity',
  'entity_metadata',
  'entity_equipment',
  'update_attributes',
  'entity_update_attributes',
  'entity_effect',
  'remove_entity_effect',
  'set_passengers',
])

export class EntityRecorder {
  readonly mode: EntityRecordMode
  private readonly entities = new Map<EntityId, EntityState>()
  private readonly incarnations = new Map<EntityId, number>()
  private readonly players = new Map<string, PlayerInfoState>()
  private readonly rawJournal: PacketRef[] = []
  private readonly playerUuids = new Set<string>()
  private compactAllEnabled = false

  constructor(mode: EntityRecordMode = 'players-only', opts: { enableCompactAll?: boolean } = {}) {
    if (mode === 'compact-all' && opts.enableCompactAll === false) {
      throw new ProtocolCapabilityError('compact-all entity mode explicitly disabled by caller options')
    }
    this.mode = mode
    this.compactAllEnabled = mode === 'compact-all' && opts.enableCompactAll !== false
  }

  applyInbound(packet: PacketRef, parsedParams?: unknown): void {
    // Always preserve player_info / player_remove regardless of entity mode (needed for player identity)
    if (packet.name === 'player_info' || packet.name === 'player_info_update') {
      const p = parsedParams as { data?: Array<{ uuid?: string; UUID?: string }> } | undefined
      if (Array.isArray(p?.data)) {
        for (const entry of p.data) {
          const uuid = entry.uuid ?? entry.UUID
          if (!uuid) continue
          this.playerUuids.add(uuid)
          const existing = this.players.get(uuid) ?? { uuid, actions: {}, lastSeq: packet.seq }
          if (!existing.addPlayer) existing.addPlayer = packet
          existing.actions[packet.seq] = packet
          existing.lastSeq = packet.seq
          this.players.set(uuid, existing)
        }
      } else {
        const key = `raw-${packet.seq}`
        this.players.set(key, { uuid: key, addPlayer: packet, actions: { [packet.seq]: packet }, lastSeq: packet.seq })
      }
      return
    }

    if (packet.name === 'player_remove' || packet.name === 'player_info_remove') {
      const p = parsedParams as { players?: string[]; uuids?: string[] } | undefined
      const ids = p?.players ?? p?.uuids ?? []
      for (const uuid of ids) {
        this.players.delete(uuid)
        this.playerUuids.delete(uuid)
      }
      return
    }

    if (this.mode === 'none') return

    // Review Focus #1: ALWAYS clone packet bytes before storing or handing to any parser,
    // because NMP's entity_equipment datatype mutates continuation bits in-place on its input Buffer.
    const safePacket: PacketRef =
      packet.name === 'entity_equipment'
        ? {
            ...packet,
            idBytes: cloneExactView(packet.idBytes),
            payload: cloneExactView(packet.payload),
          }
        : packet

    if (this.mode === 'raw-journal') {
      this.rawJournal.push(safePacket)
      return
    }

    // Handle destroys first (clears incarnation)
    if (safePacket.name === 'entity_destroy') {
      const p = parsedParams as { entityIds?: number[] } | undefined
      if (Array.isArray(p?.entityIds)) {
        for (const id of p.entityIds) {
          this.entities.delete(id)
        }
      }
      return
    }
    if (safePacket.name === 'destroy_entity') {
      const p = parsedParams as { entityId?: number } | undefined
      if (typeof p?.entityId === 'number') {
        this.entities.delete(p.entityId)
      }
      return
    }

    // Handle spawns
    if (
      safePacket.name === 'spawn_entity' ||
      safePacket.name === 'named_entity_spawn' ||
      safePacket.name === 'spawn_entity_living' ||
      safePacket.name === 'spawn_entity_experience_orb'
    ) {
      const p = parsedParams as {
        entityId?: number
        objectUUID?: string
        playerUUID?: string
        type?: number
        x?: number
        y?: number
        z?: number
        yaw?: number
        pitch?: number
        headPitch?: number
        velocityX?: number
        velocityY?: number
        velocityZ?: number
      } | undefined

      const id =
        typeof p?.entityId === 'number'
          ? p.entityId
          : safePacket.payload.byteLength > 0
            ? readLeadingVarIntEntityId(safePacket.payload)
            : undefined
      if (id === undefined) return

      const uuid = p?.objectUUID ?? p?.playerUUID
      const isPlayer =
        safePacket.name === 'named_entity_spawn' ||
        (typeof uuid === 'string' && this.playerUuids.has(uuid))

      if (this.mode === 'players-only' && !isPlayer) {
        return
      }

      const nextIncarnation = (this.incarnations.get(id) ?? 0) + 1
      this.incarnations.set(id, nextIncarnation)

      const state: EntityState = {
        id,
        incarnation: nextIncarnation,
        kind: isPlayer ? 'player' : 'non-player',
        spawn: safePacket,
        pose: {
          position: { x: p?.x ?? 0, y: p?.y ?? 0, z: p?.z ?? 0 },
          velocity: { x: p?.velocityX ?? 0, y: p?.velocityY ?? 0, z: p?.velocityZ ?? 0 },
          yawRad: p?.yaw ?? 0,
          pitchRad: p?.pitch ?? 0,
          headYawRad: p?.headPitch ?? p?.yaw ?? 0,
          onGround: false,
          absolute: p?.x !== undefined && p?.y !== undefined && p?.z !== undefined,
          source: safePacket,
        },
        metadata: {},
        equipment: {},
        attributes: {},
        effects: {},
        rawFallback: [],
        lastSeq: safePacket.seq,
      }
      this.entities.set(id, state)
      return
    }

    // Updates to existing entities
    let targetId: number | undefined
    const paramsObj = parsedParams as { entityId?: number; vehicleId?: number } | undefined
    if (typeof paramsObj?.entityId === 'number') {
      targetId = paramsObj.entityId
    } else if (typeof paramsObj?.vehicleId === 'number') {
      targetId = paramsObj.vehicleId
    } else if (ENTITY_VARINT_ID_PACKETS.has(safePacket.name) && safePacket.payload.byteLength > 0) {
      targetId = readLeadingVarIntEntityId(safePacket.payload)
    }

    if (targetId === undefined) return
    const existing = this.entities.get(targetId)
    if (!existing) return

    existing.lastSeq = safePacket.seq

    if (this.mode === 'compact-all' && this.compactAllEnabled && parsedParams) {
      this.foldCompactUpdate(existing, safePacket, parsedParams as Record<string, unknown>)
      return
    }

    // Safe ordered raw fallback per entity incarnation (zero loss for relative moves / metadata patches / equipment)
    if (safePacket.name === 'set_passengers') {
      existing.passengers = safePacket
    } else if (safePacket.name === 'attach_entity') {
      existing.attach = safePacket
    } else {
      existing.rawFallback.push(safePacket)
    }
  }

  private foldCompactUpdate(
    ent: EntityState,
    packet: PacketRef,
    p: Record<string, unknown>,
  ): void {
    switch (packet.name) {
      case 'rel_entity_move': {
        ent.pose.position.x += Number(p.dX ?? 0) / (128 * 32)
        ent.pose.position.y += Number(p.dY ?? 0) / (128 * 32)
        ent.pose.position.z += Number(p.dZ ?? 0) / (128 * 32)
        if (typeof p.onGround === 'boolean') ent.pose.onGround = p.onGround
        ent.pose.source = packet
        return
      }
      case 'entity_move_look': {
        ent.pose.position.x += Number(p.dX ?? 0) / (128 * 32)
        ent.pose.position.y += Number(p.dY ?? 0) / (128 * 32)
        ent.pose.position.z += Number(p.dZ ?? 0) / (128 * 32)
        ent.pose.yawRad = Number(p.yaw ?? ent.pose.yawRad)
        ent.pose.pitchRad = Number(p.pitch ?? ent.pose.pitchRad)
        if (typeof p.onGround === 'boolean') ent.pose.onGround = p.onGround
        ent.pose.source = packet
        return
      }
      case 'entity_look': {
        ent.pose.yawRad = Number(p.yaw ?? ent.pose.yawRad)
        ent.pose.pitchRad = Number(p.pitch ?? ent.pose.pitchRad)
        if (typeof p.onGround === 'boolean') ent.pose.onGround = p.onGround
        ent.pose.source = packet
        return
      }
      case 'entity_head_rotation': {
        ent.pose.headYawRad = Number(p.headYaw ?? ent.pose.headYawRad)
        return
      }
      case 'entity_teleport':
      case 'sync_entity_position': {
        if (typeof p.x === 'number') ent.pose.position.x = p.x
        if (typeof p.y === 'number') ent.pose.position.y = p.y
        if (typeof p.z === 'number') ent.pose.position.z = p.z
        if (typeof p.dx === 'number') ent.pose.velocity.x = p.dx
        if (typeof p.dy === 'number') ent.pose.velocity.y = p.dy
        if (typeof p.dz === 'number') ent.pose.velocity.z = p.dz
        if (typeof p.yaw === 'number') ent.pose.yawRad = p.yaw
        if (typeof p.pitch === 'number') ent.pose.pitchRad = p.pitch
        if (typeof p.onGround === 'boolean') ent.pose.onGround = p.onGround
        ent.pose.absolute = true
        ent.pose.source = packet
        return
      }
      case 'entity_velocity': {
        ent.pose.velocity.x = Number(p.velocityX ?? 0)
        ent.pose.velocity.y = Number(p.velocityY ?? 0)
        ent.pose.velocity.z = Number(p.velocityZ ?? 0)
        return
      }
      case 'entity_metadata': {
        const list = p.metadata
        if (Array.isArray(list)) {
          for (const item of list as Array<{ key?: number; type?: string | number; value?: unknown }>) {
            if (typeof item?.key === 'number') {
              ent.metadata[String(item.key)] = {
                key: item.key,
                type: item.type ?? 0,
                value: item.value,
              }
            }
          }
          return
        }
        ent.rawFallback.push(packet)
        return
      }
      case 'entity_equipment': {
        const eqs = p.equipments
        if (Array.isArray(eqs)) {
          for (const entry of eqs as Array<{ slot?: number; item?: unknown }>) {
            if (typeof entry?.slot === 'number') {
              const slotNum = entry.slot & 0x7f
              ent.equipment[String(slotNum)] = { slot: slotNum, item: entry.item }
            }
          }
          return
        }
        ent.rawFallback.push(packet)
        return
      }
      case 'update_attributes':
      case 'entity_update_attributes': {
        const props = p.properties
        if (Array.isArray(props)) {
          for (const prop of props as Array<{ key?: string; value?: number; modifiers?: unknown[] }>) {
            if (typeof prop?.key === 'string') {
              ent.attributes[prop.key] = {
                key: prop.key,
                value: Number(prop.value ?? 0),
                modifiers: Array.isArray(prop.modifiers) ? [...prop.modifiers] : [],
              }
            }
          }
          return
        }
        ent.rawFallback.push(packet)
        return
      }
      case 'entity_effect': {
        if (typeof p.effectId === 'number') {
          ent.effects[String(p.effectId)] = {
            effectId: p.effectId,
            amplifier: Number(p.amplifier ?? 0),
            duration: Number(p.duration ?? 0),
            flags: typeof p.hideParticles === 'number' ? p.hideParticles : undefined,
            sourceSeq: packet.seq,
          }
          return
        }
        ent.rawFallback.push(packet)
        return
      }
      case 'remove_entity_effect': {
        if (typeof p.effectId === 'number') {
          delete ent.effects[String(p.effectId)]
          return
        }
        ent.rawFallback.push(packet)
        return
      }
      case 'set_passengers': {
        ent.passengers = packet
        return
      }
      case 'attach_entity': {
        ent.attach = packet
        return
      }
      default: {
        // Automatic raw fallback for any unmodeled packet
        ent.rawFallback.push(packet)
      }
    }
  }

  resetWorld(): void {
    this.entities.clear()
    this.rawJournal.length = 0
  }

  resetAll(): void {
    this.entities.clear()
    this.players.clear()
    this.playerUuids.clear()
    this.rawJournal.length = 0
  }

  getRawJournal(): readonly PacketRef[] {
    return this.rawJournal
  }

  snapshot(): {
    entities: Record<string, EntityState>
    players: Record<string, PlayerInfoState>
    complete: boolean
    notes: string[]
  } {
    const entitiesOut: Record<string, EntityState> = {}
    for (const [id, st] of this.entities.entries()) {
      entitiesOut[String(id)] = {
        ...st,
        pose: {
          ...st.pose,
          position: { ...st.pose.position },
          velocity: { ...st.pose.velocity },
        },
        metadata: { ...st.metadata },
        equipment: { ...st.equipment },
        attributes: { ...st.attributes },
        effects: { ...st.effects },
        rawFallback: [...st.rawFallback],
      }
    }
    const playersOut: Record<string, PlayerInfoState> = {}
    for (const [uuid, pl] of this.players.entries()) {
      playersOut[uuid] = { ...pl, actions: { ...pl.actions } }
    }
    const notes: string[] = []
    if (this.mode === 'players-only') {
      notes.push('entity-mode:players-only (non-player entities omitted)')
    } else if (this.mode === 'none') {
      notes.push('entity-mode:none (all entities omitted)')
    }
    return {
      entities: entitiesOut,
      players: playersOut,
      complete: this.mode === 'raw-journal' || this.mode === 'compact-all',
      notes,
    }
  }
}
