import type * as maplibregl from 'maplibre-gl'

type TerrainMap = Pick<maplibregl.Map, 'queryTerrainElevation' | 'getTerrain'>

// Ground elevation (metres) at a point from the live 3D terrain, or null when
// terrain is off or the DEM tile hasn't loaded. Callers leave the field blank
// rather than guess.
//
// queryTerrainElevation returns metres above sea level multiplied by the
// terrain exaggeration (MapLibre 5+), so divide that back out.
//
// An unloaded DEM tile reads exactly 0 rather than null, so 0 is treated as
// unknown: a blank field beats a waypoint saved at sea level.
export function queryElevation(map: TerrainMap, lat: number, lng: number): number | null {
  const scaled = map.queryTerrainElevation({ lng, lat })
  if (typeof scaled !== 'number' || !Number.isFinite(scaled)) return null
  const exaggeration = map.getTerrain()?.exaggeration ?? 1
  const elev = exaggeration > 0 ? scaled / exaggeration : scaled
  return Number.isFinite(elev) && elev !== 0 ? elev : null
}
