import type { LineStringZ } from '../types'
import type { DemSampler } from '../map/dem/demSampler'
import { setDemSampler } from '../map/dem'
import { useSlopeProfileStore } from './slopeProfile'

const line: LineStringZ = { type: 'LineString', coordinates: [[-116, 49.5, 1000], [-115.9995, 49.5, 1000]] }
const flat: DemSampler = { sample: async (pts) => pts.map(() => 1000) }

afterEach(() => {
  useSlopeProfileStore.getState().clear()
  setDemSampler(null)
  localStorage.clear()
})

describe('useSlopeProfileStore', () => {
  it('loads samples for a line', async () => {
    setDemSampler(flat)
    await useSlopeProfileStore.getState().load('r1', line)
    const s = useSlopeProfileStore.getState()
    expect(s.status).toBe('ready')
    expect(s.entityId).toBe('r1')
    expect(s.samples.length).toBeGreaterThan(1)
    expect(s.samples[0].slopeDeg).toBe(0)
  })

  it('does not sample the same line twice', async () => {
    const sample = vi.fn(flat.sample)
    setDemSampler({ sample })
    await useSlopeProfileStore.getState().load('r1', line)
    await useSlopeProfileStore.getState().load('r1', line)
    expect(sample).toHaveBeenCalledTimes(1)
  })

  it('reports a sampler failure', async () => {
    setDemSampler({ sample: async () => { throw new Error('No Maptiler key set') } })
    await useSlopeProfileStore.getState().load('r1', line)
    expect(useSlopeProfileStore.getState()).toMatchObject({ status: 'error', error: 'No Maptiler key set' })
  })

  it('keeps only the latest line when loads overlap', async () => {
    let release: () => void = () => {}
    const slow: DemSampler = {
      sample: (pts, signal) =>
        new Promise((resolve, reject) => {
          signal?.addEventListener('abort', () => {
            const err = new Error('aborted')
            err.name = 'AbortError'
            reject(err)
          })
          release = () => resolve(pts.map(() => 1000))
        }),
    }
    setDemSampler(slow)
    const first = useSlopeProfileStore.getState().load('r1', line)
    setDemSampler(flat)
    await useSlopeProfileStore.getState().load('r2', line)
    release()
    await first
    expect(useSlopeProfileStore.getState()).toMatchObject({ entityId: 'r2', status: 'ready' })
  })

  it('clears back to idle', async () => {
    setDemSampler(flat)
    await useSlopeProfileStore.getState().load('r1', line)
    useSlopeProfileStore.getState().clear()
    expect(useSlopeProfileStore.getState()).toMatchObject({ entityId: null, status: 'idle', samples: [] })
  })

  it('persists the colour-line switch', () => {
    useSlopeProfileStore.getState().setColorLine(true)
    expect(useSlopeProfileStore.getState().colorLine).toBe(true)
    expect(localStorage.getItem('couloir_slope_color_line')).toBe('true')
    useSlopeProfileStore.getState().setColorLine(false)
  })
})
