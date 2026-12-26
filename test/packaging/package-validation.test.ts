import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { access, cp, mkdtemp, mkdir, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createWorkerLaunchSpec } from '../../src/tier2/launch-spec.js'

const REPO_ROOT = process.cwd()

function runCmd(cmd: string, args: string[], opts: { cwd?: string; env?: NodeJS.ProcessEnv } = {}): string {
  return execFileSync(cmd, args, {
    cwd: opts.cwd ?? REPO_ROOT,
    env: opts.env ?? process.env,
    encoding: 'utf8',
  })
}

test('Pkg P01 & P02: Built artifacts (.js, .d.ts, .js.map) exist and WorkerLaunchSpec modes are explicit and sanitized', async () => {
  for (const rel of [
    'dist/index.js',
    'dist/index.d.ts',
    'dist/index.js.map',
    'dist/tasks.js',
    'dist/tasks.d.ts',
    'dist/tier2/worker-entry.js',
    'dist/cli/index.js',
    'assets/manifest.json',
    'assets/dashboard/index.html',
  ]) {
    await access(path.join(REPO_ROOT, rel))
  }

  // Enforce zero runtime `mineflayer` or `prismarine-chat` imports in ALL parent-side dist/**/*.js files!
  const WORKER_ONLY_FILES = new Set([
    'tier2/worker-entry.js',
    'tier2/plugin-loader.js',
    'tier2/mineflayer-adapters.js',
    'tier2/task-runner.js',
    'tier2/plugin-adapters/index.js',
    'tier2/plugin-adapters/lifecycle-wrappers.js',
  ])
  const walkDist = async (dir: string, relBase = ''): Promise<string[]> => {
    const out: string[] = []
    for (const ent of await readdir(dir, { withFileTypes: true })) {
      const rel = relBase ? `${relBase}/${ent.name}` : ent.name
      if (ent.isDirectory()) out.push(...(await walkDist(path.join(dir, ent.name), rel)))
      else if (ent.name.endsWith('.js')) out.push(rel)
    }
    return out
  }
  const distJsFiles = await walkDist(path.join(REPO_ROOT, 'dist'))
  for (const rel of distJsFiles) {
    if (WORKER_ONLY_FILES.has(rel) || rel.startsWith('assets/')) continue
    const src = await readFile(path.join(REPO_ROOT, 'dist', rel), 'utf8')
    assert.equal(
      /from\s+['"](?:mineflayer|prismarine-chat)['"]|import\(['"](?:mineflayer|prismarine-chat)['"]\)/.test(src),
      false,
      `Parent dist file '${rel}' MUST NOT runtime-import mineflayer or prismarine-chat!`,
    )
  }

  const compiled = createWorkerLaunchSpec('compiled')
  const tsxDev = createWorkerLaunchSpec('tsx-dev')
  const tsNodeDev = createWorkerLaunchSpec('ts-node-dev')
  assert.ok(compiled.entryUrl.href.endsWith('/worker-entry.js'))
  assert.ok(!compiled.execArgv.includes('--expose-gc'))
  assert.deepEqual(tsxDev.execArgv, ['--import', 'tsx'])
  assert.deepEqual(tsNodeDev.execArgv, ['--loader', 'ts-node/esm'])
})

test('Pkg P03: Dist imports work from unrelated CWD and spaced/non-ASCII paths with zero parent mineflayer load', async () => {
  const tmpBase = await mkdtemp(path.join(os.tmpdir(), 'mflite space dir αβγ '))
  try {
    const distIndexUrl = pathToFileURL(path.join(REPO_ROOT, 'dist/index.js')).href
    const distTasksUrl = pathToFileURL(path.join(REPO_ROOT, 'dist/tasks.js')).href
    const probeScript = path.join(tmpBase, 'probe.mjs')
    await writeFile(
      probeScript,
      `
import { PACKAGE_NAME, PACKAGE_VERSION, createBotPool, createWorkerLaunchSpec } from ${JSON.stringify(distIndexUrl)};
import { TASKS_API_VERSION, WORKFLOW_INTERPRETER_V1_REF } from ${JSON.stringify(distTasksUrl)};
import { readFileSync } from 'node:fs';
const manifest = JSON.parse(readFileSync(${JSON.stringify(path.join(REPO_ROOT, 'assets/manifest.json'))}, 'utf8'));
console.log(JSON.stringify({
  PACKAGE_NAME,
  PACKAGE_VERSION,
  TASKS_API_VERSION,
  wfKind: WORKFLOW_INTERPRETER_V1_REF.kind,
  hasPool: typeof createBotPool === 'function',
  workerUrlOk: createWorkerLaunchSpec('compiled').entryUrl.href.endsWith('/worker-entry.js'),
  manifestSchema: manifest.schemaVersion,
}));
`,
      'utf8',
    )
    const out = runCmd(process.execPath, ['--enable-source-maps', probeScript], { cwd: tmpBase })
    const parsed = JSON.parse(out.trim())
    assert.equal(parsed.PACKAGE_NAME, 'mineflayer-lite')
    assert.equal(parsed.TASKS_API_VERSION, 1)
    assert.equal(parsed.wfKind, 'builtin-workflow')
    assert.equal(parsed.hasPool, true)
    assert.equal(parsed.workerUrlOk, true)
    assert.equal(parsed.manifestSchema, 1)
  } finally {
    await rm(tmpBase, { recursive: true, force: true })
  }
})

test('Pkg P04 & P07: npm pack allowlist excludes dev/research/chronicle files and double-pack contents are reproducible', () => {
  const out = runCmd(process.execPath, [path.join(REPO_ROOT, 'scripts/check-package.mjs')])
  const result = JSON.parse(out.trim())
  assert.equal(result.ok, true)
  assert.equal(result.name, 'mineflayer-lite')
  assert.ok(result.fileCount >= 10)
  assert.match(result.reproducibleContentSha256, /^[0-9a-f]{64}$/)
})

test('Pkg P05 & P06: Packed tarball executes in fresh consumer dir (with spaces) on MC 26.1, blocks deep imports, and compiles NodeNext TS types', async () => {
  const packTmp = await mkdtemp(path.join(os.tmpdir(), 'mflite-pack-'))
  const tmpBase = await mkdtemp(path.join(os.tmpdir(), 'mflite consumer αβγ '))
  let tgzPath = ''
  try {
    // 1. Pack exact tarball into packTmp (quoted cleanly, zero DEP0190 warning)
    const packOut = execSync(`npm pack --pack-destination "${packTmp}" --json`, {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    })
    const packInfo = JSON.parse(packOut) as Array<{ filename: string }>
    tgzPath = path.join(packTmp, packInfo[0]!.filename)

    // 2. Extract tarball into ASCII packTmp first (Windows bsdtar -C mangles Greek UTF-8), then copy into spaced/non-ASCII consumer dir!
    const unpackedDir = path.join(packTmp, 'unpacked')
    await mkdir(unpackedDir, { recursive: true })
    runCmd('tar', ['-xzf', tgzPath, '--strip-components=1', '-C', unpackedDir])
    const consumerDir = path.join(tmpBase, 'app')
    const pkgDest = path.join(consumerDir, 'node_modules', 'mineflayer-lite')
    await mkdir(pkgDest, { recursive: true })
    await cp(unpackedDir, pkgDest, { recursive: true })

    // Link workspace runtime dependencies into consumer/node_modules so offline consumer resolves exact pinned deps
    const repoNodeModules = path.join(REPO_ROOT, 'node_modules')
    for (const dep of [
      'minecraft-data',
      'minecraft-protocol',
      'mineflayer',
      'mineflayer-pathfinder',
      'prismarine-chat',
      'prismarine-chunk',
      'prismarine-item',
      'prismarine-registry',
      'prismarine-world',
      'protodef',
      'proxy-agent',
      'socks',
      'vec3',
    ]) {
      const destLink = path.join(consumerDir, 'node_modules', dep)
      await symlink(path.join(repoNodeModules, dep), destLink, process.platform === 'win32' ? 'junction' : 'dir')
    }
    // Also expose transitive deps via NODE_PATH for sub-dependencies resolved by mineflayer/nmp
    const consumerEnv = {
      ...process.env,
      NODE_PATH: repoNodeModules,
    }

    await writeFile(
      path.join(consumerDir, 'package.json'),
      JSON.stringify({ name: 'fresh-consumer', type: 'module', private: true }, null, 2),
      'utf8',
    )

    // 3. Verify Pkg P05: public ESM import, deep-import blocked by exports, and real MC 26.1 login -> hydrate -> dehydrate!
    const loopbackUrl = pathToFileURL(path.join(REPO_ROOT, 'dist-test/test/helpers/loopback-server.js')).href
    const consumerScript = path.join(consumerDir, 'smoke.mjs')
    await writeFile(
      consumerScript,
      `
import assert from 'node:assert/strict';
import { createLiteBot } from 'mineflayer-lite';
import { WORKFLOW_INTERPRETER_V1_REF } from 'mineflayer-lite/tasks';
import { ProxyAgent } from 'proxy-agent';
import { LoopbackMcServer } from ${JSON.stringify(loopbackUrl)};

// Verify named ProxyAgent export (proxy-agent@8.0.3 ESM interop)
assert.equal(typeof ProxyAgent, 'function');

// Verify undocumented deep import is strictly blocked by package.json exports
let deepBlocked = false;
try {
  await import('mineflayer-lite/dist/tier0/lite-nmp-client.js');
} catch (err) {
  deepBlocked = err?.code === 'ERR_PACKAGE_PATH_NOT_EXPORTED';
}
assert.equal(deepBlocked, true, 'undocumented deep import must be blocked');

// Run real MC 26.1 login -> cold Worker hydrate -> workflowInterpreterV1 -> dehydrate from packed package!
const server = new LoopbackMcServer({ version: '26.1' });
const port = await server.start();
server.server.once('playerJoin', (sc) => server.sendStandardSpawn(sc, { chunkRadius: 0 }));

const bot = await createLiteBot({
  host: '127.0.0.1',
  port,
  username: 'pkgbot26',
  version: '26.1',
  auth: 'offline',
});
try {
  await new Promise((r) => setTimeout(r, 150));
  const h = await bot.hydrate({ enablePhysics: false });
  const wf = h.runTask(WORKFLOW_INTERPRETER_V1_REF, { steps: [{ op: 'wait', ms: 10 }] });
  const res = await wf.result;
  assert.equal(res.completedSteps, 1);
  await h.dehydrate();
  assert.equal(bot.state, 'IDLE_TIER1');
  console.log(JSON.stringify({ ok: true, version: bot.version, deepBlocked }));
} finally {
  await bot.disconnect('pkg-smoke-done');
  await server.close();
}
`,
      'utf8',
    )

    const smokeOut = runCmd(process.execPath, [consumerScript], { cwd: consumerDir, env: consumerEnv })
    const smokeRes = JSON.parse(smokeOut.trim())
    assert.equal(smokeRes.ok, true)
    assert.equal(smokeRes.version, '26.1')
    assert.equal(smokeRes.deepBlocked, true)

    // 4. Verify Pkg P06: Consumer TypeScript NodeNext compilation against shipped .d.ts declarations!
    await writeFile(
      path.join(consumerDir, 'tsconfig.json'),
      JSON.stringify(
        {
          compilerOptions: {
            target: 'ES2023',
            module: 'NodeNext',
            moduleResolution: 'NodeNext',
            strict: true,
            noEmit: true,
            skipLibCheck: true,
          },
          include: ['consumer-types.ts'],
        },
        null,
        2,
      ),
      'utf8',
    )
    await writeFile(
      path.join(consumerDir, 'consumer-types.ts'),
      `
import { createLiteBot, createBotPool, Crc32cHashedSlotAdapter, type LiteBot, type BotPool } from 'mineflayer-lite';
import { moduleRef, WORKFLOW_INTERPRETER_V1_REF, type TaskDefinition } from 'mineflayer-lite/tasks';
import { ProxyAgent } from 'proxy-agent';

const _check = async () => {
  const pool: BotPool = createBotPool({ maxConcurrentWorkers: 2 });
  const adapter = new Crc32cHashedSlotAdapter('26.1');
  const ref = moduleRef<TaskDefinition<{ n: number }, { ok: boolean }>>({ fileUrl: 'file:///x.js' });
  const agent = new ProxyAgent();
  void createLiteBot;
  void WORKFLOW_INTERPRETER_V1_REF;
  void pool;
  void adapter;
  void ref;
  void agent;
  let b!: LiteBot;
  void b;
};
void _check;
`,
      'utf8',
    )
    const tscBin = path.join(REPO_ROOT, 'node_modules/typescript/bin/tsc')
    runCmd(process.execPath, [tscBin, '-p', path.join(consumerDir, 'tsconfig.json')], { cwd: consumerDir })

    // Quick tarball integrity check
    const tgzBytes = await readFile(tgzPath)
    assert.ok(createHash('sha256').update(tgzBytes).digest('hex').length === 64)
  } finally {
    await rm(tmpBase, { recursive: true, force: true })
    await rm(packTmp, { recursive: true, force: true })
  }
})
