import { create } from 'zustand'
import * as authApi from '../features/auth/authApi'
import type { SessionUser } from '../features/auth/authApi'
import { loadLibrary, resetLibrary } from '../features/auth/library'

export type AuthStatus = 'checking' | 'signedIn' | 'signedOut' | 'unreachable'

interface AuthState {
  status: AuthStatus
  user: SessionUser | null
  /** Why the last sign-in failed, or why the session check couldn't finish. */
  error: string | null
  /** A sign-in or sign-out is in flight. */
  busy: boolean

  /** Asks the server who is signed in, and loads the library if someone is. */
  check: () => Promise<void>
  /** Resolves true when signed in (library loading). On failure, `error` says why. */
  signIn: (username: string, password: string) => Promise<boolean>
  /** Ends the session and empties the library from memory. */
  signOut: () => Promise<void>
  /** The server answered 401 (session ended or expired): back to the sign-in screen. */
  markSignedOut: () => void
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'checking',
  user: null,
  error: null,
  busy: false,

  check: async () => {
    set({ status: 'checking', error: null })
    try {
      const user = await authApi.getSession()
      if (!user) {
        set({ status: 'signedOut', user: null })
        return
      }
      // Still 'checking' until the server key is in, so the map's first
      // render has it.
      await loadLibrary()
      set({ status: 'signedIn', user })
    } catch (err) {
      set({ status: 'unreachable', user: null, error: err instanceof Error ? err.message : String(err) })
    }
  },

  signIn: async (username, password) => {
    set({ busy: true, error: null })
    const result = await authApi.signIn(username, password)
    if (result.ok) {
      await loadLibrary()
      set({ status: 'signedIn', user: result.user, busy: false })
      return true
    }
    set({ error: result.error, busy: false })
    return false
  },

  signOut: async () => {
    set({ busy: true })
    await authApi.signOut()
    resetLibrary()
    set({ status: 'signedOut', user: null, error: null, busy: false })
  },

  markSignedOut: () => {
    // Several requests can fail at once; act on the first.
    if (get().status !== 'signedIn') return
    resetLibrary()
    set({ status: 'signedOut', user: null, error: 'Your session ended. Sign in again.' })
  },
}))
