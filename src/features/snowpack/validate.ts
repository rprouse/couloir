// Phase 25: the one check every snowpack note and season goes through: the
// server's PUT routes, the backup reader and the note dialog. It returns a
// clean copy (unknown keys dropped, lists de-duplicated and in display order,
// notes trimmed) or throws an error naming the field.
import type {
  CompassPoint,
  ElevationBand,
  RedFlag,
  SnowpackNote,
  SnowpackProblem,
  SnowpackProblemType,
  SnowpackSeason,
  WindSpeed,
} from '../../types'
import {
  COMPASS_POINTS,
  NEW_SNOW_MAX_CM,
  NOTES_MAX_LENGTH,
  PROBLEM_TYPES,
  RED_FLAGS,
  TEMP_MAX_C,
  TEMP_MIN_C,
  WIND_SPEEDS,
} from './snowpackConstants'
import { isDateKey, isSeasonKey, seasonRange } from './season'

const ELEVATION_ORDER: readonly ElevationBand[] = ['alp', 'tln', 'btl']
const PROBLEM_IDS: readonly SnowpackProblemType[] = PROBLEM_TYPES.map((p) => p.id)
const WIND_IDS: readonly WindSpeed[] = WIND_SPEEDS.map((w) => w.id)
const RED_FLAG_IDS: readonly RedFlag[] = RED_FLAGS.map((f) => f.id)

/** A note or season that can't be saved. `field` names the offending key. */
export class SnowpackNoteError extends Error {
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message)
    this.name = 'SnowpackNoteError'
  }
}

function fail(field: string, message: string): never {
  throw new SnowpackNoteError(field, message)
}

function record(raw: unknown, field: string): Record<string, unknown> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) fail(field, `${field} must be an object`)
  return raw as Record<string, unknown>
}

function text(raw: unknown, field: string): string {
  if (typeof raw !== 'string' || raw.trim() === '') fail(field, `${field} is required`)
  return raw
}

function date(raw: unknown, field: string): string {
  if (!isDateKey(raw)) fail(field, `${field} must be a date (YYYY-MM-DD)`)
  return raw
}

function optionalNumber(raw: unknown, field: string, min: number, max: number): number | null {
  if (raw === null || raw === undefined) return null
  if (typeof raw !== 'number' || !Number.isFinite(raw)) fail(field, `${field} must be a number`)
  if (raw < min || raw > max) fail(field, `${field} must be between ${min} and ${max}`)
  return raw
}

function optionalOneOf<T extends string>(raw: unknown, field: string, allowed: readonly T[]): T | null {
  if (raw === null || raw === undefined) return null
  if (!allowed.includes(raw as T)) fail(field, `${field} must be one of ${allowed.join(', ')}`)
  return raw as T
}

/** A list of allowed values, de-duplicated and returned in `order`. */
function subset<T extends string>(raw: unknown, field: string, order: readonly T[]): T[] {
  if (raw === null || raw === undefined) return []
  if (!Array.isArray(raw)) fail(field, `${field} must be a list`)
  const chosen = new Set<T>()
  for (const value of raw) {
    if (!order.includes(value as T)) fail(field, `${field} has an unknown value: ${String(value)}`)
    chosen.add(value as T)
  }
  return order.filter((v) => chosen.has(v))
}

function parseProblem(raw: unknown, index: number): SnowpackProblem {
  const field = `problems[${index}]`
  const p = record(raw, field)
  if (!PROBLEM_IDS.includes(p.type as SnowpackProblemType)) {
    fail(field, `${field}.type must be one of ${PROBLEM_IDS.join(', ')}`)
  }
  return {
    type: p.type as SnowpackProblemType,
    aspects: subset<CompassPoint>(p.aspects, `${field}.aspects`, COMPASS_POINTS),
    elevations: subset<ElevationBand>(p.elevations, `${field}.elevations`, ELEVATION_ORDER),
  }
}

function parseProblems(raw: unknown): SnowpackProblem[] {
  if (raw === null || raw === undefined) return []
  if (!Array.isArray(raw)) fail('problems', 'problems must be a list')
  const problems = raw.map(parseProblem)
  const seen = new Set<SnowpackProblemType>()
  for (const p of problems) {
    if (seen.has(p.type)) fail('problems', `problems lists ${p.type} more than once`)
    seen.add(p.type)
  }
  return problems
}

/** Checks a note and returns a clean copy. Throws SnowpackNoteError. */
export function parseSnowpackNote(raw: unknown): SnowpackNote {
  const n = record(raw, 'note')
  const notes = text(n.notes, 'notes').trim()
  if (notes.length > NOTES_MAX_LENGTH) fail('notes', `notes must be at most ${NOTES_MAX_LENGTH} characters`)

  const tempLow = optionalNumber(n.temp_low_c, 'temp_low_c', TEMP_MIN_C, TEMP_MAX_C)
  const tempHigh = optionalNumber(n.temp_high_c, 'temp_high_c', TEMP_MIN_C, TEMP_MAX_C)
  if (tempLow !== null && tempHigh !== null && tempLow > tempHigh) {
    fail('temp_low_c', 'the low must not be above the high')
  }

  const windSpeed = optionalOneOf(n.wind_speed, 'wind_speed', WIND_IDS)
  const windDirection = optionalOneOf(n.wind_direction, 'wind_direction', COMPASS_POINTS)

  return {
    id: text(n.id, 'id'),
    user_id: text(n.user_id, 'user_id'),
    date: date(n.date, 'date'),
    notes,
    new_snow_cm: optionalNumber(n.new_snow_cm, 'new_snow_cm', 0, NEW_SNOW_MAX_CM),
    temp_low_c: tempLow,
    temp_high_c: tempHigh,
    wind_speed: windSpeed,
    // Calm air has no direction.
    wind_direction: windSpeed === 'calm' ? null : windDirection,
    problems: parseProblems(n.problems),
    red_flags: subset<RedFlag>(n.red_flags, 'red_flags', RED_FLAG_IDS),
    created_at: text(n.created_at, 'created_at'),
    updated_at: text(n.updated_at, 'updated_at'),
  }
}

/** Checks a season's phase dates and returns a clean copy. Throws SnowpackNoteError. */
export function parseSnowpackSeason(raw: unknown): SnowpackSeason {
  const s = record(raw, 'season')
  if (!isSeasonKey(s.season)) fail('season', 'season must be a season name such as 2026-27')
  const season = s.season
  const winter = date(s.winter_starts, 'winter_starts')
  const spring = date(s.spring_starts, 'spring_starts')
  const { start, end } = seasonRange(season)
  if (winter < start || winter > end) fail('winter_starts', `winter must start within ${season}`)
  if (spring < start || spring > end) fail('spring_starts', `spring must start within ${season}`)
  if (winter >= spring) fail('spring_starts', 'spring must start after winter')
  return {
    season,
    user_id: text(s.user_id, 'user_id'),
    winter_starts: winter,
    spring_starts: spring,
    created_at: text(s.created_at, 'created_at'),
    updated_at: text(s.updated_at, 'updated_at'),
  }
}
