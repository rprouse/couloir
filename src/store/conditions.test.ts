import type { LineStringZ } from '../types'
import { useConditionsStore } from './conditions'
import { resetConditionsCache } from '../features/conditions/conditionsCache'

// Trailhead at 1100 m, high point 2300 m a few km away.
const route: LineStringZ = {
  type: 'LineString',
  coordinates: [[-115, 49.5, 1100], [-115.02, 49.52, 2300]],
}
const T0 = Date.UTC(2026, 11, 5, 7) / 1000

function weatherJson(temp: number): unknown {
  return {
    elevation: 1100,
    utc_offset_seconds: -7 * 3600,
    hourly: { time: [T0, T0 + 3600], temperature_2m_gem_seamless: [temp, temp] },
  }
}

const avalancheJson = {
  id: 'f1',
  url: 'https://avalanche.ca/forecasts/f1',
  owner: { display: 'Avalanche Canada' },
  report: { title: 'Test Range', timezone: 'America/Edmonton', dangerRatings: [], problems: [] },
}

// Answers by host; weather echoes the requested elevation as the temperature,
// so each point's forecast is recognisable.
function stubFetch(overrides: { avalanche?: () => Response } = {}) {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    if (url.hostname === 'api.avalanche.ca') {
      return overrides.avalanche?.() ?? new Response(JSON.stringify(avalancheJson))
    }
    return new Response(JSON.stringify(weatherJson(Number(url.searchParams.get('elevation')))))
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

afterEach(() => {
  useConditionsStore.getState().clear()
  resetConditionsCache()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('useConditionsStore', () => {
  it('loads the avalanche forecast and the weather at both points', async () => {
    const fetchFn = stubFetch()
    await useConditionsStore.getState().load('r1', route)
    const s = useConditionsStore.getState()
    expect(fetchFn).toHaveBeenCalledTimes(3)
    expect(s.avalanche).toMatchObject({ status: 'ready', data: { id: 'f1', title: 'Test Range' } })
    expect(s.weather.trailhead.data?.blend[0].tempC).toBe(1100)
    expect(s.weather.high.data?.blend[0].tempC).toBe(2300)
    expect(s.points?.highPoint?.elevationM).toBe(2300)
  })

  it('asks Avalanche Canada about the trailhead', async () => {
    const fetchFn = stubFetch()
    await useConditionsStore.getState().load('r1', route)
    const avalancheCall = fetchFn.mock.calls.map((c) => String(c[0])).find((u) => u.includes('avalanche.ca'))
    expect(avalancheCall).toBe('https://api.avalanche.ca/forecasts/en/products/point?lat=49.5000&long=-115.0000')
  })

  it('reuses cached answers for the same line and for a reopened route', async () => {
    const fetchFn = stubFetch()
    await useConditionsStore.getState().load('r1', route)
    await useConditionsStore.getState().load('r1', route)
    expect(fetchFn).toHaveBeenCalledTimes(3)
    useConditionsStore.getState().clear()
    await useConditionsStore.getState().load('r1', route)
    expect(fetchFn).toHaveBeenCalledTimes(3)
    expect(useConditionsStore.getState().weather.high.status).toBe('ready')
  })

  it('keeps a failure to one source and retries it on the next load', async () => {
    let fail = true
    const fetchFn = stubFetch({
      avalanche: () => (fail ? new Response('', { status: 503 }) : new Response(JSON.stringify(avalancheJson))),
    })
    await useConditionsStore.getState().load('r1', route)
    let s = useConditionsStore.getState()
    expect(s.avalanche).toMatchObject({ status: 'error', error: 'Avalanche Canada returned 503' })
    expect(s.weather.trailhead.status).toBe('ready')
    fail = false
    await useConditionsStore.getState().load('r1', route)
    s = useConditionsStore.getState()
    expect(s.avalanche.status).toBe('ready')
    // Only the avalanche forecast was fetched again; the weather came from the cache.
    expect(fetchFn).toHaveBeenCalledTimes(4)
  })

  it('reads an empty product as no forecast region', async () => {
    stubFetch({ avalanche: () => new Response(JSON.stringify({ id: '', report: {} })) })
    await useConditionsStore.getState().load('r1', route)
    expect(useConditionsStore.getState().avalanche).toEqual({ status: 'ready', data: null, error: null })
  })

  it('has one point for a line whose top is the trailhead', async () => {
    const fetchFn = stubFetch()
    const flat: LineStringZ = { type: 'LineString', coordinates: [[-115, 49.5, 2000], [-115.02, 49.52, 1200]] }
    await useConditionsStore.getState().load('r2', flat)
    expect(useConditionsStore.getState().weather.high.status).toBe('idle')
    expect(fetchFn).toHaveBeenCalledTimes(2)
  })

  it('drops answers for a route that is no longer open', async () => {
    let release: () => void = () => {}
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              const err = new Error('aborted')
              err.name = 'AbortError'
              reject(err)
            })
            release = () => resolve(new Response(JSON.stringify(avalancheJson)))
          }),
      ),
    )
    const first = useConditionsStore.getState().load('r1', route)
    useConditionsStore.getState().clear()
    release()
    await first
    expect(useConditionsStore.getState()).toMatchObject({ routeId: null, avalanche: { status: 'idle' } })
  })

  it('starts a different route on today and at its trailhead', async () => {
    stubFetch()
    await useConditionsStore.getState().load('r1', route)
    useConditionsStore.getState().setDay('2026-12-06')
    useConditionsStore.getState().setWeatherPoint('high')
    await useConditionsStore.getState().load('r1', { ...route })
    expect(useConditionsStore.getState()).toMatchObject({ day: '2026-12-06', weatherPoint: 'high' })
    await useConditionsStore.getState().load('r2', route)
    expect(useConditionsStore.getState()).toMatchObject({ day: null, weatherPoint: 'trailhead' })
  })

  it('remembers whether the section is open', () => {
    useConditionsStore.getState().setOpen(false)
    expect(localStorage.getItem('couloir_conditions_open')).toBe('false')
    expect(useConditionsStore.getState().open).toBe(false)
    useConditionsStore.getState().setOpen(true)
  })
})
