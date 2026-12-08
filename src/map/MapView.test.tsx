import { render, screen, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import * as maplibre from 'maplibre-gl'
import { MapView } from './MapView'
import { useSettingsStore } from '../store/settings'
import { useUiStore } from '../store/ui'

const MapMock = maplibre.Map as unknown as ReturnType<typeof vi.fn>

describe('MapView', () => {
  beforeEach(() => {
    MapMock.mockClear()
    useSettingsStore.setState({ maptilerKey: null })
    useUiStore.setState(useUiStore.getInitialState())
    localStorage.clear()
  })

  afterEach(() => {
    // Several tests set the key through the store action, which also writes
    // localStorage; reset both so nothing leaks into other files.
    useSettingsStore.getState().setMaptilerKey(null)
  })

  it('does not initialize the map when no key is set', () => {
    render(<MapView />)
    expect(MapMock).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Welcome to Couloir' })).toBeInTheDocument()
  })

  it('removes the welcome screen once a key is set', () => {
    render(<MapView />)
    expect(screen.getByRole('heading', { name: 'Welcome to Couloir' })).toBeInTheDocument()
    act(() => useSettingsStore.getState().setMaptilerKey('k'))
    expect(screen.queryByRole('heading', { name: 'Welcome to Couloir' })).toBeNull()
  })

  it('initializes the map with the outdoor style when a key is set', () => {
    useSettingsStore.setState({ maptilerKey: 'KEY' })
    render(<MapView />)
    expect(MapMock).toHaveBeenCalledTimes(1)
    const args = MapMock.mock.calls[0][0]
    expect(args.style).toBe('https://api.maptiler.com/maps/outdoor-v2/style.json?key=KEY')
    expect(args.center).toEqual([-115.063, 49.504]) // Fernie, BC
    expect(args.zoom).toBe(11)
    expect(args.pitch).toBe(45)
  })

  it('keeps the data credits on the map as a compact control in the bottom left', () => {
    useSettingsStore.setState({ maptilerKey: 'KEY' })
    render(<MapView />)
    expect(MapMock.mock.calls[0][0].attributionControl).toBe(false)
    expect(maplibre.AttributionControl).toHaveBeenCalledWith({ compact: true })
    const map = MapMock.mock.results[0].value as { addControl: ReturnType<typeof vi.fn> }
    const attribution = vi.mocked(maplibre.AttributionControl).mock.results.at(-1)?.value
    expect(map.addControl).toHaveBeenCalledWith(attribution, 'bottom-left')
  })

  it('says so when the browser has no WebGL 2', () => {
    MapMock.mockImplementationOnce(() => {
      throw new maplibre.GPUInitializationError({}, null)
    })
    useSettingsStore.setState({ maptilerKey: 'KEY' })
    render(<MapView />)
    expect(screen.getByRole('alert')).toHaveTextContent(/needs WebGL 2/)
  })

  it('opens settings and surfaces an error when the style fetch fails', () => {
    useSettingsStore.setState({ maptilerKey: 'BAD' })
    render(<MapView />)

    const map = MapMock.mock.results[0].value as { emit: (e: string, p?: unknown) => void }
    act(() => {
      map.emit('error', { error: { status: 401 }, source: { url: 'style.json' } })
    })

    expect(screen.getByRole('alert')).toHaveTextContent(/maptiler/i)
    expect(useUiStore.getState().activeTab).toBe('settings')
  })

  it('rebinds the map style when the key changes', () => {
    useSettingsStore.setState({ maptilerKey: 'KEY1' })
    render(<MapView />)
    expect(MapMock).toHaveBeenCalledTimes(1)

    act(() => {
      useSettingsStore.getState().setMaptilerKey('KEY2')
    })

    const map = MapMock.mock.results[0].value as { setStyle: ReturnType<typeof vi.fn> }
    expect(map.setStyle).toHaveBeenCalledWith(
      'https://api.maptiler.com/maps/outdoor-v2/style.json?key=KEY2',
    )
  })

  it('rebinds the map style when the basemap changes', () => {
    useSettingsStore.setState({ maptilerKey: 'KEY' })
    render(<MapView />)
    expect(MapMock).toHaveBeenCalledTimes(1)

    const map = MapMock.mock.results[0].value as { setStyle: ReturnType<typeof vi.fn> }

    act(() => {
      useUiStore.getState().setBasemap('satellite')
    })

    expect(map.setStyle).toHaveBeenCalledWith(
      'https://api.maptiler.com/maps/satellite/style.json?key=KEY',
    )
  })

  it('re-installs the DEM source and terrain after a basemap switch', () => {
    useSettingsStore.setState({ maptilerKey: 'KEY' })
    render(<MapView />)

    const map = MapMock.mock.results[0].value as {
      emit: (e: string, p?: unknown) => void
      addSource: ReturnType<typeof vi.fn>
      setTerrain: ReturnType<typeof vi.fn>
    }

    // Clear any calls from initial setup so we observe only post-switch wiring.
    map.addSource.mockClear()
    map.setTerrain.mockClear()

    act(() => {
      useUiStore.getState().setBasemap('satellite')
    })
    // Simulate the style.load that MapLibre fires after setStyle.
    act(() => {
      map.emit('style.load')
    })

    expect(map.addSource).toHaveBeenCalledWith(
      'maptiler-dem',
      expect.objectContaining({
        type: 'raster-dem',
        url: 'https://api.maptiler.com/tiles/terrain-rgb-v2/tiles.json?key=KEY',
      }),
    )
    expect(map.setTerrain).toHaveBeenCalledWith({
      source: 'maptiler-dem',
      exaggeration: 1.5,
    })
  })

  it('flattens the pitch for 2D and tilts it back to 45° for 3D', () => {
    useSettingsStore.setState({ maptilerKey: 'KEY' })
    render(<MapView />)
    const map = MapMock.mock.results[0].value as { easeTo: ReturnType<typeof vi.fn> }
    expect(map.easeTo).not.toHaveBeenCalled()

    act(() => useUiStore.getState().toggleTerrain())
    expect(map.easeTo).toHaveBeenLastCalledWith({ pitch: 0 })

    act(() => useUiStore.getState().toggleTerrain())
    expect(map.easeTo).toHaveBeenLastCalledWith({ pitch: 45 })
    expect(map.easeTo).toHaveBeenCalledTimes(2)
  })

  it('initializes the map when the key transitions from null to set', () => {
    render(<MapView />)
    expect(MapMock).not.toHaveBeenCalled()

    act(() => {
      useSettingsStore.getState().setMaptilerKey('NEWKEY')
    })

    expect(MapMock).toHaveBeenCalledTimes(1)
    const args = MapMock.mock.calls[0][0]
    expect(args.style).toBe('https://api.maptiler.com/maps/outdoor-v2/style.json?key=NEWKEY')
  })

  it('tears down the map when the key is cleared', () => {
    useSettingsStore.setState({ maptilerKey: 'KEY' })
    render(<MapView />)
    expect(MapMock).toHaveBeenCalledTimes(1)

    const map = MapMock.mock.results[0].value as { remove: ReturnType<typeof vi.fn> }

    act(() => {
      useSettingsStore.getState().setMaptilerKey(null)
    })

    expect(map.remove).toHaveBeenCalledTimes(1)
  })

  it('shows a dismissable banner after sustained tile errors', async () => {
    const user = userEvent.setup()
    useSettingsStore.setState({ maptilerKey: 'KEY' })
    render(<MapView />)

    const map = MapMock.mock.results[0].value as {
      emit: (e: string, p?: unknown) => void
    }

    act(() => {
      map.emit('error', { error: { status: 500 }, source: { url: 'tile.png' } })
      map.emit('error', { error: { status: 500 }, source: { url: 'tile.png' } })
      map.emit('error', { error: { status: 500 }, source: { url: 'tile.png' } })
    })

    expect(screen.getByRole('status')).toHaveTextContent(/tile loading is failing/i)

    await user.click(
      screen.getByRole('button', { name: /dismiss tile-error banner/i }),
    )

    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
