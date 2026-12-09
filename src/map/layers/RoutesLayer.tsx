import { useEffect, useMemo } from 'react'
import type * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource } from 'maplibre-gl'
import { useMap } from '../../hooks/useMap'
import { useRoutesStore } from '../../store/routes'
import { useUiStore } from '../../store/ui'
import { useFoldersStore } from '../../store/folders'
import { useRouteDrawStore, type DrawSession } from '../../store/routeDraw'
import type { Route } from '../../types'
import { hiddenFolderIds, selectShown, useHiddenFolderIds } from '../../features/folders/visibility'
import { buildRoutesGeoJson } from './routesLayerData'
import {
  ROUTES_ARROWS_LAYER_ID,
  ROUTES_GLOW_LAYER_ID,
  ROUTES_HIT_LAYER_ID,
  ROUTES_LABELS_LAYER_ID,
  ROUTES_LINE_LAYER_ID,
  ROUTES_RUN_LINE_LAYER_ID,
  ROUTES_SOURCE_ID,
  ROUTE_LINE_DASH,
  ROUTE_LINE_GLOW_OPACITY,
  ROUTE_LINE_GLOW_WIDTH,
  ROUTE_LINE_WIDTH,
  RUN_LABEL_COLOR,
  RUN_LABEL_FONT,
  RUN_LABEL_HALO_COLOR,
  RUN_LABEL_SIZE,
  RUN_LABELS_MINZOOM,
  RUN_LINE_WIDTH,
} from './layerStyles'
import { lineHitWidth, pointEntityAt } from './lineHit'
import { ensureLineArrowImage, lineArrowLayer } from './lineArrowIcon'

// Phase 27: runs are solid; Access, Tour and Other keep the dashed line.
const IS_RUN = ['==', ['get', 'kind'], 'run']
const NOT_RUN = ['!=', ['get', 'kind'], 'run']

// Every routes layer, so the Layers switch shows and hides them together.
// The labels layer is absent on a style without glyphs; setLayoutProperty
// skips layers that aren't there.
export const ROUTES_LAYER_IDS = [
  ROUTES_GLOW_LAYER_ID,
  ROUTES_LINE_LAYER_ID,
  ROUTES_RUN_LINE_LAYER_ID,
  ROUTES_ARROWS_LAYER_ID,
  ROUTES_LABELS_LAYER_ID,
  ROUTES_HIT_LAYER_ID,
] as const

const editingRouteId = (s: { session: DrawSession | null }): string | null =>
  s.session?.kind === 'edit' ? s.session.routeId : null

const withoutEdited = (routes: Route[], id: string | null): Route[] =>
  id === null ? routes : routes.filter((r) => r.id !== id)

export function RoutesLayer(): null {
  const map = useMap()
  const routes = useRoutesStore((s) => s.routes)
  const tagFilter = useUiStore((s) => s.tagFilters.routes)
  const hiddenFolders = useHiddenFolderIds()
  // A route whose line is being edited is drawn by RouteDrawLayer instead.
  const editingId = useRouteDrawStore(editingRouteId)
  const shown = useMemo(
    () => withoutEdited(selectShown(routes, hiddenFolders, tagFilter), editingId),
    [routes, hiddenFolders, tagFilter, editingId],
  )
  const visible = useUiStore((s) => s.layerVisibility.routes)

  // (1) Add source and layers once the style is ready. addSource/addLayer
  // throw "Style is not done loading" if called before MapLibre has fetched
  // and parsed the style JSON — install() must wait for style.load.
  // setStyle() (basemap or key change) re-fires style.load; the listener
  // covers both first-load and subsequent style swaps.
  // install() reads fresh state from the stores so it can run later via
  // style.load with current data, not whatever was in scope at mount time.
  useEffect(() => {
    if (!map) return

    const install = () => {
      if (map.getSource(ROUTES_SOURCE_ID)) return
      const initialRoutes = withoutEdited(
        selectShown(
          useRoutesStore.getState().routes,
          hiddenFolderIds(useFoldersStore.getState().folders),
          useUiStore.getState().tagFilters.routes,
        ),
        editingRouteId(useRouteDrawStore.getState()),
      )
      const initialVisible = useUiStore.getState().layerVisibility.routes
      const visibility = initialVisible ? 'visible' : 'none'
      map.addSource(ROUTES_SOURCE_ID, {
        type: 'geojson',
        data: buildRoutesGeoJson(initialRoutes) as never,
      })
      map.addLayer({
        id: ROUTES_GLOW_LAYER_ID,
        type: 'line',
        source: ROUTES_SOURCE_ID,
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ROUTE_LINE_GLOW_WIDTH,
          'line-opacity': ROUTE_LINE_GLOW_OPACITY,
          'line-blur': 1,
        },
        layout: { 'line-cap': 'round', 'line-join': 'round', visibility },
      })
      map.addLayer({
        id: ROUTES_LINE_LAYER_ID,
        type: 'line',
        source: ROUTES_SOURCE_ID,
        filter: NOT_RUN as never,
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ROUTE_LINE_WIDTH,
          'line-dasharray': ROUTE_LINE_DASH,
        },
        layout: { 'line-cap': 'round', 'line-join': 'round', visibility },
      })
      map.addLayer({
        id: ROUTES_RUN_LINE_LAYER_ID,
        type: 'line',
        source: ROUTES_SOURCE_ID,
        filter: IS_RUN as never,
        paint: {
          'line-color': ['get', 'color'],
          'line-width': RUN_LINE_WIDTH,
        },
        layout: { 'line-cap': 'round', 'line-join': 'round', visibility },
      })
      ensureLineArrowImage(map)
      map.addLayer(lineArrowLayer(ROUTES_ARROWS_LAYER_ID, ROUTES_SOURCE_ID, visibility) as never)
      // Run names follow the line, beside it rather than over the arrows.
      // Text needs the style's glyphs: without them the layer is left out.
      if (map.getStyle()?.glyphs) {
        map.addLayer({
          id: ROUTES_LABELS_LAYER_ID,
          type: 'symbol',
          source: ROUTES_SOURCE_ID,
          filter: IS_RUN as never,
          minzoom: RUN_LABELS_MINZOOM,
          layout: {
            visibility,
            'symbol-placement': 'line',
            'text-field': ['get', 'name'],
            'text-font': RUN_LABEL_FONT,
            'text-size': RUN_LABEL_SIZE,
            'text-offset': [0, -1],
            'text-max-angle': 30,
          },
          paint: {
            'text-color': RUN_LABEL_COLOR,
            'text-halo-color': RUN_LABEL_HALO_COLOR,
            'text-halo-width': 1.5,
          },
        })
      }
      // Invisible and wider than the drawn line: this layer takes the clicks.
      map.addLayer({
        id: ROUTES_HIT_LAYER_ID,
        type: 'line',
        source: ROUTES_SOURCE_ID,
        paint: {
          'line-color': '#000000',
          'line-opacity': 0,
          'line-width': lineHitWidth(),
        },
        layout: { 'line-cap': 'round', 'line-join': 'round', visibility },
      })
    }

    if (map.isStyleLoaded()) install()
    map.on('style.load', install)

    const onClick = (e: maplibregl.MapMouseEvent & { features?: maplibregl.MapGeoJSONFeature[] }) => {
      if (useUiStore.getState().placement.mode !== 'idle') return
      if (pointEntityAt(map, e.point)) return
      const id = e.features?.[0]?.properties?.id
      if (typeof id === 'string') {
        useUiStore.getState().openEntity('route', id)
      }
    }
    map.on('click', ROUTES_HIT_LAYER_ID, onClick)
    // Cursor affordance — show pointer when hovering a clickable line.
    // Guard against overriding the placement-mode crosshair.
    const onEnter = () => {
      if (useUiStore.getState().placement.mode !== 'idle') return
      map.getCanvas().style.cursor = 'pointer'
    }
    const onLeave = () => {
      if (useUiStore.getState().placement.mode === 'idle') {
        map.getCanvas().style.cursor = ''
      }
    }
    map.on('mouseenter', ROUTES_HIT_LAYER_ID, onEnter)
    map.on('mouseleave', ROUTES_HIT_LAYER_ID, onLeave)

    return () => {
      map.off('style.load', install)
      map.off('click', ROUTES_HIT_LAYER_ID, onClick)
      map.off('mouseenter', ROUTES_HIT_LAYER_ID, onEnter)
      map.off('mouseleave', ROUTES_HIT_LAYER_ID, onLeave)
    }
  }, [map])

  // (2) Sync GeoJSON when routes or the routes tag filter change.
  // The source may not exist yet — install() runs on style.load, which is
  // asynchronous. install() seeds the source with the current routes via
  // useRoutesStore.getState(), so the initial data isn't lost; this effect
  // handles every subsequent change. The guard short-circuits cleanly when
  // the source isn't installed yet.
  useEffect(() => {
    if (!map) return
    const src = map.getSource(ROUTES_SOURCE_ID)
    if (!src || src.type !== 'geojson') return
    // Local FeatureCollection in routesLayerData.ts uses Route['geojson']
    // (LineStringZ — Z required) rather than GeoJSON.LineString (Z optional).
    // setData accepts the value at runtime; `as never` documents that we've
    // intentionally avoided pulling @types/geojson into the helper just to
    // satisfy a structural shape that's already correct for our use.
    ;(src as GeoJSONSource).setData(buildRoutesGeoJson(shown) as never)
  }, [map, shown])

  // (3) Sync visibility on toggle change.
  useEffect(() => {
    if (!map) return
    if (!map.getLayer(ROUTES_LINE_LAYER_ID)) return
    const value = visible ? 'visible' : 'none'
    for (const id of ROUTES_LAYER_IDS) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', value)
    }
  }, [map, visible])

  return null
}
