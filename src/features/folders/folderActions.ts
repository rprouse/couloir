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

export async function hideAllInFolder(folderId: string | null): Promise<void> {
  await setHiddenInFolder(folderId, true)
}
