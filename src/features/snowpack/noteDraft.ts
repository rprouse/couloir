// Phase 25: the note dialog's form state. Number inputs stay as typed text
// until save, so a half-typed "-" isn't lost; parseSnowpackNote has the last
// word on what's valid.
import type { CompassPoint, RedFlag, SnowpackNote, SnowpackProblem, WindSpeed } from '../../types'
import type { SnowpackNoteFields } from '../../store/snowpack'
import { PROBLEM_TYPES } from './snowpackConstants'
import { SnowpackNoteError } from './validate'

export interface NoteDraft {
  date: string
  notes: string
  newSnow: string
  low: string
  high: string
  windSpeed: WindSpeed | null
  windDirection: CompassPoint | null
  problems: SnowpackProblem[]
  redFlags: RedFlag[]
}

export function emptyDraft(date: string): NoteDraft {
  return {
    date,
    notes: '',
    newSnow: '',
    low: '',
    high: '',
    windSpeed: null,
    windDirection: null,
    problems: [],
    redFlags: [],
  }
}

const numberText = (n: number | null): string => (n === null ? '' : String(n))

export function draftFromNote(note: SnowpackNote): NoteDraft {
  return {
    date: note.date,
    notes: note.notes,
    newSnow: numberText(note.new_snow_cm),
    low: numberText(note.temp_low_c),
    high: numberText(note.temp_high_c),
    windSpeed: note.wind_speed,
    windDirection: note.wind_direction,
    problems: note.problems.map((p) => ({ ...p, aspects: [...p.aspects], elevations: [...p.elevations] })),
    redFlags: [...note.red_flags],
  }
}

/** '' → null; a typed minus sign or decimal comma is accepted. Junk becomes NaN, which the check refuses. */
export function parseNumberText(text: string): number | null {
  const t = text.trim().replace(/[−–]/g, '-').replace(',', '.')
  if (t === '') return null
  return Number(t)
}

export function draftToFields(d: NoteDraft): SnowpackNoteFields {
  return {
    date: d.date,
    notes: d.notes,
    new_snow_cm: parseNumberText(d.newSnow),
    temp_low_c: parseNumberText(d.low),
    temp_high_c: parseNumberText(d.high),
    wind_speed: d.windSpeed,
    wind_direction: d.windSpeed === 'calm' ? null : d.windDirection,
    problems: d.problems,
    red_flags: d.redFlags,
  }
}

export function draftsEqual(a: NoteDraft, b: NoteDraft): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/** Where a field error shows in the dialog. Problem errors go to that problem's card. */
export type DraftErrorKey = 'date' | 'notes' | 'newSnow' | 'low' | 'high' | 'wind' | 'redFlags' | 'problems' | `problem-${number}`

export interface DraftError {
  key: DraftErrorKey
  message: string
}

const FIELD_LABELS: Record<string, [DraftErrorKey, string]> = {
  date: ['date', 'Date'],
  notes: ['notes', 'Notes'],
  new_snow_cm: ['newSnow', 'New snow'],
  temp_low_c: ['low', 'Low'],
  temp_high_c: ['high', 'High'],
  wind_speed: ['wind', 'Wind speed'],
  wind_direction: ['wind', 'Wind direction'],
  red_flags: ['redFlags', 'Red flags'],
  problems: ['problems', 'Problems'],
}

const PROBLEM_FIELD = /^problems\[(\d+)\](?:\.(\w+))?/

/** A check failure in the dialog's words, placed by the field it's about. */
export function draftError(err: SnowpackNoteError): DraftError {
  const problem = PROBLEM_FIELD.exec(err.field)
  if (problem) {
    const what = problem[2] === 'aspects' ? 'Aspects' : problem[2] === 'elevations' ? 'Elevations' : 'Problem type'
    return { key: `problem-${Number(problem[1])}`, message: `${what} ${err.message.replace(/^\S+\s/, '')}` }
  }
  const entry = FIELD_LABELS[err.field]
  if (entry) {
    const [key, label] = entry
    const message = err.message.startsWith(err.field) ? label + err.message.slice(err.field.length) : err.message
    return { key, message: capitalize(message) }
  }
  return { key: 'notes', message: capitalize(err.message) }
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export const PROBLEM_LABELS = new Map(PROBLEM_TYPES.map((p) => [p.id, p.label]))
