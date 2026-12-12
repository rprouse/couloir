import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemperaturePanel } from './TemperaturePanel'
import { useTemperatureStore } from '../../store/temperature'
import { useUiStore } from '../../store/ui'
import { useRoutesStore } from '../../store/routes'
import { useSettingsStore } from '../../store/settings'
import type { Route } from '../../types'

// recharts' ResponsiveContainer uses ResizeObserver, which jsdom lacks.
window.ResizeObserver = class ResizeObserver {
  observe() { /* no-op */ }
  unobserve() { /* no-op */ }
  disconnect() { /* no-op */ }
}

describe('TemperaturePanel', () => {
  beforeEach(() => {
    localStorage.clear()
    useTemperatureStore.setState({ ...useTemperatureStore.getInitialState(), tempC: '', altitudeM: '', lapseRate: 'standard' })
  })

  it('renders nothing when closed', () => {
    const { container } = render(<TemperaturePanel />)
    expect(container).toBeEmptyDOMElement()
  })

  it('asks for a reading until both numbers are in', () => {
    act(() => useTemperatureStore.getState().openCalculator())
    render(<TemperaturePanel />)
    expect(screen.getByText(/enter a temperature/i)).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('lists temperatures every 100 m with the graph and freezing level', async () => {
    act(() => useTemperatureStore.getState().openCalculator())
    render(<TemperaturePanel />)
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Temperature (°C)'), '-2')
    await user.type(screen.getByLabelText('At altitude (m)'), '1500')

    const table = screen.getByRole('table', { name: 'Temperature by elevation' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(31)
    expect(rows[0]).toHaveTextContent('3500 m')
    expect(rows[0]).toHaveTextContent('−15.0 °C')
    expect(rows[20]).toHaveAttribute('data-reference', 'true')
    expect(screen.getByTestId('temperature-chart')).toBeInTheDocument()
    // -2 °C at 1500 m: 0 °C about 308 m lower.
    expect(screen.getByText(/≈ 1192 m/)).toBeInTheDocument()
  })

  it('switches the lapse rate and remembers the inputs', () => {
    act(() => useTemperatureStore.getState().openCalculator())
    render(<TemperaturePanel />)
    fireEvent.change(screen.getByLabelText('Temperature (°C)'), { target: { value: '0' } })
    fireEvent.change(screen.getByLabelText('At altitude (m)'), { target: { value: '1000' } })
    fireEvent.change(screen.getByLabelText('Lapse rate'), { target: { value: 'dry' } })
    const table = screen.getByRole('table', { name: 'Temperature by elevation' })
    expect(within(table).getAllByRole('row')[1]).toHaveTextContent('−19.6 °C')
    expect(JSON.parse(localStorage.getItem('couloir_temperature_inputs') ?? '{}')).toEqual({
      tempC: '0',
      altitudeM: '1000',
      lapseRate: 'dry',
    })
  })

  it('closes on Escape', () => {
    act(() => useTemperatureStore.getState().openCalculator())
    render(<TemperaturePanel />)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(useTemperatureStore.getState().open).toBe(false)
  })
})

describe('TemperaturePanel forecasts', () => {
  beforeEach(() => {
    localStorage.clear()
    useTemperatureStore.setState({
      ...useTemperatureStore.getInitialState(),
      open: true,
      tempC: '-4.3',
      altitudeM: '1840',
      forecast: { place: 'map centre', point: { lng: -117, lat: 50, elevationM: 1840 }, time: Date.now(), tempC: -4.3, freezingM: 1300 },
      forecastStatus: { status: 'idle' },
    })
  })

  it('credits Open-Meteo and shows the forecast freezing level beside the calculated one', () => {
    render(<TemperaturePanel />)
    expect(screen.getByText(/at the map centre/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open-Meteo' })).toHaveAttribute('href', 'https://open-meteo.com/')
    expect(screen.getByText('Forecast freezing level').nextElementSibling).toHaveTextContent('≈ 1300 m')
  })

  it('offers only the map centre without an open route', () => {
    render(<TemperaturePanel />)
    expect(screen.getByRole('button', { name: 'Forecast at map centre' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /route start/ })).not.toBeInTheDocument()
  })

  it('shows a failed forecast', () => {
    useTemperatureStore.setState({ forecastStatus: { status: 'error', message: 'Open-Meteo returned 503' } })
    render(<TemperaturePanel />)
    expect(screen.getByRole('alert')).toHaveTextContent('Open-Meteo returned 503')
  })
})

describe('TemperaturePanel route and treeline', () => {
  const route: Route = {
    id: 'r1',
    user_id: 'local',
    name: 'Bonney',
    description: '',
    geojson: { type: 'LineString', coordinates: [[-117, 51, 1300], [-117, 51.01, 2500], [-117, 51.02, 2100]] },
    source_hash: 'h',
    source_filename: null,
    color: '#2A7BE0',
    ates: null,
    technical_difficulty: null,
    kind: 'tour',
    distance_m: 2000,
    elevation_gain_m: 1200,
    elevation_loss_m: 400,
    control_indices: null,
    folder_id: null,
    hidden: false,
    tags: [],
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  }

  beforeEach(() => {
    localStorage.clear()
    useUiStore.setState(useUiStore.getInitialState())
    useRoutesStore.setState({ routes: [route], loading: false, error: null })
    useSettingsStore.setState({ treelineBand: { lowM: 1900, highM: 2300 } })
    useTemperatureStore.setState({
      ...useTemperatureStore.getInitialState(),
      open: true,
      tempC: '0',
      altitudeM: '1300',
      lapseRate: 'standard',
      forecast: null,
      forecastStatus: { status: 'idle' },
    })
  })

  const summaryValue = (label: string) => screen.getByText(label).nextElementSibling?.textContent

  it('gives the open route\'s low and high points and offers its start forecast', () => {
    act(() => useUiStore.setState({ panel: { mode: 'view', entityType: 'route', entityId: 'r1' } }))
    render(<TemperaturePanel />)
    expect(summaryValue('Bonney: low point (1300 m)')).toBe('0.0 °C')
    expect(summaryValue('Bonney: high point (2500 m)')).toBe('−7.8 °C')
    expect(screen.getByRole('button', { name: 'Forecast at route start' })).toBeInTheDocument()
    const rows = within(screen.getByRole('table', { name: 'Temperature by elevation' })).getAllByRole('row').slice(1)
    const onLine = rows.filter((r) => r.getAttribute('data-on-line') === 'true')
    expect(onLine).toHaveLength(13)
  })

  it('gives the temperature across the treeline band', () => {
    render(<TemperaturePanel />)
    expect(summaryValue('Treeline (1900–2300 m)')).toBe('−6.5 °C to −3.9 °C')
    expect(screen.queryByText(/low point/)).not.toBeInTheDocument()
  })
})
