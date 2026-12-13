import { create } from 'zustand'
import { DEFAULT_LAPSE_RATE, LAPSE_RATES, type LapseRate } from '../features/temperature/lapseRate'
import { hourNearest, loadPointWeather } from '../features/conditions/pointWeather'
import type { ConditionsPoint } from '../features/conditions/routePoints'
import { debug } from '../utils/debug'

const INPUTS_KEY = 'couloir_temperature_inputs'

// The raw input strings, so a half-typed number ("-") survives a re-render.
interface Inputs {
  tempC: string
  altitudeM: string
  lapseRate: LapseRate
}

const DEFAULT_INPUTS: Inputs = { tempC: '', altitudeM: '', lapseRate: DEFAULT_LAPSE_RATE }

/** Where a forecast reading was taken: the map centre or a route's start. */
export type ForecastPlace = 'map centre' | 'route start'

/** The forecast that filled in the inputs; dropped when the user edits them. */
export interface TemperatureForecast {
  place: ForecastPlace
  point: ConditionsPoint
  /** Start of the forecast hour, epoch ms. */
  time: number
  tempC: number
  /** The models' own freezing level (blend), or null. */
  freezingM: number | null
}

export type ForecastStatus =
  | { status: 'idle' }
  | { status: 'loading'; place: ForecastPlace }
  | { status: 'error'; message: string }

interface TemperatureState extends Inputs {
  open: boolean
  forecast: TemperatureForecast | null
  forecastStatus: ForecastStatus
  openCalculator: () => void
  close: () => void
  setTempC: (value: string) => void
  setAltitudeM: (value: string) => void
  setLapseRate: (rate: LapseRate) => void
  /** Fill in the reading from the forecast for now at a point (its elevation is the altitude). */
  fillFromForecast: (place: ForecastPlace, point: ConditionsPoint) => Promise<void>
  /** Report a point that couldn't be found (no map, no terrain). */
  forecastFailed: (message: string) => void
}

function loadInputs(): Inputs {
  try {
    const raw = localStorage.getItem(INPUTS_KEY)
    if (raw === null) return DEFAULT_INPUTS
    const o: unknown = JSON.parse(raw)
    if (typeof o !== 'object' || o === null) return DEFAULT_INPUTS
    const r = o as Record<string, unknown>
    return {
      tempC: typeof r.tempC === 'string' ? r.tempC : '',
      altitudeM: typeof r.altitudeM === 'string' ? r.altitudeM : '',
      lapseRate: LAPSE_RATES.includes(r.lapseRate as LapseRate) ? (r.lapseRate as LapseRate) : DEFAULT_LAPSE_RATE,
    }
  } catch {
    // Unreadable or corrupt storage: start empty.
    return DEFAULT_INPUTS
  }
}

// The global fetch, looked up at call time so tests can stub it.
const fetchNow: typeof fetch = (...args) => fetch(...args)

let controller: AbortController | null = null

const isAbort = (err: unknown) => err instanceof Error && err.name === 'AbortError'

// The temperature-by-elevation calculator, in the detail panel's place.
export const useTemperatureStore = create<TemperatureState>((set, get) => {
  const save = (patch: Partial<Inputs>) => {
    set(patch)
    const { tempC, altitudeM, lapseRate } = get()
    try {
      localStorage.setItem(INPUTS_KEY, JSON.stringify({ tempC, altitudeM, lapseRate }))
    } catch {
      // Not persisted this time.
    }
  }
  // A typed reading replaces the forecast's, and stops one still loading.
  const editReading = (patch: Partial<Inputs>) => {
    controller?.abort()
    controller = null
    set({ forecast: null, forecastStatus: { status: 'idle' } })
    save(patch)
  }
  return {
    ...loadInputs(),
    open: false,
    forecast: null,
    forecastStatus: { status: 'idle' },
    openCalculator: () => set({ open: true }),
    close: () => {
      controller?.abort()
      controller = null
      set((s) => ({ open: false, forecastStatus: s.forecastStatus.status === 'loading' ? { status: 'idle' } : s.forecastStatus }))
    },
    setTempC: (tempC) => editReading({ tempC }),
    setAltitudeM: (altitudeM) => editReading({ altitudeM }),
    setLapseRate: (lapseRate) => save({ lapseRate }),

    fillFromForecast: async (place, point) => {
      controller?.abort()
      const mine = new AbortController()
      controller = mine
      set({ forecastStatus: { status: 'loading', place } })
      try {
        const weather = await loadPointWeather(point, fetchNow, mine.signal)
        if (controller !== mine) return
        const hour = hourNearest(weather.blend, Date.now())
        if (!hour || hour.tempC === null) throw new Error('The forecast has no temperature for this hour')
        save({ tempC: (Math.round(hour.tempC * 10) / 10).toString(), altitudeM: String(Math.round(point.elevationM)) })
        set({
          forecast: { place, point, time: hour.time, tempC: hour.tempC, freezingM: hour.freezingM },
          forecastStatus: { status: 'idle' },
        })
      } catch (err) {
        if (controller !== mine || isAbort(err)) return
        debug('temperature forecast failed', err)
        set({ forecastStatus: { status: 'error', message: err instanceof Error ? err.message : String(err) } })
      } finally {
        if (controller === mine) controller = null
      }
    },
    forecastFailed: (message) => set({ forecastStatus: { status: 'error', message } }),
  }
})
