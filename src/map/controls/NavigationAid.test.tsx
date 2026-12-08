import { act, fireEvent, render, screen } from '@testing-library/react'
import type * as maplibregl from 'maplibre-gl'
import { __mocks__ } from '../../test/mocks/maplibre-gl'
import { setMap } from '../../hooks/useMap'
import { useUiStore } from '../../store/ui'
import { NavigationAid } from './NavigationAid'
import { copyText } from '../../utils/clipboard'

vi.mock('../../utils/clipboard', () => ({ copyText: vi.fn(() => Promise.resolve(true)) }))

describe('NavigationAid', () => {
  let map: InstanceType<typeof __mocks__.MockMap>

  beforeEach(() => {
    localStorage.clear()
    vi.mocked(copyText).mockClear()
    useUiStore.setState(useUiStore.getInitialState())
    map = new __mocks__.MockMap()
    act(() => setMap(map as unknown as maplibregl.Map))
  })

  afterEach(() => {
    act(() => setMap(null))
  })

  it('shows the crosshair and the centre reading', () => {
    map.getBearing.mockReturnValue(120)
    render(<NavigationAid />)
    expect(screen.getByTestId('map-crosshair')).toBeInTheDocument()
    const readout = screen.getByLabelText('Map centre')
    expect(readout).toHaveTextContent('49.50400')
    expect(readout).toHaveTextContent('-115.06300')
    expect(readout).toHaveTextContent('120° ESE')
    // No terrain: elevation is unavailable.
    expect(readout).toHaveTextContent('—')
  })

  it('updates as the map moves', () => {
    vi.useFakeTimers()
    try {
      render(<NavigationAid />)
      map.getCenter.mockReturnValue({ lng: -116, lat: 50 })
      map.getTerrain.mockReturnValue({ source: 'maptiler-dem', exaggeration: 1 })
      map.queryTerrainElevation.mockReturnValue(2134.4)
      act(() => {
        map.emit('move')
        vi.runAllTimers()
      })
      const readout = screen.getByLabelText('Map centre')
      expect(readout).toHaveTextContent('50.00000')
      expect(readout).toHaveTextContent('2134 m')
    } finally {
      vi.useRealTimers()
    }
  })

  it('renders nothing when turned off in settings', () => {
    useUiStore.setState({ navigationAidEnabled: false })
    render(<NavigationAid />)
    expect(screen.queryByTestId('map-crosshair')).toBeNull()
    expect(screen.queryByLabelText('Map centre')).toBeNull()
  })

  it('copies the centre as "lat, lng" when clicked', async () => {
    render(<NavigationAid />)
    fireEvent.click(screen.getByRole('button', { name: /copy lat, lng/i }))
    expect(copyText).toHaveBeenCalledWith('49.50400, -115.06300')
    expect(await screen.findByText('Copied lat, lng')).toBeInTheDocument()
  })

  describe('collapsing', () => {
    afterEach(() => vi.unstubAllGlobals())

    it('collapses to an elevation chip and expands again, remembering the choice', () => {
      map.getTerrain.mockReturnValue({ source: 'maptiler-dem', exaggeration: 1 })
      map.queryTerrainElevation.mockReturnValue(1842.2)
      render(<NavigationAid />)
      fireEvent.click(screen.getByRole('button', { name: 'Hide map centre readout' }))
      expect(screen.queryByLabelText('Map centre')).toBeNull()
      expect(copyText).not.toHaveBeenCalled()
      // The crosshair stays: it's what you aim with.
      expect(screen.getByTestId('map-crosshair')).toBeInTheDocument()
      const chip = screen.getByRole('button', { name: 'Show map centre readout' })
      expect(chip).toHaveAttribute('aria-expanded', 'false')
      expect(chip).toHaveTextContent('1842 m')
      expect(localStorage.getItem('couloir_navigation_aid_collapsed')).toBe('true')
      fireEvent.click(chip)
      expect(screen.getByLabelText('Map centre')).toBeInTheDocument()
      expect(localStorage.getItem('couloir_navigation_aid_collapsed')).toBe('false')
    })

    it('starts collapsed on mobile', () => {
      vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
      render(<NavigationAid />)
      expect(screen.getByRole('button', { name: 'Show map centre readout' })).toHaveTextContent('—')
      expect(screen.queryByLabelText('Map centre')).toBeNull()
    })
  })
})
