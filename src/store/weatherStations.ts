import { create } from 'zustand'
import type { WeatherStationsResponse, WxStationSummary } from '../features/weatherStations/types'
import { debug } from '../utils/debug'

// Phase 26: Avalanche Canada's weather stations with their latest readings,
// from the server's summary (GET /api/weather-stations). Public data, held in
// memory only: not part of the library, so not in loadLibrary/resetLibrary.

export type WeatherStationsStatus = 'idle' | 'loading' | 'ready' | 'error'

/** How long a loaded summary is used before WeatherStationsSync asks again. */
export const WEATHER_STATIONS_REFRESH_MS = 15 * 60 * 1000

interface WeatherStationsState {
  stations: WxStationSummary[]
  /** When the server last fetched measurements (epoch ms), or null. */
  measuredAt: number | null
  /** When this browser last loaded the summary (epoch ms), or null. */
  loadedAt: number | null
  status: WeatherStationsStatus
  error: string | null
  /** Loads the summary; a call while one is in flight shares it. */
  load: (fetchFn?: typeof fetch) => Promise<void>
}

let inFlight: Promise<void> | null = null

function isResponse(body: unknown): body is WeatherStationsResponse {
  if (typeof body !== 'object' || body === null) return false
  const { stations, measuredAt } = body as Record<string, unknown>
  return Array.isArray(stations) && (measuredAt === null || typeof measuredAt === 'number')
}

export const useWeatherStationsStore = create<WeatherStationsState>((set) => ({
  stations: [],
  measuredAt: null,
  loadedAt: null,
  status: 'idle',
  error: null,
  load: (fetchFn = (input, init) => fetch(input, init)) => {
    inFlight ??= (async () => {
      set({ status: 'loading', error: null })
      try {
        const res = await fetchFn('/api/weather-stations')
        if (!res.ok) throw new Error(`the server answered ${res.status}`)
        const body: unknown = await res.json()
        if (!isResponse(body)) throw new Error('the server sent something unexpected')
        set({ stations: body.stations, measuredAt: body.measuredAt, loadedAt: Date.now(), status: 'ready' })
      } catch (err) {
        debug('could not load weather stations', err)
        // Keep any stations already on the map; the next tick tries again.
        set({ status: 'error', error: err instanceof Error ? err.message : String(err), loadedAt: Date.now() })
      } finally {
        inFlight = null
      }
    })()
    return inFlight
  },
}))

/** The station with this id, if loaded. */
export function findStation(stations: WxStationSummary[], id: string): WxStationSummary | undefined {
  return stations.find((s) => s.id === id)
}
