import type { LineStringZ } from '../../types'
import type { DemSampler, LngLat } from '../../map/dem/demSampler'
import { aspectFromGradient, hornGradient, slopeFromGradient } from '../../map/slope/slopeMath'
import { bandForSlope } from '../../map/slope/slopeBands'
import { haversineMeters } from '../../utils/geo'

// Slope of the terrain under a route or track: the angle of the ground the
// line crosses (what matters for avalanches), not the line's own gradient,
// which the elevation profile already shows. Same Horn maths and bands as the
// slope overlay, read from the DEM sampler so it works with 3D terrain off.

// Spacing of the samples along a line. Vertices are always kept; longer legs
// get extra points so a sparse drawn route doesn't skip a steep pitch.
export const SLOPE_SAMPLE_STEP_M = 20
// Spacing of the 3×3 stencil around each sample: about one z12 DEM pixel.
export const SLOPE_STENCIL_M = 15
// "Avalanche terrain" for the summary line: the 30°+ bands.
export const STEEP_SLOPE_DEG = 30
// Map/chart colour for terrain under the first band (< 12°).
export const SLOPE_GENTLE_COLOR = '#E5E7EB'

const M_PER_DEG_LAT = 111_320

export interface LinePoint {
  distanceM: number
  lng: number
  lat: number
  elevationM: number
}

export interface SlopeSample extends LinePoint {
  // Null where the DEM has no data around the point.
  slopeDeg: number | null
  // Compass bearing the terrain faces (0 = N, clockwise). Null without DEM
  // data or on perfectly flat ground.
  aspectDeg: number | null
  // DEM elevation at the point, null without DEM data. elevationM is the
  // line's own Z, which for a GPS track can be off the ground.
  groundM: number | null
}

export interface SlopeSummary {
  steepMeters: number
  maxDeg: number | null
}

// A stretch of consecutive legs in the same band. Indices are into the samples
// (inclusive); color is null where there's no slope data.
export interface SlopeRun {
  start: number
  end: number
  color: string | null
}

// The line's vertices plus points every stepM along longer legs. Position and
// elevation between vertices are linear; distance is cumulative haversine.
export function resampleLine(geojson: LineStringZ, stepM = SLOPE_SAMPLE_STEP_M): LinePoint[] {
  const coords = geojson.coordinates
  if (coords.length === 0) return []
  const [lng0, lat0, ele0] = coords[0]
  const out: LinePoint[] = [{ distanceM: 0, lng: lng0, lat: lat0, elevationM: ele0 }]
  let distance = 0
  for (let i = 1; i < coords.length; i++) {
    const [lngA, latA, eleA] = coords[i - 1]
    const [lngB, latB, eleB] = coords[i]
    const legM = haversineMeters(latA, lngA, latB, lngB)
    const steps = Math.max(1, Math.ceil(legM / stepM))
    for (let k = 1; k <= steps; k++) {
      const t = k / steps
      out.push({
        distanceM: distance + legM * t,
        lng: lngA + (lngB - lngA) * t,
        lat: latA + (latB - latA) * t,
        elevationM: eleA + (eleB - eleA) * t,
      })
    }
    distance += legM
  }
  return out
}

// The 3×3 grid around a point, row by row from the north-west, hM apart:
// the layout of a raster window, as slopeMath's Horn kernel expects.
export function stencilPoints(lng: number, lat: number, hM = SLOPE_STENCIL_M): LngLat[] {
  const dLat = hM / M_PER_DEG_LAT
  const dLng = hM / (M_PER_DEG_LAT * Math.max(1e-6, Math.cos((lat * Math.PI) / 180)))
  const out: LngLat[] = []
  for (let row = -1; row <= 1; row++) {
    for (let col = -1; col <= 1; col++) out.push([lng + col * dLng, lat - row * dLat])
  }
  return out
}

// Slope (degrees) and aspect (bearing, null when flat) at the centre of a
// 3×3 elevation window hM apart, from one Horn gradient.
export function stencilTerrain(
  elevations: readonly number[],
  hM = SLOPE_STENCIL_M,
): { slopeDeg: number; aspectDeg: number | null } {
  const gradient = hornGradient(Float32Array.from(elevations), 3, 3, hM)
  const aspect = aspectFromGradient(gradient)[4]
  return { slopeDeg: slopeFromGradient(gradient)[4], aspectDeg: Number.isNaN(aspect) ? null : aspect }
}

export function stencilSlopeDeg(elevations: readonly number[], hM = SLOPE_STENCIL_M): number {
  return stencilTerrain(elevations, hM).slopeDeg
}

// Terrain slope, aspect and ground elevation at each sample along the line,
// in one sampler call.
export async function sampleSlopeProfile(
  geojson: LineStringZ,
  sampler: DemSampler,
  signal?: AbortSignal,
): Promise<SlopeSample[]> {
  const points = resampleLine(geojson)
  const stencils = points.flatMap((p) => stencilPoints(p.lng, p.lat))
  const elevations = await sampler.sample(stencils, signal)
  return points.map((p, i) => {
    const window = elevations.slice(i * 9, i * 9 + 9)
    const groundM = window[4] ?? null
    if (!window.every((z): z is number => z !== null)) return { ...p, slopeDeg: null, aspectDeg: null, groundM }
    return { ...p, ...stencilTerrain(window), groundM }
  })
}

// A leg counts at the steeper of its two ends, so a short steep pitch isn't
// averaged away.
export function legSlope(a: SlopeSample, b: SlopeSample): number | null {
  if (a.slopeDeg === null) return b.slopeDeg
  if (b.slopeDeg === null) return a.slopeDeg
  return Math.max(a.slopeDeg, b.slopeDeg)
}

export function summarizeSlope(samples: readonly SlopeSample[], steepDeg = STEEP_SLOPE_DEG): SlopeSummary {
  let steepMeters = 0
  let maxDeg: number | null = null
  samples.forEach((s, i) => {
    if (s.slopeDeg !== null && (maxDeg === null || s.slopeDeg > maxDeg)) maxDeg = s.slopeDeg
    if (i === 0) return
    const deg = legSlope(samples[i - 1], s)
    if (deg !== null && deg >= steepDeg) steepMeters += s.distanceM - samples[i - 1].distanceM
  })
  return { steepMeters, maxDeg }
}

export function slopeColor(deg: number | null): string | null {
  if (deg === null) return null
  return bandForSlope(deg)?.color ?? SLOPE_GENTLE_COLOR
}

export function slopeRuns(samples: readonly SlopeSample[]): SlopeRun[] {
  const runs: SlopeRun[] = []
  for (let i = 1; i < samples.length; i++) {
    const color = slopeColor(legSlope(samples[i - 1], samples[i]))
    const last = runs[runs.length - 1]
    if (last && last.color === color) last.end = i
    else runs.push({ start: i - 1, end: i, color })
  }
  return runs
}
