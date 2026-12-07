import React from 'react'
import { addProtocol, setWorkerUrl } from 'maplibre-gl'
// MapLibre 6 is ESM-only; under a bundler its worker URL must be set once.
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import ReactDOM from 'react-dom/client'
import App from './App'
import './theme.css'
import { HttpStorageProvider } from './storage/http'
import { setStorage } from './storage/provider'
import { useAuthStore } from './store/auth'
import { AuthGate } from './features/auth/AuthGate'
import { useUiStore } from './store/ui'
import { useSettingsStore } from './store/settings'
import { useMunterStore } from './store/munter'
import { installDevConsole } from './dev/devConsole'
import { registerOverlayProtocols } from './map/slope/overlayProtocol'
import { browserCodec } from './map/slope/browserCodec'
import { getDemTemplates } from './map/dem'

async function bootstrap(): Promise<void> {
  // All data lives on the Couloir server (same origin). init() checks it is
  // reachable and on a schema this build understands (/api/health needs no
  // session); it blocks first render. Any 401 later sends the app back to the
  // sign-in screen.
  const storage = new HttpStorageProvider({
    onUnauthorized: () => useAuthStore.getState().markSignedOut(),
  })
  await storage.init()
  setStorage(storage)

  // Hydrate localStorage-backed slices synchronously before first render.
  useSettingsStore.getState().hydrateFromStorage()
  useUiStore.getState().hydrateFromStorage()
  useMunterStore.getState().hydrateFromStorage()

  // Who is signed in. When someone is, this also loads the server's Maptiler
  // key and the library (features/auth/library.ts); signed out, AuthGate
  // shows the sign-in screen and signing in does the same loading.
  void useAuthStore.getState().check()

  // slope:// and aspect:// tiles read the key live, so a key change needs no
  // re-register.
  setWorkerUrl(maplibreWorkerUrl)
  registerOverlayProtocols(addProtocol, {
    fetchFn: fetch.bind(globalThis),
    codec: browserCodec,
    getKey: () => useSettingsStore.getState().maptilerKey,
    templates: getDemTemplates(),
  })

  if (import.meta.env.DEV) installDevConsole(storage)

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <AuthGate>
        <App />
      </AuthGate>
    </React.StrictMode>,
  )

  if (import.meta.env.PROD) {
    // Service workers need a secure context, so this fails on a plain-HTTP
    // LAN address. The app works without one; it just can't be installed.
    try {
      const { registerSW } = await import('virtual:pwa-register')
      registerSW({ immediate: true })
    } catch {
      // No offline shell on this origin.
    }
  }
}

bootstrap().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('[couloir] bootstrap failed:', err)
  const pre = document.createElement('pre')
  pre.style.cssText =
    'color:#e6e8ec;background:#0e1014;padding:24px;font-family:ui-monospace'
  pre.textContent =
    `Couloir failed to start.\n\n${String(err)}\n\n` +
    'Couloir keeps its data on the Couloir server. Check that the server is ' +
    'running and reachable from this computer, then reload.'
  document.body.replaceChildren(pre)
})
