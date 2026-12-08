import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { LineStringZ } from '../../types'
import { ConditionsSection } from './ConditionsSection'
import { useConditionsStore } from '../../store/conditions'
import { resetConditionsCache } from './conditionsCache'
import { conditionsDays, dayLabel, longDayLabel } from './conditionsDays'

// recharts' ResponsiveContainer uses ResizeObserver which jsdom doesn't provide.
window.ResizeObserver = class ResizeObserver {
  observe() { /* no-op */ }
  unobserve() { /* no-op */ }
  disconnect() { /* no-op */ }
}

const route: LineStringZ = {
  type: 'LineString',
  coordinates: [[-115, 49.5, 1100], [-115.02, 49.52, 2300]],
}

// Midnight 2026-12-05 in UTC-7; two days of hourly data.
const T0 = Date.UTC(2026, 11, 5, 7) / 1000
const HOURS = 48

function weatherJson(elevation: number): unknown {
  const n = (f: (i: number) => number) => Array.from({ length: HOURS }, (_, i) => f(i))
  return {
    elevation,
    utc_offset_seconds: -7 * 3600,
    hourly: {
      time: n((i) => T0 + i * 3600),
      // Colder up high (the blend is the median: -3 °C low, -11 °C high); the
      // second day snows 1 cm an hour on GEM only.
      temperature_2m_gem_seamless: n(() => (elevation > 2000 ? -12 : -4)),
      temperature_2m_ecmwf_ifs025: n(() => (elevation > 2000 ? -10 : -2)),
      snowfall_gem_seamless: n((i) => (i >= 24 ? 1 : 0)),
      snowfall_ecmwf_ifs025: n(() => 0),
      wind_gusts_10m_gem_seamless: n(() => 40),
      // Freezing at the surface the first day, 1200 m the second.
      freezing_level_height_gfs_seamless: n((i) => (i >= 24 ? 1200 : 0)),
    },
  }
}

const band = (value: string, label: string) => ({ rating: { value, display: label } })
const avalancheJson = {
  id: 'f1',
  url: 'https://avalanche.ca/forecasts/f1',
  owner: { display: 'Avalanche Canada' },
  report: {
    title: 'Test Range',
    timezone: 'America/Edmonton',
    dateIssued: '2026-12-04T23:00:00Z',
    highlights: '<p>Wind slabs <img src=x onerror="window.__pwned=1">up high.</p>',
    dangerRatings: [
      {
        date: { value: '2026-12-05T23:00:00Z' },
        ratings: { alp: band('considerable', '3 - Considerable'), tln: band('moderate', '2 - Moderate'), btl: band('low', '1 - Low') },
      },
    ],
    problems: [
      {
        type: { display: 'Wind Slab' },
        comment: '<p>Wind-loaded slopes <img src=x onerror="window.__pwned=2">remain touchy.</p>',
        data: {
          elevations: [{ display: 'Alpine' }],
          aspects: [{ value: 'n' }, { value: 'ne' }],
          likelihood: { value: 'likely_possible' },
          expectedSize: { min: '1.0', max: '2.0' },
        },
      },
    ],
    terrainAndTravelAdvice: ['Avoid cross-loaded features.'],
  },
}

function stubFetch(avalanche: () => Response = () => new Response(JSON.stringify(avalancheJson))) {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    if (url.hostname === 'api.avalanche.ca') return avalanche()
    return new Response(JSON.stringify(weatherJson(Number(url.searchParams.get('elevation')))))
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

afterEach(() => {
  useConditionsStore.getState().clear()
  useConditionsStore.getState().setOpen(true)
  resetConditionsCache()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('ConditionsSection', () => {
  it('shows the avalanche forecast and the weather for today', async () => {
    stubFetch()
    render(<ConditionsSection routeId="r1" geojson={route} />)
    const avy = await screen.findByTestId('avalanche-forecast')
    expect(within(avy).getByText('Test Range', { exact: false })).toBeInTheDocument()
    const table = within(avy).getByRole('table')
    expect(within(table).getByText('3 - Considerable')).toBeInTheDocument()
    expect(within(table).getByText('1 - Low')).toBeInTheDocument()
    expect(within(avy).getByText('Wind Slab')).toBeInTheDocument()
    expect(within(avy).getByText('Wind-loaded slopes remain touchy.')).toBeInTheDocument()
    expect(within(avy).getByRole('img', { name: 'Location: Alpine · N NE' })).toBeInTheDocument()
    expect(within(avy).getByRole('list', { name: 'Likelihood: Possible to likely' })).toBeInTheDocument()
    expect(within(avy).getByRole('list', { name: 'Size: 1 to 2' })).toBeInTheDocument()
    expect(within(avy).getByText('Avoid cross-loaded features.')).toBeInTheDocument()
    expect(within(avy).getByRole('link', { name: 'Full forecast' })).toHaveAttribute(
      'href',
      'https://avalanche.ca/forecasts/f1',
    )
    expect(within(avy).getByText(/Forecast © Avalanche Canada/)).toBeInTheDocument()

    const wx = await screen.findByTestId('weather-forecast')
    await waitFor(() => expect(within(wx).getByText('-3 °C')).toBeInTheDocument())
    expect(within(wx).getByText('40 km/h')).toBeInTheDocument()
    expect(within(wx).getByText('Surface')).toBeInTheDocument()
    expect(within(wx).getByRole('link', { name: 'Open-Meteo' })).toBeInTheDocument()
  })

  it('renders bulletin text as text, never markup', async () => {
    stubFetch()
    const { container } = render(<ConditionsSection routeId="r1" geojson={route} />)
    expect(await screen.findByText('Wind slabs up high.')).toBeInTheDocument()
    expect(container.querySelector('img')).toBeNull()
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined()
  })

  it('switches day, point and chart', async () => {
    stubFetch()
    const user = userEvent.setup()
    render(<ConditionsSection routeId="r1" geojson={route} />)
    const wx = await screen.findByTestId('weather-forecast')
    await waitFor(() => expect(within(wx).getByText('-3 °C')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'High point · 2300 m' }))
    await waitFor(() => expect(within(wx).getByText('-11 °C')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Tomorrow' }))
    expect(within(wx).getByText('1200 m')).toBeInTheDocument()
    // Snow on GEM only: the blend is the median of two models.
    expect(within(wx).getByTestId('snow-by-model')).toHaveTextContent('GEM 24 cm · ECMWF 0 cm · GFS —')
    // No rating beyond the bulletin's days.
    expect(screen.getByText(/No danger rating issued for Sunday, December 6 yet/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Wind' }))
    expect(screen.getByRole('button', { name: 'Wind' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('says when no forecast region covers the route', async () => {
    stubFetch(() => new Response(JSON.stringify({ id: '', report: {} })))
    render(<ConditionsSection routeId="r1" geojson={route} />)
    expect(await screen.findByText(/No avalanche forecast region covers/)).toBeInTheDocument()
  })

  it('keeps the weather when the avalanche forecast fails', async () => {
    stubFetch(() => new Response('', { status: 503 }))
    render(<ConditionsSection routeId="r1" geojson={route} />)
    expect(await screen.findByText('Avalanche forecast unavailable: Avalanche Canada returned 503')).toBeInTheDocument()
    expect(await screen.findByText('-3 °C')).toBeInTheDocument()
  })

  it('does not fetch while closed, and loads when opened', async () => {
    const fetchFn = stubFetch()
    useConditionsStore.getState().setOpen(false)
    const user = userEvent.setup()
    render(<ConditionsSection routeId="r1" geojson={route} />)
    const toggle = screen.getByRole('button', { name: /Conditions/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(fetchFn).not.toHaveBeenCalled()
    await user.click(toggle)
    expect(await screen.findByTestId('avalanche-forecast')).toBeInTheDocument()
    expect(localStorage.getItem('couloir_conditions_open')).toBe('true')
  })
})

describe('conditionsDays', () => {
  it('falls back to the next seven days without a weather forecast', () => {
    const days = conditionsDays(null, new Date(2026, 11, 31, 15).getTime())
    expect(days).toEqual([
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
      '2027-01-04',
      '2027-01-05',
      '2027-01-06',
    ])
  })

  it('labels days', () => {
    expect(dayLabel('2026-12-05', 0)).toBe('Today')
    expect(dayLabel('2026-12-06', 1)).toBe('Tomorrow')
    expect(dayLabel('2026-12-07', 2)).toBe('Mon 7')
    expect(longDayLabel('2026-12-07')).toBe('Monday, December 7')
  })
})
