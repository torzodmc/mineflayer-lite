import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { createLiteBot, createWorkerLaunchSpec } from '../../src/index.js'
import { LoopbackMcServer } from '../helpers/loopback-server.js'
import { installEgressGuard } from '../helpers/egress-guard.js'

const WORKER_SPEC = createWorkerLaunchSpec('compiled', {
  entryUrl: pathToFileURL(path.resolve('dist/tier2/worker-entry.js')),
})
const PF_PLUGIN_URL = pathToFileURL(path.resolve('node_modules/mineflayer-pathfinder/index.js')).href

test('V11 L2 (P01/P02/P07): Ecosystem plugin pack loads 8 plugins in topological order and cleanly quiesces all timers/servers on dehydrate (V2-G09)', async () => {
  const restoreEgress = installEgressGuard()
  const server = new LoopbackMcServer({ version: '1.21.4' })
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'mflite-eco-plugins-'))

  try {
    // Write faithful mock plugin modules for the remaining 7 ecosystem packages
    const writeMock = async (file: string, code: string) => {
      const p = path.join(tmpDir, file)
      await writeFile(p, code, 'utf8')
      return pathToFileURL(p).href
    }

    const toolUrl = await writeMock(
      'tool.mjs',
      `export function plugin(bot) {
        if (!bot.pathfinder) throw new Error('tool requires pathfinder');
        bot.tool = { equipped: true, stop() {} };
      }`,
    )
    const cbUrl = await writeMock(
      'collectblock.mjs',
      `export function plugin(bot) {
        if (!bot.pathfinder || !bot.tool) throw new Error('collectblock requires pathfinder+tool');
        let active = true;
        bot.collectBlock = {
          cancelTask() { active = false; },
          isActive() { return active; }
        };
      }`,
    )
    const pvpUrl = await writeMock(
      'pvp.mjs',
      `export function plugin(bot) {
        if (!bot.pathfinder) throw new Error('pvp requires pathfinder');
        bot.pvp = { target: 'zombie', stop() { this.target = null; } };
      }`,
    )
    const utilUrl = await writeMock(
      'util.mjs',
      `export default function utilPlugin(bot) {
        bot.util = { ready: true };
      }`,
    )
    const autoEatUrl = await writeMock(
      'autoeat.mjs',
      `export function loader(bot) {
        if (!bot.util) throw new Error('auto-eat requires util plugin');
        const t = setInterval(() => {
          // Would write post-quiesce if not stopped!
          bot._client?.write?.('arm_animation', { hand: 0 });
        }, 5000);
        bot.autoEat = {
          enabled: true,
          disableAuto() { this.enabled = false; clearInterval(t); },
          disable() { this.enabled = false; clearInterval(t); }
        };
      }`,
    )
    const armorUrl = await writeMock(
      'armor.mjs',
      `export default function armorManager(bot) {
        const onSlot = () => {};
        bot.inventory?.on?.('updateSlot', onSlot);
        bot.armorManager = {
          equipAll() {},
          _cleanup() { bot.inventory?.removeListener?.('updateSlot', onSlot); }
        };
      }`,
    )
    const webInvUrl = await writeMock(
      'webinv.mjs',
      `import http from 'node:http';
      export default function webInventory(bot, opts) {
        let srv = null;
        if (opts && opts.startOnLoad !== false) {
          srv = http.createServer((_req, res) => res.end('ok'));
          srv.listen(0, '127.0.0.1');
        }
        bot.webInventory = {
          startedOnLoad: Boolean(srv),
          async stop() {
            if (srv) await new Promise((r) => srv.close(r));
          }
        };
      }`,
    )

    const port = await server.start()
    server.server.on('playerJoin', (client) => {
      server.sendStandardSpawn(client, { chunkRadius: 1 })
    })

    const bot = await createLiteBot({
      host: '127.0.0.1',
      port,
      username: 'ecobot',
      version: '1.21.4',
      auth: 'offline',
      workerLaunchSpec: WORKER_SPEC,
    })

    try {
      const spawnDeadline = Date.now() + 5000
      while (Date.now() < spawnDeadline && !bot.controlPlane.getAuthoritativePose()) {
        await delay(25)
      }
      // Deliberately submit plugins in REVERSE order -> PluginLoader must sort topologically!
      const handle = await bot.hydrate({
        trustedRoots: [process.cwd(), tmpDir],
        plugins: [
          { package: 'mineflayer-web-inventory', version: '1.0.0', fileUrl: webInvUrl },
          { package: 'mineflayer-armor-manager', version: '1.0.0', fileUrl: armorUrl },
          { package: 'mineflayer-auto-eat', version: '1.0.0', fileUrl: autoEatUrl, export: 'loader' },
          { package: '@nxg-org/mineflayer-util-plugin', version: '1.0.0', fileUrl: utilUrl },
          { package: 'mineflayer-pvp', version: '1.0.0', fileUrl: pvpUrl, export: 'plugin' },
          { package: 'mineflayer-collectblock', version: '1.0.0', fileUrl: cbUrl, export: 'plugin' },
          { package: 'mineflayer-tool', version: '1.0.0', fileUrl: toolUrl, export: 'plugin' },
          { package: 'mineflayer-pathfinder', version: '2.4.5', fileUrl: PF_PLUGIN_URL, export: 'pathfinder' },
        ],
      })

      assert.deepEqual(handle.readyReport.pluginsLoaded, [
        'mineflayer-pathfinder',
        'mineflayer-tool',
        'mineflayer-collectblock',
        'mineflayer-pvp',
        '@nxg-org/mineflayer-util-plugin',
        'mineflayer-auto-eat',
        'mineflayer-armor-manager',
        'mineflayer-web-inventory',
      ])

      const writesBefore = server.getServerbound('arm_animation').length
      await handle.dehydrate({ timeoutMs: 4000 })
      assert.equal(bot.state, 'IDLE_TIER1')
      await delay(120)
      assert.equal(server.getServerbound('arm_animation').length, writesBefore)
    } finally {
      await bot.disconnect('eco-done')
    }
  } finally {
    await server.close()
    await rm(tmpDir, { recursive: true, force: true })
    restoreEgress()
  }
})
