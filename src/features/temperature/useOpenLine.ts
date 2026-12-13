import { useRoutesStore } from '../../store/routes'
import { useTracksStore } from '../../store/tracks'
import { useUiStore } from '../../store/ui'
import type { LineStringZ } from '../../types'

export interface OpenLine {
  kind: 'route' | 'track'
  name: string
  geojson: LineStringZ
}

/** The route or track open in the detail panel (behind a calculator), or null. */
export function useOpenLine(): OpenLine | null {
  const panel = useUiStore((s) => s.panel)
  const entityType = panel.mode === 'view' || panel.mode === 'edit' ? panel.entityType : null
  const entityId = panel.mode === 'view' || panel.mode === 'edit' ? panel.entityId : null
  const route = useRoutesStore((s) => (entityType === 'route' ? s.routes.find((r) => r.id === entityId) : undefined))
  const track = useTracksStore((s) => (entityType === 'track' ? s.tracks.find((t) => t.id === entityId) : undefined))
  if (route) return { kind: 'route', name: route.name, geojson: route.geojson }
  if (track) return { kind: 'track', name: track.name, geojson: track.geojson }
  return null
}
