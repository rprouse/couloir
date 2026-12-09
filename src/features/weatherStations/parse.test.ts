import { describe, expect, it } from 'vitest'
import {
  avalancheCaStationUrl,
  parseStationMeasurements,
  parseWxMeasurementsDump,
  parseWxStations,
  stationLabel,
  summariseHours,
  summariseStations,
} from './parse'
import { FIXTURE_NOW, measurementsDumpBody, stationMeasurementsBody, stationsBody } from './weatherStations.fixture'
import type { StationHour } from './types'

const HOUR = 60 * 60 * 1000

function row(time: number, values: Partial<StationHour>): StationHour {
  return {
    time, tempC: null, tempMaxC: null, tempMinC: null, heightCm: null, newSnowCm: null, precipMm: null,
    windKmh: null, windDirDeg: null, gustKmh: null, humidityPct: null, sweMm: null, ...values,
  }
}

describe('parseWxStations', () => {
  it('keeps stations with an id, name and position, and checks every field', () => {
    const stations = parseWxStations(stationsBody)
    expect(stations.map((s) => s.id)).toEqual(['901', '902', '903'])
    expect(stations[0]).toEqual({
      id: '901', avcanId: '77', name: 'Test Ridge', lat: 50.5, lng: -116.25, elevationM: 2100,
      elevationBand: 'TL', type: 'weatherStation', owner: 'Test Owner',
    })
    expect(stations[2]).toMatchObject({ avcanId: null, elevationM: null, type: null, owner: null })
  })

  it('returns nothing for a body that is not a list', () => {
    expect(parseWxStations({ error: 'down' })).toEqual([])
  })
})

describe('parseWxMeasurementsDump', () => {
  it('maps each station to its hours, oldest first', () => {
    const dump = parseWxMeasurementsDump(measurementsDumpBody)
    expect([...dump.keys()]).toEqual(['901', '902', '903'])
    const hours = dump.get('901') ?? []
    expect(hours.map((h) => new Date(h.time).toISOString())).toEqual([
      '2026-12-08T12:00:00.000Z', '2026-12-09T00:00:00.000Z', '2026-12-09T12:00:00.000Z',
    ])
    expect(hours[2]).toMatchObject({ tempC: -5.6, heightCm: 114, windKmh: 8, windDirDeg: 290, precipMm: 0.5, gustKmh: null })
  })
})

describe('parseStationMeasurements', () => {
  it('reads the weather.prod array, oldest first, skipping undated rows', () => {
    const hours = parseStationMeasurements(stationMeasurementsBody)
    expect(hours).toHaveLength(2)
    expect(hours[1]).toMatchObject({ tempC: -5.6, tempMaxC: -3.5, tempMinC: -5.7, gustKmh: 20.1, humidityPct: 97.1, newSnowCm: 1.5 })
  })

  it('also accepts the documented { measurements } wrapper', () => {
    expect(parseStationMeasurements({ measurements: stationMeasurementsBody })).toHaveLength(2)
    expect(parseStationMeasurements('nope')).toEqual([])
  })
})

describe('summariseHours', () => {
  it('takes the newest temperature and the rise in snow height over 24 h', () => {
    const hours = parseWxMeasurementsDump(measurementsDumpBody).get('901') ?? []
    expect(summariseHours(hours, FIXTURE_NOW)).toEqual({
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

  it('drops readings older than three hours but keeps the station', () => {
    const now = 100 * HOUR
    const latest = summariseHours([row(now - 5 * HOUR, { tempC: -3, heightCm: 50 })], now)
    expect(latest).toEqual({ at: now - 5 * HOUR, tempC: null, snow24Cm: null, heightCm: null })
  })

  it('is null when no row has any reading', () => {
    expect(summariseHours([row(0, {})], 0)).toBeNull()
    expect(summariseHours([], 0)).toBeNull()
  })
})

describe('summariseStations', () => {
  it('leaves off stations that sent nothing', () => {
    const summaries = summariseStations(
      parseWxStations(stationsBody),
      parseWxMeasurementsDump(measurementsDumpBody),
      FIXTURE_NOW,
    )
    expect(summaries.map((s) => s.id)).toEqual(['901', '902'])
    expect(summaries[1].latest).toMatchObject({ tempC: null, snow24Cm: null })
  })
})

describe('stationLabel', () => {
  const latest = { at: 0, tempC: -0.4, snow24Cm: 13.6, heightCm: 100 }
  it('rounds to whole numbers without a negative zero', () => {
    expect(stationLabel({ latest }, 'temp')).toBe('0')
    expect(stationLabel({ latest: { ...latest, tempC: -5.6 } }, 'temp')).toBe('-6')
    expect(stationLabel({ latest }, 'snow24')).toBe('14')
  })

  it('shows a dash when there is no value', () => {
    expect(stationLabel({ latest: { ...latest, snow24Cm: null } }, 'snow24')).toBe('–')
    expect(stationLabel({ latest: null }, 'temp')).toBe('–')
  })
})

describe('avalancheCaStationUrl', () => {
  it('links only numeric ids', () => {
    expect(avalancheCaStationUrl('130')).toBe('https://avalanche.ca/weather/stations/130')
    expect(avalancheCaStationUrl('../x')).toBeNull()
    expect(avalancheCaStationUrl(null)).toBeNull()
  })
})
