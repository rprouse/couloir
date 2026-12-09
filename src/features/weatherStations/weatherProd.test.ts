import {
  fetchStationHours,
  fetchStations,
  resetStationHoursCache,
  STATION_HOURS_TTL_MS,
  STATIONS_STORAGE_KEY,
  STATIONS_TTL_MS,
} from './weatherProd'
import { FIXTURE_NOW, measurementsBody, stationsBody } from './weatherStations.fixture'

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

const urlOf = (fn: ReturnType<typeof vi.fn>, call = 0) => String(fn.mock.calls[call][0])

describe('fetchStations', () => {
  beforeEach(() => localStorage.clear())

  it('fetches the list and keeps it in localStorage for 30 days', async () => {
    const fetchFn = vi.fn(async () => json(stationsBody))
    expect(await fetchStations(fetchFn as unknown as typeof fetch, FIXTURE_NOW)).toHaveLength(2)
    expect(urlOf(fetchFn)).toBe('https://weather.prod.avalanche.ca/stations')
    expect(JSON.parse(localStorage.getItem(STATIONS_STORAGE_KEY) ?? '{}')).toMatchObject({ fetchedAt: FIXTURE_NOW })

    await fetchStations(fetchFn as unknown as typeof fetch, FIXTURE_NOW + STATIONS_TTL_MS - 1)
    expect(fetchFn).toHaveBeenCalledTimes(1)
    await fetchStations(fetchFn as unknown as typeof fetch, FIXTURE_NOW + STATIONS_TTL_MS)
    expect(fetchFn).toHaveBeenCalledTimes(2)
  })

  it('uses the old list when a refetch fails, and fails with no list at all', async () => {
    const failing = (async () => json({}, 503)) as unknown as typeof fetch
    await expect(fetchStations(failing, FIXTURE_NOW)).rejects.toThrow('Avalanche Canada returned 503')

    localStorage.setItem(STATIONS_STORAGE_KEY, JSON.stringify({ fetchedAt: 0, body: stationsBody }))
    expect(await fetchStations(failing, FIXTURE_NOW)).toHaveLength(2)
  })

  it('ignores a stored copy that is not a station list', async () => {
    localStorage.setItem(STATIONS_STORAGE_KEY, JSON.stringify({ fetchedAt: FIXTURE_NOW, body: 'junk' }))
    const fetchFn = vi.fn(async () => json(stationsBody))
    await fetchStations(fetchFn as unknown as typeof fetch, FIXTURE_NOW)
    expect(fetchFn).toHaveBeenCalledTimes(1)
  })
})

describe('fetchStationHours', () => {
  beforeEach(() => resetStationHoursCache())

  it('asks for the last day for the map and the default week for the panel', async () => {
    const fetchFn = vi.fn(async () => json(measurementsBody))
    const hours = await fetchStationHours('77', 'day', fetchFn as unknown as typeof fetch, FIXTURE_NOW)
    expect(hours).toHaveLength(3)
    expect(urlOf(fetchFn)).toBe(
      'https://weather.prod.avalanche.ca/stations/77/measurements' +
        `?fromDate=${new Date(FIXTURE_NOW - 26 * 3_600_000).toISOString()}&toDate=${new Date(FIXTURE_NOW + 3_600_000).toISOString()}`,
    )
    await fetchStationHours('77', 'week', fetchFn as unknown as typeof fetch, FIXTURE_NOW)
    expect(urlOf(fetchFn, 1)).toBe('https://weather.prod.avalanche.ca/stations/77/measurements')
  })

  it('caches each station and span for 30 minutes', async () => {
    const fetchFn = vi.fn(async () => json(measurementsBody))
    const get = (now: number) => fetchStationHours('77', 'day', fetchFn as unknown as typeof fetch, now)
    await get(0)
    await get(STATION_HOURS_TTL_MS - 1)
    expect(fetchFn).toHaveBeenCalledTimes(1)
    await get(STATION_HOURS_TTL_MS)
    expect(fetchFn).toHaveBeenCalledTimes(2)
  })

  it('refuses an id that is not a number, and reports a failed request', async () => {
    const fetchFn = vi.fn(async () => json({}, 500))
    await expect(fetchStationHours('../x', 'day', fetchFn as unknown as typeof fetch)).rejects.toThrow('not a station id')
    expect(fetchFn).not.toHaveBeenCalled()
    await expect(fetchStationHours('77', 'day', fetchFn as unknown as typeof fetch)).rejects.toThrow('returned 500')
  })
})
