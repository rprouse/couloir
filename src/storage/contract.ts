import type { ImportableStorage, StorageProvider } from './interface'
import type { AtesArea, Folder, Photo, Route, Tag, Track, Waypoint } from '../types'
import { BUNDLE_VERSION, ROUTE_KINDS } from '../types'
import { makeNote, makeSeason } from '../features/snowpack/snowpackNote.fixture'

// Behaviour every StorageProvider must share, run against each implementation
// from its own test file:
//
//   storageContract('InMemoryStorageProvider', {
//     create: async () => new InMemoryStorageProvider(),
//   })
//
// `create` returns a fresh, empty, *uninitialized* provider; the suite calls
// init() and closes every provider it made after each test. Tags are saved
// before entities reference them, because SQL providers enforce the
// entity_tags → tags foreign key.

export interface StorageContractOptions {
  create(): Promise<StorageProvider>
  /** Runs after each test, once the providers it created are closed. */
  cleanup?(): Promise<void>
}

export interface ImportContractOptions {
  create(): Promise<ImportableStorage>
  cleanup?(): Promise<void>
}

const FIXED_GEOJSON = {
  type: 'LineString' as const,
  coordinates: [
    [-116.0, 49.5, 1500] as [number, number, number],
    [-116.001, 49.501, 1520] as [number, number, number],
  ],
}

export function buildRoute(overrides: Partial<Route> = {}): Route {
  const now = '2026-05-06T12:00:00.000Z'
  return {
    id: 'route-1',
    user_id: 'local',
    name: 'Test Route',
    description: '',
    geojson: FIXED_GEOJSON,
    source_hash: 'hash-1',
    source_filename: 'test.gpx',
    color: '#E05C2A',
    ates: 'simple',
    technical_difficulty: 'moderate',
    control_indices: null,
    kind: 'other',
    distance_m: 100,
    elevation_gain_m: 20,
    elevation_loss_m: 0,
    tags: [],
    folder_id: null,
    hidden: false,
    created_at: now,
    updated_at: now,
    ...overrides,
  }
}

export function buildTrack(overrides: Partial<Track> = {}): Track {
  const now = '2026-05-06T12:00:00.000Z'
  return {
    id: 'track-1',
    user_id: 'local',
    name: 'Test Track',
    description: '',
    geojson: FIXED_GEOJSON,
    source_hash: 'hash-2',
    source_filename: 'test.gpx',
    color: '#2A7BE0',
    distance_m: 100,
    elevation_gain_m: 20,
    elevation_loss_m: 0,
    duration_s: 600,
    moving_time_s: 540,
    recorded_at: now,
    tags: [],
    folder_id: null,
    hidden: false,
    created_at: now,
    updated_at: now,
    ...overrides,
  }
}

export function buildWaypoint(overrides: Partial<Waypoint> = {}): Waypoint {
  const now = '2026-05-06T12:00:00.000Z'
  return {
    id: 'wp-1',
    user_id: 'local',
    name: 'Test Waypoint',
    description: '',
    lat: 49.5,
    lng: -116.0,
    elevation_m: 1500,
    category: 'summit',
    color: null,
    icon: null,
    tags: [],
    folder_id: null,
    hidden: false,
    created_at: now,
    updated_at: now,
    ...overrides,
  }
}

export function buildPhoto(overrides: Partial<Photo> = {}): Photo {
  const now = '2026-05-06T12:00:00.000Z'
  return {
    id: 'photo-1',
    user_id: 'local',
    name: 'Test Photo',
    description: '',
    lat: 49.5,
    lng: -116.0,
    elevation_m: 1500,
    bearing: 90,
    blob_ref: 'photos/photo-1.jpg',
    width: 1024,
    height: 768,
    file_size_bytes: 123456,
    taken_at: now,
    tags: [],
    folder_id: null,
    hidden: false,
    created_at: now,
    updated_at: now,
    ...overrides,
  }
}

export function buildTag(overrides: Partial<Tag> = {}): Tag {
  return {
    id: 'tag-1',
    name: 'Steep',
    color: '#FF8800',
    created_at: '2026-05-06T12:00:00.000Z',
    ...overrides,
  }
}

export function buildFolder(overrides: Partial<Folder> = {}): Folder {
  const now = '2026-05-06T12:00:00.000Z'
  return {
    id: 'folder-1',
    user_id: 'local',
    name: 'Island Lake',
    visible: true,
    sort_order: 0,
    created_at: now,
    updated_at: now,
    ...overrides,
  }
}

export function buildAtesArea(overrides: Partial<AtesArea> = {}): AtesArea {
  const now = '2026-05-06T12:00:00.000Z'
  return {
    id: 'ates-1',
    name: 'Test Basin',
    source_filename: 'Test Basin.kmz',
    geojson: {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'Polygon',
            coordinates: [[[-116.0, 49.5], [-115.99, 49.5], [-115.99, 49.51], [-116.0, 49.5]]],
          },
          properties: { kind: 'zone', ates: 'complex', description: 'Steep, open terrain.' },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-115.995, 49.505] },
          properties: { kind: 'decision_point', name: 'Col', description: '' },
        },
      ],
    },
    imported_at: now,
    updated_at: now,
    ...overrides,
  }
}

async function seedTags(storage: StorageProvider, ...ids: string[]): Promise<void> {
  for (const id of ids) await storage.saveTag(buildTag({ id, name: `Tag ${id}` }))
}

async function blobText(blob: Blob | null): Promise<string | null> {
  return blob ? await blob.text() : null
}

export function storageContract(name: string, options: StorageContractOptions): void {
  describe(`${name} — StorageProvider contract`, () => {
    const opened: StorageProvider[] = []
    let storage: StorageProvider

    // A fresh, initialized provider that is closed after the test.
    async function open(): Promise<StorageProvider> {
      const provider = await options.create()
      await provider.init()
      opened.push(provider)
      return provider
    }

    beforeEach(async () => {
      storage = await open()
    })

    afterEach(async () => {
      for (const provider of opened.splice(0)) await provider.close()
      await options.cleanup?.()
    })

    describe('routes', () => {
      it('returns an empty list initially', async () => {
        expect(await storage.getRoutes()).toEqual([])
      })

      it('saves and reads a route round-trip', async () => {
        const route = buildRoute()
        await storage.saveRoute(route)
        expect(await storage.getRoute(route.id)).toEqual(route)
      })

      it('returns null for a missing route', async () => {
        expect(await storage.getRoute('nope')).toBeNull()
      })

      it('lists routes sorted by created_at', async () => {
        await storage.saveRoute(buildRoute({ id: 'a', created_at: '2026-01-02T00:00:00.000Z' }))
        await storage.saveRoute(buildRoute({ id: 'b', source_hash: 'hb', created_at: '2026-01-01T00:00:00.000Z' }))
        const all = await storage.getRoutes()
        expect(all.map((r) => r.id)).toEqual(['b', 'a'])
      })

      it('overwrites on save with same id', async () => {
        await storage.saveRoute(buildRoute({ name: 'A' }))
        await storage.saveRoute(buildRoute({ name: 'B', updated_at: '2026-05-06T13:00:00.000Z' }))
        const fetched = await storage.getRoute('route-1')
        expect(fetched?.name).toBe('B')
        expect(fetched?.updated_at).toBe('2026-05-06T13:00:00.000Z')
      })

      it('deletes a route', async () => {
        await storage.saveRoute(buildRoute())
        await storage.deleteRoute('route-1')
        expect(await storage.getRoute('route-1')).toBeNull()
        expect(await storage.getRoutes()).toEqual([])
      })

      it('round-trips control_indices', async () => {
        const geojson = {
          type: 'LineString' as const,
          coordinates: [
            [-116.0, 49.5, 1500], [-116.0005, 49.5005, 1510], [-116.001, 49.501, 1520],
          ] as [number, number, number][],
        }
        await storage.saveRoute(buildRoute({ geojson, control_indices: [0, 2] }))
        expect((await storage.getRoute('route-1'))?.control_indices).toEqual([0, 2])
      })

      it('reads control_indices that do not fit the line as null', async () => {
        await storage.saveRoute(buildRoute({ control_indices: [0, 5] }))
        expect((await storage.getRoute('route-1'))?.control_indices).toBeNull()
      })

      it('round-trips each route kind', async () => {
        for (const kind of ROUTE_KINDS) {
          await storage.saveRoute(buildRoute({ kind }))
          expect((await storage.getRoute('route-1'))?.kind).toBe(kind)
        }
      })

      it('stores an unknown route kind as other', async () => {
        await storage.saveRoute(buildRoute({ kind: 'descent' as unknown as Route['kind'] }))
        expect((await storage.getRoute('route-1'))?.kind).toBe('other')
      })

      it('looks up by source_hash', async () => {
        await storage.saveRoute(buildRoute({ source_hash: 'unique-abc' }))
        expect((await storage.getRouteBySourceHash('unique-abc'))?.id).toBe('route-1')
        expect(await storage.getRouteBySourceHash('nope')).toBeNull()
      })

      it('persists the tags array via the junction store', async () => {
        await seedTags(storage, 't1', 't2')
        await storage.saveRoute(buildRoute({ tags: ['t1', 't2'] }))
        const fetched = await storage.getRoute('route-1')
        expect(fetched?.tags.sort()).toEqual(['t1', 't2'])
      })

      it('hydrates tags on list reads too', async () => {
        await seedTags(storage, 't1')
        await storage.saveRoute(buildRoute({ tags: ['t1'] }))
        expect((await storage.getRoutes())[0].tags).toEqual(['t1'])
      })

      it('replaces tags on subsequent save', async () => {
        await seedTags(storage, 't1', 't2', 't3')
        await storage.saveRoute(buildRoute({ tags: ['t1', 't2'] }))
        await storage.saveRoute(buildRoute({ tags: ['t3'] }))
        expect((await storage.getRoute('route-1'))?.tags).toEqual(['t3'])
      })

      it('deduplicates tag ids on save', async () => {
        await seedTags(storage, 't1', 't2')
        await storage.saveRoute(buildRoute({ tags: ['t1', 't1', 't2'] }))
        const fetched = await storage.getRoute('route-1')
        expect(fetched?.tags.sort()).toEqual(['t1', 't2'])
      })

      it('preserves null optional metadata round-trip', async () => {
        await storage.saveRoute(buildRoute({
          ates: null,
          technical_difficulty: null,
          source_filename: null,
        }))
        const fetched = await storage.getRoute('route-1')
        expect(fetched?.ates).toBeNull()
        expect(fetched?.technical_difficulty).toBeNull()
        expect(fetched?.source_filename).toBeNull()
      })

      it('removes tag links when the entity is deleted', async () => {
        await seedTags(storage, 't1')
        await storage.saveRoute(buildRoute({ tags: ['t1'] }))
        await storage.deleteRoute('route-1')
        // Re-save under the same id with no tags — should not pick up old links.
        await storage.saveRoute(buildRoute({ tags: [] }))
        expect((await storage.getRoute('route-1'))?.tags).toEqual([])
      })

      it('does not mutate the caller-supplied entity (defensive copy)', async () => {
        const route = buildRoute({ name: 'Original' })
        await storage.saveRoute(route)
        route.name = 'Mutated'
        expect((await storage.getRoute('route-1'))?.name).toBe('Original')
      })
    })

    describe('tracks', () => {
      it('saves and reads a track round-trip', async () => {
        const track = buildTrack()
        await storage.saveTrack(track)
        expect(await storage.getTrack(track.id)).toEqual(track)
      })

      it('lists and deletes tracks', async () => {
        await storage.saveTrack(buildTrack())
        expect((await storage.getTracks()).map((t) => t.id)).toEqual(['track-1'])
        await storage.deleteTrack('track-1')
        expect(await storage.getTracks()).toEqual([])
        expect(await storage.getTrack('track-1')).toBeNull()
      })

      it('looks up by source_hash', async () => {
        await storage.saveTrack(buildTrack({ source_hash: 'th' }))
        expect((await storage.getTrackBySourceHash('th'))?.id).toBe('track-1')
        expect(await storage.getTrackBySourceHash('nope')).toBeNull()
      })

      it('preserves nullable time fields', async () => {
        await storage.saveTrack(buildTrack({
          duration_s: null,
          moving_time_s: null,
          recorded_at: null,
        }))
        const fetched = await storage.getTrack('track-1')
        expect(fetched?.duration_s).toBeNull()
        expect(fetched?.moving_time_s).toBeNull()
        expect(fetched?.recorded_at).toBeNull()
      })

      it('does not mix routes and tracks under the same id', async () => {
        await storage.saveRoute(buildRoute({ id: 'shared' }))
        await storage.saveTrack(buildTrack({ id: 'shared', source_hash: 'tx' }))
        expect((await storage.getRoute('shared'))?.color).toBe('#E05C2A')
        expect((await storage.getTrack('shared'))?.color).toBe('#2A7BE0')
      })
    })

    describe('waypoints', () => {
      it('saves and reads a waypoint round-trip', async () => {
        const wp = buildWaypoint()
        await storage.saveWaypoint(wp)
        expect(await storage.getWaypoint(wp.id)).toEqual(wp)
        expect(await storage.getWaypoints()).toEqual([wp])
      })

      it('preserves nullable elevation and color', async () => {
        await storage.saveWaypoint(buildWaypoint({ elevation_m: null, color: null }))
        const fetched = await storage.getWaypoint('wp-1')
        expect(fetched?.elevation_m).toBeNull()
        expect(fetched?.color).toBeNull()
      })

      it('overwrites color when set', async () => {
        await storage.saveWaypoint(buildWaypoint({ color: '#FF0000' }))
        expect((await storage.getWaypoint('wp-1'))?.color).toBe('#FF0000')
      })

      it('round-trips an icon override and clears it again', async () => {
        await storage.saveWaypoint(buildWaypoint({ icon: 'cabin' }))
        expect((await storage.getWaypoint('wp-1'))?.icon).toBe('cabin')
        await storage.saveWaypoint(buildWaypoint({ icon: null }))
        expect((await storage.getWaypoint('wp-1'))?.icon).toBeNull()
      })

      it('deletes a waypoint and clears its tags', async () => {
        await seedTags(storage, 't1')
        await storage.saveWaypoint(buildWaypoint({ tags: ['t1'] }))
        await storage.deleteWaypoint('wp-1')
        expect(await storage.getWaypoint('wp-1')).toBeNull()
        await storage.saveWaypoint(buildWaypoint({ tags: [] }))
        expect((await storage.getWaypoint('wp-1'))?.tags).toEqual([])
      })
    })

    describe('ATES areas', () => {
      it('saves and lists an area round-trip, geometry included', async () => {
        const area = buildAtesArea()
        await storage.saveAtesArea(area)
        expect(await storage.getAtesAreas()).toEqual([area])
      })

      it('replaces an area saved again with the same id', async () => {
        await storage.saveAtesArea(buildAtesArea())
        const updated = buildAtesArea({
          name: 'Renamed',
          geojson: { type: 'FeatureCollection', features: [] },
          updated_at: '2026-06-01T00:00:00.000Z',
        })
        await storage.saveAtesArea(updated)
        expect(await storage.getAtesAreas()).toEqual([updated])
      })

      it('deletes an area, and deleting an unknown id is a no-op', async () => {
        await storage.saveAtesArea(buildAtesArea())
        await storage.deleteAtesArea('ates-1')
        await storage.deleteAtesArea('ates-missing')
        expect(await storage.getAtesAreas()).toEqual([])
      })

      it('lists areas by name, ignoring case', async () => {
        await storage.saveAtesArea(buildAtesArea({ id: 'a', name: 'tunnel Creek' }))
        await storage.saveAtesArea(buildAtesArea({ id: 'b', name: 'Bow Summit' }))
        await storage.saveAtesArea(buildAtesArea({ id: 'c', name: 'Rogers Pass' }))
        expect((await storage.getAtesAreas()).map((a) => a.id)).toEqual(['b', 'c', 'a'])
      })

      it('does not share geometry with the caller', async () => {
        const area = buildAtesArea()
        await storage.saveAtesArea(area)
        area.geojson.features.length = 0
        expect((await storage.getAtesAreas())[0].geojson.features).toHaveLength(2)
      })
    })

    describe('photos', () => {
      it('saves a photo with both blobs', async () => {
        const photo = buildPhoto()
        await storage.savePhoto(
          photo,
          new Blob(['full'], { type: 'image/jpeg' }),
          new Blob(['thumb'], { type: 'image/jpeg' }),
        )
        expect(await storage.getPhoto(photo.id)).toEqual(photo)
        expect(await storage.getPhotos()).toEqual([photo])
        expect(await blobText(await storage.getPhotoBlob(photo.id))).toBe('full')
        expect(await blobText(await storage.getPhotoThumb(photo.id))).toBe('thumb')
      })

      it('returns null for a missing photo and its blobs', async () => {
        expect(await storage.getPhoto('nope')).toBeNull()
        expect(await storage.getPhotoBlob('nope')).toBeNull()
        expect(await storage.getPhotoThumb('nope')).toBeNull()
      })

      it('preserves null elevation_m and bearing', async () => {
        await storage.savePhoto(
          buildPhoto({ elevation_m: null, bearing: null }),
          new Blob(['x']), new Blob(['y']),
        )
        const fetched = await storage.getPhoto('photo-1')
        expect(fetched?.elevation_m).toBeNull()
        expect(fetched?.bearing).toBeNull()
      })

      describe('updatePhotoMetadata', () => {
        it('rewrites the row and tags but keeps the stored blobs', async () => {
          const photo = buildPhoto()
          await storage.savePhoto(photo, new Blob(['full']), new Blob(['thumb']))
          await storage.saveTag(buildTag({ id: 't1', name: 'Recon' }))

          await storage.updatePhotoMetadata({ ...photo, name: 'Renamed', lat: 49.6, tags: ['t1'] })

          const fetched = await storage.getPhoto(photo.id)
          expect(fetched?.name).toBe('Renamed')
          expect(fetched?.lat).toBe(49.6)
          expect(fetched?.tags).toEqual(['t1'])
          expect(await blobText(await storage.getPhotoBlob(photo.id))).toBe('full')
          expect(await blobText(await storage.getPhotoThumb(photo.id))).toBe('thumb')
        })

        it('throws when the photo does not exist', async () => {
          await expect(storage.updatePhotoMetadata(buildPhoto())).rejects.toThrow(/not found/)
        })
      })

      it('deletes both blobs along with the metadata', async () => {
        const photo = buildPhoto()
        await storage.savePhoto(photo, new Blob(['a']), new Blob(['b']))
        await storage.deletePhoto(photo.id)
        expect(await storage.getPhoto(photo.id)).toBeNull()
        expect(await storage.getPhotoBlob(photo.id)).toBeNull()
        expect(await storage.getPhotoThumb(photo.id)).toBeNull()
      })
    })

    describe('filing (folder_id, hidden)', () => {
      it('reads a new entity back Unfiled and visible', async () => {
        await storage.saveRoute(buildRoute())
        const fetched = await storage.getRoute('route-1')
        expect(fetched?.folder_id).toBeNull()
        expect(fetched?.hidden).toBe(false)
      })

      it('round-trips hidden on every entity type', async () => {
        await storage.saveRoute(buildRoute({ hidden: true }))
        await storage.saveTrack(buildTrack({ hidden: true }))
        await storage.saveWaypoint(buildWaypoint({ hidden: true }))
        await storage.savePhoto(buildPhoto({ hidden: true }), new Blob(['a']), new Blob(['b']))
        expect((await storage.getRoute('route-1'))?.hidden).toBe(true)
        expect((await storage.getTrack('track-1'))?.hidden).toBe(true)
        expect((await storage.getWaypoint('wp-1'))?.hidden).toBe(true)
        expect((await storage.getPhoto('photo-1'))?.hidden).toBe(true)
        expect((await storage.getRoutes())[0].hidden).toBe(true)
      })

      it('keeps hidden when photo metadata is edited', async () => {
        const photo = buildPhoto({ hidden: true })
        await storage.savePhoto(photo, new Blob(['a']), new Blob(['b']))
        await storage.updatePhotoMetadata({ ...photo, name: 'Renamed' })
        expect((await storage.getPhoto(photo.id))?.hidden).toBe(true)
      })
    })

    describe('folders', () => {
      it('returns an empty list initially', async () => {
        expect(await storage.getFolders()).toEqual([])
      })

      it('saves and reads a folder round-trip', async () => {
        const folder = buildFolder({ visible: false, sort_order: 3 })
        await storage.saveFolder(folder)
        expect(await storage.getFolders()).toEqual([folder])
      })

      it('replaces a folder saved again with the same id', async () => {
        await storage.saveFolder(buildFolder())
        await storage.saveFolder(buildFolder({ name: 'Renamed', updated_at: '2026-06-01T00:00:00.000Z' }))
        const all = await storage.getFolders()
        expect(all).toHaveLength(1)
        expect(all[0].name).toBe('Renamed')
      })

      it('lists by sort_order, then name ignoring case, then id', async () => {
        await storage.saveFolder(buildFolder({ id: 'c', name: 'zulu', sort_order: 0 }))
        await storage.saveFolder(buildFolder({ id: 'b', name: 'Alpha', sort_order: 1 }))
        await storage.saveFolder(buildFolder({ id: 'a', name: 'alpha', sort_order: 1 }))
        await storage.saveFolder(buildFolder({ id: 'd', name: 'Bravo', sort_order: 1 }))
        expect((await storage.getFolders()).map((f) => f.id)).toEqual(['c', 'a', 'b', 'd'])
      })

      it('does not share state with the caller', async () => {
        const folder = buildFolder()
        await storage.saveFolder(folder)
        folder.name = 'Mutated'
        const [read] = await storage.getFolders()
        read.name = 'Mutated too'
        expect((await storage.getFolders())[0].name).toBe('Island Lake')
      })

      it('round-trips an item filed in a folder, on every entity type', async () => {
        await storage.saveFolder(buildFolder())
        await storage.saveRoute(buildRoute({ folder_id: 'folder-1' }))
        await storage.saveTrack(buildTrack({ folder_id: 'folder-1' }))
        await storage.saveWaypoint(buildWaypoint({ folder_id: 'folder-1' }))
        await storage.savePhoto(buildPhoto({ folder_id: 'folder-1' }), new Blob(['a']), new Blob(['b']))
        expect((await storage.getRoute('route-1'))?.folder_id).toBe('folder-1')
        expect((await storage.getTrack('track-1'))?.folder_id).toBe('folder-1')
        expect((await storage.getWaypoint('wp-1'))?.folder_id).toBe('folder-1')
        expect((await storage.getPhoto('photo-1'))?.folder_id).toBe('folder-1')
      })

      it('keeps items filed when their folder is saved again (rename, switch, reorder)', async () => {
        await storage.saveFolder(buildFolder())
        await storage.saveRoute(buildRoute({ folder_id: 'folder-1' }))
        await storage.saveTrack(buildTrack({ folder_id: 'folder-1' }))
        await storage.saveWaypoint(buildWaypoint({ folder_id: 'folder-1' }))
        await storage.savePhoto(buildPhoto({ folder_id: 'folder-1' }), new Blob(['a']), new Blob(['b']))
        await storage.saveFolder(buildFolder({ name: 'Renamed', visible: false, sort_order: 3 }))
        expect((await storage.getFolders()).map((f) => f.name)).toEqual(['Renamed'])
        expect((await storage.getRoute('route-1'))?.folder_id).toBe('folder-1')
        expect((await storage.getTrack('track-1'))?.folder_id).toBe('folder-1')
        expect((await storage.getWaypoint('wp-1'))?.folder_id).toBe('folder-1')
        expect((await storage.getPhoto('photo-1'))?.folder_id).toBe('folder-1')
      })

      it('moves a photo between folders through updatePhotoMetadata', async () => {
        await storage.saveFolder(buildFolder({ id: 'f1' }))
        await storage.saveFolder(buildFolder({ id: 'f2', name: 'Other' }))
        const photo = buildPhoto({ folder_id: 'f1' })
        await storage.savePhoto(photo, new Blob(['a']), new Blob(['b']))
        await storage.updatePhotoMetadata({ ...photo, folder_id: 'f2' })
        expect((await storage.getPhoto(photo.id))?.folder_id).toBe('f2')
        await storage.updatePhotoMetadata({ ...photo, folder_id: null })
        expect((await storage.getPhoto(photo.id))?.folder_id).toBeNull()
      })

      it('deleteFolder makes its items Unfiled and leaves other folders alone', async () => {
        await storage.saveFolder(buildFolder({ id: 'f1' }))
        await storage.saveFolder(buildFolder({ id: 'f2', name: 'Other' }))
        await storage.saveRoute(buildRoute({ id: 'r1', folder_id: 'f1', hidden: true }))
        await storage.saveRoute(buildRoute({ id: 'r2', folder_id: 'f2' }))
        await storage.saveTrack(buildTrack({ folder_id: 'f1' }))
        await storage.saveWaypoint(buildWaypoint({ folder_id: 'f1' }))
        await storage.savePhoto(buildPhoto({ folder_id: 'f1' }), new Blob(['a']), new Blob(['b']))

        await storage.deleteFolder('f1')

        expect((await storage.getFolders()).map((f) => f.id)).toEqual(['f2'])
        const r1 = await storage.getRoute('r1')
        expect(r1?.folder_id).toBeNull()
        expect(r1?.hidden).toBe(true)  // the item's own switch survives
        expect((await storage.getRoute('r2'))?.folder_id).toBe('f2')
        expect((await storage.getTrack('track-1'))?.folder_id).toBeNull()
        expect((await storage.getWaypoint('wp-1'))?.folder_id).toBeNull()
        expect((await storage.getPhoto('photo-1'))?.folder_id).toBeNull()
      })

      it('deleting an unknown folder is a no-op', async () => {
        await storage.saveFolder(buildFolder())
        await storage.deleteFolder('nope')
        expect(await storage.getFolders()).toHaveLength(1)
      })
    })

    describe('snowpack journal', () => {
      const fullNote = () =>
        makeNote({
          date: '2027-01-05',
          notes: 'Wind loading on lee slopes; whumpf near the col.',
          new_snow_cm: 18.5,
          temp_low_c: -9,
          temp_high_c: -3.5,
          wind_speed: 'strong',
          wind_direction: 'SW',
          problems: [
            { type: 'wind_slab', aspects: ['N', 'NE', 'E'], elevations: ['alp', 'tln'] },
            { type: 'persistent_slab', aspects: [], elevations: [] },
          ],
          red_flags: ['whumpfing', 'cracking'],
        })

      it('starts empty', async () => {
        expect(await storage.getSnowpackNotes()).toEqual([])
        expect(await storage.getSnowpackSeasons()).toEqual([])
      })

      it('round-trips a full note and a minimal one', async () => {
        const full = fullNote()
        const minimal = makeNote({ date: '2027-01-06' })
        await storage.saveSnowpackNote(full)
        await storage.saveSnowpackNote(minimal)
        expect(await storage.getSnowpackNotes()).toEqual([full, minimal])
      })

      it('sorts by date, then by when each was written', async () => {
        const evening = makeNote({ date: '2027-01-05', created_at: '2027-01-05T23:00:00.000Z' })
        const later = makeNote({ date: '2027-02-01' })
        const morning = makeNote({ date: '2027-01-05', created_at: '2027-01-05T15:00:00.000Z' })
        const earlier = makeNote({ date: '2026-11-20' })
        for (const n of [evening, later, morning, earlier]) await storage.saveSnowpackNote(n)
        expect((await storage.getSnowpackNotes()).map((n) => n.id)).toEqual([earlier.id, morning.id, evening.id, later.id])
      })

      it('replaces a note by id', async () => {
        const note = fullNote()
        await storage.saveSnowpackNote(note)
        const edited = {
          ...note,
          notes: 'Edited.',
          new_snow_cm: null,
          wind_speed: null,
          wind_direction: null,
          problems: [],
          red_flags: [],
          updated_at: '2027-01-06T00:00:00.000Z',
        }
        await storage.saveSnowpackNote(edited)
        expect(await storage.getSnowpackNotes()).toEqual([edited])
      })

      it('keeps a stored note apart from the object it was saved from', async () => {
        const note = fullNote()
        await storage.saveSnowpackNote(note)
        note.problems[0].aspects.push('S')
        note.red_flags.push('recent_avalanches')
        const [read] = await storage.getSnowpackNotes()
        expect(read.problems[0].aspects).toEqual(['N', 'NE', 'E'])
        expect(read.red_flags).toEqual(['whumpfing', 'cracking'])
      })

      it('deletes a note; an unknown id is a no-op', async () => {
        const a = makeNote()
        const b = makeNote({ date: '2027-01-01' })
        await storage.saveSnowpackNote(a)
        await storage.saveSnowpackNote(b)
        await storage.deleteSnowpackNote(a.id)
        await storage.deleteSnowpackNote('00000000-0000-4000-8000-ffffffffffff')
        expect((await storage.getSnowpackNotes()).map((n) => n.id)).toEqual([b.id])
      })

      it('stores season dates, replacing by season, sorted by season', async () => {
        const later = makeSeason({ season: '2026-27' })
        const earlier = makeSeason({ season: '2025-26', winter_starts: '2025-12-10', spring_starts: '2026-03-30' })
        await storage.saveSnowpackSeason(later)
        await storage.saveSnowpackSeason(earlier)
        const moved = { ...later, spring_starts: '2027-04-15', updated_at: '2027-04-01T00:00:00.000Z' }
        await storage.saveSnowpackSeason(moved)
        expect(await storage.getSnowpackSeasons()).toEqual([earlier, moved])
      })
    })

    describe('setHidden', () => {
      it('changes only the listed ids and keeps updated_at', async () => {
        const before = '2026-05-06T12:00:00.000Z'
        await storage.saveRoute(buildRoute({ id: 'r1', updated_at: before }))
        await storage.saveRoute(buildRoute({ id: 'r2', updated_at: before }))
        await storage.saveRoute(buildRoute({ id: 'r3', updated_at: before }))

        await storage.setHidden('route', ['r1', 'r3'], true)

        const routes = await storage.getRoutes()
        expect(routes.map((r) => [r.id, r.hidden])).toEqual([['r1', true], ['r2', false], ['r3', true]])
        expect(routes.every((r) => r.updated_at === before)).toBe(true)

        await storage.setHidden('route', ['r1'], false)
        expect((await storage.getRoute('r1'))?.hidden).toBe(false)
        expect((await storage.getRoute('r3'))?.hidden).toBe(true)
      })

      it('works on every entity type and does not cross types', async () => {
        await storage.saveRoute(buildRoute({ id: 'same' }))
        await storage.saveTrack(buildTrack({ id: 'same' }))
        await storage.saveWaypoint(buildWaypoint())
        await storage.savePhoto(buildPhoto(), new Blob(['a']), new Blob(['b']))

        await storage.setHidden('track', ['same'], true)
        await storage.setHidden('waypoint', ['wp-1'], true)
        await storage.setHidden('photo', ['photo-1'], true)

        expect((await storage.getRoute('same'))?.hidden).toBe(false)
        expect((await storage.getTrack('same'))?.hidden).toBe(true)
        expect((await storage.getWaypoint('wp-1'))?.hidden).toBe(true)
        expect((await storage.getPhoto('photo-1'))?.hidden).toBe(true)
      })

      it('ignores unknown ids and accepts an empty list', async () => {
        await storage.saveRoute(buildRoute())
        await storage.setHidden('route', ['route-1', 'missing'], true)
        await storage.setHidden('route', [], false)
        expect(await storage.getRoutes()).toHaveLength(1)
        expect((await storage.getRoute('route-1'))?.hidden).toBe(true)
      })

      it('handles more ids than one SQL parameter chunk', async () => {
        await storage.saveRoute(buildRoute({ id: 'last' }))
        const ids = [...Array.from({ length: 1200 }, (_, i) => `missing-${i}`), 'last']
        await storage.setHidden('route', ids, true)
        expect((await storage.getRoute('last'))?.hidden).toBe(true)
      })
    })

    describe('tags', () => {
      it('saves and reads tags sorted by name', async () => {
        await storage.saveTag(buildTag({ id: 'b', name: 'Mellow' }))
        await storage.saveTag(buildTag({ id: 'a', name: 'Aggressive' }))
        expect((await storage.getTags()).map((t) => t.id)).toEqual(['a', 'b'])
      })

      it('overwrites a tag on save with same id', async () => {
        await storage.saveTag(buildTag({ name: 'Old' }))
        await storage.saveTag(buildTag({ name: 'New' }))
        const all = await storage.getTags()
        expect(all).toHaveLength(1)
        expect(all[0].name).toBe('New')
      })

      it('keeps a tag on its items when the tag is saved again', async () => {
        await storage.saveTag(buildTag({ name: 'Old' }))
        await storage.saveRoute(buildRoute({ tags: ['tag-1'] }))
        await storage.saveTag(buildTag({ name: 'New', color: '#123456' }))
        expect((await storage.getRoute('route-1'))?.tags).toEqual(['tag-1'])
      })

      it('deletes a tag and removes its junction rows', async () => {
        await storage.saveTag(buildTag())
        await storage.saveRoute(buildRoute({ tags: ['tag-1'] }))
        await storage.deleteTag('tag-1')
        expect(await storage.getTags()).toEqual([])
        expect((await storage.getRoute('route-1'))?.tags).toEqual([])
      })

      it('setEntityTags replaces the entity-tag link list', async () => {
        await seedTags(storage, 't1', 't2', 't3')
        await storage.saveRoute(buildRoute({ tags: ['t1', 't2'] }))
        await storage.setEntityTags('route', 'route-1', ['t3'])
        expect((await storage.getRoute('route-1'))?.tags).toEqual(['t3'])
      })
    })

    describe('backup', () => {
      it('exports an empty bundle for a fresh store', async () => {
        const { bundle, photos, thumbs } = await storage.exportAll()
        expect(bundle.bundle_version).toBe(BUNDLE_VERSION)
        expect(bundle.routes).toEqual([])
        expect(bundle.ates_areas).toEqual([])
        expect(bundle.folders).toEqual([])
        expect(bundle.snowpack_notes).toEqual([])
        expect(bundle.snowpack_seasons).toEqual([])
        expect(bundle.entity_tags).toEqual([])
        expect(photos.size).toBe(0)
        expect(thumbs.size).toBe(0)
      })
    })
  })
}

/**
 * importAll behaviour, for the providers that implement ImportableStorage
 * (SQL and in-memory). The browser's HttpStorageProvider has no importAll:
 * bulk restore is a server command (server/cli.ts), never an API route.
 */
export function importContract(name: string, options: ImportContractOptions): void {
  describe(`${name} — ImportableStorage contract`, () => {
    const opened: ImportableStorage[] = []
    let storage: ImportableStorage

    async function open(): Promise<ImportableStorage> {
      const provider = await options.create()
      await provider.init()
      opened.push(provider)
      return provider
    }

    beforeEach(async () => {
      storage = await open()
    })

    afterEach(async () => {
      for (const provider of opened.splice(0)) await provider.close()
      await options.cleanup?.()
    })

    describe('importAll', () => {
      it('imports a pre-folder bundle (no folder_id / hidden keys) Unfiled and visible', async () => {
        const exported = await storage.exportAll()
        const { folder_id: _f, hidden: _h, ...legacyRoute } = buildRoute()
        const { folder_id: _f2, hidden: _h2, ...legacyWaypoint } = buildWaypoint()
        // A ZIP from before migration 5 has neither key; the casts through
        // unknown model that older bundle shape.
        const bundle = {
          ...exported.bundle,
          routes: [legacyRoute as unknown as Route],
          waypoints: [legacyWaypoint as unknown as Waypoint],
        }

        const fresh = await open()
        await fresh.importAll(bundle, exported.photos, exported.thumbs)
        for (const e of [await fresh.getRoute('route-1'), await fresh.getWaypoint('wp-1')]) {
          expect(e?.folder_id).toBeNull()
          expect(e?.hidden).toBe(false)
        }
      })

      it('round-trips routes, tags, and entity_tags through export+import', async () => {
        await storage.saveTag(buildTag())
        await storage.saveRoute(buildRoute({ tags: ['tag-1'] }))
        const exported = await storage.exportAll()

        const fresh = await open()
        await fresh.importAll(exported.bundle, exported.photos, exported.thumbs)

        expect((await fresh.getRoute('route-1'))?.tags).toEqual(['tag-1'])
        expect((await fresh.getTags()).map((t) => t.id)).toEqual(['tag-1'])
      })

      it('round-trips photo metadata and blobs through export+import', async () => {
        const photo = buildPhoto()
        await storage.savePhoto(
          photo,
          new Blob(['full-bytes'], { type: 'image/jpeg' }),
          new Blob(['thumb-bytes'], { type: 'image/jpeg' }),
        )
        const exported = await storage.exportAll()

        const fresh = await open()
        await fresh.importAll(exported.bundle, exported.photos, exported.thumbs)

        expect(await fresh.getPhoto(photo.id)).toEqual(photo)
        expect(await blobText(await fresh.getPhotoBlob(photo.id))).toBe('full-bytes')
        expect(await blobText(await fresh.getPhotoThumb(photo.id))).toBe('thumb-bytes')
      })

      it('round-trips waypoint icon and colour through export+import', async () => {
        const wp = buildWaypoint({ icon: 'local_parking', color: '#EF4444' })
        await storage.saveWaypoint(wp)
        const exported = await storage.exportAll()
        expect(exported.bundle.waypoints[0].icon).toBe('local_parking')

        const fresh = await open()
        await fresh.importAll(exported.bundle, exported.photos, exported.thumbs)
        expect(await fresh.getWaypoint(wp.id)).toEqual(wp)
      })

      it('imports a pre-icon waypoint (no icon key) with icon null', async () => {
        const exported = await storage.exportAll()
        const { icon: _icon, ...legacy } = buildWaypoint()
        // A ZIP from before migration 3 has no `icon` key at all; the cast
        // through unknown models that older bundle shape.
        const bundle = { ...exported.bundle, waypoints: [legacy as unknown as Waypoint] }

        const fresh = await open()
        await fresh.importAll(bundle, exported.photos, exported.thumbs)
        expect((await fresh.getWaypoint('wp-1'))?.icon).toBeNull()
      })

      it('round-trips folders, folder_id and hidden through export+import', async () => {
        const folder = buildFolder({ visible: false, sort_order: 2 })
        await storage.saveFolder(folder)
        const route = buildRoute({ folder_id: folder.id, hidden: true })
        const photo = buildPhoto({ folder_id: folder.id })
        await storage.saveRoute(route)
        await storage.savePhoto(photo, new Blob(['a']), new Blob(['b']))
        const exported = await storage.exportAll()
        expect(exported.bundle.folders).toEqual([folder])

        const fresh = await open()
        await fresh.importAll(exported.bundle, exported.photos, exported.thumbs)
        expect(await fresh.getFolders()).toEqual([folder])
        expect(await fresh.getRoute(route.id)).toEqual(route)
        expect(await fresh.getPhoto(photo.id)).toEqual(photo)
      })

      it('imports an item whose folder is in neither the bundle nor the store as Unfiled', async () => {
        const exported = await storage.exportAll()
        const bundle = {
          ...exported.bundle,
          routes: [buildRoute({ folder_id: 'gone' })],
          waypoints: [buildWaypoint({ folder_id: 'gone' })],
        }
        const fresh = await open()
        await fresh.importAll(bundle, exported.photos, exported.thumbs)
        expect((await fresh.getRoute('route-1'))?.folder_id).toBeNull()
        expect((await fresh.getWaypoint('wp-1'))?.folder_id).toBeNull()
      })

      it('keeps an item filed in a folder that only the store has', async () => {
        await storage.saveFolder(buildFolder())
        const exported = await storage.exportAll()
        const bundle = { ...exported.bundle, folders: [], routes: [buildRoute({ folder_id: 'folder-1' })] }
        await storage.importAll(bundle, exported.photos, exported.thumbs)
        expect((await storage.getRoute('route-1'))?.folder_id).toBe('folder-1')
      })

      it('keeps stored items filed when importAll replaces their folder', async () => {
        await storage.saveFolder(buildFolder({ updated_at: '2026-06-01T00:00:00.000Z' }))
        await storage.saveRoute(buildRoute({ folder_id: 'folder-1' }))
        const exported = await storage.exportAll()
        const bundle = {
          ...exported.bundle,
          folders: [buildFolder({ name: 'Newer', updated_at: '2026-07-01T00:00:00.000Z' })],
          routes: [],
        }
        await storage.importAll(bundle, exported.photos, exported.thumbs)
        expect((await storage.getFolders())[0].name).toBe('Newer')
        expect((await storage.getRoute('route-1'))?.folder_id).toBe('folder-1')
      })

      it('importAll replaces a folder only when the bundle copy is newer', async () => {
        await storage.saveFolder(buildFolder({ name: 'Local', updated_at: '2026-06-01T00:00:00.000Z' }))
        const exported = await storage.exportAll()
        const older = buildFolder({ name: 'Older', updated_at: '2026-05-01T00:00:00.000Z' })
        await storage.importAll({ ...exported.bundle, folders: [older] }, exported.photos, exported.thumbs)
        expect((await storage.getFolders())[0].name).toBe('Local')

        const newer = buildFolder({ name: 'Newer', updated_at: '2026-07-01T00:00:00.000Z' })
        await storage.importAll({ ...exported.bundle, folders: [newer] }, exported.photos, exported.thumbs)
        expect((await storage.getFolders())[0].name).toBe('Newer')
      })

      it('imports a v2 bundle (no folders key) without touching existing folders', async () => {
        await storage.saveFolder(buildFolder())
        const { folders: _folders, ...v2 } = (await storage.exportAll()).bundle
        await storage.importAll({ ...v2, bundle_version: 2 }, new Map(), new Map())
        expect(await storage.getFolders()).toHaveLength(1)
      })

      it('imports a route without control_indices (older bundle) as null', async () => {
        await storage.saveRoute(buildRoute())
        const { bundle } = await storage.exportAll()
        const routes = bundle.routes.map(({ control_indices: _c, ...r }) => r) as unknown as Route[]
        const fresh = await open()
        await fresh.importAll({ ...bundle, routes }, new Map(), new Map())
        expect((await fresh.getRoute('route-1'))?.control_indices).toBeNull()
      })

      it('imports a route without a kind (older bundle) as other', async () => {
        await storage.saveRoute(buildRoute({ kind: 'run' }))
        const { bundle } = await storage.exportAll()
        const routes = bundle.routes.map(({ kind: _k, ...r }) => r) as unknown as Route[]
        const fresh = await open()
        await fresh.importAll({ ...bundle, routes }, new Map(), new Map())
        expect((await fresh.getRoute('route-1'))?.kind).toBe('other')
      })

      it('round-trips ATES areas through export+import', async () => {
        const area = buildAtesArea()
        await storage.saveAtesArea(area)
        const exported = await storage.exportAll()
        expect(exported.bundle.ates_areas).toEqual([area])

        const fresh = await open()
        await fresh.importAll(exported.bundle, exported.photos, exported.thumbs)
        expect(await fresh.getAtesAreas()).toEqual([area])
      })

      it('imports a v1 bundle (no ates_areas key) without touching existing areas', async () => {
        const { ates_areas: _ates, ...v1 } = (await storage.exportAll()).bundle
        const fresh = await open()
        await fresh.saveAtesArea(buildAtesArea())
        await fresh.importAll({ ...v1, bundle_version: 1 }, new Map(), new Map())
        expect(await fresh.getAtesAreas()).toEqual([buildAtesArea()])
      })

      it('importAll replaces an ATES area only when the bundle copy is newer', async () => {
        const fresh = await open()
        await fresh.saveAtesArea(buildAtesArea({ id: 'a', name: 'Local newer', updated_at: '2026-05-06T13:00:00.000Z' }))
        await fresh.saveAtesArea(buildAtesArea({ id: 'b', name: 'Local stale', updated_at: '2026-05-06T12:00:00.000Z' }))
        const exported = await storage.exportAll()
        const bundle = {
          ...exported.bundle,
          ates_areas: [
            buildAtesArea({ id: 'a', name: 'Bundle stale', updated_at: '2026-05-06T12:00:00.000Z' }),
            buildAtesArea({ id: 'b', name: 'Bundle newer', updated_at: '2026-05-06T13:00:00.000Z' }),
          ],
        }
        await fresh.importAll(bundle, new Map(), new Map())
        expect((await fresh.getAtesAreas()).map((a) => a.name)).toEqual(['Bundle newer', 'Local newer'])
      })

      it('round-trips snowpack notes and seasons through export+import', async () => {
        const note = makeNote({
          new_snow_cm: 12,
          wind_speed: 'moderate',
          wind_direction: 'W',
          problems: [{ type: 'storm_slab', aspects: ['N', 'NE'], elevations: ['alp'] }],
          red_flags: ['cracking'],
        })
        const season = makeSeason()
        await storage.saveSnowpackNote(note)
        await storage.saveSnowpackSeason(season)
        const exported = await storage.exportAll()
        expect(exported.bundle.snowpack_notes).toEqual([note])
        expect(exported.bundle.snowpack_seasons).toEqual([season])

        const fresh = await open()
        await fresh.importAll(exported.bundle, exported.photos, exported.thumbs)
        expect(await fresh.getSnowpackNotes()).toEqual([note])
        expect(await fresh.getSnowpackSeasons()).toEqual([season])
      })

      it('imports a v3 bundle (no snowpack keys) without touching the journal', async () => {
        const { snowpack_notes: _n, snowpack_seasons: _s, ...v3 } = (await storage.exportAll()).bundle
        const fresh = await open()
        const note = makeNote()
        await fresh.saveSnowpackNote(note)
        await fresh.importAll({ ...v3, bundle_version: 3 }, new Map(), new Map())
        expect(await fresh.getSnowpackNotes()).toEqual([note])
        expect(await fresh.getSnowpackSeasons()).toEqual([])
      })

      it('importAll replaces snowpack notes and seasons only when the bundle copy is newer', async () => {
        const older = '2027-01-01T00:00:00.000Z'
        const newer = '2027-01-02T00:00:00.000Z'
        const fresh = await open()
        const a = makeNote({ notes: 'Local newer', updated_at: newer })
        const b = makeNote({ date: '2027-01-02', notes: 'Local stale', updated_at: older })
        await fresh.saveSnowpackNote(a)
        await fresh.saveSnowpackNote(b)
        await fresh.saveSnowpackSeason(makeSeason({ season: '2025-26', winter_starts: '2025-12-01', spring_starts: '2026-04-01', updated_at: newer }))
        await fresh.saveSnowpackSeason(makeSeason({ season: '2026-27', spring_starts: '2027-04-01', updated_at: older }))

        const exported = await storage.exportAll()
        await fresh.importAll(
          {
            ...exported.bundle,
            snowpack_notes: [
              { ...a, notes: 'Bundle stale', updated_at: older },
              { ...b, notes: 'Bundle newer', updated_at: newer },
              makeNote({ date: '2027-01-03', notes: 'Bundle only' }),
            ],
            snowpack_seasons: [
              makeSeason({ season: '2025-26', winter_starts: '2025-12-20', spring_starts: '2026-03-01', updated_at: older }),
              makeSeason({ season: '2026-27', spring_starts: '2027-04-20', updated_at: newer }),
            ],
          },
          new Map(),
          new Map(),
        )
        expect((await fresh.getSnowpackNotes()).map((n) => n.notes)).toEqual(['Local newer', 'Bundle newer', 'Bundle only'])
        expect((await fresh.getSnowpackSeasons()).map((s) => [s.season, s.spring_starts])).toEqual([
          ['2025-26', '2026-04-01'],
          ['2026-27', '2027-04-20'],
        ])
      })

      it('importAll is idempotent — running it twice changes nothing', async () => {
        await storage.saveRoute(buildRoute({ name: 'A' }))
        const exported = await storage.exportAll()

        const fresh = await open()
        await fresh.importAll(exported.bundle, exported.photos, exported.thumbs)
        await fresh.importAll(exported.bundle, exported.photos, exported.thumbs)

        const all = await fresh.getRoutes()
        expect(all).toHaveLength(1)
        expect(all[0].name).toBe('A')
      })

      it('importAll updates rows when the bundle is newer', async () => {
        await storage.saveRoute(buildRoute({
          name: 'Bundle version',
          updated_at: '2026-05-06T13:00:00.000Z',
        }))
        const exported = await storage.exportAll()

        const fresh = await open()
        await fresh.saveRoute(buildRoute({
          name: 'Local stale',
          updated_at: '2026-05-06T12:00:00.000Z',
        }))
        await fresh.importAll(exported.bundle, exported.photos, exported.thumbs)

        expect((await fresh.getRoute('route-1'))?.name).toBe('Bundle version')
      })

      it('importAll preserves rows when the local copy is newer', async () => {
        await storage.saveRoute(buildRoute({
          name: 'Bundle stale',
          updated_at: '2026-05-06T12:00:00.000Z',
        }))
        const exported = await storage.exportAll()

        const fresh = await open()
        await fresh.saveRoute(buildRoute({
          name: 'Local newer',
          updated_at: '2026-05-06T13:00:00.000Z',
        }))
        await fresh.importAll(exported.bundle, exported.photos, exported.thumbs)

        expect((await fresh.getRoute('route-1'))?.name).toBe('Local newer')
      })
    })
  })
}
