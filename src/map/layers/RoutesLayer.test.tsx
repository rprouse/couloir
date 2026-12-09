import { render } from '@testing-library/react'
import { act } from 'react'
import { __mocks__ } from '../../test/mocks/maplibre-gl'
import { setMap } from '../../hooks/useMap'
import { useUiStore } from '../../store/ui'
import { RoutesLayer } from './RoutesLayer'
import { TracksLayer } from './TracksLayer'
import {
  LINE_ARROW_ICON,
  LINE_ARROWS_MINZOOM,
  ROUTES_ARROWS_LAYER_ID,
  ROUTES_LABELS_LAYER_ID,
  ROUTES_LINE_LAYER_ID,
  ROUTES_RUN_LINE_LAYER_ID,
  RUN_LABELS_MINZOOM,
  TRACKS_ARROWS_LAYER_ID,
} from './layerStyles'

// Phase 27: runs solid, the other kinds dashed, arrows on routes and tracks,
// run names along the line.

type MockMap = InstanceType<typeof __mocks__.MockMap>
interface Layer {
  id: string
  filter?: unknown
  minzoom?: number
  layout?: Record<string, unknown>
  paint?: Record<string, unknown>
}

const layer = (map: MockMap, id: string): Layer | undefined =>
  map.addLayer.mock.calls.map(([l]) => l as Layer).find((l) => l.id === id)

describe('RoutesLayer kinds, arrows and labels', () => {
  let map: MockMap

  beforeEach(() => {
    useUiStore.setState(useUiStore.getInitialState())
    map = new __mocks__.MockMap()
    act(() => setMap(map as never))
  })
  afterEach(() => {
    act(() => setMap(null))
  })

  it('draws runs solid and every other kind dashed', () => {
    render(<RoutesLayer />)
    const dashed = layer(map, ROUTES_LINE_LAYER_ID)
    const run = layer(map, ROUTES_RUN_LINE_LAYER_ID)
    expect(dashed?.filter).toEqual(['!=', ['get', 'kind'], 'run'])
    expect(dashed?.paint?.['line-dasharray']).toBeDefined()
    expect(run?.filter).toEqual(['==', ['get', 'kind'], 'run'])
    expect(run?.paint?.['line-dasharray']).toBeUndefined()
  })

  it('adds the arrow image as SDF and arrows tinted with the line colour', () => {
    render(<RoutesLayer />)
    expect(map.addImage).toHaveBeenCalledWith(
      LINE_ARROW_ICON, expect.anything(), expect.objectContaining({ sdf: true }),
    )
    const arrows = layer(map, ROUTES_ARROWS_LAYER_ID)
    expect(arrows?.minzoom).toBe(LINE_ARROWS_MINZOOM)
    expect(arrows?.layout?.['symbol-placement']).toBe('line')
    expect(arrows?.layout?.['icon-image']).toBe(LINE_ARROW_ICON)
    expect(arrows?.paint?.['icon-color']).toEqual(['get', 'color'])
  })

  it('labels runs with their name when the style has glyphs', () => {
    map.getStyle.mockReturnValue({ layers: [], glyphs: 'https://example.test/{fontstack}/{range}.pbf' } as never)
    render(<RoutesLayer />)
    const labels = layer(map, ROUTES_LABELS_LAYER_ID)
    expect(labels?.filter).toEqual(['==', ['get', 'kind'], 'run'])
    expect(labels?.minzoom).toBe(RUN_LABELS_MINZOOM)
    expect(labels?.layout?.['text-field']).toEqual(['get', 'name'])
    expect(labels?.layout?.['symbol-placement']).toBe('line')
  })

  it('leaves the labels out on a style without glyphs', () => {
    render(<RoutesLayer />)
    expect(layer(map, ROUTES_LABELS_LAYER_ID)).toBeUndefined()
  })

  it('doesn\'t add the arrow image twice', () => {
    map.hasImage.mockReturnValue(true)
    render(<RoutesLayer />)
    expect(map.addImage).not.toHaveBeenCalledWith(LINE_ARROW_ICON, expect.anything(), expect.anything())
  })
})

describe('TracksLayer arrows', () => {
  let map: MockMap

  beforeEach(() => {
    useUiStore.setState(useUiStore.getInitialState())
    map = new __mocks__.MockMap()
    act(() => setMap(map as never))
  })
  afterEach(() => {
    act(() => setMap(null))
  })

  it('adds arrows along tracks', () => {
    render(<TracksLayer />)
    expect(layer(map, TRACKS_ARROWS_LAYER_ID)?.layout?.['icon-image']).toBe(LINE_ARROW_ICON)
  })
})
