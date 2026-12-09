import { LATEST_RETRY_MS, useWeatherStationsStore } from './weatherStations'
import { resetStationHoursCache, STATION_HOURS_TTL_MS } from '../features/weatherStations/weatherProd'
import { FIXTURE_NOW, measurementsBody, stationsBody } from '../features/weatherStations/weatherStations.fixture'

const initial = useWeatherStationsStore.getState()

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

describe('useWeatherStationsStore', () => {
  beforeEach(() => {
    localStorage.clear()
    resetStationHoursCache()
    useWeatherStationsStore.setState(initial, true)
  })

  it('loads the station list once', async () => {
    const fetchFn = vi.fn(async () => json(stationsBody)) as unknown as typeof fetch
    const { loadStations } = useWeatherStationsStore.getState()
    await Promise.all([loadStations(fetchFn), loadStations(fetchFn)])
    await useWeatherStationsStore.getState().loadStations(fetchFn)
    expect(fetchFn).toHaveBeenCalledTimes(1)
    expect(useWeatherStationsStore.getState()).toMatchObject({ status: 'ready' })
    expect(useWeatherStationsStore.getState().stations).toHaveLength(2)
  })

  it('reports a list that will not load', async () => {
    await useWeatherStationsStore.getState().loadStations((async () => json({}, 503)) as unknown as typeof fetch)
    expect(useWeatherStationsStore.getState()).toMatchObject({ status: 'error', error: 'Avalanche Canada returned 503' })
  })

  it('loads the latest readings, skipping stations fetched in the last 30 minutes', async () => {
    const fetchFn = vi.fn(async (url: string) => (url.includes('/78/') ? json({}, 500) : json(measurementsBody)))
    const load = (now: number) =>
      useWeatherStationsStore.getState().loadLatest(['77', '78'], fetchFn as unknown as typeof fetch, now)

    await load(FIXTURE_NOW)
    const { latest, latestAt } = useWeatherStationsStore.getState()
    expect(latest['77']).toMatchObject({ tempC: -5.6, snow24Cm: 14 })
    // A failed station is remembered too, so it isn't asked again every move,
    // but it's tried again after LATEST_RETRY_MS rather than 30 minutes.
    expect(latest['78']).toBeNull()
    expect(latestAt).toEqual({ 77: FIXTURE_NOW, 78: FIXTURE_NOW - STATION_HOURS_TTL_MS + LATEST_RETRY_MS })
    expect(fetchFn).toHaveBeenCalledTimes(2)

    await load(FIXTURE_NOW + LATEST_RETRY_MS - 1)
    expect(fetchFn).toHaveBeenCalledTimes(2)
    await load(FIXTURE_NOW + LATEST_RETRY_MS)
    expect(fetchFn).toHaveBeenCalledTimes(3)
    await load(FIXTURE_NOW + STATION_HOURS_TTL_MS)
    expect(fetchFn).toHaveBeenCalledTimes(5)
  })

  it('keeps the last good readings when a refresh fails', async () => {
    const ok = vi.fn(async () => json(measurementsBody)) as unknown as typeof fetch
    const failing = vi.fn(async () => json({}, 503)) as unknown as typeof fetch
    await useWeatherStationsStore.getState().loadLatest(['77'], ok, FIXTURE_NOW)
    resetStationHoursCache()
    await useWeatherStationsStore.getState().loadLatest(['77'], failing, FIXTURE_NOW + STATION_HOURS_TTL_MS)
    expect(failing).toHaveBeenCalledTimes(1)
    expect(useWeatherStationsStore.getState().latest['77']).toMatchObject({ tempC: -5.6, snow24Cm: 14 })
  })
})
