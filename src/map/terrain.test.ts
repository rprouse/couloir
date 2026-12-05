import { queryElevation } from './terrain'

function terrainMap(scaled: number | null, exaggeration: number | null = 1) {
  return {
    queryTerrainElevation: vi.fn(() => scaled),
    getTerrain: () => (exaggeration === null ? null : { source: 'maptiler-dem', exaggeration }),
  }
}

describe('queryElevation', () => {
  it('returns the terrain elevation at the point', () => {
    const map = terrainMap(1834.4)
    expect(queryElevation(map as never, 49.5, -115)).toBe(1834.4)
    expect(map.queryTerrainElevation).toHaveBeenCalledWith({ lng: -115, lat: 49.5 })
  })

  it('removes the terrain exaggeration', () => {
    expect(queryElevation(terrainMap(3300, 1.5) as never, 49.5, -115)).toBe(2200)
  })

  it('treats a terrain without an exaggeration as 1×', () => {
    const map = { queryTerrainElevation: () => 2000, getTerrain: () => ({ source: 'maptiler-dem' }) }
    expect(queryElevation(map as never, 49.5, -115)).toBe(2000)
  })

  it('returns null when terrain is off or the tile is not loaded', () => {
    expect(queryElevation(terrainMap(null, null) as never, 0, 0)).toBeNull()
    // An unloaded DEM tile reads exactly 0.
    expect(queryElevation(terrainMap(0) as never, 0, 0)).toBeNull()
    expect(queryElevation(terrainMap(Number.NaN) as never, 0, 0)).toBeNull()
  })
})
