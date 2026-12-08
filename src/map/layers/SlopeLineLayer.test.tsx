import { render } from '@testing-library/react'
import { act } from 'react'
import { __mocks__ } from '../../test/mocks/maplibre-gl'
import { setMap } from '../../hooks/useMap'
import { useRoutesStore } from '../../store/routes'
import { useSlopeProfileStore } from '../../store/slopeProfile'
import { useUiStore } from '../../store/ui'
import { buildRoute } from '../../storage/contract'
import type { SlopeSample } from '../../features/slopeProfile/slopeProfile'
import { SlopeLineLayer } from './SlopeLineLayer'
import { SLOPE_LINE_SOURCE_ID } from './layerStyles'

// The coloured line stays after the panel closes, while its line is shown.

const route = buildRoute({ id: 'r1' })
const sample = (distanceM: number): SlopeSample => ({
  lng: -116 + distanceM / 1e5,
  lat: 49.5,
  distanceM,
  elevationM: 1500,
  slopeDeg: 32,
  aspectDeg: 180,
  groundM: 1500,
})

describe('SlopeLineLayer', () => {
  let setData: ReturnType<typeof vi.fn>

  beforeEach(() => {
    const map = new __mocks__.MockMap()
    setData = vi.fn()
    map.getSource.mockImplementation(((id: string) =>
      id === SLOPE_LINE_SOURCE_ID ? { type: 'geojson', setData } : null) as never)
    act(() => setMap(map as never))
    useUiStore.setState(useUiStore.getInitialState())
    useRoutesStore.setState({ routes: [route] })
    useSlopeProfileStore.setState({
      entityId: 'r1',
      geojson: route.geojson,
      status: 'ready',
      samples: [sample(0), sample(100), sample(200)],
      colorLine: true,
    })
  })
  afterEach(() => {
    act(() => setMap(null))
    useRoutesStore.setState({ routes: [] })
    useSlopeProfileStore.setState(useSlopeProfileStore.getInitialState(), true)
  })

  const drawnFeatures = () => (setData.mock.calls.at(-1)?.[0] as { features: unknown[] }).features.length

  it('keeps drawing the line after the panel closes', () => {
    render(<SlopeLineLayer />)
    expect(drawnFeatures()).toBeGreaterThan(0)
  })

  it('drops it when the route is hidden or deleted', () => {
    render(<SlopeLineLayer />)
    act(() => useRoutesStore.setState({ routes: [{ ...route, hidden: true }] }))
    expect(drawnFeatures()).toBe(0)
    act(() => useRoutesStore.setState({ routes: [] }))
    expect(drawnFeatures()).toBe(0)
  })

  it('drops it when the routes layer is switched off', () => {
    render(<SlopeLineLayer />)
    act(() => useUiStore.setState({ layerVisibility: { ...useUiStore.getState().layerVisibility, routes: false } }))
    expect(drawnFeatures()).toBe(0)
  })

  it('still draws a hidden line while its panel is open', () => {
    useRoutesStore.setState({ routes: [{ ...route, hidden: true }] })
    useUiStore.getState().openEntity('route', 'r1')
    render(<SlopeLineLayer />)
    expect(drawnFeatures()).toBeGreaterThan(0)
  })

  it('draws nothing with the switch off', () => {
    useSlopeProfileStore.setState({ colorLine: false })
    render(<SlopeLineLayer />)
    expect(drawnFeatures()).toBe(0)
  })
})
