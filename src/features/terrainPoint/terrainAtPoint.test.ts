import type { DemSampler } from '../../map/dem/demSampler'
import { demCellSizeM, describeAspect, formatLatLng, readTerrainAt } from './terrainAtPoint'

const M_PER_DEG_LAT = 111_320

// Terrain rising to the north at `deg` everywhere, so it faces south.
function planeSampler(deg: number): DemSampler {
  const rise = Math.tan((deg * Math.PI) / 180)
  return { sample: async (pts) => pts.map(([, lat]) => 1000 + (lat - 49.5) * M_PER_DEG_LAT * rise) }
}

describe('readTerrainAt', () => {
  it('reads elevation, slope and aspect of a plane', async () => {
    const t = await readTerrainAt(-116, 49.5, planeSampler(34))
    expect(t).not.toBeNull()
    expect(t!.elevationM).toBeCloseTo(1000, 3)
    expect(t!.slopeDeg).toBeCloseTo(34, 1)
    expect(t!.aspectDeg).toBeCloseTo(180, 1)
    expect([t!.lng, t!.lat]).toEqual([-116, 49.5])
  })

  it('reads one 3×3 stencil in one sampler call', async () => {
    const sample = vi.fn(planeSampler(20).sample)
    const signal = new AbortController().signal
    await readTerrainAt(-116, 49.5, { sample }, signal)
    expect(sample).toHaveBeenCalledTimes(1)
    expect(sample.mock.calls[0][0]).toHaveLength(9)
    expect(sample.mock.calls[0][1]).toBe(signal)
  })

  it('gives flat ground no aspect', async () => {
    const t = await readTerrainAt(-116, 49.5, { sample: async (pts) => pts.map(() => 500) })
    expect(t!.slopeDeg).toBe(0)
    expect(t!.aspectDeg).toBeNull()
  })

  it('returns null when any cell has no DEM data', async () => {
    const sampler: DemSampler = { sample: async (pts) => pts.map((_, i) => (i === 2 ? null : 1000)) }
    expect(await readTerrainAt(-116, 49.5, sampler)).toBeNull()
  })

  it('passes sampler failures on', async () => {
    const sampler: DemSampler = { sample: async () => Promise.reject(new Error('offline')) }
    await expect(readTerrainAt(-116, 49.5, sampler)).rejects.toThrow('offline')
  })
})

describe('demCellSizeM', () => {
  it('is the z12 pixel width at the latitude, to 5 m', () => {
    expect(demCellSizeM(0)).toBe(40)
    expect(demCellSizeM(49.5)).toBe(25)
    expect(demCellSizeM(60)).toBe(20)
  })
  it('never reads under 5 m', () => {
    expect(demCellSizeM(89.99)).toBe(5)
  })
})

describe('formatLatLng', () => {
  it('puts latitude first, to 5 places', () => {
    expect(formatLatLng(49.512345678, -116.1)).toBe('49.51235, -116.10000')
  })
})

describe('describeAspect', () => {
  it('names the sector and bearing in the overlay colour', () => {
    expect(describeAspect(47.4, 30)).toEqual({ label: 'NE · 47°', color: '#F29A38' })
    expect(describeAspect(359.7, 30)).toEqual({ label: 'N · 0°', color: '#E5483D' })
  })
  it('is null on flat ground', () => {
    expect(describeAspect(null, 0)).toBeNull()
    expect(describeAspect(120, 2.9)).toBeNull()
    expect(describeAspect(120, 3)).not.toBeNull()
  })
})
