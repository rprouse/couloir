import { fireEvent, render, screen, within } from '@testing-library/react'
import { act } from 'react'
import userEvent from '@testing-library/user-event'
import { LayerPanel } from './LayerPanel'
import { useUiStore } from '../../store/ui'
import { useRoutesStore } from '../../store/routes'
import { useTracksStore } from '../../store/tracks'
import { useWaypointsStore } from '../../store/waypoints'
import { usePhotosStore } from '../../store/photos'
import { useTagsStore } from '../../store/tags'
import { useFoldersStore } from '../../store/folders'
import { buildFolder } from '../../storage/contract'
import type { Photo, Route, Track } from '../../types'

const stubPrompt = async () =>
  ({ choice: 'skip' as const, applyToAll: false })

const fakeRoute = (id: string): Route => ({
  id,
  user_id: 'local',
  name: id,
  description: '',
  geojson: { type: 'LineString', coordinates: [[-116, 49.5, 1500]] },
  source_hash: 'h',
  source_filename: null,
  color: '#E05C2A',
  ates: null,
  technical_difficulty: null,
  kind: 'other',
  control_indices: null,
  distance_m: 0,
  elevation_gain_m: 0,
  elevation_loss_m: 0,
  tags: [],
  folder_id: null,
  hidden: false,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
})

const fakeTrack = (id: string): Track => ({
  id,
  user_id: 'local',
  name: id,
  description: '',
  geojson: { type: 'LineString', coordinates: [[-116, 49.5, 1500]] },
  source_hash: 'h',
  source_filename: null,
  color: '#2A7BE0',
  distance_m: 0,
  elevation_gain_m: 0,
  elevation_loss_m: 0,
  duration_s: null,
  moving_time_s: null,
  recorded_at: null,
  tags: [],
  folder_id: null,
  hidden: false,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
})

describe('LayerPanel', () => {
  beforeEach(() => {
    useUiStore.setState(useUiStore.getInitialState())
    useRoutesStore.setState({ routes: [], loading: false, error: null })
    useTracksStore.setState({ tracks: [], loading: false, error: null })
    useWaypointsStore.setState({ waypoints: [], loading: false, error: null })
    usePhotosStore.setState({ photos: [], loading: false, error: null })
    useTagsStore.setState({ tags: [], loading: false, error: null })
    useUiStore.setState({ tagFilters: { routes: [], tracks: [], waypoints: [], photos: [] } })
  })

  it('remembers the "New items go to" folder', async () => {
    const user = userEvent.setup()
    useFoldersStore.setState({ folders: [buildFolder({ id: 'f1', name: 'Island Lake' })] })
    render(<LayerPanel promptDuplicate={stubPrompt} />)
    await user.click(screen.getByRole('button', { name: 'Add to library' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'New items go to' }), 'Island Lake')
    expect(useUiStore.getState().importFolderId).toBe('f1')
    expect(localStorage.getItem('couloir_import_folder')).toBe('f1')
    useUiStore.getState().setImportFolderId(null)
    useFoldersStore.setState({ folders: [] })
  })

  it('offers Add Photo in the Add to library menu', async () => {
    const user = userEvent.setup()
    render(<LayerPanel promptDuplicate={stubPrompt} />)
    await user.click(screen.getByRole('button', { name: 'Add to library' }))
    expect(screen.getByRole('button', { name: /add photo/i })).toBeInTheDocument()
  })

  it('shows zero counts for an empty store', () => {
    render(<LayerPanel promptDuplicate={stubPrompt} />)
    for (const label of ['Routes', 'Tracks', 'Waypoints', 'Photos']) {
      const row = screen.getByText(label).closest('[data-row]')
      expect(row?.querySelector('[data-count]')).toHaveAttribute('data-count', '0')
    }
  })

  it('reflects route and track counts from the stores', () => {
    useRoutesStore.setState({
      routes: [fakeRoute('a'), fakeRoute('b')],
      loading: false,
      error: null,
    })
    useTracksStore.setState({
      tracks: [fakeTrack('x')],
      loading: false,
      error: null,
    })
    render(<LayerPanel promptDuplicate={stubPrompt} />)
    const routesRow = screen.getByText('Routes').closest('[data-row]')
    const tracksRow = screen.getByText('Tracks').closest('[data-row]')
    expect(routesRow?.querySelector('[data-count]')).toHaveAttribute('data-count', '2')
    expect(tracksRow?.querySelector('[data-count]')).toHaveAttribute('data-count', '1')
  })

  it('toggles layer visibility when the switch is clicked', async () => {
    const user = userEvent.setup()
    render(<LayerPanel promptDuplicate={stubPrompt} />)
    await user.click(screen.getByRole('switch', { name: 'Routes' }))
    expect(screen.getByRole('switch', { name: 'Routes' })).not.toBeChecked()
    expect(useUiStore.getState().layerVisibility.routes).toBe(false)
  })

  it('toggles layer visibility when the visible label is clicked', async () => {
    const user = userEvent.setup()
    render(<LayerPanel promptDuplicate={stubPrompt} />)
    await user.click(screen.getByText('Tracks'))
    expect(screen.getByRole('switch', { name: 'Tracks' })).not.toBeChecked()
    expect(useUiStore.getState().layerVisibility.tracks).toBe(false)
  })

  it('updates the routes count when a route is added to the store after render', () => {
    const { rerender } = render(<LayerPanel promptDuplicate={stubPrompt} />)
    useRoutesStore.setState({
      routes: [fakeRoute('a')],
      loading: false,
      error: null,
    })
    rerender(<LayerPanel promptDuplicate={stubPrompt} />)
    const routesRow = screen.getByText('Routes').closest('[data-row]')
    expect(routesRow?.querySelector('[data-count]')).toHaveAttribute('data-count', '1')
  })

  it('dispatches startWaypointPlacement when Add Waypoint is chosen', async () => {
    const user = userEvent.setup()
    render(<LayerPanel promptDuplicate={stubPrompt} />)
    await user.click(screen.getByRole('button', { name: 'Add to library' }))
    await user.click(screen.getByRole('button', { name: /add waypoint/i }))
    expect(useUiStore.getState().placement.mode).toBe('waypoint')
  })

  it('reflects the live waypoint count via data-count attribute', () => {
    render(<LayerPanel promptDuplicate={stubPrompt} />)
    expect(screen.getByText('Waypoints').parentElement?.querySelector('[data-count]')?.getAttribute('data-count')).toBe('0')
    act(() => {
      useWaypointsStore.setState({
        waypoints: [
          {
            id: 'w1',
            user_id: 'local',
            name: 'A',
            description: '',
            lat: 49.5,
            lng: -116,
            elevation_m: 1500,
            category: 'summit',
            color: null,
            icon: null,
            tags: [],
            folder_id: null,
            hidden: false,
            created_at: '2026-01-01T00:00:00.000Z',
            updated_at: '2026-01-01T00:00:00.000Z',
          },
        ],
      })
    })
    expect(screen.getByText('Waypoints').parentElement?.querySelector('[data-count]')?.getAttribute('data-count')).toBe('1')
  })

  it('drops back to 0 when the last waypoint is removed', () => {
    render(<LayerPanel promptDuplicate={stubPrompt} />)
    act(() => {
      useWaypointsStore.setState({
        waypoints: [
          {
            id: 'w1',
            user_id: 'local',
            name: 'A',
            description: '',
            lat: 0,
            lng: 0,
            elevation_m: null,
            category: 'poi',
            color: null,
            icon: null,
            tags: [],
            folder_id: null,
            hidden: false,
            created_at: '2026-01-01T00:00:00.000Z',
            updated_at: '2026-01-01T00:00:00.000Z',
          },
        ],
      })
    })
    expect(screen.getByText('Waypoints').parentElement?.querySelector('[data-count]')?.getAttribute('data-count')).toBe('1')
    act(() => {
      useWaypointsStore.setState({ waypoints: [] })
    })
    expect(screen.getByText('Waypoints').parentElement?.querySelector('[data-count]')?.getAttribute('data-count')).toBe('0')
  })

  it('tracks the live photo count on add and delete', () => {
    render(<LayerPanel promptDuplicate={stubPrompt} />)
    const count = () =>
      screen.getByText('Photos').parentElement?.querySelector('[data-count]')?.getAttribute('data-count')
    expect(count()).toBe('0')
    act(() => usePhotosStore.setState({ photos: [{ id: 'p1' } as Photo] }))
    expect(count()).toBe('1')
    act(() => usePhotosStore.setState({ photos: [] }))
    expect(count()).toBe('0')
  })

  it('filters a layer by tag and shows "shown of total"', () => {
    act(() => {
      useTagsStore.setState({ tags: [{ id: 't1', name: 'Steep', color: '#EF4444', created_at: '' }] })
      useRoutesStore.setState({ routes: [{ ...fakeRoute('r1'), tags: ['t1'] }, fakeRoute('r2')] })
    })
    render(<LayerPanel promptDuplicate={stubPrompt} />)
    const row = screen.getByText('Routes').closest('li')!
    fireEvent.click(within(row).getByText('Filter'))
    fireEvent.click(within(row).getByLabelText('Steep'))
    expect(useUiStore.getState().tagFilters.routes).toEqual(['t1'])
    expect(within(row).getByText('1 of 2')).toBeInTheDocument()
    fireEvent.click(within(row).getByRole('button', { name: 'Clear filter' }))
    expect(useUiStore.getState().tagFilters.routes).toEqual([])
  })

  it('shows a hint under empty layers', () => {
    act(() => {
      useRoutesStore.setState({ routes: [] })
      useWaypointsStore.setState({ waypoints: [] })
    })
    render(<LayerPanel promptDuplicate={stubPrompt} />)
    expect(screen.getByText('Use Add to library to import a GPX route.')).toBeInTheDocument()
    expect(screen.getByText('Use Add to library to place a waypoint on the map.')).toBeInTheDocument()
  })

  it('hides the hint once the layer has data', () => {
    act(() => useRoutesStore.setState({ routes: [fakeRoute('r1')] }))
    render(<LayerPanel promptDuplicate={stubPrompt} />)
    expect(screen.queryByText('Use Add to library to import a GPX route.')).toBeNull()
  })

  it('keeps filters independent per layer', () => {
    act(() => useTagsStore.setState({ tags: [{ id: 't1', name: 'Steep', color: '#EF4444', created_at: '' }] }))
    render(<LayerPanel promptDuplicate={stubPrompt} />)
    const photos = screen.getByText('Photos').closest('li')!
    fireEvent.click(within(photos).getByText('Filter'))
    fireEvent.click(within(photos).getByLabelText('Steep'))
    expect(useUiStore.getState().tagFilters).toMatchObject({ routes: [], photos: ['t1'] })
  })
})
