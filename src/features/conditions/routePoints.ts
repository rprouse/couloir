import type { LineStringZ } from '../../types'
import { haversineMeters } from '../../utils/geo'

// Phase 19: the points a route's conditions are forecast for.

export interface ConditionsPoint {
  lng: number
  lat: number
  // Metres above sea level, from the line's Z.
  elevationM: number
}

export interface RouteConditionsPoints {
  // The start of the route: where the day begins.
  trailhead: ConditionsPoint
  // The highest point, or null when it is next to the trailhead (a descent
  // route, or a line too flat for a second forecast to say anything new).
  highPoint: ConditionsPoint | null
}

// A high point closer than both of these to the trailhead isn't worth a second forecast.
export const SAME_POINT_RISE_M = 50
export const SAME_POINT_DISTANCE_M = 500

export function conditionsPoints(geojson: LineStringZ): RouteConditionsPoints | null {
  const coords = geojson.coordinates
  if (coords.length === 0) return null
  const [lng, lat, ele] = coords[0]
  const trailhead: ConditionsPoint = { lng, lat, elevationM: ele }
  let top = coords[0]
  for (const c of coords) if (c[2] > top[2]) top = c
  const highPoint: ConditionsPoint = { lng: top[0], lat: top[1], elevationM: top[2] }
  const rise = highPoint.elevationM - trailhead.elevationM
  const apart = haversineMeters(trailhead.lat, trailhead.lng, highPoint.lat, highPoint.lng)
  const same = rise < SAME_POINT_RISE_M && apart < SAME_POINT_DISTANCE_M
  return { trailhead, highPoint: same ? null : highPoint }
}
