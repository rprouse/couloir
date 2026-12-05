import {
  CONDITIONS_PRESSURE_LEVELS,
  FREEZING_AT_SURFACE,
  WEATHER_MODELS,
  circularMean,
  dayKeyAt,
  dayKeys,
  fetchWeatherForecast,
  hoursForDay,
  median,
  parseWeatherForecast,
  summarizeHours,
  weatherForecastUrl,
  type WeatherModelId,
} from './weatherForecast'
import { conditionsPoints } from './routePoints'
import type { LineStringZ } from '../../types'

const POINT = { lng: -115.0634, lat: 49.5041, elevationM: 1803.6 }
// 2026-12-05T07:00:00Z = midnight in Mountain Standard Time (UTC-7).
const T0 = Date.UTC(2026, 11, 5, 7) / 1000
const OFFSET = -7 * 3600

type Series = Partial<Record<string, (number | null)[]>>

// A synthetic Open-Meteo multi-model response: `values[model][variable]`.
function response(hours: number, values: Partial<Record<WeatherModelId, Series>>): unknown {
  const hourly: Record<string, unknown> = {
    time: Array.from({ length: hours }, (_, i) => T0 + i * 3600),
  }
  for (const { id } of WEATHER_MODELS) {
    for (const [name, series] of Object.entries(values[id] ?? {})) hourly[`${name}_${id}`] = series
  }
  return { elevation: 1804, utc_offset_seconds: OFFSET, hourly }
}

describe('weatherForecastUrl', () => {
  it('asks every model for the point at its own height, in local time', () => {
    const url = new URL(weatherForecastUrl(POINT))
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast')
    const q = url.searchParams
    expect(q.get('latitude')).toBe('49.504')
    expect(q.get('longitude')).toBe('-115.063')
    expect(q.get('elevation')).toBe('1804')
    expect(q.get('models')).toBe('gem_seamless,ecmwf_ifs025,gfs_seamless')
    expect(q.get('timezone')).toBe('auto')
    expect(q.get('timeformat')).toBe('unixtime')
    const hourly = q.get('hourly')!.split(',')
    expect(hourly).toEqual(
      expect.arrayContaining(['temperature_2m', 'snowfall', 'wind_gusts_10m', 'freezing_level_height']),
    )
    for (const p of CONDITIONS_PRESSURE_LEVELS) {
      expect(hourly).toContain(`temperature_${p}hPa`)
      expect(hourly).toContain(`geopotential_height_${p}hPa`)
    }
  })
})

describe('median and circularMean', () => {
  it('takes the median of the values present', () => {
    expect(median([3, null, 1, 2])).toBe(2)
    expect(median([4, 1])).toBe(2.5)
    expect(median([null, null])).toBeNull()
  })

  it('averages bearings around north', () => {
    expect(circularMean([350, 10])).toBeCloseTo(0, 6)
    expect(circularMean([80, 100, null])).toBeCloseTo(90, 6)
    expect(circularMean([null])).toBeNull()
    expect(circularMean([0, 180])).toBeNull()
  })
})

describe('parseWeatherForecast', () => {
  it('keeps each model and blends them hour by hour', () => {
    const f = parseWeatherForecast(
      response(2, {
        gem_seamless: { temperature_2m: [-5, -6], snowfall: [1, 0], wind_direction_10m: [350, 0] },
        ecmwf_ifs025: { temperature_2m: [-3, -4], snowfall: [0.4, 0], wind_direction_10m: [10, 0] },
        gfs_seamless: { temperature_2m: [-1, null], snowfall: [0.2, 0] },
      }),
      POINT,
      1234,
    )
    expect(f.fetchedAt).toBe(1234)
    expect(f.utcOffsetSeconds).toBe(OFFSET)
    expect(f.models.gem_seamless.map((h) => h.tempC)).toEqual([-5, -6])
    expect(f.models.gfs_seamless[1].tempC).toBeNull()
    expect(f.blend.map((h) => h.time)).toEqual([T0 * 1000, (T0 + 3600) * 1000])
    expect(f.blend.map((h) => h.tempC)).toEqual([-3, -5])
    expect(f.blend[0].snowCm).toBe(0.4)
    expect(f.blend[0].windDirDeg).toBeCloseTo(0, 6)
  })

  it('takes the freezing level from the model, else from its pressure levels', () => {
    const heights = [100, 300, 500, 750, 1000, 1500, 3000, 4200, 5600]
    const levels = (temps: number[]) =>
      Object.fromEntries([
        ...CONDITIONS_PRESSURE_LEVELS.map((p, i) => [`temperature_${p}hPa`, [temps[i]]]),
        ...CONDITIONS_PRESSURE_LEVELS.map((p, i) => [`geopotential_height_${p}hPa`, [heights[i]]]),
      ])
    const f = parseWeatherForecast(
      response(1, {
        // 1 °C at 1500 m, -11 °C at 3000 m: crosses 0 °C at 1625 m, below the
        // 1804 m point, whatever the point's own temperature.
        gem_seamless: { temperature_2m: [-3], ...levels([6, 5, 4, 3, 2, 1, -11, -20, -30]) },
        // Below freezing all the way down: freezing at the surface.
        ecmwf_ifs025: { temperature_2m: [-20], ...levels([-1, -2, -3, -4, -5, -6, -11, -20, -30]) },
        // GFS publishes its own.
        gfs_seamless: { freezing_level_height: [1150], ...levels([6, 5, 4, 3, 2, 1, -11, -20, -30]) },
      }),
      POINT,
      0,
    )
    expect(f.models.gem_seamless[0].freezingM).toBe(1625)
    expect(f.models.ecmwf_ifs025[0].freezingM).toBe(FREEZING_AT_SURFACE)
    expect(f.models.gfs_seamless[0].freezingM).toBe(1150)
    expect(f.blend[0].freezingM).toBe(1150)
  })

  it('has no freezing level without pressure levels', () => {
    const f = parseWeatherForecast(response(1, { gem_seamless: { temperature_2m: [2] } }), POINT, 0)
    expect(f.models.gem_seamless[0].freezingM).toBeNull()
  })

  it('reports Open-Meteo errors and empty forecasts', () => {
    expect(() => parseWeatherForecast({ error: true, reason: 'bad' }, POINT, 0)).toThrow('Open-Meteo: bad')
    expect(() => parseWeatherForecast({ hourly: { time: [] } }, POINT, 0)).toThrow('no hours')
    expect(() => parseWeatherForecast(null, POINT, 0)).toThrow('no data')
  })
})

describe('days', () => {
  const f = parseWeatherForecast(
    response(30, { gem_seamless: { temperature_2m: Array.from({ length: 30 }, (_, i) => i), snowfall: Array(30).fill(0.5) } }),
    POINT,
    0,
  )

  it('buckets hours into local days', () => {
    expect(dayKeyAt(T0 * 1000, OFFSET)).toBe('2026-12-05')
    expect(dayKeyAt(T0 * 1000 - 1, OFFSET)).toBe('2026-12-04')
    expect(dayKeys(f)).toEqual(['2026-12-05', '2026-12-06'])
    expect(hoursForDay(f.blend, '2026-12-05', OFFSET)).toHaveLength(24)
    expect(hoursForDay(f.blend, '2026-12-06', OFFSET)).toHaveLength(6)
  })

  it('summarises a day', () => {
    const s = summarizeHours(hoursForDay(f.blend, '2026-12-06', OFFSET))
    expect(s).toMatchObject({ tempMinC: 24, tempMaxC: 29, snowCm: 3, gustMaxKmh: null, precipMm: null })
    expect(summarizeHours([])).toBeNull()
  })
})

describe('fetchWeatherForecast', () => {
  it('fetches and parses, and fails on HTTP errors', async () => {
    const ok = vi.fn(async () => new Response(JSON.stringify(response(1, { gem_seamless: { temperature_2m: [1] } }))))
    const f = await fetchWeatherForecast(POINT, ok as unknown as typeof fetch)
    expect(f.blend[0].tempC).toBe(1)
    const bad = vi.fn(async () => new Response('', { status: 429 }))
    await expect(fetchWeatherForecast(POINT, bad as unknown as typeof fetch)).rejects.toThrow('429')
  })
})

describe('conditionsPoints', () => {
  const line = (coords: [number, number, number][]): LineStringZ => ({ type: 'LineString', coordinates: coords })

  it('gives the trailhead and the high point', () => {
    const p = conditionsPoints(line([[-115, 49.5, 1100], [-115.01, 49.51, 2300], [-115.02, 49.52, 1900]]))
    expect(p?.trailhead).toEqual({ lng: -115, lat: 49.5, elevationM: 1100 })
    expect(p?.highPoint).toEqual({ lng: -115.01, lat: 49.51, elevationM: 2300 })
  })

  it('drops a high point next to the trailhead', () => {
    const p = conditionsPoints(line([[-115, 49.5, 2300], [-115.001, 49.5, 2320], [-115.02, 49.52, 1200]]))
    expect(p?.highPoint).toBeNull()
  })

  it('has nothing for an empty line', () => {
    expect(conditionsPoints(line([]))).toBeNull()
  })
})
