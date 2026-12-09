import { render } from '@testing-library/react'
import { act } from 'react'
import { __mocks__ } from '../../test/mocks/maplibre-gl'
import { setMap } from '../../hooks/useMap'
import { useSettingsStore } from '../../store/settings'
import { useUiStore } from '../../store/ui'
import { useWeatherStationsStore } from '../../store/weatherStations'
import type { WxStation } from '../../features/weatherStations/types'
import { WeatherStationsLayer } from './WeatherStationsLayer'
import { ENTITY_LAYER_IDS } from './AtesLayer'
import {
  WX_STATIONS_ATTRIBUTION,
  WX_STATIONS_DOTS_LAYER_ID,
  WX_STATIONS_LAYER_ID,
  WX_STATIONS_SOURCE_ID,
} from './layerStyles'

// jsdom has no 2D canvas; the drawing falls back to a blank image.
vi.mock('./wxStationIcons', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./wxStationIcons')>()),
  buildWxStationIcon: () => ({ data: { width: 40, height: 40 }, pixelRatio: 2 }),
}))

// The mock map's view is lng -115.3…-114.8, lat 49.3…49.7: 77 is in it, 78 isn't.
const inView: WxStation = { id: '77', name: 'Test Ridge', lat: 49.5, lng: -115, elevationM: 2100, source: 'Test Owner' }
const outOfView: WxStation = { id: '78', name: 'Far Away', lat: 51, lng: -117, elevationM: null, source: null }

describe('WeatherStationsLayer', () => {
  let map: InstanceType<typeof __mocks__.MockMap>
  let loadStations: ReturnType<typeof vi.fn>
  let loadLatest: ReturnType<typeof vi.fn>
  beforeEach(() => {
    useUiStore.setState(useUiStore.getInitialState())
    useSettingsStore.setState({ weatherStations: { enabled: true, metric: 'temp' } })
    loadStations = vi.fn(async () => {})
    loadLatest = vi.fn(async () => {})
    useWeatherStationsStore.setState({
      stations: [inView, outOfView],
      latest: { 77: { at: 0, tempC: -5.6, snow24Cm: 14, heightCm: 114 } },
      status: 'ready',
      loadStations,
      loadLatest,
    })
    map = new __mocks__.MockMap()
    act(() => setMap(map as never))
  })
  afterEach(() => act(() => setMap(null)))

  type LayerSpec = { id: string; type: string; minzoom: number; maxzoom?: number; layout: Record<string, unknown> }
  const layers = () => map.addLayer.mock.calls.map((c) => c[0] as LayerSpec)
  const layerSpec = (id = WX_STATIONS_LAYER_ID) => layers().find((l) => l.id === id)!
  const sourceData = () => (map.addSource.mock.calls[0] as [string, { data: { features: { properties: { image: string } }[] }; attribution: string }])

  it('draws nothing zoomed out to a province, circles from zoom 8 and labelled pills from zoom 10', () => {
    render(<WeatherStationsLayer />)
    expect(layers().map((l) => l.id)).toEqual([WX_STATIONS_DOTS_LAYER_ID, WX_STATIONS_LAYER_ID])
    expect(layerSpec(WX_STATIONS_DOTS_LAYER_ID)).toMatchObject({ type: 'circle', minzoom: 8, maxzoom: 10 })
    expect(layerSpec()).toMatchObject({ type: 'symbol', minzoom: 10 })
    expect(layerSpec().layout['icon-image']).toEqual(['get', 'image'])
  })

  it('labels the stations from the Avalanche Canada-credited source', () => {
    render(<WeatherStationsLayer />)
    const [id, source] = sourceData()
    expect(id).toBe(WX_STATIONS_SOURCE_ID)
    expect(source.attribution).toBe(WX_STATIONS_ATTRIBUTION)
    expect(source.data.features[0].properties.image).toBe('wxs:-6°C')
  })

  it('labels the stations with 24 h snow when Settings asks', () => {
    useSettingsStore.setState({ weatherStations: { enabled: true, metric: 'snow24' } })
    render(<WeatherStationsLayer />)
    expect(sourceData()[1].data.features[0].properties.image).toBe('wxs:14 cm')
  })

  it('shows a dash for a station whose readings are not loaded', () => {
    render(<WeatherStationsLayer />)
    expect(sourceData()[1].data.features[1].properties.image).toBe('wxs:–°C')
  })

  it('loads the list, and readings for the stations in view at pill zoom', () => {
    render(<WeatherStationsLayer />)
    expect(loadStations).toHaveBeenCalledTimes(1)
    expect(loadLatest).toHaveBeenCalledWith(['77'])
    expect(layerSpec().layout.visibility).toBe('visible')

    loadLatest.mockClear()
    map.getZoom.mockReturnValue(9)
    act(() => map.emit('moveend'))
    expect(loadLatest).not.toHaveBeenCalled()
    map.getZoom.mockReturnValue(11)
    act(() => map.emit('moveend'))
    expect(loadLatest).toHaveBeenCalledWith(['77'])
  })

  it('tries the station list again every minute after it fails', () => {
    vi.useFakeTimers()
    try {
      useWeatherStationsStore.setState({ status: 'error' })
      render(<WeatherStationsLayer />)
      expect(loadStations).not.toHaveBeenCalled()
      act(() => vi.advanceTimersByTime(60_000))
      expect(loadStations).toHaveBeenCalledTimes(1)
      act(() => useWeatherStationsStore.setState({ status: 'ready' }))
      loadStations.mockClear()
      act(() => vi.advanceTimersByTime(120_000))
      expect(loadStations).toHaveBeenCalledTimes(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it('neither shows nor loads when off', () => {
    useSettingsStore.setState({ weatherStations: { enabled: false, metric: 'temp' } })
    render(<WeatherStationsLayer />)
    expect(loadStations).not.toHaveBeenCalled()
    expect(loadLatest).not.toHaveBeenCalled()
    expect(layers().map((l) => l.layout.visibility)).toEqual(['none', 'none'])
  })

  it('opens the station panel on click, circle or pill, except while placing', () => {
    render(<WeatherStationsLayer />)
    act(() => map.emitLayer('click', WX_STATIONS_DOTS_LAYER_ID, { features: [{ properties: { id: '78' } }] }))
    expect(useUiStore.getState().panel).toEqual({ mode: 'station', stationId: '78' })
    act(() => map.emitLayer('click', WX_STATIONS_LAYER_ID, { features: [{ properties: { id: '77' } }] }))
    expect(useUiStore.getState().panel).toEqual({ mode: 'station', stationId: '77' })

    act(() => {
      useUiStore.getState().closePanel()
      useUiStore.getState().startWaypointPlacement()
    })
    act(() => map.emitLayer('click', WX_STATIONS_LAYER_ID, { features: [{ properties: { id: '77' } }] }))
    expect(useUiStore.getState().panel).toEqual({ mode: 'idle' })
  })

  it('draws station images on demand and ignores other ids', () => {
    render(<WeatherStationsLayer />)
    act(() => void map.resolveMissingImage('wxs:-6°C'))
    act(() => void map.resolveMissingImage('wxs:<script>'))
    act(() => void map.resolveMissingImage('wxs:-6'))
    act(() => void map.resolveMissingImage('wp:cabin:22C55E'))
    expect(map.addImage).toHaveBeenCalledTimes(1)
    expect(map.addImage).toHaveBeenCalledWith('wxs:-6°C', expect.anything(), { pixelRatio: 2 })
  })

  it('counts as an entity layer, so the terrain popup stands aside', () => {
    expect(ENTITY_LAYER_IDS).toEqual(expect.arrayContaining([WX_STATIONS_DOTS_LAYER_ID, WX_STATIONS_LAYER_ID]))
  })
})
