import type * as maplibregl from 'maplibre-gl'
import {
  LINE_HIT_WIDTH_MOUSE,
  LINE_HIT_WIDTH_TOUCH,
  PHOTOS_DOTS_LAYER_ID,
  WAYPOINTS_SYMBOLS_LAYER_ID,
} from './layerStyles'

// A coarse pointer is a finger: the primary input on phones and tablets.
export const COARSE_POINTER_QUERY = '(pointer: coarse)'

// Width of the invisible line that takes clicks on a route or track. Read
// when the layer is added, which is enough: the primary pointer doesn't
// change while the app is open.
export function lineHitWidth(): number {
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia(COARSE_POINTER_QUERY).matches
  return coarse ? LINE_HIT_WIDTH_TOUCH : LINE_HIT_WIDTH_MOUSE
}

// The clickable point layers. A waypoint or photo on or near a line wins
// the tap, so the line's wide hit zone can't swallow it.
const POINT_LAYER_IDS = [WAYPOINTS_SYMBOLS_LAYER_ID, PHOTOS_DOTS_LAYER_ID]

export function pointEntityAt(map: maplibregl.Map, point: maplibregl.PointLike): boolean {
  const layers = POINT_LAYER_IDS.filter((id) => map.getLayer(id))
  return layers.length > 0 && map.queryRenderedFeatures(point, { layers }).length > 0
}
