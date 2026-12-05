import { act, fireEvent, render, screen } from '@testing-library/react'
import { TerrainReadout, type TerrainReadoutProps } from './TerrainReadout'
import { copyText } from '../../utils/clipboard'

vi.mock('../../utils/clipboard', () => ({ copyText: vi.fn() }))

const terrain = { lng: -116.1, lat: 49.5, elevationM: 2134.6, slopeDeg: 36.4, aspectDeg: 47 }

function renderReadout(props: Partial<TerrainReadoutProps> = {}) {
  return render(
    <TerrainReadout status="ready" terrain={terrain} lat={49.5} lng={-116.1} atesZone={null} {...props} />,
  )
}

describe('TerrainReadout', () => {
  beforeEach(() => vi.mocked(copyText).mockReset())

  it('shows elevation, slope in its band colour, aspect and the grid note', () => {
    renderReadout()
    expect(screen.getByText('2,135 m')).toBeInTheDocument()
    expect(screen.getByText('36°')).toBeInTheDocument()
    expect(screen.getByTestId('slope-swatch')).toHaveStyle({ backgroundColor: '#C8402E' })
    expect(screen.getByText('NE · 47°')).toBeInTheDocument()
    expect(screen.getByTestId('aspect-swatch')).toHaveStyle({ backgroundColor: '#F29A38' })
    expect(screen.getByText(/~25 m elevation grid/)).toBeInTheDocument()
    expect(screen.getByText('49.50000, -116.10000')).toBeInTheDocument()
  })

  it('reads flat ground as Flat', () => {
    renderReadout({ terrain: { ...terrain, slopeDeg: 1, aspectDeg: 200 } })
    expect(screen.getByText('Flat')).toBeInTheDocument()
    expect(screen.queryByTestId('aspect-swatch')).toBeNull()
  })

  it.each([
    ['loading', 'Reading terrain…'],
    ['nodata', 'No elevation data here.'],
    ['error', "Couldn't read the terrain here."],
  ] as const)('shows the %s state with the coordinates', (status, message) => {
    renderReadout({ status, terrain: null })
    expect(screen.getByText(message)).toBeInTheDocument()
    expect(screen.getByText('49.50000, -116.10000')).toBeInTheDocument()
    expect(screen.queryByText(/elevation grid/)).toBeNull()
  })

  it('adds the ATES zone under the point', () => {
    renderReadout({ atesZone: { areaName: 'Kokanee <b>Bowl</b>', ates: 'challenging', description: 'Open slopes.' } })
    expect(screen.getByText('Challenging (Class 2)')).toBeInTheDocument()
    expect(screen.getByText('Kokanee <b>Bowl</b>')).toBeInTheDocument()
    expect(screen.getByText('Open slopes.')).toBeInTheDocument()
  })

  it('copies lat, lng and says so', async () => {
    vi.mocked(copyText).mockResolvedValue(true)
    renderReadout()
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Copy lat, lng' })))
    expect(copyText).toHaveBeenCalledWith('49.50000, -116.10000')
    expect(screen.getByRole('button', { name: 'Copy lat, lng' })).toHaveTextContent('Copied')
  })

  it('says when copying fails', async () => {
    vi.mocked(copyText).mockResolvedValue(false)
    renderReadout()
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Copy lat, lng' })))
    expect(screen.getByRole('button', { name: 'Copy lat, lng' })).toHaveTextContent("Couldn't copy")
  })
})
