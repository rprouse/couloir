import { describe, expect, it } from 'vitest'
import type { LineStringZ } from '../../types'
import {
  finishClock,
  formatHours,
  legHours,
  lineProfile,
  manualProfile,
  splitLine,
  totals,
} from './munter'

// Points ~111 m apart heading north, with the given elevations.
function line(elevations: number[]): LineStringZ {
  return {
    type: 'LineString',
    coordinates: elevations.map((z, i) => [-115, 49 + i * 0.001, z]),
  }
}

describe('legHours', () => {
  it('applies the Munter formula with the travel/grade rate', () => {
    // 4 km + 800 m = 12 units; ski up at 4 units/h = 3 h
    expect(legHours({ grade: 'up', travel: 'ski', distance_m: 4000, elevation_m: 800 })).toBeCloseTo(3)
    // ski down at 10 units/h = 1.2 h
    expect(legHours({ grade: 'down', travel: 'ski', distance_m: 4000, elevation_m: 800 })).toBeCloseTo(1.2)
    // hike down at 6, bushwhack at 2
    expect(legHours({ grade: 'down', travel: 'hike', distance_m: 6000, elevation_m: 0 })).toBeCloseTo(1)
    expect(legHours({ grade: 'up', travel: 'bush', distance_m: 1000, elevation_m: 100 })).toBeCloseTo(1)
  })

  it('counts elevation as an absolute change', () => {
    expect(legHours({ grade: 'down', travel: 'ski', distance_m: 0, elevation_m: -500 })).toBeCloseTo(0.5)
  })
})

describe('totals', () => {
  it('sums distance, gain, loss and travel time', () => {
    const t = totals([
      { grade: 'up', travel: 'ski', distance_m: 4000, elevation_m: 800 },
      { grade: 'down', travel: 'ski', distance_m: 4000, elevation_m: 800 },
    ])
    expect(t.distance_m).toBe(8000)
    expect(t.gain_m).toBe(800)
    expect(t.loss_m).toBe(800)
    expect(t.travelHours).toBeCloseTo(4.2)
  })
})

describe('splitLine', () => {
  it('splits a climb and descent at the summit', () => {
    const legs = splitLine(line([1000, 1100, 1200, 1300, 1200, 1100]), 30)
    expect(legs.map((l) => [l.start, l.end, l.grade, l.elevation_m])).toEqual([
      [0, 3, 'up', 300],
      [3, 5, 'down', 200],
    ])
    expect(legs[0].distance_m).toBeGreaterThan(300)
  })

  it('ignores reversals smaller than the threshold', () => {
    const legs = splitLine(line([1000, 1100, 1080, 1200, 1300, 1290, 1100]), 30)
    expect(legs.map((l) => [l.start, l.end, l.grade])).toEqual([
      [0, 4, 'up'],
      [4, 6, 'down'],
    ])
  })

  it('splits on the same reversal when the threshold is lower', () => {
    const legs = splitLine(line([1000, 1100, 1080, 1200]), 10)
    expect(legs.map((l) => l.grade)).toEqual(['up', 'down', 'up'])
  })

  it('handles several laps', () => {
    const legs = splitLine(line([1000, 1500, 1100, 1600, 1000]), 30)
    expect(legs.map((l) => [l.grade, l.elevation_m])).toEqual([
      ['up', 500],
      ['down', 400],
      ['up', 500],
      ['down', 600],
    ])
  })

  it('folds a small tail into the last leg', () => {
    const legs = splitLine(line([1000, 1300, 1290]), 30)
    expect(legs).toHaveLength(1)
    expect(legs[0]).toMatchObject({ start: 0, end: 2, grade: 'up', elevation_m: 290 })
  })

  it('makes one leg of a line flatter than the threshold', () => {
    const legs = splitLine(line([1000, 1010, 1005, 995]), 30)
    expect(legs).toHaveLength(1)
    expect(legs[0]).toMatchObject({ start: 0, end: 3, grade: 'down', elevation_m: 5 })
  })

  it('returns no legs for fewer than two points', () => {
    expect(splitLine(line([1000]), 30)).toEqual([])
  })
})

describe('lineProfile', () => {
  it('colours each point by its leg grade and joins legs at turning points', () => {
    const l = line([1000, 1100, 1200, 1100])
    const legs = splitLine(l, 30)
    const data = lineProfile(l, legs)
    expect(data).toHaveLength(4)
    expect(data.map((d) => [d.up, d.down])).toEqual([
      [1000, null],
      [1100, null],
      [1200, 1200],
      [null, 1100],
    ])
    expect(data.map((d) => d.coord)).toEqual([0, 1, 2, 3])
  })

  it('uses edited grades over the computed ones', () => {
    const l = line([1000, 1100, 1200, 1100])
    const legs = splitLine(l, 30)
    const data = lineProfile(l, legs, ['down', 'down'])
    expect(data.every((d) => d.up === null)).toBe(true)
  })
})

describe('manualProfile', () => {
  it('builds a relative profile from leg boundaries', () => {
    const data = manualProfile([
      { grade: 'up', travel: 'ski', distance_m: 3000, elevation_m: 600 },
      { grade: 'down', travel: 'ski', distance_m: 4000, elevation_m: 600 },
    ])
    expect(data.map((d) => [d.distanceKm, d.elevationM, d.up, d.down])).toEqual([
      [0, 0, 0, null],
      [3, 600, 600, 600],
      [7, 0, null, 0],
    ])
  })

  it('is empty without legs', () => {
    expect(manualProfile([])).toEqual([])
  })
})

describe('formatting', () => {
  it('formats hours as h and m', () => {
    expect(formatHours(4.2)).toBe('4 h 12 m')
    expect(formatHours(0.75)).toBe('45 m')
    expect(formatHours(0)).toBe('0 m')
  })

  it('computes the finish clock, wrapping past midnight', () => {
    expect(finishClock('07:30', 252)).toBe('11:42')
    expect(finishClock('23:00', 90)).toBe('00:30')
    expect(finishClock('', 90)).toBeNull()
    expect(finishClock('25:00', 90)).toBeNull()
  })
})
