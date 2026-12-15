// @vitest-environment node
import { chmod, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { getMigrations } from 'better-auth/db/migration'
import { InMemoryStorageProvider } from '../src/storage/memory'
import { createApp } from './app'
import {
  AccountError, CLIENT_IP_HEADER, createAccount, createAuth, describeAccess, loadSecret, settingsFromEnv,
  type AuthOptions, type CouloirAuth,
} from './auth'

const ORIGIN = 'https://couloir.test'
const PASSWORD = 'correct horse battery'

let dir: string
const opened: CouloirAuth[] = []

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'couloir-auth-'))
})

afterEach(async () => {
  for (const a of opened.splice(0)) a.close()
  await rm(dir, { recursive: true, force: true })
})

async function setup(overrides: Partial<AuthOptions> = {}): Promise<CouloirAuth> {
  const a = createAuth({ dataDir: dir, secret: 's'.repeat(43), publicUrl: ORIGIN, trustedOrigins: [], log: () => {}, ...overrides })
  opened.push(a)
  await a.migrate()
  return a
}

let nextIp = 1
/** A fresh client IP per call by default, so tests don't share a rate-limit bucket. */
function request(path: string, body: unknown, headers: Record<string, string> = {}, base = ORIGIN): Request {
  return new Request(`${base}/api/auth${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: base,
      [CLIENT_IP_HEADER]: `203.0.113.${nextIp++ % 250}`,
      ...headers,
    },
    body: JSON.stringify(body),
  })
}

function cookieFrom(res: Response): string {
  return res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
}

async function signIn(a: CouloirAuth, username = 'rob', password = PASSWORD, headers: Record<string, string> = {}): Promise<Response> {
  return a.appAuth.handler(request('/sign-in/username', { username, password }, headers))
}

describe('createAuth', () => {
  it('creates its tables in auth.db, and migrating again changes nothing', async () => {
    const a = await setup()
    await a.migrate()
    const again = await getMigrations(a.auth.options)
    expect(again.toBeCreated).toEqual([])
    expect(again.toBeAdded).toEqual([])
    expect((await stat(join(dir, 'auth.db'))).isFile()).toBe(true)
  })

  it('signs in an account by username, and getUser resolves its cookie', async () => {
    const a = await setup()
    const created = await createAccount(a.auth, { username: 'Rob', password: PASSWORD, name: 'Rob P' })
    expect(created).toMatchObject({ username: 'rob', name: 'Rob P' })

    const res = await signIn(a, 'rob')
    expect(res.status).toBe(200)
    const user = await a.appAuth.getUser(new Headers({ cookie: cookieFrom(res) }))
    expect(user).toEqual({ id: created.id, username: 'rob', name: 'Rob P' })
    // Usernames match case-insensitively.
    expect((await signIn(a, 'ROB')).status).toBe(200)
  })

  it('refuses a wrong password or an unknown user', async () => {
    const a = await setup()
    await createAccount(a.auth, { username: 'rob', password: PASSWORD })
    expect((await signIn(a, 'rob', 'not the password')).status).toBe(401)
    expect((await signIn(a, 'nobody')).status).toBe(401)
  })

  it('has no public sign-up', async () => {
    const a = await setup()
    const res = await a.appAuth.handler(request('/sign-up/email', { email: 'a@example.com', password: PASSWORD, name: 'A' }))
    expect(res.status).toBe(400)
  })

  it('has no email sign-in or username check', async () => {
    const a = await setup()
    await createAccount(a.auth, { username: 'rob', password: PASSWORD })
    const email = await a.appAuth.handler(request('/sign-in/email', { email: 'rob@users.couloir.invalid', password: PASSWORD }))
    expect(email.status).toBe(404)
    expect((await a.appAuth.handler(request('/is-username-available', { username: 'rob' }))).status).toBe(404)
    expect((await signIn(a)).status).toBe(200)
  })

  it.skipIf(process.platform === 'win32')('keeps auth.db readable by its owner only, an existing one included', async () => {
    const mode = async (file: string) => (await stat(join(dir, file))).mode & 0o777
    const first = await setup()
    await createAccount(first.auth, { username: 'rob', password: PASSWORD })
    for (const file of ['auth.db', 'auth.db-wal', 'auth.db-shm']) expect(await mode(file), file).toBe(0o600)
    first.close()
    await chmod(join(dir, 'auth.db'), 0o644)
    const second = await setup()
    expect(await mode('auth.db')).toBe(0o600)
    expect((await signIn(second)).status).toBe(200)
  })

  it('returns null for no cookie or a made-up one', async () => {
    const a = await setup()
    expect(await a.appAuth.getUser(new Headers())).toBeNull()
    expect(await a.appAuth.getUser(new Headers({ cookie: '__Secure-better-auth.session_token=forged.value' }))).toBeNull()
  })

  it('signing out ends the session', async () => {
    const a = await setup()
    await createAccount(a.auth, { username: 'rob', password: PASSWORD })
    const cookie = cookieFrom(await signIn(a))
    const out = await a.appAuth.handler(request('/sign-out', {}, { cookie }))
    expect(out.status).toBe(200)
    expect(await a.appAuth.getUser(new Headers({ cookie }))).toBeNull()
  })

  it('ending a user\'s sessions takes effect at once', async () => {
    const a = await setup()
    const { id } = await createAccount(a.auth, { username: 'rob', password: PASSWORD })
    const cookie = cookieFrom(await signIn(a))
    await (await a.auth.$context).internalAdapter.deleteUserSessions(id)
    expect(await a.appAuth.getUser(new Headers({ cookie }))).toBeNull()
  })

  it('refuses a cookie-carrying request from another origin', async () => {
    const a = await setup()
    await createAccount(a.auth, { username: 'rob', password: PASSWORD })
    const cookie = cookieFrom(await signIn(a))
    const res = await a.appAuth.handler(request('/sign-out', {}, { cookie, origin: 'https://evil.example' }))
    expect(res.status).toBe(403)
  })

  it('limits sign-in attempts per client IP', async () => {
    const a = await setup()
    await createAccount(a.auth, { username: 'rob', password: PASSWORD })
    const ip = { [CLIENT_IP_HEADER]: '198.51.100.1' }
    const statuses: number[] = []
    for (let i = 0; i < 6; i++) statuses.push((await signIn(a, 'rob', 'wrong password!', ip)).status)
    expect(statuses).toEqual([401, 401, 401, 401, 401, 429])
    // The right password from that IP is still blocked; another IP is not.
    expect((await signIn(a, 'rob', PASSWORD, ip)).status).toBe(429)
    expect((await signIn(a, 'rob', PASSWORD, { [CLIENT_IP_HEADER]: '198.51.100.2' })).status).toBe(200)
  })

  it('uses Secure cookies for an https PUBLIC_URL', async () => {
    const a = await setup()
    await createAccount(a.auth, { username: 'rob', password: PASSWORD })
    const setCookie = (await signIn(a)).headers.getSetCookie().join('\n')
    expect(setCookie).toMatch(/Secure/)
    expect(setCookie).toMatch(/HttpOnly/)
    expect(setCookie).toMatch(/SameSite=Lax/i)
  })

  it('without PUBLIC_URL, trusts the request\'s own origin and drops Secure', async () => {
    const a = await setup({ publicUrl: null })
    await createAccount(a.auth, { username: 'rob', password: PASSWORD })
    const lan = 'http://unraid:8080'
    const res = await a.appAuth.handler(request('/sign-in/username', { username: 'rob', password: PASSWORD }, {}, lan))
    expect(res.status).toBe(200)
    expect(res.headers.getSetCookie().join('\n')).not.toMatch(/Secure/)
    const cookie = cookieFrom(res)
    const out = await a.appAuth.handler(request('/sign-out', {}, { cookie }, lan))
    expect(out.status).toBe(200)
  })

  it('without PUBLIC_URL, works behind an HTTPS front end (tailscale serve)', async () => {
    const a = await setup({ publicUrl: null })
    await createAccount(a.auth, { username: 'rob', password: PASSWORD })
    // The server sees plain http; the browser's Origin is https.
    const behind = (path: string, body: unknown, headers: Record<string, string> = {}) =>
      request(path, body, { origin: 'https://tower.tail1234.ts.net', ...headers }, 'http://tower.tail1234.ts.net')
    const res = await a.appAuth.handler(behind('/sign-in/username', { username: 'rob', password: PASSWORD }))
    expect(res.status).toBe(200)
    const out = await a.appAuth.handler(behind('/sign-out', {}, { cookie: cookieFrom(res) }))
    expect(out.status).toBe(200)
  })

  it('trusts TRUSTED_ORIGINS as well as PUBLIC_URL', async () => {
    const tailnet = 'https://unraid.tail1234.ts.net'
    const a = await setup({ trustedOrigins: [tailnet] })
    await createAccount(a.auth, { username: 'rob', password: PASSWORD })
    const cookie = cookieFrom(await signIn(a))
    const res = await a.appAuth.handler(request('/sign-out', {}, { cookie, origin: tailnet }))
    expect(res.status).toBe(200)
  })
})

describe('createAccount', () => {
  it('checks the username, the password and duplicates', async () => {
    const a = await setup()
    await expect(createAccount(a.auth, { username: 'r', password: PASSWORD })).rejects.toThrow(AccountError)
    await expect(createAccount(a.auth, { username: 'rob smith', password: PASSWORD })).rejects.toThrow(/letters, digits/)
    await expect(createAccount(a.auth, { username: 'rob', password: 'short' })).rejects.toThrow(/at least 10/)
    await createAccount(a.auth, { username: 'rob', password: PASSWORD })
    await expect(createAccount(a.auth, { username: 'ROB', password: PASSWORD })).rejects.toThrow(/already an account called rob/)
  })

  it('fills in a placeholder email, or uses the one given', async () => {
    const a = await setup()
    await createAccount(a.auth, { username: 'rob', password: PASSWORD })
    await createAccount(a.auth, { username: 'sam', password: PASSWORD, email: 'Sam@Example.com' })
    const ctx = await a.auth.$context
    expect(await ctx.internalAdapter.findUserByEmail('rob@users.couloir.invalid')).not.toBeNull()
    expect(await ctx.internalAdapter.findUserByEmail('sam@example.com')).not.toBeNull()
    await expect(createAccount(a.auth, { username: 'other', password: PASSWORD, email: 'sam@example.com' })).rejects.toThrow(/already used/)
  })
})

describe('loadSecret', () => {
  it('prefers BETTER_AUTH_SECRET, and refuses a short one', async () => {
    const secret = 'e'.repeat(40)
    expect(await loadSecret(dir, { BETTER_AUTH_SECRET: secret })).toBe(secret)
    await expect(loadSecret(dir, { BETTER_AUTH_SECRET: 'too-short' })).rejects.toThrow(/at least 32/)
  })

  it('generates auth-secret once and reuses it', async () => {
    const first = await loadSecret(dir, {})
    expect(first.length).toBeGreaterThanOrEqual(40)
    expect(await loadSecret(dir, {})).toBe(first)
    expect((await readFile(join(dir, 'auth-secret'), 'utf8')).trim()).toBe(first)
  })

  it.skipIf(process.platform === 'win32')('creates auth-secret readable by its owner only', async () => {
    await loadSecret(dir, {})
    expect((await stat(join(dir, 'auth-secret'))).mode & 0o777).toBe(0o600)
  })

  it('uses an existing auth-secret file as is', async () => {
    await writeFile(join(dir, 'auth-secret'), 'kept-from-before\n')
    expect(await loadSecret(dir, {})).toBe('kept-from-before')
  })
})

describe('settingsFromEnv', () => {
  it('defaults to LAN mode', () => {
    expect(settingsFromEnv({})).toEqual({ publicUrl: null, trustedOrigins: [], trustProxy: false })
    expect(describeAccess(settingsFromEnv({}))).toBe('auth: LAN mode (no PUBLIC_URL)')
  })

  it('normalizes PUBLIC_URL and TRUSTED_ORIGINS to origins', () => {
    const settings = settingsFromEnv({
      PUBLIC_URL: ' https://Couloir.Example.com/ ',
      TRUSTED_ORIGINS: 'https://unraid.tail1.ts.net, http://unraid:8080/,',
      TRUST_PROXY: '1',
    })
    expect(settings).toEqual({
      publicUrl: 'https://couloir.example.com',
      trustedOrigins: ['https://unraid.tail1.ts.net', 'http://unraid:8080'],
      trustProxy: true,
    })
    expect(describeAccess(settings)).toBe(
      'auth: https://couloir.example.com (secure cookies), also trusting https://unraid.tail1.ts.net, ' +
      'http://unraid:8080, client IP from X-Forwarded-For',
    )
  })

  it('refuses an address it can\'t parse', () => {
    expect(() => settingsFromEnv({ PUBLIC_URL: 'couloir.example.com' })).toThrow(/PUBLIC_URL must be a full address/)
    expect(() => settingsFromEnv({ TRUSTED_ORIGINS: 'ftp://x' })).toThrow(/TRUSTED_ORIGINS must start with/)
  })

  it('treats anything but 1/true/yes as no proxy', () => {
    expect(settingsFromEnv({ TRUST_PROXY: '0' }).trustProxy).toBe(false)
    expect(settingsFromEnv({ TRUST_PROXY: 'TRUE' }).trustProxy).toBe(true)
  })
})

describe('through createApp', () => {
  const access = { publicUrl: ORIGIN, trustedOrigins: [], trustProxy: false }
  const socket = (remoteAddress: string) => ({ incoming: { socket: { remoteAddress } } })

  async function appWithAccount() {
    const a = await setup()
    await createAccount(a.auth, { username: 'rob', password: PASSWORD })
    const storage = new InMemoryStorageProvider()
    await storage.init()
    return createApp({ storage, config: { maptilerKey: null }, auth: a.appAuth, access })
  }

  function signInVia(app: Awaited<ReturnType<typeof appWithAccount>>, password: string, headers: Record<string, string> = {}, env?: unknown) {
    return app.request(`${ORIGIN}/api/auth/sign-in/username`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN, ...headers },
      body: JSON.stringify({ username: 'rob', password }),
    }, env)
  }

  it('signs in and opens the library with the cookie', async () => {
    const app = await appWithAccount()
    expect((await app.request(`${ORIGIN}/api/tags`)).status).toBe(401)
    const res = await signInVia(app, PASSWORD, {}, socket('192.0.2.1'))
    expect(res.status).toBe(200)
    const tags = await app.request(`${ORIGIN}/api/tags`, { headers: { cookie: cookieFrom(res) } })
    expect(tags.status).toBe(200)
  })

  it('rate-limits by the socket address, whatever IP header the client forges', async () => {
    const app = await appWithAccount()
    const statuses: number[] = []
    for (let i = 0; i < 6; i++) {
      const res = await signInVia(app, 'wrong password!', { [CLIENT_IP_HEADER]: `10.0.0.${i}`, 'x-forwarded-for': `10.1.0.${i}` }, socket('192.0.2.9'))
      statuses.push(res.status)
    }
    expect(statuses).toEqual([401, 401, 401, 401, 401, 429])
  })
})
