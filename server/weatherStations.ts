import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  parseWxMeasurementsDump,
  parseWxStations,
  summariseStations,
} from '../src/features/weatherStations/parse'
import type { StationHour, WeatherStationsResponse, WxStation } from '../src/features/weatherStations/types'
import { logError } from './log'

// Phase 26: Avalanche Canada's weather stations for the map. Its two endpoints
// send no CORS header, so the browser can't call them; the server fetches,
// caches and summarises them. Only public data passes through here, and none
// of it goes into the database or backups.
//
// - The station list (≈600 stations) rarely changes: cached on disk in
//   DATA_DIR/cache for 30 days, and the old copy is served if a refetch fails.
// - The measurements endpoint ignores its date range and station filter and
//   always returns every station's last ~3 days (several MB), so it's fetched
//   at most once an hour, on demand, one fetch at a time, and held in memory.

export const STATIONS_URL = 'https://avalanche.ca/api/wx-stations'
export const MEASUREMENTS_URL = 'https://avalanche.ca/api/wx-measurements'

const HOUR_MS = 60 * 60 * 1000
export const STATIONS_TTL_MS = 30 * 24 * HOUR_MS
export const MEASUREMENTS_TTL_MS = HOUR_MS
/** A failed refresh serves the previous measurements until they're this old. */
export const MEASUREMENTS_STALE_MS = 6 * HOUR_MS
const MEASUREMENTS_SPAN_MS = 3 * 24 * HOUR_MS
const FETCH_TIMEOUT_MS = 60_000

export interface WeatherStationSource {
  /** Every station with its latest readings. Throws when there's no station list at all. */
  summary(): Promise<WeatherStationsResponse>
  /** A station's recent hours, oldest first; null when the id isn't a station. */
  hourly(id: string): Promise<StationHour[] | null>
}

interface StationsCache {
  fetchedAt: number
  stations: WxStation[]
}

interface MeasurementsCache {
  fetchedAt: number
  hours: Map<string, StationHour[]>
}

async function getJson(fetchFn: typeof fetch, url: string): Promise<unknown> {
  const res = await fetchFn(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`${url} answered ${res.status}`)
  return res.json()
}

export function createWeatherStations({
  dataDir,
  fetchFn = (input, init) => fetch(input, init),
  now = () => Date.now(),
}: {
  dataDir: string
  fetchFn?: typeof fetch
  now?: () => number
}): WeatherStationSource {
  const cacheDir = join(dataDir, 'cache')
  const stationsFile = join(cacheDir, 'wx-stations.json')

  let stations: StationsCache | null = null
  let stationsLoad: Promise<StationsCache> | null = null
  let measurements: MeasurementsCache | null = null
  let measurementsLoad: Promise<void> | null = null

  async function readStationsFile(): Promise<StationsCache | null> {
    try {
      const raw = JSON.parse(await readFile(stationsFile, 'utf8')) as { fetchedAt?: unknown; body?: unknown }
      if (typeof raw.fetchedAt !== 'number') return null
      // The file holds Avalanche Canada's own answer, checked again on read.
      const list = parseWxStations(raw.body)
      return list.length > 0 ? { fetchedAt: raw.fetchedAt, stations: list } : null
    } catch {
      return null
    }
  }

  async function writeStationsFile(fetchedAt: number, body: unknown): Promise<void> {
    try {
      await mkdir(cacheDir, { recursive: true })
      const tmp = `${stationsFile}.tmp`
      await writeFile(tmp, JSON.stringify({ fetchedAt, body }))
      await rename(tmp, stationsFile)
    } catch (err) {
      logError('caching the weather station list', err)
    }
  }

  async function loadStations(): Promise<StationsCache> {
    stations ??= await readStationsFile()
    if (stations && now() - stations.fetchedAt < STATIONS_TTL_MS) return stations
    try {
      const body = await getJson(fetchFn, STATIONS_URL)
      const list = parseWxStations(body)
      if (list.length === 0) throw new Error('the station list was empty')
      stations = { fetchedAt: now(), stations: list }
      await writeStationsFile(stations.fetchedAt, body)
    } catch (err) {
      if (!stations) throw err
      logError('refreshing the weather station list (serving the cached one)', err)
    }
    return stations
  }

  function stationsNow(): Promise<StationsCache> {
    stationsLoad ??= loadStations().finally(() => {
      stationsLoad = null
    })
    return stationsLoad
  }

  async function loadMeasurements(): Promise<void> {
    const end = now()
    const query = new URLSearchParams({
      startdate: new Date(end - MEASUREMENTS_SPAN_MS).toISOString(),
      enddate: new Date(end).toISOString(),
    })
    try {
      const hours = parseWxMeasurementsDump(await getJson(fetchFn, `${MEASUREMENTS_URL}?${query}`))
      if (hours.size === 0) throw new Error('the measurements were empty')
      measurements = { fetchedAt: end, hours }
    } catch (err) {
      logError('refreshing weather station measurements', err)
    }
  }

  // Resolves with whatever is fresh enough to serve, or null.
  async function measurementsNow(): Promise<MeasurementsCache | null> {
    if (!measurements || now() - measurements.fetchedAt >= MEASUREMENTS_TTL_MS) {
      measurementsLoad ??= loadMeasurements().finally(() => {
        measurementsLoad = null
      })
      await measurementsLoad
    }
    if (!measurements || now() - measurements.fetchedAt >= MEASUREMENTS_STALE_MS) return null
    return measurements
  }

  return {
    async summary() {
      const [{ stations: list }, current] = await Promise.all([stationsNow(), measurementsNow()])
      if (!current) {
        // Measurements are down: the stations still show, with no numbers.
        return { measuredAt: null, stations: list.map((s) => ({ ...s, latest: null })) }
      }
      return { measuredAt: current.fetchedAt, stations: summariseStations(list, current.hours, now()) }
    },
    async hourly(id) {
      const [{ stations: list }, current] = await Promise.all([stationsNow(), measurementsNow()])
      if (!list.some((s) => s.id === id)) return null
      return current?.hours.get(id) ?? []
    },
  }
}
