import { create } from 'zustand'
import type { ATES, Route, RouteKind, TechnicalDifficulty } from '../types'
import { useRoutesStore } from './routes'
import { useUiStore } from './ui'
import { useMunterStore } from './munter'
import { newId } from '../utils/id'
import { elevationGainLoss, lineDistanceMeters } from '../utils/geo'
import { debug } from '../utils/debug'
import { getDemSampler } from '../map/dem'
import {
  EMPTY_LINE,
  appendControl,
  applyControlElevation,
  applySegmentElevations,
  flatten,
  fromRoute,
  hasPending,
  insertControl,
  moveControl,
  removeControl,
  reverse as reverseLine,
  type DrawLine,
} from '../features/routeDraw/lineModel'

// Drawing a new route or reshaping an existing route's line (Phase 17). The
// map is in placement mode 'route' for the whole session, so entity clicks
// are ignored; this store holds the line, its undo history and the save.

export type DrawSession =
  | { kind: 'new' }
  | { kind: 'edit'; routeId: string }

// Prefix of source_hash on a route drawn in Couloir: never a SHA-256, so it
// never matches an imported file in duplicate detection.
export const DRAWN_HASH_PREFIX = 'drawn:'
const HISTORY_LIMIT = 100

export interface NewRouteFields {
  name: string
  description: string
  color: string
  ates: ATES | null
  technical_difficulty: TechnicalDifficulty | null
  kind: RouteKind
  folder_id: string | null
  tags: string[]
}

interface RouteDrawState {
  session: DrawSession | null
  line: DrawLine
  selected: number | null
  past: DrawLine[]
  future: DrawLine[]
  dirty: boolean
  // Shown while the panel asks whether to throw away unsaved changes.
  confirmingDiscard: boolean
  sampleError: string | null
  saving: boolean
  saveError: string | null

  startNew: () => void
  startEdit: (routeId: string) => void

  append: (lng: number, lat: number) => void
  move: (index: number, lng: number, lat: number) => void
  insert: (segmentIndex: number, lng: number, lat: number) => void
  remove: (index: number) => void
  removeSelected: () => void
  reverse: () => void
  select: (index: number | null) => void
  undo: () => void
  redo: () => void

  // Cancel: ends at once when nothing changed, else asks first.
  requestCancel: () => void
  keepEditing: () => void
  // Ends the session without saving and reopens the edited route, if any.
  discard: () => void
  // Esc: deselect a point first, then cancel.
  escape: () => void

  saveNew: (fields: NewRouteFields) => Promise<Route | null>
  saveEdit: () => Promise<Route | null>
}

// Elevation requests in flight, by control/segment id. Results apply to the
// current line and to the undo history alike (an id is unique to one
// geometry, so applying by id is safe anywhere it appears).
const inFlight = new Map<string, Promise<void>>()

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

export const useRouteDrawStore = create<RouteDrawState>((set, get) => {
  const applyEverywhere = (fn: (l: DrawLine) => DrawLine) =>
    set((s) => ({ line: fn(s.line), past: s.past.map(fn), future: s.future.map(fn) }))

  // Asks the DEM for every pending control and segment not already asked
  // for. A failure resolves the item with no elevation (it is interpolated)
  // and shows a warning, so a save never waits on a dead request.
  const requestElevations = () => {
    const sampler = getDemSampler()
    const { line } = get()
    const track = (key: string, work: Promise<void>) => {
      const p = work
        .catch((err: unknown) => {
          debug('route draw: elevation sample failed', err)
          set({ sampleError: `Couldn't read terrain elevations (${errorMessage(err)}). Elevations are estimated.` })
        })
        .finally(() => inFlight.delete(key))
      inFlight.set(key, p)
    }
    for (const c of line.controls) {
      const key = `c${c.id}`
      if (!c.pending || inFlight.has(key)) continue
      track(
        key,
        sampler
          .sample([[c.lng, c.lat]])
          .then(([ele]) => applyEverywhere((l) => applyControlElevation(l, c.id, ele)))
          .catch((err: unknown) => {
            applyEverywhere((l) => applyControlElevation(l, c.id, null))
            throw err
          }),
      )
    }
    for (const seg of line.segments) {
      const key = `s${seg.id}`
      if (!seg.pending || inFlight.has(key)) continue
      const nulls = seg.points.map(() => null)
      track(
        key,
        sampler
          .sample(seg.points.map(([lng, lat]) => [lng, lat] as const))
          .then((eles) => applyEverywhere((l) => applySegmentElevations(l, seg.id, eles)))
          .catch((err: unknown) => {
            applyEverywhere((l) => applySegmentElevations(l, seg.id, nulls))
            throw err
          }),
      )
    }
  }

  // Replaces the line with an edit, recording the old one for undo.
  const edit = (next: DrawLine, selected: number | null = null) => {
    const { line, past } = get()
    if (next === line) return
    set({
      line: next,
      past: [...past, line].slice(-HISTORY_LIMIT),
      future: [],
      selected,
      dirty: true,
      confirmingDiscard: false,
    })
    requestElevations()
  }

  const begin = (session: DrawSession, line: DrawLine) => {
    useMunterStore.getState().close()
    useUiStore.getState().startRouteDrawing()
    set({
      session,
      line,
      selected: null,
      past: [],
      future: [],
      dirty: false,
      confirmingDiscard: false,
      sampleError: null,
      saving: false,
      saveError: null,
    })
  }

  const end = () => {
    set({ session: null, line: EMPTY_LINE, selected: null, past: [], future: [], dirty: false, confirmingDiscard: false })
    if (useUiStore.getState().placement.mode === 'route') useUiStore.getState().cancelPlacement()
  }

  const waitForElevations = async () => {
    // New requests can start while waiting (none should, but loop to be safe).
    while (inFlight.size > 0) await Promise.allSettled([...inFlight.values()])
  }

  const built = () => {
    const { geojson, controlIndices } = flatten(get().line)
    const { gain, loss } = elevationGainLoss(geojson)
    return {
      geojson,
      control_indices: controlIndices,
      distance_m: lineDistanceMeters(geojson),
      elevation_gain_m: gain,
      elevation_loss_m: loss,
    }
  }

  const save = async (write: () => Promise<Route>): Promise<Route | null> => {
    if (get().line.controls.length < 2 || get().saving) return null
    set({ saving: true, saveError: null })
    try {
      await waitForElevations()
      if (hasPending(get().line)) requestElevations()
      await waitForElevations()
      const route = await write()
      end()
      set({ saving: false })
      useUiStore.getState().openEntity('route', route.id)
      return route
    } catch (err) {
      debug('route draw: save failed', err)
      set({ saving: false, saveError: `Couldn't save the route: ${errorMessage(err)}` })
      return null
    }
  }

  return {
    session: null,
    line: EMPTY_LINE,
    selected: null,
    past: [],
    future: [],
    dirty: false,
    confirmingDiscard: false,
    sampleError: null,
    saving: false,
    saveError: null,

    startNew: () => {
      useUiStore.getState().closePanel()
      begin({ kind: 'new' }, EMPTY_LINE)
    },

    startEdit: (routeId) => {
      const route = useRoutesStore.getState().routes.find((r) => r.id === routeId)
      if (!route) return
      useUiStore.getState().closePanel()
      begin({ kind: 'edit', routeId }, fromRoute(route))
    },

    append: (lng, lat) => edit(appendControl(get().line, lng, lat)),
    move: (index, lng, lat) => edit(moveControl(get().line, index, lng, lat), index),
    insert: (segmentIndex, lng, lat) => edit(insertControl(get().line, segmentIndex, lng, lat), segmentIndex + 1),
    remove: (index) => edit(removeControl(get().line, index)),
    removeSelected: () => {
      const { selected } = get()
      if (selected !== null) get().remove(selected)
    },
    reverse: () => {
      if (get().line.controls.length < 2) return
      edit(reverseLine(get().line))
    },
    select: (index) => set({ selected: index }),

    undo: () => {
      const { past, line, future } = get()
      const prev = past[past.length - 1]
      if (!prev) return
      set({ line: prev, past: past.slice(0, -1), future: [line, ...future], selected: null, dirty: true })
      requestElevations()
    },
    redo: () => {
      const { past, line, future } = get()
      const next = future[0]
      if (!next) return
      set({ line: next, past: [...past, line], future: future.slice(1), selected: null, dirty: true })
      requestElevations()
    },

    requestCancel: () => {
      if (get().dirty) set({ confirmingDiscard: true })
      else get().discard()
    },
    keepEditing: () => set({ confirmingDiscard: false }),
    discard: () => {
      const session = get().session
      end()
      if (session?.kind === 'edit') useUiStore.getState().openEntity('route', session.routeId)
    },
    escape: () => {
      if (get().selected !== null) set({ selected: null })
      else if (get().confirmingDiscard) set({ confirmingDiscard: false })
      else get().requestCancel()
    },

    saveNew: (fields) =>
      save(() =>
        useRoutesStore.getState().add({
          user_id: 'local',
          name: fields.name,
          description: fields.description,
          source_hash: `${DRAWN_HASH_PREFIX}${newId()}`,
          source_filename: null,
          color: fields.color,
          ates: fields.ates,
          technical_difficulty: fields.technical_difficulty,
          kind: fields.kind,
          folder_id: fields.folder_id,
          hidden: false,
          tags: fields.tags,
          ...built(),
        }),
      ),

    saveEdit: () => {
      const session = get().session
      if (session?.kind !== 'edit') return Promise.resolve(null)
      return save(() => useRoutesStore.getState().update(session.routeId, built()))
    },
  }
})

// Anything else that ends placement mode (a search result opening an entity,
// say) ends the session too, so the panel and map handles don't linger.
useUiStore.subscribe((s) => {
  if (s.placement.mode !== 'route' && useRouteDrawStore.getState().session !== null) {
    useRouteDrawStore.setState({
      session: null, line: EMPTY_LINE, selected: null, past: [], future: [], dirty: false, confirmingDiscard: false,
    })
  }
})

export function isDrawnRoute(route: Pick<Route, 'source_hash'>): boolean {
  return route.source_hash.startsWith(DRAWN_HASH_PREFIX)
}
