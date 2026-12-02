import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { act } from 'react'
import { SearchPanel } from './SearchPanel'
import { useRoutesStore } from '../../store/routes'
import { useWaypointsStore } from '../../store/waypoints'
import { useUiStore } from '../../store/ui'
import { setMap } from '../../hooks/useMap'
import { __mocks__ } from '../../test/mocks/maplibre-gl'
import type { Route, Waypoint } from '../../types'
import { useFoldersStore } from '../../store/folders'
import { InMemoryStorageProvider } from '../../storage/memory'
import { clearStorage, getStorage, setStorage } from '../../storage/provider'
import { buildFolder, buildRoute } from '../../storage/contract'

describe('SearchPanel', () => {
  let map: InstanceType<typeof __mocks__.MockMap>
  beforeEach(() => {
    map = new __mocks__.MockMap()
    act(() => {
      setMap(map as never)
      useRoutesStore.setState({ routes: [{
        id: 'r1', name: 'Lone Tree Couloir', description: '', tags: [],
        geojson: { type: 'LineString', coordinates: [[-116, 49.5, 0], [-115.9, 49.6, 0]] },
      } as unknown as Route] })
      useWaypointsStore.setState({ waypoints: [{ id: 'w1', name: 'Lone Tree gate', description: '', lat: 49.5, lng: -116, tags: [] } as unknown as Waypoint] })
      useUiStore.setState({ panel: { mode: 'idle' }, layerVisibility: { routes: false, tracks: true, waypoints: true, photos: true } })
    })
  })
  afterEach(() => act(() => setMap(null)))

  it('shows a hint before typing', () => {
    render(<SearchPanel />)
    expect(screen.getByText(/search names and descriptions/i)).toBeInTheDocument()
  })

  it('groups results by type', () => {
    render(<SearchPanel />)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'lone' } })
    expect(screen.getByRole('heading', { name: 'Routes (1)' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Waypoints (1)' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /Tracks/ })).toBeNull()
  })

  it('shows an empty state when nothing matches', () => {
    render(<SearchPanel />)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } })
    expect(screen.getByText('No matches for “zzz”.')).toBeInTheDocument()
  })

  it('clicking a result shows its layer, frames it, and opens it', () => {
    render(<SearchPanel />)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'couloir' } })
    fireEvent.click(screen.getByRole('button', { name: /Lone Tree Couloir/ }))
    expect(useUiStore.getState().layerVisibility.routes).toBe(true)
    expect(map.fitBounds).toHaveBeenCalled()
    expect(useUiStore.getState().panel).toEqual({ mode: 'view', entityType: 'route', entityId: 'r1' })
  })

  describe('folders', () => {
    beforeEach(async () => {
      const storage = new InMemoryStorageProvider()
      await storage.init()
      setStorage(storage)
    })
    afterEach(() => {
      clearStorage()
      act(() => useFoldersStore.setState({ folders: [] }))
    })

    it('shows the folder a result is filed in', () => {
      act(() => {
        useFoldersStore.setState({ folders: [buildFolder({ id: 'f1', name: 'Island Lake' })] })
        useRoutesStore.setState({ routes: [buildRoute({ id: 'r1', name: 'Bear Bowl', folder_id: 'f1' })] })
      })
      render(<SearchPanel />)
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'bear' } })
      expect(screen.getByRole('button', { name: /Bear Bowl/ })).toHaveTextContent('Island Lake')
    })

    it('opening a hidden result in a folder that is off puts it back on the map', async () => {
      const folder = buildFolder({ id: 'f1', name: 'Island Lake', visible: false })
      const route = buildRoute({ id: 'r1', name: 'Bear Bowl', folder_id: 'f1', hidden: true })
      await getStorage().saveFolder(folder)
      await getStorage().saveRoute(route)
      act(() => {
        useFoldersStore.setState({ folders: [folder] })
        useRoutesStore.setState({ routes: [route] })
      })
      render(<SearchPanel />)
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'bear' } })
      fireEvent.click(screen.getByRole('button', { name: /Bear Bowl/ }))

      await waitFor(() => expect(useRoutesStore.getState().routes[0].hidden).toBe(false))
      await waitFor(() => expect(useFoldersStore.getState().folders[0].visible).toBe(true))
      expect((await getStorage().getRoute('r1'))?.hidden).toBe(false)
      expect(useUiStore.getState().panel).toEqual({ mode: 'view', entityType: 'route', entityId: 'r1' })
    })

    it('leaves a visible result and its folder alone', async () => {
      const folder = buildFolder({ id: 'f1' })
      const route = buildRoute({ id: 'r1', name: 'Bear Bowl', folder_id: 'f1' })
      act(() => {
        useFoldersStore.setState({ folders: [folder] })
        useRoutesStore.setState({ routes: [route] })
      })
      const setHidden = vi.spyOn(getStorage(), 'setHidden')
      const saveFolder = vi.spyOn(getStorage(), 'saveFolder')
      render(<SearchPanel />)
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'bear' } })
      fireEvent.click(screen.getByRole('button', { name: /Bear Bowl/ }))
      await waitFor(() => expect(useUiStore.getState().panel).toMatchObject({ mode: 'view' }))
      expect(setHidden).not.toHaveBeenCalled()
      expect(saveFolder).not.toHaveBeenCalled()
    })
  })
})
