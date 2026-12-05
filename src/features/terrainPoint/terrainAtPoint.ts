import type { DemSampler } from '../../map/dem/demSampler'
import { DEM_SAMPLE_ZOOM } from '../../map/dem/demSampler'
import { formatCoordinate } from '../../map/navigation'
import { sectorForAspect } from '../../map/slope/aspectBands'
import { stencilPoints, stencilTerrain } from '../slopeProfile/slopeProfile'

// Terrain at one point of the map: the same 3×3 DEM stencil the slope along a
// line uses, so a tap on a line reads what its slope profile shows there.

// Below this the aspect is DEM noise, so the readout says "Flat".
export const FLAT_SLOPE_DEG = 3

const EARTH_CIRCUMFERENCE_M = 40_075_016.686
const DEM_TILE_SIZE = 256

export interface TerrainAtPoint {
  lng: number
  lat: number
  elevationM: number
  slopeDeg: number
  // Compass bearing the ground faces (0 = N, clockwise), null on flat ground.
  aspectDeg: number | null
}

// Null when the DEM has no data around the point. Rejects as the sampler does
// (network, no key, abort).
export async function readTerrainAt(
  lng: number,
  lat: number,
  sampler: DemSampler,
  signal?: AbortSignal,
): Promise<TerrainAtPoint | null> {
  const window = await sampler.sample(stencilPoints(lng, lat), signal)
  if (!window.every((z): z is number => z !== null)) return null
  return { lng, lat, elevationM: window[4], ...stencilTerrain(window) }
}

// Width of one DEM cell at this latitude, rounded to 5 m: the detail the
// slope reading can resolve.
export function demCellSizeM(lat: number, zoom = DEM_SAMPLE_ZOOM): number {
  const metres = (EARTH_CIRCUMFERENCE_M * Math.cos((lat * Math.PI) / 180)) / (DEM_TILE_SIZE * 2 ** zoom)
  return Math.max(5, Math.round(metres / 5) * 5)
}

// "49.51234, -116.12345": latitude first, as most apps paste it.
export function formatLatLng(lat: number, lng: number): string {
  return `${formatCoordinate(lat)}, ${formatCoordinate(lng)}`
}

// "NE · 47°" in the aspect overlay's sector colour; null on flat ground.
export function describeAspect(
  aspectDeg: number | null,
  slopeDeg: number,
): { label: string; color: string } | null {
  if (aspectDeg === null || slopeDeg < FLAT_SLOPE_DEG) return null
  const sector = sectorForAspect(aspectDeg)
  return { label: `${sector.label} · ${Math.round(aspectDeg) % 360}°`, color: sector.color }
}
