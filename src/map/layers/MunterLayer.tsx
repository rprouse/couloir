import { useEffect, useMemo, useRef } from 'react'
import type { GeoJSONSource } from 'maplibre-gl'
import { useMap } from '../../hooks/useMap'
import { useMunterStore } from '../../store/munter'
import { useMunterLegs, useMunterLine } from '../../features/munter/useMunterLine'
import { flyToEntity } from '../flyToEntity'
import { buildMunterGeoJson } from './munterLayerData'
import {
  MUNTER_HIGHLIGHT_LAYER_ID,
  MUNTER_HIGHLIGHT_WIDTH,
  MUNTER_LINE_LAYER_ID,
  MUNTER_LINE_WIDTH,
  MUNTER_SOURCE_ID,
  WAYPOINTS_SYMBOLS_LAYER_ID,
} from './layerStyles'

// The time calculator's map layer: a loaded GPX file that isn't in the library
// (library routes and tracks are already drawn), and the leg under the pointer
// in the calculator, coloured by grade.
export function MunterLayer(): null {
  const map = useMap()
  const open = useMunterStore((s) => s.open)
  const source = useMunterStore((s) => s.source)
  const hoveredLeg = useMunterStore((s) => s.hoveredLeg)
  const line = useMunterLine()
  const legs = useMunterLegs(line)

  const data = useMemo(
    () => buildMunterGeoJson(open ? line : null, legs, hoveredLeg),
    [open, line, legs, hoveredLeg],
  )
  // install() runs from style.load, outside the render: it reads the latest
  // data from here.
  const dataRef = useRef(data)
  dataRef.current = data

  // Add the source and layers once the style is ready, and again after a
  // basemap swap. install() reads current state, as in RoutesLayer.
  useEffect(() => {
    if (!map) return
    const install = () => {
      if (map.getSource(MUNTER_SOURCE_ID)) return
      // Under the waypoint and photo markers when they're already there.
      const before = map.getLayer(WAYPOINTS_SYMBOLS_LAYER_ID) ? WAYPOINTS_SYMBOLS_LAYER_ID : undefined
      map.addSource(MUNTER_SOURCE_ID, { type: 'geojson', data: dataRef.current as never })
      map.addLayer(
        {
          id: MUNTER_LINE_LAYER_ID,
          type: 'line',
          source: MUNTER_SOURCE_ID,
          filter: ['==', ['get', 'role'], 'line'],
          paint: { 'line-color': ['get', 'color'], 'line-width': MUNTER_LINE_WIDTH },
          layout: { 'line-cap': 'round', 'line-join': 'round' },
        },
        before,
      )
      map.addLayer(
        {
          id: MUNTER_HIGHLIGHT_LAYER_ID,
          type: 'line',
          source: MUNTER_SOURCE_ID,
          filter: ['==', ['get', 'role'], 'highlight'],
          paint: { 'line-color': ['get', 'color'], 'line-width': MUNTER_HIGHLIGHT_WIDTH, 'line-opacity': 0.9 },
          layout: { 'line-cap': 'round', 'line-join': 'round' },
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
    const src = map.getSource(MUNTER_SOURCE_ID)
    if (!src || src.type !== 'geojson') return
    ;(src as GeoJSONSource).setData(data as never)
  }, [map, data])

  // Frame a newly loaded file: it may be anywhere. Keyed on its geometry, so
  // marking it added to the library doesn't move the map.
  const fileGeojson = source.kind === 'file' ? source.parsed.geojson : null
  useEffect(() => {
    if (!map || !open || !fileGeojson || fileGeojson.coordinates.length < 2) return
    flyToEntity(map, { kind: 'line', geojson: fileGeojson })
  }, [map, open, fileGeojson])

  return null
}
