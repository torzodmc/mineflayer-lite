import type { Tier1Module } from '../../core/types.js'
import type { EntityRecorder } from '../../recorder/entity-store.js'
import type { PlayerInfoState } from '../../recorder/types.js'
import type { AuthoritativePose } from '../../tier0/control-plane.js'

export interface RadarContact {
  readonly entityId: number
  readonly kind: 'player' | 'non-player' | 'unknown'
  readonly uuid?: string
  readonly username?: string
  readonly position: { readonly x: number; readonly y: number; readonly z: number }
  readonly distance: number
}

export interface RadarZoneConfig {
  readonly id: string
  readonly radius: number
  readonly kindFilter?: 'player' | 'all'
  readonly ignoreUuids?: ReadonlySet<string>
  readonly ignoreUsernames?: ReadonlySet<string>
}

export interface RadarEvent {
  readonly type: 'enter' | 'exit'
  readonly zoneId: string
  readonly contact: RadarContact
}

export interface RadarCapability {
  getContacts(radius?: number): readonly RadarContact[]
  addZone(zone: RadarZoneConfig, onEvent: (ev: RadarEvent) => void): () => void
}

export interface RadarModuleOptions {
  readonly getEntitySnapshot: () => ReturnType<EntityRecorder['snapshot']>
  readonly getSelfPose: () => AuthoritativePose | undefined
  readonly getSelfEntityId?: () => number
  readonly pollIntervalMs?: number
}

interface RegisteredZone {
  readonly config: RadarZoneConfig
  readonly onEvent: (ev: RadarEvent) => void
  readonly inside: Map<number, RadarContact>
}

function extractPlayerUsername(players: Record<string, PlayerInfoState>, uuid: string): string | undefined {
  const info = players[uuid]
  if (!info) return undefined
  const candidates = [info.addPlayer, ...Object.values(info.actions)]
  for (const pkt of candidates) {
    const params = pkt?.params as { data?: Array<Record<string, unknown>> } | undefined
    if (!Array.isArray(params?.data)) continue
    for (const entry of params.data) {
      if ((entry.uuid ?? entry.UUID) !== uuid) continue
      const playerObj = entry.player as { name?: string } | undefined
      if (typeof playerObj?.name === 'string') return playerObj.name
      if (typeof entry.name === 'string') return entry.name
    }
  }
  return undefined
}

/**
 * Zero-Mineflayer read-only Tier 1 Entity Proximity Radar module (`V2-G04`).
 * Polls `EntityRecorder` through scoped timers and emits enter/exit zone events.
 */
export function createRadarModule(opts: RadarModuleOptions): Tier1Module<RadarCapability> {
  return {
    id: 'radar',
    capabilities: ['radar:read'],
    defaultCoexistence: 'read-only',
    create(ctx) {
      const zones = new Map<string, RegisteredZone>()
      const pollMs = Math.max(10, opts.pollIntervalMs ?? 200)

      const getContacts = (radius?: number): readonly RadarContact[] => {
        const pose = opts.getSelfPose()
        if (!pose) return []
        const snap = opts.getEntitySnapshot()
        const selfId = opts.getSelfEntityId?.()
        const out: RadarContact[] = []
        for (const ent of Object.values(snap.entities)) {
          if (selfId !== undefined && ent.id === selfId) continue
          const dx = ent.pose.position.x - pose.x
          const dy = ent.pose.position.y - pose.y
          const dz = ent.pose.position.z - pose.z
          const distance = Math.hypot(dx, dy, dz)
          if (radius !== undefined && distance > radius) continue
          const sp = ent.spawn.params as { objectUUID?: string; playerUUID?: string; uuid?: string } | undefined
          const uuid = sp?.objectUUID ?? sp?.playerUUID ?? sp?.uuid
          const username = uuid ? extractPlayerUsername(snap.players, uuid) : undefined
          out.push({
            entityId: ent.id,
            kind: ent.kind,
            ...(uuid ? { uuid } : {}),
            ...(username ? { username } : {}),
            position: { ...ent.pose.position },
            distance,
          })
        }
        out.sort((a, b) => a.distance - b.distance)
        return out
      }

      const evaluateZones = () => {
        if (zones.size === 0) return
        const allContacts = getContacts()
        for (const zone of zones.values()) {
          const currentMap = new Map<number, RadarContact>()
          for (const c of allContacts) {
            if (c.distance > zone.config.radius) continue
            if (zone.config.kindFilter === 'player' && c.kind !== 'player') continue
            if (c.uuid && zone.config.ignoreUuids?.has(c.uuid)) continue
            if (c.username && zone.config.ignoreUsernames?.has(c.username)) continue
            currentMap.set(c.entityId, c)
          }

          // Enter events
          for (const [id, contact] of currentMap.entries()) {
            if (!zone.inside.has(id)) {
              zone.inside.set(id, contact)
              try {
                zone.onEvent({ type: 'enter', zoneId: zone.config.id, contact })
              } catch {
                // isolate observer errors
              }
            } else {
              zone.inside.set(id, contact)
            }
          }

          // Exit events
          for (const [id, prevContact] of [...zone.inside.entries()]) {
            if (!currentMap.has(id)) {
              zone.inside.delete(id)
              try {
                zone.onEvent({ type: 'exit', zoneId: zone.config.id, contact: prevContact })
              } catch {
                // isolate observer errors
              }
            }
          }
        }
      }

      ctx.client.setInterval(evaluateZones, pollMs)

      return {
        getContacts,
        addZone(zone, onEvent) {
          const entry: RegisteredZone = { config: zone, onEvent, inside: new Map() }
          zones.set(zone.id, entry)
          evaluateZones()
          return () => {
            if (zones.get(zone.id) === entry) {
              zones.delete(zone.id)
            }
          }
        },
      }
    },
  }
}
