import { create } from 'zustand'
import { DEFAULT_LAPSE_RATE, LAPSE_RATES, type LapseRate } from '../features/temperature/lapseRate'

const INPUTS_KEY = 'couloir_temperature_inputs'

// The raw input strings, so a half-typed number ("-") survives a re-render.
interface Inputs {
  tempC: string
  altitudeM: string
  lapseRate: LapseRate
}

const DEFAULT_INPUTS: Inputs = { tempC: '', altitudeM: '', lapseRate: DEFAULT_LAPSE_RATE }

interface TemperatureState extends Inputs {
  open: boolean
  openCalculator: () => void
  close: () => void
  setTempC: (value: string) => void
  setAltitudeM: (value: string) => void
  setLapseRate: (rate: LapseRate) => void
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
  return {
    ...loadInputs(),
    open: false,
    openCalculator: () => set({ open: true }),
    close: () => set({ open: false }),
    setTempC: (tempC) => save({ tempC }),
    setAltitudeM: (altitudeM) => save({ altitudeM }),
    setLapseRate: (lapseRate) => save({ lapseRate }),
  }
})
