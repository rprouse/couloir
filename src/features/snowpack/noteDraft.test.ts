import { makeNote } from './snowpackNote.fixture'
import { draftError, draftFromNote, draftsEqual, draftToFields, emptyDraft, parseNumberText } from './noteDraft'
import { SnowpackNoteError } from './validate'

describe('noteDraft', () => {
  it('starts empty on a date', () => {
    expect(draftToFields(emptyDraft('2027-01-05'))).toEqual({
      date: '2027-01-05',
      notes: '',
      new_snow_cm: null,
      temp_low_c: null,
      temp_high_c: null,
      wind_speed: null,
      wind_direction: null,
      problems: [],
      red_flags: [],
    })
  })

  it('round-trips a note through a draft', () => {
    const note = makeNote({
      new_snow_cm: 12.5,
      temp_low_c: -9,
      temp_high_c: 0,
      wind_speed: 'strong',
      wind_direction: 'SW',
      problems: [{ type: 'wind_slab', aspects: ['N'], elevations: ['alp'] }],
      red_flags: ['cracking'],
    })
    const draft = draftFromNote(note)
    expect(draft).toMatchObject({ newSnow: '12.5', low: '-9', high: '0' })
    const { id: _i, user_id: _u, created_at: _c, updated_at: _up, ...fields } = note
    expect(draftToFields(draft)).toEqual(fields)
  })

  it('copies problems so editing the draft leaves the note alone', () => {
    const note = makeNote({ problems: [{ type: 'wind_slab', aspects: ['N'], elevations: [] }] })
    const draft = draftFromNote(note)
    draft.problems[0].aspects.push('E')
    expect(note.problems[0].aspects).toEqual(['N'])
  })

  it('reads typed numbers, accepting a typographic minus and a decimal comma', () => {
    expect(parseNumberText('')).toBeNull()
    expect(parseNumberText('  ')).toBeNull()
    expect(parseNumberText('−8')).toBe(-8)
    expect(parseNumberText('2,5')).toBe(2.5)
    expect(parseNumberText('abc')).toBeNaN()
  })

  it('drops the wind direction when calm', () => {
    expect(draftToFields({ ...emptyDraft('2027-01-05'), windSpeed: 'calm', windDirection: 'W' }).wind_direction).toBeNull()
  })

  it('compares drafts by value', () => {
    expect(draftsEqual(emptyDraft('2027-01-05'), emptyDraft('2027-01-05'))).toBe(true)
    expect(draftsEqual(emptyDraft('2027-01-05'), { ...emptyDraft('2027-01-05'), notes: 'x' })).toBe(false)
  })

  it('words check failures for the dialog and places them by field', () => {
    expect(draftError(new SnowpackNoteError('new_snow_cm', 'new_snow_cm must be between 0 and 300'))).toEqual({
      key: 'newSnow',
      message: 'New snow must be between 0 and 300',
    })
    expect(draftError(new SnowpackNoteError('temp_low_c', 'the low must not be above the high'))).toEqual({
      key: 'low',
      message: 'The low must not be above the high',
    })
    expect(draftError(new SnowpackNoteError('notes', 'notes is required'))).toEqual({ key: 'notes', message: 'Notes is required' })
    expect(draftError(new SnowpackNoteError('problems[1].aspects', 'problems[1].aspects has an unknown value: up'))).toEqual({
      key: 'problem-1',
      message: 'Aspects has an unknown value: up',
    })
  })
})
