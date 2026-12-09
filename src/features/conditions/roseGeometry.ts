// Geometry of the avalanche problem rose, shared by the forecast's AspectRose
// and the snowpack journal's AspectRosePicker (Phase 25): one octagonal ring
// per elevation band (alpine in the middle, below treeline outside), split into
// the eight aspects, each sector centred on its compass point.
export const ROSE_CX = 80
export const ROSE_CY = 78
export const ROSE_RADII = [0, 20, 40, 60]
export const ROSE_COMPASS_RADIUS = 70

export function rosePoint(radius: number, bearing: number): [number, number] {
  const rad = (bearing * Math.PI) / 180
  return [ROSE_CX + radius * Math.sin(rad), ROSE_CY - radius * Math.cos(rad)]
}

/** SVG points for ring `ring` (0 = alpine) and aspect `aspect` (0 = N, clockwise). */
export function roseSectorPoints(ring: number, aspect: number): string {
  const from = aspect * 45 - 22.5
  const to = aspect * 45 + 22.5
  const inner = ROSE_RADII[ring]
  const outer = ROSE_RADII[ring + 1]
  const pts = inner === 0 ? [rosePoint(0, 0)] : [rosePoint(inner, from), rosePoint(inner, to)]
  pts.push(rosePoint(outer, to), rosePoint(outer, from))
  return pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')
}

/** Points for a whole aspect wedge across all three rings (the picker's tap target). */
export function roseWedgePoints(aspect: number): string {
  const from = aspect * 45 - 22.5
  const to = aspect * 45 + 22.5
  const outer = ROSE_RADII[ROSE_RADII.length - 1]
  return [rosePoint(0, 0), rosePoint(outer, from), rosePoint(outer, to)]
    .map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`)
    .join(' ')
}

export const ROSE_COMPASS_LABELS: { label: string; bearing: number; dx?: number }[] = [
  { label: 'N', bearing: 0 },
  { label: 'E', bearing: 90 },
  { label: 'S', bearing: 180, dx: 4 },
  { label: 'W', bearing: 270 },
]
