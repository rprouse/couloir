import { ageText, cellText, columnsWithData, compassPoint, HOUR_COLUMNS, newestValue } from './stationView'
import { parseStationMeasurements } from './parse'

describe('station view helpers', () => {
  it('finds the newest value, ignoring hours older than notBefore', () => {
    const empty = { heightCm: null, newSnowCm: null, sweMm: null, tempC: null, tempMaxC: null, tempMinC: null, humidityPct: null, windKmh: null, windDirDeg: null, gustKmh: null, precipMm: null }
    const hours = [
      { ...empty, time: 1000, tempC: -2 },
      { ...empty, time: 5000, heightCm: 120 },
    ]
    expect(newestValue(hours, 'tempC')?.time).toBe(1000)
    expect(newestValue(hours, 'tempC', 2000)).toBeNull()
    expect(newestValue(hours, 'heightCm', 2000)?.time).toBe(5000)
  })

  it('names compass points', () => {
    expect([0, 44, 68, 180, 337, 359, -90].map(compassPoint)).toEqual(['N', 'NE', 'E', 'S', 'NW', 'N', 'W'])
  })

  it('keeps only columns with a value somewhere', () => {
    const hours = parseStationMeasurements([
      { measurementDateTime: '2026-12-09T01:00:00Z', airTempAvg: -2 },
      { measurementDateTime: '2026-12-09T02:00:00Z', windDirAvg: 270 },
    ])
    expect(columnsWithData(hours).map((c) => c.key)).toEqual(['tempC', 'windDirDeg'])
  })

  it('formats cells', () => {
    const [hour] = parseStationMeasurements([{ measurementDateTime: '2026-12-09T01:00:00Z', airTempAvg: -0.04, windDirAvg: 270 }])
    const column = (key: string) => HOUR_COLUMNS.find((c) => c.key === key)!
    expect(cellText(hour, column('tempC'))).toBe('0.0')
    expect(cellText(hour, column('windDirDeg'))).toBe('W')
    expect(cellText(hour, column('gustKmh'))).toBe('—')
  })

  it('says how old a reading is', () => {
    const now = 100 * 3_600_000
    expect(ageText(now - 5 * 60_000, now)).toBe('5 min ago')
    expect(ageText(now - 3 * 3_600_000, now)).toBe('3 h ago')
    expect(ageText(now - 72 * 3_600_000, now)).toBe('3 days ago')
  })
})
