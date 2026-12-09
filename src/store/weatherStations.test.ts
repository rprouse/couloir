import { useWeatherStationsStore } from './weatherStations'

const initial = useWeatherStationsStore.getState()

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

const station = {
  id: '901', avcanId: null, name: 'Test Ridge', lat: 50.5, lng: -116.25, elevationM: 2100,
  elevationBand: 'TL', type: 'weatherStation', owner: null, latest: null,
}

describe('useWeatherStationsStore', () => {
  beforeEach(() => useWeatherStationsStore.setState(initial, true))

  it('loads the summary from the server', async () => {
    const fetchFn = vi.fn(async () => json({ measuredAt: 5, stations: [station] })) as unknown as typeof fetch
    await useWeatherStationsStore.getState().load(fetchFn)
    expect(fetchFn).toHaveBeenCalledWith('/api/weather-stations')
    expect(useWeatherStationsStore.getState()).toMatchObject({ status: 'ready', measuredAt: 5, stations: [station] })
    expect(useWeatherStationsStore.getState().loadedAt).not.toBeNull()
  })

  it('shares a load already in flight', async () => {
    const fetchFn = vi.fn(async () => json({ measuredAt: null, stations: [] })) as unknown as typeof fetch
    const { load } = useWeatherStationsStore.getState()
    await Promise.all([load(fetchFn), load(fetchFn)])
    expect(fetchFn).toHaveBeenCalledTimes(1)
  })

  it('keeps the stations it has when a load fails', async () => {
    useWeatherStationsStore.setState({ stations: [station as never], status: 'ready' })
    await useWeatherStationsStore.getState().load((async () => json({ error: 'x' }, 502)) as unknown as typeof fetch)
    expect(useWeatherStationsStore.getState()).toMatchObject({ status: 'error', error: 'the server answered 502' })
    expect(useWeatherStationsStore.getState().stations).toHaveLength(1)

    await useWeatherStationsStore.getState().load((async () => json(['odd'])) as unknown as typeof fetch)
    expect(useWeatherStationsStore.getState().error).toBe('the server sent something unexpected')
  })
})
