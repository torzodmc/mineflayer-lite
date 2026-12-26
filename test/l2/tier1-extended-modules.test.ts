import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import minecraftData from 'minecraft-data'
import {
  createLiteBot,
  createMicroAutoModule,
  createWorkerLaunchSpec,
} from '../../src/index.js'
import { LoopbackMcServer } from '../helpers/loopback-server.js'
import { installEgressGuard } from '../helpers/egress-guard.js'

const WORKER_SPEC = createWorkerLaunchSpec('compiled', {
  entryUrl: pathToFileURL(path.resolve('dist/tier2/worker-entry.js')),
})

for (const version of ['1.20.4', '1.21.4', '26.1'] as const) {
  test(`V8 L2 (${version}): bot.ui stays live during ACTIVE_TIER2, bot.radar triggers lazy hydrate, and micro-auto suspends/resumes cleanly (V2-G04)`, async () => {
    const restoreEgress = installEgressGuard()
    const server = new LoopbackMcServer({ version })
    const mcData = minecraftData(version)
    const playerEntityType = mcData.entitiesByName.player?.id ?? 122

    try {
      const port = await server.start()
      server.server.on('playerJoin', (client) => {
        server.sendStandardSpawn(client, { chunkRadius: 1, x: 8, y: 64, z: 8 })
      })

      const bot = await createLiteBot({
        host: '127.0.0.1',
        port,
        username: `v8bot_${version.replace(/\./g, '')}`,
        version,
        auth: 'offline',
        entityMode: 'compact-all',
        workerLaunchSpec: WORKER_SPEC,
      })

      try {
        await delay(120)
        const sClient = server.getAllClients()[0]!

        // Mount suspend-mode micro-auto module
        let useSeq = 0
        const microHandle = await bot.mount(
          createMicroAutoModule({
            getNextUseSequence: () => ++useSeq,
            getSelfPose: () => bot.controlPlane.getAuthoritativePose(),
          }),
        )
        await microHandle.module.selectHotbarSlot(4)
        assert.equal(microHandle.state, 'MOUNTED')

        // Register radar proximity zone -> spawn a stranger player within 10 blocks -> triggers lazy hydrate!
        let radarTriggered = false
        let radarResolve!: () => void
        const radarHit = new Promise<void>((r) => {
          radarResolve = r
        })
        bot.radar.addZone({ id: 'guard-16', radius: 16, kindFilter: 'player' }, (ev) => {
          if (ev.type === 'enter' && !radarTriggered) {
            radarTriggered = true
            radarResolve()
          }
        })

        // Emit player_info + spawn_entity for stranger player at (12, 64, 8) (distance 4 blocks)
        const strangerUuid = '11111111-2222-3333-4444-555555555555'
        sClient.write('player_info', {
          action: { add_player: true },
          data: [
            {
              uuid: strangerUuid,
              player: { name: 'Intruder', properties: [] },
            },
          ],
        })
        const spawnParams: Record<string, unknown> = {
          entityId: 777,
          objectUUID: strangerUuid,
          type: playerEntityType,
          x: 12,
          y: 64,
          z: 8,
          pitch: 0,
          yaw: 0,
          headPitch: 0,
          objectData: 0,
          velocity: { x: 0, y: 0, z: 0 },
        }
        sClient.write('spawn_entity', spawnParams)

        await Promise.race([
          radarHit,
          delay(4000).then(() => {
            throw new Error(`Radar did not trigger on ${version}`)
          }),
        ])
        assert.equal(radarTriggered, true)

        // Hydrate Tier 2: micro-auto MUST pause, while read-only bot.ui MUST keep receiving live updates!
        const handle = await bot.hydrate()
        assert.equal(bot.state, 'ACTIVE_TIER2')
        assert.equal(microHandle.state, 'PAUSED')

        // Send live scoreboard + bossbar updates WHILE ACTIVE_TIER2
        const uiTitle = version === '1.20.4' ? { type: 'string', value: 'LiveArena' } : { type: 'string', value: 'LiveArena' }
        sClient.write('scoreboard_objective', {
          name: 'arena',
          action: 0,
          displayText: uiTitle,
          type: 0,
        })
        sClient.write('scoreboard_display_objective', { position: 1, name: 'arena' })
        sClient.write('boss_bar', {
          entityUUID: '22222222-3333-4444-5555-666666666666',
          action: 0,
          title: { type: 'string', value: 'Dragon' },
          health: 0.8,
          color: 0,
          dividers: 0,
          flags: 0,
        })

        const uiDeadline = Date.now() + 3000
        while (Date.now() < uiDeadline) {
          const snap = bot.ui.getSnapshot()
          if (snap.sidebar?.name === 'arena' && Object.keys(snap.bossBars).length === 1) break
          await delay(30)
        }
        const snap = bot.ui.getSnapshot()
        assert.equal(snap.sidebar?.name, 'arena')
        assert.equal(snap.sidebar?.title, 'LiveArena')
        assert.equal(Object.values(snap.bossBars)[0]?.title, 'Dragon')

        // Dehydrate -> micro-auto resumes cleanly!
        await handle.dehydrate()
        assert.equal(bot.state, 'IDLE_TIER1')
        assert.equal(microHandle.state, 'MOUNTED')
        await microHandle.unmount('done')
      } finally {
        await bot.disconnect('v8-done')
        assert.equal(bot.scopeManager.getActiveScopeCount(), 0)
      }
    } finally {
      await server.close()
      restoreEgress()
    }
  })
}
