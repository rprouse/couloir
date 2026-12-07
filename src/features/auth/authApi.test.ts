import { getSession, SIGN_IN_ERRORS, signIn, signOut } from './authApi'

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function scripted(response: Response | (() => never)) {
  const calls: { url: string; init?: RequestInit }[] = []
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init })
    if (typeof response === 'function') response()
    return response as Response
  }) as typeof fetch
  return { fetchFn, calls }
}

const offline = () => { throw new TypeError('Failed to fetch') }
const SESSION = { session: { id: 's1' }, user: { id: 'u1', username: 'rob', name: 'Rob P', email: 'x' } }

describe('getSession', () => {
  it('returns the signed-in user', async () => {
    const { fetchFn, calls } = scripted(json(SESSION))
    expect(await getSession({ fetchFn })).toEqual({ id: 'u1', username: 'rob', name: 'Rob P' })
    expect(calls[0].url).toBe('/api/auth/get-session')
    expect(calls[0].init?.credentials).toBe('same-origin')
  })

  it('returns null when signed out (BetterAuth answers null, or 401)', async () => {
    expect(await getSession({ fetchFn: scripted(json(null)).fetchFn })).toBeNull()
    expect(await getSession({ fetchFn: scripted(json({ error: 'x' }, 401)).fetchFn })).toBeNull()
  })

  it('throws when the server is unreachable or answers nonsense', async () => {
    await expect(getSession({ fetchFn: scripted(offline).fetchFn })).rejects.toThrow(SIGN_IN_ERRORS.unreachable)
    await expect(getSession({ fetchFn: scripted(new Response('Bad gateway', { status: 502 })).fetchFn }))
      .rejects.toThrow(SIGN_IN_ERRORS.unreachable)
  })

  it('treats a body without a usable user as signed out', async () => {
    expect(await getSession({ fetchFn: scripted(json({ user: { name: 'no id' } })).fetchFn })).toBeNull()
    expect(await getSession({ fetchFn: scripted(new Response('<html>', { status: 200 })).fetchFn })).toBeNull()
  })
})

describe('signIn', () => {
  it('posts the trimmed username and the password', async () => {
    const { fetchFn, calls } = scripted(json({ token: 't', user: SESSION.user }))
    expect(await signIn(' rob ', ' pass word ', { fetchFn })).toEqual({ ok: true, user: { id: 'u1', username: 'rob', name: 'Rob P' } })
    expect(calls[0].url).toBe('/api/auth/sign-in/username')
    expect(calls[0].init?.method).toBe('POST')
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ username: 'rob', password: ' pass word ' })
  })

  it('explains each failure', async () => {
    const result = async (res: Response | (() => never)) => signIn('rob', 'pw', { fetchFn: scripted(res).fetchFn })
    expect(await result(json({ code: 'INVALID_USERNAME_OR_PASSWORD' }, 401))).toEqual({ ok: false, error: 'Wrong username or password.' })
    expect(await result(json({}, 429))).toEqual({ ok: false, error: 'Too many attempts, try again in a minute.' })
    expect(await result(offline)).toEqual({ ok: false, error: "Couldn't reach the server." })
    expect(await result(new Response('oops', { status: 500 }))).toEqual({ ok: false, error: "Couldn't reach the server." })
    expect(await result(json({ token: 't' }))).toEqual({ ok: false, error: "Couldn't reach the server." })
  })
})

describe('signOut', () => {
  it('posts to sign-out, and resolves even offline', async () => {
    const { fetchFn, calls } = scripted(json({ success: true }))
    await signOut({ fetchFn })
    expect(calls[0]).toMatchObject({ url: '/api/auth/sign-out', init: { method: 'POST' } })
    await expect(signOut({ fetchFn: scripted(offline).fetchFn })).resolves.toBeUndefined()
  })
})
