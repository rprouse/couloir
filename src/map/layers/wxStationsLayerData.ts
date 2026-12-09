import { isEmptyStationLabel, stationLabel } from '../../features/weatherStations/parse'
import type { StationMetric, WxLatest, WxStation } from '../../features/weatherStations/types'
import { wxStationImageId } from './wxStationIcons'

export interface WxStationFeatureProps {
  id: string
  name: string
  image: string
  // Stations with a number draw over stations showing a dash when they collide.
  sortKey: number
}

interface WxStationFeatureCollection {
  type: 'FeatureCollection'
  features: {
    type: 'Feature'
    geometry: { type: 'Point'; coordinates: [number, number] }
    properties: WxStationFeatureProps
  }[]
}

/** Stations whose readings aren't loaded yet show a dash until they are. */
export function buildWxStationsGeoJson(
  stations: WxStation[],
  latest: Record<string, WxLatest | null>,
  metric: StationMetric,
): WxStationFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: stations.map((s) => {
      const label = stationLabel(latest[s.id], metric)
      return {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [s.lng, s.lat] },
        properties: { id: s.id, name: s.name, image: wxStationImageId(label), sortKey: isEmptyStationLabel(label) ? 1 : 0 },
      }
    }),
  }
}

export interface ViewBounds {
  west: number
  east: number
  south: number
  north: number
}

/** Ids of the stations inside the view, nearest its centre first, at most `limit`. */
export function stationsInView(stations: WxStation[], view: ViewBounds, limit: number): string[] {
  const cx = (view.west + view.east) / 2
  const cy = (view.south + view.north) / 2
  return stations
    .filter((s) => s.lng >= view.west && s.lng <= view.east && s.lat >= view.south && s.lat <= view.north)
    .map((s) => ({ id: s.id, d: (s.lng - cx) ** 2 + (s.lat - cy) ** 2 }))
    .sort((a, b) => a.d - b.d)
    .slice(0, limit)
    .map((s) => s.id)
}
