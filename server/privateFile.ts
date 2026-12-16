import { chmodSync, writeFileSync } from 'node:fs'
import { logError } from './log'

// Files that hold password hashes and sessions (auth.db and its snapshots) are
// readable only by the user the server runs as. Set per file rather than with a
// process-wide umask, so photos and library backups stay manageable from shares.

const OWNER_ONLY = 0o600

/**
 * Create `path` empty and owner-only if it isn't there yet, so SQLite never
 * creates it with wider permissions. Never opens an existing file: closing a
 * second descriptor would drop SQLite's locks on it.
 */
export function ensurePrivateFile(path: string): void {
  try {
    writeFileSync(path, '', { mode: OWNER_ONLY, flag: 'wx' })
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err
  }
}

/**
 * Tighten an existing file. A missing file is fine, and one we may not change
 * (owned by another user) is logged rather than stopping the server.
 */
export function restrictToOwner(path: string): void {
  try {
    chmodSync(path, OWNER_ONLY)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') logError(`restricting permissions on ${path}`, err)
  }
}
