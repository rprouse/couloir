import { InMemoryStorageProvider } from '../storage/memory'
import { clearStorage, setStorage } from '../storage/provider'
import { buildRoute } from '../storage/contract'
import { installFakeAuthServer, FAKE_USER } from '../test/fakeAuthServer'
import { useAuthStore } from './auth'
import { useRoutesStore } from './routes'
import { useSettingsStore } from './settings'
import { useSnowpackStore } from './snowpack'
import { makeNote } from '../features/snowpack/snowpackNote.fixture'
import { useUiStore } from './ui'

async function libraryWithOneRoute(): Promise<void> {
  const storage = new InMemoryStorageProvider()
  await storage.init()
  await storage.saveRoute(buildRoute({ id: 'r1' }))
  await storage.saveSnowpackNote(makeNote())
  setStorage(storage)
}

beforeEach(async () => {
  localStorage.clear()
  await libraryWithOneRoute()
  useAuthStore.setState(useAuthStore.getInitialState(), true)
  useRoutesStore.setState(useRoutesStore.getInitialState(), true)
  useSnowpackStore.setState(useSnowpackStore.getInitialState(), true)
  useSettingsStore.setState({ serverMaptilerKey: null, maptilerKey: null, maptilerKeySource: null })
})

afterEach(() => {
  clearStorage()
  vi.unstubAllGlobals()
})

describe('useAuthStore', () => {
  it('starts out checking', () => {
    expect(useAuthStore.getState().status).toBe('checking')
  })

  it('check: signed in loads the server key and the library', async () => {
    installFakeAuthServer({ signedIn: true })
    await useAuthStore.getState().check()
    expect(useAuthStore.getState()).toMatchObject({ status: 'signedIn', user: FAKE_USER })
    expect(useSettingsStore.getState().maptilerKey).toBe('server-key')
    await vi.waitFor(() => expect(useRoutesStore.getState().routes.map((r) => r.id)).toEqual(['r1']))
    await vi.waitFor(() => expect(useSnowpackStore.getState().notes).toHaveLength(1))
  })

  it('check: signed out loads nothing', async () => {
    const server = installFakeAuthServer()
    await useAuthStore.getState().check()
    expect(useAuthStore.getState()).toMatchObject({ status: 'signedOut', user: null })
    expect(server.requests).toEqual(['GET /api/auth/get-session'])
  })

  it('check: an unreachable server says so', async () => {
    installFakeAuthServer({ offline: true })
    await useAuthStore.getState().check()
    expect(useAuthStore.getState()).toMatchObject({ status: 'unreachable', error: "Couldn't reach the server." })
  })

  it('signIn: success loads the library; failure keeps the reason', async () => {
    const server = installFakeAuthServer({ failSignIn: 401 })
    await useAuthStore.getState().check()
    expect(await useAuthStore.getState().signIn('rob', 'wrong')).toBe(false)
    expect(useAuthStore.getState()).toMatchObject({ status: 'signedOut', error: 'Wrong username or password.', busy: false })

    server.failSignIn = 429
    await useAuthStore.getState().signIn('rob', 'wrong')
    expect(useAuthStore.getState().error).toBe('Too many attempts, try again in a minute.')

    server.failSignIn = null
    expect(await useAuthStore.getState().signIn('rob', 'right')).toBe(true)
    expect(useAuthStore.getState()).toMatchObject({ status: 'signedIn', user: FAKE_USER, error: null })
    await vi.waitFor(() => expect(useRoutesStore.getState().routes).toHaveLength(1))
  })

  it('signOut: ends the session and empties the library from memory', async () => {
    const server = installFakeAuthServer({ signedIn: true })
    await useAuthStore.getState().check()
    await vi.waitFor(() => expect(useRoutesStore.getState().routes).toHaveLength(1))
    await vi.waitFor(() => expect(useSnowpackStore.getState().notes).toHaveLength(1))
    useUiStore.getState().openEntity('route', 'r1')
    useSnowpackStore.getState().openView()
    useSnowpackStore.getState().openEditor({ mode: 'create' })

    await useAuthStore.getState().signOut()
    expect(server.signedIn).toBe(false)
    expect(useAuthStore.getState()).toMatchObject({ status: 'signedOut', user: null })
    expect(useRoutesStore.getState().routes).toEqual([])
    expect(useSnowpackStore.getState()).toMatchObject({ notes: [], viewOpen: false, editor: null, loaded: false })
    expect(useUiStore.getState().panel).toEqual({ mode: 'idle' })
    expect(useSettingsStore.getState()).toMatchObject({ serverMaptilerKey: null, maptilerKey: null })
  })

  it("signOut keeps this browser's own Maptiler key", async () => {
    installFakeAuthServer({ signedIn: true })
    await useAuthStore.getState().check()
    useSettingsStore.getState().setMaptilerKey('my-own-key')
    await useAuthStore.getState().signOut()
    expect(useSettingsStore.getState()).toMatchObject({ maptilerKey: 'my-own-key', maptilerKeySource: 'local' })
  })

  it('markSignedOut: back to sign-in with a note, once', async () => {
    installFakeAuthServer({ signedIn: true })
    await useAuthStore.getState().check()
    await vi.waitFor(() => expect(useRoutesStore.getState().routes).toHaveLength(1))

    useAuthStore.getState().markSignedOut()
    expect(useAuthStore.getState()).toMatchObject({ status: 'signedOut', error: 'Your session ended. Sign in again.' })
    expect(useRoutesStore.getState().routes).toEqual([])

    // A second failing request changes nothing, including a sign-in error shown since.
    useAuthStore.setState({ error: 'Wrong username or password.' })
    useAuthStore.getState().markSignedOut()
    expect(useAuthStore.getState().error).toBe('Wrong username or password.')
  })
})
