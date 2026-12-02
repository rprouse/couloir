import { useMemo, useState } from 'react'
import styles from './FolderTree.module.css'
import type { Folder } from '../../types'
import { SYMBOL_VIEWBOX } from '../../icons/symbolPaths'
import { uiIconPath } from '../../icons/uiIcons'
import { useFoldersStore } from '../../store/folders'
import { useRoutesStore } from '../../store/routes'
import { useTracksStore } from '../../store/tracks'
import { useWaypointsStore } from '../../store/waypoints'
import { usePhotosStore } from '../../store/photos'
import { UNFILED_KEY, useUiStore } from '../../store/ui'
import { getMap } from '../../hooks/useMap'
import { flyToAndOpen } from '../../map/entityTarget'
import { POINT_FLY_ZOOM } from '../../map/flyToEntity'
import { debug } from '../../utils/debug'
import { folderBounds, groupByFolder, LAYER_OF, libraryItems, type LibraryItem } from '../../features/folders/libraryItems'
import { offMapReason, useHiddenFolderIds } from '../../features/folders/visibility'
import { hideAllInFolder, moveToFolder, showAllInFolder } from '../../features/folders/folderActions'
import { FolderGroup, type FolderGroupActions } from './FolderGroup'
import { FolderNameInput } from './FolderNameInput'

const ZOOM_PADDING_PX = 60

// The Layers tab's library: folders (then Unfiled) with their items, each
// with a map switch. See docs/superpowers/plans/…-phase-15-folders-and-visibility.md.
export function FolderTree(): JSX.Element {
  const folders = useFoldersStore((s) => s.folders)
  const routes = useRoutesStore((s) => s.routes)
  const tracks = useTracksStore((s) => s.tracks)
  const waypoints = useWaypointsStore((s) => s.waypoints)
  const photos = usePhotosStore((s) => s.photos)
  const layerVisibility = useUiStore((s) => s.layerVisibility)
  const tagFilters = useUiStore((s) => s.tagFilters)
  const expandedFolders = useUiStore((s) => s.expandedFolders)
  const toggleFolderExpanded = useUiStore((s) => s.toggleFolderExpanded)
  const hiddenFolders = useHiddenFolderIds()
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState<LibraryItem | null>(null)

  const groups = useMemo(
    () => groupByFolder(libraryItems(routes, tracks, waypoints, photos)),
    [routes, tracks, waypoints, photos],
  )
  const unfiled = groups.get(null) ?? []

  const reasonFor = (item: LibraryItem) =>
    offMapReason(item, hiddenFolders, layerVisibility[LAYER_OF[item.type]], tagFilters[LAYER_OF[item.type]])

  // Every action writes to the server; a failure is shown above the tree.
  const run = (what: string, action: () => Promise<unknown>) => {
    setError(null)
    action().catch((err: unknown) => {
      debug(`${what} failed`, err)
      setError(`Couldn't ${what}. Check the connection to the server and try again.`)
    })
  }

  const zoomTo = (folderId: string | null) => {
    const map = getMap()
    const bounds = folderBounds(folderId, routes, tracks, waypoints, photos)
    if (map && bounds) map.fitBounds(bounds, { padding: ZOOM_PADDING_PX, maxZoom: POINT_FLY_ZOOM })
  }

  const actionsFor = (folder: Folder | null): FolderGroupActions => {
    const id = folder?.id ?? null
    const store = useFoldersStore.getState()
    // Folder-only actions; the Unfiled group (id null) never offers them.
    const onFolder = (what: string, action: (folderId: string) => Promise<unknown>) => {
      if (id !== null) run(what, () => action(id))
    }
    return {
      toggleExpanded: () => toggleFolderExpanded(id ?? UNFILED_KEY),
      setVisible: (visible) => onFolder('switch the folder', (f) => store.setVisible(f, visible)),
      rename: (name) => onFolder('rename the folder', (f) => store.rename(f, name)),
      zoom: () => zoomTo(id),
      showOnly: () => onFolder('show only this folder', (f) => store.showOnly(f)),
      showAll: () => run('show the items', () => showAllInFolder(id)),
      hideAll: () => run('hide the items', () => hideAllInFolder(id)),
      moveUp: () => onFolder('move the folder', (f) => store.move(f, -1)),
      moveDown: () => onFolder('move the folder', (f) => store.move(f, 1)),
      remove: () => onFolder('delete the folder', (f) => store.remove(f)),
      openItem: (item) => flyToAndOpen(item.type, item.id),
      toggleItem: (item) => run('switch the item', () => setItemHidden(item, !item.hidden)),
      moveItem: (item, folderId) => run('move the item', () => moveToFolder(item.type, item.id, folderId)),
      moveItemToNewFolder: (item, name) => run('move the item', async () => {
        const folder = await store.create(name)
        await moveToFolder(item.type, item.id, folder.id)
      }),
      startDrag: (item) => setDragging(item),
      endDrag: () => setDragging(null),
    }
  }

  const anyFolderOff = folders.some((f) => !f.visible)

  return (
    <section className={styles.tree} aria-labelledby="folders-heading">
      <div className={styles.header}>
        <h3 id="folders-heading" className={styles.heading}>Folders</h3>
        {anyFolderOff && (
          <button
            type="button"
            className={styles.textButton}
            onClick={() => run('show all folders', () => useFoldersStore.getState().showAllFolders())}
          >
            Show all folders
          </button>
        )}
        <button
          type="button"
          className={styles.iconButton}
          aria-label="New folder"
          title="New folder"
          onClick={() => setCreating(true)}
        >
          <svg viewBox={SYMBOL_VIEWBOX} width="18" height="18" aria-hidden="true">
            <path d={uiIconPath('create_new_folder')} fill="currentColor" />
          </svg>
        </button>
      </div>

      {error && <p className={styles.error} role="alert">{error}</p>}

      {creating && (
        <FolderNameInput
          label="New folder name"
          onSave={(name) => {
            setCreating(false)
            run('create the folder', () => useFoldersStore.getState().create(name))
          }}
          onCancel={() => setCreating(false)}
        />
      )}

      {folders.length === 0 && !creating && (
        <p className={styles.empty}>Create a folder to group routes, tracks, waypoints and photos by area.</p>
      )}

      <ul className={styles.groups}>
        {folders.map((folder, index) => (
          <FolderGroup
            key={folder.id}
            folder={folder}
            items={groups.get(folder.id) ?? []}
            expanded={expandedFolders.includes(folder.id)}
            isFirst={index === 0}
            isLast={index === folders.length - 1}
            offMapReason={reasonFor}
            dragging={dragging}
            actions={actionsFor(folder)}
          />
        ))}
        {/* Unfiled is also a drop target while dragging, even when empty. */}
        {(unfiled.length > 0 || dragging !== null) && (
          <FolderGroup
            folder={null}
            items={unfiled}
            expanded={expandedFolders.includes(UNFILED_KEY)}
            isFirst
            isLast
            offMapReason={reasonFor}
            dragging={dragging}
            actions={actionsFor(null)}
          />
        )}
      </ul>
    </section>
  )
}

function setItemHidden(item: LibraryItem, hidden: boolean): Promise<void> {
  switch (item.type) {
    case 'route': return useRoutesStore.getState().setHidden([item.id], hidden)
    case 'track': return useTracksStore.getState().setHidden([item.id], hidden)
    case 'waypoint': return useWaypointsStore.getState().setHidden([item.id], hidden)
    case 'photo': return usePhotosStore.getState().setHidden([item.id], hidden)
  }
}
