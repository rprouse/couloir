// @vitest-environment node
import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  FIXTURE_NOW,
  measurementsDumpBody,
  stationsBody,
} from '../src/features/weatherStations/weatherStations.fixture'
import {
  createWeatherStations,
  MEASUREMENTS_STALE_MS,
  MEASUREMENTS_TTL_MS,
  MEASUREMENTS_URL,
  STATIONS_TTL_MS,
  STATIONS_URL,
} from './weatherStations'

const HOUR = 60 * 60 * 1000
let dataDir: string
let clock: number
let answers: { stations: () => Response; measurements: () => Response }
let calls: string[]

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

const fetchFn = (async (input: RequestInfo | URL) => {
  const url = String(input)
  calls.push(url)
  if (url === STATIONS_URL) return answers.stations()
  if (url.startsWith(`${MEASUREMENTS_URL}?`)) return answers.measurements()
  throw new Error(`unexpected ${url}`)
}) as typeof fetch

function source() {
  return createWeatherStations({ dataDir, fetchFn, now: () => clock })
}

const stationCalls = () => calls.filter((u) => u === STATIONS_URL).length
const measurementCalls = () => calls.filter((u) => u.startsWith(MEASUREMENTS_URL)).length

beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'couloir-wx-'))
  clock = FIXTURE_NOW
  calls = []
  answers = { stations: () => json(stationsBody), measurements: () => json(measurementsDumpBody) }
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
})

afterEach(async () => {
  vi.restoreAllMocks()
  await rm(dataDir, { recursive: true, force: true })
})

describe('createWeatherStations', () => {
  it('summarises the stations that reported, with their latest readings', async () => {
    const summary = await source().summary()
    expect(summary.measuredAt).toBe(FIXTURE_NOW)
    expect(summary.stations.map((s) => s.id)).toEqual(['901', '902'])
    expect(summary.stations[0].latest).toMatchObject({ tempC: -5.6, snow24Cm: 14 })
  })

  it('asks for the last three days of measurements', async () => {
    await source().summary()
    const url = new URL(calls.find((u) => u.startsWith(MEASUREMENTS_URL)) ?? '')
    expect(url.searchParams.get('enddate')).toBe(new Date(FIXTURE_NOW).toISOString())
    expect(url.searchParams.get('startdate')).toBe(new Date(FIXTURE_NOW - 72 * HOUR).toISOString())
  })

  it('caches the station list on disk for a month', async () => {
    await source().summary()
    const file = JSON.parse(await readFile(join(dataDir, 'cache', 'wx-stations.json'), 'utf8')) as { fetchedAt: number }
    expect(file.fetchedAt).toBe(FIXTURE_NOW)

    // A new process reads the file instead of fetching.
    clock += STATIONS_TTL_MS - 1
    await source().summary()
    expect(stationCalls()).toBe(1)

    clock += 1
    await source().summary()
    expect(stationCalls()).toBe(2)
  })

  it('serves the cached list when a refetch fails, and fails with no list at all', async () => {
    await source().summary()
    answers.stations = () => json({}, 500)
    clock += STATIONS_TTL_MS
    expect((await source().summary()).stations.length).toBeGreaterThan(0)

    await rm(join(dataDir, 'cache'), { recursive: true })
    await expect(source().summary()).rejects.toThrow(/500/)
  })

  it('ignores a cache file that is not a station list', async () => {
    await mkdir(join(dataDir, 'cache'), { recursive: true })
    await writeFile(join(dataDir, 'cache', 'wx-stations.json'), JSON.stringify({ fetchedAt: clock, body: 'junk' }))
    await source().summary()
    expect(stationCalls()).toBe(1)
  })

  it('fetches measurements at most once an hour, and once for requests in flight', async () => {
    const wx = source()
    await Promise.all([wx.summary(), wx.summary(), wx.hourly('901')])
    expect(measurementCalls()).toBe(1)
    clock += MEASUREMENTS_TTL_MS - 1
    await wx.summary()
    expect(measurementCalls()).toBe(1)
    clock += 1
    await wx.summary()
    expect(measurementCalls()).toBe(2)
  })

  it('keeps the previous measurements through a failed refresh until they are stale', async () => {
    const wx = source()
    await wx.summary()
    answers.measurements = () => json({}, 503)
    clock += MEASUREMENTS_TTL_MS
    expect((await wx.summary()).measuredAt).toBe(FIXTURE_NOW)

    clock = FIXTURE_NOW + MEASUREMENTS_STALE_MS
    const summary = await wx.summary()
    expect(summary.measuredAt).toBeNull()
    // Every station shows, with no numbers.
    expect(summary.stations).toHaveLength(3)
    expect(summary.stations.every((s) => s.latest === null)).toBe(true)
  })

  it("returns a station's hours, or null for an unknown id", async () => {
    const wx = source()
    expect(await wx.hourly('901')).toHaveLength(3)
    expect(await wx.hourly('903')).toHaveLength(1)
    expect(await wx.hourly('nope')).toBeNull()
  })
})
