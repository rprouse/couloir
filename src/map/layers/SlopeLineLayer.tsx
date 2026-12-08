import { useEffect, useMemo, useRef } from 'react'
import type { GeoJSONSource } from 'maplibre-gl'
import { useMap } from '../../hooks/useMap'
import { useSlopeProfileStore } from '../../store/slopeProfile'
import { useRoutesStore } from '../../store/routes'
import { useTracksStore } from '../../store/tracks'
import { useUiStore } from '../../store/ui'
import { selectShown, useHiddenFolderIds } from '../../features/folders/visibility'
import { buildSlopeLineGeoJson } from './slopeLineData'
import {
  SLOPE_LINE_CASING_COLOR,
  SLOPE_LINE_CASING_LAYER_ID,
  SLOPE_LINE_CASING_WIDTH,
  SLOPE_LINE_LAYER_ID,
  SLOPE_LINE_SOURCE_ID,
  SLOPE_LINE_WIDTH,
  WAYPOINTS_SYMBOLS_LAYER_ID,
} from './layerStyles'

// Whether the line the samples came from is still on the map as it was
// sampled: not deleted, hidden, filtered out or reshaped.
function useSampledLineShown(): boolean {
  const entityId = useSlopeProfileStore((s) => s.entityId)
  const geojson = useSlopeProfileStore((s) => s.geojson)
  const routes = useRoutesStore((s) => s.routes)
  const tracks = useTracksStore((s) => s.tracks)
  const tagFilters = useUiStore((s) => s.tagFilters)
  const layerVisibility = useUiStore((s) => s.layerVisibility)
  const hiddenFolders = useHiddenFolderIds()
  return useMemo(() => {
    if (entityId === null) return false
    const shown = [
      ...(layerVisibility.routes ? selectShown(routes, hiddenFolders, tagFilters.routes) : []),
      ...(layerVisibility.tracks ? selectShown(tracks, hiddenFolders, tagFilters.tracks) : []),
    ]
    return shown.some((line) => line.id === entityId && line.geojson === geojson)
  }, [entityId, geojson, routes, tracks, tagFilters, layerVisibility, hiddenFolders])
}

// Phase 18: the route or track open in the detail panel, coloured by the
// slope of the terrain under it, when "Colour line by slope" is on. It stays
// after the panel closes, while the line itself is still shown.
export function SlopeLineLayer(): null {
  const map = useMap()
  const colorLine = useSlopeProfileStore((s) => s.colorLine)
  const status = useSlopeProfileStore((s) => s.status)
  const samples = useSlopeProfileStore((s) => s.samples)
  const entityId = useSlopeProfileStore((s) => s.entityId)
  const viewing = useUiStore((s) => s.panel.mode !== 'idle' && 'entityId' in s.panel && s.panel.entityId === entityId)
  const lineShown = useSampledLineShown()
  const draw = colorLine && status === 'ready' && (viewing || lineShown)

  const data = useMemo(() => buildSlopeLineGeoJson(draw ? samples : []), [draw, samples])
  // install() runs from style.load, outside the render: it reads the latest
  // data from here.
  const dataRef = useRef(data)
  dataRef.current = data

  // Add the source and layers once the style is ready, and again after a
  // basemap swap, as in MunterLayer.
  useEffect(() => {
    if (!map) return
    const install = () => {
      if (map.getSource(SLOPE_LINE_SOURCE_ID)) return
      const before = map.getLayer(WAYPOINTS_SYMBOLS_LAYER_ID) ? WAYPOINTS_SYMBOLS_LAYER_ID : undefined
      map.addSource(SLOPE_LINE_SOURCE_ID, { type: 'geojson', data: dataRef.current as never })
      map.addLayer(
        {
          id: SLOPE_LINE_CASING_LAYER_ID,
          type: 'line',
          source: SLOPE_LINE_SOURCE_ID,
          paint: {
            'line-color': SLOPE_LINE_CASING_COLOR,
            'line-width': SLOPE_LINE_CASING_WIDTH,
            'line-opacity': 0.6,
          },
          layout: { 'line-cap': 'round', 'line-join': 'round' },
        },
        before,
      )
      map.addLayer(
        {
          id: SLOPE_LINE_LAYER_ID,
          type: 'line',
          source: SLOPE_LINE_SOURCE_ID,
          paint: { 'line-color': ['get', 'color'], 'line-width': SLOPE_LINE_WIDTH },
          layout: { 'line-cap': 'butt', 'line-join': 'round' },
        },
        before,
      )
    }
    if (map.isStyleLoaded()) install()
    map.on('style.load', install)
    return () => {
      map.off('style.load', install)
    }
  }, [map])

  useEffect(() => {
    if (!map) return
    const src = map.getSource(SLOPE_LINE_SOURCE_ID)
    if (!src || src.type !== 'geojson') return
    ;(src as GeoJSONSource).setData(data as never)
  }, [map, data])

  return null
}
