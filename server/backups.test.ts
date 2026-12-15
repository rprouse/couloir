// @vitest-environment node
import { chmod, mkdir, mkdtemp, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildRoute } from '../src/storage/contract'
import { SqlStorageProvider } from '../src/storage/sqlProvider'
import { backupFileName, backupNow, prune, scheduleBackups, snapshot, type BackupTarget } from './backups'
import { createAccount, createAuth, type CouloirAuth } from './auth'
import { NodeSqlBackend } from './nodeBackend'
import { DatabaseSync } from './sqlite'

let dataDir: string
let backupDir: string
let backend: NodeSqlBackend
let storage: SqlStorageProvider
let library: BackupTarget

beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'couloir-backup-'))
  backupDir = join(dataDir, 'backups')
  backend = new NodeSqlBackend(dataDir)
  storage = new SqlStorageProvider(backend)
  library = { name: 'couloir', db: backend }
  await storage.init()
  await storage.saveRoute(buildRoute({ name: 'Snapshot me' }))
})

afterEach(async () => {
  await storage.close()
  await rm(dataDir, { recursive: true, force: true })
})

// Open a snapshot file on its own and read the routes back.
function routeNamesIn(file: string): string[] {
  const db = new DatabaseSync(file)
  try {
    return (db.prepare('SELECT name FROM routes').all() as { name: string }[]).map((r) => r.name)
  } finally {
    db.close()
  }
}

describe('backupFileName', () => {
  it('names snapshots by UTC date', () => {
    expect(backupFileName('couloir', new Date('2026-10-26T23:30:00-07:00'))).toBe('couloir-20261027.db')
    expect(backupFileName('auth', new Date('2026-10-26T12:00:00Z'))).toBe('auth-20261026.db')
  })
})

describe('snapshot', () => {
  it('writes a self-contained copy that opens and holds the data', async () => {
    const file = await snapshot(library, backupDir, new Date('2026-10-26T12:00:00Z'))
    expect(file).toBe(join(backupDir, 'couloir-20261026.db'))
    expect(routeNamesIn(file)).toEqual(['Snapshot me'])
  })

  it('replaces the same day\'s snapshot and leaves no temp file', async () => {
    const day = new Date('2026-10-26T08:00:00Z')
    await snapshot(library, backupDir, day)
    await storage.saveRoute(buildRoute({ name: 'Renamed later that day' }))
    const file = await snapshot(library, backupDir, new Date('2026-10-26T20:00:00Z'))
    expect(routeNamesIn(file)).toEqual(['Renamed later that day'])
    expect(await readdir(backupDir)).toEqual(['couloir-20261026.db'])
  })

  it('works while the app keeps writing', async () => {
    const writes = Promise.all(
      Array.from({ length: 20 }, (_, i) => storage.saveRoute(buildRoute({ id: `r${i}`, source_hash: `h${i}` }))),
    )
    const file = await snapshot(library, backupDir, new Date('2026-10-26T12:00:00Z'))
    await writes
    expect(routeNamesIn(file).length).toBeGreaterThanOrEqual(1)
  })
})

describe('prune', () => {
  it('keeps the newest N snapshots and ignores other files', async () => {
    await snapshot(library, backupDir, new Date('2026-10-20T00:00:00Z'))
    for (const day of ['20261021', '20261022', '20261023']) {
      await writeFile(join(backupDir, `couloir-${day}.db`), '')
    }
    await writeFile(join(backupDir, 'notes.txt'), 'keep me')

    expect(await prune(backupDir, 'couloir', 2)).toEqual(['couloir-20261021.db', 'couloir-20261020.db'])
    expect((await readdir(backupDir)).sort()).toEqual(['couloir-20261022.db', 'couloir-20261023.db', 'notes.txt'])
  })

  it('always keeps at least the newest snapshot', async () => {
    await snapshot(library, backupDir, new Date('2026-10-26T00:00:00Z'))
    expect(await prune(backupDir, 'couloir', 0)).toEqual([])
  })
})

describe('backupNow', () => {
  it('writes a snapshot and prunes to keep', async () => {
    await snapshot(library, backupDir, new Date('2026-10-24T00:00:00Z'))
    await snapshot(library, backupDir, new Date('2026-10-25T00:00:00Z'))
    const { files, removed, failures } = await backupNow([library], backupDir, 2, new Date('2026-10-26T00:00:00Z'))
    expect(files).toEqual([join(backupDir, 'couloir-20261026.db')])
    expect(removed).toEqual(['couloir-20261024.db'])
    expect(failures).toEqual([])
    expect((await readdir(backupDir)).sort()).toEqual(['couloir-20261025.db', 'couloir-20261026.db'])
  })
})

describe('scheduleBackups', () => {
  beforeEach(() => {
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  // Generous: CI runners and containers snapshot far slower than a dev box.
  const WAIT = { timeout: 10_000 }

  it('snapshots and prunes immediately, then on each interval', async () => {
    let day = 1
    const stop = scheduleBackups({
      targets: [library],
      dir: backupDir,
      keep: 2,
      intervalMs: 20,
      now: () => new Date(Date.UTC(2026, 9, day++)),
    })
    try {
      // At least four runs have started (days 1-4).
      await vi.waitFor(() => expect(day).toBeGreaterThan(4), WAIT)
    } finally {
      await stop()
    }
    // Counted after stop(): mid-run there can briefly be keep + 1 files.
    const names = (await readdir(backupDir)).sort()
    expect(names).toHaveLength(2)
    expect(names.every((n) => /^couloir-202610\d\d\.db$/.test(n))).toBe(true)
  })

  it('skips ticks while a snapshot is still running instead of queueing them', async () => {
    // The fake writes no file, so each run's rename fails and is logged.
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
    let active = 0
    let maxActive = 0
    let calls = 0
    let release: () => void = () => {}
    const slow = {
      snapshotTo: async () => {
        calls++
        active++
        maxActive = Math.max(maxActive, active)
        await new Promise<void>((resolve) => { release = resolve })
        active--
      },
    }
    const stop = scheduleBackups({ targets: [{ name: 'couloir', db: slow }], dir: backupDir, keep: 2, intervalMs: 5 })
    try {
      // Let many ticks pass while the first snapshot is held open.
      await new Promise((resolve) => setTimeout(resolve, 100))
      expect(calls).toBe(1)
      release()
      await vi.waitFor(() => expect(calls).toBe(2), WAIT)
      release()
    } finally {
      const stopped = stop()
      release()
      await stopped
    }
    expect(maxActive).toBe(1)
  })

  it('logs a failed snapshot and keeps going', async () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
    const failing = { snapshotTo: () => Promise.reject(new Error('disk full')) }
    const stop = scheduleBackups({ targets: [{ name: 'couloir', db: failing }], dir: backupDir, keep: 2, intervalMs: 20 })
    try {
      await vi.waitFor(() => expect(stderr.mock.calls.length).toBeGreaterThanOrEqual(2), WAIT)
    } finally {
      await stop()
    }
    expect(String(stderr.mock.calls[0][0])).toMatch(/scheduled backup \(couloir\): .*disk full/)
  })
})

describe('auth.db alongside the library', () => {
  let auth: CouloirAuth

  beforeEach(async () => {
    auth = createAuth({ dataDir, secret: 's'.repeat(43), publicUrl: null, trustedOrigins: [], log: () => {} })
    await auth.migrate()
    await createAccount(auth.auth, { username: 'rob', password: 'correct horse battery' })
  })

  afterEach(() => auth.close())

  function usernamesIn(file: string): string[] {
    const db = new DatabaseSync(file)
    try {
      return (db.prepare('SELECT username FROM user').all() as { username: string }[]).map((r) => r.username)
    } finally {
      db.close()
    }
  }

  it('snapshots both databases, each to its own file', async () => {
    const { files, failures } = await backupNow(
      [library, { name: 'auth', db: auth }], backupDir, 14, new Date('2026-10-26T00:00:00Z'))
    expect(failures).toEqual([])
    expect(files).toEqual([join(backupDir, 'couloir-20261026.db'), join(backupDir, 'auth-20261026.db')])
    expect(routeNamesIn(files[0])).toEqual(['Snapshot me'])
    expect(usernamesIn(files[1])).toEqual(['rob'])
  })

  it.skipIf(process.platform === 'win32')('makes auth snapshots owner-only, older ones included, and leaves the library\'s alone', async () => {
    await mkdir(backupDir, { recursive: true })
    const old = join(backupDir, 'auth-20261020.db')
    await writeFile(old, '')
    await chmod(old, 0o644)
    const { files, failures } = await backupNow([library, { name: 'auth', db: auth }], backupDir, 14, new Date('2026-10-26T00:00:00Z'))
    expect(failures).toEqual([])
    const mode = async (file: string) => (await stat(file)).mode & 0o777
    expect(await mode(files[0])).toBe(0o666 & ~process.umask())
    expect(await mode(files[1])).toBe(0o600)
    expect(await mode(old)).toBe(0o600)
  })

  it('snapshots auth.db while a BetterAuth transaction is open', async () => {
    const ctx = await auth.auth.$context
    let snapshotted: string | null = null
    await ctx.adapter.transaction(async (tx) => {
      await tx.create({ model: 'verification', data: { identifier: 'x', value: 'y', expiresAt: new Date() } })
      snapshotted = await snapshot({ name: 'auth', db: auth }, backupDir, new Date('2026-10-26T00:00:00Z'))
    })
    expect(snapshotted && usernamesIn(snapshotted)).toEqual(['rob'])
  })

  it('prunes each kind on its own', async () => {
    await mkdir(backupDir, { recursive: true })
    for (const day of ['20261020', '20261021', '20261022']) {
      await writeFile(join(backupDir, `couloir-${day}.db`), '')
    }
    await writeFile(join(backupDir, 'auth-20261019.db'), '')
    const { removed } = await backupNow([library, { name: 'auth', db: auth }], backupDir, 2, new Date('2026-10-26T00:00:00Z'))
    // couloir keeps 1026 and 1022; auth keeps 1026 and its one older file.
    expect(removed.sort()).toEqual(['couloir-20261020.db', 'couloir-20261021.db'])
    expect((await readdir(backupDir)).filter((n) => n.startsWith('auth-')).sort()).toEqual(['auth-20261019.db', 'auth-20261026.db'])
  })

  it('still writes the other snapshot when one fails, and skips pruning the failed one', async () => {
    await snapshot({ name: 'auth', db: auth }, backupDir, new Date('2026-10-20T00:00:00Z'))
    const broken: BackupTarget = { name: 'auth', db: { snapshotTo: () => Promise.reject(new Error('disk full')) } }
    const { files, removed, failures } = await backupNow([library, broken], backupDir, 1, new Date('2026-10-26T00:00:00Z'))
    expect(files).toEqual([join(backupDir, 'couloir-20261026.db')])
    expect(failures).toEqual([{ name: 'auth', error: expect.objectContaining({ message: 'disk full' }) }])
    expect(removed).toEqual([])
    expect(await readdir(backupDir)).toContain('auth-20261020.db')
  })
})
