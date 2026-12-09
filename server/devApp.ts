import type { Hono } from 'hono'
import { resolve } from 'node:path'
import { SqlStorageProvider } from '../src/storage/sqlProvider'
import { createApp, type AppEnv } from './app'
import { createAuth, describeAccess, loadSecret, settingsFromEnv, type AccessSettings, type CouloirAuth } from './auth'
import { NodeSqlBackend } from './nodeBackend'
import { createWeatherStations, type WeatherStationSource } from './weatherStations'

// Dev-server entry, loaded by devPlugin through ssrLoadModule. Editing server
// code re-evaluates this module, so the open databases live on globalThis:
// one connection each to ./data's couloir.db and auth.db for the life of the
// dev server, while the app itself is rebuilt on each request to pick up route
// changes. No scheduled backups in dev. Sign-in works as in production, in LAN
// mode unless PUBLIC_URL is set; make an account with `npm run cli -- user add`.
interface DevDatabase {
  backend: NodeSqlBackend
  storage: SqlStorageProvider
  auth: CouloirAuth
  access: AccessSettings
  dataDir: string
  weather: WeatherStationSource
}

const globalStore = globalThis as typeof globalThis & {
  __couloirDevDatabase?: Promise<DevDatabase>
}

function devDatabase(): Promise<DevDatabase> {
  globalStore.__couloirDevDatabase ??= (async () => {
    const dataDir = resolve(process.env.DATA_DIR ?? './data')
    const access = settingsFromEnv(process.env)
    const backend = new NodeSqlBackend(dataDir)
    const storage = new SqlStorageProvider(backend)
    await storage.init()
    const auth = createAuth({
      dataDir,
      secret: await loadSecret(dataDir, process.env),
      publicUrl: access.publicUrl,
      trustedOrigins: access.trustedOrigins,
    })
    await auth.migrate()
    process.stdout.write(`couloir dev ${describeAccess(access)}\n`)
    return { backend, storage, auth, access, dataDir, weather: createWeatherStations({ dataDir }) }
  })()
  return globalStore.__couloirDevDatabase
}

export async function createDevApp(): Promise<Hono<AppEnv>> {
  const { storage, auth, access, weather } = await devDatabase()
  return createApp({
    storage,
    config: { maptilerKey: process.env.MAPTILER_KEY || null },
    auth: auth.appAuth,
    access,
    weather,
  })
}
