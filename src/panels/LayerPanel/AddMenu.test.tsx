import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AddMenu } from './AddMenu'
import { useUiStore } from '../../store/ui'

const stubPrompt = async () => ({ choice: 'skip' as const, applyToAll: false })

const trigger = () => screen.getByRole('button', { name: 'Add to library' })

describe('AddMenu', () => {
  beforeEach(() => {
    useUiStore.setState(useUiStore.getInitialState())
  })

  it('starts closed, with the actions hidden', () => {
    render(<AddMenu promptDuplicate={stubPrompt} />)
    expect(trigger()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('button', { name: /import gpx/i })).toBeNull()
  })

  it('opens to Import GPX, Add Waypoint, Add Photo and the folder', async () => {
    const user = userEvent.setup()
    render(<AddMenu promptDuplicate={stubPrompt} />)
    await user.click(trigger())
    expect(trigger()).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: /import gpx/i })).toHaveFocus()
    expect(screen.getByRole('button', { name: /add waypoint/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /add photo/i })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'New items go to' })).toBeInTheDocument()
  })

  it('closes on Escape and returns focus to the button', async () => {
    const user = userEvent.setup()
    render(<AddMenu promptDuplicate={stubPrompt} />)
    await user.click(trigger())
    await user.keyboard('{Escape}')
    expect(trigger()).toHaveAttribute('aria-expanded', 'false')
    expect(trigger()).toHaveFocus()
  })

  it('closes on a press outside it', async () => {
    const user = userEvent.setup()
    render(
      <>
        <AddMenu promptDuplicate={stubPrompt} />
        <p>outside</p>
      </>,
    )
    await user.click(trigger())
    fireEvent.pointerDown(screen.getByText('outside'))
    expect(trigger()).toHaveAttribute('aria-expanded', 'false')
  })

  it('closes and starts waypoint placement when Add Waypoint is chosen', async () => {
    const user = userEvent.setup()
    render(<AddMenu promptDuplicate={stubPrompt} />)
    await user.click(trigger())
    await user.click(screen.getByRole('button', { name: /add waypoint/i }))
    expect(trigger()).toHaveAttribute('aria-expanded', 'false')
    expect(useUiStore.getState().placement.mode).toBe('waypoint')
  })

  it('keeps the photo file input mounted after closing, so a picked file still arrives', async () => {
    const user = userEvent.setup()
    render(<AddMenu promptDuplicate={stubPrompt} />)
    await user.click(trigger())
    await user.click(screen.getByRole('button', { name: /add photo/i }))
    expect(trigger()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByTestId('add-photo-input')).toBeInTheDocument()
  })
})
