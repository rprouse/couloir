import { create } from 'zustand'
import { summariseHours } from '../features/weatherStations/parse'
import { fetchStationHours, fetchStations, STATION_HOURS_TTL_MS } from '../features/weatherStations/weatherProd'
import type { WxLatest, WxStation } from '../features/weatherStations/types'
import { debug } from '../utils/debug'

// Phase 26: Avalanche Canada's weather stations and the latest readings of the
// ones that have been in view, from weather.prod.avalanche.ca. Public data,
// held in memory (the list also in localStorage): not part of the library, so
// not in loadLibrary/resetLibrary.

export type WeatherStationsStatus = 'idle' | 'loading' | 'ready' | 'error'

/** Station readings fetched at once; the rest wait their turn. */
const LATEST_CONCURRENCY = 6

/** A failed fetch is tried again after this, rather than the full 30 minutes. */
export const LATEST_RETRY_MS = 5 * 60_000

interface WeatherStationsState {
  stations: WxStation[]
  status: WeatherStationsStatus
  error: string | null
  /** Station id → its latest readings (null: it sent none). Only stations that have been in view. */
  latest: Record<string, WxLatest | null>
  /**
   * Station id → when its readings were last fetched (epoch ms). After a
   * failure it's set so the station is tried again LATEST_RETRY_MS later.
   */
  latestAt: Record<string, number>
  /** Loads the station list once; a call while it's loading or loaded does nothing. */
  loadStations: (fetchFn?: typeof fetch) => Promise<void>
  /** Fetches the latest readings of these stations, skipping ones fetched in the last 30 minutes. */
  loadLatest: (ids: string[], fetchFn?: typeof fetch, now?: number) => Promise<void>
}

let stationsLoad: Promise<void> | null = null
const latestInFlight = new Set<string>()

export const useWeatherStationsStore = create<WeatherStationsState>((set, get) => ({
  stations: [],
  status: 'idle',
  error: null,
  latest: {},
  latestAt: {},
  loadStations: (fetchFn) => {
    if (get().status === 'ready') return Promise.resolve()
    stationsLoad ??= (async () => {
      set({ status: 'loading', error: null })
      try {
        set({ stations: await fetchStations(fetchFn), status: 'ready' })
      } catch (err) {
        debug('could not load weather stations', err)
        set({ status: 'error', error: err instanceof Error ? err.message : String(err) })
      } finally {
        stationsLoad = null
      }
    })()
    return stationsLoad
  },
  loadLatest: async (ids, fetchFn, now = Date.now()) => {
    const { latestAt } = get()
    const queue = ids.filter((id) => {
      const at = latestAt[id]
      return !latestInFlight.has(id) && (at === undefined || now - at >= STATION_HOURS_TTL_MS)
    })
    for (const id of queue) latestInFlight.add(id)
    const worker = async () => {
      for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
        try {
          const latest = summariseHours(await fetchStationHours(id, 'day', fetchFn, now), now)
          set((s) => ({ latest: { ...s.latest, [id]: latest }, latestAt: { ...s.latestAt, [id]: now } }))
        } catch (err) {
          debug('could not load weather station readings', id, err)
          // Keep the last good readings (a blip shouldn't blank the pill) and
          // try again sooner than a successful fetch would.
          set((s) => ({
            latest: id in s.latest ? s.latest : { ...s.latest, [id]: null },
            latestAt: { ...s.latestAt, [id]: now - STATION_HOURS_TTL_MS + LATEST_RETRY_MS },
          }))
        } finally {
          latestInFlight.delete(id)
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(LATEST_CONCURRENCY, queue.length) }, worker))
  },
}))

/** The station with this id, if loaded. */
export function findStation(stations: WxStation[], id: string): WxStation | undefined {
  return stations.find((s) => s.id === id)
}
