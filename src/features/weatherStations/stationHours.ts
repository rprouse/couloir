import { parseStationHours, parseStationMeasurements } from './parse'
import type { StationHour, WxStation } from './types'

// Phase 26: a station's recent hours for its panel.
//
// Stations with an Avalanche Canada id come from weather.prod.avalanche.ca,
// in the browser: it allows CORS, has the station page's full set of readings
// (max/min, gusts, humidity, new snow…) and gives a week. Other stations, or
// when that service fails, use the ~3 days the server already holds
// (GET /api/weather-stations/:id/hourly). Cached in memory for 30 minutes.

export const STATION_HOURS_TTL_MS = 30 * 60 * 1000
const WEATHER_PROD = 'https://weather.prod.avalanche.ca'

export type StationHoursSource = 'avalanche-canada' | 'couloir'

export interface StationHours {
  hours: StationHour[]
  source: StationHoursSource
}

const cache = new Map<string, { at: number; value: StationHours }>()

async function fromWeatherProd(avcanId: string, fetchFn: typeof fetch): Promise<StationHours> {
  const res = await fetchFn(`${WEATHER_PROD}/stations/${encodeURIComponent(avcanId)}/measurements`)
  if (!res.ok) throw new Error(`Avalanche Canada returned ${res.status}`)
  return { hours: parseStationMeasurements(await res.json()), source: 'avalanche-canada' }
}

async function fromServer(id: string, fetchFn: typeof fetch): Promise<StationHours> {
  const res = await fetchFn(`/api/weather-stations/${encodeURIComponent(id)}/hourly`)
  if (!res.ok) throw new Error(`the server answered ${res.status}`)
  return { hours: parseStationHours(await res.json()), source: 'couloir' }
}

export async function fetchStationHours(
  station: Pick<WxStation, 'id' | 'avcanId'>,
  fetchFn: typeof fetch = (input, init) => fetch(input, init),
  now = Date.now(),
): Promise<StationHours> {
  const hit = cache.get(station.id)
  if (hit && now - hit.at < STATION_HOURS_TTL_MS) return hit.value

  let value: StationHours | null = null
  if (station.avcanId !== null && /^\d{1,9}$/.test(station.avcanId)) {
    try {
      value = await fromWeatherProd(station.avcanId, fetchFn)
      if (value.hours.length === 0) value = null
    } catch {
      value = null
    }
  }
  value ??= await fromServer(station.id, fetchFn)
  cache.set(station.id, { at: now, value })
  return value
}

// For tests.
export function resetStationHoursCache(): void {
  cache.clear()
}
