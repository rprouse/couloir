import type { LineStringZ } from '../../types'
import { haversineMeters } from '../../utils/geo'
import { validControlIndices } from '../../utils/controlIndices'

// The line being drawn or edited (Phase 17), as the points the user placed
// (controls) and the filled-in points between each pair (segments). Pure
// functions, no React or map.
//
// Every control and segment carries an id that is new whenever its geometry
// changes. Elevations are fetched asynchronously per control and per segment,
// and a result is applied only while an item with that id still exists, so a
// late answer for a point that has since moved is dropped.
//
// A segment's points are its interior: not including the controls at either
// end. Elevation NaN means "not known yet"; toLineString() fills those in by
// interpolating between the segment's controls.

export type Coord = [number, number, number] // lng, lat, elevation (m)

export interface ControlPoint {
  id: number
  lng: number
  lat: number
  ele: number | null // null until sampled (or when sampling found nothing)
  pending: boolean
}

export interface Segment {
  id: number
  points: Coord[]
  pending: boolean
}

export interface DrawLine {
  controls: ControlPoint[]
  segments: Segment[] // segments[i] joins controls[i] and controls[i + 1]
}

// Spacing of the filled-in points along a new or reshaped segment.
export const DENSIFY_STEP_M = 20
// Douglas–Peucker tolerance when choosing control points on an imported line,
// and the most handles to show; the tolerance grows until the line fits.
export const SIMPLIFY_TOLERANCE_M = 15
export const MAX_INITIAL_CONTROLS = 200

let lastId = 0
const nextId = (): number => ++lastId

export const EMPTY_LINE: DrawLine = { controls: [], segments: [] }

function control(lng: number, lat: number, ele: number | null = null, pending = true): ControlPoint {
  return { id: nextId(), lng, lat, ele, pending }
}

// Interior points every `stepM` along the straight line from a to b, with
// elevations unknown (NaN). None when the segment is no longer than one step.
export function densify(a: { lng: number; lat: number }, b: { lng: number; lat: number }, stepM = DENSIFY_STEP_M): Coord[] {
  const dist = haversineMeters(a.lat, a.lng, b.lat, b.lng)
  const parts = Math.ceil(dist / stepM)
  const out: Coord[] = []
  for (let k = 1; k < parts; k++) {
    const t = k / parts
    out.push([a.lng + (b.lng - a.lng) * t, a.lat + (b.lat - a.lat) * t, NaN])
  }
  return out
}

function freshSegment(a: ControlPoint, b: ControlPoint): Segment {
  return { id: nextId(), points: densify(a, b), pending: true }
}

// --- Building from and flattening to a route --------------------------------

// Indices to keep as control points when an imported line has none recorded:
// Douglas–Peucker on horizontal distance, with the tolerance raised until at
// most `maxControls` remain. The first and last points are always kept.
export function simplifyIndices(
  coords: readonly (readonly number[])[],
  toleranceM = SIMPLIFY_TOLERANCE_M,
  maxControls = MAX_INITIAL_CONTROLS,
): number[] {
  const n = coords.length
  if (n === 0) return []
  if (n === 1) return [0]
  // Local equirectangular projection in metres: plenty for tolerances of
  // tens of metres over a route's extent.
  const lat0 = (coords[0][1] * Math.PI) / 180
  const mPerDegLat = 111_320
  const mPerDegLng = 111_320 * Math.cos(lat0)
  const xs = coords.map((c) => c[0] * mPerDegLng)
  const ys = coords.map((c) => c[1] * mPerDegLat)

  const run = (tol: number): number[] => {
    const keep = new Uint8Array(n)
    keep[0] = 1
    keep[n - 1] = 1
    const stack: [number, number][] = [[0, n - 1]]
    while (stack.length > 0) {
      const [s, e] = stack.pop()!
      const dx = xs[e] - xs[s]
      const dy = ys[e] - ys[s]
      const len2 = dx * dx + dy * dy
      let worst = -1
      let worstDist = 0
      for (let i = s + 1; i < e; i++) {
        let d: number
        if (len2 === 0) {
          d = Math.hypot(xs[i] - xs[s], ys[i] - ys[s])
        } else {
          const t = Math.max(0, Math.min(1, ((xs[i] - xs[s]) * dx + (ys[i] - ys[s]) * dy) / len2))
          d = Math.hypot(xs[i] - (xs[s] + t * dx), ys[i] - (ys[s] + t * dy))
        }
        if (d > worstDist) {
          worstDist = d
          worst = i
        }
      }
      if (worst >= 0 && worstDist > tol) {
        keep[worst] = 1
        stack.push([s, worst], [worst, e])
      }
    }
    const out: number[] = []
    keep.forEach((k, i) => {
      if (k) out.push(i)
    })
    return out
  }

  let tol = toleranceM
  let indices = run(tol)
  while (indices.length > maxControls) {
    tol *= 1.5
    indices = run(tol)
  }
  return indices
}

// The editable form of a stored route. With control_indices, the line splits
// at them; without (an imported route), control points are chosen by
// simplifying and the original points stay as segment interiors, untouched
// until a neighbouring control point moves.
export function fromRoute(route: { geojson: LineStringZ; control_indices: number[] | null }): DrawLine {
  const coords = route.geojson.coordinates
  if (coords.length === 0) return EMPTY_LINE
  const indices = validControlIndices(route.control_indices, coords.length) ?? simplifyIndices(coords)
  const controls = indices.map((i) => {
    const [lng, lat, ele] = coords[i]
    return control(lng, lat, Number.isFinite(ele) ? ele : null, false)
  })
  const segments: Segment[] = []
  for (let k = 0; k < indices.length - 1; k++) {
    const points = coords.slice(indices[k] + 1, indices[k + 1]).map((c) => [c[0], c[1], c[2]] as Coord)
    segments.push({ id: nextId(), points, pending: false })
  }
  return { controls, segments }
}

// Control elevations with gaps filled from the nearest known neighbours
// (linear between two, else the one known value, else 0).
function resolvedControlElevations(controls: readonly ControlPoint[]): number[] {
  const out = controls.map((c) => c.ele)
  const known = out.flatMap((e, i) => (e === null ? [] : [i]))
  if (known.length === 0) return out.map(() => 0)
  return out.map((e, i) => {
    if (e !== null) return e
    const before = [...known].reverse().find((k) => k < i)
    const after = known.find((k) => k > i)
    if (before === undefined) return out[after!]!
    if (after === undefined) return out[before]!
    const t = (i - before) / (after - before)
    return out[before]! + (out[after]! - out[before]!) * t
  })
}

export interface FlatLine {
  geojson: LineStringZ
  controlIndices: number[]
}

// The stored form: one LineString with every point's elevation filled in,
// and the indices of the control points within it.
export function flatten(line: DrawLine): FlatLine {
  const eles = resolvedControlElevations(line.controls)
  const coordinates: Coord[] = []
  const controlIndices: number[] = []
  line.controls.forEach((c, i) => {
    controlIndices.push(coordinates.length)
    coordinates.push([c.lng, c.lat, eles[i]])
    const seg = line.segments[i]
    if (!seg || i === line.controls.length - 1) return
    const a = eles[i]
    const b = eles[i + 1]
    const count = seg.points.length
    seg.points.forEach(([lng, lat, ele], k) => {
      const z = Number.isFinite(ele) ? ele : a + ((b - a) * (k + 1)) / (count + 1)
      coordinates.push([lng, lat, z])
    })
  })
  return { geojson: { type: 'LineString', coordinates }, controlIndices }
}

export const toLineString = (line: DrawLine): LineStringZ => flatten(line).geojson

// --- Edits ------------------------------------------------------------------

export function appendControl(line: DrawLine, lng: number, lat: number): DrawLine {
  const c = control(lng, lat)
  const last = line.controls[line.controls.length - 1]
  return {
    controls: [...line.controls, c],
    segments: last ? [...line.segments, freshSegment(last, c)] : line.segments,
  }
}

export function moveControl(line: DrawLine, index: number, lng: number, lat: number): DrawLine {
  if (index < 0 || index >= line.controls.length) return line
  const c = control(lng, lat)
  const controls = line.controls.map((old, i) => (i === index ? c : old))
  const segments = line.segments.map((seg, i) =>
    i === index - 1 || i === index ? freshSegment(controls[i], controls[i + 1]) : seg,
  )
  return { controls, segments }
}

// Splits segment `segmentIndex` at a new control point.
export function insertControl(line: DrawLine, segmentIndex: number, lng: number, lat: number): DrawLine {
  if (segmentIndex < 0 || segmentIndex >= line.segments.length) return line
  const c = control(lng, lat)
  const a = line.controls[segmentIndex]
  const b = line.controls[segmentIndex + 1]
  return {
    controls: [...line.controls.slice(0, segmentIndex + 1), c, ...line.controls.slice(segmentIndex + 1)],
    segments: [
      ...line.segments.slice(0, segmentIndex),
      freshSegment(a, c),
      freshSegment(c, b),
      ...line.segments.slice(segmentIndex + 1),
    ],
  }
}

// Removes a control point. At either end its segment goes too; in the middle
// its neighbours are joined by one new segment.
export function removeControl(line: DrawLine, index: number): DrawLine {
  const n = line.controls.length
  if (index < 0 || index >= n) return line
  const controls = line.controls.filter((_, i) => i !== index)
  if (index === 0) return { controls, segments: line.segments.slice(1) }
  if (index === n - 1) return { controls, segments: line.segments.slice(0, -1) }
  return {
    controls,
    segments: [
      ...line.segments.slice(0, index - 1),
      freshSegment(controls[index - 1], controls[index]),
      ...line.segments.slice(index + 1),
    ],
  }
}

// Reverses the direction of travel. Segments still waiting for elevations get
// new ids (their pending results would arrive in the old point order) and
// must be requested again.
export function reverse(line: DrawLine): DrawLine {
  return {
    controls: [...line.controls].reverse(),
    segments: [...line.segments].reverse().map((seg) => ({
      id: seg.pending ? nextId() : seg.id,
      points: [...seg.points].reverse(),
      pending: seg.pending,
    })),
  }
}

// --- Elevations -------------------------------------------------------------

export function applyControlElevation(line: DrawLine, id: number, ele: number | null): DrawLine {
  if (!line.controls.some((c) => c.id === id && c.pending)) return line
  return {
    ...line,
    controls: line.controls.map((c) => (c.id === id ? { ...c, ele, pending: false } : c)),
  }
}

// `eles` is aligned with the segment's points; null leaves a point to be
// interpolated.
export function applySegmentElevations(line: DrawLine, id: number, eles: readonly (number | null)[]): DrawLine {
  const target = line.segments.find((s) => s.id === id && s.pending)
  if (!target || eles.length !== target.points.length) return line
  return {
    ...line,
    segments: line.segments.map((s) =>
      s.id === id
        ? { ...s, pending: false, points: s.points.map(([lng, lat], k) => [lng, lat, eles[k] ?? NaN] as Coord) }
        : s,
    ),
  }
}

export function hasPending(line: DrawLine): boolean {
  return line.controls.some((c) => c.pending) || line.segments.some((s) => s.pending)
}

// The point halfway along a segment (by distance, through its interior
// points), where the editor puts its insert handle.
export function segmentMidpoint(line: DrawLine, segmentIndex: number): [number, number] | null {
  const seg = line.segments[segmentIndex]
  if (!seg) return null
  const a = line.controls[segmentIndex]
  const b = line.controls[segmentIndex + 1]
  const path: [number, number][] = [[a.lng, a.lat], ...seg.points.map(([lng, lat]) => [lng, lat] as [number, number]), [b.lng, b.lat]]
  const lengths: number[] = []
  let total = 0
  for (let i = 1; i < path.length; i++) {
    const d = haversineMeters(path[i - 1][1], path[i - 1][0], path[i][1], path[i][0])
    lengths.push(d)
    total += d
  }
  if (total === 0) return path[0]
  let remaining = total / 2
  for (let i = 0; i < lengths.length; i++) {
    if (remaining <= lengths[i]) {
      const t = lengths[i] === 0 ? 0 : remaining / lengths[i]
      return [
        path[i][0] + (path[i + 1][0] - path[i][0]) * t,
        path[i][1] + (path[i + 1][1] - path[i][1]) * t,
      ]
    }
    remaining -= lengths[i]
  }
  return path[path.length - 1]
}
