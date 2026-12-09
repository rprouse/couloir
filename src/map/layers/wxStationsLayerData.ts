import { stationLabel } from '../../features/weatherStations/parse'
import type { StationMetric, WxStationSummary } from '../../features/weatherStations/types'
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

export function buildWxStationsGeoJson(stations: WxStationSummary[], metric: StationMetric): WxStationFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: stations.map((s) => {
      const label = stationLabel(s, metric)
      return {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [s.lng, s.lat] },
        properties: { id: s.id, name: s.name, image: wxStationImageId(label), sortKey: label === '–' ? 1 : 0 },
      }
    }),
  }
}
