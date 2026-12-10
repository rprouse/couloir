import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FolderTree } from './FolderTree'
import { useUiStore } from '../../store/ui'
import { useFoldersStore } from '../../store/folders'
import { useRoutesStore } from '../../store/routes'
import { useTracksStore } from '../../store/tracks'
import { useWaypointsStore } from '../../store/waypoints'
import { usePhotosStore } from '../../store/photos'
import { InMemoryStorageProvider } from '../../storage/memory'
import { clearStorage, getStorage, setStorage } from '../../storage/provider'
import { buildFolder, buildPhoto, buildRoute, buildTrack, buildWaypoint } from '../../storage/contract'
import type { Folder, Photo, Route, Track, Waypoint } from '../../types'

interface Seed {
  folders?: Folder[]
  routes?: Route[]
  tracks?: Track[]
  waypoints?: Waypoint[]
  photos?: Photo[]
}

// Writes the seed to storage and loads every store from it, so actions that
// write through storage see the same data the tree shows.
async function seed({ folders = [], routes = [], tracks = [], waypoints = [], photos = [] }: Seed) {
  const s = getStorage()
  for (const f of folders) await s.saveFolder(f)
  for (const r of routes) await s.saveRoute(r)
  for (const t of tracks) await s.saveTrack(t)
  for (const w of waypoints) await s.saveWaypoint(w)
  for (const p of photos) await s.savePhoto(p, new Blob(['a']), new Blob(['b']))
  await Promise.all([
    useFoldersStore.getState().load(), useRoutesStore.getState().load(), useTracksStore.getState().load(),
    useWaypointsStore.getState().load(), usePhotosStore.getState().load(),
  ])
}

const group = (key: string) => {
  const el = document.querySelector<HTMLElement>(`[data-folder="${key}"]`)
  if (!el) throw new Error(`no group ${key}`)
  return within(el)
}

const islandLake = buildFolder({ id: 'f1', name: 'Island Lake', sort_order: 0 })
const lizard = buildFolder({ id: 'f2', name: 'Lizard Range', sort_order: 1 })

describe('FolderTree', () => {
  beforeEach(async () => {
    localStorage.clear()
    const storage = new InMemoryStorageProvider()
    await storage.init()
    setStorage(storage)
    useUiStore.setState(useUiStore.getInitialState())
    useFoldersStore.setState({ folders: [], loading: false, error: null })
  })
  afterEach(() => clearStorage())

  it('invites creating a folder when there are none', async () => {
    await seed({})
    render(<FolderTree />)
    expect(screen.getByText(/create a folder/i)).toBeInTheDocument()
  })

  it('lists folders alphabetically, then Unfiled, with shown-of-total counts', async () => {
    await seed({
      // sort_order says Lizard Range first; the tree goes by name.
      folders: [{ ...lizard, sort_order: 0 }, { ...islandLake, sort_order: 1 }],
      routes: [
        buildRoute({ id: 'r1', folder_id: 'f1' }),
        buildRoute({ id: 'r2', folder_id: 'f1', hidden: true }),
        buildRoute({ id: 'r3', folder_id: null }),
      ],
      waypoints: [buildWaypoint({ folder_id: 'f2' })],
    })
    render(<FolderTree />)
    const order = [...document.querySelectorAll('[data-folder]')].map((el) => el.getAttribute('data-folder'))
    expect(order).toEqual(['f1', 'f2', 'unfiled'])
    expect(group('f1').getByText('1 of 2')).toBeInTheDocument()
    expect(group('f2').getByText('1')).toBeInTheDocument()
    expect(group('unfiled').queryByRole('switch')).toBeNull()
  })

  it('hides Unfiled when nothing is unfiled', async () => {
    await seed({ folders: [islandLake], routes: [buildRoute({ folder_id: 'f1' })] })
    render(<FolderTree />)
    expect(document.querySelector('[data-folder="unfiled"]')).toBeNull()
  })

  it('expands a folder to list its items by type, and remembers it', async () => {
    const user = userEvent.setup()
    await seed({
      folders: [islandLake],
      routes: [buildRoute({ id: 'r1', name: 'Bear Bowl', folder_id: 'f1' })],
      tracks: [buildTrack({ id: 't1', name: 'Tour', folder_id: 'f1' })],
      waypoints: [buildWaypoint({ id: 'w1', name: 'Gate', folder_id: 'f1' })],
      photos: [buildPhoto({ id: 'p1', name: 'From the ridge', folder_id: 'f1' })],
    })
    render(<FolderTree />)
    expect(group('f1').queryByRole('list', { name: 'Island Lake items' })).toBeNull()

    await user.click(group('f1').getByRole('button', { name: 'Expand Island Lake' }))

    const items = group('f1').getByRole('list', { name: 'Island Lake items' })
    expect([...items.querySelectorAll('[data-item]')].map((el) => el.getAttribute('data-item')))
      .toEqual(['route:r1', 'track:t1', 'waypoint:w1', 'photo:p1'])
    expect(JSON.parse(localStorage.getItem('couloir_folders_expanded') ?? '[]')).toEqual(['f1'])
  })

  it('switches a folder off and on', async () => {
    const user = userEvent.setup()
    await seed({ folders: [islandLake] })
    render(<FolderTree />)
    await user.click(group('f1').getByRole('switch', { name: 'Show Island Lake on map' }))
    await waitFor(async () => expect((await getStorage().getFolders())[0].visible).toBe(false))
    expect(group('f1').getByRole('switch', { name: 'Show Island Lake on map' })).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByRole('button', { name: 'Show all folders' })).toBeInTheDocument()
  })

  it('switches a single item, writing its own flag', async () => {
    const user = userEvent.setup()
    await seed({ folders: [islandLake], routes: [buildRoute({ id: 'r1', name: 'Bear Bowl', folder_id: 'f1' })] })
    useUiStore.setState({ expandedFolders: ['f1'] })
    render(<FolderTree />)
    await user.click(group('f1').getByRole('switch', { name: 'Show Bear Bowl on map' }))
    await waitFor(async () => expect((await getStorage().getRoute('r1'))?.hidden).toBe(true))
    expect(group('f1').getByText('0 of 1')).toBeInTheDocument()
  })

  it('offers Show all / Hide all only while a folder is mixed, and they write to the items', async () => {
    const user = userEvent.setup()
    await seed({
      folders: [islandLake],
      routes: [buildRoute({ id: 'r1', folder_id: 'f1', hidden: true }), buildRoute({ id: 'r2', folder_id: 'f1' })],
      waypoints: [buildWaypoint({ id: 'w1', folder_id: 'f1' })],
    })
    useUiStore.setState({ expandedFolders: ['f1'] })
    render(<FolderTree />)

    await user.click(group('f1').getByRole('button', { name: 'Hide all' }))
    await waitFor(() => expect(useRoutesStore.getState().routes.every((r) => r.hidden)).toBe(true))
    expect(useWaypointsStore.getState().waypoints[0].hidden).toBe(true)
    expect((await getStorage().getRoute('r2'))?.hidden).toBe(true)
    // Not mixed any more: everything is hidden.
    expect(group('f1').queryByRole('button', { name: 'Hide all' })).toBeNull()

    // Pick one back, which makes it mixed again; then Show all.
    await user.click(group('f1').getAllByRole('switch', { name: /Show .* on map/ })[1])
    await user.click(await group('f1').findByRole('button', { name: 'Show all' }))
    await waitFor(() => expect(useRoutesStore.getState().routes.every((r) => !r.hidden)).toBe(true))
    expect(useWaypointsStore.getState().waypoints[0].hidden).toBe(false)
  })

  it('Show only this folder turns the others off', async () => {
    const user = userEvent.setup()
    await seed({ folders: [islandLake, lizard] })
    render(<FolderTree />)
    await user.click(group('f2').getByLabelText('Lizard Range actions'))
    await user.click(group('f2').getByRole('menuitem', { name: 'Show only this folder' }))
    await waitFor(() => expect(useFoldersStore.getState().folders.map((f) => f.visible)).toEqual([false, true]))
  })

  it('Show all items from the menu also turns the folder on', async () => {
    const user = userEvent.setup()
    await seed({
      folders: [buildFolder({ id: 'f1', name: 'Island Lake', visible: false })],
      routes: [buildRoute({ id: 'r1', folder_id: 'f1', hidden: true })],
    })
    render(<FolderTree />)
    await user.click(group('f1').getByLabelText('Island Lake actions'))
    await user.click(group('f1').getByRole('menuitem', { name: 'Show all items' }))
    await waitFor(() => expect(useFoldersStore.getState().folders[0].visible).toBe(true))
    expect(useRoutesStore.getState().routes[0].hidden).toBe(false)
  })

  it('creates a folder from the inline name field', async () => {
    const user = userEvent.setup()
    await seed({})
    render(<FolderTree />)
    await user.click(screen.getByRole('button', { name: 'New folder' }))
    await user.type(screen.getByRole('textbox', { name: 'New folder name' }), 'Corbin Pass{Enter}')
    await waitFor(async () => expect((await getStorage().getFolders()).map((f) => f.name)).toEqual(['Corbin Pass']))
    expect(document.querySelector('[data-folder]')).not.toBeNull()
  })

  it('cancels a new folder with Escape', async () => {
    const user = userEvent.setup()
    await seed({})
    render(<FolderTree />)
    await user.click(screen.getByRole('button', { name: 'New folder' }))
    await user.type(screen.getByRole('textbox', { name: 'New folder name' }), 'Nope{Escape}')
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(await getStorage().getFolders()).toEqual([])
  })

  it('renames a folder', async () => {
    const user = userEvent.setup()
    await seed({ folders: [islandLake] })
    render(<FolderTree />)
    await user.click(group('f1').getByLabelText('Island Lake actions'))
    await user.click(group('f1').getByRole('menuitem', { name: 'Rename' }))
    const input = group('f1').getByRole('textbox', { name: 'Folder name' })
    await user.clear(input)
    await user.type(input, 'Island Lake Lodge{Enter}')
    await waitFor(async () => expect((await getStorage().getFolders())[0].name).toBe('Island Lake Lodge'))
  })

  it('deletes a folder after confirming, moving its items to Unfiled', async () => {
    const user = userEvent.setup()
    await seed({ folders: [islandLake], routes: [buildRoute({ id: 'r1', folder_id: 'f1' })] })
    render(<FolderTree />)
    await user.click(group('f1').getByLabelText('Island Lake actions'))
    await user.click(group('f1').getByRole('menuitem', { name: 'Delete folder' }))
    expect(group('f1').getByText(/1 item move to Unfiled/)).toBeInTheDocument()
    await user.click(group('f1').getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(useFoldersStore.getState().folders).toEqual([]))
    expect(useRoutesStore.getState().routes[0].folder_id).toBeNull()
    expect(group('unfiled').getByText('1')).toBeInTheDocument()
  })

  it('opens an item when its name is clicked', async () => {
    const user = userEvent.setup()
    await seed({ routes: [buildRoute({ id: 'r1', name: 'Bear Bowl' })] })
    useUiStore.setState({ expandedFolders: ['unfiled'] })
    render(<FolderTree />)
    await user.click(screen.getByRole('button', { name: 'Bear Bowl' }))
    expect(useUiStore.getState().panel).toEqual({ mode: 'view', entityType: 'route', entityId: 'r1' })
  })

  it('dims an item the tag filter keeps off the map and says why', async () => {
    await seed({ routes: [buildRoute({ id: 'r1', name: 'Bear Bowl', tags: [] })] })
    useUiStore.setState({
      expandedFolders: ['unfiled'],
      tagFilters: { routes: ['t1'], tracks: [], waypoints: [], photos: [] },
    })
    render(<FolderTree />)
    const row = document.querySelector('[data-item="route:r1"]')
    expect(row).toHaveAttribute('title', expect.stringMatching(/tag filter/))
    expect(group('unfiled').getByText('0 of 1')).toBeInTheDocument()
  })

  it('shows an error when a write fails', async () => {
    const user = userEvent.setup()
    await seed({ folders: [islandLake] })
    vi.spyOn(getStorage(), 'saveFolder').mockRejectedValueOnce(new Error('offline'))
    render(<FolderTree />)
    await user.click(group('f1').getByRole('switch', { name: 'Show Island Lake on map' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't switch the folder/i)
  })

  describe('Move menu', () => {
    it('lists the other folders, Unfiled and New folder…', async () => {
      const user = userEvent.setup()
      await seed({ folders: [islandLake, lizard], routes: [buildRoute({ id: 'r1', name: 'Bear Bowl', folder_id: 'f1' })] })
      useUiStore.setState({ expandedFolders: ['f1'] })
      render(<FolderTree />)
      await user.click(group('f1').getByLabelText('Move Bear Bowl'))
      const menu = group('f1').getByRole('menu', { name: 'Move Bear Bowl to' })
      expect(within(menu).getAllByRole('menuitem').map((b) => b.textContent))
        .toEqual(['Lizard Range', 'Unfiled', 'New folder…'])
    })

    it('leaves Unfiled out for an item that is already Unfiled', async () => {
      const user = userEvent.setup()
      await seed({ folders: [islandLake], routes: [buildRoute({ id: 'r1', name: 'Bear Bowl' })] })
      useUiStore.setState({ expandedFolders: ['unfiled'] })
      render(<FolderTree />)
      await user.click(group('unfiled').getByLabelText('Move Bear Bowl'))
      const menu = group('unfiled').getByRole('menu', { name: 'Move Bear Bowl to' })
      expect(within(menu).getAllByRole('menuitem').map((b) => b.textContent)).toEqual(['Island Lake', 'New folder…'])
    })

    it('files an Unfiled item into a folder', async () => {
      const user = userEvent.setup()
      await seed({ folders: [islandLake], waypoints: [buildWaypoint({ id: 'w1', name: 'Gate' })] })
      useUiStore.setState({ expandedFolders: ['unfiled'] })
      render(<FolderTree />)
      await user.click(group('unfiled').getByLabelText('Move Gate'))
      await user.click(group('unfiled').getByRole('menuitem', { name: 'Island Lake' }))
      await waitFor(async () => expect((await getStorage().getWaypoint('w1'))?.folder_id).toBe('f1'))
      expect(useWaypointsStore.getState().waypoints[0].folder_id).toBe('f1')
      expect(group('f1').getByText('1')).toBeInTheDocument()
    })

    it('creates a folder and files the item into it', async () => {
      const user = userEvent.setup()
      await seed({ photos: [buildPhoto({ id: 'p1', name: 'Ridge' })] })
      useUiStore.setState({ expandedFolders: ['unfiled'] })
      render(<FolderTree />)
      await user.click(group('unfiled').getByLabelText('Move Ridge'))
      await user.click(group('unfiled').getByRole('menuitem', { name: 'New folder…' }))
      await user.type(group('unfiled').getByRole('textbox', { name: 'New folder name' }), 'Corbin{Enter}')
      await waitFor(() => expect(usePhotosStore.getState().photos[0].folder_id).not.toBeNull())
      const [folder] = await getStorage().getFolders()
      expect(folder.name).toBe('Corbin')
      expect((await getStorage().getPhoto('p1'))?.folder_id).toBe(folder.id)
    })

    it('shows an error when the move fails', async () => {
      const user = userEvent.setup()
      await seed({ folders: [islandLake], routes: [buildRoute({ id: 'r1', name: 'Bear Bowl' })] })
      useUiStore.setState({ expandedFolders: ['unfiled'] })
      vi.spyOn(getStorage(), 'saveRoute').mockRejectedValueOnce(new Error('offline'))
      render(<FolderTree />)
      await user.click(group('unfiled').getByLabelText('Move Bear Bowl'))
      await user.click(group('unfiled').getByRole('menuitem', { name: 'Island Lake' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't move the item/i)
    })
  })

  describe('drag and drop', () => {
    const row = (key: string) => {
      const el = document.querySelector<HTMLElement>(`[data-item="${key}"]`)
      if (!el) throw new Error(`no row ${key}`)
      return el
    }
    const groupEl = (key: string) => {
      const el = document.querySelector<HTMLElement>(`[data-folder="${key}"]`)
      if (!el) throw new Error(`no group ${key}`)
      return el
    }

    it('files an Unfiled item by dropping it on a collapsed folder, highlighting the folder', async () => {
      await seed({ folders: [islandLake], routes: [buildRoute({ id: 'r1', name: 'Bear Bowl' })] })
      useUiStore.setState({ expandedFolders: ['unfiled'] })
      render(<FolderTree />)

      fireEvent.dragStart(row('route:r1'))
      fireEvent.dragOver(groupEl('f1'))
      expect(groupEl('f1')).toHaveAttribute('data-drop-target', 'true')
      fireEvent.drop(groupEl('f1'))

      await waitFor(async () => expect((await getStorage().getRoute('r1'))?.folder_id).toBe('f1'))
      expect(useRoutesStore.getState().routes[0].folder_id).toBe('f1')
      expect(groupEl('f1')).not.toHaveAttribute('data-drop-target')
    })

    it('shows Unfiled as a drop target while dragging, even when it is empty', async () => {
      await seed({ folders: [islandLake], tracks: [buildTrack({ id: 't1', name: 'Tour', folder_id: 'f1' })] })
      useUiStore.setState({ expandedFolders: ['f1'] })
      render(<FolderTree />)
      expect(document.querySelector('[data-folder="unfiled"]')).toBeNull()

      fireEvent.dragStart(row('track:t1'))
      fireEvent.dragOver(groupEl('unfiled'))
      fireEvent.drop(groupEl('unfiled'))

      await waitFor(async () => expect((await getStorage().getTrack('t1'))?.folder_id).toBeNull())
      expect(group('unfiled').getByText('1')).toBeInTheDocument()
    })

    it('hides the empty Unfiled again when a drag is cancelled', async () => {
      await seed({ folders: [islandLake], tracks: [buildTrack({ id: 't1', folder_id: 'f1' })] })
      useUiStore.setState({ expandedFolders: ['f1'] })
      render(<FolderTree />)
      fireEvent.dragStart(row('track:t1'))
      expect(document.querySelector('[data-folder="unfiled"]')).not.toBeNull()
      fireEvent.dragEnd(row('track:t1'))
      expect(document.querySelector('[data-folder="unfiled"]')).toBeNull()
    })

    it('ignores a drop on the item’s own folder', async () => {
      await seed({ folders: [islandLake], routes: [buildRoute({ id: 'r1', folder_id: 'f1' })] })
      useUiStore.setState({ expandedFolders: ['f1'] })
      const save = vi.spyOn(getStorage(), 'saveRoute')
      render(<FolderTree />)
      fireEvent.dragStart(row('route:r1'))
      fireEvent.dragOver(groupEl('f1'))
      expect(groupEl('f1')).not.toHaveAttribute('data-drop-target')
      fireEvent.drop(groupEl('f1'))
      expect(save).not.toHaveBeenCalled()
    })
  })
})
