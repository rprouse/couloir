import { useEffect, useMemo } from 'react'
import type * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource } from 'maplibre-gl'
import { useMap } from '../../hooks/useMap'
import { useTracksStore } from '../../store/tracks'
import { useUiStore } from '../../store/ui'
import { useFoldersStore } from '../../store/folders'
import { hiddenFolderIds, selectShown, useHiddenFolderIds } from '../../features/folders/visibility'
import { buildTracksGeoJson } from './tracksLayerData'
import {
  TRACKS_ARROWS_LAYER_ID,
  TRACKS_HIT_LAYER_ID,
  TRACKS_LINE_LAYER_ID,
  TRACKS_SOURCE_ID,
  TRACK_LINE_DASH,
  TRACK_LINE_WIDTH,
} from './layerStyles'
import { lineHitWidth, pointEntityAt } from './lineHit'
import { ensureLineArrowImage, lineArrowLayer } from './lineArrowIcon'

const TRACKS_LAYER_IDS = [TRACKS_LINE_LAYER_ID, TRACKS_ARROWS_LAYER_ID, TRACKS_HIT_LAYER_ID] as const

export function TracksLayer(): null {
  const map = useMap()
  const tracks = useTracksStore((s) => s.tracks)
  const tagFilter = useUiStore((s) => s.tagFilters.tracks)
  const hiddenFolders = useHiddenFolderIds()
  const shown = useMemo(() => selectShown(tracks, hiddenFolders, tagFilter), [tracks, hiddenFolders, tagFilter])
  const visible = useUiStore((s) => s.layerVisibility.tracks)

  // (1) Add source and layer once the style is ready. addSource/addLayer
  // throw "Style is not done loading" if called before MapLibre has fetched
  // and parsed the style JSON — install() must wait for style.load.
  // setStyle() (basemap or key change) re-fires style.load; the listener
  // covers both first-load and subsequent style swaps.
  // install() reads fresh state from the stores so it can run later via
  // style.load with current data, not whatever was in scope at mount time.
  useEffect(() => {
    if (!map) return

    const install = () => {
      if (map.getSource(TRACKS_SOURCE_ID)) return
      const initialTracks = selectShown(
        useTracksStore.getState().tracks,
        hiddenFolderIds(useFoldersStore.getState().folders),
        useUiStore.getState().tagFilters.tracks,
      )
      const initialVisible = useUiStore.getState().layerVisibility.tracks
      const visibility = initialVisible ? 'visible' : 'none'
      map.addSource(TRACKS_SOURCE_ID, {
        type: 'geojson',
        data: buildTracksGeoJson(initialTracks) as never,
      })
      map.addLayer({
        id: TRACKS_LINE_LAYER_ID,
        type: 'line',
        source: TRACKS_SOURCE_ID,
        paint: {
          'line-color': ['get', 'color'],
          'line-width': TRACK_LINE_WIDTH,
          'line-dasharray': TRACK_LINE_DASH,
        },
        layout: { 'line-cap': 'round', 'line-join': 'round', visibility },
      })
      // A recording's arrows show the way it was skied.
      ensureLineArrowImage(map)
      map.addLayer(lineArrowLayer(TRACKS_ARROWS_LAYER_ID, TRACKS_SOURCE_ID, visibility) as never)
      // Invisible and wider than the drawn line: this layer takes the clicks.
      map.addLayer({
        id: TRACKS_HIT_LAYER_ID,
        type: 'line',
        source: TRACKS_SOURCE_ID,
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
        useUiStore.getState().openEntity('track', id)
      }
    }
    map.on('click', TRACKS_HIT_LAYER_ID, onClick)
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
    map.on('mouseenter', TRACKS_HIT_LAYER_ID, onEnter)
    map.on('mouseleave', TRACKS_HIT_LAYER_ID, onLeave)

    return () => {
      map.off('style.load', install)
      map.off('click', TRACKS_HIT_LAYER_ID, onClick)
      map.off('mouseenter', TRACKS_HIT_LAYER_ID, onEnter)
      map.off('mouseleave', TRACKS_HIT_LAYER_ID, onLeave)
    }
  }, [map])

  // (2) Sync GeoJSON when tracks or the tracks tag filter change.
  // The source may not exist yet — install() runs on style.load, which is
  // asynchronous. install() seeds the source with the current tracks via
  // useTracksStore.getState(), so the initial data isn't lost; this effect
  // handles every subsequent change. The guard short-circuits cleanly when
  // the source isn't installed yet.
  useEffect(() => {
    if (!map) return
    const src = map.getSource(TRACKS_SOURCE_ID)
    if (!src || src.type !== 'geojson') return
    // Local FeatureCollection in tracksLayerData.ts uses Track['geojson']
    // (LineStringZ — Z required) rather than GeoJSON.LineString (Z optional).
    // setData accepts the value at runtime; `as never` documents that we've
    // intentionally avoided pulling @types/geojson into the helper just to
    // satisfy a structural shape that's already correct for our use.
    ;(src as GeoJSONSource).setData(buildTracksGeoJson(shown) as never)
  }, [map, shown])

  // (3) Sync visibility on toggle change.
  useEffect(() => {
    if (!map) return
    if (!map.getLayer(TRACKS_LINE_LAYER_ID)) return
    const value = visible ? 'visible' : 'none'
    for (const id of TRACKS_LAYER_IDS) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', value)
    }
  }, [map, visible])

  return null
}
