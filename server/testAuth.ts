import type { AppAuth, SessionUser } from './auth'

// A stand-in for server/auth.ts in route tests, so they don't run BetterAuth.
// server/auth.test.ts covers the real thing.

export const TEST_USER: SessionUser = { id: 'user-rob', username: 'rob', name: 'Rob' }

export interface StubAuth extends AppAuth {
  /** Who getUser reports; null means signed out. Change it mid-test. */
  user: SessionUser | null
  /** Every request handed to the /api/auth handler. */
  readonly handled: Request[]
}

export function stubAuth(user: SessionUser | null = TEST_USER): StubAuth {
  const stub: StubAuth = {
    user,
    handled: [],
    async getUser() {
      return stub.user
    },
    async handler(request) {
      stub.handled.push(request)
      return Response.json({ handledBy: 'auth' })
    },
  }
  return stub
}
