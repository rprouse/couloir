import { fetchStationHours, resetStationHoursCache, STATION_HOURS_TTL_MS } from './stationHours'
import { stationMeasurementsBody } from './weatherStations.fixture'

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

const serverHours = [{ time: 1000, tempC: -3, heightCm: 50 }, { time: 'bad' }]

describe('fetchStationHours', () => {
  beforeEach(() => resetStationHoursCache())

  it('reads an Avalanche Canada station from weather.prod', async () => {
    const fetchFn = vi.fn(async () => json(stationMeasurementsBody)) as unknown as typeof fetch
    const result = await fetchStationHours({ id: '901', avcanId: '77' }, fetchFn, 0)
    expect(fetchFn).toHaveBeenCalledWith('https://weather.prod.avalanche.ca/stations/77/measurements')
    expect(result.source).toBe('avalanche-canada')
    expect(result.hours).toHaveLength(2)
  })

  it("falls back to the server's hours when weather.prod fails, and uses them for other stations", async () => {
    const fetchFn = vi.fn(async (url: string) =>
      url.startsWith('https://') ? json({}, 500) : json(serverHours)) as unknown as typeof fetch
    const result = await fetchStationHours({ id: '901', avcanId: '77' }, fetchFn, 0)
    expect(result).toEqual({
      source: 'couloir',
      hours: [expect.objectContaining({ time: 1000, tempC: -3, heightCm: 50, gustKmh: null })],
    })

    const other = vi.fn(async () => json(serverHours)) as unknown as typeof fetch
    await fetchStationHours({ id: '902', avcanId: null }, other, 0)
    expect(other).toHaveBeenCalledTimes(1)
    expect(other).toHaveBeenCalledWith('/api/weather-stations/902/hourly')
  })

  it('caches each station for 30 minutes', async () => {
    const fetchFn = vi.fn(async () => json(serverHours)) as unknown as typeof fetch
    await fetchStationHours({ id: '902', avcanId: null }, fetchFn, 0)
    await fetchStationHours({ id: '902', avcanId: null }, fetchFn, STATION_HOURS_TTL_MS - 1)
    expect(fetchFn).toHaveBeenCalledTimes(1)
    await fetchStationHours({ id: '902', avcanId: null }, fetchFn, STATION_HOURS_TTL_MS)
    expect(fetchFn).toHaveBeenCalledTimes(2)
  })

  it('fails when the server fails too', async () => {
    const fetchFn = (async () => json({}, 502)) as unknown as typeof fetch
    await expect(fetchStationHours({ id: '902', avcanId: null }, fetchFn, 0)).rejects.toThrow('the server answered 502')
  })
})
