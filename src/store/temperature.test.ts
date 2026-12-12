import { useTemperatureStore } from './temperature'
import { WEATHER_MODELS } from '../features/conditions/weatherForecast'
import { resetConditionsCache } from '../features/conditions/conditionsCache'

const POINT = { lng: -117.1, lat: 50.6, elevationM: 1840.4 }

// A synthetic Open-Meteo multi-model response: three hours around now, with
// each model's 2 m temperature and freezing level.
function response(now: number, temps: number[], freezing: number[]): unknown {
  // The middle hour is always the one nearest now.
  const t0 = Math.round(now / 3_600_000) * 3600 - 3600
  const hourly: Record<string, unknown> = { time: [t0, t0 + 3600, t0 + 7200] }
  WEATHER_MODELS.forEach(({ id }, k) => {
    hourly[`temperature_2m_${id}`] = [temps[k] - 1, temps[k], temps[k] + 1]
    hourly[`freezing_level_height_${id}`] = [freezing[k], freezing[k], freezing[k]]
  })
  return { elevation: 1840, utc_offset_seconds: 0, hourly }
}

const reset = () =>
  useTemperatureStore.setState({
    ...useTemperatureStore.getInitialState(),
    tempC: '',
    altitudeM: '',
    forecast: null,
    forecastStatus: { status: 'idle' },
  })

describe('useTemperatureStore forecasts', () => {
  beforeEach(() => {
    localStorage.clear()
    resetConditionsCache()
    reset()
  })
  afterEach(() => vi.unstubAllGlobals())

  it('fills in the median forecast temperature for now at the point', async () => {
    const fetchMock = vi.fn(async (_url: string) => new Response(JSON.stringify(response(Date.now(), [-6, -4.26, -3], [1200, 1300, 1500]))))
    vi.stubGlobal('fetch', fetchMock)
    await useTemperatureStore.getState().fillFromForecast('map centre', POINT)
    const s = useTemperatureStore.getState()
    expect(s.tempC).toBe('-4.3')
    expect(s.altitudeM).toBe('1840')
    expect(s.forecast).toMatchObject({ place: 'map centre', point: POINT, freezingM: 1300 })
    expect(s.forecastStatus).toEqual({ status: 'idle' })
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('elevation=1840')
  })

  it('reuses a cached forecast for the same point', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(response(Date.now(), [0, 0, 0], [900, 900, 900]))))
    vi.stubGlobal('fetch', fetchMock)
    await useTemperatureStore.getState().fillFromForecast('map centre', POINT)
    await useTemperatureStore.getState().fillFromForecast('route start', POINT)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(useTemperatureStore.getState().forecast?.place).toBe('route start')
  })

  it('reports a failed request and keeps the inputs', async () => {
    useTemperatureStore.setState({ tempC: '2', altitudeM: '900' })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 503 })))
    await useTemperatureStore.getState().fillFromForecast('map centre', POINT)
    const s = useTemperatureStore.getState()
    expect(s.forecastStatus).toEqual({ status: 'error', message: 'Open-Meteo returned 503' })
    expect(s.tempC).toBe('2')
    expect(s.forecast).toBeNull()
  })

  it('drops the forecast once the user types a reading', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(response(Date.now(), [1, 1, 1], [2000, 2000, 2000])))))
    await useTemperatureStore.getState().fillFromForecast('map centre', POINT)
    expect(useTemperatureStore.getState().forecast).not.toBeNull()
    useTemperatureStore.getState().setTempC('3')
    expect(useTemperatureStore.getState().forecast).toBeNull()
  })
})
