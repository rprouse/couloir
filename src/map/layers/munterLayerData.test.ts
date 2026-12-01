import type { MunterLine } from '../../features/munter/useMunterLine'
import { applyLegEdits } from '../../features/munter/useMunterLine'
import { splitLine } from '../../features/munter/munter'
import { buildMunterGeoJson } from './munterLayerData'
import { MUNTER_DOWN_COLOR, MUNTER_UP_COLOR } from './layerStyles'

const geojson = {
  type: 'LineString' as const,
  coordinates: [1000, 1100, 1200, 1100].map((z, i): [number, number, number] => [-115, 49 + i * 0.001, z]),
}

function line(unsaved: boolean): MunterLine {
  return { kind: 'route', name: 'R', geojson, duration_s: null, moving_time_s: null, unsaved }
}

const legs = applyLegEdits(splitLine(geojson, 30), {})

describe('buildMunterGeoJson', () => {
  it('is empty without a line', () => {
    expect(buildMunterGeoJson(null, [], null).features).toEqual([])
  })

  it('draws an unsaved line, but not a library one', () => {
    expect(buildMunterGeoJson(line(true), legs, null).features.map((f) => f.properties.role)).toEqual(['line'])
    expect(buildMunterGeoJson(line(false), legs, null).features).toEqual([])
  })

  it('highlights the hovered leg in its grade colour', () => {
    const [up] = buildMunterGeoJson(line(false), legs, 0).features
    expect(up.properties).toEqual({ role: 'highlight', color: MUNTER_UP_COLOR })
    expect(up.geometry.coordinates).toHaveLength(3)

    const [down] = buildMunterGeoJson(line(false), legs, 1).features
    expect(down.properties.color).toBe(MUNTER_DOWN_COLOR)
    expect(down.geometry.coordinates.map((c) => c[2])).toEqual([1200, 1100])
  })

  it('follows an edited grade', () => {
    const edited = applyLegEdits(splitLine(geojson, 30), { 0: { grade: 'down' } })
    const [f] = buildMunterGeoJson(line(false), edited, 0).features
    expect(f.properties.color).toBe(MUNTER_DOWN_COLOR)
  })
})
