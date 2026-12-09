import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import type { CompassPoint, ElevationBand } from '../../types'
import { AspectRosePicker } from './AspectRosePicker'

function Harness({ onChange }: { onChange?: (v: { aspects: CompassPoint[]; elevations: ElevationBand[] }) => void }) {
  const [value, setValue] = useState<{ aspects: CompassPoint[]; elevations: ElevationBand[] }>({ aspects: [], elevations: [] })
  return (
    <AspectRosePicker
      label="Wind slab"
      aspects={value.aspects}
      elevations={value.elevations}
      onChange={(next) => {
        setValue(next)
        onChange?.(next)
      }}
    />
  )
}

describe('AspectRosePicker', () => {
  it('toggles an aspect from its wedge, keeping compass order', () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'East' }))
    fireEvent.click(screen.getByRole('button', { name: 'North' }))
    expect(onChange).toHaveBeenLastCalledWith({ aspects: ['N', 'E'], elevations: [] })
    expect(screen.getByRole('button', { name: 'North' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'North' }))
    expect(onChange).toHaveBeenLastCalledWith({ aspects: ['E'], elevations: [] })
    expect(screen.getByRole('button', { name: 'North' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('toggles an aspect from the keyboard', () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    const west = screen.getByRole('button', { name: 'West' })
    fireEvent.keyDown(west, { key: 'Enter' })
    fireEvent.keyDown(west, { key: 'a' })
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenLastCalledWith({ aspects: ['W'], elevations: [] })
  })

  it('toggles elevation bands in band order', () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'Below treeline' }))
    fireEvent.click(screen.getByRole('button', { name: 'Alpine' }))
    expect(onChange).toHaveBeenLastCalledWith({ aspects: [], elevations: ['alp', 'btl'] })
    expect(screen.getByRole('button', { name: 'Alpine' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('selects and clears all aspects', () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    const all = screen.getByRole('button', { name: 'All aspects' })
    fireEvent.click(all)
    expect(onChange).toHaveBeenLastCalledWith({ aspects: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], elevations: [] })
    expect(all).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(all)
    expect(onChange).toHaveBeenLastCalledWith({ aspects: [], elevations: [] })
  })

  it('names the group after the problem', () => {
    render(<Harness />)
    expect(screen.getByRole('group', { name: 'Wind slab location' })).toBeInTheDocument()
  })
})
