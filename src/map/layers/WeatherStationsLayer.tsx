import { useEffect, useMemo } from 'react'
import type * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource } from 'maplibre-gl'
import { useMap } from '../../hooks/useMap'
import { useSettingsStore } from '../../store/settings'
import { useUiStore } from '../../store/ui'
import { WEATHER_STATIONS_REFRESH_MS, useWeatherStationsStore } from '../../store/weatherStations'
import { addMissingImageHandler } from '../missingImages'
import {
  WX_STATIONS_ATTRIBUTION,
  WX_STATIONS_DOTS_LAYER_ID,
  WX_STATIONS_DOTS_MINZOOM,
  WX_STATIONS_LABELS_MINZOOM,
  WX_STATIONS_LAYER_ID,
  WX_STATIONS_LAYER_IDS,
  WX_STATIONS_SOURCE_ID,
} from './layerStyles'
import { buildWxStationIcon, parseWxStationImageId, WX_STATION_FILL, WX_STATION_INK } from './wxStationIcons'
import { buildWxStationsGeoJson } from './wxStationsLayerData'

// How often the summary's age is checked while stations are on.
const TICK_MS = 60 * 1000

// Phase 26: Avalanche Canada's weather stations, drawn as avalanche.ca does:
// nothing zoomed right out, small circles from zoom 6, and from zoom 9 pills
// labelled with the last 24 h of snow or the air temperature (Settings). Loads the
// summary while switched on and refreshes it every 15 minutes; a click opens
// the station's panel.
export function WeatherStationsLayer(): null {
  const map = useMap()
  const enabled = useSettingsStore((s) => s.weatherStations.enabled)
  const metric = useSettingsStore((s) => s.weatherStations.metric)
  const stations = useWeatherStationsStore((s) => s.stations)
  const data = useMemo(() => buildWxStationsGeoJson(stations, metric), [stations, metric])

  // Keep the summary fresh while the layer is on. Off means no fetching.
  useEffect(() => {
    if (!enabled) return
    const refresh = () => {
      const { loadedAt, load } = useWeatherStationsStore.getState()
      if (loadedAt === null || Date.now() - loadedAt >= WEATHER_STATIONS_REFRESH_MS) void load()
    }
    refresh()
    const timer = setInterval(refresh, TICK_MS)
    return () => clearInterval(timer)
  }, [enabled])

  useEffect(() => {
    if (!map) return

    const removeImageHandler = addMissingImageHandler(map, (id) => {
      const label = parseWxStationImageId(id)
      if (label === null || map.hasImage(id)) return
      const { data: image, pixelRatio } = buildWxStationIcon(label)
      map.addImage(id, image, { pixelRatio })
    })

    const install = () => {
      if (map.getSource(WX_STATIONS_SOURCE_ID)) return
      const settings = useSettingsStore.getState().weatherStations
      map.addSource(WX_STATIONS_SOURCE_ID, {
        type: 'geojson',
        data: buildWxStationsGeoJson(useWeatherStationsStore.getState().stations, settings.metric) as never,
        attribution: WX_STATIONS_ATTRIBUTION,
      })
      const visibility = settings.enabled ? 'visible' : 'none'
      map.addLayer({
        id: WX_STATIONS_DOTS_LAYER_ID,
        type: 'circle',
        source: WX_STATIONS_SOURCE_ID,
        minzoom: WX_STATIONS_DOTS_MINZOOM,
        maxzoom: WX_STATIONS_LABELS_MINZOOM,
        layout: { visibility },
        paint: {
          'circle-radius': 4,
          'circle-color': WX_STATION_FILL,
          'circle-stroke-color': WX_STATION_INK,
          'circle-stroke-width': 1.25,
        },
      })
      map.addLayer({
        id: WX_STATIONS_LAYER_ID,
        type: 'symbol',
        source: WX_STATIONS_SOURCE_ID,
        minzoom: WX_STATIONS_LABELS_MINZOOM,
        layout: {
          'icon-image': ['get', 'image'],
          // Crowded stations give way to each other rather than piling up;
          // the ones with a number win.
          'icon-allow-overlap': false,
          'symbol-sort-key': ['get', 'sortKey'],
          visibility,
        },
      })
    }

    if (map.isStyleLoaded()) install()
    map.on('style.load', install)

    const onClick = (e: maplibregl.MapMouseEvent & { features?: maplibregl.MapGeoJSONFeature[] }) => {
      if (useUiStore.getState().placement.mode !== 'idle') return
      const id: unknown = e.features?.[0]?.properties?.id
      if (typeof id === 'string') useUiStore.getState().openStation(id)
    }
    const onEnter = () => {
      if (useUiStore.getState().placement.mode === 'idle') map.getCanvas().style.cursor = 'pointer'
    }
    const onLeave = () => {
      if (useUiStore.getState().placement.mode === 'idle') map.getCanvas().style.cursor = ''
    }
    for (const layer of WX_STATIONS_LAYER_IDS) {
      map.on('click', layer, onClick)
      map.on('mouseenter', layer, onEnter)
      map.on('mouseleave', layer, onLeave)
    }

    return () => {
      removeImageHandler()
      map.off('style.load', install)
      for (const layer of WX_STATIONS_LAYER_IDS) {
        map.off('click', layer, onClick)
        map.off('mouseenter', layer, onEnter)
        map.off('mouseleave', layer, onLeave)
      }
    }
  }, [map])

  useEffect(() => {
    if (!map) return
    const src = map.getSource(WX_STATIONS_SOURCE_ID)
    if (!src || src.type !== 'geojson') return
    ;(src as GeoJSONSource).setData(data as never)
  }, [map, data])

  useEffect(() => {
    if (!map) return
    for (const layer of WX_STATIONS_LAYER_IDS) {
      if (map.getLayer(layer)) map.setLayoutProperty(layer, 'visibility', enabled ? 'visible' : 'none')
    }
  }, [map, enabled])

  return null
}
