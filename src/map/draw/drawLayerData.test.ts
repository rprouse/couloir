import { buildDrawGeoJson } from './drawLayerData'
import { EMPTY_LINE, appendControl, applySegmentElevations, type DrawLine } from '../../features/routeDraw/lineModel'

const lat = (m: number) => 49.5 + m / 111_195

function line(): DrawLine {
  let l = [0, 100, 200].reduce((acc, m) => appendControl(acc, -116, lat(m)), EMPTY_LINE)
  l = applySegmentElevations(l, l.segments[0].id, l.segments[0].points.map(() => 1000))
  return l
}

const byRole = (fc: ReturnType<typeof buildDrawGeoJson>, role: string) =>
  fc.features.filter((f) => f.properties.role === role)

describe('buildDrawGeoJson', () => {
  it('draws segments, midpoints and controls', () => {
    const fc = buildDrawGeoJson(line(), 1)
    const segs = byRole(fc, 'segment')
    expect(segs.map((f) => f.properties)).toEqual([
      { role: 'segment', pending: false },
      { role: 'segment', pending: true },
    ])
    expect(byRole(fc, 'midpoint')).toHaveLength(2)
    const controls = byRole(fc, 'control')
    expect(controls.map((f) => f.properties)).toEqual([
      { role: 'control', index: 0, selected: false },
      { role: 'control', index: 1, selected: true },
      { role: 'control', index: 2, selected: false },
    ])
    // A segment runs from its control, through its points, to the next.
    const first = segs[0].geometry.coordinates as [number, number][]
    expect(first[0]).toEqual([-116, lat(0)])
    expect(first[first.length - 1]).toEqual([-116, lat(100)])
  })

  it('previews a dragged control with straight dashed neighbours and no midpoints', () => {
    const fc = buildDrawGeoJson(line(), null, { kind: 'control', index: 1, lng: -115.9, lat: lat(100) })
    const segs = byRole(fc, 'segment')
    expect(segs.every((f) => f.properties.role === 'segment' && f.properties.pending)).toBe(true)
    expect(segs[0].geometry.coordinates).toEqual([[-116, lat(0)], [-115.9, lat(100)]])
    expect(byRole(fc, 'midpoint')).toHaveLength(0)
    expect(byRole(fc, 'control')[1].geometry.coordinates).toEqual([-115.9, lat(100)])
  })

  it('previews a dragged midpoint as a new point splitting its segment', () => {
    const fc = buildDrawGeoJson(line(), null, { kind: 'midpoint', index: 0, lng: -115.95, lat: lat(50) })
    expect(byRole(fc, 'segment')).toHaveLength(3)
    expect(byRole(fc, 'control')).toHaveLength(4)
  })
})
