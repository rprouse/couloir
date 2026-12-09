import { describe, expect, it } from 'vitest'
import {
  avalancheCaStationUrl,
  parseStationMeasurements,
  parseStations,
  stationLabel,
  summariseHours,
} from './parse'
import { FIXTURE_NOW, measurementsBody, stationsBody } from './weatherStations.fixture'
import type { StationHour } from './types'

const HOUR = 60 * 60 * 1000

function row(time: number, values: Partial<StationHour>): StationHour {
  return {
    time, tempC: null, tempMaxC: null, tempMinC: null, heightCm: null, newSnowCm: null, precipMm: null,
    windKmh: null, windDirDeg: null, gustKmh: null, humidityPct: null, sweMm: null, ...values,
  }
}

describe('parseStations', () => {
  it('keeps stations with a whole-number id, a name and a position', () => {
    const stations = parseStations(stationsBody)
    expect(stations.map((s) => s.id)).toEqual(['77', '78'])
    expect(stations[0]).toEqual({
      id: '77', name: 'Test Ridge', lat: 50.5, lng: -116.25, elevationM: 2100, source: 'Test Owner',
    })
    expect(stations[1]).toMatchObject({ elevationM: null, source: null })
  })

  it('returns nothing for a body that is not a list', () => {
    expect(parseStations({ error: 'down' })).toEqual([])
  })
})

describe('parseStationMeasurements', () => {
  it('reads the bare array, oldest first, skipping undated rows', () => {
    const hours = parseStationMeasurements(measurementsBody)
    expect(hours.map((h) => new Date(h.time).toISOString())).toEqual([
      '2026-12-08T12:00:00.000Z', '2026-12-09T00:00:00.000Z', '2026-12-09T12:00:00.000Z',
    ])
    expect(hours[2]).toMatchObject({
      tempC: -5.6, tempMaxC: -3.5, tempMinC: -5.7, gustKmh: 20.1, humidityPct: 97.1, newSnowCm: 1.5, sweMm: null,
    })
  })

  it('also accepts the documented { measurements } wrapper', () => {
    expect(parseStationMeasurements({ measurements: measurementsBody })).toHaveLength(3)
    expect(parseStationMeasurements('nope')).toEqual([])
  })
})

describe('summariseHours', () => {
  it('takes the newest temperature and the rise in snow height over 24 h', () => {
    expect(summariseHours(parseStationMeasurements(measurementsBody), FIXTURE_NOW)).toEqual({
      at: Date.parse('2026-12-09T12:00:00Z'), tempC: -5.6, snow24Cm: 14, heightCm: 114,
    })
  })

  it('never reports negative snow when the snowpack settles', () => {
    const now = 100 * HOUR
    const hours = [row(now - 24 * HOUR, { heightCm: 120 }), row(now, { heightCm: 110 })]
    expect(summariseHours(hours, now)?.snow24Cm).toBe(0)
  })

  it('has no 24 h snow without a height near 24 h earlier', () => {
    const now = 100 * HOUR
    const hours = [row(now - 30 * HOUR, { heightCm: 90 }), row(now, { heightCm: 110 })]
    expect(summariseHours(hours, now)?.snow24Cm).toBeNull()
  })

  it('drops readings older than three hours', () => {
    const now = 100 * HOUR
    const latest = summariseHours([row(now - 5 * HOUR, { tempC: -3, heightCm: 50 })], now)
    expect(latest).toEqual({ at: now - 5 * HOUR, tempC: null, snow24Cm: null, heightCm: null })
  })

  it('is null when no row has any reading', () => {
    expect(summariseHours([row(0, {})], 0)).toBeNull()
    expect(summariseHours([], 0)).toBeNull()
  })
})

describe('stationLabel', () => {
  const latest = { at: 0, tempC: -0.4, snow24Cm: 13.6, heightCm: 100 }
  it('rounds to whole numbers with the unit, without a negative zero', () => {
    expect(stationLabel(latest, 'temp')).toBe('0°C')
    expect(stationLabel({ ...latest, tempC: -5.6 }, 'temp')).toBe('-6°C')
    expect(stationLabel(latest, 'snow24')).toBe('14 cm')
  })

  it('shows a dash with the unit when there is no value', () => {
    expect(stationLabel({ ...latest, snow24Cm: null }, 'snow24')).toBe('– cm')
    expect(stationLabel(null, 'temp')).toBe('–°C')
    expect(stationLabel(undefined, 'snow24')).toBe('– cm')
  })
})

describe('avalancheCaStationUrl', () => {
  it('links only numeric ids', () => {
    expect(avalancheCaStationUrl('130')).toBe('https://avalanche.ca/weather/stations/130')
    expect(avalancheCaStationUrl('../x')).toBeNull()
  })
})
