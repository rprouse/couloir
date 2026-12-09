// @vitest-environment node
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { importContract, storageContract, buildRoute, buildWaypoint } from '../src/storage/contract'
import { makeNote } from '../src/features/snowpack/snowpackNote.fixture'
import { SchemaVersionError } from '../src/storage/errors'
import { MIGRATIONS, SCHEMA_VERSION } from '../src/storage/migrations'
import { SqlStorageProvider } from '../src/storage/sqlProvider'
import { NodeSqlBackend } from './nodeBackend'

const tempDirs: string[] = []

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'couloir-test-'))
  tempDirs.push(dir)
  return dir
}

async function removeTempDirs(): Promise<void> {
  for (const dir of tempDirs.splice(0)) await rm(dir, { recursive: true, force: true })
}

storageContract('SqlStorageProvider on NodeSqlBackend', {
  create: async () => new SqlStorageProvider(new NodeSqlBackend(await tempDir())),
  cleanup: removeTempDirs,
})

importContract('SqlStorageProvider on NodeSqlBackend', {
  create: async () => new SqlStorageProvider(new NodeSqlBackend(await tempDir())),
  cleanup: removeTempDirs,
})

describe('NodeSqlBackend', () => {
  let dir: string
  const open: NodeSqlBackend[] = []

  async function backend(): Promise<NodeSqlBackend> {
    const b = new NodeSqlBackend(dir)
    open.push(b)
    return b
  }

  beforeEach(async () => {
    dir = await tempDir()
  })

  afterEach(async () => {
    for (const b of open.splice(0)) await b.close()
    await removeTempDirs()
  })

  it('persists data across reopening the same directory', async () => {
    const first = new SqlStorageProvider(await backend())
    await first.init()
    await first.saveRoute(buildRoute())
    await first.close()

    const second = new SqlStorageProvider(await backend())
    await second.init()
    expect((await second.getRoute('route-1'))?.name).toBe('Test Route')
    await second.close()
  })

  it('reads an unknown waypoint icon name as null', async () => {
    const db = await backend()
    const storage = new SqlStorageProvider(db)
    await storage.init()
    await storage.saveWaypoint(buildWaypoint({ icon: 'cabin' }))
    await db.run(`UPDATE waypoints SET icon = 'not_an_icon' WHERE id = 'wp-1'`)
    expect((await storage.getWaypoint('wp-1'))?.icon).toBeNull()
  })

  it('upgrades a v4 database: existing items become Unfiled and visible', async () => {
    // Build a v4 database by hand (migrations 1-4 only) holding one route, as
    // an existing library would be before Phase 15. Migration 1 creates
    // schema_version.
    const raw = await backend()
    await raw.init()
    for (const m of MIGRATIONS.filter((m) => m.version <= 4)) await raw.run(m.sql)
    await raw.run(`DELETE FROM schema_version`)
    await raw.run(`INSERT INTO schema_version (version, applied_at) VALUES (4, 'then')`)
    const legacy = buildRoute()
    await raw.run(
      `INSERT INTO routes (id, user_id, name, description, geojson, source_hash, source_filename,
         color, ates, technical_difficulty, distance_m, elevation_gain_m, elevation_loss_m,
         created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [legacy.id, legacy.user_id, legacy.name, legacy.description, JSON.stringify(legacy.geojson),
        legacy.source_hash, legacy.source_filename, legacy.color, legacy.ates,
        legacy.technical_difficulty, legacy.distance_m, legacy.elevation_gain_m,
        legacy.elevation_loss_m, legacy.created_at, legacy.updated_at],
    )
    await raw.close()

    const storage = new SqlStorageProvider(await backend())
    await storage.init()
    expect(await storage.getRoute(legacy.id)).toEqual(legacy)  // folder_id null, hidden false
    await storage.close()
  })

  it('upgrades a v6 database: the library stays and the journal starts empty', async () => {
    const raw = await backend()
    await raw.init()
    for (const m of MIGRATIONS.filter((m) => m.version <= 6)) await raw.run(m.sql)
    await raw.run(`DELETE FROM schema_version`)
    await raw.run(`INSERT INTO schema_version (version, applied_at) VALUES (6, 'then')`)
    const legacy = buildRoute()
    await raw.run(
      `INSERT INTO routes (id, user_id, name, description, geojson, source_hash, source_filename,
         color, ates, technical_difficulty, distance_m, elevation_gain_m, elevation_loss_m,
         created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [legacy.id, legacy.user_id, legacy.name, legacy.description, JSON.stringify(legacy.geojson),
        legacy.source_hash, legacy.source_filename, legacy.color, legacy.ates,
        legacy.technical_difficulty, legacy.distance_m, legacy.elevation_gain_m,
        legacy.elevation_loss_m, legacy.created_at, legacy.updated_at],
    )
    await raw.close()

    const storage = new SqlStorageProvider(await backend())
    await storage.init()
    expect(await storage.getRoute(legacy.id)).toEqual(legacy)
    expect(await storage.getSnowpackNotes()).toEqual([])
    const note = makeNote()
    await storage.saveSnowpackNote(note)
    expect(await storage.getSnowpackNotes()).toEqual([note])
    await storage.close()
  })

  it('reads an unreadable snowpack list column as empty', async () => {
    const db = await backend()
    const storage = new SqlStorageProvider(db)
    await storage.init()
    const note = makeNote({ red_flags: ['cracking'] })
    await storage.saveSnowpackNote(note)
    await db.run(`UPDATE snowpack_notes SET problems = 'not json', red_flags = '{}' WHERE id = ?`, [note.id])
    const [read] = await storage.getSnowpackNotes()
    expect(read.problems).toEqual([])
    expect(read.red_flags).toEqual([])
  })

  it('records the schema version and lays out the data directory', async () => {
    const db = await backend()
    await new SqlStorageProvider(db).init()
    expect(await db.one(`SELECT version FROM schema_version`)).toEqual({ version: SCHEMA_VERSION })
    expect((await readdir(dir)).sort()).toEqual(
      expect.arrayContaining(['couloir.db', 'photos']),
    )
  })

  it('opens the database in WAL mode with foreign keys enforced', async () => {
    const db = await backend()
    await db.init()
    expect(await db.one('PRAGMA journal_mode')).toEqual({ journal_mode: 'wal' })
    expect(await db.one('PRAGMA foreign_keys')).toEqual({ foreign_keys: 1 })
  })

  it('refuses a database newer than this build', async () => {
    const db = await backend()
    await new SqlStorageProvider(db).init()
    await db.run(`UPDATE schema_version SET version = ?`, [SCHEMA_VERSION + 1])
    await db.close()

    await expect(new SqlStorageProvider(await backend()).init())
      .rejects.toBeInstanceOf(SchemaVersionError)
  })

  it('rolls back the whole transaction when one op fails', async () => {
    const db = await backend()
    await new SqlStorageProvider(db).init()
    await expect(db.tx([
      { sql: `INSERT INTO tags (id, name, color, created_at) VALUES (?, ?, ?, ?)`, params: ['t1', 'A', '#fff', 'now'] },
      { sql: `INSERT INTO no_such_table VALUES (1)` },
    ])).rejects.toThrow()
    expect(await db.all(`SELECT id FROM tags`)).toEqual([])
  })

  it('keeps a transaction to itself while other calls arrive mid-flight', async () => {
    const db = await backend()
    await new SqlStorageProvider(db).init()
    const insertTag = (id: string) => ({
      sql: `INSERT INTO tags (id, name, color, created_at) VALUES (?, ?, ?, ?)`,
      params: [id, id, '#fff', 'now'],
    })
    // Start a transaction that will fail on its second op, and issue an
    // unrelated write before it settles. The unrelated write must not be
    // swept into (and rolled back with) the failing transaction.
    const failing = db.tx([insertTag('in-tx'), { sql: `INSERT INTO no_such_table VALUES (1)` }])
    const independent = db.run(insertTag('outside').sql, insertTag('outside').params)
    await expect(failing).rejects.toThrow()
    await independent
    expect(await db.all(`SELECT id FROM tags ORDER BY id`)).toEqual([{ id: 'outside' }])
  })

  it('writes blobs atomically and reads them back', async () => {
    const db = await backend()
    await db.init()
    await db.writeBlob('photos/p1.jpg', new TextEncoder().encode('jpeg-bytes').buffer as ArrayBuffer)
    const read = await db.readBlob('photos/p1.jpg')
    expect(new TextDecoder().decode(read!)).toBe('jpeg-bytes')
    expect(await readdir(join(dir, 'photos'))).toEqual(['p1.jpg'])
  })

  it('treats missing blobs as null on read and a no-op on delete', async () => {
    const db = await backend()
    await db.init()
    expect(await db.readBlob('photos/missing.jpg')).toBeNull()
    await expect(db.deleteBlob('photos/missing.jpg')).resolves.toBeUndefined()
  })

  it('rejects blob paths that escape the data directory', async () => {
    const db = await backend()
    await db.init()
    const bytes = new ArrayBuffer(1)
    await expect(db.writeBlob('../escape.jpg', bytes)).rejects.toThrow(/escapes/)
    await expect(db.readBlob('photos/../../escape.jpg')).rejects.toThrow(/escapes/)
    await expect(db.deleteBlob('/etc/passwd')).rejects.toThrow(/escapes/)
  })
})
