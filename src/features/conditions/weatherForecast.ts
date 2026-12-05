import { computeFreezingLevel } from '../freezing/freezingLevel'
import type { ConditionsPoint } from './routePoints'

// Phase 19: an hourly forecast for one point from several weather models via
// Open-Meteo (free, no key, CC BY 4.0), fetched from the browser. Each model
// is kept separate so disagreement shows; the blend is the per-hour median.

export const WEATHER_MODELS = [
  { id: 'gem_seamless', label: 'GEM' },
  { id: 'ecmwf_ifs025', label: 'ECMWF' },
  { id: 'gfs_seamless', label: 'GFS' },
] as const

export type WeatherModelId = (typeof WEATHER_MODELS)[number]['id']

export const FORECAST_DAYS = 7

const SURFACE_VARIABLES = [
  'temperature_2m',
  'wind_speed_10m',
  'wind_gusts_10m',
  'wind_direction_10m',
  'precipitation',
  'snowfall',
  'cloud_cover',
  // Only GFS publishes this; the others are computed from the pressure levels.
  'freezing_level_height',
] as const

// Down to 1000 hPa (near sea level), so a freezing level below the route
// shows as a height rather than "below the forecast point". Pressure-level
// values aren't affected by the `elevation` downscaling.
export const CONDITIONS_PRESSURE_LEVELS = [1000, 975, 950, 925, 900, 850, 700, 600, 500] as const

// freezingM when the whole column is below 0 °C (an Arctic outflow): freezing
// at the surface.
export const FREEZING_AT_SURFACE = 0

export interface WeatherHour {
  // Start of the hour, epoch ms.
  time: number
  tempC: number | null
  windKmh: number | null
  gustKmh: number | null
  // Degrees the wind blows from.
  windDirDeg: number | null
  // Everything that fell in the preceding hour, as water, mm.
  precipMm: number | null
  // New snow in the preceding hour, cm.
  snowCm: number | null
  cloudPct: number | null
  // Metres above sea level, or FREEZING_AT_SURFACE. The model's own value
  // where it publishes one (GFS), else computed from the pressure levels.
  freezingM: number | null
}

export interface WeatherForecast {
  point: ConditionsPoint
  // The location's offset from UTC; days are bucketed in local time.
  utcOffsetSeconds: number
  fetchedAt: number
  // Same hours for every model, in order.
  models: Record<WeatherModelId, WeatherHour[]>
  blend: WeatherHour[]
}

export function weatherForecastUrl(point: ConditionsPoint): string {
  const hourly = [
    ...SURFACE_VARIABLES,
    ...CONDITIONS_PRESSURE_LEVELS.map((p) => `temperature_${p}hPa`),
    ...CONDITIONS_PRESSURE_LEVELS.map((p) => `geopotential_height_${p}hPa`),
  ].join(',')
  const params = new URLSearchParams({
    latitude: point.lat.toFixed(3),
    longitude: point.lng.toFixed(3),
    // Downscale to the point's own height rather than the model cell's.
    elevation: String(Math.round(point.elevationM)),
    hourly,
    models: WEATHER_MODELS.map((m) => m.id).join(','),
    forecast_days: String(FORECAST_DAYS),
    timezone: 'auto',
    timeformat: 'unixtime',
  })
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`
}

function numberArray(value: unknown): (number | null)[] {
  if (!Array.isArray(value)) return []
  return value.map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : null))
}

export function median(values: readonly (number | null)[]): number | null {
  const v = values.filter((x): x is number => x !== null).sort((a, b) => a - b)
  if (v.length === 0) return null
  const mid = Math.floor(v.length / 2)
  return v.length % 2 === 1 ? v[mid] : (v[mid - 1] + v[mid]) / 2
}

// Mean direction of compass bearings (so 350° and 10° average to 0°, not 180°).
export function circularMean(degrees: readonly (number | null)[]): number | null {
  let x = 0
  let y = 0
  let n = 0
  for (const d of degrees) {
    if (d === null) continue
    x += Math.cos((d * Math.PI) / 180)
    y += Math.sin((d * Math.PI) / 180)
    n++
  }
  if (n === 0 || (Math.abs(x) < 1e-9 && Math.abs(y) < 1e-9)) return null
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

const NUMERIC_FIELDS = ['tempC', 'windKmh', 'gustKmh', 'precipMm', 'snowCm', 'cloudPct', 'freezingM'] as const

function blendHours(models: Record<WeatherModelId, WeatherHour[]>, times: number[]): WeatherHour[] {
  const series = WEATHER_MODELS.map((m) => models[m.id])
  return times.map((time, i) => {
    const hour: WeatherHour = {
      time,
      tempC: null,
      windKmh: null,
      gustKmh: null,
      windDirDeg: circularMean(series.map((s) => s[i]?.windDirDeg ?? null)),
      precipMm: null,
      snowCm: null,
      cloudPct: null,
      freezingM: null,
    }
    for (const f of NUMERIC_FIELDS) hour[f] = median(series.map((s) => s[i]?.[f] ?? null))
    return hour
  })
}

export function parseWeatherForecast(json: unknown, point: ConditionsPoint, fetchedAt: number): WeatherForecast {
  if (typeof json !== 'object' || json === null) throw new Error('Open-Meteo returned no data')
  const doc = json as Record<string, unknown>
  if (doc.error === true) {
    throw new Error(`Open-Meteo: ${typeof doc.reason === 'string' ? doc.reason : 'error'}`)
  }
  const hourly = doc.hourly as Record<string, unknown> | undefined
  const rawTimes = numberArray(hourly?.time)
  if (!hourly || rawTimes.length === 0) throw new Error('Open-Meteo forecast has no hours')
  const times = rawTimes.map((t) => (t === null ? NaN : t * 1000))
  const utcOffsetSeconds = typeof doc.utc_offset_seconds === 'number' ? doc.utc_offset_seconds : 0

  const models = {} as Record<WeatherModelId, WeatherHour[]>
  for (const { id } of WEATHER_MODELS) {
    const get = (name: string) => numberArray(hourly[`${name}_${id}`])
    const temp = get('temperature_2m')
    const wind = get('wind_speed_10m')
    const gust = get('wind_gusts_10m')
    const dir = get('wind_direction_10m')
    const precip = get('precipitation')
    const snow = get('snowfall')
    const cloud = get('cloud_cover')
    const native = get('freezing_level_height')
    const levelT = CONDITIONS_PRESSURE_LEVELS.map((p) => get(`temperature_${p}hPa`))
    const levelZ = CONDITIONS_PRESSURE_LEVELS.map((p) => get(`geopotential_height_${p}hPa`))
    models[id] = times.map((time, i) => {
      let freezing = native[i] ?? null
      if (freezing === null && levelT.some((a) => a[i] != null)) {
        // The free-air column from sea level up, ignoring the point's own
        // (downscaled) height, so a freezing level below the route still reads.
        const level = computeFreezingLevel(
          0,
          null,
          levelZ.map((a) => a[i] ?? null),
          levelT.map((a) => a[i] ?? null),
        )
        freezing = level.belowGround ? FREEZING_AT_SURFACE : level.levelM
      }
      return {
        time,
        tempC: temp[i] ?? null,
        windKmh: wind[i] ?? null,
        gustKmh: gust[i] ?? null,
        windDirDeg: dir[i] ?? null,
        precipMm: precip[i] ?? null,
        snowCm: snow[i] ?? null,
        cloudPct: cloud[i] ?? null,
        freezingM: freezing,
      }
    })
  }
  const valid = times.map((t, i) => (Number.isFinite(t) ? i : -1)).filter((i) => i >= 0)
  for (const { id } of WEATHER_MODELS) models[id] = valid.map((i) => models[id][i])
  const validTimes = valid.map((i) => times[i])
  return { point, utcOffsetSeconds, fetchedAt, models, blend: blendHours(models, validTimes) }
}

export async function fetchWeatherForecast(
  point: ConditionsPoint,
  fetchFn: typeof fetch,
  signal?: AbortSignal,
): Promise<WeatherForecast> {
  const res = await fetchFn(weatherForecastUrl(point), { signal })
  if (!res.ok) throw new Error(`Open-Meteo returned ${res.status}`)
  return parseWeatherForecast(await res.json(), point, Date.now())
}

// 'YYYY-MM-DD' of an instant, in a place `utcOffsetSeconds` from UTC.
export function dayKeyAt(time: number, utcOffsetSeconds: number): string {
  return new Date(time + utcOffsetSeconds * 1000).toISOString().slice(0, 10)
}

// The days the forecast covers, in order.
export function dayKeys(forecast: WeatherForecast): string[] {
  const keys: string[] = []
  for (const h of forecast.blend) {
    const key = dayKeyAt(h.time, forecast.utcOffsetSeconds)
    if (keys[keys.length - 1] !== key) keys.push(key)
  }
  return keys
}

export function hoursForDay(
  hours: readonly WeatherHour[],
  dayKey: string,
  utcOffsetSeconds: number,
): WeatherHour[] {
  return hours.filter((h) => dayKeyAt(h.time, utcOffsetSeconds) === dayKey)
}

export interface WeatherDaySummary {
  tempMinC: number | null
  tempMaxC: number | null
  // The strongest gust, or the strongest sustained wind when no model gives gusts.
  windMaxKmh: number | null
  gustMaxKmh: number | null
  precipMm: number | null
  snowCm: number | null
  freezingMinM: number | null
  freezingMaxM: number | null
}

function extreme(values: (number | null)[], pick: (a: number, b: number) => number): number | null {
  let out: number | null = null
  for (const v of values) if (v !== null) out = out === null ? v : pick(out, v)
  return out
}

function total(values: (number | null)[]): number | null {
  const v = values.filter((x): x is number => x !== null)
  return v.length === 0 ? null : v.reduce((a, b) => a + b, 0)
}

export function summarizeHours(hours: readonly WeatherHour[]): WeatherDaySummary | null {
  if (hours.length === 0) return null
  const pick = <K extends keyof WeatherHour>(k: K) => hours.map((h) => h[k] as number | null)
  return {
    tempMinC: extreme(pick('tempC'), Math.min),
    tempMaxC: extreme(pick('tempC'), Math.max),
    windMaxKmh: extreme(pick('windKmh'), Math.max),
    gustMaxKmh: extreme(pick('gustKmh'), Math.max),
    precipMm: total(pick('precipMm')),
    snowCm: total(pick('snowCm')),
    freezingMinM: extreme(pick('freezingM'), Math.min),
    freezingMaxM: extreme(pick('freezingM'), Math.max),
  }
}
