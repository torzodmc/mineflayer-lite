import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from 'node:crypto'
import { mkdir, readdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { VaultError } from '../core/errors.js'

export interface TokenVaultOptions {
  readonly vaultDir: string
  readonly masterSecret: string | Uint8Array
  readonly kdfSaltHex?: string
}

interface EncryptedEnvelope {
  readonly v: 1
  readonly alg: 'aes-256-gcm'
  readonly ivHex: string
  readonly tagHex: string
  readonly ciphertextHex: string
}

const DEFAULT_SALT_HEX = '6d666c6974652d7661756c742d73616c742d7631'

/**
 * AES-256-GCM encrypted token vault storing per-account Microsoft/Xbox/Java auth artifacts at rest.
 * - Derives a 256-bit key via scrypt.
 * - Uses a fresh random 12-byte IV per write + 16-byte GCM authentication tag.
 * - Writes atomically via `.tmp` + `rename` with `0o600` permissions; zero plaintext touches disk.
 */
export class EncryptedTokenVault {
  readonly vaultDir: string
  private readonly key: Buffer

  constructor(options: TokenVaultOptions) {
    if (!options.masterSecret || options.masterSecret.length === 0) {
      throw new VaultError('EncryptedTokenVault requires a non-empty masterSecret')
    }
    this.vaultDir = options.vaultDir
    const salt = Buffer.from(options.kdfSaltHex ?? DEFAULT_SALT_HEX, 'hex')
    this.key = scryptSync(options.masterSecret, salt, 32)
  }

  private accountFilePath(accountKey: string): string {
    const hash = createHash('sha256').update(accountKey, 'utf8').digest('hex').slice(0, 32)
    return path.join(this.vaultDir, `${hash}.vault.json`)
  }

  async put(accountKey: string, payload: Record<string, unknown>): Promise<void> {
    await mkdir(this.vaultDir, { recursive: true, mode: 0o700 })
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', this.key, iv)
    const plaintext = Buffer.from(JSON.stringify(payload), 'utf8')
    const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()])
    const tag = cipher.getAuthTag()

    const envelope: EncryptedEnvelope = {
      v: 1,
      alg: 'aes-256-gcm',
      ivHex: iv.toString('hex'),
      tagHex: tag.toString('hex'),
      ciphertextHex: encrypted.toString('hex'),
    }

    const target = this.accountFilePath(accountKey)
    const tmp = `${target}.tmp.${process.pid}.${Date.now()}`
    await writeFile(tmp, JSON.stringify(envelope), { encoding: 'utf8', mode: 0o600 })
    await rename(tmp, target)
  }

  async get(accountKey: string): Promise<Record<string, unknown> | null> {
    const target = this.accountFilePath(accountKey)
    let raw: string
    try {
      raw = await readFile(target, 'utf8')
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return null
      throw new VaultError(`Failed to read vault entry`, { cause: err })
    }

    try {
      const env = JSON.parse(raw) as Partial<EncryptedEnvelope>
      if (
        env.v !== 1 ||
        env.alg !== 'aes-256-gcm' ||
        typeof env.ivHex !== 'string' ||
        typeof env.tagHex !== 'string' ||
        typeof env.ciphertextHex !== 'string'
      ) {
        throw new Error('Malformed vault envelope')
      }
      const decipher = createDecipheriv('aes-256-gcm', this.key, Buffer.from(env.ivHex, 'hex'))
      decipher.setAuthTag(Buffer.from(env.tagHex, 'hex'))
      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(env.ciphertextHex, 'hex')),
        decipher.final(),
      ])
      return JSON.parse(decrypted.toString('utf8')) as Record<string, unknown>
    } catch (err) {
      throw new VaultError('VAULT_DECRYPT_FAILED: invalid master key or tampered ciphertext', { cause: err })
    }
  }

  async delete(accountKey: string): Promise<void> {
    const target = this.accountFilePath(accountKey)
    try {
      await unlink(target)
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
        throw new VaultError('Failed to delete vault entry', { cause: err })
      }
    }
  }

  async listAccountHashes(): Promise<string[]> {
    try {
      const entries = await readdir(this.vaultDir)
      return entries
        .filter((f) => f.endsWith('.vault.json'))
        .map((f) => f.slice(0, -'.vault.json'.length))
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return []
      throw new VaultError('Failed to list vault entries', { cause: err })
    }
  }
}
