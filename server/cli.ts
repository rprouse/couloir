import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { prepareImport, summarizeBundle } from '../src/features/backup/prepareImport'
import { BackupFormatError, readBackup } from '../src/features/backup/readBackup'
import { SqlStorageProvider } from '../src/storage/sqlProvider'
import { backupNow } from './backups'
import { NodeSqlBackend } from './nodeBackend'

// The server's command line: things that act on the whole data folder and
// must never be API routes (bulk restore, database snapshots), plus account
// management (Phase 23.4). Run in the container with
//   docker exec -it couloir node dist-server/cli.js <command>
// or locally with `npm run cli -- <command>`. Uses DATA_DIR and BACKUP_KEEP
// like the server, so it works on the live data folder while the server runs:
// SQLite's WAL and busy_timeout serialize its writes with the server's.

export interface CliIo {
  out(text: string): void
  err(text: string): void
  /** Ask a yes/no question. Resolves false when there's no terminal to ask on. */
  confirm(question: string): Promise<boolean>
  env: Record<string, string | undefined>
}

const USAGE = `Usage: cli.js <command>

Commands:
  backup                 Snapshot the database into DATA_DIR/backups now
  restore <zip> [--yes]  Merge a Couloir backup ZIP into the library
                         (newer rows win, nothing is deleted)
  help                   Show this help

Environment: DATA_DIR (./data), BACKUP_KEEP (14)
`

function dataDir(io: CliIo): string {
  return resolve(io.env.DATA_DIR ?? './data')
}

function backupKeep(io: CliIo): number {
  return Math.max(1, Number(io.env.BACKUP_KEEP ?? 14) || 14)
}

async function withStorage<T>(io: CliIo, fn: (storage: SqlStorageProvider, backend: NodeSqlBackend) => Promise<T>): Promise<T> {
  const backend = new NodeSqlBackend(dataDir(io))
  const storage = new SqlStorageProvider(backend)
  // init() runs pending migrations, so a restore into an empty folder (or one
  // an older image left behind) gets the current schema first.
  await storage.init()
  try {
    return await fn(storage, backend)
  } finally {
    await storage.close()
  }
}

async function backup(io: CliIo): Promise<number> {
  const dir = join(dataDir(io), 'backups')
  const { file, removed } = await withStorage(io, (_storage, backend) => backupNow(backend, dir, backupKeep(io)))
  io.out(`Wrote ${file}\n`)
  if (removed.length) io.out(`Pruned ${removed.join(', ')}\n`)
  return 0
}

async function* bytesOf(data: Uint8Array): AsyncIterable<Uint8Array> {
  yield data
}

async function restore(io: CliIo, args: string[]): Promise<number> {
  const yes = args.includes('--yes')
  const paths = args.filter((a) => a !== '--yes')
  if (paths.length !== 1) {
    io.err('restore needs exactly one ZIP file: cli.js restore <zip> [--yes]\n')
    return 2
  }
  const zipPath = resolve(paths[0])

  let data: Uint8Array
  try {
    data = await readFile(zipPath)
  } catch (err) {
    io.err(`Couldn't read ${zipPath}: ${err instanceof Error ? err.message : String(err)}\n`)
    return 1
  }

  let missingThumbs = 0
  let prepared
  try {
    // There's no image library on the server, so a photo whose thumbnail is
    // missing from the ZIP (a damaged backup; exports always include both)
    // uses its full image as the thumbnail. It still shows, just larger.
    prepared = await prepareImport(await readBackup(bytesOf(data)), async (full) => {
      missingThumbs++
      return full
    })
  } catch (err) {
    if (err instanceof BackupFormatError) {
      io.err(`${err.message}\n`)
      return 1
    }
    throw err
  }

  io.out(`${zipPath}: ${summarizeBundle(prepared.bundle)}.\n`)
  if (prepared.droppedPhotos > 0) io.out(`${prepared.droppedPhotos} photos will be skipped (image missing from the backup).\n`)
  if (missingThumbs > 0) io.out(`${missingThumbs} photos have no thumbnail; their full image will be used.\n`)
  io.out(`Merging into ${dataDir(io)}: newer rows win, nothing is deleted.\n`)

  if (!yes && !(await io.confirm('Restore? [y/N] '))) {
    io.out('Nothing restored.\n')
    return 1
  }

  await withStorage(io, (storage) => storage.importAll(prepared.bundle, prepared.photos, prepared.thumbs))
  io.out('Done. Reload Couloir in your browser to see it.\n')
  return 0
}

/** Runs one command. Resolves to the process exit code. */
export async function runCli(argv: string[], io: CliIo): Promise<number> {
  const [command, ...args] = argv
  switch (command) {
    case 'backup':
      return backup(io)
    case 'restore':
      return restore(io, args)
    case undefined:
    case 'help':
    case '--help':
    case '-h':
      io.out(USAGE)
      return command === undefined ? 2 : 0
    default:
      io.err(`Unknown command: ${command}\n\n${USAGE}`)
      return 2
  }
}
