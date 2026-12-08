import { cleanup, render } from '@testing-library/react'
import { act } from 'react'
import { __mocks__, Popup } from '../../test/mocks/maplibre-gl'
import { setMap } from '../../hooks/useMap'
import { useUiStore } from '../../store/ui'
import { setDemSampler } from '../dem'
import type { DemSampler } from '../dem/demSampler'
import { LONG_PRESS_MS, MapClickPopup } from './MapClickPopup'
import { ATES_FILL_LAYER_ID, ROUTES_LINE_LAYER_ID } from './layerStyles'

type MockPopup = InstanceType<typeof __mocks__.MockPopup>

const M_PER_DEG_LAT = 111_320

// Terrain rising to the north at 34°, so it faces south.
const planeSampler: DemSampler = {
  sample: async (pts) => pts.map(([, lat]) => 1500 + (lat - 49.5) * M_PER_DEG_LAT * Math.tan((34 * Math.PI) / 180)),
}

const zone = { properties: { kind: 'zone', ates: 'complex', description: 'Steep.', areaName: 'Test Basin' } }
const decision = { properties: { kind: 'decision_point', name: 'Col', description: '', areaName: 'Test Basin' } }

describe('MapClickPopup', () => {
  let map: InstanceType<typeof __mocks__.MockMap>
  beforeEach(() => {
    localStorage.clear()
    vi.mocked(Popup).mockClear()
    useUiStore.setState(useUiStore.getInitialState())
    useUiStore.getState().setAtesEnabled(true)
    setDemSampler(planeSampler)
    map = new __mocks__.MockMap()
    map.getLayer.mockReturnValue({} as never)
    act(() => setMap(map as never))
  })
  afterEach(async () => {
    // Unmount here so the readout root's deferred unmount runs inside act.
    await act(async () => {
      cleanup()
      await new Promise<void>((resolve) => setTimeout(resolve, 0))
    })
    act(() => setMap(null))
    setDemSampler(null)
  })

  const click = (lngLat = { lng: -116, lat: 49.5 }) => act(() => map.emit('click', { point: { x: 1, y: 2 }, lngLat }))
  const popupAt = (i: number) => vi.mocked(Popup).mock.results[i].value as MockPopup
  // Lets the sampler's promise chain and the deferred root unmount finish.
  const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)))

  function hitsFor(entityHits: unknown[], atesHits: unknown[]) {
    map.queryRenderedFeatures.mockImplementation((_p, opts) =>
      opts?.layers?.includes(ATES_FILL_LAYER_ID) ? atesHits : entityHits,
    )
  }

  describe('terrain readout', () => {
    it('reads the terrain at a tap on empty map', async () => {
      render(<MapClickPopup />)
      click()
      expect(Popup).toHaveBeenCalledTimes(1)
      const popup = popupAt(0)
      expect(popup.setLngLat).toHaveBeenCalledWith({ lng: -116, lat: 49.5 })
      expect(popup.addTo).toHaveBeenCalledWith(map)
      expect(popup.content?.textContent).toContain('Reading terrain…')
      await settle()
      const text = popup.content?.textContent
      expect(text).toContain('1,500 m')
      expect(text).toContain('34°')
      expect(text).toContain('S · 180°')
      expect(text).toContain('49.50000, -116.00000')
    })

    it('says so when there is no elevation data or the read fails', async () => {
      setDemSampler({ sample: async (pts) => pts.map(() => null) })
      render(<MapClickPopup />)
      click()
      await settle()
      expect(popupAt(0).content?.textContent).toContain('No elevation data here.')
      setDemSampler({ sample: () => Promise.reject(new Error('offline')) })
      click()
      await settle()
      expect(popupAt(1).content?.textContent).toContain("Couldn't read the terrain here.")
    })

    it('adds the ATES zone under the point instead of a separate popup', async () => {
      hitsFor([], [zone])
      render(<MapClickPopup />)
      click()
      await settle()
      expect(Popup).toHaveBeenCalledTimes(1)
      const text = popupAt(0).content?.textContent
      expect(text).toContain('Complex (Class 3)')
      expect(text).toContain('Test Basin')
      expect(text).toContain('Steep.')
      expect(text).toContain('34°')
    })

    it('leaves ATES out when the layer is off', async () => {
      hitsFor([], [zone])
      act(() => useUiStore.getState().setAtesEnabled(false))
      render(<MapClickPopup />)
      click()
      await settle()
      expect(popupAt(0).content?.textContent).not.toContain('Test Basin')
      const queried = map.queryRenderedFeatures.mock.calls.flatMap(([, opts]) => opts?.layers ?? [])
      expect(queried).not.toContain(ATES_FILL_LAYER_ID)
    })

    it('aborts the read in flight when a new tap replaces it', async () => {
      const signals: (AbortSignal | undefined)[] = []
      setDemSampler({
        sample: (pts, signal) => {
          signals.push(signal)
          return planeSampler.sample(pts, signal)
        },
      })
      render(<MapClickPopup />)
      click()
      click({ lng: -116.01, lat: 49.51 })
      await settle()
      expect(popupAt(0).remove).toHaveBeenCalled()
      expect(signals[0]?.aborted).toBe(true)
      expect(signals[1]?.aborted).toBe(false)
      expect(popupAt(1).content?.textContent).toContain('49.51000, -116.01000')
    })

    it('stops reading when the popup is closed with its × button', async () => {
      let signal: AbortSignal | undefined
      setDemSampler({ sample: (_pts, s) => ((signal = s), new Promise(() => {})) })
      render(<MapClickPopup />)
      click()
      act(() => popupAt(0).emit('close'))
      await settle()
      expect(signal?.aborted).toBe(true)
    })
  })

  describe('ATES features', () => {
    it('shows a decision point popup rather than the readout', () => {
      hitsFor([], [zone, decision])
      render(<MapClickPopup />)
      click()
      const text = popupAt(0).content?.textContent
      expect(text).toContain('Col')
      expect(text).toContain('Decision point')
      expect(text).not.toContain('Reading terrain')
    })

    it('prefers a point of interest, and names an access route', () => {
      const poi = { properties: { kind: 'poi', poi: 'cabin', name: 'Tunnel Creek Hut', description: '', areaName: 'Test Basin' } }
      const access = { properties: { kind: 'access_route', name: 'Access', description: 'Access', areaName: 'Test Basin' } }
      hitsFor([], [zone, access, poi])
      render(<MapClickPopup />)
      click()
      expect(popupAt(0).content?.textContent).toBe('Tunnel Creek HutHut, cabin or shelter · Test Basin')
      hitsFor([], [zone, access])
      click()
      // The description repeats the name, so it isn't shown twice.
      expect(popupAt(1).content?.textContent).toBe('AccessAccess route · Test Basin')
    })
  })

  it('closes a popup showing ATES data when ATES is switched off', async () => {
    hitsFor([], [decision])
    render(<MapClickPopup />)
    click()
    act(() => useUiStore.getState().setAtesEnabled(false))
    expect(popupAt(0).remove).toHaveBeenCalled()

    // A plain readout stays open.
    act(() => useUiStore.getState().setAtesEnabled(true))
    hitsFor([], [])
    click()
    act(() => useUiStore.getState().setAtesEnabled(false))
    expect(popupAt(1).remove).not.toHaveBeenCalled()
    await settle()
  })

  it('stands aside when a route, track, waypoint or photo was clicked', () => {
    hitsFor([{ properties: { id: 'route-1' } }], [zone])
    render(<MapClickPopup />)
    click()
    expect(Popup).not.toHaveBeenCalled()
    const [, entityQuery] = map.queryRenderedFeatures.mock.calls[0]
    expect(entityQuery?.layers).toContain(ROUTES_LINE_LAYER_ID)
    expect(entityQuery?.layers).not.toContain(ATES_FILL_LAYER_ID)
  })

  it('does nothing while placing a waypoint or photo or drawing a route', () => {
    render(<MapClickPopup />)
    act(() => useUiStore.getState().startWaypointPlacement())
    click()
    act(() => useUiStore.getState().cancelPlacement())
    act(() => useUiStore.setState({ placement: { ...useUiStore.getState().placement, mode: 'route' } }))
    click()
    expect(Popup).not.toHaveBeenCalled()
  })

  it('closes the open popup on the next click and on unmount', async () => {
    const { unmount } = render(<MapClickPopup />)
    click()
    click()
    expect(popupAt(0).remove).toHaveBeenCalled()
    unmount()
    expect(popupAt(1).remove).toHaveBeenCalled()
    expect(map.off).toHaveBeenCalledWith('click', expect.any(Function))
    await settle()
  })

  describe('with a finger', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    const lngLat = { lng: -116, lat: 49.5 }
    const touch = (event: string, point = { x: 1, y: 2 }, fingers = 1) =>
      act(() => map.emit(event, { point, lngLat, originalEvent: { touches: Array.from({ length: fingers }) } }))
    const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))
    // A tap: the finger goes down and up, and the browser follows with a click.
    const tap = () => {
      touch('touchstart')
      touch('touchend')
      click(lngLat)
    }

    it('does not read the terrain on a tap', () => {
      render(<MapClickPopup />)
      tap()
      wait(LONG_PRESS_MS)
      expect(Popup).not.toHaveBeenCalled()
    })

    it('ignores a click the browser marks as touch', () => {
      render(<MapClickPopup />)
      act(() => map.emit('click', { point: { x: 1, y: 2 }, lngLat, originalEvent: { pointerType: 'touch' } }))
      expect(Popup).not.toHaveBeenCalled()
    })

    it('reads the terrain on a long press, and the lifting finger leaves it open', () => {
      render(<MapClickPopup />)
      touch('touchstart')
      wait(LONG_PRESS_MS - 1)
      expect(Popup).not.toHaveBeenCalled()
      wait(1)
      expect(Popup).toHaveBeenCalledTimes(1)
      expect(popupAt(0).content?.textContent).toContain('Reading terrain…')
      touch('touchend')
      click(lngLat)
      expect(popupAt(0).remove).not.toHaveBeenCalled()
    })

    it('opens popups that the click handler alone closes', () => {
      render(<MapClickPopup />)
      touch('touchstart')
      wait(LONG_PRESS_MS)
      expect(vi.mocked(Popup).mock.calls[0][0]).toMatchObject({ closeOnClick: false })
    })

    it('closes the open popup on the next tap', () => {
      render(<MapClickPopup />)
      touch('touchstart')
      wait(LONG_PRESS_MS)
      touch('touchend')
      click(lngLat)
      tap()
      expect(popupAt(0).remove).toHaveBeenCalled()
      expect(Popup).toHaveBeenCalledTimes(1)
    })

    it('cancels the press when the finger pans or a second finger lands', () => {
      render(<MapClickPopup />)
      touch('touchstart')
      touch('touchmove', { x: 1, y: 20 })
      wait(LONG_PRESS_MS)
      touch('touchend')
      touch('touchstart')
      touch('touchstart', { x: 1, y: 2 }, 2)
      wait(LONG_PRESS_MS)
      expect(Popup).not.toHaveBeenCalled()
    })

    it('tolerates a small wobble', () => {
      render(<MapClickPopup />)
      touch('touchstart')
      touch('touchmove', { x: 4, y: 5 })
      wait(LONG_PRESS_MS)
      expect(Popup).toHaveBeenCalledTimes(1)
    })

    it('still opens an ATES feature popup on a tap', () => {
      hitsFor([], [zone, decision])
      render(<MapClickPopup />)
      tap()
      expect(Popup).toHaveBeenCalledTimes(1)
      expect(popupAt(0).content?.textContent).toContain('Decision point')
    })
  })
})
