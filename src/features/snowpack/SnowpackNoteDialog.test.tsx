import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { InMemoryStorageProvider } from '../../storage/memory'
import { clearStorage, setStorage } from '../../storage/provider'
import { useSnowpackStore } from '../../store/snowpack'
import { makeNote } from './snowpackNote.fixture'
import { SnowpackNoteDialog } from './SnowpackNoteDialog'

let storage: InMemoryStorageProvider

beforeEach(async () => {
  storage = new InMemoryStorageProvider()
  await storage.init()
  setStorage(storage)
  useSnowpackStore.setState(useSnowpackStore.getInitialState(), true)
})

afterEach(() => {
  clearStorage()
})

const state = () => useSnowpackStore.getState()

function openCreate(date = '2027-01-05') {
  act(() => state().openEditor({ mode: 'create', date }))
}

const notesBox = () => screen.getByRole('textbox', { name: 'Notes' })
const save = () => screen.getByRole('button', { name: 'Save' })

describe('SnowpackNoteDialog', () => {
  it('renders nothing until opened', () => {
    render(<SnowpackNoteDialog />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('opens on the given date with the notes focused, and saves a note with only notes', async () => {
    render(<SnowpackNoteDialog />)
    openCreate()
    expect(screen.getByRole('dialog', { name: 'New note' })).toBeInTheDocument()
    expect(screen.getByLabelText('Date')).toHaveValue('2027-01-05')
    expect(notesBox()).toHaveFocus()
    expect(save()).toBeDisabled()

    fireEvent.change(notesBox(), { target: { value: 'Quiet day, 2 cm of graupel.' } })
    expect(save()).toBeEnabled()
    fireEvent.click(save())

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const [stored] = await storage.getSnowpackNotes()
    expect(stored).toMatchObject({
      date: '2027-01-05',
      notes: 'Quiet day, 2 cm of graupel.',
      new_snow_cm: null,
      wind_speed: null,
      problems: [],
      red_flags: [],
    })
    expect(state().editor).toBeNull()
  })

  it('saves a full note', async () => {
    render(<SnowpackNoteDialog />)
    openCreate()
    fireEvent.change(notesBox(), { target: { value: 'Storm slab on lee slopes.' } })
    fireEvent.change(screen.getByLabelText('New snow'), { target: { value: '18' } })
    fireEvent.change(screen.getByLabelText('Low'), { target: { value: '-9' } })
    fireEvent.change(screen.getByLabelText('High'), { target: { value: '-3' } })

    const speed = screen.getByRole('group', { name: 'Wind speed' })
    fireEvent.click(within(speed).getByRole('button', { name: 'Strong' }))
    const direction = screen.getByRole('group', { name: 'Wind direction (from)' })
    fireEvent.click(within(direction).getByRole('button', { name: 'SW' }))

    fireEvent.click(screen.getByRole('button', { name: 'Shooting cracks' }))
    fireEvent.click(screen.getByRole('button', { name: 'Whumpfing' }))

    fireEvent.click(screen.getByRole('button', { name: '+ Add problem' }))
    fireEvent.click(screen.getByRole('button', { name: 'Wind slab' }))
    const where = screen.getByRole('group', { name: 'Wind slab location' })
    fireEvent.click(within(where).getByRole('button', { name: 'North' }))
    fireEvent.click(within(where).getByRole('button', { name: 'Northeast' }))
    fireEvent.click(within(where).getByRole('button', { name: 'Alpine' }))

    fireEvent.click(save())
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const [stored] = await storage.getSnowpackNotes()
    expect(stored).toMatchObject({
      new_snow_cm: 18,
      temp_low_c: -9,
      temp_high_c: -3,
      wind_speed: 'strong',
      wind_direction: 'SW',
      red_flags: ['whumpfing', 'cracking'],
      problems: [{ type: 'wind_slab', aspects: ['N', 'NE'], elevations: ['alp'] }],
    })
  })

  it('saves with Ctrl+Enter', async () => {
    render(<SnowpackNoteDialog />)
    openCreate()
    fireEvent.change(notesBox(), { target: { value: 'Keyboard save.' } })
    fireEvent.keyDown(notesBox(), { key: 'Enter', ctrlKey: true })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(await storage.getSnowpackNotes()).toHaveLength(1)
  })

  it('shows a check failure under its field and keeps the dialog open', async () => {
    render(<SnowpackNoteDialog />)
    openCreate()
    fireEvent.change(notesBox(), { target: { value: 'Warm.' } })
    fireEvent.change(screen.getByLabelText('Low'), { target: { value: '-1' } })
    fireEvent.change(screen.getByLabelText('High'), { target: { value: '-5' } })
    fireEvent.click(save())
    expect(await screen.findByText('The low must not be above the high')).toBeInTheDocument()
    expect(screen.getByLabelText('Low')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(await storage.getSnowpackNotes()).toEqual([])
  })

  it('says so when the save fails', async () => {
    vi.spyOn(storage, 'saveSnowpackNote').mockRejectedValue(new Error('offline'))
    render(<SnowpackNoteDialog />)
    openCreate()
    fireEvent.change(notesBox(), { target: { value: 'Will fail.' } })
    fireEvent.click(save())
    expect(await screen.findByText("Couldn't save the note: offline")).toBeInTheDocument()
    expect(save()).toBeEnabled()
  })

  it('disables the wind direction until a speed other than calm is chosen', () => {
    render(<SnowpackNoteDialog />)
    openCreate()
    const north = () => within(screen.getByRole('group', { name: 'Wind direction (from)' })).getByRole('button', { name: 'N' })
    const speed = (name: string) => within(screen.getByRole('group', { name: 'Wind speed' })).getByRole('button', { name })
    expect(north()).toBeDisabled()
    fireEvent.click(speed('Light'))
    expect(north()).toBeEnabled()
    fireEvent.click(north())
    expect(north()).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(speed('Calm'))
    expect(north()).toBeDisabled()
    expect(north()).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(speed('Calm'))
    expect(speed('Calm')).toHaveAttribute('aria-pressed', 'false')
  })

  it('offers each problem type once and removes a problem', () => {
    render(<SnowpackNoteDialog />)
    openCreate()
    fireEvent.click(screen.getByRole('button', { name: '+ Add problem' }))
    fireEvent.click(screen.getByRole('button', { name: 'Storm slab' }))
    fireEvent.click(screen.getByRole('button', { name: '+ Add problem' }))
    expect(screen.getByRole('button', { name: 'Storm slab' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: "Don't add a problem" }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove Storm slab' }))
    expect(screen.queryByRole('group', { name: 'Storm slab location' })).toBeNull()
  })

  it('edits an existing note, keeping its id', async () => {
    const note = makeNote({ date: '2027-01-05', notes: 'Original.', new_snow_cm: 5, wind_speed: 'light', wind_direction: 'W' })
    await storage.saveSnowpackNote(note)
    await state().load()
    render(<SnowpackNoteDialog />)
    act(() => state().openEditor({ mode: 'edit', id: note.id }))

    expect(screen.getByRole('dialog', { name: 'Edit note' })).toBeInTheDocument()
    expect(notesBox()).toHaveValue('Original.')
    expect(screen.getByLabelText('New snow')).toHaveValue(5)
    fireEvent.change(notesBox(), { target: { value: 'Edited.' } })
    fireEvent.click(save())

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const [stored] = await storage.getSnowpackNotes()
    expect(stored).toMatchObject({ id: note.id, notes: 'Edited.', new_snow_cm: 5, wind_direction: 'W' })
  })

  it('deletes a note after confirming', async () => {
    const note = makeNote()
    await storage.saveSnowpackNote(note)
    await state().load()
    render(<SnowpackNoteDialog />)
    act(() => state().openEditor({ mode: 'edit', id: note.id }))

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByText('Delete this note?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(await storage.getSnowpackNotes()).toEqual([])
  })

  it('closes at once when nothing changed, and asks first when something did', () => {
    render(<SnowpackNoteDialog />)
    openCreate()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()

    openCreate()
    fireEvent.change(notesBox(), { target: { value: 'Half written' } })
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.getByText('Discard this note?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }))
    expect(notesBox()).toHaveValue('Half written')

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(state().editor).toBeNull()
  })

  it('keeps ESC from reaching listeners behind it', () => {
    const behind = vi.fn()
    window.addEventListener('keydown', behind)
    render(<SnowpackNoteDialog />)
    openCreate()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(behind).not.toHaveBeenCalled()
    window.removeEventListener('keydown', behind)
  })

  it('says so when the note being edited is gone', () => {
    render(<SnowpackNoteDialog />)
    act(() => state().openEditor({ mode: 'edit', id: 'missing' }))
    expect(screen.getByText('That note no longer exists.')).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[1])
    expect(state().editor).toBeNull()
  })
})
