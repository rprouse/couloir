// Phase 19: the avalanche forecast covering a point, from Avalanche Canada's
// public API (CORS-enabled, no key), fetched from the browser. It also serves
// the bulletins Parks Canada issues. Used only as part of a route's
// conditions, never as a forecast browser (see AGENTS.md).

export const AVALANCHE_API = 'https://api.avalanche.ca/forecasts/en/products/point'

export type ElevationBand = 'alp' | 'tln' | 'btl'

export const ELEVATION_BANDS: { id: ElevationBand; label: string }[] = [
  { id: 'alp', label: 'Alpine' },
  { id: 'tln', label: 'Treeline' },
  { id: 'btl', label: 'Below treeline' },
]

// The North American public avalanche danger scale. Colours are the scale's
// own, so they're literal rather than theme tokens.
export const DANGER_LEVELS: Record<string, { level: number; label: string; color: string; text: string }> = {
  low: { level: 1, label: 'Low', color: '#52BA4A', text: '#0e1014' },
  moderate: { level: 2, label: 'Moderate', color: '#FFF300', text: '#0e1014' },
  considerable: { level: 3, label: 'Considerable', color: '#F79218', text: '#0e1014' },
  high: { level: 4, label: 'High', color: '#EF1C29', text: '#ffffff' },
  extreme: { level: 5, label: 'Extreme', color: '#1A1A1A', text: '#ffffff' },
}

const COMPASS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']

export interface DangerRating {
  // 'low' … 'extreme', or whatever else the bulletin says (e.g. 'norating').
  value: string
  // The bulletin's own wording, e.g. '2 - Moderate' or 'No Rating'.
  label: string
}

export interface DangerDay {
  // 'YYYY-MM-DD' in the bulletin's time zone.
  dayKey: string
  ratings: Partial<Record<ElevationBand, DangerRating>>
}

export interface AvalancheProblem {
  type: string
  elevations: string[]
  // Upper-case compass points in clockwise order from north, e.g. ['N', 'NE'].
  aspects: string[]
  likelihood: string | null
  sizeMin: string | null
  sizeMax: string | null
}

export interface AvalancheForecast {
  id: string
  title: string
  // Who issued it, e.g. 'Avalanche Canada' or 'Parks Canada'.
  owner: string
  // The full bulletin, when it's on a site we trust to link to.
  url: string | null
  issued: string | null
  validUntil: string | null
  timezone: string
  highlights: string
  confidence: string | null
  confidenceStatements: string[]
  days: DangerDay[]
  problems: AvalancheProblem[]
  advice: string[]
  // Out of season or another notice instead of ratings.
  message: string | null
}

export function avalancheForecastUrl(lat: number, lng: number): string {
  const params = new URLSearchParams({ lat: lat.toFixed(4), long: lng.toFixed(4) })
  return `${AVALANCHE_API}?${params.toString()}`
}

// Bulletin text arrives as HTML. Read it as plain text: DOMParser never runs
// scripts, and the result is only ever rendered as text.
export function htmlToText(html: unknown): string {
  if (typeof html !== 'string' || html.trim() === '') return ''
  const marked = html.replace(/<\/(p|li|div|h\d)>|<br\s*\/?>/gi, '$&\n')
  const doc = new DOMParser().parseFromString(marked, 'text/html')
  return (doc.body.textContent ?? '')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0)
    .join('\n')
}

const TRUSTED_HOSTS = ['avalanche.ca', 'pc.gc.ca', 'parks.canada.ca']

export function safeForecastUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:') return null
    const host = u.hostname.toLowerCase()
    return TRUSTED_HOSTS.some((h) => host === h || host.endsWith(`.${h}`)) ? u.toString() : null
  } catch {
    return null
  }
}

// 'YYYY-MM-DD' of an instant in a time zone (UTC if the zone is unknown).
export function dayKeyInZone(iso: string, timeZone: string): string | null {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date)
    const get = (t: string) => parts.find((p) => p.type === t)?.value
    return `${get('year')}-${get('month')}-${get('day')}`
  } catch {
    return date.toISOString().slice(0, 10)
  }
}

type Json = Record<string, unknown>

const obj = (v: unknown): Json | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Json) : null)
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)
// A { value, display } pair's display, else its value.
const display = (v: unknown): string | null => str(obj(v)?.display) ?? str(obj(v)?.value)

function parseDay(raw: unknown, timeZone: string): DangerDay | null {
  const day = obj(raw)
  const date = str(obj(day?.date)?.value)
  const dayKey = date ? dayKeyInZone(date, timeZone) : null
  if (!day || !dayKey) return null
  const ratings: DangerDay['ratings'] = {}
  const byBand = obj(day.ratings)
  for (const { id } of ELEVATION_BANDS) {
    const rating = obj(obj(byBand?.[id])?.rating)
    const value = str(rating?.value)
    if (value) ratings[id] = { value: value.toLowerCase(), label: str(rating?.display) ?? value }
  }
  return { dayKey, ratings }
}

function parseProblem(raw: unknown): AvalancheProblem | null {
  const p = obj(raw)
  const type = display(p?.type)
  if (!p || !type) return null
  const data = obj(p.data)
  const aspectValues = new Set(
    arr(data?.aspects)
      .map((a) => str(obj(a)?.value)?.toLowerCase())
      .filter((a): a is string => a !== undefined),
  )
  const size = obj(data?.expectedSize)
  return {
    type,
    elevations: arr(data?.elevations)
      .map(display)
      .filter((e): e is string => e !== null),
    aspects: COMPASS.filter((c) => aspectValues.has(c)).map((c) => c.toUpperCase()),
    likelihood: display(data?.likelihood),
    sizeMin: str(size?.min),
    sizeMax: str(size?.max),
  }
}

// null: no forecast region covers the point (the API answers with an empty product).
export function parseAvalancheForecast(json: unknown): AvalancheForecast | null {
  const doc = obj(json)
  if (!doc) throw new Error('Avalanche Canada returned no data')
  const id = str(doc.id)
  const report = obj(doc.report)
  if (!id || !report) return null
  const timezone = str(report.timezone) ?? 'America/Vancouver'
  const confidence = obj(report.confidence)
  return {
    id,
    title: str(report.title) ?? 'Avalanche forecast',
    owner: display(doc.owner) ?? 'Avalanche Canada',
    url: safeForecastUrl(doc.url),
    issued: str(report.dateIssued),
    validUntil: str(report.validUntil),
    timezone,
    highlights: htmlToText(report.highlights),
    confidence: display(confidence?.rating),
    confidenceStatements: arr(confidence?.statements)
      .map(str)
      .filter((s): s is string => s !== null),
    days: arr(report.dangerRatings)
      .map((d) => parseDay(d, timezone))
      .filter((d): d is DangerDay => d !== null),
    problems: arr(report.problems)
      .map(parseProblem)
      .filter((p): p is AvalancheProblem => p !== null),
    advice: arr(report.terrainAndTravelAdvice)
      .map((a) => htmlToText(a))
      .filter((a) => a !== ''),
    message: htmlToText(report.message) || null,
  }
}

export function ratingsForDay(forecast: AvalancheForecast, dayKey: string): DangerDay | null {
  return forecast.days.find((d) => d.dayKey === dayKey) ?? null
}

export async function fetchAvalancheForecast(
  lat: number,
  lng: number,
  fetchFn: typeof fetch,
  signal?: AbortSignal,
): Promise<AvalancheForecast | null> {
  const res = await fetchFn(avalancheForecastUrl(lat, lng), { signal })
  if (!res.ok) throw new Error(`Avalanche Canada returned ${res.status}`)
  return parseAvalancheForecast(await res.json())
}
