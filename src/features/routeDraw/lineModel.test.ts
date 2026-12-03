import {
  EMPTY_LINE,
  appendControl,
  applyControlElevation,
  applySegmentElevations,
  densify,
  flatten,
  fromRoute,
  hasPending,
  insertControl,
  moveControl,
  removeControl,
  reverse,
  segmentMidpoint,
  simplifyIndices,
  type Coord,
  type DrawLine,
} from './lineModel'
import { haversineMeters } from '../../utils/geo'

// ~111 m per 0.001° of latitude.
const LNG = -116
const lat = (m: number) => 49.5 + m / 111_195

function line(...metres: number[]): DrawLine {
  return metres.reduce((acc, m) => appendControl(acc, LNG, lat(m)), EMPTY_LINE)
}

// Resolves every pending control and segment with a constant elevation.
function settle(l: DrawLine, ele = 1000): DrawLine {
  let out = l
  for (const c of l.controls) out = applyControlElevation(out, c.id, ele)
  for (const s of l.segments) out = applySegmentElevations(out, s.id, s.points.map(() => ele))
  return out
}

describe('densify', () => {
  it('adds interior points at most one step apart', () => {
    const pts = densify({ lng: LNG, lat: lat(0) }, { lng: LNG, lat: lat(100) }, 20)
    expect(pts).toHaveLength(4)
    const all = [[LNG, lat(0)], ...pts, [LNG, lat(100)]]
    for (let i = 1; i < all.length; i++) {
      expect(haversineMeters(all[i - 1][1], all[i - 1][0], all[i][1], all[i][0])).toBeLessThanOrEqual(20.01)
    }
    expect(pts.every((p) => Number.isNaN(p[2]))).toBe(true)
  })

  it('adds nothing to a segment within one step', () => {
    expect(densify({ lng: LNG, lat: lat(0) }, { lng: LNG, lat: lat(15) }, 20)).toEqual([])
  })
})

describe('simplifyIndices', () => {
  it('keeps the ends and drops points within the tolerance', () => {
    const coords = [[LNG, lat(0)], [LNG + 0.00001, lat(50)], [LNG, lat(100)]]
    expect(simplifyIndices(coords, 15)).toEqual([0, 2])
  })

  it('keeps a corner beyond the tolerance', () => {
    const coords = [[LNG, lat(0)], [LNG + 0.003, lat(100)], [LNG, lat(200)]]
    expect(simplifyIndices(coords, 15)).toEqual([0, 1, 2])
  })

  it('raises the tolerance until at most maxControls remain', () => {
    // Zig-zag: every point is a corner at the base tolerance.
    const coords = Array.from({ length: 50 }, (_, i) => [LNG + (i % 2) * 0.0005 * (1 + i / 10), lat(i * 50)])
    const out = simplifyIndices(coords, 15, 10)
    expect(out.length).toBeLessThanOrEqual(10)
    expect(out[0]).toBe(0)
    expect(out[out.length - 1]).toBe(49)
  })

  it('handles tiny lines', () => {
    expect(simplifyIndices([])).toEqual([])
    expect(simplifyIndices([[LNG, lat(0)]])).toEqual([0])
  })
})

describe('fromRoute and flatten', () => {
  const coords: Coord[] = [0, 10, 20, 30, 40].map((m, i) => [LNG + i * 0.001, lat(m), 1000 + i])

  it('splits at recorded control indices and flattens back unchanged', () => {
    const l = fromRoute({ geojson: { type: 'LineString', coordinates: coords }, control_indices: [0, 2, 4] })
    expect(l.controls).toHaveLength(3)
    expect(l.segments.map((s) => s.points.length)).toEqual([1, 1])
    expect(hasPending(l)).toBe(false)
    expect(flatten(l)).toEqual({ geojson: { type: 'LineString', coordinates: coords }, controlIndices: [0, 2, 4] })
  })

  it('chooses control points for an imported route and keeps every original point', () => {
    const l = fromRoute({ geojson: { type: 'LineString', coordinates: coords }, control_indices: null })
    expect(l.controls.length).toBeGreaterThanOrEqual(2)
    expect(flatten(l).geojson.coordinates).toEqual(coords)
  })

  it('ignores control indices that do not fit the line', () => {
    const l = fromRoute({ geojson: { type: 'LineString', coordinates: coords }, control_indices: [0, 9] })
    expect(flatten(l).geojson.coordinates).toEqual(coords)
  })

  it('interpolates unknown elevations between the controls', () => {
    let l = line(0, 100)
    l = applyControlElevation(l, l.controls[0].id, 1000)
    l = applyControlElevation(l, l.controls[1].id, 1100)
    const zs = flatten(l).geojson.coordinates.map((c) => c[2])
    expect(zs[0]).toBe(1000)
    expect(zs[zs.length - 1]).toBe(1100)
    for (let i = 1; i < zs.length; i++) expect(zs[i]).toBeGreaterThan(zs[i - 1])
  })

  it('fills an unknown control elevation from its neighbours', () => {
    let l = line(0, 100, 200)
    l = applyControlElevation(l, l.controls[0].id, 1000)
    l = applyControlElevation(l, l.controls[2].id, 1200)
    const { geojson, controlIndices } = flatten(l)
    expect(geojson.coordinates[controlIndices[1]][2]).toBeCloseTo(1100)
  })
})

describe('edits', () => {
  it('appends controls with a pending segment between each pair', () => {
    const l = line(0, 100)
    expect(l.controls).toHaveLength(2)
    expect(l.segments).toHaveLength(1)
    expect(l.segments[0].pending).toBe(true)
    expect(line(0).segments).toEqual([])
  })

  it('moving a control replaces only its two segments', () => {
    const l = settle(line(0, 100, 200, 300))
    const moved = moveControl(l, 1, LNG + 0.001, lat(100))
    expect(moved.segments[0].id).not.toBe(l.segments[0].id)
    expect(moved.segments[1].id).not.toBe(l.segments[1].id)
    expect(moved.segments[2]).toBe(l.segments[2])
    expect(moved.controls[1].pending).toBe(true)
    expect(moved.controls[0]).toBe(l.controls[0])
  })

  it('editing one corner of an imported route leaves the other segments identical', () => {
    const coords: Coord[] = Array.from({ length: 30 }, (_, i) => [LNG + (i % 10 === 0 ? 0.002 : 0), lat(i * 30), 1000 + i])
    const l = fromRoute({ geojson: { type: 'LineString', coordinates: coords }, control_indices: null })
    const k = l.controls.length - 1
    const moved = moveControl(l, k, LNG + 0.01, lat(900))
    const before = flatten(l)
    const after = flatten(moved)
    const keep = before.controlIndices[k - 1]
    expect(after.geojson.coordinates.slice(0, keep + 1)).toEqual(before.geojson.coordinates.slice(0, keep + 1))
  })

  it('inserts a control into a segment, splitting it', () => {
    const l = settle(line(0, 200))
    const out = insertControl(l, 0, LNG + 0.001, lat(100))
    expect(out.controls).toHaveLength(3)
    expect(out.controls[1].lng).toBe(LNG + 0.001)
    expect(out.segments).toHaveLength(2)
    expect(out.segments.every((s) => s.pending)).toBe(true)
  })

  it('removes the first, last and a middle control', () => {
    const l = settle(line(0, 100, 200, 300))
    const first = removeControl(l, 0)
    expect(first.controls.map((c) => c.id)).toEqual(l.controls.slice(1).map((c) => c.id))
    expect(first.segments).toEqual(l.segments.slice(1))

    const last = removeControl(l, 3)
    expect(last.segments).toEqual(l.segments.slice(0, 2))

    const middle = removeControl(l, 1)
    expect(middle.controls).toHaveLength(3)
    expect(middle.segments).toHaveLength(2)
    expect(middle.segments[0].pending).toBe(true)
    expect(middle.segments[1]).toBe(l.segments[2])

    const single = removeControl(line(0), 0)
    expect(single).toEqual(EMPTY_LINE)
  })

  it('ignores out-of-range indices', () => {
    const l = line(0, 100)
    expect(moveControl(l, 5, 0, 0)).toBe(l)
    expect(insertControl(l, 3, 0, 0)).toBe(l)
    expect(removeControl(l, -1)).toBe(l)
  })

  it('reverses the direction; twice gives the same line back', () => {
    const l = settle(line(0, 100, 200))
    const r = reverse(l)
    expect(flatten(r).geojson.coordinates).toEqual([...flatten(l).geojson.coordinates].reverse())
    expect(flatten(reverse(r))).toEqual(flatten(l))
  })

  it('gives pending segments new ids when reversed', () => {
    const l = line(0, 100)
    expect(reverse(l).segments[0].id).not.toBe(l.segments[0].id)
  })
})

describe('elevations', () => {
  it('applies results by id and drops results for replaced items', () => {
    const l = line(0, 100)
    const staleSegment = l.segments[0]
    const moved = moveControl(l, 1, LNG, lat(150))
    expect(applySegmentElevations(moved, staleSegment.id, staleSegment.points.map(() => 5))).toBe(moved)
    expect(applyControlElevation(moved, l.controls[1].id, 5)).toBe(moved)

    const done = applySegmentElevations(moved, moved.segments[0].id, moved.segments[0].points.map(() => 5))
    expect(done.segments[0].pending).toBe(false)
    expect(done.segments[0].points.every((p) => p[2] === 5)).toBe(true)
  })

  it('leaves null samples to interpolation', () => {
    let l = line(0, 100)
    l = applySegmentElevations(l, l.segments[0].id, l.segments[0].points.map(() => null))
    expect(l.segments[0].pending).toBe(false)
    expect(l.segments[0].points.every((p) => Number.isNaN(p[2]))).toBe(true)
  })

  it('reports pending work', () => {
    expect(hasPending(line(0, 100))).toBe(true)
    expect(hasPending(settle(line(0, 100)))).toBe(false)
  })
})

describe('segmentMidpoint', () => {
  it('is halfway along the path', () => {
    const l = line(0, 200)
    const [lng, la] = segmentMidpoint(l, 0)!
    expect(lng).toBeCloseTo(LNG)
    expect(la).toBeCloseTo(lat(100), 6)
    expect(segmentMidpoint(l, 3)).toBeNull()
  })
})
