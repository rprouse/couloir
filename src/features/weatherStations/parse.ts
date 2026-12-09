import type { StationHour, StationMetric, WxLatest, WxStation, WxStationSummary } from './types'

// Phase 26: parsers for Avalanche Canada's weather station endpoints. Every
// field is checked; a row that doesn't make sense is skipped rather than
// failing the whole answer.

const HOUR_MS = 60 * 60 * 1000
/** Readings older than this don't count as "now" on the map. */
export const LATEST_MAX_AGE_MS = 3 * HOUR_MS
/** How far from exactly 24 h before the latest the base for 24 h snow may be. */
const SNOW24_TOLERANCE_MS = 2 * HOUR_MS

const STATION_TYPES = new Set(['weatherStation', 'snowPillow'])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function text(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null
}

function time(value: unknown): number | null {
  if (typeof value !== 'string') return null
  const ms = Date.parse(value)
  return Number.isFinite(ms) ? ms : null
}

/** `GET https://avalanche.ca/api/wx-stations`. Stations without a usable id, name or position are dropped. */
export function parseWxStations(body: unknown): WxStation[] {
  if (!Array.isArray(body)) return []
  const stations: WxStation[] = []
  for (const raw of body) {
    if (!isRecord(raw)) continue
    const id = text(raw.id)
    const name = text(raw.stationName)
    const lat = num(raw.latitude)
    const lng = num(raw.longitude)
    if (!id || !name || lat === null || lng === null) continue
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) continue
    const type = typeof raw.type === 'string' && STATION_TYPES.has(raw.type)
      ? (raw.type as WxStation['type'])
      : null
    stations.push({
      id,
      avcanId: text(raw.avcanStationId),
      name,
      lat,
      lng,
      elevationM: num(raw.elevation),
      elevationBand: text(raw.elevationBand),
      type,
      owner: text(raw.owner),
    })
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

// Oldest first, one row per hour (a repeated hour keeps the later row).
function tidy(hours: StationHour[]): StationHour[] {
  const byTime = new Map<number, StationHour>()
  for (const h of hours) byTime.set(h.time, h)
  return [...byTime.values()].sort((a, b) => a.time - b.time)
}

/**
 * `GET https://avalanche.ca/api/wx-measurements`: every station's last few
 * days. Returns station id → hours, oldest first.
 */
export function parseWxMeasurementsDump(body: unknown): Map<string, StationHour[]> {
  const out = new Map<string, StationHour[]>()
  if (!Array.isArray(body)) return out
  for (const raw of body) {
    if (!isRecord(raw)) continue
    const id = text(raw.id)
    if (!id || !Array.isArray(raw.hourlyData)) continue
    const hours: StationHour[] = []
    for (const row of raw.hourlyData) {
      if (!isRecord(row)) continue
      const hour = hourFrom(row)
      if (hour) hours.push(hour)
    }
    out.set(id, tidy([...(out.get(id) ?? []), ...hours]))
  }
  return out
}

/**
 * `GET https://weather.prod.avalanche.ca/stations/{id}/measurements`. The live
 * service answers with a bare array (newest first); its docs describe
 * `{ measurements: [...] }`, so both are accepted. Oldest first.
 */
export function parseStationMeasurements(body: unknown): StationHour[] {
  const rows = Array.isArray(body) ? body : isRecord(body) && Array.isArray(body.measurements) ? body.measurements : []
  const hours: StationHour[] = []
  for (const row of rows) {
    if (!isRecord(row)) continue
    const hour = hourFrom(row)
    if (hour) hours.push(hour)
  }
  return tidy(hours)
}

const HOUR_FIELDS = [
  'tempC', 'tempMaxC', 'tempMinC', 'heightCm', 'newSnowCm', 'precipMm',
  'windKmh', 'windDirDeg', 'gustKmh', 'humidityPct', 'sweMm',
] as const satisfies readonly Exclude<keyof StationHour, 'time'>[]

/** Couloir's own server answer (GET /api/weather-stations/:id/hourly), checked the same way. */
export function parseStationHours(body: unknown): StationHour[] {
  if (!Array.isArray(body)) return []
  const hours: StationHour[] = []
  for (const raw of body) {
    if (!isRecord(raw) || num(raw.time) === null) continue
    const hour = { time: raw.time as number } as StationHour
    for (const key of HOUR_FIELDS) hour[key] = num(raw[key])
    hours.push(hour)
  }
  return tidy(hours)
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
 * has any reading at all, which leaves the station off the map.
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

/** Stations and their latest readings, leaving off stations with nothing recent at all. */
export function summariseStations(
  stations: WxStation[],
  hoursById: Map<string, StationHour[]>,
  now: number,
): WxStationSummary[] {
  const out: WxStationSummary[] = []
  for (const station of stations) {
    const latest = summariseHours(hoursById.get(station.id) ?? [], now)
    if (latest) out.push({ ...station, latest })
  }
  return out
}

/** The number on a station's marker: a whole number, or '–' when there isn't one. */
export function stationLabel(station: Pick<WxStationSummary, 'latest'>, metric: StationMetric): string {
  const value = metric === 'temp' ? station.latest?.tempC : station.latest?.snow24Cm
  if (value === null || value === undefined) return '–'
  const rounded = Math.round(value)
  return rounded === 0 ? '0' : String(rounded)
}

/** avalanche.ca's page for a station, built only from a numeric id. */
export function avalancheCaStationUrl(avcanId: string | null): string | null {
  return avcanId !== null && /^\d{1,9}$/.test(avcanId) ? `https://avalanche.ca/weather/stations/${avcanId}` : null
}
