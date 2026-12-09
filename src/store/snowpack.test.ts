import { act, renderHook } from '@testing-library/react'
import { InMemoryStorageProvider } from '../storage/memory'
import { clearStorage, setStorage } from '../storage/provider'
import { makeNote, makeSeason } from '../features/snowpack/snowpackNote.fixture'
import { SnowpackNoteError } from '../features/snowpack/validate'
import { useSeasonPhases, useSnowpackStore, type SnowpackNoteFields } from './snowpack'

const fields = (overrides: Partial<SnowpackNoteFields> = {}): SnowpackNoteFields => ({
  date: '2027-01-05',
  notes: 'Storm slab building.',
  new_snow_cm: 20,
  temp_low_c: -10,
  temp_high_c: -4,
  wind_speed: 'moderate',
  wind_direction: 'SW',
  problems: [{ type: 'storm_slab', aspects: ['N'], elevations: ['alp'] }],
  red_flags: [],
  ...overrides,
})

describe('useSnowpackStore', () => {
  let storage: InMemoryStorageProvider

  beforeEach(async () => {
    storage = new InMemoryStorageProvider()
    await storage.init()
    setStorage(storage)
    useSnowpackStore.setState(useSnowpackStore.getInitialState(), true)
  })

  afterEach(() => {
    clearStorage()
    vi.useRealTimers()
  })

  const state = () => useSnowpackStore.getState()

  it('load() reads notes in date order and the stored seasons', async () => {
    const later = makeNote({ date: '2027-02-01' })
    const earlier = makeNote({ date: '2026-12-01' })
    await storage.saveSnowpackNote(later)
    await storage.saveSnowpackNote(earlier)
    await storage.saveSnowpackSeason(makeSeason())
    await state().load()
    expect(state().notes.map((n) => n.id)).toEqual([earlier.id, later.id])
    expect(state().seasons).toEqual([makeSeason()])
    expect(state()).toMatchObject({ loading: false, loaded: true, error: null })
  })

  it('load() keeps the reason when storage fails', async () => {
    vi.spyOn(storage, 'getSnowpackNotes').mockRejectedValue(new Error('server down'))
    await state().load()
    expect(state()).toMatchObject({ loading: false, loaded: false, error: 'server down' })
  })

  it('createNote() gives the note an id and timestamps, saves it and keeps date order', async () => {
    await storage.saveSnowpackNote(makeNote({ date: '2027-02-01' }))
    await state().load()
    const note = await state().createNote(fields({ notes: '  Trimmed.  ' }))
    expect(note).toMatchObject({ user_id: 'local', date: '2027-01-05', notes: 'Trimmed.' })
    expect(note.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(note.created_at).toBe(note.updated_at)
    expect(state().notes.map((n) => n.date)).toEqual(['2027-01-05', '2027-02-01'])
    expect(await storage.getSnowpackNotes()).toContainEqual(note)
  })

  it('createNote() refuses a bad note before changing anything', async () => {
    const save = vi.spyOn(storage, 'saveSnowpackNote')
    await expect(state().createNote(fields({ notes: ' ' }))).rejects.toBeInstanceOf(SnowpackNoteError)
    expect(state().notes).toEqual([])
    expect(save).not.toHaveBeenCalled()
  })

  it('shows a new note at once and takes it back if the save fails', async () => {
    let fail: (err: Error) => void = () => {}
    vi.spyOn(storage, 'saveSnowpackNote').mockImplementation(
      () => new Promise<void>((_resolve, reject) => { fail = reject }),
    )
    const pending = state().createNote(fields())
    expect(state().notes).toHaveLength(1)
    fail(new Error('offline'))
    await expect(pending).rejects.toThrow('offline')
    expect(state().notes).toEqual([])
    expect(state().error).toBe('offline')
  })

  it('updateNote() keeps id and created_at and moves the note when its date changes', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2027-01-05T18:00:00.000Z'))
    const first = await state().createNote(fields())
    const other = await state().createNote(fields({ date: '2027-01-10' }))
    vi.setSystemTime(new Date('2027-01-12T18:00:00.000Z'))
    const edited = await state().updateNote(first.id, fields({ date: '2027-01-11', problems: [] }))
    expect(edited).toMatchObject({ id: first.id, created_at: first.created_at, updated_at: '2027-01-12T18:00:00.000Z', problems: [] })
    expect(state().notes.map((n) => n.id)).toEqual([other.id, first.id])
    expect((await storage.getSnowpackNotes()).find((n) => n.id === first.id)).toEqual(edited)
  })

  it('updateNote() puts the old note back if the save fails', async () => {
    const note = await state().createNote(fields())
    vi.spyOn(storage, 'saveSnowpackNote').mockRejectedValue(new Error('offline'))
    await expect(state().updateNote(note.id, fields({ notes: 'Changed.' }))).rejects.toThrow('offline')
    expect(state().notes).toEqual([note])
  })

  it('updateNote() rejects an unknown id', async () => {
    await expect(state().updateNote('nope', fields())).rejects.toThrow(/not found/)
  })

  it('deleteNote() removes the note, and puts it back if the delete fails', async () => {
    const a = await state().createNote(fields())
    const b = await state().createNote(fields({ date: '2027-01-06' }))
    await state().deleteNote(a.id)
    expect(state().notes).toEqual([b])
    expect(await storage.getSnowpackNotes()).toEqual([b])

    vi.spyOn(storage, 'deleteSnowpackNote').mockRejectedValue(new Error('offline'))
    await expect(state().deleteNote(b.id)).rejects.toThrow('offline')
    expect(state().notes).toEqual([b])
  })

  it('saveSeasonDates() stores checked dates and keeps created_at on a change', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-01T00:00:00.000Z'))
    await state().saveSeasonDates('2026-27', { winter_starts: '2026-12-01', spring_starts: '2027-04-01' })
    vi.setSystemTime(new Date('2027-04-01T00:00:00.000Z'))
    await state().saveSeasonDates('2026-27', { winter_starts: '2026-12-01', spring_starts: '2027-04-10' })
    expect(state().seasons).toEqual([
      {
        season: '2026-27',
        user_id: 'local',
        winter_starts: '2026-12-01',
        spring_starts: '2027-04-10',
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2027-04-01T00:00:00.000Z',
      },
    ])
    expect(await storage.getSnowpackSeasons()).toEqual(state().seasons)
  })

  it('saveSeasonDates() refuses spring before winter', async () => {
    await expect(
      state().saveSeasonDates('2026-27', { winter_starts: '2027-02-01', spring_starts: '2027-01-01' }),
    ).rejects.toBeInstanceOf(SnowpackNoteError)
    expect(state().seasons).toEqual([])
  })

  it('opens the view on the current season and closes the editor with it', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2027, 0, 5, 12))
    state().setViewSeason('2024-25')
    state().openView()
    expect(state()).toMatchObject({ viewOpen: true, viewSeason: '2026-27' })
    state().setViewSeason('2025-26')
    state().openEditor({ mode: 'edit', id: 'n1' })
    expect(state().editor).toEqual({ mode: 'edit', id: 'n1' })
    state().closeView()
    expect(state()).toMatchObject({ viewOpen: false, editor: null })
  })

  it('opens and closes the editor', () => {
    state().openEditor({ mode: 'create', date: '2027-01-05' })
    expect(state().editor).toEqual({ mode: 'create', date: '2027-01-05' })
    state().closeEditor()
    expect(state().editor).toBeNull()
  })
})

describe('useSeasonPhases', () => {
  beforeEach(() => {
    useSnowpackStore.setState(useSnowpackStore.getInitialState(), true)
  })

  it('gives the defaults, then the stored dates once saved', () => {
    const { result } = renderHook(() => useSeasonPhases('2026-27'))
    expect(result.current).toEqual({ winter_starts: '2026-12-15', spring_starts: '2027-03-21' })
    const first = result.current
    act(() => useSnowpackStore.setState({ notes: [makeNote()] }))
    expect(result.current).toBe(first) // unrelated changes keep the same object
    act(() => useSnowpackStore.setState({ seasons: [makeSeason()] }))
    expect(result.current).toEqual({ winter_starts: '2026-12-01', spring_starts: '2027-04-01' })
  })
})
