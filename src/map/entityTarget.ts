import type { EntityType } from '../types'
import { getMap } from '../hooks/useMap'
import { usePhotosStore } from '../store/photos'
import { useRoutesStore } from '../store/routes'
import { useTracksStore } from '../store/tracks'
import { useUiStore } from '../store/ui'
import { useWaypointsStore } from '../store/waypoints'
import { flyToEntity, type FlyTarget } from './flyToEntity'

// Looked up at call time so the target reflects the latest store state.
export function flyTargetFor(type: EntityType, id: string): FlyTarget | null {
  switch (type) {
    case 'route': {
      const r = useRoutesStore.getState().routes.find((x) => x.id === id)
      return r ? { kind: 'line', geojson: r.geojson } : null
    }
    case 'track': {
      const t = useTracksStore.getState().tracks.find((x) => x.id === id)
      return t ? { kind: 'line', geojson: t.geojson } : null
    }
    case 'waypoint': {
      const w = useWaypointsStore.getState().waypoints.find((x) => x.id === id)
      return w ? { kind: 'point', lat: w.lat, lng: w.lng } : null
    }
    case 'photo': {
      const p = usePhotosStore.getState().photos.find((x) => x.id === id)
      return p ? { kind: 'point', lat: p.lat, lng: p.lng } : null
    }
  }
}

/** Frame the item on the map (when the map is up) and open its detail panel. */
export function flyToAndOpen(type: EntityType, id: string): void {
  const map = getMap()
  const target = flyTargetFor(type, id)
  if (map && target) flyToEntity(map, target)
  useUiStore.getState().openEntity(type, id)
}
