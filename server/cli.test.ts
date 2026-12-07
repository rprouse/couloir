// @vitest-environment node
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { strToU8, unzipSync, zipSync } from 'fflate'
import { writeBackup, type BackupSink } from '../src/features/backup/writeBackup'
import { buildPhoto, buildRoute, buildTag } from '../src/storage/contract'
import { InMemoryStorageProvider } from '../src/storage/memory'
import { SqlStorageProvider } from '../src/storage/sqlProvider'
import { runCli, type CliIo } from './cli'
import { NodeSqlBackend } from './nodeBackend'

let dir: string

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'couloir-cli-'))
})

afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

function fakeIo(answer = false): CliIo & { stdout: string; stderr: string; asked: string[] } {
  const io = {
    stdout: '',
    stderr: '',
    asked: [] as string[],
    out(text: string) { io.stdout += text },
    err(text: string) { io.stderr += text },
    async confirm(question: string) {
      io.asked.push(question)
      return answer
    },
    env: { DATA_DIR: join(dir, 'data') } as Record<string, string | undefined>,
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
    it('writes a snapshot into DATA_DIR/backups', async () => {
      const io = fakeIo()
      expect(await runCli(['backup'], io)).toBe(0)
      const files = await readdir(join(dir, 'data', 'backups'))
      expect(files).toEqual([expect.stringMatching(/^couloir-\d{8}\.db$/)])
      expect(io.stdout).toMatch(/Wrote .*couloir-\d{8}\.db/)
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
