import { render, screen, waitFor } from '@testing-library/react'
import { act } from 'react'
import userEvent from '@testing-library/user-event'
import { RouteDrawPanel } from './RouteDrawPanel'
import { useRouteDrawStore } from '../../store/routeDraw'
import { useRoutesStore } from '../../store/routes'
import { useUiStore } from '../../store/ui'
import { useTagsStore } from '../../store/tags'
import { useFoldersStore } from '../../store/folders'
import { buildFolder } from '../../storage/contract'
import { InMemoryStorageProvider } from '../../storage/memory'
import { setStorage, clearStorage } from '../../storage/provider'
import { setDemSampler } from '../../map/dem'
import type { Route } from '../../types'

// recharts' ResponsiveContainer uses ResizeObserver which jsdom doesn't provide.
window.ResizeObserver = class ResizeObserver {
  observe() { /* no-op */ }
  unobserve() { /* no-op */ }
  disconnect() { /* no-op */ }
}

const LNG = -116
const lat = (m: number) => 49.5 + m / 111_195

const route: Route = {
  id: 'r1', user_id: 'local', name: 'Polar Peak', description: '',
  geojson: { type: 'LineString', coordinates: [[LNG, lat(0), 1500], [LNG, lat(500), 1800]] },
  source_hash: 'h', source_filename: 'polar.gpx', color: '#E05C2A',
  ates: null, technical_difficulty: null, kind: 'other', control_indices: null,
  distance_m: 500, elevation_gain_m: 300, elevation_loss_m: 0,
  folder_id: null, hidden: false, tags: [],
  created_at: '2026-01-01T00:00:00.000Z', updated_at: '2026-01-01T00:00:00.000Z',
}

const draw = () => useRouteDrawStore.getState()

beforeEach(async () => {
  const storage = new InMemoryStorageProvider()
  await storage.init()
  await storage.saveRoute(route)
  setStorage(storage)
  // Elevation = 1000 + metres north of 49.5°.
  setDemSampler({ sample: async (pts) => pts.map(([, la]) => 1000 + (la - 49.5) * 111_195) })
  useRoutesStore.setState({ routes: [route], loading: false, error: null })
  useTagsStore.setState({ tags: [], loading: false, error: null })
  useFoldersStore.setState({ folders: [] })
  useUiStore.setState(useUiStore.getInitialState())
})

afterEach(() => {
  act(() => draw().discard())
  clearStorage()
  setDemSampler(null)
})

describe('RouteDrawPanel', () => {
  it('renders nothing without a session', () => {
    const { container } = render(<RouteDrawPanel />)
    expect(container).toBeEmptyDOMElement()
  })

  it('prompts to start, then shows stats as points are added', async () => {
    act(() => draw().startNew())
    render(<RouteDrawPanel />)
    expect(screen.getByText('Click the map to start the route.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()

    act(() => {
      draw().append(LNG, lat(0))
      draw().append(LNG, lat(1000))
    })
    await waitFor(() => expect(screen.getByText('1000 m')).toBeInTheDocument()) // gain
    expect(screen.getByText('1.0 km')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled()
  })

  it('saves a new route with its details and opens it', async () => {
    const folder = buildFolder({ id: 'f1', name: 'Fernie' })
    useFoldersStore.setState({ folders: [folder] })
    useUiStore.setState({ importFolderId: 'f1' })
    act(() => {
      draw().startNew()
      draw().append(LNG, lat(0))
      draw().append(LNG, lat(400))
    })
    const user = userEvent.setup()
    render(<RouteDrawPanel />)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('button', { name: 'Save route' })).toBeDisabled()
    await user.type(screen.getByLabelText('Name'), 'Lizard bowl')
    expect(screen.getByLabelText('Folder')).toHaveValue('f1')
    await user.click(screen.getByRole('button', { name: 'Save route' }))

    await waitFor(() => expect(useRoutesStore.getState().routes).toHaveLength(2))
    const saved = useRoutesStore.getState().routes.find((r) => r.id !== 'r1')!
    expect(saved).toMatchObject({ name: 'Lizard bowl', folder_id: 'f1', source_filename: null })
    expect(useUiStore.getState().panel).toEqual({ mode: 'view', entityType: 'route', entityId: saved.id })
    expect(draw().session).toBeNull()
  })

  it('Back returns from the details to the drawing', async () => {
    act(() => {
      draw().startNew()
      draw().append(LNG, lat(0))
      draw().append(LNG, lat(400))
    })
    const user = userEvent.setup()
    render(<RouteDrawPanel />)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
  })

  it('Edit line saves the new line and returns to the route', async () => {
    act(() => draw().startEdit('r1'))
    const user = userEvent.setup()
    render(<RouteDrawPanel />)
    expect(screen.getByText('Edit line: Polar Peak')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled() // nothing changed yet
    act(() => draw().append(LNG, lat(800)))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(useUiStore.getState().panel).toEqual({ mode: 'view', entityType: 'route', entityId: 'r1' }))
    const saved = useRoutesStore.getState().routes[0]
    expect(saved.control_indices).toHaveLength(3)
    expect(saved.distance_m).toBeCloseTo(800, -1)
  })

  it('Cancel with changes asks before discarding', async () => {
    act(() => {
      draw().startNew()
      draw().append(LNG, lat(0))
    })
    const user = userEvent.setup()
    render(<RouteDrawPanel />)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('alertdialog', { name: 'Discard changes?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Keep editing' }))
    expect(draw().session).not.toBeNull()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Discard' }))
    expect(draw().session).toBeNull()
  })

  it('Undo, Redo and Remove point follow the store', async () => {
    act(() => {
      draw().startNew()
      draw().append(LNG, lat(0))
      draw().append(LNG, lat(100))
    })
    const user = userEvent.setup()
    render(<RouteDrawPanel />)
    expect(screen.getByRole('button', { name: 'Remove point' })).toBeDisabled()
    act(() => draw().select(1))
    await user.click(screen.getByRole('button', { name: 'Remove point' }))
    expect(draw().line.controls).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(draw().line.controls).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Redo' }))
    expect(draw().line.controls).toHaveLength(1)
  })
})
