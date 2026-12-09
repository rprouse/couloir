import { makeNote } from './snowpackNote.fixture'
import { redFlagDays, seasonChartData, spanPosition } from './seasonChartData'

describe('seasonChartData', () => {
  it('runs from Nov 1 to today for the current season', () => {
    const data = seasonChartData([makeNote({ date: '2026-12-05' })], '2026-27', '2026-12-08')
    expect(data.start).toBe('2026-11-01')
    expect(data.end).toBe('2026-12-08')
    expect(data.days).toHaveLength(38)
    expect(data.monthTicks).toEqual(['2026-11-01', '2026-12-01'])
  })

  it('starts at an earlier first note and ends at the last note for a past season', () => {
    const notes = [makeNote({ date: '2025-10-20' }), makeNote({ date: '2026-04-02' })]
    const data = seasonChartData(notes, '2025-26', '2026-12-08')
    expect(data.start).toBe('2025-10-20')
    expect(data.end).toBe('2026-04-02')
    expect(data.days[0].date).toBe('2025-10-20')
    expect(data.days[data.days.length - 1].date).toBe('2026-04-02')
  })

  it('ignores notes from other seasons', () => {
    const data = seasonChartData([makeNote({ date: '2025-12-01' }), makeNote({ date: '2026-11-10' })], '2026-27', '2026-11-20')
    expect(data.start).toBe('2026-11-01')
    expect(data.days.filter((d) => d.noteIds.length > 0).map((d) => d.date)).toEqual(['2026-11-10'])
  })

  it('totals the day: snow added up, coldest low, warmest high, any red flag', () => {
    const a = makeNote({ date: '2026-12-05', new_snow_cm: 10, temp_low_c: -8, temp_high_c: -2, created_at: '2026-12-05T15:00:00.000Z' })
    const b = makeNote({
      date: '2026-12-05',
      new_snow_cm: 5,
      temp_low_c: -11,
      temp_high_c: -4,
      red_flags: ['cracking'],
      created_at: '2026-12-05T22:00:00.000Z',
    })
    const data = seasonChartData([b, a], '2026-27', '2026-12-08')
    const day = data.days.find((d) => d.date === '2026-12-05')
    expect(day).toEqual({
      date: '2026-12-05',
      newSnow: 15,
      low: -11,
      high: -2,
      range: [-11, -2],
      redFlag: true,
      noteIds: [a.id, b.id],
    })
  })

  it('leaves gaps as nulls and keeps half-known temperatures out of the band', () => {
    const data = seasonChartData([makeNote({ date: '2026-12-05', temp_high_c: 1 })], '2026-27', '2026-12-08')
    expect(data.days.find((d) => d.date === '2026-12-04')).toMatchObject({ newSnow: null, low: null, high: null, range: null, noteIds: [] })
    expect(data.days.find((d) => d.date === '2026-12-05')).toMatchObject({ high: 1, low: null, range: null, newSnow: null })
  })

  it('lists red-flag days', () => {
    const data = seasonChartData(
      [makeNote({ date: '2026-12-05', red_flags: ['whumpfing'] }), makeNote({ date: '2026-12-06' })],
      '2026-27',
      '2026-12-08',
    )
    expect(redFlagDays(data)).toEqual(['2026-12-05'])
  })
})

describe('spanPosition', () => {
  const data = { start: '2026-11-01', days: Array.from({ length: 10 }, () => null) as never[] }

  it('gives each day an equal column', () => {
    expect(spanPosition(data, '2026-11-01', '2026-11-01')).toEqual({ left: 0, width: 0.1 })
    expect(spanPosition(data, '2026-11-03', '2026-11-05')).toEqual({ left: 0.2, width: 0.3 })
  })

  it('clips to the axis', () => {
    expect(spanPosition(data, '2026-10-25', '2026-11-02')).toEqual({ left: 0, width: 0.2 })
    expect(spanPosition(data, '2026-11-09', '2026-11-30')).toEqual({ left: 0.8, width: 0.2 })
  })
})
