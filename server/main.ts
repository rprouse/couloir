import { serve } from '@hono/node-server'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SqlStorageProvider } from '../src/storage/sqlProvider'
import { createApp } from './app'
import { createAuth, describeAccess, loadSecret, settingsFromEnv } from './auth'
import { scheduleBackups } from './backups'
import { logError } from './log'
import { NodeSqlBackend } from './nodeBackend'
import { createWeatherStations } from './weatherStations'

// Production entry, bundled to dist-server/main.js. Serves the built SPA from
// dist/ (next to dist-server/) and the API, backed by DATA_DIR.
//
//   PORT                listen port (8080)
//   DATA_DIR            couloir.db, auth.db, auth-secret, photos/ + cache/ (./data)
//   STATIC_DIR          built SPA (../dist relative to this file)
//   MAPTILER_KEY        optional key served to signed-in browsers that have none
//   BACKUP_KEEP         daily database snapshots to keep in DATA_DIR/backups (14)
//   PUBLIC_URL          the one public https address; unset on a LAN-only server
//   TRUSTED_ORIGINS     more addresses to accept sign-ins from, comma-separated
//   TRUST_PROXY         1 behind a reverse proxy or tunnel: client IP from X-Forwarded-For
//   BETTER_AUTH_SECRET  optional; otherwise generated into DATA_DIR/auth-secret
//
// No top-level await: the bundle inlines BetterAuth's dynamic imports after
// this module's code, and awaiting at the top level would reach them before
// they're initialized (Phase 23 plan, 23.0 findings).

// How long in-flight requests get to finish on shutdown before the database
// is closed anyway. Docker's default stop grace period is 10 s.
const SHUTDOWN_GRACE_MS = 5000

async function start(): Promise<void> {
  const here = dirname(fileURLToPath(import.meta.url))
  const port = Number(process.env.PORT ?? 8080)
  const dataDir = resolve(process.env.DATA_DIR ?? './data')
  const staticDir = resolve(process.env.STATIC_DIR ?? resolve(here, '../dist'))
  const maptilerKey = process.env.MAPTILER_KEY || null
  const backupKeep = Math.max(1, Number(process.env.BACKUP_KEEP ?? 14) || 14)
  const backupDir = join(dataDir, 'backups')
  const access = settingsFromEnv(process.env)

  const backend = new NodeSqlBackend(dataDir)
  const storage = new SqlStorageProvider(backend)
  await storage.init()

  // storage.init() has created DATA_DIR, where auth.db and auth-secret go.
  const auth = createAuth({
    dataDir,
    secret: await loadSecret(dataDir, process.env),
    publicUrl: access.publicUrl,
    trustedOrigins: access.trustedOrigins,
  })
  await auth.migrate()

  const stopBackups = scheduleBackups({
    targets: [{ name: 'couloir', db: backend }, { name: 'auth', db: auth }],
    dir: backupDir,
    keep: backupKeep,
  })
  const app = createApp({
    storage,
    config: { maptilerKey },
    auth: auth.appAuth,
    access,
    weather: createWeatherStations({ dataDir }),
    staticDir,
  })
  const server = serve({ fetch: app.fetch, port }, () => {
    process.stdout.write(
      `couloir listening on :${port} (data ${dataDir}, ` +
      `maptiler key ${maptilerKey ? 'from env' : 'not set'}, keeping ${backupKeep} daily backups)\n` +
      `couloir ${describeAccess(access)}\n`,
    )
  })

  // Stop taking requests, let in-flight ones finish, then close the databases
  // so the WAL is checkpointed and `docker stop` never leaves one mid-write.
  let stopping = false
  function shutdown(signal: string): void {
    if (stopping) return
    stopping = true
    process.stdout.write(`couloir: ${signal}, shutting down\n`)
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      // Let a snapshot in progress finish before the database goes away.
      stopBackups()
        .then(() => storage.close())
        .then(() => auth.close())
        .then(
          () => process.exit(0),
          (err: unknown) => {
            logError('closing the database', err)
            process.exit(1)
          },
        )
    }
    server.close(finish)
    // Keep-alive sockets would otherwise hold close() open until they time out.
    if ('closeIdleConnections' in server) server.closeIdleConnections()
    setTimeout(finish, SHUTDOWN_GRACE_MS).unref()
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'))
  process.on('SIGINT', () => shutdown('SIGINT'))
}

start().catch((err: unknown) => {
  logError('starting couloir', err)
  process.exit(1)
})
