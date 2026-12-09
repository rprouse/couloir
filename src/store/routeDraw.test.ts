import { useRouteDrawStore, DRAWN_HASH_PREFIX, isDrawnRoute, type NewRouteFields } from './routeDraw'
import { useRoutesStore } from './routes'
import { useUiStore } from './ui'
import { useMunterStore } from './munter'
import { InMemoryStorageProvider } from '../storage/memory'
import { setStorage, clearStorage, getStorage } from '../storage/provider'
import { setDemSampler } from '../map/dem'
import type { DemSampler } from '../map/dem/demSampler'
import type { Route } from '../types'
import { flatten } from '../features/routeDraw/lineModel'

const LNG = -116
const lat = (m: number) => 49.5 + m / 111_195

// Elevation = 1000 + metres north of 49.5°, so samples are predictable.
function fakeSampler(): DemSampler & { calls: number; fail: boolean; hold: boolean; release: () => void } {
  let waiting: (() => void)[] = []
  const s = {
    calls: 0,
    fail: false,
    hold: false,
    release: () => {
      const w = waiting
      waiting = []
      w.forEach((f) => f())
    },
    sample: vi.fn(async (points: readonly (readonly [number, number])[]) => {
      s.calls++
      if (s.hold) await new Promise<void>((r) => waiting.push(r))
      if (s.fail) throw new Error('offline')
      return points.map(([, la]) => 1000 + (la - 49.5) * 111_195)
    }),
  }
  return s
}

const flush = () => new Promise((r) => setTimeout(r, 0))

const FIELDS: NewRouteFields = {
  name: 'Drawn',
  description: 'd',
  color: '#123456',
  ates: 'simple',
  technical_difficulty: null,
  kind: 'other',
  folder_id: null,
  tags: [],
}

function importedRoute(): Route {
  const coordinates = Array.from({ length: 30 }, (_, i) =>
    [LNG + (i % 10 === 0 ? 0.002 : 0), lat(i * 30), 1500 + i] as [number, number, number])
  return {
    id: 'imp', user_id: 'local', name: 'Imported', description: '',
    geojson: { type: 'LineString', coordinates },
    source_hash: 'abc123', source_filename: 'x.gpx', color: '#000000',
    ates: null, technical_difficulty: null, kind: 'other', control_indices: null,
    distance_m: 0, elevation_gain_m: 0, elevation_loss_m: 0,
    folder_id: null, hidden: false, tags: [],
    created_at: '2026-01-01T00:00:00.000Z', updated_at: '2026-01-01T00:00:00.000Z',
  }
}

let sampler: ReturnType<typeof fakeSampler>

beforeEach(async () => {
  const storage = new InMemoryStorageProvider()
  await storage.init()
  setStorage(storage)
  sampler = fakeSampler()
  setDemSampler(sampler)
  useRoutesStore.setState({ routes: [], loading: false, error: null })
  useUiStore.setState({ panel: { mode: 'idle' }, placement: { mode: 'idle' } })
  useRouteDrawStore.getState().discard()
})

afterEach(() => {
  clearStorage()
  setDemSampler(null)
})

const draw = () => useRouteDrawStore.getState()

describe('route draw store', () => {
  it('starting a new route enters route placement and closes panels', () => {
    useUiStore.setState({ panel: { mode: 'view', entityType: 'track', entityId: 't' } })
    useMunterStore.setState({ open: true })
    draw().startNew()
    expect(draw().session).toEqual({ kind: 'new' })
    expect(useUiStore.getState().placement.mode).toBe('route')
    expect(useUiStore.getState().panel.mode).toBe('idle')
    expect(useMunterStore.getState().open).toBe(false)
  })

  it('saves a new route with its geometry, control points, stats and a drawn hash', async () => {
    draw().startNew()
    draw().append(LNG, lat(0))
    draw().append(LNG, lat(100))
    draw().append(LNG, lat(300))
    const route = await draw().saveNew({ ...FIELDS, folder_id: null })
    expect(route).not.toBeNull()
    const saved = (await getStorage().getRoute(route!.id))!
    expect(saved.name).toBe('Drawn')
    expect(saved.source_hash.startsWith(DRAWN_HASH_PREFIX)).toBe(true)
    expect(isDrawnRoute(saved)).toBe(true)
    expect(saved.source_filename).toBeNull()
    const coords = saved.geojson.coordinates
    expect(saved.control_indices![0]).toBe(0)
    expect(saved.control_indices![2]).toBe(coords.length - 1)
    expect(coords.length).toBeGreaterThan(10) // filled in every ~20 m
    expect(coords[coords.length - 1][2]).toBeCloseTo(1300, 0)
    expect(saved.distance_m).toBeCloseTo(300, -1)
    expect(saved.elevation_gain_m).toBeCloseTo(300, 0)
    expect(saved.elevation_loss_m).toBeCloseTo(0, 5)
    // Session over, the new route open.
    expect(draw().session).toBeNull()
    expect(useUiStore.getState().placement.mode).toBe('idle')
    expect(useUiStore.getState().panel).toEqual({ mode: 'view', entityType: 'route', entityId: route!.id })
  })

  it('refuses to save fewer than two points', async () => {
    draw().startNew()
    draw().append(LNG, lat(0))
    expect(await draw().saveNew(FIELDS)).toBeNull()
    expect(useRoutesStore.getState().routes).toEqual([])
  })

  it('save waits for elevations still in flight', async () => {
    sampler.hold = true
    draw().startNew()
    draw().append(LNG, lat(0))
    draw().append(LNG, lat(200))
    const saving = draw().saveNew(FIELDS)
    await flush()
    expect(useRoutesStore.getState().routes).toEqual([])
    sampler.hold = false
    sampler.release()
    const route = await saving
    expect(route!.geojson.coordinates[route!.geojson.coordinates.length - 1][2]).toBeCloseTo(1200, 0)
  })

  it('a failed sample estimates elevations and warns, without blocking the save', async () => {
    sampler.fail = true
    draw().startNew()
    draw().append(LNG, lat(0))
    draw().append(LNG, lat(200))
    const route = await draw().saveNew(FIELDS)
    expect(route).not.toBeNull()
    expect(draw().sampleError).toMatch(/offline/)
  })

  it('editing an imported route keeps untouched points and its source hash', async () => {
    const original = importedRoute()
    await useRoutesStore.getState().insert(original)
    draw().startEdit('imp')
    expect(draw().session).toEqual({ kind: 'edit', routeId: 'imp' })
    const before = flatten(draw().line)
    const last = draw().line.controls.length - 1
    draw().move(last, LNG + 0.01, lat(900))
    const saved = (await draw().saveEdit())!
    const keep = before.controlIndices[last - 1]
    expect(saved.geojson.coordinates.slice(0, keep + 1)).toEqual(original.geojson.coordinates.slice(0, keep + 1))
    expect(saved.source_hash).toBe('abc123')
    expect(saved.control_indices).not.toBeNull()
    expect(saved.name).toBe('Imported')
    expect(useUiStore.getState().panel).toEqual({ mode: 'view', entityType: 'route', entityId: 'imp' })
  })

  it('undo and redo step through edits', () => {
    draw().startNew()
    draw().append(LNG, lat(0))
    draw().append(LNG, lat(100))
    draw().undo()
    expect(draw().line.controls).toHaveLength(1)
    draw().redo()
    expect(draw().line.controls).toHaveLength(2)
    draw().undo()
    draw().append(LNG, lat(50))
    expect(draw().future).toEqual([])
  })

  it('elevations that arrive after an undo still land in the history', async () => {
    sampler.hold = true
    draw().startNew()
    draw().append(LNG, lat(0))
    draw().append(LNG, lat(100))
    draw().undo()
    sampler.hold = false
    sampler.release()
    await flush()
    draw().redo()
    expect(draw().line.segments[0].pending).toBe(false)
  })

  it('selects, moves keep the selection, and removes the selected point', () => {
    draw().startNew()
    draw().append(LNG, lat(0))
    draw().append(LNG, lat(100))
    draw().append(LNG, lat(200))
    draw().select(1)
    draw().move(1, LNG + 0.001, lat(100))
    expect(draw().selected).toBe(1)
    draw().removeSelected()
    expect(draw().line.controls).toHaveLength(2)
    expect(draw().selected).toBeNull()
  })

  it('cancel ends at once without changes, asks first with them', () => {
    draw().startNew()
    draw().requestCancel()
    expect(draw().session).toBeNull()

    draw().startNew()
    draw().append(LNG, lat(0))
    draw().requestCancel()
    expect(draw().confirmingDiscard).toBe(true)
    expect(draw().session).not.toBeNull()
    draw().keepEditing()
    expect(draw().confirmingDiscard).toBe(false)
    draw().requestCancel()
    draw().discard()
    expect(draw().session).toBeNull()
    expect(useUiStore.getState().placement.mode).toBe('idle')
  })

  it('discarding an edit reopens the route', async () => {
    await useRoutesStore.getState().insert(importedRoute())
    draw().startEdit('imp')
    draw().discard()
    expect(useUiStore.getState().panel).toEqual({ mode: 'view', entityType: 'route', entityId: 'imp' })
  })

  it('escape deselects first, then cancels', () => {
    draw().startNew()
    draw().append(LNG, lat(0))
    draw().select(0)
    draw().escape()
    expect(draw().selected).toBeNull()
    draw().escape()
    expect(draw().confirmingDiscard).toBe(true)
    draw().escape()
    expect(draw().confirmingDiscard).toBe(false)
    expect(draw().session).not.toBeNull()
  })

  it('ends the session when something else ends placement', () => {
    draw().startNew()
    draw().append(LNG, lat(0))
    useUiStore.getState().openEntity('track', 't1')
    expect(draw().session).toBeNull()
  })
})
