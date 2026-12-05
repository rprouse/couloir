import { render } from '@testing-library/react'
import { act } from 'react'
import { __mocks__ } from '../../test/mocks/maplibre-gl'
import { setMap } from '../../hooks/useMap'
import { useUiStore } from '../../store/ui'
import { useAtesAreasStore } from '../../store/atesAreas'
import { buildAtesArea } from '../../storage/contract'
import { AtesLayer } from './AtesLayer'
import {
  ATES_ATTRIBUTION,
  ATES_DECISION_LAYER_ID,
  ATES_FILL_LAYER_ID,
  ATES_LAYER_IDS,
  ATES_SOURCE_ID,
} from './layerStyles'

type AddedLayer = { id: string; type: string; filter: unknown; paint: Record<string, unknown>; layout: Record<string, unknown> }

describe('AtesLayer', () => {
  let map: InstanceType<typeof __mocks__.MockMap>
  beforeEach(() => {
    localStorage.clear()
    useUiStore.setState(useUiStore.getInitialState())
    useAtesAreasStore.setState({ areas: [buildAtesArea()] })
    map = new __mocks__.MockMap()
    act(() => setMap(map as never))
  })
  afterEach(() => act(() => setMap(null)))

  const added = () => map.addLayer.mock.calls.map(([layer]) => layer as AddedLayer)

  it('adds one GeoJSON source with the areas and Avalanche Canada attribution', () => {
    render(<AtesLayer />)
    const [id, source] = map.addSource.mock.calls[0] as [string, { type: string; data: { features: unknown[] }; attribution: string }]
    expect(id).toBe(ATES_SOURCE_ID)
    expect(source.type).toBe('geojson')
    expect(source.data.features).toHaveLength(2)
    expect(source.attribution).toBe(ATES_ATTRIBUTION)
  })

  it('adds every ATES layer, each filtered to its feature kind', () => {
    render(<AtesLayer />)
    expect(added().map((l) => l.id)).toEqual([...ATES_LAYER_IDS])
    const filters = Object.fromEntries(added().map((l) => [l.id, l.filter]))
    expect(filters['ates-fill']).toEqual(['==', ['get', 'kind'], 'zone'])
    expect(filters['ates-outline']).toEqual(['==', ['get', 'kind'], 'zone'])
    expect(filters['ates-area']).toEqual(['==', ['get', 'kind'], 'area'])
    expect(filters['ates-paths']).toEqual(['==', ['get', 'kind'], 'avalanche_path'])
    expect(filters['ates-lines']).toEqual(['==', ['get', 'kind'], 'ates_line'])
    expect(filters['ates-decision-points']).toEqual(['==', ['get', 'kind'], 'decision_point'])
    expect(filters['ates-access']).toEqual(['==', ['get', 'kind'], 'access_route'])
    expect(filters['ates-poi']).toEqual(['==', ['get', 'kind'], 'poi'])
    expect(filters['ates-path-arrows']).toEqual(['==', ['get', 'kind'], 'avalanche_path'])
  })

  it('puts a downslope arrow at the middle of each avalanche path', () => {
    render(<AtesLayer />)
    expect(map.addImage).toHaveBeenCalledWith('ates-path-arrow', expect.anything(), { pixelRatio: 2 })
    const arrows = added().find((l) => l.id === 'ates-path-arrows')!
    expect(arrows.type).toBe('symbol')
    expect(arrows.layout).toMatchObject({
      'symbol-placement': 'line-center',
      'icon-image': 'ates-path-arrow',
      'icon-rotation-alignment': 'map',
    })
  })

  it('draws points of interest as waypoint markers, adding missing images', () => {
    render(<AtesLayer />)
    const poi = added().find((l) => l.id === 'ates-poi')!
    expect(poi.layout['icon-image']).toEqual([
      'match', ['get', 'poi'],
      'parking', 'wp:local_parking:22C55E',
      'cabin', 'wp:cottage:3B82F6',
      'destination', 'wp:flag:F97316',
      'other', 'wp:location_on:A78BFA',
      'wp:location_on:A78BFA',
    ])
    expect(poi.layout['icon-size']).toBe(0.8)
    act(() => void map.resolveMissingImage('wp:flag:F97316'))
    expect(map.addImage).toHaveBeenCalledWith('wp:flag:F97316', expect.anything(), { pixelRatio: 2 })
  })

  it('fills zones by class at the stored opacity', () => {
    useUiStore.setState({ atesOpacity: 0.7 })
    render(<AtesLayer />)
    const fill = added().find((l) => l.id === ATES_FILL_LAYER_ID)!
    expect((fill.paint['fill-color'] as unknown[])[0]).toBe('match')
    expect(fill.paint['fill-opacity']).toBe(0.7)
  })

  it('inserts below basemap labels and Couloir entity layers, above the terrain overlay', () => {
    map.getStyle.mockReturnValue({
      layers: [
        { id: 'background', type: 'background' },
        { id: 'slope-raster', type: 'raster' },
        { id: 'routes-glow', type: 'line' },
        { id: 'place-labels', type: 'symbol' },
      ],
    })
    render(<AtesLayer />)
    expect(map.addLayer.mock.calls.every(([, before]) => before === 'routes-glow')).toBe(true)
  })

  it('installs hidden when switched off, and follows the switch and opacity', () => {
    useUiStore.setState({ atesEnabled: false })
    render(<AtesLayer />)
    expect(added().every((l) => l.layout.visibility === 'none')).toBe(true)

    map.getLayer.mockReturnValue({} as never)
    act(() => useUiStore.getState().setAtesEnabled(true))
    for (const id of ATES_LAYER_IDS) {
      expect(map.setLayoutProperty).toHaveBeenCalledWith(id, 'visibility', 'visible')
    }
    act(() => useUiStore.getState().setAtesOpacity(0.3))
    expect(map.setPaintProperty).toHaveBeenCalledWith(ATES_FILL_LAYER_ID, 'fill-opacity', 0.3)
  })

  it('pushes new data when areas change', () => {
    const setData = vi.fn()
    render(<AtesLayer />)
    map.getSource.mockReturnValue({ type: 'geojson', setData } as never)
    act(() => useAtesAreasStore.setState({ areas: [] }))
    expect(setData).toHaveBeenCalledWith({ type: 'FeatureCollection', features: [] })
  })

  it('reinstalls after a style swap without duplicating the source', () => {
    render(<AtesLayer />)
    map.getSource.mockReturnValue({} as never)
    act(() => map.emit('style.load'))
    expect(map.addSource).toHaveBeenCalledTimes(1)
    map.getSource.mockReturnValue(null as never)
    act(() => map.emit('style.load'))
    expect(map.addSource).toHaveBeenCalledTimes(2)
  })

  it('shows a pointer over decision points', () => {
    render(<AtesLayer />)
    const canvas = { style: { cursor: '' } as CSSStyleDeclaration }
    map.getCanvas.mockReturnValue(canvas)
    act(() => map.emitLayer('mouseenter', ATES_DECISION_LAYER_ID))
    expect(canvas.style.cursor).toBe('pointer')
    act(() => map.emitLayer('mouseleave', ATES_DECISION_LAYER_ID))
    expect(canvas.style.cursor).toBe('')
  })
})
