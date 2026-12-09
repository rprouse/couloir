import { parseStationMeasurements, parseStations } from './parse'
import type { StationHour, WxStation } from './types'

// Phase 26: Avalanche Canada's weather station service, called from the
// browser (it sends Access-Control-Allow-Origin: *, no key). Docs:
// https://avalanche.ca/api-docs
//
// - The station list rarely changes: kept in localStorage for 30 days (it's
//   public data, about 30 KB), and an old copy is used if a refetch fails.
// - A station's hours are cached in memory for 30 minutes. The map asks for
//   the last day (enough for 24 h snow); the panel asks for the service's
//   default week.

export const WEATHER_PROD_URL = 'https://weather.prod.avalanche.ca'
export const STATIONS_STORAGE_KEY = 'couloir_wx_stations'
export const STATIONS_TTL_MS = 30 * 24 * 60 * 60 * 1000
export const STATION_HOURS_TTL_MS = 30 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000
const DAY_SPAN_MS = 26 * HOUR_MS

export type HoursSpan = 'day' | 'week'

const defaultFetch: typeof fetch = (input, init) => fetch(input, init)

async function getJson(fetchFn: typeof fetch, url: string): Promise<unknown> {
  const res = await fetchFn(url)
  if (!res.ok) throw new Error(`Avalanche Canada returned ${res.status}`)
  return res.json()
}

interface StoredStations {
  fetchedAt: number
  body: unknown
}

function readStored(): StoredStations | null {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STATIONS_STORAGE_KEY) ?? 'null')
    if (typeof raw !== 'object' || raw === null) return null
    const { fetchedAt, body } = raw as Record<string, unknown>
    return typeof fetchedAt === 'number' ? { fetchedAt, body } : null
  } catch {
    return null
  }
}

/** Every station, from localStorage when it's under 30 days old. */
export async function fetchStations(fetchFn = defaultFetch, now = Date.now()): Promise<WxStation[]> {
  const stored = readStored()
  // The stored copy is Avalanche Canada's own answer, checked again on read.
  const storedStations = stored ? parseStations(stored.body) : []
  if (stored && storedStations.length > 0 && now - stored.fetchedAt < STATIONS_TTL_MS) return storedStations
  try {
    const body = await getJson(fetchFn, `${WEATHER_PROD_URL}/stations`)
    const stations = parseStations(body)
    if (stations.length === 0) throw new Error('Avalanche Canada sent no stations')
    try {
      localStorage.setItem(STATIONS_STORAGE_KEY, JSON.stringify({ fetchedAt: now, body }))
    } catch {
      // Storage full or blocked: the list is just fetched again next time.
    }
    return stations
  } catch (err) {
    if (storedStations.length > 0) return storedStations
    throw err
  }
}

const hoursCache = new Map<string, { at: number; hours: StationHour[] }>()

/** A station's recent hours, oldest first. */
export async function fetchStationHours(
  id: string,
  span: HoursSpan,
  fetchFn = defaultFetch,
  now = Date.now(),
): Promise<StationHour[]> {
  if (!/^\d{1,9}$/.test(id)) throw new Error(`not a station id: ${id}`)
  const key = `${span}:${id}`
  const hit = hoursCache.get(key)
  if (hit && now - hit.at < STATION_HOURS_TTL_MS) return hit.hours
  // The service ignores fromDate unless toDate is given too (probed 2026-12-09).
  const query = span === 'day'
    ? `?fromDate=${new Date(now - DAY_SPAN_MS).toISOString()}&toDate=${new Date(now + HOUR_MS).toISOString()}`
    : ''
  const hours = parseStationMeasurements(await getJson(fetchFn, `${WEATHER_PROD_URL}/stations/${id}/measurements${query}`))
  hoursCache.set(key, { at: now, hours })
  return hours
}

// For tests.
export function resetStationHoursCache(): void {
  hoursCache.clear()
}
