import { useMunterStore } from './munter'

describe('munter store', () => {
  beforeEach(() => {
    localStorage.clear()
    useMunterStore.setState(useMunterStore.getInitialState())
  })

  it('starts closed with an uphill and a downhill manual leg', () => {
    const s = useMunterStore.getState()
    expect(s.open).toBe(false)
    expect(s.manualLegs.map((l) => [l.grade, l.travel])).toEqual([
      ['up', 'ski'],
      ['down', 'ski'],
    ])
  })

  it('opens on a route and resets leg edits', () => {
    useMunterStore.getState().setLegEdit(0, { travel: 'hike' })
    useMunterStore.getState().openLine('route', 'r1')
    const s = useMunterStore.getState()
    expect(s.open).toBe(true)
    expect(s.source).toEqual({ kind: 'route', id: 'r1' })
    expect(s.legEdits).toEqual({})
  })

  it('merges leg edits', () => {
    useMunterStore.getState().setLegEdit(1, { travel: 'hike' })
    useMunterStore.getState().setLegEdit(1, { grade: 'down' })
    expect(useMunterStore.getState().legEdits[1]).toEqual({ travel: 'hike', grade: 'down' })
  })

  it('marks a loaded file as added', () => {
    const file = new File(['<gpx/>'], 'a.gpx')
    const parsed = { kind: 'route' } as never
    useMunterStore.getState().openFile(file, parsed)
    useMunterStore.getState().markFileAdded()
    const source = useMunterStore.getState().source
    expect(source.kind === 'file' && source.added).toBe(true)
  })

  it('persists manual legs, breaks, start time and threshold', () => {
    const s = useMunterStore.getState()
    s.addManualLeg('up')
    const id = useMunterStore.getState().manualLegs[2].id
    s.updateManualLeg(id, { distanceKm: '2.5', travel: 'bush' })
    s.setBreaksMin(45)
    s.setStartTime('06:15')
    s.setThresholdM(50)

    useMunterStore.setState(useMunterStore.getInitialState())
    useMunterStore.getState().hydrateFromStorage()
    const after = useMunterStore.getState()
    expect(after.manualLegs).toHaveLength(3)
    expect(after.manualLegs[2]).toMatchObject({ id, distanceKm: '2.5', travel: 'bush' })
    expect(after.breaksMin).toBe(45)
    expect(after.startTime).toBe('06:15')
    expect(after.thresholdM).toBe(50)
  })

  it('removes a manual leg', () => {
    const [first] = useMunterStore.getState().manualLegs
    useMunterStore.getState().removeManualLeg(first.id)
    expect(useMunterStore.getState().manualLegs.map((l) => l.grade)).toEqual(['down'])
  })

  it('clamps the threshold and clears leg edits when it changes', () => {
    useMunterStore.getState().setLegEdit(0, { travel: 'hike' })
    useMunterStore.getState().setThresholdM(1)
    expect(useMunterStore.getState().thresholdM).toBe(5)
    expect(useMunterStore.getState().legEdits).toEqual({})
    useMunterStore.getState().setThresholdM(10_000)
    expect(useMunterStore.getState().thresholdM).toBe(300)
  })

  it('ignores corrupt stored legs', () => {
    localStorage.setItem('couloir_munter_legs', '{not json')
    localStorage.setItem('couloir_munter_breaks', '30')
    useMunterStore.getState().hydrateFromStorage()
    expect(useMunterStore.getState().manualLegs).toHaveLength(2)
    expect(useMunterStore.getState().breaksMin).toBe(30)
  })
})
