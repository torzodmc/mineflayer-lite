#!/usr/bin/env node
/**
 * Automated Protocol Drift Guard CLI (`V2-G09`).
 * Inspects every version in SUPPORTED_PROTOCOL_VERSIONS (plus optional --candidate-version <ver>)
 * against minecraft-data schemas to detect missing/renamed Tier 0 control packets or field drift.
 */
import minecraftData from 'minecraft-data'
import { fileURLToPath } from 'node:url'
import {
  SUPPORTED_PROTOCOL_VERSIONS,
  getProtocolCapabilities,
} from '../dist/core/version-matrix.js'

function extractPacketMap(protocol, state, direction) {
  const dirObj = protocol?.[state]?.[direction]
  const packetDef = dirObj?.types?.packet
  if (!Array.isArray(packetDef) || packetDef[0] !== 'container' || !Array.isArray(packetDef[1])) {
    return { names: new Set(), fields: {}, types: dirObj?.types ?? {} }
  }
  const nameField = packetDef[1].find((f) => f.name === 'name')
  const paramsField = packetDef[1].find((f) => f.name === 'params')
  const mappings = nameField?.type?.[1]?.mappings ?? {}
  const fields = paramsField?.type?.[1]?.fields ?? {}
  return {
    names: new Set(Object.values(mappings)),
    fields,
    types: dirObj?.types ?? {},
  }
}

export function checkVersionDrift(version, overrideProtocol) {
  const caps = getProtocolCapabilities(version)
  const mcData = overrideProtocol ? { protocol: overrideProtocol } : minecraftData(version)
  const proto = mcData?.protocol
  const diffs = []

  if (!proto) {
    diffs.push({ version, field: 'protocol', message: `minecraft-data missing protocol for ${version}` })
    return { version, diffs }
  }

  const playS2C = extractPacketMap(proto, 'play', 'toClient')
  const playC2S = extractPacketMap(proto, 'play', 'toServer')

  const requiredS2C = [
    'keep_alive',
    'position',
    'login',
    'respawn',
    'update_health',
    'map_chunk',
    'unload_chunk',
    'update_light',
    'spawn_entity',
    'open_window',
    'close_window',
    'window_items',
    'set_slot',
    'system_chat',
  ]
  if (caps.hasChunkBatch) requiredS2C.push('chunk_batch_start', 'chunk_batch_finished')
  if (caps.hasConfigurationState) requiredS2C.push('start_configuration')
  if (caps.hasTransferAndCookies) requiredS2C.push('transfer', 'store_cookie', 'cookie_request')

  const requiredC2S = [
    'keep_alive',
    'teleport_confirm',
    'position_look',
    'window_click',
    'close_window',
    'chat_message',
    'chat_command',
  ]
  if (caps.hasChunkBatch) requiredC2S.push('chunk_batch_received')
  if (caps.hasTickEnd) requiredC2S.push('tick_end')
  if (caps.hasPlayerLoaded) requiredC2S.push('player_loaded')
  if (caps.hasTransferAndCookies) requiredC2S.push('cookie_response')

  for (const name of requiredS2C) {
    if (!playS2C.names.has(name)) {
      diffs.push({ version, field: `play.toClient.${name}`, message: `Missing required S2C packet '${name}'` })
    }
  }
  for (const name of requiredC2S) {
    if (!playC2S.names.has(name)) {
      diffs.push({ version, field: `play.toServer.${name}`, message: `Missing required C2S packet '${name}'` })
    }
  }

  // Verify unload_chunk coordinate order matches 1.20.2+ Z/X flip
  if (playS2C.names.has('unload_chunk')) {
    const typeName = playS2C.fields.unload_chunk
    const def = playS2C.types[typeName] ?? proto.types?.[typeName]
    if (Array.isArray(def) && def[0] === 'container' && Array.isArray(def[1])) {
      const names = def[1].map((f) => f.name)
      const first = names[0]
      if (caps.unloadChunkIsZX && first !== 'chunkZ') {
        diffs.push({
          version,
          field: 'play.toClient.unload_chunk',
          message: `Expected first unload_chunk field 'chunkZ' for ${version}, found '${first}'`,
        })
      }
    }
  }

  return { version, diffs }
}

export function runDriftAudit(versions = SUPPORTED_PROTOCOL_VERSIONS) {
  const allDiffs = []
  const versionsChecked = []
  for (const v of versions) {
    versionsChecked.push(v)
    const { diffs } = checkVersionDrift(v)
    allDiffs.push(...diffs)
  }
  return {
    status: allDiffs.length === 0 ? 'PASS' : 'DRIFT_DETECTED',
    versionsChecked,
    diffs: allDiffs,
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (isMain) {
  const args = process.argv.slice(2)
  const candIdx = args.indexOf('--candidate-version')
  const versions =
    candIdx >= 0 && args[candIdx + 1]
      ? [...SUPPORTED_PROTOCOL_VERSIONS, args[candIdx + 1]]
      : SUPPORTED_PROTOCOL_VERSIONS
  const report = runDriftAudit(versions)
  console.log(JSON.stringify(report, null, 2))
  process.exit(report.status === 'PASS' ? 0 : 2)
}
