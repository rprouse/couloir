import { create } from 'zustand'
import type { LineStringZ } from '../types'
import { conditionsPoints, type ConditionsPoint, type RouteConditionsPoints } from '../features/conditions/routePoints'
import { fetchWeatherForecast, type WeatherForecast } from '../features/conditions/weatherForecast'
import { fetchAvalancheForecast, type AvalancheForecast } from '../features/conditions/avalancheForecast'
import { cacheGet, cacheSet } from '../features/conditions/conditionsCache'
import { debug } from '../utils/debug'

// Phase 19: the conditions (avalanche forecast and weather) for the route open
// in the detail panel. Nothing is stored; answers are cached in memory.

const OPEN_KEY = 'couloir_conditions_open'

export type ConditionsStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface Loadable<T> {
  status: ConditionsStatus
  data: T | null
  error: string | null
}

export type WeatherPointId = 'trailhead' | 'high'
export type WeatherVariable = 'temp' | 'wind' | 'precip' | 'freezing'

const IDLE = { status: 'idle', data: null, error: null } as const
const LOADING = { status: 'loading', data: null, error: null } as const

interface ConditionsState {
  routeId: string | null
  geojson: LineStringZ | null
  points: RouteConditionsPoints | null
  // The chosen day, 'YYYY-MM-DD'; null = the first day on offer (today).
  day: string | null
  weatherPoint: WeatherPointId
  variable: WeatherVariable
  // Ready with null data: no forecast region covers the route.
  avalanche: Loadable<AvalancheForecast | null>
  weather: Record<WeatherPointId, Loadable<WeatherForecast>>
  // The section is expanded (persisted; open by default). Loads only while open.
  open: boolean
  load: (routeId: string, geojson: LineStringZ) => Promise<void>
  clear: () => void
  setDay: (day: string) => void
  setWeatherPoint: (point: WeatherPointId) => void
  setVariable: (variable: WeatherVariable) => void
  setOpen: (open: boolean) => void
}

function readOpen(): boolean {
  try {
    return localStorage.getItem(OPEN_KEY) !== 'false'
  } catch {
    return true
  }
}

const avalancheKey = (p: ConditionsPoint) => `avalanche:${p.lat.toFixed(3)},${p.lng.toFixed(3)}`
const weatherKey = (p: ConditionsPoint) =>
  `weather:${p.lat.toFixed(3)},${p.lng.toFixed(3)},${Math.round(p.elevationM)}`

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err))
const isAbort = (err: unknown) => err instanceof Error && err.name === 'AbortError'

// The global fetch, looked up at call time so tests can stub it.
const fetchNow: typeof fetch = (...args) => fetch(...args)

let controller: AbortController | null = null

export const useConditionsStore = create<ConditionsState>((set, get) => ({
  routeId: null,
  geojson: null,
  points: null,
  day: null,
  weatherPoint: 'trailhead',
  variable: 'temp',
  avalanche: IDLE,
  weather: { trailhead: IDLE, high: IDLE },
  open: readOpen(),

  load: async (routeId, geojson) => {
    const s = get()
    const failed = s.avalanche.status === 'error' || Object.values(s.weather).some((w) => w.status === 'error')
    if (s.routeId === routeId && s.geojson === geojson && !failed) return
    controller?.abort()
    const mine = new AbortController()
    controller = mine
    const current = () => controller === mine

    const points = conditionsPoints(geojson)
    const sameRoute = s.routeId === routeId
    set({
      routeId,
      geojson,
      points,
      // A different route starts on today and at its trailhead.
      day: sameRoute ? s.day : null,
      weatherPoint: sameRoute && points?.highPoint ? s.weatherPoint : 'trailhead',
      avalanche: points ? LOADING : IDLE,
      weather: { trailhead: points ? LOADING : IDLE, high: points?.highPoint ? LOADING : IDLE },
    })
    if (!points) return

    const loadAvalanche = async () => {
      const key = avalancheKey(points.trailhead)
      try {
        let data = cacheGet<AvalancheForecast | null>(key)
        if (data === undefined) {
          data = await fetchAvalancheForecast(points.trailhead.lat, points.trailhead.lng, fetchNow, mine.signal)
          cacheSet(key, data)
        }
        if (current()) set({ avalanche: { status: 'ready', data, error: null } })
      } catch (err) {
        if (!current() || isAbort(err)) return
        debug('avalanche forecast failed', err)
        set({ avalanche: { status: 'error', data: null, error: errorText(err) } })
      }
    }

    const loadWeather = async (id: WeatherPointId, point: ConditionsPoint) => {
      const key = weatherKey(point)
      try {
        let data = cacheGet<WeatherForecast>(key)
        if (data === undefined) {
          data = await fetchWeatherForecast(point, fetchNow, mine.signal)
          cacheSet(key, data)
        }
        const loaded = data
        if (current()) set((st) => ({ weather: { ...st.weather, [id]: { status: 'ready', data: loaded, error: null } } }))
      } catch (err) {
        if (!current() || isAbort(err)) return
        debug('weather forecast failed', err)
        set((st) => ({ weather: { ...st.weather, [id]: { status: 'error', data: null, error: errorText(err) } } }))
      }
    }

    await Promise.all([
      loadAvalanche(),
      loadWeather('trailhead', points.trailhead),
      points.highPoint ? loadWeather('high', points.highPoint) : Promise.resolve(),
    ])
  },

  clear: () => {
    controller?.abort()
    controller = null
    set({
      routeId: null,
      geojson: null,
      points: null,
      day: null,
      weatherPoint: 'trailhead',
      avalanche: IDLE,
      weather: { trailhead: IDLE, high: IDLE },
    })
  },

  setDay: (day) => set({ day }),
  setWeatherPoint: (weatherPoint) => set({ weatherPoint }),
  setVariable: (variable) => set({ variable }),

  setOpen: (open) => {
    set({ open })
    try {
      localStorage.setItem(OPEN_KEY, String(open))
    } catch (err) {
      debug('could not save the conditions setting', err)
    }
  },
}))
