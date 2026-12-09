import type { StationHour, StationMetric, WxLatest, WxStation } from './types'

// Phase 26: parsers for weather.prod.avalanche.ca. Every field is checked; a
// row that doesn't make sense is skipped rather than failing the whole answer.

const HOUR_MS = 60 * 60 * 1000
/** Readings older than this don't count as "now" on the map. */
export const LATEST_MAX_AGE_MS = 3 * HOUR_MS
/** How far from exactly 24 h before the latest the base for 24 h snow may be. */
const SNOW24_TOLERANCE_MS = 2 * HOUR_MS

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null
}

function time(value: unknown): number | null {
  if (typeof value !== 'string') return null
  const ms = Date.parse(value)
  return Number.isFinite(ms) ? ms : null
}

/** `GET /stations`. Stations without a whole-number id, a name or a position are dropped. */
export function parseStations(body: unknown): WxStation[] {
  if (!Array.isArray(body)) return []
  const stations: WxStation[] = []
  for (const raw of body) {
    if (!isRecord(raw)) continue
    const id = num(raw.stationId)
    const name = text(raw.name)
    const lat = num(raw.latitude)
    const lng = num(raw.longitude)
    if (id === null || !Number.isInteger(id) || id < 0 || !name || lat === null || lng === null) continue
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) continue
    stations.push({ id: String(id), name, lat, lng, elevationM: num(raw.elevation), source: text(raw.source) })
  }
  return stations
}

function hourFrom(raw: Record<string, unknown>): StationHour | null {
  const at = time(raw.measurementDateTime)
  if (at === null) return null
  return {
    time: at,
    tempC: num(raw.airTempAvg),
    tempMaxC: num(raw.airTempMax),
    tempMinC: num(raw.airTempMin),
    heightCm: num(raw.snowHeight),
    newSnowCm: num(raw.hourlySnow) ?? num(raw.newSnow),
    precipMm: num(raw.hourlyPrecip),
    windKmh: num(raw.windSpeedAvg),
    windDirDeg: num(raw.windDirAvg),
    gustKmh: num(raw.windSpeedGust),
    humidityPct: num(raw.relativeHumidity),
    sweMm: num(raw.snowWaterEquivalent),
  }
}

/**
 * `GET /stations/{id}/measurements`. The live service answers with a bare
 * array (newest first); its docs describe `{ measurements: [...] }`, so both
 * are accepted. Oldest first, one row per hour.
 */
export function parseStationMeasurements(body: unknown): StationHour[] {
  const rows = Array.isArray(body) ? body : isRecord(body) && Array.isArray(body.measurements) ? body.measurements : []
  const byTime = new Map<number, StationHour>()
  for (const row of rows) {
    if (!isRecord(row)) continue
    const hour = hourFrom(row)
    if (hour) byTime.set(hour.time, hour)
  }
  return [...byTime.values()].sort((a, b) => a.time - b.time)
}

function hasReading(h: StationHour): boolean {
  return (Object.keys(h) as (keyof StationHour)[]).some((k) => k !== 'time' && h[k] !== null)
}

function newestWith(hours: StationHour[], pick: (h: StationHour) => number | null): StationHour | null {
  for (let i = hours.length - 1; i >= 0; i--) {
    if (pick(hours[i]) !== null) return hours[i]
  }
  return null
}

/**
 * The map's numbers for one station (hours oldest first). Null when no row
 * has any reading at all.
 *
 * - tempC: the newest air temperature, if no older than LATEST_MAX_AGE_MS.
 * - heightCm: likewise for the height of snow.
 * - snow24Cm: how much the height of snow rose over the 24 h before that
 *   newest height (never below 0). Settlement makes it undercount in a long
 *   storm, as any 24 h snow worked out from the height does.
 */
export function summariseHours(hours: StationHour[], now: number): WxLatest | null {
  let at: number | null = null
  for (let i = hours.length - 1; i >= 0; i--) {
    if (hasReading(hours[i])) {
      at = hours[i].time
      break
    }
  }
  if (at === null) return null

  const fresh = (h: StationHour | null) => (h && now - h.time <= LATEST_MAX_AGE_MS ? h : null)
  const tempRow = fresh(newestWith(hours, (h) => h.tempC))
  const heightRow = fresh(newestWith(hours, (h) => h.heightCm))

  let snow24Cm: number | null = null
  if (heightRow && heightRow.heightCm !== null) {
    const target = heightRow.time - 24 * HOUR_MS
    let base: StationHour | null = null
    for (const h of hours) {
      if (h.heightCm === null || Math.abs(h.time - target) > SNOW24_TOLERANCE_MS) continue
      if (!base || Math.abs(h.time - target) < Math.abs(base.time - target)) base = h
    }
    if (base && base.heightCm !== null) snow24Cm = Math.max(0, heightRow.heightCm - base.heightCm)
  }

  return {
    at,
    tempC: tempRow?.tempC ?? null,
    snow24Cm,
    heightCm: heightRow?.heightCm ?? null,
  }
}

/** A pill's unit, so snow and temperature can't be mistaken for each other. */
export const STATION_LABEL_UNITS: Record<StationMetric, string> = { snow24: ' cm', temp: '°C' }

/**
 * The text on a station's pill: a whole number with its unit ('18 cm',
 * '-6°C'), or a dash with the unit ('– cm') when there isn't one.
 */
export function stationLabel(latest: WxLatest | null | undefined, metric: StationMetric): string {
  const value = metric === 'temp' ? latest?.tempC : latest?.snow24Cm
  const unit = STATION_LABEL_UNITS[metric]
  if (value === null || value === undefined) return `–${unit}`
  const rounded = Math.round(value)
  return `${rounded === 0 ? '0' : String(rounded)}${unit}`
}

/** Whether a label is a dash rather than a value. */
export function isEmptyStationLabel(label: string): boolean {
  return label.startsWith('–')
}

/** avalanche.ca's page for a station, built only from a numeric id. */
export function avalancheCaStationUrl(id: string): string | null {
  return /^\d{1,9}$/.test(id) ? `https://avalanche.ca/weather/stations/${id}` : null
}
