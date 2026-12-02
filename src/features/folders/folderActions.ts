import type { EntityType } from '../../types'
import { useFoldersStore } from '../../store/folders'
import { usePhotosStore } from '../../store/photos'
import { useRoutesStore } from '../../store/routes'
import { useTracksStore } from '../../store/tracks'
import { useWaypointsStore } from '../../store/waypoints'

// Show all / Hide all inside a folder (null = Unfiled). Both write each item's
// own switch, across all four types, whatever the tag filters and category
// switches say.
//
// - Show all also turns the folder on, so everything in it is back on the map.
// - Hide all leaves the folder's switch alone: with the folder on, switching a
//   few items back on shows just those.

const idsIn = <T extends { id: string; folder_id: string | null }>(items: readonly T[], folderId: string | null) =>
  items.filter((e) => e.folder_id === folderId).map((e) => e.id)

async function setHiddenInFolder(folderId: string | null, hidden: boolean): Promise<void> {
  // One request per type; setHidden skips empty lists.
  await Promise.all([
    useRoutesStore.getState().setHidden(idsIn(useRoutesStore.getState().routes, folderId), hidden),
    useTracksStore.getState().setHidden(idsIn(useTracksStore.getState().tracks, folderId), hidden),
    useWaypointsStore.getState().setHidden(idsIn(useWaypointsStore.getState().waypoints, folderId), hidden),
    usePhotosStore.getState().setHidden(idsIn(usePhotosStore.getState().photos, folderId), hidden),
  ])
}

export async function showAllInFolder(folderId: string | null): Promise<void> {
  await setHiddenInFolder(folderId, false)
  if (folderId !== null) await useFoldersStore.getState().setVisible(folderId, true)
}

/**
 * Put one item back on the map: switch it on, and turn its folder on if the
 * folder is off. Used when Search opens an item the user had hidden.
 */
export async function revealItem(type: EntityType, id: string): Promise<void> {
  const item = findItem(type, id)
  if (!item) return
  if (item.hidden) {
    const store = { route: useRoutesStore, track: useTracksStore, waypoint: useWaypointsStore, photo: usePhotosStore }[type]
    await store.getState().setHidden([id], false)
  }
  const folderId = item.folder_id
  if (folderId !== null && useFoldersStore.getState().folders.some((f) => f.id === folderId && !f.visible)) {
    await useFoldersStore.getState().setVisible(folderId, true)
  }
}

function findItem(type: EntityType, id: string): { hidden: boolean; folder_id: string | null } | undefined {
  switch (type) {
    case 'route': return useRoutesStore.getState().routes.find((e) => e.id === id)
    case 'track': return useTracksStore.getState().tracks.find((e) => e.id === id)
    case 'waypoint': return useWaypointsStore.getState().waypoints.find((e) => e.id === id)
    case 'photo': return usePhotosStore.getState().photos.find((e) => e.id === id)
  }
}

export async function hideAllInFolder(folderId: string | null): Promise<void> {
  await setHiddenInFolder(folderId, true)
}

/**
 * File one item into a folder (null = Unfiled). Goes through the store's
 * update, so it is an edit and bumps updated_at, as the Edit form does. Does
 * nothing when the item is already there. The item's own switch is left alone.
 */
export async function moveToFolder(type: EntityType, id: string, folderId: string | null): Promise<void> {
  const item = findItem(type, id)
  if (!item || item.folder_id === folderId) return
  const patch = { folder_id: folderId }
  switch (type) {
    case 'route': await useRoutesStore.getState().update(id, patch); break
    case 'track': await useTracksStore.getState().update(id, patch); break
    case 'waypoint': await useWaypointsStore.getState().update(id, patch); break
    case 'photo': await usePhotosStore.getState().update(id, patch); break
  }
}
