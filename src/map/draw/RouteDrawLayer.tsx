import { useEffect, useMemo, useRef, useState } from 'react'
import type { GeoJSONSource } from 'maplibre-gl'
import { useMap } from '../../hooks/useMap'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useRouteDrawStore } from '../../store/routeDraw'
import { useRoutesStore } from '../../store/routes'
import { DEFAULTS } from '../../types'
import { bindDrawInteraction, bindDrawKeys, type DrawMap } from './drawInteraction'
import { EMPTY_DRAW_DATA, buildDrawGeoJson, type DragPreview } from './drawLayerData'

// The route editor on the map (Phase 17): the line being drawn, its insert
// handles and control-point handles, on top of every other layer. Installed
// once (and again after a basemap swap); empty when nothing is being drawn.

export const DRAW_SOURCE_ID = 'route-draw-source'
export const DRAW_CASING_LAYER_ID = 'route-draw-casing'
export const DRAW_LINE_LAYER_ID = 'route-draw-line'
export const DRAW_PENDING_LAYER_ID = 'route-draw-pending'
export const DRAW_MIDPOINTS_LAYER_ID = 'route-draw-midpoints'
export const DRAW_CONTROLS_LAYER_ID = 'route-draw-controls'

const DRAW_LINE_WIDTH = 3
const SELECTED_COLOR = '#FBBF24'
// Larger handles where the pointer is a finger.
const COARSE_POINTER_QUERY = '(pointer: coarse)'
const HANDLE_RADIUS = { fine: { control: 6, midpoint: 4 }, coarse: { control: 10, midpoint: 7 } } as const

export function RouteDrawLayer(): null {
  const map = useMap()
  const session = useRouteDrawStore((s) => s.session)
  const line = useRouteDrawStore((s) => s.line)
  const selected = useRouteDrawStore((s) => s.selected)
  const editedColor = useRoutesStore((s) =>
    session?.kind === 'edit' ? s.routes.find((r) => r.id === session.routeId)?.color : undefined,
  )
  const color = editedColor ?? DEFAULTS.route.color
  const coarse = useMediaQuery(COARSE_POINTER_QUERY)
  const radius = coarse ? HANDLE_RADIUS.coarse : HANDLE_RADIUS.fine
  const [drag, setDrag] = useState<DragPreview | null>(null)

  const data = useMemo(
    () => (session ? buildDrawGeoJson(line, selected, drag) : EMPTY_DRAW_DATA),
    [session, line, selected, drag],
  )
  const dataRef = useRef(data)
  dataRef.current = data
  const styleRef = useRef({ color, radius })
  styleRef.current = { color, radius }

  useEffect(() => {
    if (!map) return
    const install = () => {
      if (map.getSource(DRAW_SOURCE_ID)) return
      const { color: c, radius: r } = styleRef.current
      map.addSource(DRAW_SOURCE_ID, { type: 'geojson', data: dataRef.current as never })
      const segments = ['==', ['get', 'role'], 'segment']
      map.addLayer({
        id: DRAW_CASING_LAYER_ID,
        type: 'line',
        source: DRAW_SOURCE_ID,
        filter: segments as never,
        paint: { 'line-color': '#0e1014', 'line-width': DRAW_LINE_WIDTH + 3, 'line-opacity': 0.6 },
        layout: { 'line-cap': 'round', 'line-join': 'round' },
      })
      map.addLayer({
        id: DRAW_LINE_LAYER_ID,
        type: 'line',
        source: DRAW_SOURCE_ID,
        filter: ['all', segments, ['!', ['get', 'pending']]] as never,
        paint: { 'line-color': c, 'line-width': DRAW_LINE_WIDTH },
        layout: { 'line-cap': 'round', 'line-join': 'round' },
      })
      // Dashes can't be data-driven, so pending segments get their own layer.
      map.addLayer({
        id: DRAW_PENDING_LAYER_ID,
        type: 'line',
        source: DRAW_SOURCE_ID,
        filter: ['all', segments, ['get', 'pending']] as never,
        paint: { 'line-color': c, 'line-width': DRAW_LINE_WIDTH, 'line-dasharray': [2, 1.5] },
        layout: { 'line-join': 'round' },
      })
      map.addLayer({
        id: DRAW_MIDPOINTS_LAYER_ID,
        type: 'circle',
        source: DRAW_SOURCE_ID,
        filter: ['==', ['get', 'role'], 'midpoint'],
        paint: {
          'circle-radius': r.midpoint,
          'circle-color': '#FFFFFF',
          'circle-opacity': 0.55,
          'circle-stroke-color': c,
          'circle-stroke-width': 1.5,
        },
      })
      map.addLayer({
        id: DRAW_CONTROLS_LAYER_ID,
        type: 'circle',
        source: DRAW_SOURCE_ID,
        filter: ['==', ['get', 'role'], 'control'],
        paint: {
          'circle-radius': ['case', ['get', 'selected'], r.control + 2, r.control],
          'circle-color': ['case', ['get', 'selected'], SELECTED_COLOR, c],
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 2,
        },
      })
    }
    if (map.isStyleLoaded()) install()
    map.on('style.load', install)
    return () => {
      map.off('style.load', install)
    }
  }, [map])

  useEffect(() => {
    const src = map?.getSource(DRAW_SOURCE_ID)
    if (!src || src.type !== 'geojson') return
    ;(src as GeoJSONSource).setData(data as never)
  }, [map, data])

  // Colour and handle size follow the route and the pointer type.
  useEffect(() => {
    if (!map || !map.getLayer(DRAW_CONTROLS_LAYER_ID)) return
    map.setPaintProperty(DRAW_LINE_LAYER_ID, 'line-color', color)
    map.setPaintProperty(DRAW_PENDING_LAYER_ID, 'line-color', color)
    map.setPaintProperty(DRAW_MIDPOINTS_LAYER_ID, 'circle-stroke-color', color)
    map.setPaintProperty(DRAW_MIDPOINTS_LAYER_ID, 'circle-radius', radius.midpoint)
    map.setPaintProperty(DRAW_CONTROLS_LAYER_ID, 'circle-color', ['case', ['get', 'selected'], SELECTED_COLOR, color])
    map.setPaintProperty(DRAW_CONTROLS_LAYER_ID, 'circle-radius', [
      'case', ['get', 'selected'], radius.control + 2, radius.control,
    ])
  }, [map, color, radius])

  const active = session !== null
  useEffect(() => {
    if (!map || !active) return
    const store = useRouteDrawStore.getState
    const unbindPointer = bindDrawInteraction(
      map as unknown as DrawMap,
      { controls: DRAW_CONTROLS_LAYER_ID, midpoints: DRAW_MIDPOINTS_LAYER_ID },
      {
        append: (lng, lat) => store().append(lng, lat),
        move: (i, lng, lat) => store().move(i, lng, lat),
        insert: (i, lng, lat) => store().insert(i, lng, lat),
        select: (i) => store().select(i),
        preview: setDrag,
      },
    )
    const unbindKeys = bindDrawKeys(window, {
      removeSelected: () => store().removeSelected(),
      undo: () => store().undo(),
      redo: () => store().redo(),
    })
    return () => {
      unbindPointer()
      unbindKeys()
    }
  }, [map, active])

  return null
}
