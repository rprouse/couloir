import { dayKeys, type WeatherForecast } from './weatherForecast'

// Phase 19: the days a route's conditions can be shown for.

export const CONDITIONS_DAYS = 7

function localKey(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${m}-${d}`
}

// The forecast's own days (in the route's time zone) when there is one, else
// the next week by this computer's calendar, so the avalanche forecast can
// still be read when the weather failed.
export function conditionsDays(weather: WeatherForecast | null, now = Date.now()): string[] {
  if (weather) {
    const keys = dayKeys(weather)
    if (keys.length > 0) return keys
  }
  const start = new Date(now)
  return Array.from({ length: CONDITIONS_DAYS }, (_, i) =>
    localKey(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)),
  )
}

// 'Today', 'Tomorrow', then 'Mon 7'.
export function dayLabel(dayKey: string, index: number): string {
  if (index === 0) return 'Today'
  if (index === 1) return 'Tomorrow'
  return longDayLabel(dayKey, { weekday: 'short', day: 'numeric' })
}

// 'Monday, December 7' (or the given format) for a 'YYYY-MM-DD' key.
export function longDayLabel(
  dayKey: string,
  options: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric' },
): string {
  const date = new Date(`${dayKey}T12:00:00Z`)
  if (Number.isNaN(date.getTime())) return dayKey
  return date.toLocaleDateString('en-CA', { ...options, timeZone: 'UTC' })
}
