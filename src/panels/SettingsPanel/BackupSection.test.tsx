import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { act } from 'react'
import { BackupSection } from './BackupSection'
import { usePhotosStore } from '../../store/photos'
import { InMemoryStorageProvider } from '../../storage/memory'
import { setStorage, clearStorage } from '../../storage/provider'
import * as saveTarget from '../../features/backup/saveTarget'
import type { Photo } from '../../types'

describe('BackupSection', () => {
  beforeEach(async () => {
    const storage = new InMemoryStorageProvider()
    await storage.init()
    setStorage(storage)
    act(() => usePhotosStore.setState({ photos: [{ id: 'p1', file_size_bytes: 5_000_000, tags: [] } as unknown as Photo] }))
  })
  afterEach(() => { clearStorage(); vi.restoreAllMocks() })

  it('shows the size estimate before exporting', () => {
    render(<BackupSection />)
    fireEvent.click(screen.getByRole('button', { name: 'Export backup…' }))
    expect(screen.getByText(/Backup will be ~4\.\d MB\. Continue\?/)).toBeInTheDocument()
  })

  it('cancelling the save dialog returns to idle', async () => {
    const open = vi.spyOn(saveTarget, 'openSaveTarget').mockResolvedValue(null)
    render(<BackupSection />)
    fireEvent.click(screen.getByRole('button', { name: 'Export backup…' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Export backup…' })).toBeInTheDocument())
    expect(open).toHaveBeenCalledWith(expect.stringMatching(/^couloir-backup-\d{4}-\d{2}-\d{2}\.zip$/))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('offers no restore: that is a server command', () => {
    render(<BackupSection />)
    expect(screen.queryByRole('button', { name: /restore/i })).not.toBeInTheDocument()
    expect(screen.queryByTestId('restore-input')).not.toBeInTheDocument()
  })
})
