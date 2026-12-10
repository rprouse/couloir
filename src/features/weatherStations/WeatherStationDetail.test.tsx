import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { WeatherStationDetail } from './WeatherStationDetail'
import { useWeatherStationsStore } from '../../store/weatherStations'
import { useUiStore } from '../../store/ui'
import { DetailPanel } from '../../panels/DetailPanel/DetailPanel'
import { resetStationHoursCache } from './weatherProd'
import type { WxStation } from './types'

// recharts' ResponsiveContainer uses ResizeObserver which jsdom doesn't provide.
window.ResizeObserver = class ResizeObserver {
  observe() { /* no-op */ }
  unobserve() { /* no-op */ }
  disconnect() { /* no-op */ }
}

const station: WxStation = { id: '77', name: 'Test Ridge', lat: 50.5, lng: -116.25, elevationM: 2100, source: 'Test Owner' }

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
    render(<WeatherStationDetail stationId="77" />)

    expect(screen.getByRole('heading', { name: 'Test Ridge' })).toBeInTheDocument()
    expect(screen.getByText('2100 m · Test Owner', { exact: false })).toBeInTheDocument()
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

  it("leaves out a sensor that stopped days ago, and dates Latest from the newest reading", async () => {
    // Pin the clock just past the hour: with the real one, the newest reading
    // is 2-3 h old and reads "3 h ago" in the second half of every hour.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-01-15T12:10:00Z'))
    onTestFinished(() => {
      vi.useRealTimers()
    })
    const latest = Math.floor(Date.now() / HOUR) * HOUR - 2 * HOUR
    const rows = [
      // A trailing hour with no readings at all (the station went quiet).
      { measurementDateTime: new Date(latest + HOUR).toISOString() },
      { measurementDateTime: new Date(latest).toISOString(), snowHeight: 120 },
      // The temperature sensor's last reading, four days back.
      { measurementDateTime: new Date(latest - 96 * HOUR).toISOString(), snowHeight: 100, airTempAvg: -2 },
    ]
    vi.stubGlobal('fetch', vi.fn(async () => json(rows)))
    render(<WeatherStationDetail stationId="77" />)

    expect(await screen.findByText('120 cm')).toBeInTheDocument()
    expect(screen.queryByText(/^Air temperature$/)).toBeNull()
    expect(screen.getByRole('heading', { name: 'Latest · 2 h ago' })).toBeInTheDocument()
  })

  it('starts afresh for each station, so none of the last one carries over', async () => {
    // A new panel per station: otherwise the first paint for the next station
    // still holds the last one's readings, until the effect resets them.
    const other: WxStation = { ...station, id: '78', name: 'Valley Gauge' }
    useWeatherStationsStore.setState({ stations: [station, other] })
    vi.stubGlobal('fetch', vi.fn(async () => json(measurements())))
    act(() => useUiStore.getState().openStation('77'))
    render(<DetailPanel />)
    await userEvent.click(await screen.findByRole('button', { name: 'Wind' }))

    act(() => useUiStore.getState().openStation('78'))
    expect(screen.getByRole('heading', { name: 'Valley Gauge' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Snow height' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('says when the measurements are unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({}, 502)))
    render(<WeatherStationDetail stationId="77" />)
    expect(await screen.findByText('Measurements unavailable: Avalanche Canada returned 502')).toBeInTheDocument()
  })

  it('handles a station that is not loaded', () => {
    useWeatherStationsStore.setState({ stations: [] })
    render(<WeatherStationDetail stationId="77" />)
    expect(screen.getByText(/isn't loaded/)).toBeInTheDocument()
  })
})
