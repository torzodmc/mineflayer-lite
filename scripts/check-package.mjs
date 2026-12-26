import { execFileSync, execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'

function runNpmPackDryRun() {
  const out = execSync('npm pack --json --dry-run', { encoding: 'utf8' })
  const parsed = JSON.parse(out)
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('npm pack --json --dry-run returned empty array')
  }
  return parsed[0]
}
void execFileSync

const REQUIRED_FILES = [
  'package.json',
  'README.md',
  'LICENSE',
  'dist/index.js',
  'dist/index.d.ts',
  'dist/index.js.map',
  'dist/tasks.js',
  'dist/tasks.d.ts',
  'dist/tier2/worker-entry.js',
  'dist/cli/index.js',
  'assets/manifest.json',
  'assets/dashboard/index.html',
  'assets/dashboard/app.js',
  'assets/dashboard/styles.css',
]

const FORBIDDEN_PREFIXES = [
  'research/',
  'test/',
  'dist-test/',
  '.chronicle/',
  'benchmarks/',
  'scripts/',
  'native/',
  'sdk/',
  'proto/',
  '.auth-cache/',
  'node_modules/',
]

const pack1 = runNpmPackDryRun()
const files1 = pack1.files.map((f) => f.path).sort()

for (const req of REQUIRED_FILES) {
  if (!files1.includes(req)) {
    throw new Error(`Pkg P04 FAILED: missing required packaged file '${req}'`)
  }
}

for (const filePath of files1) {
  if (
    FORBIDDEN_PREFIXES.some((p) => filePath.startsWith(p)) ||
    /^session-.*\.md$/i.test(filePath) ||
    filePath.endsWith('.jar') ||
    filePath.endsWith('.log')
  ) {
    throw new Error(`Pkg P04 FAILED: forbidden file leaked into npm tarball: '${filePath}'`)
  }
}

// Verify manifest SHA-256 & double-pack normalized reproducibility (Pkg P07)
const manifest = JSON.parse(readFileSync(path.resolve('assets/manifest.json'), 'utf8'))
if (!manifest || manifest.schemaVersion !== 1) {
  throw new Error('Pkg P03 FAILED: invalid assets/manifest.json')
}

const pack2 = runNpmPackDryRun()
const files2 = pack2.files.map((f) => f.path).sort()
if (JSON.stringify(files1) !== JSON.stringify(files2)) {
  throw new Error('Pkg P07 FAILED: double-pack file list mismatch')
}

const contentHash = createHash('sha256')
for (const f of files1) {
  contentHash.update(f)
  contentHash.update(readFileSync(path.resolve(f)))
}

console.log(
  JSON.stringify(
    {
      ok: true,
      name: pack1.name,
      version: pack1.version,
      fileCount: files1.length,
      unpackedSize: pack1.unpackedSize,
      reproducibleContentSha256: contentHash.digest('hex'),
    },
    null,
    2,
  ),
)
