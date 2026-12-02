import { hideAllInFolder, moveToFolder, showAllInFolder } from './folderActions'
import { useFoldersStore } from '../../store/folders'
import { useRoutesStore } from '../../store/routes'
import { useTracksStore } from '../../store/tracks'
import { useWaypointsStore } from '../../store/waypoints'
import { usePhotosStore } from '../../store/photos'
import { InMemoryStorageProvider } from '../../storage/memory'
import { clearStorage, getStorage, setStorage } from '../../storage/provider'
import { buildFolder, buildPhoto, buildRoute, buildTrack, buildWaypoint } from '../../storage/contract'

// Seeds storage and the stores with: folder f1 (state given) holding a mixed
// set of items of every type, folder f2 holding one route, and one Unfiled
// waypoint.
async function seed(f1Visible: boolean) {
  const s = getStorage()
  const f1 = buildFolder({ id: 'f1', visible: f1Visible })
  const f2 = buildFolder({ id: 'f2', name: 'Other' })
  const routes = [
    buildRoute({ id: 'r1', folder_id: 'f1', hidden: true }),
    buildRoute({ id: 'r2', folder_id: 'f1' }),
    buildRoute({ id: 'r3', folder_id: 'f2', hidden: true }),
  ]
  const tracks = [buildTrack({ id: 't1', folder_id: 'f1' })]
  const waypoints = [
    buildWaypoint({ id: 'w1', folder_id: 'f1', hidden: true }),
    buildWaypoint({ id: 'w2', folder_id: null, hidden: true }),
  ]
  const photos = [buildPhoto({ id: 'p1', folder_id: 'f1' })]
  for (const f of [f1, f2]) await s.saveFolder(f)
  for (const r of routes) await s.saveRoute(r)
  for (const t of tracks) await s.saveTrack(t)
  for (const w of waypoints) await s.saveWaypoint(w)
  for (const p of photos) await s.savePhoto(p, new Blob(['a']), new Blob(['b']))
  useFoldersStore.setState({ folders: [f1, f2] })
  useRoutesStore.setState({ routes })
  useTracksStore.setState({ tracks })
  useWaypointsStore.setState({ waypoints })
  usePhotosStore.setState({ photos })
}

const hiddenById = () => Object.fromEntries([
  ...useRoutesStore.getState().routes,
  ...useTracksStore.getState().tracks,
  ...useWaypointsStore.getState().waypoints,
  ...usePhotosStore.getState().photos,
].map((e) => [e.id, e.hidden]))

describe('folder actions', () => {
  beforeEach(async () => {
    const storage = new InMemoryStorageProvider()
    await storage.init()
    setStorage(storage)
  })
  afterEach(() => clearStorage())

  it('Show all un-hides every item in the folder and turns the folder on', async () => {
    await seed(false)
    await showAllInFolder('f1')
    expect(hiddenById()).toEqual({ r1: false, r2: false, r3: true, t1: false, w1: false, w2: true, p1: false })
    expect(useFoldersStore.getState().folders.find((f) => f.id === 'f1')?.visible).toBe(true)
    expect((await getStorage().getRoute('r1'))?.hidden).toBe(false)
    expect((await getStorage().getWaypoint('w1'))?.hidden).toBe(false)
    expect((await getStorage().getFolders()).find((f) => f.id === 'f1')?.visible).toBe(true)
  })

  it('Hide all hides every item in the folder and leaves the folder on', async () => {
    await seed(true)
    await hideAllInFolder('f1')
    expect(hiddenById()).toEqual({ r1: true, r2: true, r3: true, t1: true, w1: true, w2: true, p1: true })
    expect(useFoldersStore.getState().folders.find((f) => f.id === 'f1')?.visible).toBe(true)
    expect((await getStorage().getPhoto('p1'))?.hidden).toBe(true)
  })

  it('Hide all leaves a folder that is off still off', async () => {
    await seed(false)
    await hideAllInFolder('f1')
    expect(useFoldersStore.getState().folders.find((f) => f.id === 'f1')?.visible).toBe(false)
  })

  it('acts on Unfiled items when the folder is null', async () => {
    await seed(true)
    await showAllInFolder(null)
    expect(hiddenById()).toMatchObject({ w2: false, r1: true, w1: true })
  })

  describe('moveToFolder', () => {
    const folderOf = async () => ({
      r2: (await getStorage().getRoute('r2'))?.folder_id,
      t1: (await getStorage().getTrack('t1'))?.folder_id,
      w2: (await getStorage().getWaypoint('w2'))?.folder_id,
      p1: (await getStorage().getPhoto('p1'))?.folder_id,
    })

    it('files every type into another folder or Unfiled, in the store and in storage', async () => {
      await seed(true)
      await moveToFolder('route', 'r2', 'f2')
      await moveToFolder('track', 't1', null)
      await moveToFolder('waypoint', 'w2', 'f1')
      await moveToFolder('photo', 'p1', 'f2')
      expect(await folderOf()).toEqual({ r2: 'f2', t1: null, w2: 'f1', p1: 'f2' })
      expect(useRoutesStore.getState().routes.find((r) => r.id === 'r2')?.folder_id).toBe('f2')
      expect(usePhotosStore.getState().photos[0].folder_id).toBe('f2')
    })

    it('keeps the item’s own switch', async () => {
      await seed(true)
      await moveToFolder('route', 'r1', 'f2')
      expect((await getStorage().getRoute('r1'))?.hidden).toBe(true)
    })

    it('writes nothing when the item is already in that folder', async () => {
      await seed(true)
      const save = vi.spyOn(getStorage(), 'saveRoute')
      await moveToFolder('route', 'r2', 'f1')
      expect(save).not.toHaveBeenCalled()
    })
  })

  it('sends no request for a type with nothing in the folder', async () => {
    await seed(true)
    const setHidden = vi.spyOn(getStorage(), 'setHidden')
    await hideAllInFolder('f2')
    expect(setHidden.mock.calls).toEqual([['route', ['r3'], true]])
  })
})
