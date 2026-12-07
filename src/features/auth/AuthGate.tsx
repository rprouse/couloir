import type { ReactNode } from 'react'
import { useAuthStore } from '../../store/auth'
import { CheckingScreen, SignInScreen, UnreachableScreen } from './SignInScreen'

/**
 * Shows the app only while signed in. Signing out, or any 401 from the
 * server, unmounts it (map included) and shows the sign-in screen.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const status = useAuthStore((s) => s.status)
  switch (status) {
    case 'checking':
      return <CheckingScreen />
    case 'unreachable':
      return <UnreachableScreen />
    case 'signedOut':
      return <SignInScreen />
    case 'signedIn':
      return <>{children}</>
  }
}
