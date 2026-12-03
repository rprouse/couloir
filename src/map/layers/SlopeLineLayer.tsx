import { useEffect, useMemo, useRef } from 'react'
import type { GeoJSONSource } from 'maplibre-gl'
import { useMap } from '../../hooks/useMap'
import { useSlopeProfileStore } from '../../store/slopeProfile'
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

// Phase 18: the route or track open in the detail panel, coloured by the
// slope of the terrain under it, when "Colour line by slope" is on.
export function SlopeLineLayer(): null {
  const map = useMap()
  const colorLine = useSlopeProfileStore((s) => s.colorLine)
  const status = useSlopeProfileStore((s) => s.status)
  const samples = useSlopeProfileStore((s) => s.samples)

  const data = useMemo(
    () => buildSlopeLineGeoJson(colorLine && status === 'ready' ? samples : []),
    [colorLine, status, samples],
  )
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
