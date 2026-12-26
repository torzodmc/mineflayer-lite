import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export interface Vec3 {
  readonly x: number
  readonly y: number
  readonly z: number
}

export interface ChunkMetaRecord {
  readonly dimension: string
  readonly cx: number
  readonly cz: number
  readonly baseSha256: string
  readonly observedByBotId: string
  readonly observedAtMs: number
}

export interface ContainerSnapshotRecord {
  readonly dimension: string
  readonly x: number
  readonly y: number
  readonly z: number
  readonly kind: string
  readonly itemsJson: string
  readonly observedByBotId: string
  readonly observedAtMs: number
}

export type PoiCategory = 'ore' | 'chest' | 'sign' | 'waypoint' | 'hazard'

export interface PoiRecord {
  readonly id: string
  readonly dimension: string
  readonly x: number
  readonly y: number
  readonly z: number
  readonly category: PoiCategory
  readonly label: string
  readonly metaJson?: string
  readonly observedByBotId: string
  readonly observedAtMs: number
}

/**
 * Shared persistent spatial knowledge database backed by Node 22+'s native `node:sqlite` (`DatabaseSync`)
 * in WAL mode with `busy_timeout = 5000` (`V2-G12`, zero native npm compile dependencies).
 */
export class SpatialWorldDb {
  readonly dbPath: string
  private readonly db: DatabaseSync

  constructor(dbPath: string) {
    this.dbPath = dbPath
    if (dbPath !== ':memory:') {
      mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true })
    }
    this.db = new DatabaseSync(dbPath)
    this.db.exec('PRAGMA journal_mode = WAL;')
    this.db.exec('PRAGMA busy_timeout = 5000;')
    this.db.exec('PRAGMA synchronous = NORMAL;')
    this.migrate()
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS chunks_meta (
        dimension TEXT NOT NULL,
        cx INTEGER NOT NULL,
        cz INTEGER NOT NULL,
        base_sha256 TEXT NOT NULL,
        observed_by TEXT NOT NULL,
        observed_at_ms INTEGER NOT NULL,
        PRIMARY KEY (dimension, cx, cz)
      );

      CREATE TABLE IF NOT EXISTS containers (
        dimension TEXT NOT NULL,
        x INTEGER NOT NULL,
        y INTEGER NOT NULL,
        z INTEGER NOT NULL,
        kind TEXT NOT NULL,
        items_json TEXT NOT NULL,
        observed_by TEXT NOT NULL,
        observed_at_ms INTEGER NOT NULL,
        PRIMARY KEY (dimension, x, y, z)
      );

      CREATE TABLE IF NOT EXISTS pois (
        id TEXT PRIMARY KEY,
        dimension TEXT NOT NULL,
        x REAL NOT NULL,
        y REAL NOT NULL,
        z REAL NOT NULL,
        category TEXT NOT NULL,
        label TEXT NOT NULL,
        meta_json TEXT,
        observed_by TEXT NOT NULL,
        observed_at_ms INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_pois_spatial ON pois (dimension, category, x, y, z);

      CREATE TABLE IF NOT EXISTS resource_locks (
        lock_key TEXT PRIMARY KEY,
        owner_bot_id TEXT NOT NULL,
        expires_at_ms INTEGER NOT NULL
      );
    `)
  }

  upsertChunkMeta(entry: ChunkMetaRecord): void {
    const stmt = this.db.prepare(`
      INSERT INTO chunks_meta (dimension, cx, cz, base_sha256, observed_by, observed_at_ms)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(dimension, cx, cz) DO UPDATE SET
        base_sha256 = excluded.base_sha256,
        observed_by = excluded.observed_by,
        observed_at_ms = excluded.observed_at_ms
    `)
    stmt.run(entry.dimension, entry.cx, entry.cz, entry.baseSha256, entry.observedByBotId, entry.observedAtMs)
  }

  upsertContainer(record: ContainerSnapshotRecord): void {
    const stmt = this.db.prepare(`
      INSERT INTO containers (dimension, x, y, z, kind, items_json, observed_by, observed_at_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(dimension, x, y, z) DO UPDATE SET
        kind = excluded.kind,
        items_json = excluded.items_json,
        observed_by = excluded.observed_by,
        observed_at_ms = excluded.observed_at_ms
    `)
    stmt.run(
      record.dimension,
      record.x,
      record.y,
      record.z,
      record.kind,
      record.itemsJson,
      record.observedByBotId,
      record.observedAtMs,
    )
  }

  upsertPoi(record: PoiRecord): void {
    const stmt = this.db.prepare(`
      INSERT INTO pois (id, dimension, x, y, z, category, label, meta_json, observed_by, observed_at_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        dimension = excluded.dimension,
        x = excluded.x,
        y = excluded.y,
        z = excluded.z,
        category = excluded.category,
        label = excluded.label,
        meta_json = excluded.meta_json,
        observed_by = excluded.observed_by,
        observed_at_ms = excluded.observed_at_ms
    `)
    stmt.run(
      record.id,
      record.dimension,
      record.x,
      record.y,
      record.z,
      record.category,
      record.label,
      record.metaJson ?? null,
      record.observedByBotId,
      record.observedAtMs,
    )
  }

  queryPoisInBox(
    dimension: string,
    min: Vec3,
    max: Vec3,
    category?: PoiCategory,
  ): PoiRecord[] {
    const minX = Math.min(min.x, max.x)
    const maxX = Math.max(min.x, max.x)
    const minY = Math.min(min.y, max.y)
    const maxY = Math.max(min.y, max.y)
    const minZ = Math.min(min.z, max.z)
    const maxZ = Math.max(min.z, max.z)

    const sql = category
      ? `SELECT id, dimension, x, y, z, category, label, meta_json, observed_by, observed_at_ms
         FROM pois
         WHERE dimension = ? AND category = ? AND x BETWEEN ? AND ? AND y BETWEEN ? AND ? AND z BETWEEN ? AND ?`
      : `SELECT id, dimension, x, y, z, category, label, meta_json, observed_by, observed_at_ms
         FROM pois
         WHERE dimension = ? AND x BETWEEN ? AND ? AND y BETWEEN ? AND ? AND z BETWEEN ? AND ?`

    const stmt = this.db.prepare(sql)
    const rows = (
      category
        ? stmt.all(dimension, category, minX, maxX, minY, maxY, minZ, maxZ)
        : stmt.all(dimension, minX, maxX, minY, maxY, minZ, maxZ)
    ) as Array<Record<string, unknown>>

    return rows.map((r) => ({
      id: String(r.id),
      dimension: String(r.dimension),
      x: Number(r.x),
      y: Number(r.y),
      z: Number(r.z),
      category: String(r.category) as PoiCategory,
      label: String(r.label),
      ...(typeof r.meta_json === 'string' ? { metaJson: r.meta_json } : {}),
      observedByBotId: String(r.observed_by),
      observedAtMs: Number(r.observed_at_ms),
    }))
  }

  findNearestPoi(
    dimension: string,
    origin: Vec3,
    category?: PoiCategory,
    limit = 10,
  ): Array<PoiRecord & { readonly distance: number }> {
    const sql = category
      ? `SELECT id, dimension, x, y, z, category, label, meta_json, observed_by, observed_at_ms
         FROM pois WHERE dimension = ? AND category = ?`
      : `SELECT id, dimension, x, y, z, category, label, meta_json, observed_by, observed_at_ms
         FROM pois WHERE dimension = ?`
    const stmt = this.db.prepare(sql)
    const rows = (category ? stmt.all(dimension, category) : stmt.all(dimension)) as Array<Record<string, unknown>>

    const mapped = rows.map((r) => {
      const x = Number(r.x)
      const y = Number(r.y)
      const z = Number(r.z)
      const distance = Math.hypot(x - origin.x, y - origin.y, z - origin.z)
      return {
        id: String(r.id),
        dimension: String(r.dimension),
        x,
        y,
        z,
        category: String(r.category) as PoiCategory,
        label: String(r.label),
        ...(typeof r.meta_json === 'string' ? { metaJson: r.meta_json } : {}),
        observedByBotId: String(r.observed_by),
        observedAtMs: Number(r.observed_at_ms),
        distance,
      }
    })
    mapped.sort((a, b) => a.distance - b.distance)
    return mapped.slice(0, Math.max(1, limit))
  }

  /**
   * Atomically acquires or renews a spatial resource lock inside an IMMEDIATE SQLite transaction.
   * Returns `true` if acquired/renewed by `ownerBotId`, `false` if held by another active bot.
   */
  acquireSpatialLock(
    lockKey: string,
    ownerBotId: string,
    ttlMs: number,
    nowMs: number = Date.now(),
  ): boolean {
    const expiresAt = nowMs + Math.max(1, ttlMs)
    this.db.exec('BEGIN IMMEDIATE;')
    try {
      const existing = this.db
        .prepare('SELECT owner_bot_id, expires_at_ms FROM resource_locks WHERE lock_key = ?')
        .get(lockKey) as { owner_bot_id: string; expires_at_ms: number } | undefined

      if (existing && existing.owner_bot_id !== ownerBotId && Number(existing.expires_at_ms) > nowMs) {
        this.db.exec('COMMIT;')
        return false
      }

      this.db
        .prepare(
          `INSERT INTO resource_locks (lock_key, owner_bot_id, expires_at_ms)
           VALUES (?, ?, ?)
           ON CONFLICT(lock_key) DO UPDATE SET
             owner_bot_id = excluded.owner_bot_id,
             expires_at_ms = excluded.expires_at_ms`,
        )
        .run(lockKey, ownerBotId, expiresAt)

      this.db.exec('COMMIT;')
      return true
    } catch (err) {
      try {
        this.db.exec('ROLLBACK;')
      } catch {
        // ignore
      }
      throw err
    }
  }

  releaseSpatialLock(lockKey: string, ownerBotId: string): void {
    this.db
      .prepare('DELETE FROM resource_locks WHERE lock_key = ? AND owner_bot_id = ?')
      .run(lockKey, ownerBotId)
  }

  close(): void {
    this.db.close()
  }
}
