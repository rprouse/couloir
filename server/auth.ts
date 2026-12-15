import { randomBytes } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { betterAuth } from 'better-auth'
import { getMigrations } from 'better-auth/db/migration'
import { username as usernamePlugin } from 'better-auth/plugins/username'
import { ensurePrivateFile, restrictToOwner } from './privateFile'
import { DatabaseSync } from './sqlite'

// Sign-in for Couloir (Phase 23), on BetterAuth. Accounts and sessions live in
// their own SQLite file, DATA_DIR/auth.db, owned by BetterAuth's schema and
// migrations, never by src/storage/migrations. The rest of the server sees
// only AppAuth: who is signed in, and a handler for /api/auth/*.
//
// Two BetterAuth behaviours are covered outside this file (see the Phase 23
// plan, 23.0 findings): the client IP it rate-limits by must come from the
// server (CLIENT_IP_HEADER, set in server/app.ts after stripping any copy the
// client sent), and the username sign-in endpoint has no CSRF check of its
// own, so server/app.ts checks Origin on every non-GET /api request.

/** The header BetterAuth reads the client IP from. Only Couloir's server sets it. */
export const CLIENT_IP_HEADER = 'x-couloir-client-ip'

const AUTH_DB_FILE = 'auth.db'
const SECRET_FILE = 'auth-secret'
const DAY_S = 24 * 60 * 60
const SESSION_DAYS = 60
export const MIN_PASSWORD_LENGTH = 10
const MAX_PASSWORD_LENGTH = 128
const SIGN_IN_PER_MINUTE = 5
// The username plugin's own defaults, enforced again here because accounts
// are created through BetterAuth's internal adapter, which skips them.
const USERNAME_PATTERN = /^[a-zA-Z0-9_.]{3,30}$/

/** Who is signed in, as the rest of the server sees it. */
export interface SessionUser {
  id: string
  username: string
  name: string
}

/** What server/app.ts needs from sign-in. Tests pass a stub. */
export interface AppAuth {
  /** The signed-in user for these request headers, or null. */
  getUser(headers: Headers): Promise<SessionUser | null>
  /** BetterAuth's handler for everything under /api/auth/. */
  handler(request: Request): Promise<Response>
}

/** How the server is reached: read once from the environment by settingsFromEnv. */
export interface AccessSettings {
  /** PUBLIC_URL's origin, or null on a LAN-only server. */
  publicUrl: string | null
  /** TRUSTED_ORIGINS, each normalized to an origin. */
  trustedOrigins: string[]
  /** TRUST_PROXY=1: take the client IP from the rightmost X-Forwarded-For entry. */
  trustProxy: boolean
}

function originOf(value: string, name: string): string {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error(`${name} must be a full address like https://couloir.example.com (got ${value})`)
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error(`${name} must start with https:// or http:// (got ${value})`)
  return url.origin
}

/** PUBLIC_URL, TRUSTED_ORIGINS and TRUST_PROXY. Throws on an address it can't parse. */
export function settingsFromEnv(env: Record<string, string | undefined>): AccessSettings {
  const publicUrl = env.PUBLIC_URL?.trim() ? originOf(env.PUBLIC_URL.trim(), 'PUBLIC_URL') : null
  const trustedOrigins = (env.TRUSTED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => originOf(s, 'TRUSTED_ORIGINS'))
  const trustProxy = ['1', 'true', 'yes'].includes((env.TRUST_PROXY ?? '').trim().toLowerCase())
  return { publicUrl, trustedOrigins, trustProxy }
}

/**
 * The origins allowed to send non-GET requests: PUBLIC_URL and TRUSTED_ORIGINS,
 * or, with no PUBLIC_URL, also the request's own origin. BetterAuth's
 * trustedOrigins and Couloir's own Origin check (server/app.ts) both use this.
 */
export function allowedOrigins(settings: Pick<AccessSettings, 'publicUrl' | 'trustedOrigins'>, requestUrl: string | undefined): string[] {
  const origins = [...settings.trustedOrigins]
  if (settings.publicUrl) {
    origins.push(new URL(settings.publicUrl).origin)
  } else if (requestUrl) {
    // Either scheme: behind an HTTPS front end (tailscale serve, a proxy) the
    // server sees http://host while the browser's Origin says https://host.
    const { host } = new URL(requestUrl)
    origins.push(`http://${host}`, `https://${host}`)
  }
  return origins
}

/** One line for the startup log saying which mode sign-in is in. */
export function describeAccess(settings: AccessSettings): string {
  const mode = settings.publicUrl
    ? `${settings.publicUrl}${settings.publicUrl.startsWith('https:') ? ' (secure cookies)' : ' (not https: cookies are not Secure)'}`
    : 'LAN mode (no PUBLIC_URL)'
  const extra = settings.trustedOrigins.length ? `, also trusting ${settings.trustedOrigins.join(', ')}` : ''
  return `auth: ${mode}${extra}${settings.trustProxy ? ', client IP from X-Forwarded-For' : ''}`
}

export interface AuthOptions {
  dataDir: string
  secret: string
  /**
   * The one public address (PUBLIC_URL), e.g. https://couloir.example.com.
   * Sets the origin BetterAuth trusts and turns on Secure cookies for https.
   * Null on a LAN-only server: each request's own origin is trusted and
   * cookies aren't Secure, so plain http://unraid:8080 works.
   */
  publicUrl: string | null
  /** Extra origins to trust (TRUSTED_ORIGINS), e.g. a Tailscale name. */
  trustedOrigins: string[]
  /** Where BetterAuth's warnings go (failed sign-ins, refused origins). Defaults to stderr, the container log. */
  log?: (line: string) => void
}

function buildAuth(db: InstanceType<typeof DatabaseSync>, opts: AuthOptions) {
  const log = opts.log ?? ((line: string) => { process.stderr.write(line) })
  return betterAuth({
    appName: 'Couloir',
    database: db,
    secret: opts.secret,
    ...(opts.publicUrl ? { baseURL: opts.publicUrl } : {}),
    basePath: '/api/auth',
    trustedOrigins: (request) => allowedOrigins(opts, request?.url),
    telemetry: { enabled: false },
    // Endpoints Couloir doesn't use. Email sign-in comes with emailAndPassword
    // and would sit outside the sign-in rate limit below; the username check
    // tells anyone which accounts exist.
    disabledPaths: ['/sign-in/email', '/is-username-available'],
    emailAndPassword: {
      enabled: true,
      // Accounts are made with the server CLI only.
      disableSignUp: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
    },
    plugins: [usernamePlugin()],
    session: {
      expiresIn: SESSION_DAYS * DAY_S,
      // Renewed at most daily while in use, so a phone stays signed in.
      updateAge: DAY_S,
      // No cookie cache: every request reads the session row, so ending a
      // user's sessions (reset-password) takes effect immediately. auth.db
      // is a local file; the lookup is one indexed read.
    },
    rateLimit: {
      // On in every environment (BetterAuth's default is production only).
      enabled: true,
      storage: 'memory',
      customRules: { '/sign-in/username': { window: 60, max: SIGN_IN_PER_MINUTE } },
    },
    advanced: {
      ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
      // BetterAuth switches both off when NODE_ENV=test; keep tests honest.
      disableOriginCheck: false,
      disableCSRFCheck: false,
      useSecureCookies: opts.publicUrl?.startsWith('https:') ?? false,
    },
    logger: {
      level: 'warn',
      log: (level, message) => log(`couloir auth ${level}: ${message}\n`),
    },
  })
}

export type BetterAuthInstance = ReturnType<typeof buildAuth>

export interface CouloirAuth {
  auth: BetterAuthInstance
  /** Create or update auth.db's tables. Safe to run on every start. */
  migrate(): Promise<void>
  appAuth: AppAuth
  /** Write a consistent copy of auth.db to `targetPath` (VACUUM INTO), for the backups. */
  snapshotTo(targetPath: string): Promise<void>
  close(): void
}

export function createAuth(opts: AuthOptions): CouloirAuth {
  const dbPath = join(opts.dataDir, AUTH_DB_FILE)
  ensurePrivateFile(dbPath)
  // Also tightens files from before this was done. SQLite gives new -wal and
  // -shm files the database's own mode.
  for (const suffix of ['', '-wal', '-shm']) restrictToOwner(`${dbPath}${suffix}`)
  const db = new DatabaseSync(dbPath)
  db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA busy_timeout = 5000')
  const auth = buildAuth(db, opts)
  let closed = false
  return {
    auth,
    async migrate() {
      const { runMigrations } = await getMigrations(auth.options)
      await runMigrations()
    },
    appAuth: {
      async getUser(headers) {
        const session = await auth.api.getSession({ headers })
        if (!session) return null
        const { id, name, username } = session.user
        return { id, name, username: username ?? '' }
      },
      handler: (request) => auth.handler(request),
    },
    async snapshotTo(targetPath) {
      // From a connection of its own: BetterAuth may have a transaction open
      // on the main one, and VACUUM can't run inside a transaction. WAL lets
      // this reader see the last committed state while BetterAuth writes.
      // VACUUM INTO accepts an existing empty file, and keeps its mode.
      ensurePrivateFile(targetPath)
      const reader = new DatabaseSync(dbPath, { readOnly: true })
      try {
        reader.prepare('VACUUM INTO ?').run(targetPath)
      } finally {
        reader.close()
      }
    },
    close() {
      if (closed) return
      closed = true
      db.close()
    },
  }
}

/**
 * The session-signing secret: BETTER_AUTH_SECRET if set, else
 * DATA_DIR/auth-secret, generated (32 random bytes, mode 0600) on first use.
 * Kept on the volume so sessions survive restarts and image updates.
 */
export async function loadSecret(dataDir: string, env: Record<string, string | undefined>): Promise<string> {
  const fromEnv = env.BETTER_AUTH_SECRET?.trim()
  if (fromEnv) {
    if (fromEnv.length < 32) throw new Error('BETTER_AUTH_SECRET must be at least 32 characters')
    return fromEnv
  }
  const path = join(dataDir, SECRET_FILE)
  try {
    return (await readFile(path, 'utf8')).trim()
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
  }
  const secret = randomBytes(32).toString('base64url')
  try {
    // 'wx' fails if another process created it first; then use theirs.
    await writeFile(path, `${secret}\n`, { mode: 0o600, flag: 'wx' })
    return secret
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err
    return (await readFile(path, 'utf8')).trim()
  }
}

// --- Accounts (used by the server CLI) ---------------------------------------

export class AccountError extends Error {
  name = 'AccountError'
}

export interface NewAccount {
  username: string
  password: string
  name?: string
  email?: string
}

function checkPassword(password: string): void {
  if (password.length < MIN_PASSWORD_LENGTH) throw new AccountError(`Passwords need at least ${MIN_PASSWORD_LENGTH} characters.`)
  if (password.length > MAX_PASSWORD_LENGTH) throw new AccountError(`Passwords can be at most ${MAX_PASSWORD_LENGTH} characters.`)
}

/**
 * Check a new account's username and email (format, not taken) before asking
 * for its password. Resolves to the forms that will be stored.
 */
export async function checkNewAccount(
  auth: BetterAuthInstance,
  account: Pick<NewAccount, 'username' | 'email'>,
): Promise<{ username: string; email: string }> {
  if (!USERNAME_PATTERN.test(account.username)) {
    throw new AccountError('Usernames are 3–30 letters, digits, underscores or dots.')
  }
  // The username plugin stores the lowercased form and matches sign-ins on it.
  const username = account.username.toLowerCase()
  const ctx = await auth.$context
  const taken = await ctx.adapter.findOne({ model: 'user', where: [{ field: 'username', value: username }] })
  if (taken) throw new AccountError(`There's already an account called ${username}.`)
  // BetterAuth requires an email; nothing sends mail, so a placeholder will do.
  const email = (account.email ?? `${username}@users.couloir.invalid`).toLowerCase()
  if (await ctx.internalAdapter.findUserByEmail(email)) throw new AccountError(`${email} is already used by another account.`)
  return { username, email }
}

/**
 * Create an account. Public sign-up is off, which also blocks BetterAuth's
 * server-side signUpEmail, so this goes through its internal adapter and its
 * own password hasher (the hash format stays BetterAuth's).
 */
export async function createAccount(auth: BetterAuthInstance, account: NewAccount): Promise<SessionUser> {
  checkPassword(account.password)
  const { username, email } = await checkNewAccount(auth, account)
  const ctx = await auth.$context
  const user = await ctx.internalAdapter.createUser({
    email,
    name: account.name?.trim() || account.username,
    username,
    displayUsername: account.username,
  }, { method: 'admin' })
  await ctx.internalAdapter.linkAccount({
    userId: user.id,
    providerId: 'credential',
    accountId: user.id,
    password: await ctx.password.hash(account.password),
  })
  return { id: user.id, username, name: user.name }
}

const PLACEHOLDER_EMAIL = /@users\.couloir\.invalid$/

export interface AccountSummary {
  id: string
  username: string
  name: string
  /** Null when it's the placeholder createAccount filled in. */
  email: string | null
  createdAt: Date
  activeSessions: number
}

async function requireUser(auth: BetterAuthInstance, username: string) {
  const ctx = await auth.$context
  const user = await ctx.adapter.findOne<{ id: string; username: string }>({
    model: 'user',
    where: [{ field: 'username', value: username.toLowerCase() }],
  })
  if (!user) throw new AccountError(`There's no account called ${username.toLowerCase()}.`)
  return { ctx, user }
}

/** Throws AccountError when there's no account with this username. */
export async function requireAccount(auth: BetterAuthInstance, username: string): Promise<void> {
  await requireUser(auth, username)
}

/** Every account, oldest first, with how many sessions are still signed in. */
export async function listAccounts(auth: BetterAuthInstance): Promise<AccountSummary[]> {
  const ctx = await auth.$context
  const users = await ctx.internalAdapter.listUsers(undefined, undefined, { field: 'createdAt', direction: 'asc' })
  return Promise.all(users.map(async (u) => {
    const { username } = u as typeof u & { username?: string | null }
    const sessions = await ctx.internalAdapter.listSessions(u.id, { onlyActiveSessions: true })
    return {
      id: u.id,
      username: username ?? '',
      name: u.name,
      email: PLACEHOLDER_EMAIL.test(u.email) ? null : u.email,
      createdAt: new Date(u.createdAt),
      activeSessions: sessions.length,
    }
  }))
}

/** Set a new password and sign the account out everywhere. Resolves to the number of sessions ended. */
export async function resetPassword(auth: BetterAuthInstance, username: string, password: string): Promise<number> {
  checkPassword(password)
  const { ctx, user } = await requireUser(auth, username)
  if (!(await ctx.internalAdapter.findCredentialAccount(user.id))) {
    throw new AccountError(`${user.username} has no password to reset.`)
  }
  const ended = (await ctx.internalAdapter.listSessions(user.id, { onlyActiveSessions: true })).length
  await ctx.internalAdapter.updatePassword(user.id, await ctx.password.hash(password))
  await ctx.internalAdapter.deleteUserSessions(user.id)
  return ended
}

/** Delete an account, its password and its sessions. */
export async function removeAccount(auth: BetterAuthInstance, username: string): Promise<void> {
  const { ctx, user } = await requireUser(auth, username)
  await ctx.internalAdapter.deleteUserSessions(user.id)
  await ctx.internalAdapter.deleteAccounts(user.id)
  await ctx.internalAdapter.deleteUser(user.id)
}
