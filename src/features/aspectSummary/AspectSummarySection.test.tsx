import { render, screen } from '@testing-library/react'
import type { LineStringZ } from '../../types'
import type { DemSampler } from '../../map/dem/demSampler'
import { setDemSampler } from '../../map/dem'
import { useSlopeProfileStore } from '../../store/slopeProfile'
import { useSettingsStore } from '../../store/settings'
import { AspectSummarySection } from './AspectSummarySection'

// ~360 m east along the contour at 1,950 m of a slope rising north at `deg`
// (so facing south).
const line: LineStringZ = { type: 'LineString', coordinates: [[-116, 49.5, 1950], [-115.995, 49.5, 1950]] }

function plane(deg: number): DemSampler {
  const rise = Math.tan((deg * Math.PI) / 180)
  return { sample: async (pts) => pts.map(([, lat]) => 1950 + (lat - 49.5) * 111_320 * rise) }
}

beforeEach(() => {
  useSettingsStore.setState({ treelineBand: { lowM: 1900, highM: 2300 } })
})

afterEach(() => {
  useSlopeProfileStore.getState().clear()
  setDemSampler(null)
})

describe('AspectSummarySection', () => {
  it('summarises the aspects and elevations of the steep terrain', async () => {
    setDemSampler(plane(30))
    await useSlopeProfileStore.getState().load('r1', line)
    render(<AspectSummarySection entityId="r1" geojson={line} />)
    expect(screen.getByTestId('aspect-summary')).toHaveTextContent('0.4 km on slopes 12°+ · 100% S · 1,950 m')
    expect(screen.getByRole('img', { name: /aspect and elevation rose/i })).toBeInTheDocument()
    expect(screen.getByTestId('rose-treeline-S')).toHaveTextContent('S · Treeline · 100%')
    expect(screen.getByTestId('rose-alpine-S')).toHaveTextContent('S · Alpine · 0%')
    expect(screen.getByRole('list', { name: 'Elevation bands' })).toHaveTextContent('treeline, 1,900 m–2,300 m')
  })

  it('moves the terrain between bands with the treeline setting', async () => {
    setDemSampler(plane(30))
    await useSlopeProfileStore.getState().load('r1', line)
    useSettingsStore.setState({ treelineBand: { lowM: 1500, highM: 1800 } })
    render(<AspectSummarySection entityId="r1" geojson={line} />)
    expect(screen.getByTestId('rose-alpine-S')).toHaveTextContent('S · Alpine · 100%')
  })

  it('says when there is no steep terrain', async () => {
    setDemSampler(plane(8))
    await useSlopeProfileStore.getState().load('r1', line)
    render(<AspectSummarySection entityId="r1" geojson={line} />)
    expect(screen.getByTestId('aspect-summary')).toHaveTextContent('No slopes 12°+ under this line.')
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('shows nothing until the samples for this line are ready', async () => {
    setDemSampler(plane(30))
    await useSlopeProfileStore.getState().load('other', line)
    const { container } = render(<AspectSummarySection entityId="r1" geojson={line} />)
    expect(container).toBeEmptyDOMElement()
  })
})
