import { render, screen, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import * as maplibre from 'maplibre-gl'
import { MapView } from './MapView'
import { useSettingsStore } from '../store/settings'
import { useUiStore } from '../store/ui'
import { CONTEXT_RESTORE_WAIT_MS, requestMapRebuild } from '../store/mapRebuild'
import { getMap } from '../hooks/useMap'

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

  describe('rebuilding the map', () => {
    type TestMap = {
      emit: (e: string, p?: unknown) => void
      remove: ReturnType<typeof vi.fn>
      setStyle: ReturnType<typeof vi.fn>
      getCenter: ReturnType<typeof vi.fn>
      getZoom: ReturnType<typeof vi.fn>
      getPitch: ReturnType<typeof vi.fn>
      getBearing: ReturnType<typeof vi.fn>
    }
    let warn: ReturnType<typeof vi.spyOn>

    beforeEach(() => {
      warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    })
    afterEach(() => {
      warn.mockRestore()
      vi.useRealTimers()
    })

    it('replaces the map with a new one at the same camera on request', () => {
      useSettingsStore.setState({ maptilerKey: 'KEY' })
      useUiStore.getState().setBasemap('satellite')
      render(<MapView />)
      const old = MapMock.mock.results[0].value as TestMap
      old.getCenter.mockReturnValue({ lng: -116.2, lat: 50.1 })
      old.getZoom.mockReturnValue(14.5)
      old.getPitch.mockReturnValue(60)
      old.getBearing.mockReturnValue(-30)

      act(() => requestMapRebuild())

      expect(old.remove).toHaveBeenCalledTimes(1)
      expect(old.setStyle).not.toHaveBeenCalled()
      expect(MapMock).toHaveBeenCalledTimes(2)
      const args = MapMock.mock.calls[1][0]
      expect(args.style).toBe('https://api.maptiler.com/maps/satellite/style.json?key=KEY')
      expect(args).toMatchObject({ center: { lng: -116.2, lat: 50.1 }, zoom: 14.5, pitch: 60, bearing: -30 })
      expect(getMap()).toBe(MapMock.mock.results[1].value)
    })

    it('still rebinds the style, not the map, on a basemap change after a rebuild', () => {
      useSettingsStore.setState({ maptilerKey: 'KEY' })
      render(<MapView />)
      act(() => requestMapRebuild())
      act(() => useUiStore.getState().setBasemap('satellite'))

      expect(MapMock).toHaveBeenCalledTimes(2)
      const current = MapMock.mock.results[1].value as TestMap
      expect(current.setStyle).toHaveBeenCalledWith('https://api.maptiler.com/maps/satellite/style.json?key=KEY')
    })

    it('rebuilds the map once a lost WebGL context is restored', () => {
      useSettingsStore.setState({ maptilerKey: 'KEY' })
      render(<MapView />)
      const old = MapMock.mock.results[0].value as TestMap

      act(() => old.emit('webglcontextlost'))
      expect(MapMock).toHaveBeenCalledTimes(1)
      expect(warn).toHaveBeenCalledWith(expect.stringMatching(/lost its WebGL context/))

      act(() => old.emit('webglcontextrestored'))
      expect(old.remove).toHaveBeenCalledTimes(1)
      expect(MapMock).toHaveBeenCalledTimes(2)
    })

    it('rebuilds the map anyway when a lost context is never restored', () => {
      vi.useFakeTimers()
      useSettingsStore.setState({ maptilerKey: 'KEY' })
      render(<MapView />)
      const old = MapMock.mock.results[0].value as TestMap

      act(() => old.emit('webglcontextlost'))
      act(() => vi.advanceTimersByTime(CONTEXT_RESTORE_WAIT_MS - 1))
      expect(MapMock).toHaveBeenCalledTimes(1)
      act(() => vi.advanceTimersByTime(1))
      expect(MapMock).toHaveBeenCalledTimes(2)
    })

    it('rebuilds only once when the context is restored before the wait runs out', () => {
      vi.useFakeTimers()
      useSettingsStore.setState({ maptilerKey: 'KEY' })
      render(<MapView />)
      const old = MapMock.mock.results[0].value as TestMap

      act(() => old.emit('webglcontextlost'))
      act(() => old.emit('webglcontextrestored'))
      act(() => vi.advanceTimersByTime(CONTEXT_RESTORE_WAIT_MS * 2))
      expect(MapMock).toHaveBeenCalledTimes(2)
    })
  })
})
