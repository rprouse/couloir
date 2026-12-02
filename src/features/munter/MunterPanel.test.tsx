import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MunterPanel } from './MunterPanel'
import { useMunterStore } from '../../store/munter'
import { useTracksStore } from '../../store/tracks'
import { useRoutesStore } from '../../store/routes'
import { useUiStore } from '../../store/ui'
import type { LineStringZ, Track } from '../../types'

// recharts' ResponsiveContainer uses ResizeObserver, which jsdom lacks.
window.ResizeObserver = class ResizeObserver {
  observe() { /* no-op */ }
  unobserve() { /* no-op */ }
  disconnect() { /* no-op */ }
}

vi.mock('../import/ImportButton', () => ({ runImport: vi.fn(async () => undefined) }))
import { runImport } from '../import/ImportButton'

const promptDuplicate = vi.fn(async () => ({ choice: 'skip' as const, applyToAll: false }))

// ~111 m per step north: up 300 m then down 300 m.
const geojson: LineStringZ = {
  type: 'LineString',
  coordinates: [1000, 1100, 1200, 1300, 1200, 1100, 1000].map(
    (z, i): [number, number, number] => [-115, 49 + i * 0.001, z],
  ),
}

const track: Track = {
  id: 't1',
  user_id: 'local',
  name: 'Lap',
  description: '',
  geojson,
  source_hash: 'h',
  source_filename: null,
  color: '#2A7BE0',
  distance_m: 666,
  elevation_gain_m: 300,
  elevation_loss_m: 300,
  duration_s: 2 * 3600,
  moving_time_s: 3600,
  recorded_at: null,
  tags: [],
  folder_id: null,
  hidden: false,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
}

const GPX = `<?xml version="1.0"?>
<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1">
  <rte><name>Loaded line</name>
    <rtept lat="49.000" lon="-115"><ele>1000</ele></rtept>
    <rtept lat="49.001" lon="-115"><ele>1200</ele></rtept>
    <rtept lat="49.002" lon="-115"><ele>1000</ele></rtept>
  </rte>
</gpx>`

function results(): HTMLElement {
  return screen.getByRole('heading', { name: 'Results' }).parentElement as HTMLElement
}

function resultValue(label: string): string {
  const dt = within(results()).getByText(label)
  return dt.nextElementSibling?.textContent ?? ''
}

describe('MunterPanel', () => {
  beforeEach(() => {
    localStorage.clear()
    useMunterStore.setState(useMunterStore.getInitialState())
    useUiStore.setState(useUiStore.getInitialState())
    useTracksStore.setState({ tracks: [track], loading: false, error: null })
    useRoutesStore.setState({ routes: [], loading: false, error: null })
    vi.mocked(runImport).mockClear()
  })

  it('renders nothing when closed', () => {
    const { container } = render(<MunterPanel promptDuplicate={promptDuplicate} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('calculates manual legs', async () => {
    useMunterStore.getState().openManual()
    render(<MunterPanel promptDuplicate={promptDuplicate} />)
    const user = userEvent.setup()
    // Leg 1 uphill skiing: 4 km + 800 m = 12 units / 4 = 3 h
    await user.type(screen.getByLabelText('Leg 1 distance (km)'), '4')
    await user.type(screen.getByLabelText('Leg 1 elevation change (m)'), '800')
    // Leg 2 downhill skiing: 12 units / 10 = 1 h 12 m
    await user.type(screen.getByLabelText('Leg 2 distance (km)'), '4')
    await user.type(screen.getByLabelText('Leg 2 elevation change (m)'), '800')

    expect(resultValue('Travel time')).toBe('4 h 12 m')
    fireEvent.change(screen.getByLabelText('Breaks and transitions (min)'), { target: { value: '30' } })
    expect(resultValue('Total')).toBe('4 h 42 m')
    // 07:30 + 4 h 42 m
    expect(resultValue('Finish')).toBe('12:12')
  })

  it('changes a manual leg travel mode', async () => {
    useMunterStore.getState().openManual()
    render(<MunterPanel promptDuplicate={promptDuplicate} />)
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Leg 2 distance (km)'), '6')
    await user.selectOptions(screen.getByLabelText('Leg 2 travel'), 'hike')
    // 6 units / 6 = 1 h
    expect(resultValue('Travel time')).toBe('1 h 00 m')
  })

  it('adds and removes manual legs', async () => {
    useMunterStore.getState().openManual()
    render(<MunterPanel promptDuplicate={promptDuplicate} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: '+ Uphill leg' }))
    expect(screen.getByLabelText('Leg 3 grade')).toHaveValue('up')
    await user.click(screen.getByRole('button', { name: 'Remove leg 1' }))
    expect(screen.queryByLabelText('Leg 3 grade')).toBeNull()
  })

  it('splits a track into legs and compares with its recorded times', () => {
    useMunterStore.getState().openLine('track', 't1')
    render(<MunterPanel promptDuplicate={promptDuplicate} />)
    expect(screen.getByText('Lap')).toBeInTheDocument()
    expect(screen.getByLabelText('Leg 1 grade')).toHaveValue('up')
    expect(screen.getByLabelText('Leg 2 grade')).toHaveValue('down')
    expect(within(results()).getByText('Gain / loss').nextElementSibling).toHaveTextContent('300 m / 300 m')

    const compare = screen.getByRole('table', { name: 'Calculated against actual' })
    const moving = within(compare).getByRole('row', { name: /Moving/ })
    // Up: (0.333 km + 3) / 4 = 50 m; down: 3.333 / 10 = 20 m. Moved in 1 h.
    expect(moving).toHaveTextContent('1 h 10 m')
    expect(moving).toHaveTextContent('10 m faster')
    expect(within(compare).getByRole('row', { name: /Elapsed/ })).toHaveTextContent('2 h 00 m')
  })

  it('says when a track has no timestamps', () => {
    useTracksStore.setState({ tracks: [{ ...track, duration_s: null, moving_time_s: null }] })
    useMunterStore.getState().openLine('track', 't1')
    render(<MunterPanel promptDuplicate={promptDuplicate} />)
    expect(screen.getByText('This track has no timestamps to compare against.')).toBeInTheDocument()
  })

  it('recalculates when a leg travel mode is edited', async () => {
    useMunterStore.getState().openLine('track', 't1')
    render(<MunterPanel promptDuplicate={promptDuplicate} />)
    const before = resultValue('Travel time')
    await userEvent.setup().selectOptions(screen.getByLabelText('Leg 1 travel'), 'bush')
    expect(resultValue('Travel time')).not.toBe(before)
  })

  it('highlights a leg on hover', () => {
    useMunterStore.getState().openLine('track', 't1')
    render(<MunterPanel promptDuplicate={promptDuplicate} />)
    fireEvent.mouseEnter(screen.getByLabelText('Leg 2 grade').closest('tr') as HTMLElement)
    expect(useMunterStore.getState().hoveredLeg).toBe(1)
  })

  it('loads a GPX file and adds it to the library', async () => {
    useMunterStore.getState().openManual()
    render(<MunterPanel promptDuplicate={promptDuplicate} />)
    const user = userEvent.setup()
    const file = new File([GPX], 'loaded.gpx', { type: 'application/gpx+xml' })
    await user.upload(screen.getByTestId('munter-file'), file)

    expect(await screen.findByText('Loaded line')).toBeInTheDocument()
    expect(screen.getByText(/not in the library/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add to library' }))
    await waitFor(() => expect(screen.getByText('Added to the library.')).toBeInTheDocument())
    expect(runImport).toHaveBeenCalledWith([file], promptDuplicate)
  })

  it('reports a file it cannot read', async () => {
    useMunterStore.getState().openManual()
    render(<MunterPanel promptDuplicate={promptDuplicate} />)
    const file = new File(['<gpx></gpx>'], 'empty.gpx')
    await userEvent.setup().upload(screen.getByTestId('munter-file'), file)
    expect(await screen.findByRole('alert')).toHaveTextContent('no route or track')
  })

  it('closes on Escape', () => {
    useMunterStore.getState().openManual()
    render(<MunterPanel promptDuplicate={promptDuplicate} />)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(useMunterStore.getState().open).toBe(false)
  })
})
