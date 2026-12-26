import { copyFile, mkdir, readFile, stat } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const assetsDir = path.join(rootDir, 'assets')
const outAssetsDir = path.join(rootDir, 'dist', 'assets')

const manifestPath = path.join(assetsDir, 'manifest.json')
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))

await mkdir(outAssetsDir, { recursive: true })
const allowlist = ['manifest.json', ...(Array.isArray(manifest.files) ? manifest.files : [])]

for (const rel of allowlist) {
  if (rel.includes('..') || path.isAbsolute(rel)) {
    throw new Error(`Invalid asset allowlist path: ${rel}`)
  }
  const src = path.join(assetsDir, rel)
  const dst = path.join(outAssetsDir, rel)
  const info = await stat(src)
  if (!info.isFile()) {
    throw new Error(`Allowlisted asset is not a file: ${rel}`)
  }
  await mkdir(path.dirname(dst), { recursive: true })
  await copyFile(src, dst)
  const digest = createHash('sha256').update(await readFile(dst)).digest('hex')
  if (manifest.sha256 && manifest.sha256[rel] && manifest.sha256[rel] !== digest) {
    throw new Error(`Asset hash mismatch for ${rel}: expected ${manifest.sha256[rel]}, got ${digest}`)
  }
}
