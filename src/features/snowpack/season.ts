// Phase 25: seasons and their phases. A season runs from Aug 1 to Jul 31 and
// is named by its two years ('2026-27'). Fall, winter and spring are split by
// two dates per season: the defaults below, or the user's own (SnowpackSeason).
// Dates are local calendar dates as 'YYYY-MM-DD'; the arithmetic runs in UTC
// so daylight saving never shifts a day.
import type { SnowpackNote, SnowpackSeason } from '../../types'

export type SeasonPhase = 'fall' | 'winter' | 'spring'

export const SEASON_PHASES: readonly { id: SeasonPhase; label: string }[] = [
  { id: 'fall', label: 'Fall' },
  { id: 'winter', label: 'Winter' },
  { id: 'spring', label: 'Spring' },
]

export type SeasonPhaseDates = Pick<SnowpackSeason, 'winter_starts' | 'spring_starts'>

const SEASON_START_MONTH = 8 // August
const DEFAULT_WINTER_STARTS = '12-15'
const DEFAULT_SPRING_STARTS = '03-21'
const DAY_MS = 86_400_000

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/
const SEASON_KEY = /^(\d{4})-(\d{2})$/

/** True for a real calendar date written 'YYYY-MM-DD'. */
export function isDateKey(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const m = DATE_KEY.exec(value)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const date = new Date(Date.UTC(y, mo - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d
}

/** True for a season name such as '2026-27' (the second year follows the first). */
export function isSeasonKey(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const m = SEASON_KEY.exec(value)
  if (!m) return false
  return (Number(m[1]) + 1) % 100 === Number(m[2])
}

function seasonName(startYear: number): string {
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`
}

function startYearOf(season: string): number {
  return Number(season.slice(0, 4))
}

/** The season a date falls in: '2026-12-08' → '2026-27', '2027-07-31' → '2026-27'. */
export function seasonOf(date: string): string {
  const year = Number(date.slice(0, 4))
  const month = Number(date.slice(5, 7))
  return seasonName(month >= SEASON_START_MONTH ? year : year - 1)
}

/** First and last day of a season. */
export function seasonRange(season: string): { start: string; end: string } {
  const y = startYearOf(season)
  return { start: `${y}-08-01`, end: `${y + 1}-07-31` }
}

/** The phase dates a season has until the user changes them. */
export function defaultSeason(season: string): SeasonPhaseDates {
  const y = startYearOf(season)
  return {
    winter_starts: `${y}-${DEFAULT_WINTER_STARTS}`,
    spring_starts: `${y + 1}-${DEFAULT_SPRING_STARTS}`,
  }
}

/** The stored dates for a season, else the defaults. */
export function phaseDatesFor(season: string, stored: readonly SnowpackSeason[]): SeasonPhaseDates {
  const row = stored.find((s) => s.season === season)
  return row ? { winter_starts: row.winter_starts, spring_starts: row.spring_starts } : defaultSeason(season)
}

/** Which phase a date is in. Each start date belongs to the phase it starts. */
export function phaseOf(date: string, phases: SeasonPhaseDates): SeasonPhase {
  if (date >= phases.spring_starts) return 'spring'
  if (date >= phases.winter_starts) return 'winter'
  return 'fall'
}

/** Today's local date as 'YYYY-MM-DD'. */
export function todayLocal(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

function toUtcMs(date: string): number {
  return Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)))
}

/** The date n days after (or before, when negative) another. */
export function addDays(date: string, n: number): string {
  return new Date(toUtcMs(date) + n * DAY_MS).toISOString().slice(0, 10)
}

/** Whole days from a to b (negative when b is earlier). */
export function daysBetween(a: string, b: string): number {
  return Math.round((toUtcMs(b) - toUtcMs(a)) / DAY_MS)
}

/** Notes in date order; several on one day in the order they were written. */
export function compareNotes(a: SnowpackNote, b: SnowpackNote): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1
  if (a.created_at !== b.created_at) return a.created_at < b.created_at ? -1 : 1
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

/** One season's notes, in date order. */
export function notesInSeason(notes: readonly SnowpackNote[], season: string): SnowpackNote[] {
  return notes.filter((n) => seasonOf(n.date) === season).sort(compareNotes)
}

/** Every season with a note, plus the current one, newest first. */
export function seasonsWithNotes(notes: readonly SnowpackNote[], today: string = todayLocal()): string[] {
  const seasons = new Set(notes.map((n) => seasonOf(n.date)))
  seasons.add(seasonOf(today))
  return [...seasons].sort().reverse()
}

/** Each phase's first and last day in a season. */
export function phaseRanges(
  season: string,
  phases: SeasonPhaseDates,
): Record<SeasonPhase, { start: string; end: string }> {
  const { start, end } = seasonRange(season)
  return {
    fall: { start, end: addDays(phases.winter_starts, -1) },
    winter: { start: phases.winter_starts, end: addDays(phases.spring_starts, -1) },
    spring: { start: phases.spring_starts, end },
  }
}

/** A date for display in the viewer's locale, e.g. 'Sat, Dec 14' or 'Dec 14'. */
export function formatDay(date: string, options: { weekday?: boolean; year?: boolean } = {}): string {
  const d = new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)))
  return d.toLocaleDateString(undefined, {
    weekday: options.weekday ? 'short' : undefined,
    month: 'short',
    day: 'numeric',
    year: options.year ? 'numeric' : undefined,
  })
}

/** '2026-27' → '2026–27', for display. */
export function seasonLabel(season: string): string {
  return season.replace('-', '–')
}
