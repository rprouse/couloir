import type { LineStringZ } from '../../types'
import { cumulativeDistanceMeters } from '../../utils/geo'

// Munter method: 1 unit per km of travel plus 1 unit per 100 m of elevation
// change, divided by a rate (units per hour) for the travel mode and grade.
//   time [h] = (distance [km] + elevation [m] / 100) / rate

export type TravelMode = 'hike' | 'ski' | 'bush'
export type Grade = 'up' | 'down'

export const TRAVEL_MODES: readonly TravelMode[] = ['hike', 'ski', 'bush']
export const GRADES: readonly Grade[] = ['up', 'down']

export const TRAVEL_LABELS: Record<TravelMode, string> = {
  hike: 'Hiking',
  ski: 'Skiing',
  bush: 'Bushwhacking',
}
export const GRADE_LABELS: Record<Grade, string> = { up: 'Uphill', down: 'Downhill' }

export const MUNTER_RATES: Record<TravelMode, Record<Grade, number>> = {
  hike: { up: 4, down: 6 },
  ski: { up: 4, down: 10 },
  bush: { up: 2, down: 2 },
}

export const DEFAULT_TRAVEL: TravelMode = 'ski'

// Reversals smaller than this are treated as noise when splitting a line.
export const SPLIT_THRESHOLD_DEFAULT_M = 30
export const SPLIT_THRESHOLD_MIN_M = 5
export const SPLIT_THRESHOLD_MAX_M = 300

export interface LegInput {
  grade: Grade
  travel: TravelMode
  distance_m: number
  /** Absolute elevation change over the leg. */
  elevation_m: number
}

export function legUnits(leg: Pick<LegInput, 'distance_m' | 'elevation_m'>): number {
  return Math.max(0, leg.distance_m) / 1000 + Math.abs(leg.elevation_m) / 100
}

export function legHours(leg: LegInput): number {
  return legUnits(leg) / MUNTER_RATES[leg.travel][leg.grade]
}

/** A stretch of a line between two turning points. */
export interface LineLeg {
  /** Coordinate indices, inclusive. */
  start: number
  end: number
  grade: Grade
  distance_m: number
  elevation_m: number
}

// Splits a line into alternating uphill and downhill legs at its high and low
// points. A reversal only counts once it exceeds `thresholdM`, so GPS and DEM
// noise don't create tiny legs. Elevation per leg is the net change between its
// turning points. A line that never moves more than the threshold is one leg,
// graded by its net change.
export function splitLine(line: LineStringZ, thresholdM: number): LineLeg[] {
  const coords = line.coordinates
  const n = coords.length
  if (n < 2) return []
  const z = (i: number) => coords[i][2]
  const threshold = Math.max(0, thresholdM)

  const pivots: number[] = [0]
  let dir: 1 | -1 | 0 = 0
  let ext = 0 // index of the running extreme in the current direction
  let hi = 0
  let lo = 0

  for (let i = 1; i < n; i++) {
    const zi = z(i)
    if (dir === 0) {
      if (zi > z(hi)) hi = i
      if (zi < z(lo)) lo = i
      if (z(hi) - z(lo) >= threshold && z(hi) !== z(lo)) {
        // Whichever extreme came last sets the direction; a small move the
        // other way before it is absorbed into this first leg.
        dir = hi > lo ? 1 : -1
        ext = dir === 1 ? hi : lo
      }
      continue
    }
    if (dir === 1) {
      if (zi >= z(ext)) ext = i
      else if (z(ext) - zi >= threshold) {
        pivots.push(ext)
        dir = -1
        ext = i
      }
    } else {
      if (zi <= z(ext)) ext = i
      else if (zi - z(ext) >= threshold) {
        pivots.push(ext)
        dir = 1
        ext = i
      }
    }
  }

  // Close the last leg at the running extreme, then run to the end of the
  // line. A tail smaller than the threshold joins the last leg instead.
  const last = n - 1
  if (dir !== 0 && ext !== last && Math.abs(z(last) - z(ext)) >= threshold) {
    pivots.push(ext)
  }
  pivots.push(last)

  const dist = cumulativeDistanceMeters(line)
  const legs: LineLeg[] = []
  for (let k = 1; k < pivots.length; k++) {
    const start = pivots[k - 1]
    const end = pivots[k]
    if (end <= start) continue
    const dz = z(end) - z(start)
    legs.push({
      start,
      end,
      grade: dz < 0 ? 'down' : 'up',
      distance_m: dist[end] - dist[start],
      elevation_m: Math.abs(dz),
    })
  }
  return legs
}

export interface MunterTotals {
  distance_m: number
  gain_m: number
  loss_m: number
  travelHours: number
}

export function totals(legs: readonly LegInput[]): MunterTotals {
  const out: MunterTotals = { distance_m: 0, gain_m: 0, loss_m: 0, travelHours: 0 }
  for (const leg of legs) {
    out.distance_m += Math.max(0, leg.distance_m)
    if (leg.grade === 'up') out.gain_m += Math.abs(leg.elevation_m)
    else out.loss_m += Math.abs(leg.elevation_m)
    out.travelHours += legHours(leg)
  }
  return out
}

/** One chart point. `up`/`down` hold the elevation when the point is on a leg of that grade (both at a turning point between them). */
export interface ProfileDatum {
  distanceKm: number
  elevationM: number
  up: number | null
  down: number | null
  /** Index of the leg this point belongs to (the later leg at a turning point). */
  leg: number
  /** Coordinate index for line profiles; null for manual legs. */
  coord: number | null
}

// Chart series for a line split into legs: every coordinate, coloured by the
// grade of the leg it sits on. Grades come from `grades` (the user's edits),
// falling back to the leg's own.
export function lineProfile(
  line: LineStringZ,
  legs: readonly LineLeg[],
  grades: readonly Grade[] = legs.map((l) => l.grade),
): ProfileDatum[] {
  if (legs.length === 0) return []
  const dist = cumulativeDistanceMeters(line)
  const out: ProfileDatum[] = []
  legs.forEach((leg, k) => {
    const grade = grades[k] ?? leg.grade
    // The first point of every leg after the first is shared with the
    // previous one: mark it with both grades so the two series join.
    for (let i = leg.start; i <= leg.end; i++) {
      const elevationM = line.coordinates[i][2]
      if (i === leg.start && k > 0) {
        const prev = out[out.length - 1]
        prev.up = grade === 'up' ? elevationM : prev.up
        prev.down = grade === 'down' ? elevationM : prev.down
        prev.leg = k
        continue
      }
      out.push({
        distanceKm: dist[i] / 1000,
        elevationM,
        up: grade === 'up' ? elevationM : null,
        down: grade === 'down' ? elevationM : null,
        leg: k,
        coord: i,
      })
    }
  })
  return out
}

// Chart series for manual legs: a relative elevation starting at 0, one point
// per leg boundary.
export function manualProfile(legs: readonly LegInput[]): ProfileDatum[] {
  if (legs.length === 0) return []
  let distanceKm = 0
  let elevationM = 0
  const first = legs[0].grade
  const out: ProfileDatum[] = [
    {
      distanceKm,
      elevationM,
      up: first === 'up' ? 0 : null,
      down: first === 'down' ? 0 : null,
      leg: 0,
      coord: null,
    },
  ]
  legs.forEach((leg, k) => {
    distanceKm += Math.max(0, leg.distance_m) / 1000
    elevationM += leg.grade === 'up' ? Math.abs(leg.elevation_m) : -Math.abs(leg.elevation_m)
    const point: ProfileDatum = {
      distanceKm,
      elevationM,
      up: leg.grade === 'up' ? elevationM : null,
      down: leg.grade === 'down' ? elevationM : null,
      leg: k,
      coord: null,
    }
    // The boundary also starts the next leg: give it that grade too.
    const next = legs[k + 1]
    if (next?.grade === 'up') point.up = elevationM
    if (next?.grade === 'down') point.down = elevationM
    out.push(point)
  })
  // The start point carries the first leg's grade; a boundary point carries
  // both, so each leg is drawn from its start to its end.
  return out
}

// "2 h 05 m" / "45 m", as in the original calculator.
export function formatHours(hours: number): string {
  const mins = Math.round(Math.max(0, hours) * 60)
  const h = Math.floor(mins / 60)
  const m = mins % 60
  if (h > 0) return `${h} h ${String(m).padStart(2, '0')} m`
  return `${m} m`
}

// Clock time `minutes` after `start` ("HH:MM", 24 h), wrapping past midnight.
// Null when `start` isn't a valid time.
export function finishClock(start: string, minutes: number): string | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(start)
  if (!match) return null
  const h = Number(match[1])
  const m = Number(match[2])
  if (h > 23 || m > 59) return null
  const total = (((h * 60 + m + Math.round(minutes)) % 1440) + 1440) % 1440
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}
