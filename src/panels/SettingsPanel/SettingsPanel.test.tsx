import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SettingsPanel } from './SettingsPanel'
import { useSettingsStore } from '../../store/settings'
import { useUiStore } from '../../store/ui'
import { useMunterStore } from '../../store/munter'
import { useAuthStore } from '../../store/auth'
import { useMapRebuildStore } from '../../store/mapRebuild'

describe('SettingsPanel', () => {
  beforeEach(() => {
    localStorage.clear()
    useSettingsStore.setState({ maptilerKey: null, maptilerKeySource: null, serverMaptilerKey: null })
    useUiStore.setState(useUiStore.getInitialState())
    useAuthStore.setState({ user: null })
  })

  it('lists the sections in order, with no About section', () => {
    useAuthStore.setState({ user: { id: 'u1', username: 'rob', name: 'Rob' } })
    render(<SettingsPanel />)
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Account', 'Map defaults', 'Weather stations', 'Time calculator', 'Elevation bands', 'Tags', 'ATES areas', 'Maptiler', 'Backup',
    ])
  })

  it('sets the ATES zone opacity under Map defaults', () => {
    render(<SettingsPanel />)
    fireEvent.change(screen.getByRole('slider', { name: 'ATES opacity' }), { target: { value: '0.7' } })
    expect(useUiStore.getState().atesOpacity).toBe(0.7)
  })

  it('turns weather stations on and off and picks their label', async () => {
    useSettingsStore.setState({ weatherStations: { enabled: true, metric: 'snow24' } })
    const user = userEvent.setup()
    render(<SettingsPanel />)
    await user.click(screen.getByLabelText('Air temperature (°C)'))
    expect(useSettingsStore.getState().weatherStations.metric).toBe('temp')
    await user.click(screen.getByLabelText('Show weather stations on the map'))
    expect(useSettingsStore.getState().weatherStations.enabled).toBe(false)
    expect(screen.getByLabelText('Snowfall in the last 24 hours (cm)')).toBeDisabled()
  })

  it('sets the time calculator leg split threshold, clamped', () => {
    useMunterStore.setState(useMunterStore.getInitialState())
    render(<SettingsPanel />)
    const input = screen.getByLabelText('Leg split threshold')
    expect(input).toHaveValue(30)
    fireEvent.change(input, { target: { value: '50' } })
    fireEvent.blur(input)
    expect(useMunterStore.getState().thresholdM).toBe(50)
    fireEvent.change(screen.getByLabelText('Leg split threshold'), { target: { value: '1' } })
    fireEvent.keyDown(screen.getByLabelText('Leg split threshold'), { key: 'Enter' })
    expect(useMunterStore.getState().thresholdM).toBe(5)
    expect(screen.getByLabelText('Leg split threshold')).toHaveValue(5)
  })

  it('sets the treeline band and puts back a value that would invert it', () => {
    useSettingsStore.setState({ treelineBand: { lowM: 1900, highM: 2300 } })
    render(<SettingsPanel />)
    fireEvent.change(screen.getByLabelText('Treeline from'), { target: { value: '1700' } })
    fireEvent.blur(screen.getByLabelText('Treeline from'))
    expect(useSettingsStore.getState().treelineBand).toEqual({ lowM: 1700, highM: 2300 })

    fireEvent.change(screen.getByLabelText('Alpine from'), { target: { value: '1500' } })
    fireEvent.keyDown(screen.getByLabelText('Alpine from'), { key: 'Enter' })
    expect(useSettingsStore.getState().treelineBand).toEqual({ lowM: 1700, highM: 2300 })
    expect(screen.getByLabelText('Alpine from')).toHaveValue(2300)
  })

  it('labels a key supplied by the server', () => {
    useSettingsStore.setState({ maptilerKey: 'SRV12345', maptilerKeySource: 'server', serverMaptilerKey: 'SRV12345' })
    render(<SettingsPanel />)
    expect(screen.getByText(/key from server \(SRV1…\)/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /use server key/i })).not.toBeInTheDocument()
  })

  it('offers to drop a local override in favour of the server key', async () => {
    const user = userEvent.setup()
    localStorage.setItem('couloir_maptiler_key', 'LOCAL123')
    useSettingsStore.setState({ maptilerKey: 'LOCAL123', maptilerKeySource: 'local', serverMaptilerKey: 'SRV12345' })
    render(<SettingsPanel />)
    await user.click(screen.getByRole('button', { name: /use server key/i }))
    expect(useSettingsStore.getState()).toMatchObject({ maptilerKey: 'SRV12345', maptilerKeySource: 'server' })
    expect(localStorage.getItem('couloir_maptiler_key')).toBeNull()
  })

  it('shows an empty key state and saves what the user types', async () => {
    const user = userEvent.setup()
    render(<SettingsPanel />)
    const input = screen.getByLabelText(/maptiler api key/i)
    expect(input).toHaveValue('')
    await user.type(input, 'NEWKEY')
    await user.click(screen.getByRole('button', { name: /save key/i }))
    expect(useSettingsStore.getState().maptilerKey).toBe('NEWKEY')
  })

  it('renders a masked value when a key is already set', () => {
    useSettingsStore.setState({ maptilerKey: 'AB12345678' })
    render(<SettingsPanel />)
    expect(screen.getByText(/key set/i)).toBeInTheDocument()
    expect(screen.queryByDisplayValue('AB12345678')).not.toBeInTheDocument()
  })

  it('replaces the key when the user clicks Replace', async () => {
    const user = userEvent.setup()
    useSettingsStore.setState({ maptilerKey: 'OLD' })
    render(<SettingsPanel />)
    await user.click(screen.getByRole('button', { name: /replace/i }))
    const input = screen.getByLabelText(/maptiler api key/i)
    await user.type(input, 'NEW')
    await user.click(screen.getByRole('button', { name: /save key/i }))
    expect(useSettingsStore.getState().maptilerKey).toBe('NEW')
  })

  it('discards the draft when the user clicks Cancel and reopens with an empty input', async () => {
    const user = userEvent.setup()
    useSettingsStore.setState({ maptilerKey: 'OLD' })
    render(<SettingsPanel />)
    await user.click(screen.getByRole('button', { name: /replace/i }))
    await user.type(screen.getByLabelText(/maptiler api key/i), 'ABANDONED')
    await user.click(screen.getByRole('button', { name: /cancel/i }))

    expect(useSettingsStore.getState().maptilerKey).toBe('OLD')
    expect(screen.getByText(/key set/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /replace/i }))
    expect(screen.getByLabelText(/maptiler api key/i)).toHaveValue('')
  })

  it('strips whitespace from a pasted key', async () => {
    const user = userEvent.setup()
    render(<SettingsPanel />)
    await user.click(screen.getByLabelText(/maptiler api key/i))
    await user.paste('  KEY\nWITH\tSPACES  ')
    await user.click(screen.getByRole('button', { name: /save key/i }))
    expect(useSettingsStore.getState().maptilerKey).toBe('KEYWITHSPACES')
  })

  it('updates terrain exaggeration default through the slider', () => {
    render(<SettingsPanel />)
    fireEvent.change(screen.getByRole('slider', { name: /terrain exaggeration/i }), {
      target: { value: '2' },
    })
    expect(useUiStore.getState().terrainExaggeration).toBe(2)
  })

  it('updates the terrain overlay opacity through the slider', () => {
    render(<SettingsPanel />)
    fireEvent.change(screen.getByRole('slider', { name: /overlay opacity/i }), {
      target: { value: '0.4' },
    })
    expect(useUiStore.getState().overlayOpacity).toBe(0.4)
    expect(screen.getByText('40%')).toBeInTheDocument()
  })

  it('turns the navigation aid off and on', async () => {
    const user = userEvent.setup()
    render(<SettingsPanel />)
    const box = screen.getByRole('checkbox', { name: /centre crosshair and position readout/i })
    expect(box).toBeChecked()
    await user.click(box)
    expect(useUiStore.getState().navigationAidEnabled).toBe(false)
    await user.click(box)
    expect(useUiStore.getState().navigationAidEnabled).toBe(true)
  })

  it('says where the library is stored', () => {
    render(<SettingsPanel />)
    expect(screen.getByText(/stored on your couloir server/i)).toBeInTheDocument()
  })

  it('has no database download link: that is a server command', () => {
    render(<SettingsPanel />)
    expect(screen.queryByRole('link', { name: /download the database/i })).not.toBeInTheDocument()
  })

  it('asks for the map to be rebuilt from Redraw map', async () => {
    const user = userEvent.setup()
    const before = useMapRebuildStore.getState().requests
    render(<SettingsPanel />)
    await user.click(screen.getByRole('button', { name: 'Redraw map' }))
    expect(useMapRebuildStore.getState().requests).toBe(before + 1)
  })
})
