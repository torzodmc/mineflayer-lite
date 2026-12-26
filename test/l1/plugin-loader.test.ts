import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import mc from 'minecraft-protocol'
import mineflayer from 'mineflayer'
import {
  awaitInjectionAndAssertProviders,
  buildCreateBotPluginsMap,
  guardLatePluginLoad,
  resolveAndOrderPlugins,
} from '../../src/tier2/plugin-loader.js'
import { VirtualNmpClient } from '../../src/tier2/virtual-nmp-client.js'
import { PluginBootstrapError } from '../../src/core/errors.js'

test('P01/P02/P06/P09: PluginLoader orders CJS/ESM plugins topologically, checks pins/integrity/dependencies/HawkEye isolation, and loads real mineflayer-pathfinder@2.4.5', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'mflite-plugins-'))
  try {
    // Create mock ESM and CJS plugins
    const esmPath = path.join(dir, 'mock-tool.mjs')
    const esmSrc = `export default function toolPlugin(bot) { bot.tool = { ready: true }; bot.__order = bot.__order || []; bot.__order.push('tool'); }\n`
    await writeFile(esmPath, esmSrc, 'utf8')
    const esmHash = `sha256:${createHash('sha256').update(esmSrc).digest('hex')}`

    const cjsPath = path.join(dir, 'mock-cb.cjs')
    const cjsSrc = `module.exports = { plugin(bot) { bot.collectBlock = { ready: true }; bot.__order = bot.__order || []; bot.__order.push('cb'); } };\n`
    await writeFile(cjsPath, cjsSrc, 'utf8')

    // 1. Dependency gate (P02): collectblock without pathfinder+tool rejects BEFORE createBot
    await assert.rejects(
      () =>
        resolveAndOrderPlugins(
          [{ package: 'mineflayer-collectblock', version: '1.6.0', fileUrl: pathToFileURL(cjsPath).href }],
          { trustedRoots: [dir], dedicatedIsolate: true },
        ),
      PluginBootstrapError,
    )

    // 2. HawkEye isolation gate (P09): rejected when dedicatedIsolate === false
    await assert.rejects(
      () =>
        resolveAndOrderPlugins(
          [{ package: 'minecrafthawkeye', version: '1.3.0', fileUrl: pathToFileURL(esmPath).href }],
          { trustedRoots: [dir], dedicatedIsolate: false },
        ),
      PluginBootstrapError,
    )

    // 3. Unpinned semver range, untrusted path escape, and bad integrity reject
    await assert.rejects(
      () =>
        resolveAndOrderPlugins(
          [{ package: 'mineflayer-tool', version: '^1.0.0', fileUrl: pathToFileURL(esmPath).href }],
          { trustedRoots: [dir], dedicatedIsolate: true },
        ),
      PluginBootstrapError,
    )
    await assert.rejects(
      () =>
        resolveAndOrderPlugins(
          [{ package: 'mineflayer-tool', version: '1.0.0', fileUrl: pathToFileURL(esmPath).href, integrity: 'sha256:deadbeef' }],
          { trustedRoots: [dir], dedicatedIsolate: true },
        ),
      PluginBootstrapError,
    )

    // 4. Late-load continuity guard (P06)
    assert.throws(
      () => guardLatePluginLoad({ package: 'mineflayer-pathfinder', version: '2.4.5', fileUrl: 'file:///x' }, true),
      PluginBootstrapError,
    )

    // 5. Real mineflayer-pathfinder@2.4.5 + mock tool + mock collectblock in reverse input order -> topological PF -> TOOL -> CB
    const pfEntry = path.resolve('node_modules/mineflayer-pathfinder/index.js')
    const plan = await resolveAndOrderPlugins(
      [
        { package: 'mineflayer-collectblock', version: '1.6.0', fileUrl: pathToFileURL(cjsPath).href },
        { package: 'mineflayer-tool', version: '1.0.0', fileUrl: pathToFileURL(esmPath).href, integrity: esmHash },
        { package: 'mineflayer-pathfinder', version: '2.4.5', fileUrl: pathToFileURL(pfEntry).href, export: 'pathfinder' },
      ],
      { trustedRoots: [dir, path.resolve('node_modules')], dedicatedIsolate: true },
    )

    assert.deepEqual(
      plan.entries.map((e) => e.spec.package),
      ['mineflayer-pathfinder', 'mineflayer-tool', 'mineflayer-collectblock'],
    )

    const vclient = new VirtualNmpClient({
      epoch: 'ep-plug',
      generation: 1n,
      version: '1.21.4',
      protocolVersion: 769,
      username: 'plugbot',
      uuid: '00000000-0000-3000-8000-000000000004',
      initialState: 'play',
      onOutboundWrite: () => {},
      onChatRpc: () => {},
    })
    const pluginsMap = buildCreateBotPluginsMap(plan, {})
    const bot = mineflayer.createBot({
      client: vclient as unknown as mc.Client,
      username: 'plugbot',
      version: '1.21.4',
      hideErrors: true,
      physicsEnabled: false,
      checkTimeoutInterval: 0,
      plugins: pluginsMap as unknown as Record<string, boolean>,
    } as Parameters<typeof mineflayer.createBot>[0])

    await awaitInjectionAndAssertProviders(bot, plan, 5000)
    const b = bot as unknown as { pathfinder?: unknown; tool?: unknown; collectBlock?: unknown; __order?: string[] }
    assert.ok(b.pathfinder, 'bot.pathfinder must exist immediately after inject_allowed')
    assert.ok(b.tool)
    assert.ok(b.collectBlock)
    assert.deepEqual(b.__order, ['tool', 'cb'])
    vclient.end('done')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
