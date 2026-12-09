import { reverseRoute } from './reverseLine'
import type { Route } from '../../types'

const route = (over: Partial<Route> = {}): Route => ({
  id: 'r1',
  user_id: 'local',
  name: 'Corner Pocket',
  description: '',
  geojson: {
    type: 'LineString',
    coordinates: [[-115, 49.5, 2100], [-115, 49.505, 1900], [-115, 49.51, 1950], [-115, 49.515, 1600]],
  },
  source_hash: 'h',
  source_filename: null,
  color: '#EC4899',
  ates: null,
  technical_difficulty: null,
  kind: 'run',
  control_indices: null,
  distance_m: 1700,
  elevation_gain_m: 50,
  elevation_loss_m: 550,
  tags: [],
  folder_id: null,
  hidden: false,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  ...over,
})

describe('reverseRoute', () => {
  it('reverses the coordinates and swaps gain and loss', () => {
    const r = route()
    const out = reverseRoute(r)
    expect(out.geojson.coordinates).toEqual([...r.geojson.coordinates].reverse())
    expect(out.elevation_gain_m).toBe(550)
    expect(out.elevation_loss_m).toBe(50)
  })

  it('leaves the original line untouched', () => {
    const r = route()
    const before = JSON.stringify(r.geojson)
    reverseRoute(r)
    expect(JSON.stringify(r.geojson)).toBe(before)
  })

  it('maps the control points onto the reversed line', () => {
    expect(reverseRoute(route({ control_indices: [0, 1, 3] })).control_indices).toEqual([0, 2, 3])
  })

  it('keeps null control points null', () => {
    expect(reverseRoute(route()).control_indices).toBeNull()
  })

  it('reversing twice gives the original line back', () => {
    const r = route({ control_indices: [0, 1, 3] })
    const twice = reverseRoute({ ...r, ...reverseRoute(r) })
    expect(twice.geojson).toEqual(r.geojson)
    expect(twice.control_indices).toEqual([0, 1, 3])
    expect(twice.elevation_gain_m).toBe(r.elevation_gain_m)
  })
})
