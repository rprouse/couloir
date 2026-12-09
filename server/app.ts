import { Hono } from 'hono'
import type { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { serveStatic } from '@hono/node-server/serve-static'
import type { StorageProvider } from '../src/storage/interface'
import { SCHEMA_VERSION } from '../src/storage/migrations'
import type { AtesArea, EntityType, Folder, Photo, Route, SnowpackNote, Tag, Track, Waypoint } from '../src/types'
import { isSeasonKey } from '../src/features/snowpack/season'
import { parseSnowpackNote, parseSnowpackSeason, SnowpackNoteError } from '../src/features/snowpack/validate'
import { allowedOrigins, CLIENT_IP_HEADER, type AccessSettings, type AppAuth, type SessionUser } from './auth'
import { logError } from './log'
import type { WeatherStationSource } from './weatherStations'

export interface AppConfig {
  /** Served to clients that have no key of their own. Null when unset. */
  maptilerKey: string | null
}

/** Hono's per-request variables: the signed-in user, set by the guard. */
export interface AppEnv {
  Variables: { user: SessionUser }
}

const LAN_ACCESS: AccessSettings = { publicUrl: null, trustedOrigins: [], trustProxy: false }
// Methods that never change anything, so no Origin check (Decision 13a).
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])
// /api paths answered without a session: Docker's healthcheck and BetterAuth's
// own endpoints, which apply their own rules.
const OPEN_API_PATH = /^\/api\/(health$|auth(\/|$))/

// Ids end up in file paths (photos/{id}.jpg), so anything outside this set is
// refused before it reaches storage. Covers UUIDs and the short ids tests and
// dev helpers use.
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/
const ENTITY_TYPES: readonly EntityType[] = ['route', 'track', 'waypoint', 'photo']

// Hashed SPA bundles never change and hold no data: any cache may keep them.
const IMMUTABLE = 'public, max-age=31536000, immutable'
// Photos are immutable per id too (edits go through PATCH and never touch the
// bytes), but they're someone's library: only the browser may cache them, never
// a shared cache such as a CDN in front of the server.
const BLOB_HEADERS = {
  'Content-Type': 'image/jpeg',
  'Cache-Control': 'private, max-age=31536000, immutable',
}

const API_PATH = /^\/api(\/|$)/
const HAS_EXTENSION = /\.[^/]+$/

function badRequest(message: string): never {
  throw new HTTPException(400, { message })
}

function notFound(what: string): never {
  throw new HTTPException(404, { message: `${what} not found` })
}

function checkId(id: string): string {
  if (!ID_PATTERN.test(id)) badRequest(`invalid id: ${id}`)
  return id
}

function idParam(c: Context): string {
  return checkId(c.req.param('id') ?? '')
}

async function jsonBody(c: Context): Promise<unknown> {
  try {
    return await c.req.json()
  } catch {
    return badRequest('body must be JSON')
  }
}

function parseJson(text: unknown, field: string): unknown {
  if (typeof text !== 'string') badRequest(`${field} is required`)
  try {
    return JSON.parse(text)
  } catch {
    return badRequest(`${field} must be JSON`)
  }
}

// The body's id must be present and match the URL, so a PUT can never write
// a different row than the one it addresses.
function entityFor<T extends { id: string }>(body: unknown, id: string): T {
  if (typeof body !== 'object' || body === null) badRequest('body must be an object')
  if ((body as { id?: unknown }).id !== id) badRequest('body id does not match the URL')
  return body as T
}

// A snowpack note or season check that fails is the client's mistake: 400.
function snowpackBody<T>(parse: () => T): T {
  try {
    return parse()
  } catch (err) {
    if (err instanceof SnowpackNoteError) badRequest(err.message)
    throw err
  }
}

function blobField(form: Record<string, string | File>, field: string): File {
  const value = form[field]
  if (!(value instanceof File)) badRequest(`${field} file is required`)
  return value
}

async function blobResponse(c: Context, blob: Blob | null, what: string): Promise<Response> {
  if (!blob) notFound(what)
  return c.body(new Uint8Array(await blob.arrayBuffer()), 200, BLOB_HEADERS)
}

// Serves the built SPA from `staticDir` for everything outside /api.
// Vite's hashed bundles under assets/ never change, so they're cached forever;
// index.html, sw.js and the manifest must be revalidated so a deploy shows up.
// Extension-less paths that aren't files fall back to index.html (client-side
// navigation); a missing file with an extension stays a 404.
function mountStaticSite(app: Hono<AppEnv>, staticDir: string): void {
  const files = serveStatic({ root: staticDir })
  const indexHtml = serveStatic({ root: staticDir, path: 'index.html' })
  // Set on the returned response: serveStatic's onFound hook runs after the
  // response is built, so headers added there are lost.
  // When the file is missing serveStatic hands back whatever next() resolved
  // to (Hono's context, not a Response), so only touch a real response.
  const withCaching = <T>(res: T, path: string): T => {
    if (res instanceof Response) {
      res.headers.set('Cache-Control', path.startsWith('/assets/') ? IMMUTABLE : 'no-cache')
    }
    return res
  }

  app.get('*', async (c, next) =>
    API_PATH.test(c.req.path) ? next() : withCaching(await files(c, next), c.req.path))
  app.get('*', async (c, next) =>
    API_PATH.test(c.req.path) || HAS_EXTENSION.test(c.req.path)
      ? next()
      : withCaching(await indexHtml(c, next), '/index.html'))
}

// The socket's peer address under @hono/node-server (c.env.incoming), or
// undefined when there is none (app.request in tests).
function socketAddress(c: Context): string | undefined {
  const env = c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined
  return env?.incoming?.socket?.remoteAddress
}

/**
 * The client IP BetterAuth rate-limits by (Decision 13). Never taken from a
 * header the client controls: the socket's address, or with TRUST_PROXY the
 * rightmost X-Forwarded-For entry, the one our own proxy appended.
 */
function clientIp(c: Context, trustProxy: boolean): string {
  if (trustProxy) {
    const forwarded = (c.req.header('x-forwarded-for') ?? '').split(',').map((s) => s.trim()).filter(Boolean)
    const last = forwarded.at(-1)
    if (last) return last
  }
  // With no address at all, everyone shares one bucket rather than BetterAuth
  // skipping the limit.
  return socketAddress(c) ?? 'unknown'
}

// The request handed to BetterAuth: any client-sent copy of the IP header is
// replaced by the one the server worked out.
function withClientIp(c: Context, trustProxy: boolean): Request {
  const headers = new Headers(c.req.raw.headers)
  headers.delete(CLIENT_IP_HEADER)
  headers.set(CLIENT_IP_HEADER, clientIp(c, trustProxy))
  return new Request(c.req.raw, { headers })
}

/**
 * The Couloir JSON/blob API: one route per StorageProvider method under /api,
 * plus the built SPA when `staticDir` is given. Takes a provider rather than a
 * backend so routes stay thin and tests can run against the in-memory provider.
 * There is deliberately no route for bulk restore or for downloading the
 * database: those are server commands (server/cli.ts).
 *
 * Every /api request needs a session from `auth`, except /api/health and
 * BetterAuth's own /api/auth/*. Every non-GET /api request must come from a
 * trusted origin (`access`; Decision 13a in the Phase 23 plan).
 */
export function createApp({ storage, config, auth, access = LAN_ACCESS, weather, staticDir }: {
  storage: StorageProvider
  config: AppConfig
  auth: AppAuth
  /** PUBLIC_URL, TRUSTED_ORIGINS and TRUST_PROXY (settingsFromEnv). Defaults to LAN mode. */
  access?: AccessSettings
  /** Avalanche Canada's weather stations (Phase 26). Omitted in tests that don't need them: 503. */
  weather?: WeatherStationSource
  /** Directory holding the built SPA (dist/). Omitted in dev, where Vite serves it. */
  staticDir?: string
}): Hono<AppEnv> {
  const app = new Hono<AppEnv>()

  // --- Access ---------------------------------------------------------------

  // Cross-site requests can't change anything, sign-in included: BetterAuth's
  // username sign-in has no CSRF check of its own. A browser always sends
  // Origin or Sec-Fetch-Site on these, so a request with neither is not a
  // browser being tricked (curl, tests) and passes.
  app.use('/api/*', async (c, next) => {
    if (SAFE_METHODS.has(c.req.method)) return next()
    const origin = c.req.header('origin')
    const refused = origin
      ? !allowedOrigins(access, c.req.url).includes(origin)
      : c.req.header('sec-fetch-site') === 'cross-site'
    if (refused) return c.json({ error: 'cross-origin request refused' }, 403)
    return next()
  })

  app.all('/api/auth/*', (c) => auth.handler(withClientIp(c, access.trustProxy)))

  app.use('/api/*', async (c, next) => {
    if (OPEN_API_PATH.test(c.req.path)) return next()
    const user = await auth.getUser(c.req.raw.headers)
    if (!user) return c.json({ error: 'sign in required' }, 401)
    c.set('user', user)
    return next()
  })

  app.get('/api/health', (c) => c.json({ ok: true, schemaVersion: SCHEMA_VERSION }))
  app.get('/api/config', (c) => c.json({ maptilerKey: config.maptilerKey }))

  // --- Routes and tracks ----------------------------------------------------

  app.get('/api/routes', async (c) => c.json(await storage.getRoutes()))
  app.get('/api/routes/by-hash/:hash', async (c) =>
    c.json((await storage.getRouteBySourceHash(c.req.param('hash'))) ?? notFound('route')))
  app.get('/api/routes/:id', async (c) =>
    c.json((await storage.getRoute(idParam(c))) ?? notFound('route')))
  app.put('/api/routes/:id', async (c) => {
    await storage.saveRoute(entityFor<Route>(await jsonBody(c), idParam(c)))
    return c.body(null, 204)
  })
  app.delete('/api/routes/:id', async (c) => {
    await storage.deleteRoute(idParam(c))
    return c.body(null, 204)
  })

  app.get('/api/tracks', async (c) => c.json(await storage.getTracks()))
  app.get('/api/tracks/by-hash/:hash', async (c) =>
    c.json((await storage.getTrackBySourceHash(c.req.param('hash'))) ?? notFound('track')))
  app.get('/api/tracks/:id', async (c) =>
    c.json((await storage.getTrack(idParam(c))) ?? notFound('track')))
  app.put('/api/tracks/:id', async (c) => {
    await storage.saveTrack(entityFor<Track>(await jsonBody(c), idParam(c)))
    return c.body(null, 204)
  })
  app.delete('/api/tracks/:id', async (c) => {
    await storage.deleteTrack(idParam(c))
    return c.body(null, 204)
  })

  // --- Waypoints ------------------------------------------------------------

  app.get('/api/waypoints', async (c) => c.json(await storage.getWaypoints()))
  app.get('/api/waypoints/:id', async (c) =>
    c.json((await storage.getWaypoint(idParam(c))) ?? notFound('waypoint')))
  app.put('/api/waypoints/:id', async (c) => {
    await storage.saveWaypoint(entityFor<Waypoint>(await jsonBody(c), idParam(c)))
    return c.body(null, 204)
  })
  app.delete('/api/waypoints/:id', async (c) => {
    await storage.deleteWaypoint(idParam(c))
    return c.body(null, 204)
  })

  // --- Photos ---------------------------------------------------------------

  app.get('/api/photos', async (c) => c.json(await storage.getPhotos()))
  app.get('/api/photos/:id', async (c) =>
    c.json((await storage.getPhoto(idParam(c))) ?? notFound('photo')))
  app.get('/api/photos/:id/full', async (c) =>
    blobResponse(c, await storage.getPhotoBlob(idParam(c)), 'photo'))
  app.get('/api/photos/:id/thumb', async (c) =>
    blobResponse(c, await storage.getPhotoThumb(idParam(c)), 'photo thumbnail'))
  // New photo: multipart with `photo` (JSON metadata), `full` and `thumb`.
  app.put('/api/photos/:id', async (c) => {
    const id = idParam(c)
    const form = await c.req.parseBody()
    const photo = entityFor<Photo>(parseJson(form.photo, 'photo'), id)
    await storage.savePhoto(photo, blobField(form, 'full'), blobField(form, 'thumb'))
    return c.body(null, 204)
  })
  // Metadata edit: row and tags only, blobs untouched.
  app.patch('/api/photos/:id', async (c) => {
    const id = idParam(c)
    const photo = entityFor<Photo>(await jsonBody(c), id)
    if (!(await storage.getPhoto(id))) notFound('photo')
    await storage.updatePhotoMetadata(photo)
    return c.body(null, 204)
  })
  app.delete('/api/photos/:id', async (c) => {
    await storage.deletePhoto(idParam(c))
    return c.body(null, 204)
  })

  // --- Tags -----------------------------------------------------------------

  app.get('/api/tags', async (c) => c.json(await storage.getTags()))
  app.put('/api/tags/:id', async (c) => {
    await storage.saveTag(entityFor<Tag>(await jsonBody(c), idParam(c)))
    return c.body(null, 204)
  })
  app.delete('/api/tags/:id', async (c) => {
    await storage.deleteTag(idParam(c))
    return c.body(null, 204)
  })
  app.put('/api/entity-tags/:type/:id', async (c) => {
    const type = c.req.param('type') as EntityType
    if (!ENTITY_TYPES.includes(type)) badRequest(`invalid entity type: ${type}`)
    const body = await jsonBody(c)
    const tagIds = (body as { tagIds?: unknown } | null)?.tagIds
    if (!Array.isArray(tagIds) || !tagIds.every((t) => typeof t === 'string')) {
      badRequest('tagIds must be an array of strings')
    }
    await storage.setEntityTags(type, idParam(c), tagIds)
    return c.body(null, 204)
  })

  // --- Folders and map visibility --------------------------------------------

  app.get('/api/folders', async (c) => c.json(await storage.getFolders()))
  app.put('/api/folders/:id', async (c) => {
    await storage.saveFolder(entityFor<Folder>(await jsonBody(c), idParam(c)))
    return c.body(null, 204)
  })
  app.delete('/api/folders/:id', async (c) => {
    await storage.deleteFolder(idParam(c))
    return c.body(null, 204)
  })
  app.put('/api/hidden/:type', async (c) => {
    const type = c.req.param('type') as EntityType
    if (!ENTITY_TYPES.includes(type)) badRequest(`invalid entity type: ${type}`)
    const body = (await jsonBody(c)) as { ids?: unknown; hidden?: unknown } | null
    const ids = body?.ids
    if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string')) {
      badRequest('ids must be an array of strings')
    }
    if (typeof body?.hidden !== 'boolean') badRequest('hidden must be a boolean')
    await storage.setHidden(type, ids.map(checkId), body.hidden)
    return c.body(null, 204)
  })

  // --- Snowpack journal ------------------------------------------------------
  // Bodies go through the same check as the note dialog and the backup reader,
  // since two columns are JSON the UI renders.

  app.get('/api/snowpack/notes', async (c) => c.json(await storage.getSnowpackNotes()))
  app.put('/api/snowpack/notes/:id', async (c) => {
    const body = entityFor<SnowpackNote>(await jsonBody(c), idParam(c))
    await storage.saveSnowpackNote(snowpackBody(() => parseSnowpackNote(body)))
    return c.body(null, 204)
  })
  app.delete('/api/snowpack/notes/:id', async (c) => {
    await storage.deleteSnowpackNote(idParam(c))
    return c.body(null, 204)
  })
  app.get('/api/snowpack/seasons', async (c) => c.json(await storage.getSnowpackSeasons()))
  app.put('/api/snowpack/seasons/:season', async (c) => {
    const key = c.req.param('season')
    if (!isSeasonKey(key)) badRequest(`invalid season: ${key}`)
    const body = await jsonBody(c)
    const season = snowpackBody(() => parseSnowpackSeason(body))
    if (season.season !== key) badRequest('body season does not match the URL')
    await storage.saveSnowpackSeason(season)
    return c.body(null, 204)
  })

  // --- ATES areas ----------------------------------------------------------

  app.get('/api/ates-areas', async (c) => c.json(await storage.getAtesAreas()))
  app.put('/api/ates-areas/:id', async (c) => {
    await storage.saveAtesArea(entityFor<AtesArea>(await jsonBody(c), idParam(c)))
    return c.body(null, 204)
  })
  app.delete('/api/ates-areas/:id', async (c) => {
    await storage.deleteAtesArea(idParam(c))
    return c.body(null, 204)
  })

  // --- Weather stations (Phase 26) -------------------------------------------
  // Avalanche Canada's public data, fetched and cached by the server because
  // its endpoints send no CORS header. Only the summary the map needs goes out.

  const weatherSource = async <T>(c: Context, read: (w: WeatherStationSource) => Promise<T>) => {
    if (!weather) return c.json({ error: 'weather stations are not available' }, 503)
    try {
      return await read(weather)
    } catch (err) {
      if (err instanceof HTTPException) throw err
      logError(`${c.req.method} ${c.req.path}`, err)
      return c.json({ error: 'Avalanche Canada weather stations are unavailable' }, 502)
    }
  }
  app.get('/api/weather-stations', (c) =>
    weatherSource(c, async (w) => c.json(await w.summary())))
  app.get('/api/weather-stations/:id/hourly', (c) => {
    const id = idParam(c)
    return weatherSource(c, async (w) => c.json((await w.hourly(id)) ?? notFound('weather station')))
  })

  if (staticDir) mountStaticSite(app, staticDir)

  // --- Errors ---------------------------------------------------------------

  app.notFound((c) => c.json({ error: 'not found' }, 404))
  app.onError((err, c) => {
    if (err instanceof HTTPException) return c.json({ error: err.message }, err.status)
    logError(`${c.req.method} ${c.req.path}`, err)
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 500)
  })

  return app
}
