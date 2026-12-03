// A route's control points (Phase 17) are stored as indices into its
// geojson.coordinates: the points the user placed, between which the line is
// filled in. Valid only as a strictly ascending list of integers that starts
// at 0 and ends at the last coordinate. Anything else (missing, corrupt, or
// out of step with the geometry) reads as null: "no control points recorded",
// which the editor treats like an imported route.
export function validControlIndices(value: unknown, coordinateCount: number): number[] | null {
  if (!Array.isArray(value) || value.length < 2 || coordinateCount < 2) return null
  if (value[0] !== 0 || value[value.length - 1] !== coordinateCount - 1) return null
  for (let i = 0; i < value.length; i++) {
    const v: unknown = value[i]
    if (typeof v !== 'number' || !Number.isInteger(v)) return null
    if (i > 0 && v <= (value[i - 1] as number)) return null
  }
  return value as number[]
}
