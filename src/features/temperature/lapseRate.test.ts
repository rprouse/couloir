import { elevationRange, formatTempC, freezingLevelM, temperatureAt, temperatureProfile } from './lapseRate'

describe('temperatureAt', () => {
  it('cools by the lapse rate going up and warms going down', () => {
    expect(temperatureAt(0, 1000, 6.5, 2000)).toBeCloseTo(-6.5)
    expect(temperatureAt(0, 1000, 6.5, 500)).toBeCloseTo(3.25)
  })
})

describe('temperatureProfile', () => {
  it('runs every 100 m from 1000 m below to 2000 m above, highest first', () => {
    const rows = temperatureProfile(-2, 1500, 6.5)
    expect(rows).toHaveLength(31)
    expect(rows[0].elevationM).toBe(3500)
    expect(rows[30].elevationM).toBe(500)
    expect(rows[0].tempC).toBeCloseTo(-15)
    expect(rows[30].tempC).toBeCloseTo(4.5)
  })

  it('aligns rows on the reading and marks its row', () => {
    const rows = temperatureProfile(3, 1250, 5)
    const ref = rows.filter((r) => r.reference)
    expect(ref).toEqual([{ elevationM: 1250, tempC: 3, reference: true }])
    expect(rows.map((r) => r.elevationM)).toContain(250)
  })

  it('leaves out rows below sea level', () => {
    const rows = temperatureProfile(10, 300, 6.5)
    expect(rows[rows.length - 1].elevationM).toBe(0)
    expect(rows.every((r) => r.elevationM >= 0)).toBe(true)
  })
})

describe('freezingLevelM', () => {
  it('finds where the profile reaches 0 °C', () => {
    expect(freezingLevelM(6.5, 1000, 6.5)).toBeCloseTo(2000)
    expect(freezingLevelM(-3.25, 1000, 6.5)).toBeCloseTo(500)
  })

  it('is null below sea level or without a lapse rate', () => {
    expect(freezingLevelM(-10, 500, 6.5)).toBeNull()
    expect(freezingLevelM(5, 500, 0)).toBeNull()
  })
})

describe('formatTempC', () => {
  it('rounds to a tenth with a true minus sign and no negative zero', () => {
    expect(formatTempC(-3.46)).toBe('−3.5 °C')
    expect(formatTempC(2)).toBe('2.0 °C')
    expect(formatTempC(-0.01)).toBe('0.0 °C')
  })
})

describe('elevationRange', () => {
  it('takes the lowest and highest Z, skipping points without one', () => {
    expect(elevationRange([[0, 0, 1210.4], [0, 0], [0, 0, 2340.6], [0, 0, 1500]])).toEqual({ lowM: 1210, highM: 2341 })
  })

  it('is null for a line without elevations', () => {
    expect(elevationRange([[0, 0], [1, 1]])).toBeNull()
  })
})
