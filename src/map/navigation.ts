import type * as maplibregl from 'maplibre-gl'
import { queryElevation } from './terrain'

export interface NavigationReading {
  lat: number
  lng: number
  /** Ground elevation at the map centre in metres; null while 3D terrain is off. */
  elevationM: number | null
  /** Direction the map is facing, 0–359° clockwise from north. */
  bearingDeg: number
}

// Elevation comes from the loaded terrain, so it is only available with 3D
// terrain on, and stays null until the DEM tile under the centre has loaded.
export function readNavigation(map: maplibregl.Map): NavigationReading {
  const center = map.getCenter()
  const bearing = Math.round(map.getBearing())
  return {
    lat: center.lat,
    lng: center.lng,
    elevationM: queryElevation(map, center.lat, center.lng),
    bearingDeg: ((bearing % 360) + 360) % 360,
  }
}

export function formatCoordinate(value: number): string {
  return value.toFixed(5)
}
