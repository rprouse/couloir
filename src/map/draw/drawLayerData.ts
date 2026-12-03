import { segmentMidpoint, type DrawLine } from '../../features/routeDraw/lineModel'

// GeoJSON for the route editor's map layer: each segment as a line (pending
// ones drawn dashed until their elevations arrive), an insert handle halfway
// along each segment, and a handle per control point.

// A handle being dragged: drawn where the pointer is, with straight dashed
// lines to its neighbours, until the drop commits it to the store.
export type DragPreview =
  | { kind: 'control'; index: number; lng: number; lat: number }
  | { kind: 'midpoint'; index: number; lng: number; lat: number }

type Position = [number, number]

interface LineFeature {
  type: 'Feature'
  geometry: { type: 'LineString'; coordinates: Position[] }
  properties: { role: 'segment'; pending: boolean }
}

interface PointFeature {
  type: 'Feature'
  geometry: { type: 'Point'; coordinates: Position }
  properties:
    | { role: 'control'; index: number; selected: boolean }
    | { role: 'midpoint'; index: number }
}

export interface DrawFeatureCollection {
  type: 'FeatureCollection'
  features: (LineFeature | PointFeature)[]
}

export const EMPTY_DRAW_DATA: DrawFeatureCollection = { type: 'FeatureCollection', features: [] }

const segment = (coordinates: Position[], pending: boolean): LineFeature => ({
  type: 'Feature',
  geometry: { type: 'LineString', coordinates },
  properties: { role: 'segment', pending },
})

export function buildDrawGeoJson(
  line: DrawLine,
  selected: number | null,
  drag: DragPreview | null = null,
): DrawFeatureCollection {
  const features: DrawFeatureCollection['features'] = []
  const controls: Position[] = line.controls.map((c, i) =>
    drag?.kind === 'control' && drag.index === i ? [drag.lng, drag.lat] : [c.lng, c.lat],
  )

  line.segments.forEach((seg, i) => {
    const a = controls[i]
    const b = controls[i + 1]
    const draggedEnd = drag?.kind === 'control' && (drag.index === i || drag.index === i + 1)
    if (drag?.kind === 'midpoint' && drag.index === i) {
      const m: Position = [drag.lng, drag.lat]
      features.push(segment([a, m], true), segment([m, b], true))
      return
    }
    if (draggedEnd) {
      features.push(segment([a, b], true))
      return
    }
    features.push(segment([a, ...seg.points.map(([lng, lat]) => [lng, lat] as Position), b], seg.pending))
  })

  if (!drag) {
    line.segments.forEach((_, i) => {
      const mid = segmentMidpoint(line, i)
      if (mid) {
        features.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: mid },
          properties: { role: 'midpoint', index: i },
        })
      }
    })
  }

  controls.forEach((coordinates, i) => {
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates },
      properties: { role: 'control', index: i, selected: selected === i },
    })
  })
  if (drag?.kind === 'midpoint') {
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [drag.lng, drag.lat] },
      properties: { role: 'control', index: -1, selected: true },
    })
  }

  return { type: 'FeatureCollection', features }
}
