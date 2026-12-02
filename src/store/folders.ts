import { create } from 'zustand'
import type { Folder } from '../types'
import { getStorage } from '../storage/provider'
import { newId } from '../utils/id'
import { now } from '../utils/time'
import { useRoutesStore } from './routes'
import { useTracksStore } from './tracks'
import { useWaypointsStore } from './waypoints'
import { usePhotosStore } from './photos'
import { useUiStore } from './ui'

// Phase 15 folders: one level of named groups (usually an area). Kept sorted
// the way storage lists them: sort_order, then name ignoring case, then id.

interface FoldersState {
  folders: Folder[]
  loading: boolean
  error: string | null

  load: () => Promise<void>
  /** New folder at the end of the list. */
  create: (name: string) => Promise<Folder>
  rename: (id: string, name: string) => Promise<void>
  /** The folder's own map switch. */
  setVisible: (id: string, visible: boolean) => Promise<void>
  /** Turn this folder on and every other folder off. */
  showOnly: (id: string) => Promise<void>
  /** Turn every folder on. */
  showAllFolders: () => Promise<void>
  /** Swap with the neighbouring folder (-1 = up, 1 = down). No-op at either end. */
  move: (id: string, direction: -1 | 1) => Promise<void>
  /** Delete the folder; its items become Unfiled in storage and in the entity stores. */
  remove: (id: string) => Promise<void>
}

/**
 * The folder new items go to, or null (Unfiled) when none is chosen or the
 * chosen one no longer exists. Always read it through here: saving an item
 * with a folder id that isn't in the database breaks its foreign key.
 */
export function resolveImportFolderId(): string | null {
  const id = useUiStore.getState().importFolderId
  return id !== null && useFoldersStore.getState().folders.some((f) => f.id === id) ? id : null
}

export function sortFolders(folders: readonly Folder[]): Folder[] {
  return [...folders].sort((a, b) =>
    a.sort_order - b.sort_order ||
    a.name.toLowerCase().localeCompare(b.name.toLowerCase()) ||
    a.id.localeCompare(b.id))
}

export const useFoldersStore = create<FoldersState>((set, get) => {
  // Saves the changed folders and replaces them in state. Folders whose patch
  // changes nothing are skipped, so bulk actions only write what differs.
  const savePatched = async (patches: ReadonlyArray<[string, Partial<Folder>]>) => {
    const ts = now()
    const changed: Folder[] = []
    for (const [id, patch] of patches) {
      const existing = get().folders.find((f) => f.id === id)
      if (!existing) throw new Error(`folder ${id} not found`)
      const differs = (Object.keys(patch) as Array<keyof Folder>).some((k) => patch[k] !== existing[k])
      if (differs) changed.push({ ...existing, ...patch, updated_at: ts })
    }
    for (const folder of changed) await getStorage().saveFolder(folder)
    const byId = new Map(changed.map((f) => [f.id, f]))
    set((s) => ({ folders: sortFolders(s.folders.map((f) => byId.get(f.id) ?? f)) }))
  }

  return {
    folders: [],
    loading: false,
    error: null,

    load: async () => {
      set({ loading: true, error: null })
      try {
        const folders = await getStorage().getFolders()
        set({ folders, loading: false })
      } catch (err) {
        set({ error: String(err), loading: false })
      }
    },

    create: async (name) => {
      const ts = now()
      const folders = get().folders
      const folder: Folder = {
        id: newId(),
        user_id: 'local',
        name: name.trim(),
        visible: true,
        sort_order: folders.reduce((max, f) => Math.max(max, f.sort_order), -1) + 1,
        created_at: ts,
        updated_at: ts,
      }
      await getStorage().saveFolder(folder)
      set((s) => ({ folders: sortFolders([...s.folders, folder]) }))
      return folder
    },

    rename: (id, name) => savePatched([[id, { name: name.trim() }]]),

    setVisible: (id, visible) => savePatched([[id, { visible }]]),

    showOnly: (id) => savePatched(get().folders.map((f) => [f.id, { visible: f.id === id }])),

    showAllFolders: () => savePatched(get().folders.map((f) => [f.id, { visible: true }])),

    move: async (id, direction) => {
      const folders = get().folders
      const i = folders.findIndex((f) => f.id === id)
      const j = i + direction
      if (i < 0 || j < 0 || j >= folders.length) return
      // Renumber the whole list so ties (equal sort_order) can't block a move.
      const order = folders.map((f) => f.id)
      ;[order[i], order[j]] = [order[j], order[i]]
      await savePatched(order.map((fid, index) => [fid, { sort_order: index }]))
    },

    remove: async (id) => {
      await getStorage().deleteFolder(id)
      set((s) => ({ folders: s.folders.filter((f) => f.id !== id) }))
      if (useUiStore.getState().importFolderId === id) useUiStore.getState().setImportFolderId(null)
      const unfile = <T extends { folder_id: string | null }>(items: T[]): T[] =>
        items.some((e) => e.folder_id === id)
          ? items.map((e) => (e.folder_id === id ? { ...e, folder_id: null } : e))
          : items
      useRoutesStore.setState((s) => ({ routes: unfile(s.routes) }))
      useTracksStore.setState((s) => ({ tracks: unfile(s.tracks) }))
      useWaypointsStore.setState((s) => ({ waypoints: unfile(s.waypoints) }))
      usePhotosStore.setState((s) => ({ photos: unfile(s.photos) }))
    },
  }
})
