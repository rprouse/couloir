import type { LineStringZ } from '../../types'
import type { DemSampler } from '../../map/dem/demSampler'
import {
  SLOPE_GENTLE_COLOR,
  resampleLine,
  sampleSlopeProfile,
  slopeRuns,
  stencilPoints,
  stencilSlopeDeg,
  stencilTerrain,
  summarizeSlope,
  type SlopeSample,
} from './slopeProfile'
import { SLOPE_BANDS } from '../../map/slope/slopeBands'

const M_PER_DEG_LAT = 111_320

// Terrain rising to the north at `deg` everywhere.
function planeSampler(deg: number): DemSampler {
  const rise = Math.tan((deg * Math.PI) / 180)
  return { sample: async (pts) => pts.map(([, lat]) => 1000 + (lat - 49.5) * M_PER_DEG_LAT * rise) }
}

// North-facing slope steeper the further east the point is (deg = f(lng)).
function eastwardSampler(degAt: (lng: number) => number): DemSampler {
  return {
    sample: async (pts) =>
      pts.map(([lng, lat]) => {
        const rise = Math.tan((degAt(lng) * Math.PI) / 180)
        return 1000 + (lat - 49.5) * M_PER_DEG_LAT * rise
      }),
  }
}

function sample(distanceM: number, slopeDeg: number | null): SlopeSample {
  return { distanceM, lng: 0, lat: 0, elevationM: 0, slopeDeg, aspectDeg: null, groundM: null }
}

describe('resampleLine', () => {
  it('keeps the vertices and adds points along long legs', () => {
    // ~111 m due north: 6 steps of ~18.5 m at a 20 m step.
    const line: LineStringZ = { type: 'LineString', coordinates: [[-116, 49.5, 1000], [-116, 49.501, 1060]] }
    const pts = resampleLine(line, 20)
    expect(pts).toHaveLength(7)
    expect(pts[0]).toMatchObject({ distanceM: 0, elevationM: 1000 })
    expect(pts[6].lat).toBeCloseTo(49.501, 9)
    expect(pts[6].elevationM).toBeCloseTo(1060)
    expect(pts[3].elevationM).toBeCloseTo(1030)
    expect(pts[6].distanceM).toBeCloseTo(111.2, 0)
  })

  it('returns nothing for an empty line and one point for a single vertex', () => {
    expect(resampleLine({ type: 'LineString', coordinates: [] })).toEqual([])
    expect(resampleLine({ type: 'LineString', coordinates: [[-116, 49.5, 1000]] })).toHaveLength(1)
  })
})

describe('stencilPoints and stencilSlopeDeg', () => {
  it('lays the window out from the north-west, row by row', () => {
    const pts = stencilPoints(-116, 49.5, 15)
    expect(pts).toHaveLength(9)
    expect(pts[4]).toEqual([-116, 49.5])
    expect(pts[0][0]).toBeLessThan(-116) // west
    expect(pts[0][1]).toBeGreaterThan(49.5) // north
    expect(pts[8][0]).toBeGreaterThan(-116)
    expect(pts[8][1]).toBeLessThan(49.5)
  })

  it('reads the angle of a plane', () => {
    const h = 15
    const rise = Math.tan((35 * Math.PI) / 180) * h
    // Rising to the north: the top row is highest.
    const z = [rise, rise, rise, 0, 0, 0, -rise, -rise, -rise]
    expect(stencilSlopeDeg(z, h)).toBeCloseTo(35, 5)
  })

  it('reads the aspect a plane faces', () => {
    // Rising to the north faces south; rising to the east faces west.
    expect(stencilTerrain([10, 10, 10, 0, 0, 0, -10, -10, -10]).aspectDeg).toBeCloseTo(180, 5)
    expect(stencilTerrain([-10, 0, 10, -10, 0, 10, -10, 0, 10]).aspectDeg).toBeCloseTo(270, 5)
    expect(stencilTerrain([0, 0, 0, 0, 0, 0, 0, 0, 0]).aspectDeg).toBeNull()
  })
})

describe('sampleSlopeProfile', () => {
  const line: LineStringZ = { type: 'LineString', coordinates: [[-116, 49.5, 1000], [-115.999, 49.5, 1000]] }

  it('measures the terrain under the line, not the line gradient', async () => {
    // The line runs flat along the contour of a 32° slope.
    const samples = await sampleSlopeProfile(line, planeSampler(32))
    expect(samples.length).toBeGreaterThan(2)
    for (const s of samples) {
      expect(s.slopeDeg).toBeCloseTo(32, 1)
      expect(s.aspectDeg).toBeCloseTo(180, 1)
      expect(s.groundM).toBeCloseTo(1000, 1)
    }
  })

  it('gives null where part of a window has no DEM', async () => {
    const sampler: DemSampler = { sample: async (pts) => pts.map((_, i) => (i === 0 ? null : 1000)) }
    const samples = await sampleSlopeProfile(line, sampler)
    expect(samples[0]).toMatchObject({ slopeDeg: null, aspectDeg: null, groundM: 1000 })
    expect(samples[1].slopeDeg).toBe(0)
  })

  it('passes the abort signal to the sampler', async () => {
    const controller = new AbortController()
    let seen: AbortSignal | undefined
    const sampler: DemSampler = {
      sample: async (pts, signal) => {
        seen = signal
        return pts.map(() => 0)
      },
    }
    await sampleSlopeProfile(line, sampler, controller.signal)
    expect(seen).toBe(controller.signal)
  })

  it('follows changes in steepness along the line', async () => {
    const samples = await sampleSlopeProfile(line, eastwardSampler((lng) => (lng > -115.9995 ? 40 : 10)))
    expect(samples[0].slopeDeg).toBeCloseTo(10, 1)
    expect(samples[samples.length - 1].slopeDeg).toBeCloseTo(40, 1)
  })
})

describe('summarizeSlope', () => {
  it('counts legs at the steeper end and finds the max', () => {
    const s = [sample(0, 10), sample(100, 31), sample(250, 20), sample(400, 12), sample(500, null)]
    // 0–100 (31), 100–250 (31) are 30°+; 250–400 (20) and 400–500 (12) aren't.
    expect(summarizeSlope(s)).toEqual({ steepMeters: 250, maxDeg: 31 })
  })

  it('has no max without data', () => {
    expect(summarizeSlope([sample(0, null), sample(10, null)])).toEqual({ steepMeters: 0, maxDeg: null })
  })
})

describe('slopeRuns', () => {
  it('merges consecutive legs in the same band', () => {
    const s = [sample(0, 5), sample(10, 8), sample(20, 26), sample(30, 27), sample(40, null), sample(50, null)]
    // Legs: 8° (gentle), 26°, 27°, 27° (one end missing), no data.
    expect(slopeRuns(s)).toEqual([
      { start: 0, end: 1, color: SLOPE_GENTLE_COLOR },
      { start: 1, end: 4, color: SLOPE_BANDS[1].color },
      { start: 4, end: 5, color: null },
    ])
  })
})
