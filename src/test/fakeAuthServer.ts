// A scripted stand-in for the server's /api/auth endpoints and /api/config,
// installed as the global fetch. Library data still comes from the
// InMemoryStorageProvider the test sets with setStorage().

export interface FakeAuthServer {
  /** Whether get-session reports a session. Sign-in and sign-out change it. */
  signedIn: boolean
  /** The status sign-in answers with when the password is wrong (401) or rate-limited (429). */
  failSignIn: 401 | 429 | null
  /** Make every request fail as if offline. */
  offline: boolean
  maptilerKey: string | null
  readonly requests: string[]
}

export const FAKE_USER = { id: 'u1', username: 'rob', name: 'Rob P' }

export function installFakeAuthServer(initial: Partial<Omit<FakeAuthServer, 'requests'>> = {}): FakeAuthServer {
  const server: FakeAuthServer = { signedIn: false, failSignIn: null, offline: false, maptilerKey: 'server-key', requests: [], ...initial }
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    server.requests.push(`${init?.method ?? 'GET'} ${url}`)
    if (server.offline) throw new TypeError('Failed to fetch')
    switch (url) {
      case '/api/auth/get-session':
        return json(server.signedIn ? { session: { id: 's1' }, user: FAKE_USER } : null)
      case '/api/auth/sign-in/username':
        if (server.failSignIn) return json({ message: 'no' }, server.failSignIn)
        server.signedIn = true
        return json({ token: 't', user: FAKE_USER })
      case '/api/auth/sign-out':
        server.signedIn = false
        return json({ success: true })
      case '/api/config':
        return server.signedIn ? json({ maptilerKey: server.maptilerKey }) : json({ error: 'sign in required' }, 401)
      default:
        return json({ error: 'not found' }, 404)
    }
  })
  return server
}
