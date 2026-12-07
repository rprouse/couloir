import styles from './SettingsPanel.module.css'
import { useAuthStore } from '../../store/auth'

/** Who is signed in, and Sign out. Passwords are changed on the server for now (cli.js user reset-password). */
export function AccountSection() {
  const user = useAuthStore((s) => s.user)
  const busy = useAuthStore((s) => s.busy)
  const signOut = useAuthStore((s) => s.signOut)
  if (!user) return null
  const showName = user.name && user.name.toLowerCase() !== user.username
  return (
    <section className={styles.section}>
      <h3>Account</h3>
      <div className={styles.row}>
        <span className={styles.subtle}>
          Signed in as <strong>{user.username}</strong>{showName ? ` (${user.name})` : ''}
        </span>
        <button type="button" onClick={() => void signOut()} disabled={busy}>
          {busy ? 'Signing out…' : 'Sign out'}
        </button>
      </div>
    </section>
  )
}
