import { useMemo } from 'react'
import type { Folder } from '../../types'
import { filterByTags } from '../../utils/tags'
import { useFoldersStore } from '../../store/folders'

// Phase 15 map visibility. An item is drawn only when all of these hold:
//   its category switch is on (handled by each map layer's layout visibility)
//   AND its folder is on (Unfiled: always)
//   AND its own switch is on (!hidden)
//   AND it passes the category's tag filter.
// Map layers and the Layers-tab counts go through selectShown, never
// filterByTags alone, so the map and the numbers always agree.

export interface Fileable {
  folder_id: string | null
  hidden: boolean
  tags: string[]
}

/** Ids of folders whose switch is off. */
export function hiddenFolderIds(folders: readonly Folder[]): ReadonlySet<string> {
  return new Set(folders.filter((f) => !f.visible).map((f) => f.id))
}

/** True when the item's folder and its own switch both allow it (ignores the category switch and tags). */
export function isSwitchedOn(item: Pick<Fileable, 'folder_id' | 'hidden'>, hiddenFolders: ReadonlySet<string>): boolean {
  return !item.hidden && (item.folder_id === null || !hiddenFolders.has(item.folder_id))
}

/** The items a map layer draws: switched on and passing the tag filter. The category switch is the layer's own. */
export function selectShown<T extends Fileable>(
  items: T[],
  hiddenFolders: ReadonlySet<string>,
  tagFilter: readonly string[],
): T[] {
  const switchedOn = items.filter((e) => isSwitchedOn(e, hiddenFolders))
  return filterByTags(switchedOn, tagFilter)
}

/** Why an item isn't drawn, or null when it is. Order: the broadest reason first. */
export type OffMapReason = 'category' | 'folder' | 'hidden' | 'tag'

export function offMapReason(
  item: Fileable,
  hiddenFolders: ReadonlySet<string>,
  categoryOn: boolean,
  tagFilter: readonly string[],
): OffMapReason | null {
  if (!categoryOn) return 'category'
  if (item.folder_id !== null && hiddenFolders.has(item.folder_id)) return 'folder'
  if (item.hidden) return 'hidden'
  if (filterByTags([item], tagFilter).length === 0) return 'tag'
  return null
}

export interface FolderSummary {
  total: number
  /** Items actually on the map (every condition, including category and tags). */
  shown: number
  /** Items whose own switch is off. */
  hiddenCount: number
  /** Some items have their own switch off and some on. */
  mixed: boolean
}

/**
 * Summary of a set of items (one folder's contents). `isOnMap` decides what
 * counts as shown, so the caller supplies the category switches and filters.
 */
export function folderSummary<T extends Fileable>(items: readonly T[], isOnMap: (item: T) => boolean): FolderSummary {
  let shown = 0
  let hiddenCount = 0
  for (const item of items) {
    if (item.hidden) hiddenCount++
    if (isOnMap(item)) shown++
  }
  return {
    total: items.length,
    shown,
    hiddenCount,
    mixed: hiddenCount > 0 && hiddenCount < items.length,
  }
}

/** Ids of folders that are off, memoized on the folders array. */
export function useHiddenFolderIds(): ReadonlySet<string> {
  const folders = useFoldersStore((s) => s.folders)
  return useMemo(() => hiddenFolderIds(folders), [folders])
}
