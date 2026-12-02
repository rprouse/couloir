import { resolveImportFolderId, useFoldersStore } from './folders'
import { useUiStore } from './ui'
import { useRoutesStore } from './routes'
import { useTracksStore } from './tracks'
import { useWaypointsStore } from './waypoints'
import { usePhotosStore } from './photos'
import { InMemoryStorageProvider } from '../storage/memory'
import { clearStorage, getStorage, setStorage } from '../storage/provider'
import { buildFolder, buildPhoto, buildRoute, buildTrack, buildWaypoint } from '../storage/contract'

const names = () => useFoldersStore.getState().folders.map((f) => f.name)

describe('folders store', () => {
  beforeEach(async () => {
    const storage = new InMemoryStorageProvider()
    await storage.init()
    setStorage(storage)
    useFoldersStore.setState({ folders: [], loading: false, error: null })
    useRoutesStore.setState({ routes: [] })
    useTracksStore.setState({ tracks: [] })
    useWaypointsStore.setState({ waypoints: [] })
    usePhotosStore.setState({ photos: [] })
  })

  afterEach(() => {
    clearStorage()
    vi.useRealTimers()
  })

  it('loads folders from storage in storage order', async () => {
    await getStorage().saveFolder(buildFolder({ id: 'b', name: 'B', sort_order: 1 }))
    await getStorage().saveFolder(buildFolder({ id: 'a', name: 'A', sort_order: 0 }))
    await useFoldersStore.getState().load()
    expect(names()).toEqual(['A', 'B'])
  })

  it('records a load failure in error', async () => {
    vi.spyOn(getStorage(), 'getFolders').mockRejectedValueOnce(new Error('offline'))
    await useFoldersStore.getState().load()
    expect(useFoldersStore.getState().error).toMatch(/offline/)
  })

  it('creates visible folders at the end, trimmed, and persists them', async () => {
    const first = await useFoldersStore.getState().create('  Island Lake ')
    const second = await useFoldersStore.getState().create('Corbin')
    expect(first).toMatchObject({ name: 'Island Lake', visible: true, sort_order: 0 })
    expect(second.sort_order).toBe(1)
    expect(names()).toEqual(['Island Lake', 'Corbin'])
    expect((await getStorage().getFolders()).map((f) => f.id)).toEqual([first.id, second.id])
  })

  it('renames and switches a folder, bumping updated_at', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-01T10:00:00.000Z'))
    const folder = await useFoldersStore.getState().create('Old')
    vi.setSystemTime(new Date('2026-12-01T11:00:00.000Z'))
    await useFoldersStore.getState().rename(folder.id, 'New')
    await useFoldersStore.getState().setVisible(folder.id, false)
    const [stored] = await getStorage().getFolders()
    expect(stored).toMatchObject({ name: 'New', visible: false, updated_at: '2026-12-01T11:00:00.000Z' })
    expect(useFoldersStore.getState().folders[0]).toEqual(stored)
  })

  it('showOnly turns one folder on and the rest off, writing only what changes', async () => {
    const a = await useFoldersStore.getState().create('A')
    const b = await useFoldersStore.getState().create('B')
    const c = await useFoldersStore.getState().create('C')
    await useFoldersStore.getState().setVisible(b.id, false)
    const save = vi.spyOn(getStorage(), 'saveFolder')

    await useFoldersStore.getState().showOnly(b.id)

    expect(useFoldersStore.getState().folders.map((f) => [f.name, f.visible]))
      .toEqual([['A', false], ['B', true], ['C', false]])
    expect(save.mock.calls.map(([f]) => f.id).sort()).toEqual([a.id, b.id, c.id].sort())

    save.mockClear()
    await useFoldersStore.getState().showOnly(b.id)
    expect(save).not.toHaveBeenCalled()
  })

  it('showAllFolders turns every folder on', async () => {
    const a = await useFoldersStore.getState().create('A')
    await useFoldersStore.getState().create('B')
    await useFoldersStore.getState().setVisible(a.id, false)
    await useFoldersStore.getState().showAllFolders()
    expect(useFoldersStore.getState().folders.every((f) => f.visible)).toBe(true)
  })

  it('moves a folder up and down, and ignores moves past either end', async () => {
    await useFoldersStore.getState().create('A')
    const b = await useFoldersStore.getState().create('B')
    await useFoldersStore.getState().create('C')
    await useFoldersStore.getState().move(b.id, -1)
    expect(names()).toEqual(['B', 'A', 'C'])
    await useFoldersStore.getState().move(b.id, -1)
    expect(names()).toEqual(['B', 'A', 'C'])
    await useFoldersStore.getState().move(b.id, 1)
    await useFoldersStore.getState().move(b.id, 1)
    expect(names()).toEqual(['A', 'C', 'B'])
    expect((await getStorage().getFolders()).map((f) => f.name)).toEqual(['A', 'C', 'B'])
  })

  it('moves folders whose sort_order is tied', async () => {
    await getStorage().saveFolder(buildFolder({ id: 'a', name: 'A', sort_order: 0 }))
    await getStorage().saveFolder(buildFolder({ id: 'b', name: 'B', sort_order: 0 }))
    await useFoldersStore.getState().load()
    await useFoldersStore.getState().move('b', -1)
    expect(names()).toEqual(['B', 'A'])
  })

  it('remove deletes the folder and makes its items Unfiled in every entity store', async () => {
    const folder = await useFoldersStore.getState().create('Gone')
    const other = await useFoldersStore.getState().create('Kept')
    useRoutesStore.setState({
      routes: [buildRoute({ id: 'r1', folder_id: folder.id }), buildRoute({ id: 'r2', folder_id: other.id })],
    })
    useTracksStore.setState({ tracks: [buildTrack({ folder_id: folder.id })] })
    useWaypointsStore.setState({ waypoints: [buildWaypoint({ folder_id: folder.id })] })
    usePhotosStore.setState({ photos: [buildPhoto({ folder_id: folder.id })] })

    await useFoldersStore.getState().remove(folder.id)

    expect(names()).toEqual(['Kept'])
    expect(useRoutesStore.getState().routes.map((r) => r.folder_id)).toEqual([null, other.id])
    expect(useTracksStore.getState().tracks[0].folder_id).toBeNull()
    expect(useWaypointsStore.getState().waypoints[0].folder_id).toBeNull()
    expect(usePhotosStore.getState().photos[0].folder_id).toBeNull()
    expect((await getStorage().getFolders()).map((f) => f.name)).toEqual(['Kept'])
  })

  it('resolveImportFolderId drops a folder that no longer exists', async () => {
    const folder = await useFoldersStore.getState().create('Island Lake')
    useUiStore.getState().setImportFolderId(folder.id)
    expect(resolveImportFolderId()).toBe(folder.id)
    useUiStore.getState().setImportFolderId('gone')
    expect(resolveImportFolderId()).toBeNull()
    useUiStore.getState().setImportFolderId(null)
  })

  it('remove clears the new-items folder when it was the one deleted', async () => {
    const folder = await useFoldersStore.getState().create('Island Lake')
    useUiStore.getState().setImportFolderId(folder.id)
    await useFoldersStore.getState().remove(folder.id)
    expect(useUiStore.getState().importFolderId).toBeNull()
    expect(localStorage.getItem('couloir_import_folder')).toBeNull()
  })
})
