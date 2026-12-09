import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { InMemoryStorageProvider } from '../../storage/memory'
import { clearStorage, setStorage } from '../../storage/provider'
import { useSnowpackStore } from '../../store/snowpack'
import type { SnowpackNote } from '../../types'
import { makeNote, makeSeason } from './snowpackNote.fixture'
import { SeasonView } from './SeasonView'
import { SnowpackNoteDialog } from './SnowpackNoteDialog'

// recharts' ResponsiveContainer uses ResizeObserver, which jsdom lacks.
window.ResizeObserver = class ResizeObserver {
  observe() { /* no-op */ }
  unobserve() { /* no-op */ }
  disconnect() { /* no-op */ }
}

let storage: InMemoryStorageProvider

async function withNotes(notes: SnowpackNote[]): Promise<void> {
  for (const n of notes) await storage.saveSnowpackNote(n)
  await useSnowpackStore.getState().load()
}

function openView() {
  render(
    <>
      <SeasonView />
      <SnowpackNoteDialog />
    </>,
  )
  act(() => useSnowpackStore.getState().openView())
}

const view = () => screen.getByRole('dialog', { name: /Snowpack journal/ })
const phase = (name: string) => screen.getByRole('region', { name })

beforeEach(async () => {
  // Only the clock: timers stay real so async state updates still flush.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 0, 20, 12))
  storage = new InMemoryStorageProvider()
  await storage.init()
  setStorage(storage)
  useSnowpackStore.setState(useSnowpackStore.getInitialState(), true)
})

afterEach(() => {
  clearStorage()
  vi.useRealTimers()
})

describe('SeasonView', () => {
  it('renders nothing until opened', () => {
    render(<SeasonView />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('opens on the current season and offers to add the first note', async () => {
    await withNotes([])
    openView()
    expect(view()).toHaveAccessibleName('Snowpack journal 2026–27')
    expect(screen.getByText('No notes for 2026–27 yet.')).toBeInTheDocument()
    fireEvent.click(within(view()).getAllByRole('button', { name: 'Add note' })[0])
    expect(useSnowpackStore.getState().editor).toEqual({ mode: 'create' })
  })

  it('sums the season in tiles', async () => {
    await withNotes([
      makeNote({ date: '2026-11-20', new_snow_cm: 10, temp_low_c: -4 }),
      makeNote({ date: '2027-01-05', new_snow_cm: 25, temp_low_c: -18, red_flags: ['cracking'] }),
      makeNote({ date: '2025-12-01', new_snow_cm: 99 }), // another season
    ])
    openView()
    const tiles = screen.getByRole('region', { name: 'Season summary' })
    expect(tiles).toHaveTextContent('Notes2')
    expect(tiles).toHaveTextContent('New snow35 cm')
    expect(tiles).toHaveTextContent('Biggest day25 cmJan 5')
    expect(tiles).toHaveTextContent('Red-flag days1')
    expect(tiles).toHaveTextContent('Coldest low−18°CJan 5')
  })

  it('groups notes by phase with the default dates, in date order', async () => {
    await withNotes([
      makeNote({ date: '2027-01-05', notes: 'Midwinter.', new_snow_cm: 20 }),
      makeNote({ date: '2026-11-20', notes: 'Early season.' }),
      makeNote({ date: '2026-12-15', notes: 'First day of winter.' }),
    ])
    openView()
    expect(within(phase('Fall')).getByText('Early season.')).toBeInTheDocument()
    expect(within(phase('Fall')).getByText(/Aug 1 – Dec 14 · 1 note/)).toBeInTheDocument()
    const winter = within(phase('Winter')).getAllByRole('button', { expanded: false })
    expect(winter.map((b) => b.textContent)).toEqual([
      expect.stringContaining('First day of winter.'),
      expect.stringContaining('Midwinter.'),
    ])
    expect(within(phase('Winter')).getByText(/2 notes · 20 cm new snow/)).toBeInTheDocument()
    expect(within(phase('Spring')).getByText('No notes.')).toBeInTheDocument()
  })

  it('regroups when the season dates change', async () => {
    await withNotes([makeNote({ date: '2026-12-10', notes: 'Early storm.' })])
    openView()
    expect(within(phase('Fall')).getByText('Early storm.')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Season dates…' }))
    const dialog = screen.getByRole('dialog', { name: '2026–27 season dates' })
    fireEvent.change(within(dialog).getByLabelText('Winter starts'), { target: { value: '2026-12-01' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(screen.queryByRole('dialog', { name: '2026–27 season dates' })).toBeNull())
    expect(within(phase('Winter')).getByText('Early storm.')).toBeInTheDocument()
    expect(await storage.getSnowpackSeasons()).toMatchObject([{ season: '2026-27', winter_starts: '2026-12-01' }])
  })

  it('refuses spring before winter in the dates dialog and resets to the defaults', async () => {
    await storage.saveSnowpackSeason(makeSeason())
    await withNotes([])
    openView()
    fireEvent.click(screen.getByRole('button', { name: 'Season dates…' }))
    const dialog = screen.getByRole('dialog', { name: '2026–27 season dates' })
    expect(within(dialog).getByLabelText('Winter starts')).toHaveValue('2026-12-01')

    fireEvent.change(within(dialog).getByLabelText('Spring starts'), { target: { value: '2026-11-01' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await within(dialog).findByText('Spring must start after winter')).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Reset to defaults' }))
    expect(within(dialog).getByLabelText('Winter starts')).toHaveValue('2026-12-15')
    expect(within(dialog).getByLabelText('Spring starts')).toHaveValue('2027-03-21')
  })

  it('moves between seasons with notes', async () => {
    await withNotes([makeNote({ date: '2025-01-10', notes: 'Two seasons ago.' }), makeNote({ date: '2027-01-10', notes: 'This season.' })])
    openView()
    expect(screen.getByRole('button', { name: 'No later season' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Previous season, 2024–25' }))
    expect(view()).toHaveAccessibleName('Snowpack journal 2024–25')
    expect(screen.getByText('Two seasons ago.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'No earlier season' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Next season, 2026–27' }))
    expect(screen.getByText('This season.')).toBeInTheDocument()
  })

  it('starts a note in a past season on that season’s last note day', async () => {
    await withNotes([makeNote({ date: '2025-02-03' })])
    openView()
    fireEvent.click(screen.getByRole('button', { name: 'Previous season, 2024–25' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }))
    expect(useSnowpackStore.getState().editor).toEqual({ mode: 'create', date: '2025-02-03' })
  })

  it('expands a note to its full text and problems, and edits it', async () => {
    const note = makeNote({
      date: '2027-01-05',
      notes: 'Line one.\nLine two.',
      problems: [{ type: 'wind_slab', aspects: ['N', 'NE', 'E'], elevations: ['alp'] }],
    })
    await withNotes([note])
    openView()
    const row = within(phase('Winter')).getByRole('button', { expanded: false })
    expect(row).toHaveTextContent('Tue, Jan 5')
    expect(row).toHaveTextContent('Wind slab (N–E, alp)')
    fireEvent.click(row)
    expect(row).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('img', { name: 'Location: Alpine · N NE E' })).toBeInTheDocument()
    expect(screen.getByText(/Line one\.\s+Line two\./)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect(screen.getByRole('dialog', { name: 'Edit note' })).toBeInTheDocument()
  })

  it('deletes a note after confirming', async () => {
    const note = makeNote({ date: '2027-01-05', notes: 'Gone soon.' })
    await withNotes([note])
    openView()
    fireEvent.click(within(phase('Winter')).getByRole('button', { expanded: false }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByText('Delete this note?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByText('Gone soon.')).toBeNull())
    expect(await storage.getSnowpackNotes()).toEqual([])
  })

  it('shows a new note from the dialog in its phase', async () => {
    await withNotes([])
    openView()
    fireEvent.click(screen.getAllByRole('button', { name: 'Add note' })[0])
    fireEvent.change(screen.getByRole('textbox', { name: 'Notes' }), { target: { value: 'Fresh entry.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await within(phase('Winter')).findByText('Fresh entry.')).toBeInTheDocument()
  })

  it('closes on ESC and ✕, but ESC in the note dialog closes only the dialog', async () => {
    await withNotes([])
    openView()
    fireEvent.click(screen.getAllByRole('button', { name: 'Add note' })[0])
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'New note' })).toBeNull()
    expect(view()).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()

    act(() => useSnowpackStore.getState().openView())
    fireEvent.click(screen.getByRole('button', { name: 'Close snowpack journal' }))
    expect(useSnowpackStore.getState().viewOpen).toBe(false)
  })

  it('ESC in the dates dialog closes only that dialog', async () => {
    await withNotes([])
    openView()
    fireEvent.click(screen.getByRole('button', { name: 'Season dates…' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: '2026–27 season dates' })).toBeNull()
    expect(view()).toBeInTheDocument()
  })

  it('says so while the first load is running', () => {
    useSnowpackStore.setState({ loading: true, loaded: false })
    openView()
    expect(screen.getByText('Loading notes…')).toBeInTheDocument()
  })
})
