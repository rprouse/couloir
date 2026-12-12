import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TemperaturePanel } from './TemperaturePanel'
import { useTemperatureStore } from '../../store/temperature'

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
