import type { SlopeSample } from '../../features/slopeProfile/slopeProfile'
import { SLOPE_GENTLE_COLOR } from '../../features/slopeProfile/slopeProfile'
import { SLOPE_BANDS } from '../slope/slopeBands'
import { buildSlopeLineGeoJson } from './slopeLineData'

function at(i: number, slopeDeg: number | null): SlopeSample {
  return { distanceM: i * 20, lng: -116 + i * 0.001, lat: 49.5, elevationM: 1000, slopeDeg, aspectDeg: null, groundM: null }
}

describe('buildSlopeLineGeoJson', () => {
  it('is empty without samples', () => {
    expect(buildSlopeLineGeoJson([]).features).toEqual([])
  })

  it('draws each band run as one line, sharing the joining point', () => {
    const { features } = buildSlopeLineGeoJson([at(0, 5), at(1, 5), at(2, 36), at(3, 36)])
    expect(features.map((f) => f.properties.color)).toEqual([SLOPE_GENTLE_COLOR, SLOPE_BANDS[3].color])
    expect(features[0].geometry.coordinates).toEqual([[-116, 49.5], [-115.999, 49.5]])
    expect(features[1].geometry.coordinates[0]).toEqual([-115.999, 49.5])
    expect(features[1].geometry.coordinates).toHaveLength(3)
  })

  it('leaves out stretches without terrain data', () => {
    const { features } = buildSlopeLineGeoJson([at(0, null), at(1, null), at(2, 10)])
    expect(features).toHaveLength(1)
    expect(features[0].geometry.coordinates).toHaveLength(2)
  })
})
