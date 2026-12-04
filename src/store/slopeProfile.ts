import { create } from 'zustand'
import type { LineStringZ } from '../types'
import { getDemSampler } from '../map/dem'
import { sampleSlopeProfile, type SlopeSample } from '../features/slopeProfile/slopeProfile'
import { debug } from '../utils/debug'

// Phase 18: terrain slope along the route or track open in the detail panel,
// shared by the profile (detail panel) and the coloured line (map layer).

const COLOR_LINE_KEY = 'couloir_slope_color_line'

export type SlopeProfileStatus = 'idle' | 'loading' | 'ready' | 'error'

interface SlopeProfileState {
  entityId: string | null
  // The geometry the samples were taken from; a new object means a new line.
  geojson: LineStringZ | null
  status: SlopeProfileStatus
  samples: SlopeSample[]
  error: string | null
  // Draw the open line in slope-band colours on the map (persisted; off by default).
  colorLine: boolean
  load: (entityId: string, geojson: LineStringZ) => Promise<void>
  clear: () => void
  setColorLine: (enabled: boolean) => void
}

function readColorLine(): boolean {
  try {
    return localStorage.getItem(COLOR_LINE_KEY) === 'true'
  } catch {
    return false
  }
}

let controller: AbortController | null = null

export const useSlopeProfileStore = create<SlopeProfileState>((set, get) => ({
  entityId: null,
  geojson: null,
  status: 'idle',
  samples: [],
  error: null,
  colorLine: readColorLine(),

  load: async (entityId, geojson) => {
    const current = get()
    if (current.entityId === entityId && current.geojson === geojson && current.status !== 'error') return
    controller?.abort()
    const mine = new AbortController()
    controller = mine
    set({ entityId, geojson, status: 'loading', samples: [], error: null })
    try {
      const samples = await sampleSlopeProfile(geojson, getDemSampler(), mine.signal)
      if (controller !== mine) return
      set({ status: 'ready', samples })
    } catch (err) {
      if (controller !== mine || (err instanceof Error && err.name === 'AbortError')) return
      debug('slope profile failed', err)
      set({ status: 'error', error: err instanceof Error ? err.message : String(err) })
    }
  },

  clear: () => {
    controller?.abort()
    controller = null
    set({ entityId: null, geojson: null, status: 'idle', samples: [], error: null })
  },

  setColorLine: (enabled) => {
    set({ colorLine: enabled })
    try {
      localStorage.setItem(COLOR_LINE_KEY, String(enabled))
    } catch (err) {
      debug('could not save the slope line setting', err)
    }
  },
}))
