import { cacheGet, cacheSet } from './conditionsCache'
import { fetchWeatherForecast, type WeatherForecast, type WeatherHour } from './weatherForecast'
import type { ConditionsPoint } from './routePoints'

// The multi-model forecast for one point, through the shared in-memory cache,
// so a route's conditions and the temperature calculator share one answer.

export const weatherCacheKey = (p: ConditionsPoint) =>
  `weather:${p.lat.toFixed(3)},${p.lng.toFixed(3)},${Math.round(p.elevationM)}`

export async function loadPointWeather(
  point: ConditionsPoint,
  fetchFn: typeof fetch,
  signal?: AbortSignal,
): Promise<WeatherForecast> {
  const key = weatherCacheKey(point)
  const cached = cacheGet<WeatherForecast>(key)
  if (cached !== undefined) return cached
  const data = await fetchWeatherForecast(point, fetchFn, signal)
  cacheSet(key, data)
  return data
}

/** The hour nearest `time` (within 90 min), or null. */
export function hourNearest(hours: readonly WeatherHour[], time: number): WeatherHour | null {
  let best: WeatherHour | null = null
  let bestDiff = 90 * 60 * 1000
  for (const h of hours) {
    const diff = Math.abs(h.time - time)
    if (diff <= bestDiff) {
      bestDiff = diff
      best = h
    }
  }
  return best
}
