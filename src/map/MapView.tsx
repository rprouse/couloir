import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import styles from './MapView.module.css'
import { useSettingsStore } from '../store/settings'
import { useUiStore } from '../store/ui'
import { styleUrl, terrainSourceUrl } from './mapConfig'
import { createTileErrorMonitor, type TileErrorMonitor } from './errors/tileErrorMonitor'
import { BasemapControl } from './controls/BasemapControl'
import { TerrainControl } from './controls/TerrainControl'
import { NavigationAid } from './controls/NavigationAid'
import { LocateControl } from './controls/LocateControl'
import { setMap } from '../hooks/useMap'
import { TerrainOverlayLayer } from './layers/TerrainOverlayLayer'
import { FreezingLevelSync } from './layers/FreezingLevelSync'
import { AtesLayer } from './layers/AtesLayer'
import { WeatherStationsLayer } from './layers/WeatherStationsLayer'
import { MapClickPopup } from './layers/MapClickPopup'
import { RoutesLayer } from './layers/RoutesLayer'
import { TracksLayer } from './layers/TracksLayer'
import { MunterLayer } from './layers/MunterLayer'
import { SlopeLineLayer } from './layers/SlopeLineLayer'
import { WaypointsLayer } from './layers/WaypointsLayer'
import { PhotosLayer } from './layers/PhotosLayer'
import { ProfileHoverMarker } from './layers/ProfileHoverMarker'
import { RouteDrawLayer } from './draw/RouteDrawLayer'
import { usePlacementMapBinding } from './placement/usePlacementMapBinding'
import { usePhotoCursorPreview } from './placement/photoCursorPreview'
import { PhotoPositionMarker } from './placement/PhotoPositionMarker'
import { MAP_DEFAULTS } from '../types'
import { WelcomeScreen } from '../panels/Welcome/WelcomeScreen'
import { debug } from '../utils/debug'

export function MapView() {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const monitorRef = useRef<TileErrorMonitor | null>(null)
  usePlacementMapBinding()
  usePhotoCursorPreview()

  const maptilerKey = useSettingsStore((s) => s.maptilerKey)
  const setActiveTab = useUiStore((s) => s.setActiveTab)
  const activeBasemap = useUiStore((s) => s.activeBasemap)
  const terrainEnabled = useUiStore((s) => s.terrainEnabled)
  const terrainExaggeration = useUiStore((s) => s.terrainExaggeration)
  const [styleError, setStyleError] = useState<string | null>(null)
  // The map couldn't be created at all (no WebGL 2); nothing else will work.
  const [mapError, setMapError] = useState<string | null>(null)
  const [tileBannerVisible, setTileBannerVisible] = useState(false)

  // Map lifecycle driven by maptilerKey + activeBasemap:
  //   - null key: tear down any existing map.
  //   - key set, no map: create the map with the current basemap.
  //   - key OR basemap changed, map exists: rebind the style on the existing map.
  // The DEM source and terrain re-attach via installDem on style.load.
  // The map is destroyed on full unmount via the bottom effect.
  useEffect(() => {
    if (!maptilerKey) {
      if (mapRef.current) {
        mapRef.current.remove()
        mapRef.current = null
        setMap(null)
      }
      monitorRef.current = null
      return
    }
    if (!containerRef.current) return

    if (mapRef.current) {
      // Key or basemap changed; clear error UI and reset the rolling-window
      // monitor before rebinding the style.
      setStyleError(null)
      setTileBannerVisible(false)
      monitorRef.current?.reset()
      mapRef.current.setStyle(styleUrl(activeBasemap, maptilerKey))
      return
    }

    let map: maplibregl.Map
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: styleUrl(activeBasemap, maptilerKey),
        center: MAP_DEFAULTS.center,
        zoom: MAP_DEFAULTS.zoom,
        pitch: MAP_DEFAULTS.pitch,
        bearing: MAP_DEFAULTS.bearing,
        // Added below as a compact control in the bottom left.
        attributionControl: false,
      })
    } catch (err) {
      // MapLibre 6 needs WebGL 2 and throws GPUInitializationError without it.
      debug('map could not be created', err)
      setMapError(
        err instanceof maplibregl.GPUInitializationError
          ? "This browser can't draw the map: it needs WebGL 2. Check that hardware acceleration is on."
          : `The map couldn't start: ${err instanceof Error ? err.message : String(err)}`,
      )
      return
    }
    setMapError(null)
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-left')
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left')
    // The data credits (MapTiler, OpenStreetMap, Open-Meteo, Avalanche Canada)
    // must stay on the map. Compact, they show on load and fold into an ⓘ on
    // the first pan; bottom left beside the scale, so the terrain box can
    // sit at the bottom right.
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left')
    mapRef.current = map
    setMap(map)

    // Re-install the DEM source on every style.load. setStyle() (key change
    // and basemap switch) clears all sources, so reattaching here covers both
    // the initial load and every subsequent style swap.
    // Reads the key live from the settings store so a key change before this
    // fires uses the up-to-date value.
    const installDem = () => {
      const currentKey = useSettingsStore.getState().maptilerKey
      if (!currentKey) return
      if (!map.getSource('maptiler-dem')) {
        map.addSource('maptiler-dem', {
          type: 'raster-dem',
          url: terrainSourceUrl(currentKey),
          tileSize: 256,
        })
      }
      const { terrainEnabled, terrainExaggeration } = useUiStore.getState()
      if (terrainEnabled) {
        map.setTerrain({ source: 'maptiler-dem', exaggeration: terrainExaggeration })
      }
    }
    map.on('style.load', installDem)

    const monitor = createTileErrorMonitor({
      threshold: 3,
      windowMs: 10_000,
      onTrip: () => setTileBannerVisible(true),
    })
    monitorRef.current = monitor

    const handleError = (event: maplibregl.ErrorEvent) => {
      // A tile or style request failure carries an AJAXError (with status) and
      // the source in the event data; neither is in ErrorEvent's type.
      const { error, source } = event as maplibregl.ErrorEvent & {
        error: { status?: number }
        source?: { url?: string }
      }
      const status = error?.status
      const url = source?.url ?? ''
      debug('map error', status, url)
      if (url.includes('style.json') && status && status >= 400) {
        setStyleError(`Maptiler returned ${status}. Check your API key.`)
        setActiveTab('settings')
        return
      }
      monitor.recordError()
    }
    map.on('error', handleError)
  }, [maptilerKey, setActiveTab, activeBasemap])

  // React to terrain state changes (toggle + exaggeration slider).
  // Skips when the DEM source isn't installed yet — handled by installDem on
  // first style.load.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (!map.getSource('maptiler-dem')) return
    if (terrainEnabled) {
      map.setTerrain({ source: 'maptiler-dem', exaggeration: terrainExaggeration })
    } else {
      map.setTerrain(null)
    }
  }, [terrainEnabled, terrainExaggeration])

  // Switching to 2D flattens the view (a tilted map without terrain is just
  // a skewed picture); switching back to 3D tilts it to the default pitch.
  // Bearing is kept; only the north arrow resets that. Runs on a change
  // only, so the initial render doesn't move the map.
  const prevTerrainEnabled = useRef(terrainEnabled)
  useEffect(() => {
    const map = mapRef.current
    if (prevTerrainEnabled.current === terrainEnabled) return
    prevTerrainEnabled.current = terrainEnabled
    if (!map) return
    map.easeTo({ pitch: terrainEnabled ? MAP_DEFAULTS.pitch : 0 })
  }, [terrainEnabled])

  // Destroy the map only on full component unmount.
  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove()
        mapRef.current = null
      }
      setMap(null)
      monitorRef.current = null
    }
  }, [])

  if (!maptilerKey) return <WelcomeScreen />

  return (
    <div className={styles.container}>
      <div ref={containerRef} className={styles.canvas} data-testid="map-canvas" />
      <BasemapControl />
      <TerrainControl />
      <NavigationAid />
      <LocateControl />
      <TerrainOverlayLayer overlay="slope" />
      <TerrainOverlayLayer overlay="aspect" />
      <TerrainOverlayLayer overlay="freezing" />
      <FreezingLevelSync />
      <AtesLayer />
      {/* Under the library's own layers, so a waypoint on top of a station wins. */}
      <WeatherStationsLayer />
      <MapClickPopup />
      <RoutesLayer />
      <TracksLayer />
      <MunterLayer />
      <SlopeLineLayer />
      <WaypointsLayer />
      <PhotosLayer />
      <PhotoPositionMarker />
      <ProfileHoverMarker />
      <RouteDrawLayer />
      {mapError && (
        <div role="alert" className={styles.banner}>
          <span>{mapError}</span>
        </div>
      )}
      {styleError && (
        <div role="alert" className={styles.banner}>
          <span>{styleError}</span>
        </div>
      )}
      {tileBannerVisible && !styleError && (
        <div role="status" className={styles.banner}>
          <span>Tile loading is failing — your key may be invalid or over quota.</span>
          <button
            type="button"
            className={styles.bannerDismiss}
            onClick={() => setTileBannerVisible(false)}
            aria-label="Dismiss tile-error banner"
          >
            ×
          </button>
        </div>
      )}
    </div>
  )
}
