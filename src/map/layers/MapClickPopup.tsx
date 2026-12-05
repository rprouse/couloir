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

// The one map-wide click handler for popups, so they can't stack:
// - a route, track, waypoint or photo wins (its layer's handler opens it);
// - an ATES point of interest, decision point or access route shows its
//   ATES popup;
// - anything else, an ATES zone included, shows the terrain at the point,
//   with the zone's rating when there is one.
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

    const onClick = (e: maplibregl.MapMouseEvent) => {
      closePopup()
      const ui = useUiStore.getState()
      if (ui.placement.mode !== 'idle') return

      const entityLayers = present(ENTITY_LAYER_IDS)
      if (entityLayers.length > 0 && map.queryRenderedFeatures(e.point, { layers: entityLayers }).length > 0) return

      let atesZone: AtesZoneAtPoint | null = null
      const atesLayers = ui.atesEnabled ? present(ATES_CLICK_LAYER_IDS) : []
      if (atesLayers.length > 0) {
        const hits = map.queryRenderedFeatures(e.point, { layers: atesLayers })
        const hit =
          ATES_CLICK_PRIORITY.map((kind) => hits.find((f) => f.properties?.kind === kind)).find(Boolean) ?? hits[0]
        const properties: Record<string, unknown> = hit?.properties ?? {}
        if (hit && properties.kind !== 'zone') {
          popup = new maplibregl.Popup({ className: styles.popup, maxWidth: POPUP_MAX_WIDTH })
            .setLngLat(e.lngLat)
            .setDOMContent(atesPopupContent(properties))
            .addTo(map)
          popupShowsAtes = true
          return
        }
        if (hit) {
          const text = (key: string) => (typeof properties[key] === 'string' ? (properties[key] as string) : '')
          atesZone = { areaName: text('areaName'), ates: text('ates'), description: text('description') }
        }
      }

      const container = document.createElement('div')
      const root = createRoot(container)
      root.render(<TerrainAtPointReadout lat={e.lngLat.lat} lng={e.lngLat.lng} atesZone={atesZone} />)
      const opened = new maplibregl.Popup({ className: styles.popup, maxWidth: POPUP_MAX_WIDTH })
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
      popup = opened.setLngLat(e.lngLat).setDOMContent(container).addTo(map)
      popupShowsAtes = atesZone !== null
    }
    map.on('click', onClick)

    return () => {
      map.off('click', onClick)
      unsubscribeUi()
      closePopup()
    }
  }, [map])

  return null
}
