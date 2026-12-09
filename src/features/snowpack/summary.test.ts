import { defaultSeason } from './season'
import { makeNote } from './snowpackNote.fixture'
import {
  aspectRuns,
  dailyNewSnow,
  elevationText,
  formatNumber,
  noteChips,
  problemSpans,
  problemText,
  seasonStats,
} from './summary'

describe('formatNumber', () => {
  it('uses a real minus sign and at most one decimal', () => {
    expect(formatNumber(-9)).toBe('−9')
    expect(formatNumber(-0.04)).toBe('0')
    expect(formatNumber(2.25)).toBe('2.3')
    expect(formatNumber(18)).toBe('18')
  })
})

describe('aspectRuns', () => {
  it('joins neighbouring aspects into runs', () => {
    expect(aspectRuns(['N', 'NE', 'E'])).toBe('N–E')
    expect(aspectRuns(['N', 'NE'])).toBe('N–NE')
    expect(aspectRuns(['E'])).toBe('E')
    expect(aspectRuns(['N', 'E', 'S'])).toBe('N, E, S')
    expect(aspectRuns(['E', 'SE', 'W'])).toBe('E–SE, W')
  })

  it('keeps a run through north whole', () => {
    expect(aspectRuns(['N', 'NE', 'NW'])).toBe('NW–NE')
    expect(aspectRuns(['N', 'NE', 'S', 'W', 'NW'])).toBe('S, W–NE')
  })

  it('names all and none', () => {
    expect(aspectRuns(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'])).toBe('all aspects')
    expect(aspectRuns([])).toBe('')
  })
})

describe('problemText', () => {
  it('adds where the problem is', () => {
    expect(problemText({ type: 'wind_slab', aspects: ['N', 'NE', 'E'], elevations: ['alp'] })).toBe('Wind slab (N–E, alp)')
    expect(problemText({ type: 'storm_slab', aspects: [], elevations: ['alp', 'tln', 'btl'] })).toBe(
      'Storm slab (all elevations)',
    )
    expect(problemText({ type: 'cornice', aspects: [], elevations: [] })).toBe('Cornices')
  })

  it('joins some bands with a slash', () => {
    expect(elevationText(['alp', 'tln'])).toBe('alp/tln')
  })
})

describe('noteChips', () => {
  it('is empty for a note with only text', () => {
    expect(noteChips(makeNote())).toEqual([])
  })

  it('lists every filled field in order', () => {
    const chips = noteChips(
      makeNote({
        new_snow_cm: 18,
        temp_low_c: -9,
        temp_high_c: -3,
        wind_speed: 'strong',
        wind_direction: 'SW',
        problems: [{ type: 'wind_slab', aspects: ['N', 'NE', 'E'], elevations: ['alp'] }],
        red_flags: ['cracking', 'recent_avalanches'],
      }),
    )
    expect(chips).toEqual([
      { kind: 'snow', text: '❄ 18 cm' },
      { kind: 'temp', text: '−9 / −3°' },
      { kind: 'wind', text: 'Strong SW' },
      { kind: 'problem', text: 'Wind slab (N–E, alp)' },
      { kind: 'flags', text: '⚠ cracking, avalanches' },
    ])
  })

  it('shows no new snow as 0 cm', () => {
    expect(noteChips(makeNote({ new_snow_cm: 0 }))).toEqual([{ kind: 'snow', text: '❄ 0 cm' }])
  })

  it('handles half-filled temperature and wind', () => {
    expect(noteChips(makeNote({ temp_low_c: -12 }))[0].text).toBe('low −12°')
    expect(noteChips(makeNote({ temp_high_c: 2 }))[0].text).toBe('high 2°')
    expect(noteChips(makeNote({ wind_speed: 'calm' }))[0].text).toBe('Calm')
    expect(noteChips(makeNote({ wind_direction: 'W' }))[0].text).toBe('Wind W')
  })
})

describe('seasonStats', () => {
  const phases = defaultSeason('2026-27')

  it('is zero without notes', () => {
    expect(seasonStats([], phases)).toEqual({
      notes: 0,
      totalNewSnowCm: 0,
      biggestDay: null,
      redFlagDays: 0,
      coldestLow: null,
      phases: {
        fall: { notes: 0, newSnowCm: 0 },
        winter: { notes: 0, newSnowCm: 0 },
        spring: { notes: 0, newSnowCm: 0 },
      },
    })
  })

  it('adds up a season, with several notes on one day', () => {
    const notes = [
      makeNote({ date: '2026-11-20', new_snow_cm: 10, temp_low_c: -4 }),
      makeNote({ date: '2027-01-05', new_snow_cm: 15, red_flags: ['whumpfing'], created_at: '2027-01-05T15:00:00.000Z' }),
      makeNote({ date: '2027-01-05', new_snow_cm: 10, red_flags: ['cracking'], created_at: '2027-01-05T22:00:00.000Z' }),
      makeNote({ date: '2027-01-20', new_snow_cm: 20, temp_low_c: -18 }),
      makeNote({ date: '2027-04-02', temp_low_c: -2, red_flags: ['recent_avalanches'] }),
    ]
    const stats = seasonStats(notes, phases)
    expect(stats.notes).toBe(5)
    expect(stats.totalNewSnowCm).toBe(55)
    expect(stats.biggestDay).toEqual({ date: '2027-01-05', cm: 25 })
    expect(stats.redFlagDays).toBe(2)
    expect(stats.coldestLow).toEqual({ date: '2027-01-20', c: -18 })
    expect(stats.phases).toEqual({
      fall: { notes: 1, newSnowCm: 10 },
      winter: { notes: 3, newSnowCm: 45 },
      spring: { notes: 1, newSnowCm: 0 },
    })
  })

  it('gives a tie for the biggest day to the earliest', () => {
    const notes = [makeNote({ date: '2027-02-01', new_snow_cm: 20 }), makeNote({ date: '2027-01-01', new_snow_cm: 20 })]
    expect(seasonStats(notes, phases).biggestDay).toEqual({ date: '2027-01-01', cm: 20 })
  })

  it('has no biggest day when no snow fell', () => {
    expect(seasonStats([makeNote({ new_snow_cm: 0 })], phases).biggestDay).toBeNull()
  })

  it('sums new snow per day, leaving out days without a reading', () => {
    const days = dailyNewSnow([
      makeNote({ date: '2027-01-05', new_snow_cm: 5 }),
      makeNote({ date: '2027-01-05', new_snow_cm: 3 }),
      makeNote({ date: '2027-01-06' }),
    ])
    expect([...days]).toEqual([['2027-01-05', 8]])
  })
})

describe('problemSpans', () => {
  const wind = (aspects: ('N' | 'NE' | 'E')[] = ['N']) => ({ type: 'wind_slab' as const, aspects, elevations: ['alp' as const] })
  const persistent = { type: 'persistent_slab' as const, aspects: [], elevations: [] }

  it('is empty without problems', () => {
    expect(problemSpans([makeNote(), makeNote({ date: '2027-01-01' })])).toEqual([])
  })

  it('joins consecutive notes with a type and keeps its latest location', () => {
    const rows = problemSpans([
      makeNote({ date: '2027-01-01', problems: [wind(['N'])] }),
      makeNote({ date: '2027-01-04', problems: [wind(['N', 'NE'])] }),
      makeNote({ date: '2027-01-10', problems: [wind(['NE', 'E'])] }),
    ])
    expect(rows).toEqual([{ type: 'wind_slab', spans: [{ start: '2027-01-01', end: '2027-01-10', latest: wind(['NE', 'E']) }] }])
  })

  it('breaks a span at a day whose notes leave the type out', () => {
    const rows = problemSpans([
      makeNote({ date: '2027-01-01', problems: [wind()] }),
      makeNote({ date: '2027-01-02' }),
      makeNote({ date: '2027-01-03', problems: [wind()] }),
    ])
    expect(rows[0].spans.map((s) => [s.start, s.end])).toEqual([
      ['2027-01-01', '2027-01-01'],
      ['2027-01-03', '2027-01-03'],
    ])
  })

  it('breaks a span after a gap of more than seven days', () => {
    const rows = problemSpans([
      makeNote({ date: '2027-01-01', problems: [persistent] }),
      makeNote({ date: '2027-01-08', problems: [persistent] }),
      makeNote({ date: '2027-01-16', problems: [persistent] }),
    ])
    expect(rows[0].spans.map((s) => [s.start, s.end])).toEqual([
      ['2027-01-01', '2027-01-08'],
      ['2027-01-16', '2027-01-16'],
    ])
  })

  it('counts a type present if any note that day lists it', () => {
    const rows = problemSpans([
      makeNote({ date: '2027-01-01', problems: [wind()] }),
      makeNote({ date: '2027-01-02', created_at: '2027-01-02T15:00:00.000Z' }),
      makeNote({ date: '2027-01-02', problems: [wind(['E'])], created_at: '2027-01-02T22:00:00.000Z' }),
    ])
    expect(rows[0].spans).toEqual([{ start: '2027-01-01', end: '2027-01-02', latest: wind(['E']) }])
  })

  it('orders rows by problem type, only for types seen', () => {
    const rows = problemSpans([
      makeNote({ date: '2027-01-01', problems: [persistent, wind()] }),
      makeNote({ date: '2027-01-02', problems: [{ type: 'storm_slab', aspects: [], elevations: [] }] }),
    ])
    expect(rows.map((r) => r.type)).toEqual(['storm_slab', 'wind_slab', 'persistent_slab'])
  })
})
