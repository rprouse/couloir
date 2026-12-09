import { create } from 'zustand'
import { DEFAULT_TREELINE_BAND, validTreelineBand, type TreelineBand } from '../features/aspectSummary/aspectSummary'
import { debug } from '../utils/debug'
import type { StationMetric } from '../features/weatherStations/types'

const STORAGE_KEY = 'couloir_maptiler_key'
const TREELINE_KEY = 'couloir_treeline_band'
const WEATHER_STATIONS_KEY = 'couloir_weather_stations'

/** Phase 26: Avalanche Canada's weather stations on the map, and which number they show. */
export interface WeatherStationSettings {
  enabled: boolean
  metric: StationMetric
}

export const DEFAULT_WEATHER_STATION_SETTINGS: WeatherStationSettings = { enabled: true, metric: 'snow24' }

export type MaptilerKeySource = 'local' | 'server'

interface SettingsState {
  /** The key in effect: this browser's own key if set, else the server's. */
  maptilerKey: string | null
  maptilerKeySource: MaptilerKeySource | null
  /** The server's MAPTILER_KEY. Held in memory only, so a change on the server takes effect on reload. */
  serverMaptilerKey: string | null
  /** Saves this browser's own key; null or '' clears it and falls back to the server's. */
  setMaptilerKey: (key: string | null) => void
  hydrateFromStorage: () => void
  /** Fetch the server's key from /api/config. Failure leaves the server key unset. */
  loadServerKey: (fetchFn?: typeof fetch) => Promise<void>
  /** Treeline elevations for the aspect/elevation summary (Phase 20). */
  treelineBand: TreelineBand
  /** Saves the band; an invalid band (not whole metres, low ≥ high) is ignored and returns false. */
  setTreelineBand: (band: TreelineBand) => boolean
  weatherStations: WeatherStationSettings
  setWeatherStations: (patch: Partial<WeatherStationSettings>) => void
}

function readWeatherStations(): WeatherStationSettings {
  try {
    const stored = localStorage.getItem(WEATHER_STATIONS_KEY)
    const parsed: unknown = stored ? JSON.parse(stored) : null
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_WEATHER_STATION_SETTINGS
    const { enabled, metric } = parsed as Record<string, unknown>
    return {
      enabled: typeof enabled === 'boolean' ? enabled : DEFAULT_WEATHER_STATION_SETTINGS.enabled,
      metric: metric === 'temp' || metric === 'snow24' ? metric : DEFAULT_WEATHER_STATION_SETTINGS.metric,
    }
  } catch {
    return DEFAULT_WEATHER_STATION_SETTINGS
  }
}

function readTreelineBand(): TreelineBand {
  try {
    const stored = localStorage.getItem(TREELINE_KEY)
    const parsed: unknown = stored ? JSON.parse(stored) : null
    return validTreelineBand(parsed) ? { lowM: parsed.lowM, highM: parsed.highM } : DEFAULT_TREELINE_BAND
  } catch {
    return DEFAULT_TREELINE_BAND
  }
}

function readLocalKey(): string | null {
  const stored = localStorage.getItem(STORAGE_KEY)
  return stored && stored.length > 0 ? stored : null
}

function effective(local: string | null, server: string | null): Pick<SettingsState, 'maptilerKey' | 'maptilerKeySource'> {
  if (local) return { maptilerKey: local, maptilerKeySource: 'local' }
  if (server) return { maptilerKey: server, maptilerKeySource: 'server' }
  return { maptilerKey: null, maptilerKeySource: null }
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  maptilerKey: null,
  maptilerKeySource: null,
  serverMaptilerKey: null,
  setMaptilerKey: (key) => {
    if (key === null || key === '') {
      localStorage.removeItem(STORAGE_KEY)
      set(effective(null, get().serverMaptilerKey))
    } else {
      localStorage.setItem(STORAGE_KEY, key)
      set(effective(key, get().serverMaptilerKey))
    }
  },
  hydrateFromStorage: () => {
    set(effective(readLocalKey(), get().serverMaptilerKey))
  },
  loadServerKey: async (fetchFn = (input, init) => fetch(input, init)) => {
    let serverKey: string | null = null
    try {
      const res = await fetchFn('/api/config')
      if (res.ok) {
        const body = (await res.json()) as { maptilerKey?: unknown }
        if (typeof body.maptilerKey === 'string' && body.maptilerKey.length > 0) serverKey = body.maptilerKey
      }
    } catch {
      // No server key: the welcome screen asks for one, as before.
    }
    set({ serverMaptilerKey: serverKey, ...effective(readLocalKey(), serverKey) })
  },
  treelineBand: readTreelineBand(),
  setTreelineBand: (band) => {
    if (!validTreelineBand(band)) return false
    const next = { lowM: band.lowM, highM: band.highM }
    set({ treelineBand: next })
    try {
      localStorage.setItem(TREELINE_KEY, JSON.stringify(next))
    } catch (err) {
      debug('could not save the treeline band', err)
    }
    return true
  },
  weatherStations: readWeatherStations(),
  setWeatherStations: (patch) => {
    const next = { ...get().weatherStations, ...patch }
    set({ weatherStations: next })
    try {
      localStorage.setItem(WEATHER_STATIONS_KEY, JSON.stringify(next))
    } catch (err) {
      debug('could not save the weather station settings', err)
    }
  },
}))
