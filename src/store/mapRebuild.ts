import { create } from 'zustand'

// Asks MapView to throw the MapLibre map away and build a new one in place,
// keeping the camera. It cures the GPU texture mix-up where tiles draw as
// stretched icons or letters (maplibre-gl-js#2811), which otherwise only a
// page reload fixes. Each request bumps the counter; MapView rebuilds when it
// sees a count it hasn't built for. Not persisted, not library data.
// How long MapView waits for MapLibre to get a lost WebGL context back
// before building a new map anyway.
export const CONTEXT_RESTORE_WAIT_MS = 5000

interface MapRebuildState {
  requests: number
  requestRebuild: () => void
}

export const useMapRebuildStore = create<MapRebuildState>((set) => ({
  requests: 0,
  requestRebuild: () => set((s) => ({ requests: s.requests + 1 })),
}))

export function requestMapRebuild(): void {
  useMapRebuildStore.getState().requestRebuild()
}
