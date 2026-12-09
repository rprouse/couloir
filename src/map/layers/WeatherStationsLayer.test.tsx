import { render } from '@testing-library/react'
import { act } from 'react'
import { __mocks__ } from '../../test/mocks/maplibre-gl'
import { setMap } from '../../hooks/useMap'
import { useSettingsStore } from '../../store/settings'
import { useUiStore } from '../../store/ui'
import { useWeatherStationsStore } from '../../store/weatherStations'
import type { WxStationSummary } from '../../features/weatherStations/types'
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

const station: WxStationSummary = {
  id: '901', avcanId: '77', name: 'Test Ridge', lat: 50.5, lng: -116.25, elevationM: 2100,
  elevationBand: 'TL', type: 'weatherStation', owner: 'Test Owner',
  latest: { at: 0, tempC: -5.6, snow24Cm: 14, heightCm: 114 },
}

describe('WeatherStationsLayer', () => {
  let map: InstanceType<typeof __mocks__.MockMap>
  let load: ReturnType<typeof vi.fn>
  beforeEach(() => {
    useUiStore.setState(useUiStore.getInitialState())
    useSettingsStore.setState({ weatherStations: { enabled: true, metric: 'temp' } })
    load = vi.fn(async () => {})
    useWeatherStationsStore.setState({ stations: [station], loadedAt: null, load })
    map = new __mocks__.MockMap()
    act(() => setMap(map as never))
  })
  afterEach(() => act(() => setMap(null)))

  type LayerSpec = { id: string; type: string; minzoom: number; maxzoom?: number; layout: Record<string, unknown> }
  const layers = () => map.addLayer.mock.calls.map((c) => c[0] as LayerSpec)
  const layerSpec = (id = WX_STATIONS_LAYER_ID) => layers().find((l) => l.id === id)!
  const sourceData = () => (map.addSource.mock.calls[0] as [string, { data: { features: { properties: { image: string } }[] }; attribution: string }])

  it('draws nothing zoomed right out, circles from zoom 6 and labelled pills from zoom 9', () => {
    render(<WeatherStationsLayer />)
    expect(layers().map((l) => l.id)).toEqual([WX_STATIONS_DOTS_LAYER_ID, WX_STATIONS_LAYER_ID])
    expect(layerSpec(WX_STATIONS_DOTS_LAYER_ID)).toMatchObject({ type: 'circle', minzoom: 6, maxzoom: 9 })
    expect(layerSpec()).toMatchObject({ type: 'symbol', minzoom: 9 })
    expect(layerSpec().layout['icon-image']).toEqual(['get', 'image'])
  })

  it('labels the stations from the Avalanche Canada-credited source', () => {
    render(<WeatherStationsLayer />)
    const [id, source] = sourceData()
    expect(id).toBe(WX_STATIONS_SOURCE_ID)
    expect(source.attribution).toBe(WX_STATIONS_ATTRIBUTION)
    expect(source.data.features[0].properties.image).toBe('wxs:-6')
  })

  it('labels the stations with 24 h snow when Settings asks', () => {
    useSettingsStore.setState({ weatherStations: { enabled: true, metric: 'snow24' } })
    render(<WeatherStationsLayer />)
    expect(sourceData()[1].data.features[0].properties.image).toBe('wxs:14')
  })

  it('loads the summary while on', () => {
    render(<WeatherStationsLayer />)
    expect(load).toHaveBeenCalledTimes(1)
    expect(layerSpec().layout.visibility).toBe('visible')
  })

  it('neither shows nor loads when off', () => {
    useSettingsStore.setState({ weatherStations: { enabled: false, metric: 'temp' } })
    render(<WeatherStationsLayer />)
    expect(load).not.toHaveBeenCalled()
    expect(layers().map((l) => l.layout.visibility)).toEqual(['none', 'none'])
  })

  it('opens the station panel on click, circle or pill, except while placing', () => {
    render(<WeatherStationsLayer />)
    act(() => map.emitLayer('click', WX_STATIONS_DOTS_LAYER_ID, { features: [{ properties: { id: '902' } }] }))
    expect(useUiStore.getState().panel).toEqual({ mode: 'station', stationId: '902' })
    act(() => map.emitLayer('click', WX_STATIONS_LAYER_ID, { features: [{ properties: { id: '901' } }] }))
    expect(useUiStore.getState().panel).toEqual({ mode: 'station', stationId: '901' })

    act(() => {
      useUiStore.getState().closePanel()
      useUiStore.getState().startWaypointPlacement()
    })
    act(() => map.emitLayer('click', WX_STATIONS_LAYER_ID, { features: [{ properties: { id: '901' } }] }))
    expect(useUiStore.getState().panel).toEqual({ mode: 'idle' })
  })

  it('draws station images on demand and ignores other ids', () => {
    render(<WeatherStationsLayer />)
    act(() => void map.resolveMissingImage('wxs:-6'))
    act(() => void map.resolveMissingImage('wxs:<script>'))
    act(() => void map.resolveMissingImage('wp:cabin:22C55E'))
    expect(map.addImage).toHaveBeenCalledTimes(1)
    expect(map.addImage).toHaveBeenCalledWith('wxs:-6', expect.anything(), { pixelRatio: 2 })
  })

  it('counts as an entity layer, so the terrain popup stands aside', () => {
    expect(ENTITY_LAYER_IDS).toEqual(expect.arrayContaining([WX_STATIONS_DOTS_LAYER_ID, WX_STATIONS_LAYER_ID]))
  })
})
