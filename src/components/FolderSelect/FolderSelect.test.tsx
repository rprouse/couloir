import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { FolderSelect } from './FolderSelect'
import { useFoldersStore } from '../../store/folders'
import { InMemoryStorageProvider } from '../../storage/memory'
import { clearStorage, getStorage, setStorage } from '../../storage/provider'
import { buildFolder } from '../../storage/contract'

function Harness({ initial = null as string | null, onChange = (_: string | null) => {} }) {
  const [value, setValue] = useState<string | null>(initial)
  return (
    <>
      <FolderSelect value={value} onChange={(v) => { setValue(v); onChange(v) }} label="Folder" />
      <output data-testid="value">{value ?? 'null'}</output>
    </>
  )
}

describe('FolderSelect', () => {
  beforeEach(async () => {
    const storage = new InMemoryStorageProvider()
    await storage.init()
    setStorage(storage)
    useFoldersStore.setState({
      folders: [buildFolder({ id: 'f1', name: 'Island Lake' }), buildFolder({ id: 'f2', name: 'Lizard', sort_order: 1 })],
    })
  })
  afterEach(() => clearStorage())

  it('offers Unfiled, the folders and New folder…', () => {
    render(<Harness />)
    const options = screen.getAllByRole('option').map((o) => o.textContent)
    expect(options).toEqual(['Unfiled', 'Island Lake', 'Lizard', 'New folder…'])
    expect(screen.getByRole('combobox', { name: 'Folder' })).toHaveValue('')
  })

  it('reports the chosen folder, and null for Unfiled', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Folder' }), 'Lizard')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Folder' }), 'Unfiled')
    expect(onChange.mock.calls).toEqual([['f2'], [null]])
  })

  it('shows a folder that no longer exists as Unfiled', () => {
    render(<Harness initial="gone" />)
    expect(screen.getByRole('combobox', { name: 'Folder' })).toHaveValue('')
  })

  it('creates a folder inline and selects it', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Folder' }), 'New folder…')
    await user.type(screen.getByRole('textbox', { name: 'New folder name' }), 'Corbin{Enter}')
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Folder' })).toBeInTheDocument())
    const created = (await getStorage().getFolders()).find((f) => f.name === 'Corbin')
    expect(created).toBeDefined()
    expect(screen.getByTestId('value')).toHaveTextContent(created!.id)
    expect(screen.getByRole('combobox', { name: 'Folder' })).toHaveValue(created!.id)
  })

  it('cancels New folder… with Escape, keeping the old value', async () => {
    const user = userEvent.setup()
    render(<Harness initial="f1" />)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Folder' }), 'New folder…')
    await user.type(screen.getByRole('textbox', { name: 'New folder name' }), 'Nope{Escape}')
    expect(screen.getByRole('combobox', { name: 'Folder' })).toHaveValue('f1')
    expect(await getStorage().getFolders()).toEqual([])
  })

  it('shows an error when the folder cannot be created', async () => {
    const user = userEvent.setup()
    vi.spyOn(getStorage(), 'saveFolder').mockRejectedValueOnce(new Error('offline'))
    render(<Harness />)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Folder' }), 'New folder…')
    await user.type(screen.getByRole('textbox', { name: 'New folder name' }), 'Corbin{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't create the folder/i)
  })
})
