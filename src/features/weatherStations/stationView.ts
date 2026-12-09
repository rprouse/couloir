import type { StationHour, WxStation } from './types'

// Phase 26: formatting for a station's panel.

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const

export function compassPoint(degrees: number): string {
  const index = Math.round((((degrees % 360) + 360) % 360) / 45) % 8
  return COMPASS[index]
}

const BANDS: Record<string, string> = {
  ALP: 'Alpine',
  TL: 'Treeline',
  BTL_HIGH: 'Below treeline (upper)',
  BTL_LOW: 'Below treeline (lower)',
}

export function elevationBandLabel(band: string | null): string | null {
  if (band === null) return null
  return BANDS[band] ?? band
}

export function stationTypeLabel(type: WxStation['type']): string {
  return type === 'snowPillow' ? 'Snow pillow' : 'Weather station'
}

export interface HourColumn {
  key: Exclude<keyof StationHour, 'time'>
  label: string
  unit: string
  digits: number
  /** Shown as a compass point rather than a number. */
  compass?: boolean
}

// The station page's columns, in its order. A column with no value anywhere
// in the span is left out (stations report different things).
export const HOUR_COLUMNS: readonly HourColumn[] = [
  { key: 'heightCm', label: 'Snow height', unit: 'cm', digits: 0 },
  { key: 'newSnowCm', label: 'New snow', unit: 'cm', digits: 1 },
  { key: 'sweMm', label: 'SWE', unit: 'mm', digits: 0 },
  { key: 'tempC', label: 'Temp', unit: '°C', digits: 1 },
  { key: 'tempMaxC', label: 'Max', unit: '°C', digits: 1 },
  { key: 'tempMinC', label: 'Min', unit: '°C', digits: 1 },
  { key: 'humidityPct', label: 'RH', unit: '%', digits: 0 },
  { key: 'windKmh', label: 'Wind', unit: 'km/h', digits: 0 },
  { key: 'windDirDeg', label: 'Dir', unit: '', digits: 0, compass: true },
  { key: 'gustKmh', label: 'Gust', unit: 'km/h', digits: 0 },
  { key: 'precipMm', label: 'Precip', unit: 'mm', digits: 1 },
]

export function columnsWithData(hours: StationHour[]): HourColumn[] {
  return HOUR_COLUMNS.filter((c) => hours.some((h) => h[c.key] !== null))
}

export function cellText(hour: StationHour, column: HourColumn): string {
  const value = hour[column.key]
  if (value === null) return '—'
  if (column.compass) return compassPoint(value)
  const text = value.toFixed(column.digits)
  // No "-0.0".
  return Number(text) === 0 ? (0).toFixed(column.digits) : text
}

/** The newest hour that has a value for `key`, or null. */
export function newestValue(hours: StationHour[], key: Exclude<keyof StationHour, 'time'>): StationHour | null {
  for (let i = hours.length - 1; i >= 0; i--) {
    if (hours[i][key] !== null) return hours[i]
  }
  return null
}

/** "12 min ago", "3 h ago", "2 days ago". */
export function ageText(at: number, now: number): string {
  const minutes = Math.max(0, Math.round((now - at) / 60_000))
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} h ago`
  return `${Math.round(hours / 24)} days ago`
}
