// Phase 25: what the season view shows of the notes: each note's one-line
// summary, the season's totals, and when each avalanche problem was present.
import type { CompassPoint, ElevationBand, SnowpackNote, SnowpackProblem, SnowpackProblemType } from '../../types'
import { COMPASS_POINTS, PROBLEM_SPAN_GAP_DAYS, PROBLEM_TYPES, RED_FLAGS, WIND_SPEEDS } from './snowpackConstants'
import { compareNotes, daysBetween, phaseOf, type SeasonPhase, type SeasonPhaseDates } from './season'

// --- One-line summary ----------------------------------------------------------

export type NoteChipKind = 'snow' | 'temp' | 'wind' | 'problem' | 'flags'

export interface NoteChip {
  kind: NoteChipKind
  text: string
}

const MINUS = '−'

/** A number for display: up to one decimal, with a real minus sign. */
export function formatNumber(n: number): string {
  const rounded = Math.round(n * 10) / 10
  const s = String(Math.abs(rounded))
  return rounded < 0 ? `${MINUS}${s}` : s
}

/** Aspects as runs around the compass: ['N','NE','E'] → 'N–E', all eight → 'all aspects'. */
export function aspectRuns(aspects: readonly CompassPoint[]): string {
  const on = COMPASS_POINTS.map((c) => aspects.includes(c))
  if (on.every(Boolean)) return 'all aspects'
  if (!on.some(Boolean)) return ''
  // Start just after a gap, so a run through north (NW–NE) stays whole.
  const start = on.findIndex((v, i) => v && !on[(i + 7) % 8])
  const runs: string[] = []
  let i = 0
  while (i < 8) {
    const idx = (start + i) % 8
    if (!on[idx]) {
      i += 1
      continue
    }
    let len = 1
    while (i + len < 8 && on[(start + i + len) % 8]) len += 1
    const first = COMPASS_POINTS[idx]
    const last = COMPASS_POINTS[(idx + len - 1) % 8]
    runs.push(len === 1 ? first : `${first}–${last}`)
    i += len
  }
  return runs.join(', ')
}

/** Elevation bands as 'alp', 'alp/tln', or 'all elevations'. */
export function elevationText(elevations: readonly ElevationBand[]): string {
  if (elevations.length === 3) return 'all elevations'
  return elevations.join('/')
}

const PROBLEM_LABELS = new Map(PROBLEM_TYPES.map((p) => [p.id, p.label]))
const WIND_LABELS = new Map(WIND_SPEEDS.map((w) => [w.id, w.label]))

/** 'Wind slab (N–E, alp)'; just the label when no location was given. */
export function problemText(problem: SnowpackProblem): string {
  const where = [aspectRuns(problem.aspects), elevationText(problem.elevations)].filter((s) => s !== '')
  const label = PROBLEM_LABELS.get(problem.type) ?? problem.type
  return where.length === 0 ? label : `${label} (${where.join(', ')})`
}

/** The parts of a note's one-line summary, leaving out empty fields. */
export function noteChips(note: SnowpackNote): NoteChip[] {
  const chips: NoteChip[] = []
  if (note.new_snow_cm !== null) chips.push({ kind: 'snow', text: `❄ ${formatNumber(note.new_snow_cm)} cm` })

  const low = note.temp_low_c
  const high = note.temp_high_c
  if (low !== null && high !== null) chips.push({ kind: 'temp', text: `${formatNumber(low)} / ${formatNumber(high)}°` })
  else if (low !== null) chips.push({ kind: 'temp', text: `low ${formatNumber(low)}°` })
  else if (high !== null) chips.push({ kind: 'temp', text: `high ${formatNumber(high)}°` })

  const speed = note.wind_speed !== null ? WIND_LABELS.get(note.wind_speed) : undefined
  if (speed !== undefined) {
    chips.push({ kind: 'wind', text: note.wind_direction !== null ? `${speed} ${note.wind_direction}` : speed })
  } else if (note.wind_direction !== null) {
    chips.push({ kind: 'wind', text: `Wind ${note.wind_direction}` })
  }

  for (const problem of note.problems) chips.push({ kind: 'problem', text: problemText(problem) })

  const flags = RED_FLAGS.filter((f) => note.red_flags.includes(f.id)).map((f) => f.short)
  if (flags.length > 0) chips.push({ kind: 'flags', text: `⚠ ${flags.join(', ')}` })
  return chips
}

// --- Season totals ---------------------------------------------------------------

export interface PhaseTotals {
  notes: number
  newSnowCm: number
}

export interface SeasonStats {
  notes: number
  totalNewSnowCm: number
  /** The day with the most new snow (several notes on a day add up); null without any. */
  biggestDay: { date: string; cm: number } | null
  /** Distinct days with a red flag. */
  redFlagDays: number
  coldestLow: { date: string; c: number } | null
  phases: Record<SeasonPhase, PhaseTotals>
}

/** New snow per day, summed over the day's notes; days without a reading are absent. */
export function dailyNewSnow(notes: readonly SnowpackNote[]): Map<string, number> {
  const days = new Map<string, number>()
  for (const n of notes) {
    if (n.new_snow_cm === null) continue
    days.set(n.date, (days.get(n.date) ?? 0) + n.new_snow_cm)
  }
  return days
}

/** Totals for one season's notes (see notesInSeason). */
export function seasonStats(notes: readonly SnowpackNote[], phases: SeasonPhaseDates): SeasonStats {
  const phaseTotals: Record<SeasonPhase, PhaseTotals> = {
    fall: { notes: 0, newSnowCm: 0 },
    winter: { notes: 0, newSnowCm: 0 },
    spring: { notes: 0, newSnowCm: 0 },
  }
  let total = 0
  let coldestLow: SeasonStats['coldestLow'] = null
  const flagDays = new Set<string>()

  for (const n of [...notes].sort(compareNotes)) {
    const phase = phaseTotals[phaseOf(n.date, phases)]
    phase.notes += 1
    if (n.new_snow_cm !== null) {
      phase.newSnowCm += n.new_snow_cm
      total += n.new_snow_cm
    }
    if (n.temp_low_c !== null && (coldestLow === null || n.temp_low_c < coldestLow.c)) {
      coldestLow = { date: n.date, c: n.temp_low_c }
    }
    if (n.red_flags.length > 0) flagDays.add(n.date)
  }

  let biggestDay: SeasonStats['biggestDay'] = null
  for (const [date, cm] of dailyNewSnow(notes)) {
    // Earliest day wins a tie.
    if (cm > 0 && (biggestDay === null || cm > biggestDay.cm || (cm === biggestDay.cm && date < biggestDay.date))) {
      biggestDay = { date, cm }
    }
  }

  return {
    notes: notes.length,
    totalNewSnowCm: total,
    biggestDay,
    redFlagDays: flagDays.size,
    coldestLow,
    phases: phaseTotals,
  }
}

// --- Problem spans -----------------------------------------------------------------

export interface ProblemSpan {
  start: string
  end: string
  /** The problem as recorded in the span's last note. */
  latest: SnowpackProblem
}

export interface ProblemRow {
  type: SnowpackProblemType
  spans: ProblemSpan[]
}

/**
 * When each problem type was present, for the season's ribbon. A span joins
 * consecutive days with notes that list the type; it breaks at a day with
 * notes that don't, or after a gap of more than PROBLEM_SPAN_GAP_DAYS. Rows
 * come in PROBLEM_TYPES order, only for types that appear.
 */
export function problemSpans(notes: readonly SnowpackNote[]): ProblemRow[] {
  // The day's notes in order; a type counts as present if any of them lists it.
  const days = new Map<string, SnowpackNote[]>()
  for (const n of [...notes].sort(compareNotes)) {
    const list = days.get(n.date)
    if (list) list.push(n)
    else days.set(n.date, [n])
  }

  const rows: ProblemRow[] = []
  for (const { id: type } of PROBLEM_TYPES) {
    const spans: ProblemSpan[] = []
    let open: ProblemSpan | null = null
    for (const [date, dayNotes] of days) {
      const found = dayNotes
        .map((n) => n.problems.find((p) => p.type === type))
        .filter((p): p is SnowpackProblem => p !== undefined)
      if (found.length === 0) {
        open = null
        continue
      }
      const latest = found[found.length - 1]
      if (open !== null && daysBetween(open.end, date) <= PROBLEM_SPAN_GAP_DAYS) {
        open.end = date
        open.latest = latest
      } else {
        open = { start: date, end: date, latest }
        spans.push(open)
      }
    }
    if (spans.length > 0) rows.push({ type, spans })
  }
  return rows
}
