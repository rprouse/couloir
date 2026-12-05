import type { SlopeSample } from '../slopeProfile/slopeProfile'
import {
  DEFAULT_TREELINE_BAND,
  describeAspects,
  summarizeAspects,
  topAspects,
  validTreelineBand,
  zoneFor,
} from './aspectSummary'

const band = { lowM: 1900, highM: 2300 }

function sample(
  distanceM: number,
  slopeDeg: number | null,
  aspectDeg: number | null,
  groundM: number | null = 2000,
): SlopeSample {
  return { distanceM, lng: 0, lat: 0, elevationM: 1500, slopeDeg, aspectDeg, groundM }
}

describe('zoneFor', () => {
  it('puts treeline between the two thresholds, low inclusive', () => {
    expect(zoneFor(1899, band)).toBe('below')
    expect(zoneFor(1900, band)).toBe('treeline')
    expect(zoneFor(2299, band)).toBe('treeline')
    expect(zoneFor(2300, band)).toBe('alpine')
  })
})

describe('validTreelineBand', () => {
  it('accepts whole metres with low below high', () => {
    expect(validTreelineBand(DEFAULT_TREELINE_BAND)).toBe(true)
    expect(validTreelineBand({ lowM: 2300, highM: 2300 })).toBe(false)
    expect(validTreelineBand({ lowM: -1, highM: 100 })).toBe(false)
    expect(validTreelineBand({ lowM: 100.5, highM: 200 })).toBe(false)
    expect(validTreelineBand({ lowM: 100, highM: 9001 })).toBe(false)
    expect(validTreelineBand({ lowM: '100', highM: 200 })).toBe(false)
    expect(validTreelineBand(null)).toBe(false)
  })
})

describe('summarizeAspects', () => {
  it('gives each sample half the distance to its neighbours', () => {
    const s = [sample(0, 30, 45), sample(100, 30, 45), sample(200, 30, 0)]
    const summary = summarizeAspects(s, band)
    // NE: 50 + 100; N: 50.
    expect(summary.totalM).toBe(200)
    expect(summary.byAspect[1]).toBe(150)
    expect(summary.byAspect[0]).toBe(50)
    expect(summary.cells.treeline[1]).toBe(150)
  })

  it('skips terrain under 12°, without aspect or without slope', () => {
    const s = [sample(0, 11.9, 45), sample(100, null, null), sample(200, 20, null), sample(300, 12, 180)]
    const summary = summarizeAspects(s, band)
    expect(summary.totalM).toBe(50)
    expect(summary.byAspect[4]).toBe(50)
  })

  it('buckets by ground elevation, falling back to the line Z', () => {
    const s = [sample(0, 30, 90, 2400), sample(100, 30, 90, 1800), sample(200, 30, 90, null)]
    const summary = summarizeAspects(s, band)
    expect(summary.cells.alpine[2]).toBe(50)
    expect(summary.cells.below[2]).toBe(150) // 1800 and the line's 1500
    expect(summary).toMatchObject({ minM: 1500, maxM: 2400 })
  })

  it('is empty without steep terrain', () => {
    const summary = summarizeAspects([sample(0, 5, 0), sample(10, 5, 0)], band)
    expect(summary).toMatchObject({ totalM: 0, minM: null, maxM: null })
    expect(describeAspects(summary)).toBeNull()
    expect(topAspects(summary)).toEqual([])
  })
})

describe('topAspects and describeAspects', () => {
  it('names up to three aspects with 10%+ of the steep distance, largest first', () => {
    // Of 185 m: NE 60, N 57.5, E 42.5, W 15 (8%), S 10 (5%).
    const s = [
      sample(0, 30, 45, 1820), sample(40, 30, 45), sample(80, 30, 0),
      sample(105, 30, 0), sample(130, 30, 90), sample(150, 30, 90),
      sample(170, 30, 270), sample(180, 30, 180, 2310), sample(190, 5, 180),
    ]
    const summary = summarizeAspects(s, band)
    expect(topAspects(summary).map((a) => a.label)).toEqual(['NE', 'N', 'E'])
    expect(describeAspects(summary)).toBe('32% NE · 31% N · 23% E · 1,820–2,310 m')
  })

  it('gives one elevation when the terrain is all at one height', () => {
    const summary = summarizeAspects([sample(0, 30, 0), sample(10, 30, 0)], band)
    expect(describeAspects(summary)).toBe('100% N · 2,000 m')
  })
})
