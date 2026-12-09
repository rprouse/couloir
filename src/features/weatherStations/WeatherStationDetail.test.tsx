import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { WeatherStationDetail } from './WeatherStationDetail'
import { useWeatherStationsStore } from '../../store/weatherStations'
import { resetStationHoursCache } from './stationHours'
import type { WxStationSummary } from './types'

// recharts' ResponsiveContainer uses ResizeObserver which jsdom doesn't provide.
window.ResizeObserver = class ResizeObserver {
  observe() { /* no-op */ }
  unobserve() { /* no-op */ }
  disconnect() { /* no-op */ }
}

const station: WxStationSummary = {
  id: '901', avcanId: '77', name: 'Test Ridge', lat: 50.5, lng: -116.25, elevationM: 2100,
  elevationBand: 'TL', type: 'weatherStation', owner: 'Test Owner',
  latest: { at: 0, tempC: -5.6, snow24Cm: 14, heightCm: 114 },
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

const HOUR = 3_600_000

// weather.prod's shape, newest first, ending an hour ago.
function measurements(): unknown[] {
  const latest = Math.floor(Date.now() / HOUR) * HOUR - HOUR
  return [0, 1, 2].map((i) => ({
    measurementDateTime: new Date(latest - i * HOUR).toISOString(),
    snowHeight: 114 - i,
    airTempAvg: -5.6 + i,
    airTempMax: -3.5,
    airTempMin: -6,
    windSpeedAvg: 10,
    windDirAvg: 270,
    windSpeedGust: 25,
    relativeHumidity: 90,
  }))
}

describe('WeatherStationDetail', () => {
  beforeEach(() => {
    resetStationHoursCache()
    useWeatherStationsStore.setState({ stations: [station] })
  })
  afterEach(() => vi.unstubAllGlobals())

  it("shows the station, its latest readings, a chart choice and the hourly table", async () => {
    const fetchMock = vi.fn(async (_url: string) => json(measurements()))
    vi.stubGlobal('fetch', fetchMock)
    render(<WeatherStationDetail stationId="901" />)

    expect(screen.getByRole('heading', { name: 'Test Ridge' })).toBeInTheDocument()
    expect(screen.getByText('2100 m · Treeline · Weather station', { exact: false })).toBeInTheDocument()
    expect(screen.getByText('Loading measurements…')).toBeInTheDocument()

    expect(await screen.findByText('-5.6 °C (-6.0 to -3.5)')).toBeInTheDocument()
    expect(screen.getByText('114 cm')).toBeInTheDocument()
    expect(screen.getByText('10 km/h W, gusting 25')).toBeInTheDocument()
    expect(fetchMock.mock.calls[0][0]).toBe('https://weather.prod.avalanche.ca/stations/77/measurements')

    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(4)
    expect(within(table).getByRole('columnheader', { name: /Gust/ })).toBeInTheDocument()
    expect(within(table).queryByRole('columnheader', { name: /SWE/ })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Wind' }))
    expect(screen.getByRole('button', { name: 'Wind' })).toHaveAttribute('aria-pressed', 'true')

    expect(screen.getByRole('link', { name: 'View on avalanche.ca' })).toHaveAttribute(
      'href', 'https://avalanche.ca/weather/stations/77',
    )
    expect(screen.getByText(/makes no guarantee/)).toBeInTheDocument()
  })

  it('says when the measurements are unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({}, 502)))
    render(<WeatherStationDetail stationId="901" />)
    expect(await screen.findByText('Measurements unavailable: the server answered 502')).toBeInTheDocument()
  })

  it('handles a station that is not loaded', () => {
    useWeatherStationsStore.setState({ stations: [] })
    render(<WeatherStationDetail stationId="901" />)
    expect(screen.getByText(/isn't loaded/)).toBeInTheDocument()
  })
})
