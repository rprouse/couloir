import { useState, type FormEvent, type ReactNode } from 'react'
import styles from './SignInScreen.module.css'
import { useAuthStore } from '../../store/auth'

/**
 * Full-screen sign-in, shown instead of the app while signed out. No sign-up
 * or password reset: accounts are made on the server (cli.js user add).
 * The autocomplete hints let password managers fill and save the form.
 */
export function SignInScreen() {
  const signIn = useAuthStore((s) => s.signIn)
  const busy = useAuthStore((s) => s.busy)
  const error = useAuthStore((s) => s.error)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || !username.trim() || !password) return
    if (!(await signIn(username, password))) setPassword('')
  }

  return (
    <AuthShell>
      <form className={styles.form} onSubmit={(e) => void submit(e)} aria-label="Sign in">
        <label className={styles.field}>
          <span>Username</span>
          <input
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            autoFocus
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </label>
        <label className={styles.field}>
          <span>Password</span>
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <button type="submit" className={styles.submit} disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </AuthShell>
  )
}

/** Shown while the session is being checked. */
export function CheckingScreen() {
  return (
    <AuthShell>
      <p className={styles.status} role="status">Loading…</p>
    </AuthShell>
  )
}

/** The session check couldn't reach the server. */
export function UnreachableScreen() {
  const check = useAuthStore((s) => s.check)
  const error = useAuthStore((s) => s.error)
  return (
    <AuthShell>
      <p role="alert" className={styles.error}>{error ?? "Couldn't reach the server."}</p>
      <p className={styles.status}>Check that the Couloir server is running and reachable, then try again.</p>
      <button type="button" className={styles.submit} onClick={() => void check()}>Try again</button>
    </AuthShell>
  )
}

function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className={styles.screen}>
      <div className={styles.card}>
        <div className={styles.brand}>
          <img className={styles.icon} src="/icons/icon.svg" alt="" />
          <h1 className={styles.title}>Couloir</h1>
        </div>
        {children}
      </div>
    </main>
  )
}
