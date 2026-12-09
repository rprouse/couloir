import { parseSnowpackNote, parseSnowpackSeason, SnowpackNoteError } from './validate'
import { makeNote, makeSeason } from './snowpackNote.fixture'

function fieldOf(fn: () => unknown): string {
  try {
    fn()
  } catch (e) {
    if (e instanceof SnowpackNoteError) return e.field
    throw e
  }
  throw new Error('expected a SnowpackNoteError')
}

describe('parseSnowpackNote', () => {
  it('accepts a note with only a date and notes', () => {
    const note = makeNote()
    expect(parseSnowpackNote(note)).toEqual(note)
  })

  it('accepts a full note', () => {
    const note = makeNote({
      new_snow_cm: 18,
      temp_low_c: -9.5,
      temp_high_c: -3,
      wind_speed: 'strong',
      wind_direction: 'SW',
      problems: [
        { type: 'wind_slab', aspects: ['N', 'NE', 'E'], elevations: ['alp'] },
        { type: 'persistent_slab', aspects: [], elevations: [] },
      ],
      red_flags: ['whumpfing', 'cracking'],
    })
    expect(parseSnowpackNote(note)).toEqual(note)
  })

  it('treats missing optional fields as empty', () => {
    const { problems: _p, red_flags: _r, new_snow_cm: _s, ...rest } = makeNote()
    const parsed = parseSnowpackNote(rest)
    expect(parsed.problems).toEqual([])
    expect(parsed.red_flags).toEqual([])
    expect(parsed.new_snow_cm).toBeNull()
  })

  it('trims notes, drops unknown keys and puts lists in order', () => {
    const parsed = parseSnowpackNote({
      ...makeNote({
        notes: '  Wind loading on lee slopes.\n',
        problems: [{ type: 'wind_slab', aspects: ['E', 'N', 'E'], elevations: ['btl', 'alp'] }],
        red_flags: ['recent_avalanches', 'whumpfing', 'whumpfing'],
      }),
      extra: 'dropped',
    })
    expect(parsed.notes).toBe('Wind loading on lee slopes.')
    expect(parsed).not.toHaveProperty('extra')
    expect(parsed.problems[0]).toEqual({ type: 'wind_slab', aspects: ['N', 'E'], elevations: ['alp', 'btl'] })
    expect(parsed.red_flags).toEqual(['whumpfing', 'recent_avalanches'])
  })

  it('drops the wind direction when the air is calm', () => {
    const parsed = parseSnowpackNote(makeNote({ wind_speed: 'calm', wind_direction: 'W' }))
    expect(parsed.wind_direction).toBeNull()
  })

  it('keeps a direction without a speed', () => {
    expect(parseSnowpackNote(makeNote({ wind_direction: 'W' })).wind_direction).toBe('W')
  })

  it.each([
    ['not an object', null, 'note'],
    ['blank notes', { notes: '   ' }, 'notes'],
    ['notes too long', { notes: 'x'.repeat(20_001) }, 'notes'],
    ['bad date', { date: '2026-02-30' }, 'date'],
    ['missing id', { id: '' }, 'id'],
    ['missing user', { user_id: undefined }, 'user_id'],
    ['missing timestamp', { updated_at: undefined }, 'updated_at'],
    ['negative new snow', { new_snow_cm: -1 }, 'new_snow_cm'],
    ['too much new snow', { new_snow_cm: 301 }, 'new_snow_cm'],
    ['new snow as text', { new_snow_cm: '10' }, 'new_snow_cm'],
    ['not a finite number', { temp_high_c: Number.NaN }, 'temp_high_c'],
    ['too cold', { temp_low_c: -61 }, 'temp_low_c'],
    ['too warm', { temp_high_c: 41 }, 'temp_high_c'],
    ['low above high', { temp_low_c: -2, temp_high_c: -5 }, 'temp_low_c'],
    ['unknown wind speed', { wind_speed: 'gale' }, 'wind_speed'],
    ['unknown direction', { wind_direction: 'NNE' }, 'wind_direction'],
    ['problems not a list', { problems: {} }, 'problems'],
    ['unknown problem type', { problems: [{ type: 'glide', aspects: [], elevations: [] }] }, 'problems[0]'],
    ['unknown aspect', { problems: [{ type: 'wind_slab', aspects: ['up'], elevations: [] }] }, 'problems[0].aspects'],
    ['unknown band', { problems: [{ type: 'wind_slab', aspects: [], elevations: ['high'] }] }, 'problems[0].elevations'],
    [
      'a problem type twice',
      { problems: [{ type: 'wind_slab', aspects: [], elevations: [] }, { type: 'wind_slab', aspects: ['N'], elevations: [] }] },
      'problems',
    ],
    ['unknown red flag', { red_flags: ['rain'] }, 'red_flags'],
  ])('rejects %s', (_name, overrides, field) => {
    const raw = overrides === null ? null : { ...makeNote(), ...overrides }
    expect(fieldOf(() => parseSnowpackNote(raw))).toBe(field)
  })

  it('names the problem in the message', () => {
    expect(() => parseSnowpackNote(makeNote({ problems: [{ type: 'wind_slab', aspects: [], elevations: [] }, { type: 'wind_slab', aspects: [], elevations: [] }] }))).toThrow(
      /wind_slab more than once/,
    )
  })
})

describe('parseSnowpackSeason', () => {
  it('accepts changed dates', () => {
    const season = makeSeason()
    expect(parseSnowpackSeason(season)).toEqual(season)
  })

  it.each([
    ['a bad season name', { season: '2026-28' }, 'season'],
    ['a bad date', { winter_starts: '2026-12-32' }, 'winter_starts'],
    ['winter outside the season', { winter_starts: '2026-07-31' }, 'winter_starts'],
    ['spring outside the season', { spring_starts: '2027-08-01' }, 'spring_starts'],
    ['spring before winter', { winter_starts: '2027-01-10', spring_starts: '2027-01-01' }, 'spring_starts'],
    ['spring on the day winter starts', { winter_starts: '2027-01-10', spring_starts: '2027-01-10' }, 'spring_starts'],
    ['missing user', { user_id: '' }, 'user_id'],
  ])('rejects %s', (_name, overrides, field) => {
    expect(fieldOf(() => parseSnowpackSeason({ ...makeSeason(), ...overrides }))).toBe(field)
  })
})
