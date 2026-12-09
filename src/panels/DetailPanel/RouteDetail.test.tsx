import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { act } from 'react'
import userEvent from '@testing-library/user-event'
import { useMunterStore } from '../../store/munter'
import { useRouteDrawStore } from '../../store/routeDraw'
import { RouteDetail } from './RouteDetail'
import { useRoutesStore } from '../../store/routes'
import { useTracksStore } from '../../store/tracks'
import { useUiStore } from '../../store/ui'
import { useTagsStore } from '../../store/tags'
import { useFoldersStore } from '../../store/folders'
import { buildFolder } from '../../storage/contract'
import { InMemoryStorageProvider } from '../../storage/memory'
import { setStorage, clearStorage, getStorage } from '../../storage/provider'
import { DEFAULTS, ROUTE_KIND_COLORS, type Route } from '../../types'

// recharts' ResponsiveContainer uses ResizeObserver which jsdom doesn't provide.
window.ResizeObserver = class ResizeObserver {
  observe() { /* no-op */ }
  unobserve() { /* no-op */ }
  disconnect() { /* no-op */ }
}

const baseRoute: Route = {
  id: 'r1',
  user_id: 'local',
  name: 'Polar Peak',
  description: 'Classic spring line',
  geojson: {
    type: 'LineString',
    coordinates: [
      [-115, 49.5, 1800],
      [-115, 49.51, 2100],
    ],
  },
  source_hash: 'h',
  source_filename: 'polar.gpx',
  color: '#E05C2A',
  ates: 'complex',
  technical_difficulty: 'hard',
  kind: 'other',
  control_indices: null,
  distance_m: 4321,
  elevation_gain_m: 800,
  elevation_loss_m: 0,
  tags: [],
  folder_id: null,
  hidden: false,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
}

describe('RouteDetail', () => {
  beforeEach(async () => {
    const storage = new InMemoryStorageProvider()
    await storage.init()
    await storage.saveRoute(baseRoute)
    setStorage(storage)
    useRoutesStore.setState({ routes: [baseRoute], loading: false, error: null })
    useTagsStore.setState({ tags: [], loading: false, error: null })
    useUiStore.setState(useUiStore.getInitialState())
  })

  afterEach(() => {
    clearStorage()
  })

  it('view mode shows name, distance, ATES, technical, and source', () => {
    render(<RouteDetail routeId="r1" mode="view" />)
    expect(screen.getByText('Polar Peak')).toBeInTheDocument()
    expect(screen.getByText('4.3 km')).toBeInTheDocument()
    expect(screen.getByText('800 m')).toBeInTheDocument()
    expect(screen.getByText(/Complex/i)).toBeInTheDocument()
    expect(screen.getByText(/^Hard$/)).toBeInTheDocument()
    expect(screen.getByText('polar.gpx')).toBeInTheDocument()
  })

  it('view mode shows "Not rated" when ratings are null', () => {
    useRoutesStore.setState({
      routes: [{ ...baseRoute, ates: null, technical_difficulty: null }],
    })
    render(<RouteDetail routeId="r1" mode="view" />)
    expect(screen.getAllByText('Not rated').length).toBe(2)
  })

  it('Edit button transitions panel to edit mode', async () => {
    useUiStore.setState({ panel: { mode: 'view', entityType: 'route', entityId: 'r1' } })
    const user = userEvent.setup()
    render(<RouteDetail routeId="r1" mode="view" />)
    await user.click(screen.getByRole('button', { name: /^Edit$/ }))
    expect(useUiStore.getState().panel.mode).toBe('edit')
  })

  it('Edit line starts reshaping this route on the map', async () => {
    useUiStore.setState({ panel: { mode: 'view', entityType: 'route', entityId: 'r1' } })
    render(<RouteDetail routeId="r1" mode="view" />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Edit line' }))
    expect(useRouteDrawStore.getState().session).toEqual({ kind: 'edit', routeId: 'r1' })
    expect(useUiStore.getState().placement).toEqual({ mode: 'route' })
    useRouteDrawStore.getState().discard()
  })

  it('a drawn route says so as its source', () => {
    useRoutesStore.setState({ routes: [{ ...baseRoute, source_hash: 'drawn:x', source_filename: null }] })
    render(<RouteDetail routeId="r1" mode="view" />)
    expect(screen.getByText('Drawn in Couloir')).toBeInTheDocument()
  })

  it('Estimate time opens the time calculator on this route', async () => {
    useMunterStore.setState(useMunterStore.getInitialState())
    render(<RouteDetail routeId="r1" mode="view" />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Estimate time' }))
    expect(useMunterStore.getState().open).toBe(true)
    expect(useMunterStore.getState().source).toEqual({ kind: 'route', id: 'r1' })
  })

  it('edit form Save persists changes and returns to view', async () => {
    const user = userEvent.setup()
    render(<RouteDetail routeId="r1" mode="edit" />)
    const nameInput = screen.getByDisplayValue('Polar Peak')
    await user.clear(nameInput)
    await user.type(nameInput, 'Polar Peak West')

    await user.click(screen.getByRole('button', { name: /^Save$/ }))

    const after = useRoutesStore.getState().routes[0]
    expect(after.name).toBe('Polar Peak West')
    expect(useUiStore.getState().panel.mode).toBe('view')
  })

  it('Reverse direction flips the line and swaps gain and loss', async () => {
    render(<RouteDetail routeId="r1" mode="view" />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Reverse direction' }))
    await waitFor(() => expect(useRoutesStore.getState().routes[0].elevation_loss_m).toBe(800))
    const after = useRoutesStore.getState().routes[0]
    expect(after.id).toBe('r1')
    expect(after.elevation_gain_m).toBe(0)
    expect(after.geojson.coordinates).toEqual([...baseRoute.geojson.coordinates].reverse())
  })

  it('view mode shows the kind', () => {
    useRoutesStore.setState({ routes: [{ ...baseRoute, kind: 'run' }] })
    render(<RouteDetail routeId="r1" mode="view" />)
    expect(screen.getByText('Run')).toBeInTheDocument()
  })

  it('choosing a kind sets the colour to the kind colour, and Save stores both', async () => {
    const user = userEvent.setup()
    render(<RouteDetail routeId="r1" mode="edit" />)
    await user.selectOptions(screen.getByLabelText('Kind'), 'run')
    expect(screen.getByDisplayValue(ROUTE_KIND_COLORS.run.toLowerCase())).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Save$/ }))
    const after = useRoutesStore.getState().routes[0]
    expect(after.kind).toBe('run')
    expect(after.color).toBe(ROUTE_KIND_COLORS.run)
  })

  it('the colour can still be changed after choosing a kind', async () => {
    const user = userEvent.setup()
    render(<RouteDetail routeId="r1" mode="edit" />)
    await user.selectOptions(screen.getByLabelText('Kind'), 'access')
    const hex = screen.getByDisplayValue(ROUTE_KIND_COLORS.access)
    await user.clear(hex)
    await user.type(hex, '#123456')
    await user.click(screen.getByRole('button', { name: /^Save$/ }))
    const after = useRoutesStore.getState().routes[0]
    expect(after.kind).toBe('access')
    expect(after.color).toBe('#123456')
  })

  it('edit form rejects empty name', async () => {
    const user = userEvent.setup()
    render(<RouteDetail routeId="r1" mode="edit" />)
    const nameInput = screen.getByDisplayValue('Polar Peak')
    await user.clear(nameInput)
    expect(screen.getByRole('button', { name: /^Save$/ })).toBeDisabled()
  })

  it('edit form rejects invalid hex color', async () => {
    const user = userEvent.setup()
    render(<RouteDetail routeId="r1" mode="edit" />)
    // The color row has two inputs — a `<input type="color">` and the text
    // input — both initially showing the same hex value. Browsers (and
    // jsdom) normalize the color picker's `.value` to lowercase, so the
    // displayed value `#E05C2A` is unique to the text input. Keep the
    // exact-case query and rely on jsdom's normalization to disambiguate.
    const colorTextInput = screen.getByDisplayValue('#E05C2A')
    await user.clear(colorTextInput)
    await user.type(colorTextInput, 'not-a-color')
    expect(screen.getByRole('button', { name: /^Save$/ })).toBeDisabled()
  })

  it('Delete + Confirm removes the route and closes the panel', async () => {
    useUiStore.setState({ panel: { mode: 'view', entityType: 'route', entityId: 'r1' } })
    const user = userEvent.setup()
    render(<RouteDetail routeId="r1" mode="view" />)
    await user.click(screen.getByRole('button', { name: /^Delete$/ }))
    await user.click(screen.getByRole('button', { name: /^Confirm delete$/ }))
    expect(useRoutesStore.getState().routes).toHaveLength(0)
    expect(useUiStore.getState().panel.mode).toBe('idle')
  })

  it('edit assigns a tag and persists it', async () => {
    act(() => useTagsStore.setState({ tags: [{ id: 'tag1', name: 'Steep', color: '#EF4444', created_at: '' }] }))
    render(<RouteDetail routeId="r1" mode="edit" />)
    fireEvent.click(screen.getByRole('button', { name: 'Steep' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(async () => expect((await getStorage().getRoute('r1'))?.tags).toEqual(['tag1']))
  })

  it('edit converts the route to a track with the track default colour', async () => {
    useTracksStore.setState({ tracks: [], loading: false, error: null })
    const user = userEvent.setup()
    render(<RouteDetail routeId="r1" mode="edit" />)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Type' }), 'track')
    expect(screen.getByText(/converts this route to a track/i)).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'ATES' })).toBeNull()
    await user.click(screen.getByRole('button', { name: /^Save$/ }))
    await waitFor(() => expect(useTracksStore.getState().tracks).toHaveLength(1))
    expect(useTracksStore.getState().tracks[0]).toMatchObject({
      id: 'r1', name: 'Polar Peak', color: DEFAULTS.track.color, duration_s: null,
    })
    expect(useRoutesStore.getState().routes).toHaveLength(0)
    expect(await getStorage().getRoute('r1')).toBeNull()
    expect(useUiStore.getState().panel).toEqual({ mode: 'view', entityType: 'track', entityId: 'r1' })
  })

  describe('folder', () => {
    beforeEach(async () => {
      const folder = buildFolder({ id: 'f1', name: 'Island Lake' })
      await getStorage().saveFolder(folder)
      useFoldersStore.setState({ folders: [folder] })
    })

    it('view mode shows the folder, or Unfiled', () => {
      const { unmount } = render(<RouteDetail routeId="r1" mode="view" />)
      expect(screen.getByRole('combobox', { name: 'Folder' })).toHaveDisplayValue('Unfiled')
      unmount()
      useRoutesStore.setState({ routes: [{ ...baseRoute, folder_id: 'f1' }] })
      render(<RouteDetail routeId="r1" mode="view" />)
      expect(screen.getByRole('combobox', { name: 'Folder' })).toHaveDisplayValue('Island Lake')
    })

    it('view mode files the route straight away, without Edit', async () => {
      const user = userEvent.setup()
      render(<RouteDetail routeId="r1" mode="view" />)
      await user.selectOptions(screen.getByRole('combobox', { name: 'Folder' }), 'Island Lake')
      await waitFor(async () => expect((await getStorage().getRoute('r1'))?.folder_id).toBe('f1'))
      expect(useRoutesStore.getState().routes[0].folder_id).toBe('f1')
      expect(screen.getByRole('combobox', { name: 'Folder' })).toHaveDisplayValue('Island Lake')
    })

    it('view mode shows an error when the move fails', async () => {
      const user = userEvent.setup()
      vi.spyOn(getStorage(), 'saveRoute').mockRejectedValueOnce(new Error('offline'))
      render(<RouteDetail routeId="r1" mode="view" />)
      await user.selectOptions(screen.getByRole('combobox', { name: 'Folder' }), 'Island Lake')
      expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't move it/i)
      expect(useRoutesStore.getState().routes[0].folder_id).toBeNull()
    })

    it('edit files the route into a folder', async () => {
      const user = userEvent.setup()
      render(<RouteDetail routeId="r1" mode="edit" />)
      await user.selectOptions(screen.getByRole('combobox', { name: 'Folder' }), 'Island Lake')
      await user.click(screen.getByRole('button', { name: /^Save$/ }))
      await waitFor(async () => expect((await getStorage().getRoute('r1'))?.folder_id).toBe('f1'))
      expect(useRoutesStore.getState().routes[0].folder_id).toBe('f1')
    })

    it('converting to a track keeps the folder chosen in the form', async () => {
      useTracksStore.setState({ tracks: [], loading: false, error: null })
      const user = userEvent.setup()
      render(<RouteDetail routeId="r1" mode="edit" />)
      await user.selectOptions(screen.getByRole('combobox', { name: 'Folder' }), 'Island Lake')
      await user.selectOptions(screen.getByRole('combobox', { name: 'Type' }), 'track')
      await user.click(screen.getByRole('button', { name: /^Save$/ }))
      await waitFor(() => expect(useTracksStore.getState().tracks).toHaveLength(1))
      expect(useTracksStore.getState().tracks[0].folder_id).toBe('f1')
    })
  })
})
