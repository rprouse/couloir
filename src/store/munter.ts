import { create } from 'zustand'
import type { ParsedGpx } from '../utils/gpx'
import { newId } from '../utils/id'
import {
  DEFAULT_TRAVEL,
  GRADES,
  SPLIT_THRESHOLD_DEFAULT_M,
  SPLIT_THRESHOLD_MAX_M,
  SPLIT_THRESHOLD_MIN_M,
  TRAVEL_MODES,
  type Grade,
  type TravelMode,
} from '../features/munter/munter'

const MANUAL_LEGS_KEY = 'couloir_munter_legs'
const BREAKS_KEY = 'couloir_munter_breaks'
const START_KEY = 'couloir_munter_start'
const THRESHOLD_KEY = 'couloir_munter_threshold'

const DEFAULT_START = '07:30'

// A leg typed in by hand. Distance and elevation are the raw input strings so
// a half-typed number ("1.") survives a re-render.
export interface ManualLeg {
  id: string
  grade: Grade
  travel: TravelMode
  distanceKm: string
  elevationM: string
}

// What the calculator is working on. A loaded file keeps the File so it can
// be added to the library with the normal import.
export type MunterSource =
  | { kind: 'manual' }
  | { kind: 'route'; id: string }
  | { kind: 'track'; id: string }
  | { kind: 'file'; file: File; parsed: ParsedGpx; added: boolean }

/** The user's changes to one computed leg of a line. */
export interface LegEdit {
  grade?: Grade
  travel?: TravelMode
}

interface MunterState {
  open: boolean
  source: MunterSource
  manualLegs: ManualLeg[]
  /** Edits to the legs of the current line, by leg index. Reset when the line or threshold changes. */
  legEdits: Record<number, LegEdit>
  breaksMin: number
  startTime: string
  thresholdM: number
  /** Leg under the pointer, highlighted on the map. */
  hoveredLeg: number | null

  openManual: () => void
  openLine: (kind: 'route' | 'track', id: string) => void
  openFile: (file: File, parsed: ParsedGpx) => void
  markFileAdded: () => void
  close: () => void

  addManualLeg: (grade: Grade) => void
  updateManualLeg: (id: string, patch: Partial<Omit<ManualLeg, 'id'>>) => void
  removeManualLeg: (id: string) => void

  setLegEdit: (index: number, patch: LegEdit) => void
  setBreaksMin: (minutes: number) => void
  setStartTime: (time: string) => void
  setThresholdM: (meters: number) => void
  setHoveredLeg: (index: number | null) => void
  hydrateFromStorage: () => void
}

function defaultManualLegs(): ManualLeg[] {
  return [
    { id: newId(), grade: 'up', travel: DEFAULT_TRAVEL, distanceKm: '', elevationM: '' },
    { id: newId(), grade: 'down', travel: DEFAULT_TRAVEL, distanceKm: '', elevationM: '' },
  ]
}

export const clampThreshold = (n: number) =>
  Math.round(Math.max(SPLIT_THRESHOLD_MIN_M, Math.min(SPLIT_THRESHOLD_MAX_M, n)))

// localStorage can throw (quota, disabled storage); the calculator still works
// without it, it just forgets.
function save(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Not persisted this time.
  }
}

function isManualLeg(v: unknown): v is ManualLeg {
  if (typeof v !== 'object' || v === null) return false
  const o = v as Record<string, unknown>
  return (
    typeof o.id === 'string' &&
    GRADES.includes(o.grade as Grade) &&
    TRAVEL_MODES.includes(o.travel as TravelMode) &&
    typeof o.distanceKm === 'string' &&
    typeof o.elevationM === 'string'
  )
}

export const useMunterStore = create<MunterState>((set, get) => {
  const saveManual = (legs: ManualLeg[]) => {
    save(MANUAL_LEGS_KEY, JSON.stringify(legs))
    set({ manualLegs: legs })
  }

  return {
    open: false,
    source: { kind: 'manual' },
    manualLegs: defaultManualLegs(),
    legEdits: {},
    breaksMin: 0,
    startTime: DEFAULT_START,
    thresholdM: SPLIT_THRESHOLD_DEFAULT_M,
    hoveredLeg: null,

    openManual: () => set({ open: true, source: { kind: 'manual' }, legEdits: {}, hoveredLeg: null }),
    openLine: (kind, id) => set({ open: true, source: { kind, id }, legEdits: {}, hoveredLeg: null }),
    openFile: (file, parsed) =>
      set({ open: true, source: { kind: 'file', file, parsed, added: false }, legEdits: {}, hoveredLeg: null }),
    markFileAdded: () => {
      const cur = get().source
      if (cur.kind === 'file') set({ source: { ...cur, added: true } })
    },
    close: () => set({ open: false, hoveredLeg: null }),

    addManualLeg: (grade) =>
      saveManual([
        ...get().manualLegs,
        { id: newId(), grade, travel: DEFAULT_TRAVEL, distanceKm: '', elevationM: '' },
      ]),
    updateManualLeg: (id, patch) =>
      saveManual(get().manualLegs.map((leg) => (leg.id === id ? { ...leg, ...patch } : leg))),
    removeManualLeg: (id) => saveManual(get().manualLegs.filter((leg) => leg.id !== id)),

    setLegEdit: (index, patch) =>
      set((s) => ({ legEdits: { ...s.legEdits, [index]: { ...s.legEdits[index], ...patch } } })),
    setBreaksMin: (minutes) => {
      const next = Number.isFinite(minutes) ? Math.max(0, minutes) : 0
      save(BREAKS_KEY, String(next))
      set({ breaksMin: next })
    },
    setStartTime: (time) => {
      save(START_KEY, time)
      set({ startTime: time })
    },
    setThresholdM: (meters) => {
      if (!Number.isFinite(meters)) return
      const next = clampThreshold(meters)
      save(THRESHOLD_KEY, String(next))
      // The legs change, so earlier per-leg edits no longer line up.
      set({ thresholdM: next, legEdits: {} })
    },
    setHoveredLeg: (index) => set({ hoveredLeg: index }),

    hydrateFromStorage: () => {
      try {
        const rawLegs = localStorage.getItem(MANUAL_LEGS_KEY)
        if (rawLegs !== null) {
          try {
            const parsed: unknown = JSON.parse(rawLegs)
            if (Array.isArray(parsed) && parsed.every(isManualLeg)) set({ manualLegs: parsed })
          } catch {
            // Corrupt legs: keep the default two.
          }
        }
        const rawBreaks = localStorage.getItem(BREAKS_KEY)
        if (rawBreaks !== null) {
          const n = Number(rawBreaks)
          if (Number.isFinite(n) && n >= 0) set({ breaksMin: n })
        }
        const rawStart = localStorage.getItem(START_KEY)
        if (rawStart !== null) set({ startTime: rawStart })
        const rawThreshold = localStorage.getItem(THRESHOLD_KEY)
        if (rawThreshold !== null) {
          const n = Number(rawThreshold)
          if (Number.isFinite(n)) set({ thresholdM: clampThreshold(n) })
        }
      } catch {
        // Unreadable or corrupt storage: keep the defaults.
      }
    },
  }
})
