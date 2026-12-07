// The browser's side of sign-in: BetterAuth's HTTP endpoints under /api/auth
// (server/auth.ts), called with plain fetch so the bundle doesn't take
// better-auth/client. Responses are parsed defensively: a proxy error page or
// an unexpected shape reads as "couldn't reach the server", never a crash.

export interface SessionUser {
  id: string
  username: string
  name: string
}

export type SignInResult =
  | { ok: true; user: SessionUser }
  | { ok: false; error: string }

export const SIGN_IN_ERRORS = {
  wrong: 'Wrong username or password.',
  tooMany: 'Too many attempts, try again in a minute.',
  unreachable: "Couldn't reach the server.",
} as const

export interface AuthApiOptions {
  fetchFn?: typeof fetch
}

function fetcher(options: AuthApiOptions): typeof fetch {
  // Wrapped: a detached window.fetch throws "Illegal invocation".
  return options.fetchFn ?? ((input, init) => fetch(input, init))
}

function toUser(value: unknown): SessionUser | null {
  if (typeof value !== 'object' || value === null) return null
  const { id, username, name, displayUsername } = value as Record<string, unknown>
  if (typeof id !== 'string' || id === '') return null
  const shown = typeof username === 'string' && username !== ''
    ? username
    : typeof displayUsername === 'string' ? displayUsername.toLowerCase() : ''
  return { id, username: shown, name: typeof name === 'string' ? name : shown }
}

async function jsonOrNull(res: Response): Promise<unknown> {
  try {
    return await res.json()
  } catch {
    return null
  }
}

/**
 * The signed-in user, or null when signed out. Throws when the server can't
 * be reached or answers something other than BetterAuth's session JSON.
 */
export async function getSession(options: AuthApiOptions = {}): Promise<SessionUser | null> {
  let res: Response
  try {
    res = await fetcher(options)('/api/auth/get-session', { credentials: 'same-origin', cache: 'no-store' })
  } catch {
    throw new Error(SIGN_IN_ERRORS.unreachable)
  }
  if (res.status === 401) return null
  if (!res.ok) throw new Error(SIGN_IN_ERRORS.unreachable)
  // BetterAuth answers 200 with null when there's no session.
  const body = await jsonOrNull(res)
  if (body === null) return null
  return toUser((body as { user?: unknown }).user)
}

export async function signIn(username: string, password: string, options: AuthApiOptions = {}): Promise<SignInResult> {
  let res: Response
  try {
    res = await fetcher(options)('/api/auth/sign-in/username', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: username.trim(), password }),
    })
  } catch {
    return { ok: false, error: SIGN_IN_ERRORS.unreachable }
  }
  if (res.status === 429) return { ok: false, error: SIGN_IN_ERRORS.tooMany }
  // 401 for a wrong password; BetterAuth's 400 is a malformed username.
  if (res.status === 401 || res.status === 400) return { ok: false, error: SIGN_IN_ERRORS.wrong }
  if (!res.ok) return { ok: false, error: SIGN_IN_ERRORS.unreachable }
  const user = toUser((await jsonOrNull(res) as { user?: unknown } | null)?.user)
  return user ? { ok: true, user } : { ok: false, error: SIGN_IN_ERRORS.unreachable }
}

/** Ends this browser's session. Resolves even if the server can't be reached. */
export async function signOut(options: AuthApiOptions = {}): Promise<void> {
  try {
    await fetcher(options)('/api/auth/sign-out', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    })
  } catch {
    // Signed out locally either way; the session expires on its own.
  }
}
