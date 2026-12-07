import { mkdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { prepareImport, summarizeBundle } from '../src/features/backup/prepareImport'
import { BackupFormatError, readBackup } from '../src/features/backup/readBackup'
import { SqlStorageProvider } from '../src/storage/sqlProvider'
import {
  AccountError, checkNewAccount, createAccount, createAuth, listAccounts, loadSecret, MIN_PASSWORD_LENGTH, removeAccount,
  requireAccount, resetPassword,
  type BetterAuthInstance, type CouloirAuth,
} from './auth'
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
  /**
   * Read a password: typed without echo on a terminal, else the next line of
   * stdin (so `echo pw | cli.js user add rob` works). Null when there's none.
   */
  readPassword(prompt: string): Promise<string | null>
  /** stdin is a terminal: passwords are typed twice, and questions can be asked. */
  interactive: boolean
  env: Record<string, string | undefined>
}

const USAGE = `Usage: cli.js <command>

Commands:
  user add <username> [--name "Full Name"] [--email you@example.com]
                         Create an account (asks for its password)
  user reset-password <username>
                         Set a new password and sign the account out everywhere
  user list              List accounts and how many sessions are signed in
  user remove <username> [--yes]
                         Delete an account and end its sessions
  backup                 Snapshot couloir.db and auth.db into DATA_DIR/backups now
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
  const { files, removed, failures } = await withStorage(io, (_storage, backend) =>
    withCouloirAuth(io, (auth) =>
      backupNow([{ name: 'couloir', db: backend }, { name: 'auth', db: auth }], dir, backupKeep(io))))
  for (const file of files) io.out(`Wrote ${file}\n`)
  if (removed.length) io.out(`Pruned ${removed.join(', ')}\n`)
  for (const { name, error } of failures) {
    io.err(`Couldn't snapshot ${name}.db: ${error instanceof Error ? error.message : String(error)}\n`)
  }
  return failures.length ? 1 : 0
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

// --- Arguments ---------------------------------------------------------------

class UsageError extends Error {
  name = 'UsageError'
}

interface ParsedArgs {
  positional: string[]
  values: Record<string, string>
  flags: Set<string>
}

/** `--key value`, `--key=value` for the names in `valued`; bare `--flag` for those in `flags`. */
function parseArgs(args: string[], valued: string[], flags: string[] = []): ParsedArgs {
  const parsed: ParsedArgs = { positional: [], values: {}, flags: new Set() }
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (!arg.startsWith('--')) {
      parsed.positional.push(arg)
      continue
    }
    const eq = arg.indexOf('=')
    const name = arg.slice(2, eq === -1 ? undefined : eq)
    if (valued.includes(name)) {
      const value = eq === -1 ? args[++i] : arg.slice(eq + 1)
      if (value === undefined || value === '') throw new UsageError(`--${name} needs a value`)
      parsed.values[name] = value
    } else if (flags.includes(name) && eq === -1) {
      parsed.flags.add(name)
    } else {
      throw new UsageError(`Unknown option: ${arg}`)
    }
  }
  return parsed
}

function oneUsername(parsed: ParsedArgs, usage: string): string {
  if (parsed.positional.length !== 1) throw new UsageError(`Usage: cli.js ${usage}`)
  return parsed.positional[0]
}

// --- Accounts ----------------------------------------------------------------

// Opens DATA_DIR/auth.db the same way the server does (same secret file), so
// the server sees changes at once. BetterAuth's own log is silenced: these
// commands make no HTTP requests, and failures arrive as exceptions.
async function withCouloirAuth<T>(io: CliIo, fn: (auth: CouloirAuth) => Promise<T>): Promise<T> {
  const dir = dataDir(io)
  await mkdir(dir, { recursive: true })
  const auth = createAuth({ dataDir: dir, secret: await loadSecret(dir, io.env), publicUrl: null, trustedOrigins: [], log: () => {} })
  try {
    await auth.migrate()
    return await fn(auth)
  } finally {
    auth.close()
  }
}

function withAuth<T>(io: CliIo, fn: (auth: BetterAuthInstance) => Promise<T>): Promise<T> {
  return withCouloirAuth(io, (auth) => fn(auth.auth))
}

async function askNewPassword(io: CliIo): Promise<string> {
  const password = await io.readPassword(`New password (at least ${MIN_PASSWORD_LENGTH} characters): `)
  if (password === null || password === '') throw new AccountError('No password given.')
  if (io.interactive) {
    const again = await io.readPassword('Type it again: ')
    if (again !== password) throw new AccountError("The passwords don't match.")
  }
  return password
}

function day(date: Date): string {
  return date.toISOString().slice(0, 10)
}

async function user(io: CliIo, args: string[]): Promise<number> {
  const [sub, ...rest] = args
  switch (sub) {
    case 'add': {
      const parsed = parseArgs(rest, ['name', 'email'])
      const username = oneUsername(parsed, 'user add <username> [--name "Full Name"] [--email you@example.com]')
      const account = { username, name: parsed.values.name, email: parsed.values.email }
      const created = await withAuth(io, async (auth) => {
        // Refuse a bad or taken username before asking for a password.
        await checkNewAccount(auth, account)
        return createAccount(auth, { ...account, password: await askNewPassword(io) })
      })
      io.out(`Created ${created.username}. Sign in to Couloir with that username.\n`)
      return 0
    }
    case 'reset-password': {
      const username = oneUsername(parseArgs(rest, []), 'user reset-password <username>')
      const ended = await withAuth(io, async (auth) => {
        await requireAccount(auth, username)
        return resetPassword(auth, username, await askNewPassword(io))
      })
      io.out(`Password changed for ${username.toLowerCase()}. Signed out of ${ended} ${ended === 1 ? 'session' : 'sessions'}.\n`)
      return 0
    }
    case 'list': {
      parseArgs(rest, [])
      const accounts = await withAuth(io, listAccounts)
      if (accounts.length === 0) {
        io.out('No accounts yet. Create one with: cli.js user add <username>\n')
        return 0
      }
      const rows = [
        ['USERNAME', 'NAME', 'EMAIL', 'CREATED', 'SESSIONS'],
        ...accounts.map((a) => [a.username, a.name, a.email ?? '-', day(a.createdAt), String(a.activeSessions)]),
      ]
      const widths = rows[0].map((_, col) => Math.max(...rows.map((r) => r[col].length)))
      for (const row of rows) io.out(`${row.map((cell, col) => cell.padEnd(widths[col])).join('  ').trimEnd()}\n`)
      return 0
    }
    case 'remove': {
      const parsed = parseArgs(rest, [], ['yes'])
      const username = oneUsername(parsed, 'user remove <username> [--yes]').toLowerCase()
      return withAuth(io, async (auth) => {
        await requireAccount(auth, username)
        // Phase 23 has one shared library, so only the account goes.
        if (!parsed.flags.has('yes') && !(await io.confirm(`Remove the account ${username} and sign it out everywhere? The library is kept. [y/N] `))) {
          io.out('Nothing removed.\n')
          return 1
        }
        await removeAccount(auth, username)
        io.out(`Removed ${username}.\n`)
        return 0
      })
    }
    default:
      throw new UsageError(sub ? `Unknown user command: ${sub}` : 'user needs a command: add, reset-password, list or remove')
  }
}

/** Runs one command. Resolves to the process exit code. */
export async function runCli(argv: string[], io: CliIo): Promise<number> {
  try {
    return await dispatch(argv, io)
  } catch (err) {
    if (err instanceof UsageError) {
      io.err(`${err.message}\n\n${USAGE}`)
      return 2
    }
    if (err instanceof AccountError) {
      io.err(`${err.message}\n`)
      return 1
    }
    throw err
  }
}

async function dispatch(argv: string[], io: CliIo): Promise<number> {
  const [command, ...args] = argv
  switch (command) {
    case 'user':
      return user(io, args)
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
