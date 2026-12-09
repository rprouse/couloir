// Phase 19: the avalanche forecast covering a point, from Avalanche Canada's
// public API (CORS-enabled, no key), fetched from the browser. It also serves
// the bulletins Parks Canada issues. Used only as part of a route's
// conditions, never as a forecast browser (see AGENTS.md).

// Defined with the domain types since the snowpack journal (Phase 25) uses it too.
import type { ElevationBand } from '../../types'
export type { ElevationBand }

export const AVALANCHE_API = 'https://api.avalanche.ca/forecasts/en/products/point'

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

export const COMPASS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']

// The likelihood scale of the Conceptual Model of Avalanche Hazard, least
// likely first. A problem's likelihood is a range of indexes into it.
export const LIKELIHOOD_SCALE = ['Unlikely', 'Possible', 'Likely', 'Very likely', 'Certain']

// Destructive size runs 1 to 5, in half sizes.
export const SIZE_SCALE = [1, 2, 3, 4, 5]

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
  // The forecaster's discussion of the problem, as plain text.
  comment: string
  // In ELEVATION_BANDS order.
  elevations: ElevationBand[]
  // Upper-case compass points in clockwise order from north, e.g. ['N', 'NE'].
  aspects: string[]
  // Readable wording, e.g. 'Possible to likely'.
  likelihood: string | null
  // Indexes into LIKELIHOOD_SCALE, when the wording is on the scale.
  likelihoodRange: { min: number; max: number } | null
  sizeMin: number | null
  sizeMax: number | null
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

const BAND_NAMES: Record<string, ElevationBand> = {
  alp: 'alp',
  alpine: 'alp',
  tln: 'tln',
  treeline: 'tln',
  btl: 'btl',
  'below treeline': 'btl',
}

function parseElevations(raw: unknown): ElevationBand[] {
  const bands = new Set(
    arr(raw).map((e) => {
      const key = (str(obj(e)?.value) ?? display(e) ?? '').toLowerCase().trim()
      return BAND_NAMES[key] ?? BAND_NAMES[(display(e) ?? '').toLowerCase().trim()]
    }),
  )
  return ELEVATION_BANDS.map((b) => b.id).filter((id) => bands.has(id))
}

// The API sends a likelihood such as 'likely_possible' or 'Very Likely'.
// 'unlikely' and 'very likely' come first so 'likely' doesn't match inside them.
const LIKELIHOOD_WORDS = /very[\s_-]*likely|unlikely|possible|likely|certain/g
const LIKELIHOOD_INDEX: Record<string, number> = { unlikely: 0, possible: 1, likely: 2, verylikely: 3, certain: 4 }

export function parseLikelihood(raw: unknown): {
  label: string | null
  range: AvalancheProblem['likelihoodRange']
} {
  const text = str(obj(raw)?.value) ?? display(raw)
  if (!text) return { label: null, range: null }
  const indexes = (text.toLowerCase().match(LIKELIHOOD_WORDS) ?? []).map(
    (w) => LIKELIHOOD_INDEX[w.replace(/[\s_-]/g, '')],
  )
  if (indexes.length === 0) return { label: display(raw) ?? text, range: null }
  const min = Math.min(...indexes)
  const max = Math.max(...indexes)
  const lo = LIKELIHOOD_SCALE[min]
  const label = min === max ? lo : `${lo} to ${LIKELIHOOD_SCALE[max].toLowerCase()}`
  return { label, range: { min, max } }
}

function parseSize(raw: unknown): number | null {
  const n = typeof raw === 'number' ? raw : Number(str(raw) ?? NaN)
  return Number.isFinite(n) && n >= 1 && n <= 5 ? n : null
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
  const likelihood = parseLikelihood(data?.likelihood)
  const sizeMin = parseSize(size?.min)
  const sizeMax = parseSize(size?.max)
  return {
    type,
    comment: htmlToText(p.comment),
    elevations: parseElevations(data?.elevations),
    aspects: COMPASS.filter((c) => aspectValues.has(c)).map((c) => c.toUpperCase()),
    likelihood: likelihood.label,
    likelihoodRange: likelihood.range,
    sizeMin: sizeMin ?? sizeMax,
    sizeMax: sizeMax ?? sizeMin,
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
