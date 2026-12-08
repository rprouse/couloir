import { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import * as maplibregl from 'maplibre-gl'
import { useMap } from '../../hooks/useMap'
import { useUiStore } from '../../store/ui'
import { ATES_CLICK_LAYER_IDS, ATES_CLICK_PRIORITY, ENTITY_LAYER_IDS } from './AtesLayer'
import { atesPopupContent } from './atesPopup'
import { TerrainAtPointReadout } from '../../features/terrainPoint/TerrainAtPointReadout'
import type { AtesZoneAtPoint } from '../../features/terrainPoint/TerrainReadout'
import styles from './MapPopup.module.css'

const POPUP_MAX_WIDTH = '280px'

// A finger held this long without moving reads the terrain.
export const LONG_PRESS_MS = 500
// More movement than this is a pan, not a press.
const LONG_PRESS_MOVE_PX = 10
// A click this soon after a touch came from that touch (browsers synthesize
// one after a tap; not all of them say so in pointerType).
const TOUCH_CLICK_WINDOW_MS = 800

type Point = { x: number; y: number }

// Closing on a map click is left to the click handler below: MapLibre's own
// closeOnClick would also close a popup a long press just opened when the
// lifted finger produces a click.
const newPopup = () =>
  new maplibregl.Popup({ className: styles.popup, maxWidth: POPUP_MAX_WIDTH, closeOnClick: false })

// The one map-wide click handler for popups, so they can't stack:
// - a route, track, waypoint or photo wins (its layer's handler opens it);
// - an ATES point of interest, decision point or access route shows its
//   ATES popup;
// - anything else, an ATES zone included, shows the terrain at the point,
//   with the zone's rating when there is one.
// With a finger, the terrain readout needs a long press, so it doesn't open
// on every tap; a tap still opens ATES feature popups and closes the open
// popup. With a mouse, a click does everything.
// Nothing happens while placing a waypoint or photo or drawing a route.
export function MapClickPopup(): null {
  const map = useMap()

  useEffect(() => {
    if (!map) return
    let popup: maplibregl.Popup | null = null
    // Whether the open popup shows ATES data, so switching ATES off closes it.
    let popupShowsAtes = false

    const closePopup = () => {
      const open = popup
      popup = null
      popupShowsAtes = false
      open?.remove()
    }
    const unsubscribeUi = useUiStore.subscribe((s, prev) => {
      if (prev.atesEnabled && !s.atesEnabled && popupShowsAtes) closePopup()
    })

    const present = (ids: readonly string[]) => ids.filter((id) => map.getLayer(id))

    // `terrain` false: only an ATES feature popup may open (a finger's tap).
    const openAt = (point: maplibregl.Point, lngLat: maplibregl.LngLat, terrain: boolean) => {
      closePopup()
      const ui = useUiStore.getState()
      if (ui.placement.mode !== 'idle') return

      const entityLayers = present(ENTITY_LAYER_IDS)
      if (entityLayers.length > 0 && map.queryRenderedFeatures(point, { layers: entityLayers }).length > 0) return

      let atesZone: AtesZoneAtPoint | null = null
      const atesLayers = ui.atesEnabled ? present(ATES_CLICK_LAYER_IDS) : []
      if (atesLayers.length > 0) {
        const hits = map.queryRenderedFeatures(point, { layers: atesLayers })
        const hit =
          ATES_CLICK_PRIORITY.map((kind) => hits.find((f) => f.properties?.kind === kind)).find(Boolean) ?? hits[0]
        const properties: Record<string, unknown> = hit?.properties ?? {}
        if (hit && properties.kind !== 'zone') {
          popup = newPopup()
            .setLngLat(lngLat)
            .setDOMContent(atesPopupContent(properties))
            .addTo(map)
          popupShowsAtes = true
          return
        }
        if (!terrain) return
        if (hit) {
          const text = (key: string) => (typeof properties[key] === 'string' ? (properties[key] as string) : '')
          atesZone = { areaName: text('areaName'), ates: text('ates'), description: text('description') }
        }
      }
      if (!terrain) return

      const container = document.createElement('div')
      const root = createRoot(container)
      root.render(<TerrainAtPointReadout lat={lngLat.lat} lng={lngLat.lng} atesZone={atesZone} />)
      const opened = newPopup()
      // The × button, a replacing click and unmount all end in 'close'.
      // Unmounting aborts the read in flight.
      const onClose = () => {
        opened.off('close', onClose)
        if (popup === opened) popup = null
        // Deferred: 'close' also fires from this effect's cleanup, during
        // React's commit, when a root can't unmount synchronously.
        queueMicrotask(() => root.unmount())
      }
      opened.on('close', onClose)
      popup = opened.setLngLat(lngLat).setDOMContent(container).addTo(map)
      popupShowsAtes = atesZone !== null
    }

    // ----- Touch: tap vs long press -----
    let lastTouchAt = -Infinity
    let pressTimer: ReturnType<typeof setTimeout> | null = null
    let pressStart: Point | null = null
    // The finger lifting after a long press can still produce a click; it
    // mustn't close the popup the press just opened.
    let swallowNextTouchClick = false

    const cancelPress = () => {
      if (pressTimer !== null) clearTimeout(pressTimer)
      pressTimer = null
      pressStart = null
    }
    const onTouchStart = (e: maplibregl.MapTouchEvent) => {
      lastTouchAt = performance.now()
      swallowNextTouchClick = false
      cancelPress()
      // Two fingers are a pinch or rotate.
      if (e.originalEvent.touches.length !== 1) return
      const { point, lngLat } = e
      pressStart = { x: point.x, y: point.y }
      pressTimer = setTimeout(() => {
        pressTimer = null
        pressStart = null
        swallowNextTouchClick = true
        openAt(point, lngLat, true)
      }, LONG_PRESS_MS)
    }
    const onTouchMove = (e: maplibregl.MapTouchEvent) => {
      if (pressStart === null) return
      const moved = Math.hypot(e.point.x - pressStart.x, e.point.y - pressStart.y)
      if (moved > LONG_PRESS_MOVE_PX || e.originalEvent.touches.length !== 1) cancelPress()
    }
    const onTouchEnd = () => {
      lastTouchAt = performance.now()
      cancelPress()
    }

    const isTouchClick = (e: maplibregl.MapMouseEvent): boolean =>
      (e.originalEvent as PointerEvent | undefined)?.pointerType === 'touch' ||
      performance.now() - lastTouchAt < TOUCH_CLICK_WINDOW_MS

    const onClick = (e: maplibregl.MapMouseEvent) => {
      if (!isTouchClick(e)) {
        openAt(e.point, e.lngLat, true)
        return
      }
      if (swallowNextTouchClick) {
        swallowNextTouchClick = false
        return
      }
      openAt(e.point, e.lngLat, false)
    }

    map.on('click', onClick)
    map.on('touchstart', onTouchStart)
    map.on('touchmove', onTouchMove)
    map.on('touchend', onTouchEnd)
    map.on('touchcancel', onTouchEnd)

    return () => {
      map.off('click', onClick)
      map.off('touchstart', onTouchStart)
      map.off('touchmove', onTouchMove)
      map.off('touchend', onTouchEnd)
      map.off('touchcancel', onTouchEnd)
      cancelPress()
      unsubscribeUi()
      closePopup()
    }
  }, [map])

  return null
}
