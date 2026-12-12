import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ToolsPanel } from './ToolsPanel'
import { useMunterStore } from '../../store/munter'
import { useTemperatureStore } from '../../store/temperature'

describe('ToolsPanel', () => {
  beforeEach(() => {
    useMunterStore.setState(useMunterStore.getInitialState())
    useTemperatureStore.setState(useTemperatureStore.getInitialState())
  })

  it('opens the time calculator on manual legs', async () => {
    useMunterStore.setState({ source: { kind: 'route', id: 'r1' } })
    render(<ToolsPanel />)
    await userEvent.setup().click(screen.getByRole('button', { name: /time estimate/i }))
    expect(useMunterStore.getState().open).toBe(true)
    expect(useMunterStore.getState().source).toEqual({ kind: 'manual' })
  })

  it('opens the temperature calculator', async () => {
    render(<ToolsPanel />)
    const button = screen.getByRole('button', { name: /temperature by elevation/i })
    expect(button).toHaveAttribute('aria-pressed', 'false')
    await userEvent.setup().click(button)
    expect(useTemperatureStore.getState().open).toBe(true)
    expect(button).toHaveAttribute('aria-pressed', 'true')
  })
})
