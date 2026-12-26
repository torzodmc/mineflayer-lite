import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { spawn, type ChildProcess } from 'node:child_process'
import path from 'node:path'

export type L3Status = 'PASS' | 'FAIL' | 'NOT_PROVISIONED'

export interface L3ArtifactEntry {
  readonly flavor: 'vanilla' | 'paper' | 'minestom' | 'velocity'
  readonly version: string
  readonly jarPath: string
  readonly sha256: string
  readonly javaArgs?: readonly string[]
  readonly backendPorts?: readonly number[]
}

export interface L3Manifest {
  readonly javaBinary?: string
  readonly servers: readonly L3ArtifactEntry[]
}

export interface RunningL3Server {
  readonly flavor: string
  readonly version: string
  readonly port: number
  readonly logs: string[]
  stop(): Promise<void>
}

export async function loadAndVerifyL3Manifest(manifestPath: string): Promise<L3Manifest> {
  const raw = await readFile(manifestPath, 'utf8')
  const manifest = JSON.parse(raw) as L3Manifest
  if (!Array.isArray(manifest.servers) || manifest.servers.length === 0) {
    throw new Error(`L3 manifest ${manifestPath} has no server entries`)
  }
  const baseDir = path.dirname(path.resolve(manifestPath))
  for (const srv of manifest.servers) {
    const absJar = path.resolve(baseDir, srv.jarPath)
    const bytes = await readFile(absJar)
    const actualSha = createHash('sha256').update(bytes).digest('hex')
    if (actualSha.toLowerCase() !== srv.sha256.toLowerCase()) {
      throw new Error(
        `SHA-256 mismatch for L3 JAR ${srv.flavor}@${srv.version}: expected ${srv.sha256}, got ${actualSha}`,
      )
    }
  }
  return manifest
}

function killProcessTree(child: ChildProcess): Promise<void> {
  return new Promise((resolve) => {
    if (child.exitCode !== null || !child.pid) {
      resolve()
      return
    }
    const done = () => resolve()
    child.once('exit', done)
    if (process.platform === 'win32') {
      const killer = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
      killer.once('exit', () => {
        setTimeout(done, 250).unref?.()
      })
    } else {
      try {
        process.kill(-child.pid, 'SIGKILL')
      } catch {
        child.kill('SIGKILL')
      }
      setTimeout(done, 250).unref?.()
    }
  })
}

export async function startPreProvisionedL3Server(
  entry: L3ArtifactEntry,
  opts: { javaBinary?: string; workDir: string; port: number; readyTimeoutMs?: number },
): Promise<RunningL3Server> {
  const javaBin = opts.javaBinary ?? 'java'
  const isVelocity = entry.flavor === 'velocity'
  const args = [
    '-Xmx1024M',
    '-Xms256M',
    ...(entry.javaArgs ?? []),
    '-jar',
    path.resolve(entry.jarPath),
    ...(isVelocity ? [] : ['nogui']),
  ]
  const child = spawn(javaBin, args, {
    cwd: opts.workDir,
    detached: process.platform !== 'win32',
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  const logs: string[] = []

  await new Promise<void>((resolve, reject) => {
    const timeoutMs = opts.readyTimeoutMs ?? 60000
    const timer = setTimeout(() => {
      reject(new Error(`L3 server ${entry.flavor}@${entry.version} failed to start within ${timeoutMs}ms`))
    }, timeoutMs)

    const onChunk = (buf: Buffer) => {
      const line = buf.toString('utf8')
      logs.push(line)
      if (/Done \([0-9.]+s\)!|Server started/i.test(line)) {
        clearTimeout(timer)
        resolve()
      }
    }
    child.stdout?.on('data', onChunk)
    child.stderr?.on('data', onChunk)
    child.once('exit', (code) => {
      clearTimeout(timer)
      reject(new Error(`L3 server ${entry.flavor}@${entry.version} exited early (code=${code})`))
    })
  })

  return {
    flavor: entry.flavor,
    version: entry.version,
    port: opts.port,
    logs,
    async stop() {
      try {
        child.stdin?.write('stop\n')
      } catch {
        // ignore
      }
      await new Promise((r) => setTimeout(r, 1500))
      await killProcessTree(child)
    },
  }
}
