import {
  addDays,
  compareNotes,
  daysBetween,
  defaultSeason,
  formatDay,
  isDateKey,
  isSeasonKey,
  notesInSeason,
  phaseDatesFor,
  phaseOf,
  phaseRanges,
  seasonLabel,
  seasonOf,
  seasonRange,
  seasonsWithNotes,
  todayLocal,
} from './season'
import { makeNote, makeSeason } from './snowpackNote.fixture'

describe('isDateKey', () => {
  it('accepts real dates only', () => {
    expect(isDateKey('2026-12-08')).toBe(true)
    expect(isDateKey('2028-02-29')).toBe(true)
    expect(isDateKey('2027-02-29')).toBe(false)
    expect(isDateKey('2026-13-01')).toBe(false)
    expect(isDateKey('2026-12-8')).toBe(false)
    expect(isDateKey('2026-12-08T00:00')).toBe(false)
    expect(isDateKey(20261208)).toBe(false)
  })
})

describe('isSeasonKey', () => {
  it('needs the second year to follow the first', () => {
    expect(isSeasonKey('2026-27')).toBe(true)
    expect(isSeasonKey('2099-00')).toBe(true)
    expect(isSeasonKey('2026-28')).toBe(false)
    expect(isSeasonKey('2026-2027')).toBe(false)
    expect(isSeasonKey(null)).toBe(false)
  })
})

describe('seasonOf', () => {
  it('runs from Aug 1 to Jul 31', () => {
    expect(seasonOf('2026-07-31')).toBe('2025-26')
    expect(seasonOf('2026-08-01')).toBe('2026-27')
    expect(seasonOf('2026-12-31')).toBe('2026-27')
    expect(seasonOf('2027-01-01')).toBe('2026-27')
    expect(seasonOf('2027-07-31')).toBe('2026-27')
  })

  it('pads the second year across a century', () => {
    expect(seasonOf('2099-10-01')).toBe('2099-00')
    expect(seasonOf('2009-10-01')).toBe('2009-10')
  })
})

describe('seasonRange and defaultSeason', () => {
  it('gives the first and last day', () => {
    expect(seasonRange('2026-27')).toEqual({ start: '2026-08-01', end: '2027-07-31' })
  })

  it('starts winter on Dec 15 and spring on Mar 21', () => {
    expect(defaultSeason('2026-27')).toEqual({ winter_starts: '2026-12-15', spring_starts: '2027-03-21' })
  })

  it('uses a stored season when there is one', () => {
    const stored = [makeSeason({ season: '2025-26', winter_starts: '2025-12-01', spring_starts: '2026-04-01' })]
    expect(phaseDatesFor('2025-26', stored)).toEqual({ winter_starts: '2025-12-01', spring_starts: '2026-04-01' })
    expect(phaseDatesFor('2026-27', stored)).toEqual(defaultSeason('2026-27'))
  })
})

describe('phaseOf', () => {
  const phases = defaultSeason('2026-27')

  it('puts each start date in the phase it starts', () => {
    expect(phaseOf('2026-10-20', phases)).toBe('fall')
    expect(phaseOf('2026-12-14', phases)).toBe('fall')
    expect(phaseOf('2026-12-15', phases)).toBe('winter')
    expect(phaseOf('2027-03-20', phases)).toBe('winter')
    expect(phaseOf('2027-03-21', phases)).toBe('spring')
    expect(phaseOf('2027-06-01', phases)).toBe('spring')
  })

  it('follows changed dates', () => {
    const late = { winter_starts: '2026-12-01', spring_starts: '2027-04-10' }
    expect(phaseOf('2026-12-05', late)).toBe('winter')
    expect(phaseOf('2027-04-01', late)).toBe('winter')
    expect(phaseOf('2027-04-10', late)).toBe('spring')
  })
})

describe('day arithmetic', () => {
  it('adds days across months, years and daylight saving', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-03-14', 1)).toBe('2027-03-15')
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
    expect(daysBetween('2026-12-25', '2027-01-04')).toBe(10)
    expect(daysBetween('2027-03-10', '2027-03-20')).toBe(10)
    expect(daysBetween('2027-01-04', '2026-12-25')).toBe(-10)
  })

  it('formats today as a local date', () => {
    expect(todayLocal(new Date(2026, 11, 8, 23, 30))).toBe('2026-12-08')
    expect(todayLocal(new Date(2027, 0, 1, 0, 5))).toBe('2027-01-01')
  })
})

describe('notes by season', () => {
  it('sorts by date, then the time each was written', () => {
    const later = makeNote({ date: '2026-12-08', created_at: '2026-12-08T22:00:00.000Z' })
    const earlier = makeNote({ date: '2026-12-08', created_at: '2026-12-08T15:00:00.000Z' })
    const before = makeNote({ date: '2026-12-01' })
    expect([later, earlier, before].sort(compareNotes)).toEqual([before, earlier, later])
  })

  it('picks one season in date order', () => {
    const a = makeNote({ date: '2027-01-10' })
    const b = makeNote({ date: '2026-11-20' })
    const other = makeNote({ date: '2026-03-01' })
    expect(notesInSeason([a, other, b], '2026-27')).toEqual([b, a])
  })

  it('lists seasons with notes plus the current one, newest first', () => {
    const notes = [makeNote({ date: '2024-12-01' }), makeNote({ date: '2025-02-01' }), makeNote({ date: '2023-01-01' })]
    expect(seasonsWithNotes(notes, '2026-12-08')).toEqual(['2026-27', '2024-25', '2022-23'])
    expect(seasonsWithNotes([], '2026-12-08')).toEqual(['2026-27'])
  })

  it('gives each phase its first and last day', () => {
    expect(phaseRanges('2026-27', defaultSeason('2026-27'))).toEqual({
      fall: { start: '2026-08-01', end: '2026-12-14' },
      winter: { start: '2026-12-15', end: '2027-03-20' },
      spring: { start: '2027-03-21', end: '2027-07-31' },
    })
  })

  it('formats a day for display', () => {
    expect(formatDay('2026-12-14')).toBe('Dec 14')
    expect(formatDay('2026-12-14', { weekday: true })).toBe('Mon, Dec 14')
    expect(formatDay('2027-01-02', { year: true })).toBe('Jan 2, 2027')
  })

  it('labels a season with an en dash', () => {
    expect(seasonLabel('2026-27')).toBe('2026–27')
  })
})
