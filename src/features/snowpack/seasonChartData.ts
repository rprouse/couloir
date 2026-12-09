// Phase 25: the data behind the season view's charts. Every chart and the
// problem ribbon share one day axis, so a day sits in the same column in each.
import type { SnowpackNote } from '../../types'
import { addDays, compareNotes, daysBetween, seasonOf, seasonRange, todayLocal } from './season'

export interface ChartDay {
  date: string
  /** New snow summed over the day's notes; null without a reading. */
  newSnow: number | null
  /** Coldest low and warmest high of the day's notes. */
  low: number | null
  high: number | null
  /** [low, high] for the range band, when both are known. */
  range: [number, number] | null
  redFlag: boolean
  /** Ids of the day's notes, in order. */
  noteIds: string[]
}

export interface SeasonChartData {
  start: string
  end: string
  days: ChartDay[]
  /** Days that start a month, for axis ticks. */
  monthTicks: string[]
}

/**
 * One entry per day from the start of the axis to its end. The axis begins
 * at Nov 1 or the season's first note, whichever is earlier, and ends at the
 * last note, or today when today is later and in this season.
 */
export function seasonChartData(notes: readonly SnowpackNote[], season: string, today: string = todayLocal()): SeasonChartData {
  const sorted = [...notes].filter((n) => seasonOf(n.date) === season).sort(compareNotes)
  const range = seasonRange(season)
  const nov1 = `${season.slice(0, 4)}-11-01`
  const first = sorted[0]?.date ?? nov1
  const last = sorted[sorted.length - 1]?.date ?? nov1
  const start = first < nov1 ? first : nov1
  let end = last > start ? last : start
  if (seasonOf(today) === season && today > end) end = today
  if (end > range.end) end = range.end

  const byDate = new Map<string, SnowpackNote[]>()
  for (const n of sorted) {
    const list = byDate.get(n.date)
    if (list) list.push(n)
    else byDate.set(n.date, [n])
  }

  const days: ChartDay[] = []
  const monthTicks: string[] = []
  const count = daysBetween(start, end)
  for (let i = 0; i <= count; i += 1) {
    const date = addDays(start, i)
    if (date.endsWith('-01')) monthTicks.push(date)
    const dayNotes = byDate.get(date) ?? []
    const snow = dayNotes.filter((n) => n.new_snow_cm !== null)
    const lows = dayNotes.map((n) => n.temp_low_c).filter((t): t is number => t !== null)
    const highs = dayNotes.map((n) => n.temp_high_c).filter((t): t is number => t !== null)
    const low = lows.length > 0 ? Math.min(...lows) : null
    const high = highs.length > 0 ? Math.max(...highs) : null
    days.push({
      date,
      newSnow: snow.length > 0 ? snow.reduce((sum, n) => sum + (n.new_snow_cm ?? 0), 0) : null,
      low,
      high,
      range: low !== null && high !== null ? [low, high] : null,
      redFlag: dayNotes.some((n) => n.red_flags.length > 0),
      noteIds: dayNotes.map((n) => n.id),
    })
  }
  return { start, end, days, monthTicks }
}

export interface RibbonSpan {
  left: number   // fraction of the axis width, 0..1
  width: number
}

/** Where a span of days sits on the shared axis: each day is one equal column. */
export function spanPosition(data: Pick<SeasonChartData, 'start' | 'days'>, from: string, to: string): RibbonSpan {
  const n = data.days.length
  const a = Math.max(0, daysBetween(data.start, from))
  const b = Math.min(n - 1, daysBetween(data.start, to))
  return { left: a / n, width: Math.max(1, b - a + 1) / n }
}

/** Red-flag days as single-day spans, for the ribbon's last row. */
export function redFlagDays(data: SeasonChartData): string[] {
  return data.days.filter((d) => d.redFlag).map((d) => d.date)
}

