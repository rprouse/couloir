import { render } from '@testing-library/react'
import { act } from 'react'
import { __mocks__ } from '../../test/mocks/maplibre-gl'
import { setMap } from '../../hooks/useMap'
import { useUiStore } from '../../store/ui'
import { RoutesLayer } from './RoutesLayer'
import { TracksLayer } from './TracksLayer'
import {
  LINE_HIT_WIDTH_MOUSE,
  LINE_HIT_WIDTH_TOUCH,
  PHOTOS_DOTS_LAYER_ID,
  ROUTES_HIT_LAYER_ID,
  TRACKS_HIT_LAYER_ID,
  WAYPOINTS_SYMBOLS_LAYER_ID,
} from './layerStyles'

// Routes and tracks draw 2px wide; an invisible wider line takes the taps.

type MockMap = InstanceType<typeof __mocks__.MockMap>
interface HitLayer { id: string; paint: { 'line-width': number; 'line-opacity': number } }

const hitLayer = (map: MockMap, id: string): HitLayer | undefined =>
  map.addLayer.mock.calls.map(([layer]) => layer as HitLayer).find((l) => l.id === id)

const stubPointer = (coarse: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(pointer: coarse)' ? coarse : false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))

describe.each([
  { name: 'routes', kind: 'route', Layer: RoutesLayer, hitId: ROUTES_HIT_LAYER_ID },
  { name: 'tracks', kind: 'track', Layer: TracksLayer, hitId: TRACKS_HIT_LAYER_ID },
])('$name tap target', ({ kind, Layer, hitId }) => {
  let map: MockMap

  beforeEach(() => {
    useUiStore.setState(useUiStore.getInitialState())
    map = new __mocks__.MockMap()
    act(() => setMap(map as never))
  })
  afterEach(() => {
    act(() => setMap(null))
    vi.unstubAllGlobals()
  })

  it('adds an invisible hit line, wide for a finger', () => {
    stubPointer(true)
    render(<Layer />)
    const layer = hitLayer(map, hitId)
    expect(layer?.paint['line-opacity']).toBe(0)
    expect(layer?.paint['line-width']).toBe(LINE_HIT_WIDTH_TOUCH)
  })

  it('uses a narrower hit line for a mouse', () => {
    stubPointer(false)
    render(<Layer />)
    expect(hitLayer(map, hitId)?.paint['line-width']).toBe(LINE_HIT_WIDTH_MOUSE)
  })

  it('opens the line when its hit zone is tapped', () => {
    render(<Layer />)
    act(() => map.emitLayer('click', hitId, { point: { x: 1, y: 1 }, features: [{ properties: { id: 'x' } }] }))
    expect(useUiStore.getState().panel).toEqual({ mode: 'view', entityType: kind, entityId: 'x' })
  })

  it('stands aside when a waypoint or photo is under the tap', () => {
    map.getLayer.mockImplementation(((id: string) =>
      id === WAYPOINTS_SYMBOLS_LAYER_ID || id === PHOTOS_DOTS_LAYER_ID ? { id } : null) as never)
    map.queryRenderedFeatures.mockReturnValue([{ properties: { id: 'wp' } }])
    render(<Layer />)
    act(() => map.emitLayer('click', hitId, { point: { x: 1, y: 1 }, features: [{ properties: { id: 'x' } }] }))
    expect(map.queryRenderedFeatures).toHaveBeenCalledWith(
      { x: 1, y: 1 },
      { layers: [WAYPOINTS_SYMBOLS_LAYER_ID, PHOTOS_DOTS_LAYER_ID] },
    )
    expect(useUiStore.getState().panel.mode).not.toBe('view')
  })
})
