import { mkdir, readdir, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { logError } from './log'
import { restrictToOwner } from './privateFile'

// Daily database snapshots in {DATA_DIR}/backups: couloir-YYYYMMDD.db for the
// library and auth-YYYYMMDD.db for accounts and sessions, each kept and pruned
// on its own. Photos aren't copied: they are immutable files already on the
// volume, covered by whatever backs up the volume (Unraid's appdata backup,
// say). The ZIP export in Settings is the all-in-one copy of a library.

/** Anything that can write a consistent copy of its database to a new file. */
export interface Snapshotter {
  snapshotTo(targetPath: string): Promise<void>
}

/** The databases snapshotted; the name prefixes each file. */
export type BackupName = 'couloir' | 'auth'

export interface BackupTarget {
  name: BackupName
  db: Snapshotter
}

const DAY_MS = 24 * 60 * 60 * 1000

function backupFilePattern(name: BackupName): RegExp {
  return new RegExp(`^${name}-\\d{8}\\.db$`)
}

/** couloir-YYYYMMDD.db (or auth-…), in UTC so the name doesn't depend on the container's zone. */
export function backupFileName(name: BackupName, now: Date): string {
  return `${name}-${now.toISOString().slice(0, 10).replaceAll('-', '')}.db`
}

/**
 * Snapshot into `dir`, replacing today's file if there is one. Goes through a
 * temp file and a rename, so a failed snapshot never clobbers a good one.
 */
export async function snapshot(target: BackupTarget, dir: string, now: Date): Promise<string> {
  await mkdir(dir, { recursive: true })
  const file = join(dir, backupFileName(target.name, now))
  const temp = `${file}.tmp`
  await rm(temp, { force: true })
  await target.db.snapshotTo(temp)
  await rename(temp, file)
  return file
}

/** Make every auth snapshot in `dir` owner-only, including ones from before new ones were created that way. */
async function restrictAuthSnapshots(dir: string): Promise<void> {
  const pattern = backupFilePattern('auth')
  for (const file of await readdir(dir)) if (pattern.test(file)) restrictToOwner(join(dir, file))
}

/** Delete all but the newest `keep` of `name`'s snapshots in `dir`. Returns the names removed. */
export async function prune(dir: string, name: BackupName, keep: number): Promise<string[]> {
  const pattern = backupFilePattern(name)
  const names = (await readdir(dir)).filter((file) => pattern.test(file))
  // The date is in the name, so name order is age order.
  const stale = names.sort().reverse().slice(Math.max(keep, 1))
  for (const file of stale) await rm(join(dir, file), { force: true })
  return stale
}

export interface BackupResult {
  /** Snapshots written. */
  files: string[]
  /** Old snapshots pruned. */
  removed: string[]
  /** Targets whose snapshot failed. The others were still written. */
  failures: { name: BackupName; error: unknown }[]
}

/**
 * Snapshot each target now and prune each to `keep`. One target failing
 * doesn't stop the others, and a failed target's old snapshots aren't pruned.
 */
export async function backupNow(targets: BackupTarget[], dir: string, keep: number, now: Date = new Date()): Promise<BackupResult> {
  const result: BackupResult = { files: [], removed: [], failures: [] }
  for (const target of targets) {
    try {
      result.files.push(await snapshot(target, dir, now))
      result.removed.push(...(await prune(dir, target.name, keep)))
      if (target.name === 'auth') await restrictAuthSnapshots(dir)
    } catch (error) {
      result.failures.push({ name: target.name, error })
    }
  }
  return result
}

/**
 * Snapshot and prune now, then every 24 hours. Failures are logged and the
 * schedule carries on. Returns a stop function that resolves once any run in
 * progress has finished, so the databases can be closed safely after it.
 */
export function scheduleBackups(opts: {
  targets: BackupTarget[]
  dir: string
  keep: number
  intervalMs?: number
  now?: () => Date
}): () => Promise<void> {
  const now = opts.now ?? (() => new Date())
  let inFlight: Promise<void> | null = null
  const backup = async () => {
    try {
      const { files, removed, failures } = await backupNow(opts.targets, opts.dir, opts.keep, now())
      for (const { name, error } of failures) logError(`scheduled backup (${name})`, error)
      if (files.length > 0) {
        process.stdout.write(
          `couloir: backup ${files.join(', ')}${removed.length ? `, pruned ${removed.join(', ')}` : ''}\n`,
        )
      }
    } catch (err) {
      logError('scheduled backup', err)
    }
  }
  // A tick that arrives while a snapshot is still running is skipped, not
  // queued: runs never overlap, and a slow disk can't build up a backlog.
  const run = () => {
    if (inFlight) return
    inFlight = backup().finally(() => {
      inFlight = null
    })
  }
  run()
  const timer = setInterval(run, opts.intervalMs ?? DAY_MS)
  // Never keep the process alive just for backups.
  timer.unref()
  return async () => {
    clearInterval(timer)
    await inFlight
  }
}
