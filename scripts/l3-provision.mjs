#!/usr/bin/env node
/**
 * Local L3 server JAR SHA-256 manifest generator & verifier (`V2-G08`).
 * Strictly offline: hashes user-supplied local JARs into l3-cache/manifest.json; never downloads binaries.
 *
 * Usage:
 *   node scripts/l3-provision.mjs generate <out-manifest.json> <flavor:version:jarPath> [...]
 *   node scripts/l3-provision.mjs verify <manifest.json>
 */
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

async function sha256File(filePath) {
  const bytes = await readFile(filePath)
  return createHash('sha256').update(bytes).digest('hex')
}

async function generateManifest(outPath, specs) {
  const baseDir = path.dirname(path.resolve(outPath))
  const servers = []
  for (const spec of specs) {
    const firstColon = spec.indexOf(':')
    const secondColon = spec.indexOf(':', firstColon + 1)
    if (firstColon < 1 || secondColon < firstColon + 2) {
      throw new Error(`Invalid server spec '${spec}'; expected flavor:version:jarPath`)
    }
    const flavor = spec.slice(0, firstColon)
    const version = spec.slice(firstColon + 1, secondColon)
    const jarPath = spec.slice(secondColon + 1)
    const absJar = path.resolve(jarPath)
    const sha256 = await sha256File(absJar)
    servers.push({
      flavor,
      version,
      jarPath: path.relative(baseDir, absJar),
      sha256,
    })
  }
  await mkdir(baseDir, { recursive: true })
  const manifest = {
    generatedAtIso: new Date().toISOString(),
    javaBinary: process.env.L3_JAVA_BINARY || 'java',
    servers,
  }
  await writeFile(outPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8')
  console.log(`Generated SHA-256 verified L3 manifest (${servers.length} servers) at ${outPath}`)
}

async function verifyManifest(manifestPath) {
  const raw = await readFile(manifestPath, 'utf8')
  const manifest = JSON.parse(raw)
  const baseDir = path.dirname(path.resolve(manifestPath))
  for (const srv of manifest.servers || []) {
    const absJar = path.resolve(baseDir, srv.jarPath)
    const actual = await sha256File(absJar)
    if (actual.toLowerCase() !== String(srv.sha256).toLowerCase()) {
      throw new Error(`SHA-256 mismatch for ${srv.flavor}@${srv.version}: expected ${srv.sha256}, got ${actual}`)
    }
  }
  console.log(`Verified ${(manifest.servers || []).length} L3 server JARs in ${manifestPath}`)
}

async function main() {
  const [cmd, target, ...rest] = process.argv.slice(2)
  if (cmd === 'generate' && target && rest.length > 0) {
    await generateManifest(target, rest)
  } else if (cmd === 'verify' && target) {
    await verifyManifest(target)
  } else {
    console.log('Usage:')
    console.log('  node scripts/l3-provision.mjs generate <manifest.json> <flavor:version:jarPath> [...]')
    console.log('  node scripts/l3-provision.mjs verify <manifest.json>')
    process.exit(1)
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err))
  process.exit(1)
})
