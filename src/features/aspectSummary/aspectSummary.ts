import type { SlopeSample } from '../slopeProfile/slopeProfile'
import { ASPECT_MIN_SLOPE_DEG, ASPECT_SECTORS, sectorForAspect } from '../../map/slope/aspectBands'

// Which aspects and elevation bands a route or track crosses on avalanche
// terrain, to read against the aspect/elevation rose in a bulletin. Built on
// the Phase 18 slope samples; only terrain at 12°+ counts, as in the aspect
// overlay, since flatter ground isn't avalanche terrain and its aspect is noise.

// Bulletin elevation bands. Ordered from the centre of the rose outwards.
export type ElevationZone = 'alpine' | 'treeline' | 'below'
export const ELEVATION_ZONES: readonly ElevationZone[] = ['alpine', 'treeline', 'below']
export const ELEVATION_ZONE_LABELS: Record<ElevationZone, string> = {
  alpine: 'Alpine',
  treeline: 'Treeline',
  below: 'Below treeline',
}

// Treeline runs from lowM (below it: below treeline) to highM (above: alpine).
export interface TreelineBand {
  lowM: number
  highM: number
}

// Typical of the Columbia Mountains and Rockies; ranges differ, so it's a setting.
export const DEFAULT_TREELINE_BAND: TreelineBand = { lowM: 1900, highM: 2300 }
export const TREELINE_MAX_M = 9000

// Share of the steep distance an aspect needs to be named in the summary line.
export const TOP_ASPECT_MIN_SHARE = 0.1
const TOP_ASPECT_COUNT = 3

export function validTreelineBand(value: unknown): value is TreelineBand {
  if (typeof value !== 'object' || value === null) return false
  const { lowM, highM } = value as Record<string, unknown>
  return (
    Number.isInteger(lowM) &&
    Number.isInteger(highM) &&
    (lowM as number) >= 0 &&
    (highM as number) <= TREELINE_MAX_M &&
    (lowM as number) < (highM as number)
  )
}

export function zoneFor(elevationM: number, band: TreelineBand): ElevationZone {
  if (elevationM >= band.highM) return 'alpine'
  if (elevationM >= band.lowM) return 'treeline'
  return 'below'
}

export interface AspectSummary {
  // Metres of steep terrain per [zone][sector], zones in ELEVATION_ZONES
  // order, sectors in ASPECT_SECTORS order.
  cells: Record<ElevationZone, number[]>
  byAspect: number[]
  totalM: number
  // Elevation range of the steep terrain; null when there is none.
  minM: number | null
  maxM: number | null
}

const emptyRow = (): number[] => ASPECT_SECTORS.map(() => 0)

export function summarizeAspects(samples: readonly SlopeSample[], band: TreelineBand): AspectSummary {
  const cells: Record<ElevationZone, number[]> = { alpine: emptyRow(), treeline: emptyRow(), below: emptyRow() }
  const byAspect = emptyRow()
  let totalM = 0
  let minM: number | null = null
  let maxM: number | null = null
  const last = samples.length - 1
  samples.forEach((s, i) => {
    if (s.slopeDeg === null || s.slopeDeg < ASPECT_MIN_SLOPE_DEG || s.aspectDeg === null) return
    // Each sample stands for half the distance to each neighbour.
    const before = i > 0 ? samples[i - 1].distanceM : s.distanceM
    const after = i < last ? samples[i + 1].distanceM : s.distanceM
    const meters = (after - before) / 2
    if (meters <= 0) return
    const elevation = s.groundM ?? s.elevationM
    const sector = ASPECT_SECTORS.indexOf(sectorForAspect(s.aspectDeg))
    cells[zoneFor(elevation, band)][sector] += meters
    byAspect[sector] += meters
    totalM += meters
    minM = minM === null ? elevation : Math.min(minM, elevation)
    maxM = maxM === null ? elevation : Math.max(maxM, elevation)
  })
  return { cells, byAspect, totalM, minM, maxM }
}

export interface AspectShare {
  label: string
  share: number
}

// Aspects with at least TOP_ASPECT_MIN_SHARE of the steep distance, largest first.
export function topAspects(summary: AspectSummary): AspectShare[] {
  if (summary.totalM === 0) return []
  return ASPECT_SECTORS.map((sector, i) => ({ label: sector.label, share: summary.byAspect[i] / summary.totalM }))
    .filter((a) => a.share >= TOP_ASPECT_MIN_SHARE)
    .sort((a, b) => b.share - a.share)
    .slice(0, TOP_ASPECT_COUNT)
}

const elevationFormat = new Intl.NumberFormat('en', { maximumFractionDigits: 0 })

export function formatElevation(meters: number): string {
  return `${elevationFormat.format(Math.round(meters))} m`
}

// "40% NE · 25% N · 1,820–2,310 m", or null with no steep terrain.
export function describeAspects(summary: AspectSummary): string | null {
  if (summary.totalM === 0 || summary.minM === null || summary.maxM === null) return null
  const parts = topAspects(summary).map((a) => `${Math.round(a.share * 100)}% ${a.label}`)
  const low = Math.round(summary.minM)
  const high = Math.round(summary.maxM)
  parts.push(
    low === high
      ? formatElevation(low)
      : `${elevationFormat.format(low)}–${formatElevation(high)}`,
  )
  return parts.join(' · ')
}
