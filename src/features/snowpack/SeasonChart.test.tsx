import { fireEvent, render, screen, within } from '@testing-library/react'
import { makeNote } from './snowpackNote.fixture'
import { defaultSeason } from './season'
import { SeasonChart } from './SeasonChart'

// recharts' ResponsiveContainer uses ResizeObserver, which jsdom lacks.
window.ResizeObserver = class ResizeObserver {
  observe() { /* no-op */ }
  unobserve() { /* no-op */ }
  disconnect() { /* no-op */ }
}

const phases = defaultSeason('2026-27')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 0, 20, 12))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('SeasonChart', () => {
  it('draws both charts when there are readings, and says so when there are none', () => {
    const { unmount } = render(
      <SeasonChart
        notes={[makeNote({ date: '2027-01-05', new_snow_cm: 10, temp_low_c: -5, temp_high_c: -1 })]}
        season="2026-27"
        phases={phases}
        onDayClick={() => {}}
      />,
    )
    expect(screen.getByTestId('snow-chart')).toBeInTheDocument()
    expect(screen.getByTestId('temp-chart')).toBeInTheDocument()
    unmount()

    render(<SeasonChart notes={[makeNote({ date: '2027-01-05' })]} season="2026-27" phases={phases} onDayClick={() => {}} />)
    expect(screen.getByText('No new snow recorded.')).toBeInTheDocument()
    expect(screen.getByText('No temperatures recorded.')).toBeInTheDocument()
    expect(screen.getByText('No avalanche problems or red flags recorded.')).toBeInTheDocument()
  })

  it('draws a ribbon row per problem type seen, with a bar per span', () => {
    const wind = { type: 'wind_slab' as const, aspects: ['N' as const, 'NE' as const, 'E' as const], elevations: ['alp' as const] }
    const notes = [
      makeNote({ date: '2027-01-01', problems: [wind] }),
      makeNote({ date: '2027-01-04', problems: [wind, { type: 'persistent_slab', aspects: [], elevations: ['tln'] }] }),
      makeNote({ date: '2027-01-15', problems: [wind] }),
    ]
    render(<SeasonChart notes={notes} season="2026-27" phases={phases} onDayClick={() => {}} />)
    const ribbon = screen.getByRole('list', { name: 'Avalanche problems through the season' })
    const rows = within(ribbon).getAllByRole('listitem')
    expect(rows.map((r) => r.firstChild?.textContent)).toEqual(['Wind', 'Persistent'])
    const windBars = within(rows[0]).getAllByRole('button')
    expect(windBars.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Wind slab, Jan 1 – Jan 4. Latest: Wind slab (N–E, alp)',
      'Wind slab, Jan 15. Latest: Wind slab (N–E, alp)',
    ])
  })

  it('shows a span’s details on hover and tap', () => {
    const notes = [makeNote({ date: '2027-01-01', problems: [{ type: 'storm_slab', aspects: [], elevations: ['alp'] }] })]
    render(<SeasonChart notes={notes} season="2026-27" phases={phases} onDayClick={() => {}} />)
    expect(screen.getByText(/Hover or tap a bar/)).toBeInTheDocument()
    const bar = screen.getByRole('button', { name: /Storm slab, Jan 1/ })
    fireEvent.click(bar)
    expect(bar).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Storm slab, Jan 1. Latest: Storm slab (alp)')).toBeInTheDocument()
  })

  it('marks red-flag days in their own row', () => {
    const notes = [
      makeNote({ date: '2027-01-05', red_flags: ['whumpfing', 'cracking'] }),
      makeNote({ date: '2027-01-06' }),
    ]
    render(<SeasonChart notes={notes} season="2026-27" phases={phases} onDayClick={() => {}} />)
    expect(screen.getByText('⚠ Red flags')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Red flags, Jan 5: whumpfing, cracking' })).toBeInTheDocument()
  })
})
