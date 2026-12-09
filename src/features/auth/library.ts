import type { StoreApi, UseBoundStore } from 'zustand'
import { useAtesAreasStore } from '../../store/atesAreas'
import { useConditionsStore } from '../../store/conditions'
import { useFoldersStore } from '../../store/folders'
import { useMunterStore } from '../../store/munter'
import { usePhotosStore } from '../../store/photos'
import { useRouteDrawStore } from '../../store/routeDraw'
import { useRoutesStore } from '../../store/routes'
import { useSettingsStore } from '../../store/settings'
import { useSlopeProfileStore } from '../../store/slopeProfile'
import { useSnowpackStore } from '../../store/snowpack'
import { useTagsStore } from '../../store/tags'
import { useTracksStore } from '../../store/tracks'
import { useUiStore } from '../../store/ui'
import { useWaypointsStore } from '../../store/waypoints'

// What belongs to a signed-in session: the library in the stores, and the
// server's Maptiler key. Loaded on sign-in, dropped on sign-out, so the next
// person to sign in on this browser never sees the last one's library.
// Preferences kept in localStorage (basemap, overlays, thresholds) stay.

// Stores that hold nothing but library data and what's derived from it.
const LIBRARY_STORES = [
  resetter(useRoutesStore), resetter(useTracksStore), resetter(useWaypointsStore), resetter(usePhotosStore),
  resetter(useTagsStore), resetter(useAtesAreasStore), resetter(useFoldersStore),
  resetter(useSlopeProfileStore), resetter(useRouteDrawStore), resetter(useSnowpackStore),
]

/** Puts a store back to how it was created. */
function resetter<T>(store: UseBoundStore<StoreApi<T>>): () => void {
  return () => store.setState(store.getInitialState(), true)
}

/** Fetches the server's Maptiler key, then starts every library load in parallel. */
export async function loadLibrary(): Promise<void> {
  // Before the first map render, so a new computer doesn't land on the
  // welcome screen asking for a key the server already has.
  await useSettingsStore.getState().loadServerKey()
  // Components show their empty or loading state until each slice fills in.
  void useRoutesStore.getState().load()
  void useTracksStore.getState().load()
  void useWaypointsStore.getState().load()
  void usePhotosStore.getState().load()
  void useTagsStore.getState().load()
  void useAtesAreasStore.getState().load()
  void useFoldersStore.getState().load()
  void useSnowpackStore.getState().load()
}

/** Empties the library from memory and closes anything open on it. */
export function resetLibrary(): void {
  for (const reset of LIBRARY_STORES) reset()
  useConditionsStore.getState().clear()
  useMunterStore.getState().close()
  const ui = useUiStore.getState()
  ui.cancelPlacement()
  ui.closePanel()
  useSettingsStore.setState({ serverMaptilerKey: null })
  useSettingsStore.getState().hydrateFromStorage()
}
