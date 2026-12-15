// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { InMemoryStorageProvider } from '../src/storage/memory'
import {
  buildAtesArea, buildFolder, buildPhoto, buildRoute, buildTag, buildTrack, buildWaypoint,
} from '../src/storage/contract'
import type { StorageProvider } from '../src/storage/interface'
import { makeNote, makeSeason } from '../src/features/snowpack/snowpackNote.fixture'
import { SCHEMA_VERSION } from '../src/storage/migrations'
import type { Photo } from '../src/types'
import { createApp } from './app'
import { CLIENT_IP_HEADER } from './auth'
import { stubAuth } from './testAuth'

let storage: InMemoryStorageProvider
let app: ReturnType<typeof createApp>

beforeEach(async () => {
  storage = new InMemoryStorageProvider()
  await storage.init()
  app = createApp({ storage, config: { maptilerKey: 'test-key' }, auth: stubAuth() })
})

function put(path: string, body: unknown) {
  return app.request(path, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function photoForm(photo: unknown, full: string | null = 'full-bytes', thumb: string | null = 'thumb-bytes') {
  const form = new FormData()
  form.append('photo', JSON.stringify(photo))
  if (full !== null) form.append('full', new Blob([full], { type: 'image/jpeg' }), 'full.jpg')
  if (thumb !== null) form.append('thumb', new Blob([thumb], { type: 'image/jpeg' }), 'thumb.jpg')
  return form
}

async function errorOf(res: Response): Promise<string> {
  return ((await res.json()) as { error: string }).error
}

describe('meta endpoints', () => {
  it('reports health and the schema version', async () => {
    const res = await app.request('/api/health')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, schemaVersion: SCHEMA_VERSION })
  })

  it('serves the configured Maptiler key, or null', async () => {
    expect(await (await app.request('/api/config')).json()).toEqual({ maptilerKey: 'test-key' })
    const keyless = createApp({ storage, config: { maptilerKey: null }, auth: stubAuth() })
    expect(await (await keyless.request('/api/config')).json()).toEqual({ maptilerKey: null })
  })

  it('answers unknown API paths with a JSON 404', async () => {
    const res = await app.request('/api/nope')
    expect(res.status).toBe(404)
    expect(await errorOf(res)).toBe('not found')
  })
})

describe('routes and tracks', () => {
  it('round-trips a route through PUT, GET, list and DELETE', async () => {
    const route = buildRoute()
    expect((await put('/api/routes/route-1', route)).status).toBe(204)
    expect(await (await app.request('/api/routes/route-1')).json()).toEqual(route)
    expect(await (await app.request('/api/routes')).json()).toEqual([route])

    expect((await app.request('/api/routes/route-1', { method: 'DELETE' })).status).toBe(204)
    expect((await app.request('/api/routes/route-1')).status).toBe(404)
  })

  it('looks routes up by source hash', async () => {
    await storage.saveRoute(buildRoute({ source_hash: 'abc123' }))
    expect((await (await app.request('/api/routes/by-hash/abc123')).json()).id).toBe('route-1')
    expect((await app.request('/api/routes/by-hash/nope')).status).toBe(404)
  })

  it('round-trips a track and looks it up by hash', async () => {
    const track = buildTrack({ source_hash: 'trk' })
    expect((await put('/api/tracks/track-1', track)).status).toBe(204)
    expect(await (await app.request('/api/tracks/track-1')).json()).toEqual(track)
    expect(await (await app.request('/api/tracks')).json()).toEqual([track])
    expect((await (await app.request('/api/tracks/by-hash/trk')).json()).id).toBe('track-1')
    expect((await app.request('/api/tracks/track-1', { method: 'DELETE' })).status).toBe(204)
    expect(await storage.getTrack('track-1')).toBeNull()
  })
})

describe('waypoints', () => {
  it('round-trips a waypoint', async () => {
    const wp = buildWaypoint()
    expect((await put('/api/waypoints/wp-1', wp)).status).toBe(204)
    expect(await (await app.request('/api/waypoints/wp-1')).json()).toEqual(wp)
    expect(await (await app.request('/api/waypoints')).json()).toEqual([wp])
    expect((await app.request('/api/waypoints/wp-1', { method: 'DELETE' })).status).toBe(204)
    expect((await app.request('/api/waypoints/wp-1')).status).toBe(404)
  })
})

describe('ATES areas', () => {
  it('round-trips an area through PUT, list and DELETE', async () => {
    const area = buildAtesArea()
    expect((await put('/api/ates-areas/ates-1', area)).status).toBe(204)
    expect(await (await app.request('/api/ates-areas')).json()).toEqual([area])
    expect((await app.request('/api/ates-areas/ates-1', { method: 'DELETE' })).status).toBe(204)
    expect(await (await app.request('/api/ates-areas')).json()).toEqual([])
  })

  it('accepts an area the size of a real KMZ import', async () => {
    // A real area (Tunnel Creek South) is ~235 KB of GeoJSON; send ~400 KB.
    const ring: [number, number][] = Array.from({ length: 20000 }, (_, i) => [
      -116 + i * 1e-6, 49.5 + i * 1e-6,
    ])
    const area = buildAtesArea({
      geojson: {
        type: 'FeatureCollection',
        features: [{
          type: 'Feature',
          geometry: { type: 'Polygon', coordinates: [ring] },
          properties: { kind: 'zone', ates: 'simple', description: '' },
        }],
      },
    })
    expect(JSON.stringify(area).length).toBeGreaterThan(400_000)
    expect((await put('/api/ates-areas/ates-1', area)).status).toBe(204)
    expect((await storage.getAtesAreas())[0].geojson).toEqual(area.geojson)
  })

  it('rejects an unsafe id and a body id that differs from the URL', async () => {
    expect((await put('/api/ates-areas/..%2Fx', buildAtesArea({ id: '../x' }))).status).toBe(400)
    expect((await put('/api/ates-areas/other', buildAtesArea())).status).toBe(400)
  })
})

describe('request guards', () => {
  it('rejects a body whose id differs from the URL', async () => {
    const res = await put('/api/routes/route-1', buildRoute({ id: 'other' }))
    expect(res.status).toBe(400)
    expect(await errorOf(res)).toMatch(/does not match/)
    expect(await storage.getRoutes()).toEqual([])
  })

  it('rejects malformed and non-object JSON bodies', async () => {
    const malformed = await app.request('/api/routes/route-1', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{nope',
    })
    expect(malformed.status).toBe(400)
    expect((await put('/api/routes/route-1', 'just a string')).status).toBe(400)
    expect((await put('/api/routes/route-1', null)).status).toBe(400)
  })

  it.each([
    ['/api/routes/..%2F..%2Fetc'],
    ['/api/photos/..%2F..%2Fetc%2Fpasswd/full'],
    ['/api/photos/a%20b/thumb'],
    [`/api/waypoints/${'x'.repeat(65)}`],
  ])('rejects the unsafe id in %s', async (path) => {
    const res = await app.request(path)
    expect(res.status).toBe(400)
    expect(await errorOf(res)).toMatch(/invalid id/)
  })

  it('turns storage failures into a logged JSON 500', async () => {
    const failing = { getRoutes: () => Promise.reject(new Error('disk on fire')) } as unknown as StorageProvider
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
    try {
      const res = await createApp({ storage: failing, config: { maptilerKey: null }, auth: stubAuth() }).request('/api/routes')
      expect(res.status).toBe(500)
      // The detail goes to the log only, under the reference the client gets.
      const message = await errorOf(res)
      expect(message).toMatch(/^internal error \(reference [0-9a-f]{8}\)$/)
      const reference = message.slice(-9, -1)
      expect(String(stderr.mock.calls[0][0])).toContain(`GET /api/routes [${reference}]: Error: disk on fire`)
    } finally {
      stderr.mockRestore()
    }
  })
})

describe('photos', () => {
  it('saves a photo from multipart and serves its metadata and blobs', async () => {
    const photo = buildPhoto()
    const res = await app.request('/api/photos/photo-1', { method: 'PUT', body: photoForm(photo) })
    expect(res.status).toBe(204)

    expect(await (await app.request('/api/photos/photo-1')).json()).toEqual(photo)
    expect(await (await app.request('/api/photos')).json()).toEqual([photo])

    const full = await app.request('/api/photos/photo-1/full')
    expect(full.status).toBe(200)
    expect(full.headers.get('Content-Type')).toBe('image/jpeg')
    expect(full.headers.get('Cache-Control')).toBe('private, max-age=31536000, immutable')
    expect(await full.text()).toBe('full-bytes')
    expect(await (await app.request('/api/photos/photo-1/thumb')).text()).toBe('thumb-bytes')
  })

  it('requires both blobs and valid metadata on upload', async () => {
    const photo = buildPhoto()
    const noThumb = await app.request('/api/photos/photo-1', { method: 'PUT', body: photoForm(photo, 'f', null) })
    expect(noThumb.status).toBe(400)
    expect(await errorOf(noThumb)).toMatch(/thumb file is required/)

    const badJson = new FormData()
    badJson.append('photo', '{nope')
    expect((await app.request('/api/photos/photo-1', { method: 'PUT', body: badJson })).status).toBe(400)
    expect(await storage.getPhotos()).toEqual([])
  })

  it('404s for missing photos and blobs', async () => {
    expect((await app.request('/api/photos/nope')).status).toBe(404)
    expect((await app.request('/api/photos/nope/full')).status).toBe(404)
    expect((await app.request('/api/photos/nope/thumb')).status).toBe(404)
  })

  it('PATCH edits metadata and tags without touching the blobs', async () => {
    const photo = buildPhoto()
    await storage.savePhoto(photo, new Blob(['full-bytes']), new Blob(['thumb-bytes']))
    await storage.saveTag(buildTag({ id: 't1' }))

    const edited: Photo = { ...photo, name: 'Renamed', lat: 49.7, tags: ['t1'] }
    const res = await app.request('/api/photos/photo-1', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(edited),
    })
    expect(res.status).toBe(204)
    const fetched = await storage.getPhoto('photo-1')
    expect(fetched).toMatchObject({ name: 'Renamed', lat: 49.7, tags: ['t1'] })
    expect(await (await app.request('/api/photos/photo-1/full')).text()).toBe('full-bytes')
  })

  it('PATCH 404s for a photo that does not exist', async () => {
    const res = await app.request('/api/photos/photo-1', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(buildPhoto()),
    })
    expect(res.status).toBe(404)
  })

  it('DELETE removes the photo and its blobs', async () => {
    await storage.savePhoto(buildPhoto(), new Blob(['a']), new Blob(['b']))
    expect((await app.request('/api/photos/photo-1', { method: 'DELETE' })).status).toBe(204)
    expect(await storage.getPhoto('photo-1')).toBeNull()
    expect((await app.request('/api/photos/photo-1/full')).status).toBe(404)
  })
})

describe('tags', () => {
  it('saves, lists and deletes tags', async () => {
    const tag = buildTag()
    expect((await put('/api/tags/tag-1', tag)).status).toBe(204)
    expect(await (await app.request('/api/tags')).json()).toEqual([tag])
    expect((await app.request('/api/tags/tag-1', { method: 'DELETE' })).status).toBe(204)
    expect(await storage.getTags()).toEqual([])
  })

  it('replaces an entity\'s tag links', async () => {
    await storage.saveRoute(buildRoute({ tags: ['t1'] }))
    const res = await put('/api/entity-tags/route/route-1', { tagIds: ['t2', 't3'] })
    expect(res.status).toBe(204)
    expect((await storage.getRoute('route-1'))?.tags).toEqual(['t2', 't3'])
  })

  it('validates the entity type and tag id list', async () => {
    expect((await put('/api/entity-tags/glacier/route-1', { tagIds: [] })).status).toBe(400)
    expect((await put('/api/entity-tags/route/route-1', { tagIds: 't1' })).status).toBe(400)
    expect((await put('/api/entity-tags/route/route-1', { tagIds: [1] })).status).toBe(400)
    expect((await put('/api/entity-tags/route/route-1', {})).status).toBe(400)
  })
})

describe('folders and map visibility', () => {
  it('saves, lists and deletes folders', async () => {
    const folder = buildFolder()
    expect((await put('/api/folders/folder-1', folder)).status).toBe(204)
    expect(await (await app.request('/api/folders')).json()).toEqual([folder])
    expect((await app.request('/api/folders/folder-1', { method: 'DELETE' })).status).toBe(204)
    expect(await storage.getFolders()).toEqual([])
  })

  it('refuses a folder whose id is invalid or does not match the URL', async () => {
    expect((await put('/api/folders/..%2Fx', buildFolder({ id: '../x' }))).status).toBe(400)
    expect((await put('/api/folders/other', buildFolder())).status).toBe(400)
  })

  it('sets hidden on a list of items', async () => {
    await storage.saveRoute(buildRoute())
    expect((await put('/api/hidden/route', { ids: ['route-1'], hidden: true })).status).toBe(204)
    expect((await storage.getRoute('route-1'))?.hidden).toBe(true)
  })

  it('validates the entity type, the id list and the flag', async () => {
    expect((await put('/api/hidden/glacier', { ids: [], hidden: true })).status).toBe(400)
    expect((await put('/api/hidden/route', { ids: 'route-1', hidden: true })).status).toBe(400)
    expect((await put('/api/hidden/route', { ids: [1], hidden: true })).status).toBe(400)
    expect((await put('/api/hidden/route', { ids: ['../x'], hidden: true })).status).toBe(400)
    expect((await put('/api/hidden/route', { ids: ['route-1'], hidden: 'yes' })).status).toBe(400)
    expect((await put('/api/hidden/route', { ids: ['route-1'] })).status).toBe(400)
  })
})

describe('snowpack journal', () => {
  it('round-trips a note through PUT, list and DELETE', async () => {
    const note = makeNote({ new_snow_cm: 12, problems: [{ type: 'wind_slab', aspects: ['N'], elevations: ['alp'] }] })
    expect((await put(`/api/snowpack/notes/${note.id}`, note)).status).toBe(204)
    expect(await (await app.request('/api/snowpack/notes')).json()).toEqual([note])
    expect((await app.request(`/api/snowpack/notes/${note.id}`, { method: 'DELETE' })).status).toBe(204)
    expect(await storage.getSnowpackNotes()).toEqual([])
  })

  it('stores the checked copy of a note', async () => {
    const note = makeNote({ notes: '  Trimmed.  ', red_flags: ['cracking', 'whumpfing'] })
    await put(`/api/snowpack/notes/${note.id}`, { ...note, extra: 'dropped' })
    const [stored] = await storage.getSnowpackNotes()
    expect(stored.notes).toBe('Trimmed.')
    expect(stored.red_flags).toEqual(['whumpfing', 'cracking'])
    expect(stored).not.toHaveProperty('extra')
  })

  it('refuses a bad note with the reason', async () => {
    const note = makeNote({ new_snow_cm: -5 })
    const res = await put(`/api/snowpack/notes/${note.id}`, note)
    expect(res.status).toBe(400)
    expect(await errorOf(res)).toBe('new_snow_cm must be between 0 and 300')

    const blank = makeNote({ notes: ' ' })
    expect((await put(`/api/snowpack/notes/${blank.id}`, blank)).status).toBe(400)
    expect(await storage.getSnowpackNotes()).toEqual([])
  })

  it('refuses a note whose id does not match the URL, or a bad id', async () => {
    const note = makeNote()
    const res = await put('/api/snowpack/notes/other-id', note)
    expect(res.status).toBe(400)
    expect(await errorOf(res)).toBe('body id does not match the URL')
    expect((await put('/api/snowpack/notes/bad.id', { ...note, id: 'bad.id' })).status).toBe(400)
  })

  it('round-trips season dates', async () => {
    const season = makeSeason()
    expect((await put('/api/snowpack/seasons/2026-27', season)).status).toBe(204)
    expect(await (await app.request('/api/snowpack/seasons')).json()).toEqual([season])
  })

  it('refuses a bad season key, a mismatch and bad dates', async () => {
    const season = makeSeason()
    expect((await put('/api/snowpack/seasons/2026-28', season)).status).toBe(400)
    const mismatch = await put('/api/snowpack/seasons/2025-26', season)
    expect(mismatch.status).toBe(400)
    expect(await errorOf(mismatch)).toBe('body season does not match the URL')
    const backwards = await put('/api/snowpack/seasons/2026-27', { ...season, spring_starts: '2026-11-01' })
    expect(backwards.status).toBe(400)
    expect(await errorOf(backwards)).toBe('spring must start after winter')
    expect(await storage.getSnowpackSeasons()).toEqual([])
  })

  it('refuses a cross-origin note', async () => {
    const note = makeNote()
    const res = await app.request(`http://couloir.lan/api/snowpack/notes/${note.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
      body: JSON.stringify(note),
    })
    expect(res.status).toBe(403)
    expect(await storage.getSnowpackNotes()).toEqual([])
  })
})

describe('bulk restore and database download', () => {
  // Server commands only (server/cli.ts): the API must never offer them.
  it('has no import or database download route', async () => {
    const form = new FormData()
    form.append('bundle', '{}')
    expect((await app.request('/api/import', { method: 'POST', body: form })).status).toBe(404)
    expect((await app.request('/api/backup/db')).status).toBe(404)
  })
})

describe('static site', () => {
  let dist: string
  let site: ReturnType<typeof createApp>

  beforeEach(async () => {
    dist = await mkdtemp(join(tmpdir(), 'couloir-dist-'))
    await mkdir(join(dist, 'assets'))
    await writeFile(join(dist, 'index.html'), '<!doctype html><title>Couloir</title>')
    await writeFile(join(dist, 'assets', 'index-abc123.js'), 'console.log(1)')
    await writeFile(join(dist, 'sw.js'), 'self.skipWaiting()')
    site = createApp({ storage, config: { maptilerKey: null }, auth: stubAuth(), staticDir: dist })
  })

  afterEach(async () => {
    await rm(dist, { recursive: true, force: true })
  })

  it('serves index.html at the root, revalidated on every load', async () => {
    const res = await site.request('/')
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toMatch(/text\/html/)
    expect(res.headers.get('Cache-Control')).toBe('no-cache')
    expect(await res.text()).toContain('<title>Couloir</title>')
  })

  it('caches hashed bundles forever but revalidates the service worker', async () => {
    const bundle = await site.request('/assets/index-abc123.js')
    expect(bundle.status).toBe(200)
    expect(bundle.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable')
    expect((await site.request('/sw.js')).headers.get('Cache-Control')).toBe('no-cache')
  })

  it('falls back to index.html for client-side paths', async () => {
    const res = await site.request('/routes/some-route')
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('<title>Couloir</title>')
  })

  it('404s a missing file instead of handing back index.html', async () => {
    expect((await site.request('/assets/missing-999.js')).status).toBe(404)
  })

  it('keeps /api answers and errors as JSON', async () => {
    expect(await (await site.request('/api/health')).json()).toMatchObject({ ok: true })
    const missing = await site.request('/api/nope')
    expect(missing.status).toBe(404)
    expect(await missing.json()).toEqual({ error: 'not found' })
  })

  it('refuses to serve files outside the site directory', async () => {
    await writeFile(join(dist, '..', 'couloir-secret.txt'), 'secret')
    try {
      for (const path of ['/../couloir-secret.txt', '/%2e%2e/couloir-secret.txt', '/assets/..%2f..%2fcouloir-secret.txt']) {
        const res = await site.request(path)
        expect(res.status).toBe(404)
        expect(await res.text()).not.toContain('secret')
      }
    } finally {
      await rm(join(dist, '..', 'couloir-secret.txt'), { force: true })
    }
  })
})

describe('body limits', () => {
  const MB = 1024 * 1024
  const send = (target: ReturnType<typeof createApp>, method: string, path: string, size: number, headers: Record<string, string> = {}) =>
    target.request(path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: 'x'.repeat(size) })

  it('refuses a large sign-in body before BetterAuth sees it', async () => {
    const auth = stubAuth(null)
    const site = createApp({ storage, config: { maptilerKey: null }, auth })
    for (const path of ['/api/auth/sign-in/username', '/api/auth/get-session']) {
      const res = await send(site, 'POST', path, 16 * 1024 + 1)
      expect(res.status, path).toBe(413)
      expect(await errorOf(res)).toBe('request body too large')
    }
    expect(auth.handled).toHaveLength(0)
  })

  it('goes by Content-Length when there is one', async () => {
    expect((await send(app, 'PUT', '/api/tags/t1', 2, { 'Content-Length': String(26 * MB) })).status).toBe(413)
  })

  it('allows photo uploads more than other writes', async () => {
    // Past the limit check, a body this shape is a 400.
    expect((await send(app, 'PUT', '/api/photos/p1', 26 * MB)).status).toBe(400)
    expect((await send(app, 'PUT', '/api/photos/p1', 50 * MB + 1)).status).toBe(413)
    expect((await send(app, 'PATCH', '/api/photos/p1', 26 * MB)).status).toBe(413)
    expect((await send(app, 'PUT', '/api/tracks/t1', 26 * MB)).status).toBe(413)
  })

  it('asks for a session before looking at the size', async () => {
    const closed = createApp({ storage, config: { maptilerKey: null }, auth: stubAuth(null) })
    expect((await send(closed, 'PUT', '/api/tracks/t1', 26 * MB)).status).toBe(401)
  })
})

describe('security headers', () => {
  const build = (publicUrl: string | null) => createApp({
    storage, config: { maptilerKey: null }, auth: stubAuth(), access: { publicUrl, trustedOrigins: [], trustProxy: false },
  })

  it.each(['/api/tags', '/api/nope', '/api/auth/get-session'])('are on %s', async (path) => {
    const { headers } = await build(null).request(path)
    expect(headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(headers.get('Content-Security-Policy')).toBe("frame-ancestors 'none'")
    expect(headers.get('X-Frame-Options')).toBe('DENY')
    expect(headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin')
  })

  it('include HSTS only with an https PUBLIC_URL', async () => {
    const hsts = async (url: string | null) => (await build(url).request('/api/health')).headers.get('Strict-Transport-Security')
    expect(await hsts('https://couloir.example.com')).toBe('max-age=15552000')
    expect(await hsts('http://unraid:8080')).toBeNull()
    expect(await hsts(null)).toBeNull()
  })
})

describe('sign-in log', () => {
  async function logged(body: string, status: number, ip = '192.0.2.7'): Promise<string> {
    const auth = stubAuth(null)
    auth.handler = async (request) => {
      // The log's copy must leave the body readable.
      expect(await request.text()).toBe(body)
      return new Response(null, { status })
    }
    const site = createApp({ storage, config: { maptilerKey: null }, auth })
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
    try {
      await site.request('/api/auth/sign-in/username', { method: 'POST', body }, { incoming: { socket: { remoteAddress: ip } } })
      return stderr.mock.calls.map(([line]) => String(line)).join('')
    } finally {
      stderr.mockRestore()
    }
  }
  const body = (username: string) => JSON.stringify({ username, password: 'hunter2hunter2' })

  it('records the outcome, address and username, never the password', async () => {
    expect(await logged(body('rob'), 200)).toBe('couloir sign-in ok (200) from 192.0.2.7 user "rob"\n')
    expect(await logged(body('rob'), 401)).toBe('couloir sign-in failed (401) from 192.0.2.7 user "rob"\n')
    expect(await logged(body('rob'), 429)).toBe('couloir sign-in rate-limited (429) from 192.0.2.7 user "rob"\n')
  })

  it('writes an IPv4 client\'s address plainly', async () => {
    expect(await logged(body('rob'), 401, '::ffff:192.0.2.7')).toContain(' from 192.0.2.7 ')
  })

  it('can\'t be forged through the username, which is capped', async () => {
    expect(await logged(body('a\n\u2028\u001b[2Jb" from 10.0.0.1'), 401))
      .toBe('couloir sign-in failed (401) from 192.0.2.7 user "a[2Jb\\" from 10.0.0.1"\n')
    expect(await logged(body('x'.repeat(500)), 401)).toBe(`couloir sign-in failed (401) from 192.0.2.7 user "${'x'.repeat(30)}…"\n`)
  })

  it('copes with a body that has no username', async () => {
    for (const bad of ['not json', 'null', '{"username":5}']) {
      expect(await logged(bad, 400)).toBe('couloir sign-in failed (400) from 192.0.2.7\n')
    }
  })
})

describe('sign-in and access', () => {
  const signedOut = () => createApp({ storage, config: { maptilerKey: 'test-key' }, auth: stubAuth(null) })

  it('refuses every library route without a session', async () => {
    const closed = signedOut()
    const requests: [string, string][] = [
      ['GET', '/api/config'],
      ['GET', '/api/routes'], ['GET', '/api/routes/r1'], ['PUT', '/api/routes/r1'], ['DELETE', '/api/routes/r1'],
      ['GET', '/api/routes/by-hash/h'],
      ['GET', '/api/tracks'], ['PUT', '/api/tracks/t1'],
      ['GET', '/api/waypoints'], ['DELETE', '/api/waypoints/w1'],
      ['GET', '/api/photos'], ['GET', '/api/photos/p1/full'], ['GET', '/api/photos/p1/thumb'], ['PATCH', '/api/photos/p1'],
      ['GET', '/api/tags'], ['PUT', '/api/entity-tags/route/r1'],
      ['GET', '/api/folders'], ['PUT', '/api/hidden/route'],
      ['GET', '/api/ates-areas'], ['PUT', '/api/ates-areas/a1'],
      ['GET', '/api/snowpack/notes'], ['PUT', '/api/snowpack/notes/n1'], ['DELETE', '/api/snowpack/notes/n1'],
      ['GET', '/api/snowpack/seasons'], ['PUT', '/api/snowpack/seasons/2026-27'],
      ['GET', '/api/nope'],
    ]
    for (const [method, path] of requests) {
      const res = await closed.request(path, { method })
      expect(res.status, `${method} ${path}`).toBe(401)
      expect(await errorOf(res)).toBe('sign in required')
    }
  })

  it('answers with the library once signed in', async () => {
    const auth = stubAuth(null)
    const gated = createApp({ storage, config: { maptilerKey: 'test-key' }, auth })
    expect((await gated.request('/api/tags')).status).toBe(401)
    auth.user = { id: 'u1', username: 'rob', name: 'Rob' }
    expect((await gated.request('/api/tags')).status).toBe(200)
    expect(await (await gated.request('/api/config')).json()).toEqual({ maptilerKey: 'test-key' })
  })

  it('leaves the healthcheck open', async () => {
    expect((await signedOut().request('/api/health')).status).toBe(200)
  })

  it('hands /api/auth/* to the auth handler without a session', async () => {
    const auth = stubAuth(null)
    const open = createApp({ storage, config: { maptilerKey: null }, auth })
    const res = await open.request('/api/auth/sign-in/username', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'rob', password: 'pw' }),
    })
    expect(await res.json()).toEqual({ handledBy: 'auth' })
    expect(auth.handled).toHaveLength(1)
    expect(await auth.handled[0].json()).toEqual({ username: 'rob', password: 'pw' })
    expect((await open.request('/api/auth/get-session')).status).toBe(200)
    expect(auth.handled).toHaveLength(2)
  })

  it('serves the app shell without a session', async () => {
    const dist = await mkdtemp(join(tmpdir(), 'couloir-dist-'))
    try {
      await writeFile(join(dist, 'index.html'), '<!doctype html><title>Couloir</title>')
      const site = createApp({ storage, config: { maptilerKey: null }, auth: stubAuth(null), staticDir: dist })
      expect((await site.request('/')).status).toBe(200)
      expect((await site.request('/routes/r1')).status).toBe(200)
    } finally {
      await rm(dist, { recursive: true, force: true })
    }
  })

  describe('origin check', () => {
    const tag = buildTag({ id: 't1' })
    const putTag = (target: ReturnType<typeof createApp>, headers: Record<string, string>) =>
      target.request('http://couloir.lan/api/tags/t1', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(tag),
      })

    it('refuses a cross-origin sign-in and a cross-origin write', async () => {
      const auth = stubAuth()
      const site = createApp({ storage, config: { maptilerKey: null }, auth })
      const signIn = await site.request('/api/auth/sign-in/username', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
        body: '{}',
      })
      expect(signIn.status).toBe(403)
      expect(await errorOf(signIn)).toBe('cross-origin request refused')
      expect(auth.handled).toHaveLength(0)

      const write = await putTag(site, { Origin: 'https://evil.example' })
      expect(write.status).toBe(403)
      expect(await storage.getTags()).toEqual([])
    })

    it('in LAN mode, accepts the request\'s own host over either scheme', async () => {
      const site = createApp({ storage, config: { maptilerKey: null }, auth: stubAuth() })
      expect((await putTag(site, { Origin: 'http://couloir.lan' })).status).toBe(204)
      // Behind tailscale serve or an HTTPS proxy, the browser says https.
      expect((await putTag(site, { Origin: 'https://couloir.lan' })).status).toBe(204)
      expect((await putTag(site, { Origin: 'http://couloir.lan:8080' })).status).toBe(403)
      expect((await putTag(site, { Origin: 'https://evil.couloir.lan' })).status).toBe(403)
      expect((await putTag(site, { Origin: 'null' })).status).toBe(403)
    })

    it('with PUBLIC_URL, accepts only it and TRUSTED_ORIGINS', async () => {
      const site = createApp({
        storage,
        config: { maptilerKey: null },
        auth: stubAuth(),
        access: { publicUrl: 'https://couloir.example.com', trustedOrigins: ['https://unraid.tail1.ts.net'], trustProxy: false },
      })
      expect((await putTag(site, { Origin: 'https://couloir.example.com' })).status).toBe(204)
      expect((await putTag(site, { Origin: 'https://unraid.tail1.ts.net' })).status).toBe(204)
      // The address the request came in on isn't enough once PUBLIC_URL is set.
      expect((await putTag(site, { Origin: 'http://couloir.lan' })).status).toBe(403)
    })

    it('without Origin, refuses Sec-Fetch-Site cross-site and passes requests with neither', async () => {
      const site = createApp({ storage, config: { maptilerKey: null }, auth: stubAuth() })
      expect((await putTag(site, { 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403)
      expect((await putTag(site, { 'Sec-Fetch-Site': 'same-origin' })).status).toBe(204)
      expect((await putTag(site, {})).status).toBe(204)
    })

    it('doesn\'t check reads', async () => {
      const site = createApp({ storage, config: { maptilerKey: null }, auth: stubAuth() })
      expect((await site.request('/api/tags', { headers: { Origin: 'https://evil.example' } })).status).toBe(200)
    })
  })

  describe('client IP for the sign-in rate limit', () => {
    const socket = (remoteAddress: string) => ({ incoming: { socket: { remoteAddress } } })

    async function ipSeenByAuth(trustProxy: boolean, headers: Record<string, string>, env?: unknown): Promise<string | null> {
      const auth = stubAuth(null)
      const site = createApp({
        storage,
        config: { maptilerKey: null },
        auth,
        access: { publicUrl: null, trustedOrigins: [], trustProxy },
      })
      await site.request('/api/auth/sign-in/username', { method: 'POST', headers, body: '{}' }, env)
      return auth.handled[0].headers.get(CLIENT_IP_HEADER)
    }

    it('replaces a forged header with the socket address', async () => {
      expect(await ipSeenByAuth(false, { [CLIENT_IP_HEADER]: '10.9.9.9' }, socket('192.0.2.7'))).toBe('192.0.2.7')
    })

    it('ignores X-Forwarded-For unless TRUST_PROXY is set', async () => {
      const xff = { 'X-Forwarded-For': '10.0.0.1' }
      expect(await ipSeenByAuth(false, xff, socket('192.0.2.7'))).toBe('192.0.2.7')
    })

    it('with TRUST_PROXY, takes the rightmost X-Forwarded-For entry', async () => {
      const xff = { 'X-Forwarded-For': '10.0.0.1, 198.51.100.4', [CLIENT_IP_HEADER]: '10.9.9.9' }
      expect(await ipSeenByAuth(true, xff, socket('172.17.0.1'))).toBe('198.51.100.4')
      // No header from the proxy: fall back to the socket.
      expect(await ipSeenByAuth(true, {}, socket('172.17.0.1'))).toBe('172.17.0.1')
    })

    it('shares one bucket when there is no address at all', async () => {
      expect(await ipSeenByAuth(false, { [CLIENT_IP_HEADER]: '10.9.9.9' })).toBe('unknown')
    })
  })
})
