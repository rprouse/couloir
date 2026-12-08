import { render, screen, fireEvent } from '@testing-library/react'
import type { LineStringZ } from '../../types'
import type { DemSampler } from '../../map/dem/demSampler'
import { setDemSampler } from '../../map/dem'
import { useSlopeProfileStore } from '../../store/slopeProfile'
import { useUiStore } from '../../store/ui'
import { SlopeProfileSection } from './SlopeProfileSection'

// recharts' ResponsiveContainer uses ResizeObserver which jsdom doesn't provide.
window.ResizeObserver = class ResizeObserver {
  observe() { /* no-op */ }
  unobserve() { /* no-op */ }
  disconnect() { /* no-op */ }
}

// ~360 m east along the contour of a slope rising north at `deg`.
const line: LineStringZ = { type: 'LineString', coordinates: [[-116, 49.5, 1500], [-115.995, 49.5, 1500]] }

function plane(deg: number): DemSampler {
  const rise = Math.tan((deg * Math.PI) / 180)
  return { sample: async (pts) => pts.map(([, lat]) => 1000 + (lat - 49.5) * 111_320 * rise) }
}

afterEach(() => {
  useSlopeProfileStore.getState().clear()
  useSlopeProfileStore.getState().setColorLine(false)
  setDemSampler(null)
  useUiStore.setState(useUiStore.getInitialState())
})

describe('SlopeProfileSection', () => {
  it('summarises the terrain 30°+ under the line', async () => {
    setDemSampler(plane(33))
    render(<SlopeProfileSection entityId="r1" geojson={line} />)
    expect(await screen.findByTestId('slope-summary')).toHaveTextContent('0.4 km at 30°+ · max 33°')
    expect(screen.getByRole('list', { name: 'Slope bands' })).toBeInTheDocument()
  })

  it('says when none of the line is 30°+', async () => {
    setDemSampler(plane(20))
    render(<SlopeProfileSection entityId="r1" geojson={line} />)
    expect(await screen.findByTestId('slope-summary')).toHaveTextContent('None at 30°+ · max 20°')
  })

  it('shows why slope is unavailable', async () => {
    setDemSampler({ sample: async () => { throw new Error('No Maptiler key set') } })
    render(<SlopeProfileSection entityId="r1" geojson={line} />)
    expect(await screen.findByText('Slope unavailable: No Maptiler key set')).toBeInTheDocument()
    expect(screen.getByTestId('elevation-profile')).toBeInTheDocument()
  })

  it('toggles colouring the line on the map', async () => {
    setDemSampler(plane(20))
    render(<SlopeProfileSection entityId="r1" geojson={line} />)
    fireEvent.click(screen.getByRole('switch', { name: /colour line by slope/i }))
    expect(useSlopeProfileStore.getState().colorLine).toBe(true)
    await screen.findByTestId('slope-summary')
  })

  it('drops the samples when it goes away', async () => {
    setDemSampler(plane(20))
    const { unmount } = render(<SlopeProfileSection entityId="r1" geojson={line} />)
    await screen.findByTestId('slope-summary')
    unmount()
    expect(useSlopeProfileStore.getState().status).toBe('idle')
  })

  it('keeps the coloured line when the panel closes with it on', async () => {
    setDemSampler(plane(20))
    useSlopeProfileStore.getState().setColorLine(true)
    const { unmount } = render(<SlopeProfileSection entityId="r1" geojson={line} />)
    await screen.findByTestId('slope-summary')
    unmount() // panel mode is idle: the panel was closed
    expect(useSlopeProfileStore.getState()).toMatchObject({ entityId: 'r1', status: 'ready' })
  })

  it('drops the samples when the panel moves on to something else', async () => {
    setDemSampler(plane(20))
    useSlopeProfileStore.getState().setColorLine(true)
    const { unmount } = render(<SlopeProfileSection entityId="r1" geojson={line} />)
    await screen.findByTestId('slope-summary')
    useUiStore.getState().openEntity('waypoint', 'w1')
    unmount()
    expect(useSlopeProfileStore.getState().status).toBe('idle')
  })
})
