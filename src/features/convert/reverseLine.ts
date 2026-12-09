import type { Route } from '../../types'
import { validControlIndices } from '../../utils/controlIndices'

// Phase 27: a route's direction is the order of its coordinates; the map's
// arrows follow it. Reversing flips the line, swaps gain and loss, and keeps
// the points the user placed (index i becomes n-1-i). Everything else,
// including the id, stays.
export type ReversedRouteFields = Pick<Route, 'geojson' | 'elevation_gain_m' | 'elevation_loss_m' | 'control_indices'>

export function reverseRoute(route: Route): ReversedRouteFields {
  const coordinates = [...route.geojson.coordinates].reverse()
  const last = coordinates.length - 1
  const control = route.control_indices === null
    ? null
    : validControlIndices(route.control_indices.map((i) => last - i).reverse(), coordinates.length)
  return {
    geojson: { type: 'LineString', coordinates },
    elevation_gain_m: route.elevation_loss_m,
    elevation_loss_m: route.elevation_gain_m,
    control_indices: control,
  }
}
