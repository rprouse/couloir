import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { InMemoryStorageProvider } from '../../storage/memory'
import { HttpStorageProvider } from '../../storage/http'
import { clearStorage, setStorage } from '../../storage/provider'
import { useAuthStore } from '../../store/auth'
import { installFakeAuthServer } from '../../test/fakeAuthServer'
import { AccountSection } from '../../panels/SettingsPanel/AccountSection'
import { AuthGate } from './AuthGate'

function renderGate() {
  return render(<AuthGate><p>the app</p></AuthGate>)
}

beforeEach(async () => {
  const storage = new InMemoryStorageProvider()
  await storage.init()
  setStorage(storage)
  useAuthStore.setState(useAuthStore.getInitialState(), true)
})

afterEach(() => {
  clearStorage()
  vi.unstubAllGlobals()
})

describe('AuthGate', () => {
  it('shows a loading screen while checking, then the app when signed in', async () => {
    installFakeAuthServer({ signedIn: true })
    renderGate()
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
    await act(() => useAuthStore.getState().check())
    expect(screen.getByText('the app')).toBeInTheDocument()
  })

  it('shows the sign-in form when signed out, and the app after signing in', async () => {
    const server = installFakeAuthServer()
    await useAuthStore.getState().check()
    renderGate()
    expect(screen.queryByText('the app')).not.toBeInTheDocument()

    const username = screen.getByLabelText('Username')
    const password = screen.getByLabelText('Password')
    expect(username).toHaveAttribute('autocomplete', 'username')
    expect(password).toHaveAttribute('autocomplete', 'current-password')
    expect(password).toHaveAttribute('type', 'password')

    fireEvent.change(username, { target: { value: 'rob' } })
    fireEvent.change(password, { target: { value: 'correct horse battery' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(screen.getByText('the app')).toBeInTheDocument())
    expect(server.requests).toContain('POST /api/auth/sign-in/username')
  })

  it('shows why a sign-in failed and clears the password', async () => {
    installFakeAuthServer({ failSignIn: 401 })
    await useAuthStore.getState().check()
    renderGate()
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'rob' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'not it' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong username or password.')
    expect(screen.getByLabelText('Password')).toHaveValue('')
    expect(screen.getByLabelText('Username')).toHaveValue('rob')
  })

  it('offers a retry when the server is unreachable', async () => {
    const server = installFakeAuthServer({ offline: true, signedIn: true })
    await useAuthStore.getState().check()
    renderGate()
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't reach the server.")
    server.offline = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.getByText('the app')).toBeInTheDocument())
  })

  it('goes back to sign-in when the server answers 401', async () => {
    const server = installFakeAuthServer({ signedIn: true })
    await useAuthStore.getState().check()
    renderGate()
    expect(screen.getByText('the app')).toBeInTheDocument()

    // The session ends on the server; the next library request gets a 401.
    server.signedIn = false
    const http = new HttpStorageProvider({
      fetchFn: (async () => new Response(JSON.stringify({ error: 'sign in required' }), { status: 401 })) as typeof fetch,
      onUnauthorized: () => useAuthStore.getState().markSignedOut(),
    })
    await act(async () => { await http.getRoutes().catch(() => {}) })
    expect(screen.getByLabelText('Username')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Your session ended. Sign in again.')
  })
})

describe('AccountSection', () => {
  it('shows who is signed in and signs out', async () => {
    const server = installFakeAuthServer({ signedIn: true })
    await useAuthStore.getState().check()
    render(<><AuthGate><AccountSection /></AuthGate></>)
    expect(screen.getByText('rob')).toBeInTheDocument()
    expect(screen.getByText(/Signed in as/)).toHaveTextContent('Signed in as rob (Rob P)')

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(screen.getByLabelText('Username')).toBeInTheDocument())
    expect(server.signedIn).toBe(false)
  })

  it('renders nothing when signed out', () => {
    const { container } = render(<AccountSection />)
    expect(container).toBeEmptyDOMElement()
  })
})
