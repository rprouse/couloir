// @vitest-environment node
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { strToU8, unzipSync, zipSync } from 'fflate'
import { writeBackup, type BackupSink } from '../src/features/backup/writeBackup'
import { buildPhoto, buildRoute, buildTag } from '../src/storage/contract'
import { InMemoryStorageProvider } from '../src/storage/memory'
import { SqlStorageProvider } from '../src/storage/sqlProvider'
import { createAuth, loadSecret } from './auth'
import { runCli, type CliIo } from './cli'
import { NodeSqlBackend } from './nodeBackend'

let dir: string

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'couloir-cli-'))
})

afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

interface FakeIo extends CliIo {
  stdout: string
  stderr: string
  asked: string[]
}

/** `passwords` are handed out in order by readPassword, then null. */
function fakeIo(answer = false, passwords: string[] = [], interactive = false): FakeIo {
  const queue = [...passwords]
  const io: FakeIo = {
    stdout: '',
    stderr: '',
    asked: [],
    out(text) { io.stdout += text },
    err(text) { io.stderr += text },
    async confirm(question) {
      io.asked.push(question)
      return answer
    },
    async readPassword(prompt) {
      io.asked.push(prompt)
      return queue.shift() ?? null
    },
    interactive,
    env: { DATA_DIR: join(dir, 'data') },
  }
  return io
}

/** A real export ZIP, made the way the app's Export backup… does. */
async function exportZip(fill: (s: InMemoryStorageProvider) => Promise<void>): Promise<string> {
  const source = new InMemoryStorageProvider()
  await source.init()
  await fill(source)
  const chunks: Uint8Array[] = []
  const sink: BackupSink = { write: async (c) => { chunks.push(c) }, close: async () => {} }
  await writeBackup(source, sink)
  const path = join(dir, 'backup.zip')
  await writeFile(path, Buffer.concat(chunks))
  return path
}

async function withLibrary<T>(fn: (s: SqlStorageProvider) => Promise<T>): Promise<T> {
  const storage = new SqlStorageProvider(new NodeSqlBackend(join(dir, 'data')))
  await storage.init()
  try {
    return await fn(storage)
  } finally {
    await storage.close()
  }
}

describe('runCli', () => {
  it('prints help, and refuses unknown commands', async () => {
    const help = fakeIo()
    expect(await runCli(['help'], help)).toBe(0)
    expect(help.stdout).toMatch(/restore <zip>/)

    const none = fakeIo()
    expect(await runCli([], none)).toBe(2)

    const bad = fakeIo()
    expect(await runCli(['frobnicate'], bad)).toBe(2)
    expect(bad.stderr).toMatch(/Unknown command: frobnicate/)
  })

  describe('backup', () => {
    it('writes snapshots of the library and auth.db into DATA_DIR/backups', async () => {
      await runCli(['user', 'add', 'rob'], fakeIo(false, ['correct horse battery']))
      const io = fakeIo()
      expect(await runCli(['backup'], io)).toBe(0)
      const files = (await readdir(join(dir, 'data', 'backups'))).sort()
      expect(files).toEqual([expect.stringMatching(/^auth-\d{8}\.db$/), expect.stringMatching(/^couloir-\d{8}\.db$/)])
      expect(io.stdout).toMatch(/Wrote .*couloir-\d{8}\.db\nWrote .*auth-\d{8}\.db\n/)
    })
  })

  describe('restore', () => {
    it('merges an export into an existing library, photos included', async () => {
      await withLibrary((s) => s.saveRoute(buildRoute({ id: 'already-here', name: 'Mine' })))
      const zip = await exportZip(async (s) => {
        await s.saveTag(buildTag())
        await s.saveRoute(buildRoute({ tags: ['tag-1'] }))
        await s.savePhoto(buildPhoto(), new Blob(['full-bytes']), new Blob(['thumb-bytes']))
      })

      const io = fakeIo()
      expect(await runCli(['restore', zip, '--yes'], io)).toBe(0)
      expect(io.stdout).toMatch(/1 route, 0 tracks, 0 waypoints, 1 photo, 1 tag/)
      expect(io.stdout).toMatch(/Reload Couloir/)
      expect(io.asked).toEqual([])

      await withLibrary(async (s) => {
        expect((await s.getRoutes()).map((r) => r.id).sort()).toEqual(['already-here', 'route-1'])
        expect((await s.getRoute('route-1'))?.tags).toEqual(['tag-1'])
        expect(await (await s.getPhotoBlob('photo-1'))?.text()).toBe('full-bytes')
        expect(await (await s.getPhotoThumb('photo-1'))?.text()).toBe('thumb-bytes')
      })
    })

    it('asks first, and writes nothing when the answer is no', async () => {
      const zip = await exportZip((s) => s.saveRoute(buildRoute()))
      const io = fakeIo(false)
      expect(await runCli(['restore', zip], io)).toBe(1)
      expect(io.asked).toEqual(['Restore? [y/N] '])
      expect(io.stdout).toMatch(/Nothing restored/)
      await withLibrary(async (s) => expect(await s.getRoutes()).toEqual([]))
    })

    it('restores after a yes', async () => {
      const zip = await exportZip((s) => s.saveRoute(buildRoute()))
      expect(await runCli(['restore', zip], fakeIo(true))).toBe(0)
      await withLibrary(async (s) => expect(await s.getRoutes()).toHaveLength(1))
    })

    it('uses the full image when a photo has no thumbnail', async () => {
      const original = await readFile(await exportZip((s) =>
        s.savePhoto(buildPhoto(), new Blob(['full-bytes']), new Blob(['thumb-bytes']))))
      const entries = unzipSync(original)
      const withoutThumbs = Object.fromEntries(Object.entries(entries).filter(([name]) => !name.endsWith('_thumb.jpg')))
      const zip = join(dir, 'no-thumbs.zip')
      await writeFile(zip, zipSync(withoutThumbs))

      const io = fakeIo()
      expect(await runCli(['restore', zip, '--yes'], io)).toBe(0)
      expect(io.stdout).toMatch(/1 photos have no thumbnail/)
      await withLibrary(async (s) => expect(await (await s.getPhotoThumb('photo-1'))?.text()).toBe('full-bytes'))
    })

    it('refuses a ZIP that is not a Couloir backup', async () => {
      const zip = join(dir, 'other.zip')
      await writeFile(zip, zipSync({ 'readme.txt': strToU8('hello') }))
      const io = fakeIo(true)
      expect(await runCli(['restore', zip, '--yes'], io)).toBe(1)
      expect(io.stderr).toMatch(/manifest|Couloir/i)
    })

    it('refuses a missing file and a missing argument', async () => {
      const missing = fakeIo()
      expect(await runCli(['restore', join(dir, 'nope.zip')], missing)).toBe(1)
      expect(missing.stderr).toMatch(/Couldn't read/)

      const noArg = fakeIo()
      expect(await runCli(['restore'], noArg)).toBe(2)
      expect(noArg.stderr).toMatch(/exactly one ZIP/)
    })
  })
})

const PASSWORD = 'correct horse battery'

// BetterAuth's in-memory rate limiter is shared across instances: one IP per call.
let nextIp = 1

/** Signs in through the real auth.db the CLI wrote; resolves to the response status. */
async function signInStatus(username: string, password: string): Promise<number> {
  const dataDir = join(dir, 'data')
  const a = createAuth({ dataDir, secret: await loadSecret(dataDir, {}), publicUrl: null, trustedOrigins: [], log: () => {} })
  try {
    const res = await a.appAuth.handler(new Request('http://couloir.lan/api/auth/sign-in/username', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://couloir.lan', 'x-couloir-client-ip': `192.0.2.${nextIp++ % 250}` },
      body: JSON.stringify({ username, password }),
    }))
    return res.status
  } finally {
    a.close()
  }
}

async function addUser(username: string, extra: string[] = []): Promise<FakeIo> {
  const io = fakeIo(false, [PASSWORD])
  expect(await runCli(['user', 'add', username, ...extra], io)).toBe(0)
  return io
}

describe('user commands', () => {
  it('adds an account that can sign in', async () => {
    const io = await addUser('Rob', ['--name', 'Rob P', '--email=rob@example.com'])
    expect(io.stdout).toMatch(/Created rob/)
    expect(io.asked).toEqual([expect.stringMatching(/New password \(at least 10/)])
    expect(await signInStatus('rob', PASSWORD)).toBe(200)

    const list = fakeIo()
    expect(await runCli(['user', 'list'], list)).toBe(0)
    expect(list.stdout).toMatch(/^USERNAME\s+NAME\s+EMAIL\s+CREATED\s+SESSIONS\n/)
    expect(list.stdout).toMatch(/rob\s+Rob P\s+rob@example\.com\s+\d{4}-\d{2}-\d{2}\s+1\n/)
  })

  it('asks twice on a terminal and refuses a mismatch', async () => {
    const ok = fakeIo(false, [PASSWORD, PASSWORD], true)
    expect(await runCli(['user', 'add', 'rob'], ok)).toBe(0)
    expect(ok.asked).toHaveLength(2)

    const mismatch = fakeIo(false, [PASSWORD, 'something else!'], true)
    expect(await runCli(['user', 'add', 'sam'], mismatch)).toBe(1)
    expect(mismatch.stderr).toMatch(/don't match/)
    expect(await signInStatus('sam', PASSWORD)).toBe(401)
  })

  it('refuses a short password, no password, and a bad or taken username before asking', async () => {
    const short = fakeIo(false, ['short'])
    expect(await runCli(['user', 'add', 'rob'], short)).toBe(1)
    expect(short.stderr).toMatch(/at least 10/)

    const none = fakeIo()
    expect(await runCli(['user', 'add', 'rob'], none)).toBe(1)
    expect(none.stderr).toMatch(/No password given/)

    const bad = fakeIo(false, [PASSWORD])
    expect(await runCli(['user', 'add', 'no spaces'], bad)).toBe(1)
    expect(bad.asked).toEqual([])

    await addUser('rob')
    const taken = fakeIo(false, [PASSWORD])
    expect(await runCli(['user', 'add', 'ROB'], taken)).toBe(1)
    expect(taken.stderr).toMatch(/already an account called rob/)
    expect(taken.asked).toEqual([])
  })

  it('lists no accounts with a hint', async () => {
    const io = fakeIo()
    expect(await runCli(['user', 'list'], io)).toBe(0)
    expect(io.stdout).toMatch(/No accounts yet/)
  })

  it('resets a password, ending its sessions', async () => {
    await addUser('rob')
    expect(await signInStatus('rob', PASSWORD)).toBe(200)

    const before = fakeIo()
    await runCli(['user', 'list'], before)
    expect(before.stdout).toMatch(/rob\s+rob\s+-\s+\S+\s+1\n/)

    const io = fakeIo(false, ['a brand new password'])
    expect(await runCli(['user', 'reset-password', 'ROB'], io)).toBe(0)
    expect(io.stdout).toMatch(/Password changed for rob\. Signed out of 1 session\./)
    expect(await signInStatus('rob', PASSWORD)).toBe(401)
    expect(await signInStatus('rob', 'a brand new password')).toBe(200)
  })

  it('refuses to reset or remove an unknown account, before asking anything', async () => {
    const reset = fakeIo(true, [PASSWORD])
    expect(await runCli(['user', 'reset-password', 'nobody'], reset)).toBe(1)
    expect(reset.stderr).toMatch(/no account called nobody/)
    expect(reset.asked).toEqual([])

    const remove = fakeIo(true)
    expect(await runCli(['user', 'remove', 'nobody'], remove)).toBe(1)
    expect(remove.asked).toEqual([])
  })

  it('removes an account after a yes, or with --yes', async () => {
    await addUser('rob')
    await addUser('sam')

    const no = fakeIo(false)
    expect(await runCli(['user', 'remove', 'rob'], no)).toBe(1)
    expect(no.stdout).toMatch(/Nothing removed/)
    expect(await signInStatus('rob', PASSWORD)).toBe(200)

    expect(await runCli(['user', 'remove', 'rob'], fakeIo(true))).toBe(0)
    expect(await signInStatus('rob', PASSWORD)).toBe(401)

    const forced = fakeIo(false)
    expect(await runCli(['user', 'remove', 'sam', '--yes'], forced)).toBe(0)
    expect(forced.asked).toEqual([])

    const list = fakeIo()
    await runCli(['user', 'list'], list)
    expect(list.stdout).toMatch(/No accounts yet/)
  })

  it('explains usage mistakes', async () => {
    const cases: [string[], RegExp][] = [
      [['user'], /needs a command/],
      [['user', 'rename'], /Unknown user command: rename/],
      [['user', 'add'], /Usage: cli\.js user add/],
      [['user', 'add', 'a', 'b'], /Usage: cli\.js user add/],
      [['user', 'add', 'rob', '--name'], /--name needs a value/],
      [['user', 'add', 'rob', '--admin'], /Unknown option: --admin/],
      [['user', 'remove', 'rob', '--yes=no'], /Unknown option/],
    ]
    for (const [argv, message] of cases) {
      const io = fakeIo(false, [PASSWORD])
      expect(await runCli(argv, io), argv.join(' ')).toBe(2)
      expect(io.stderr).toMatch(message)
    }
  })
})
