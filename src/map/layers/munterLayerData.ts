import type { LineStringZ } from '../../types'
import type { EffectiveLeg, MunterLine } from '../../features/munter/useMunterLine'
import { MUNTER_DOWN_COLOR, MUNTER_LINE_COLOR, MUNTER_UP_COLOR } from './layerStyles'

interface MunterFeature {
  type: 'Feature'
  properties: { role: 'line' | 'highlight'; color: string }
  geometry: LineStringZ
}

export interface MunterFeatureCollection {
  type: 'FeatureCollection'
  features: MunterFeature[]
}

// The calculator's map features: the whole line when it isn't in the library
// (library lines are drawn by their own layers), and the hovered leg.
export function buildMunterGeoJson(
  line: MunterLine | null,
  legs: readonly EffectiveLeg[],
  hoveredLeg: number | null,
): MunterFeatureCollection {
  const features: MunterFeature[] = []
  if (!line) return { type: 'FeatureCollection', features }

  if (line.unsaved) {
    features.push({
      type: 'Feature',
      properties: { role: 'line', color: MUNTER_LINE_COLOR },
      geometry: line.geojson,
    })
  }

  const leg = hoveredLeg === null ? undefined : legs[hoveredLeg]
  if (leg) {
    features.push({
      type: 'Feature',
      properties: { role: 'highlight', color: leg.grade === 'up' ? MUNTER_UP_COLOR : MUNTER_DOWN_COLOR },
      geometry: {
        type: 'LineString',
        coordinates: line.geojson.coordinates.slice(leg.start, leg.end + 1),
      },
    })
  }
  return { type: 'FeatureCollection', features }
}
