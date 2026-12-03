import { bindDrawInteraction, bindDrawKeys, type DrawActions, type DrawMap, type DrawPointerEvent } from './drawInteraction'

const LAYERS = { controls: 'controls', midpoints: 'midpoints' }

interface Handle { x: number; y: number; role: 'control' | 'midpoint'; index: number }

// Screen x/y map straight to lng/lat so assertions stay readable.
function fakeMap(handles: Handle[] = []) {
  const handlers = new Map<string, Set<(e: DrawPointerEvent) => void>>()
  const canvas = { style: { cursor: '' } }
  const map: DrawMap & { emit: (type: string, x: number, y: number, extra?: Partial<DrawPointerEvent>) => DrawPointerEvent } = {
    on: (type, h) => {
      if (!handlers.has(type)) handlers.set(type, new Set())
      handlers.get(type)!.add(h)
    },
    off: (type, h) => {
      handlers.get(type)?.delete(h)
    },
    getLayer: () => ({}),
    getCanvas: () => canvas,
    queryRenderedFeatures: ([[x0, y0], [x1, y1]]) =>
      handles
        .filter((h) => h.x >= x0 && h.x <= x1 && h.y >= y0 && h.y <= y1)
        .map((h) => ({
          geometry: { type: 'Point', coordinates: [h.x, h.y] },
          properties: { role: h.role, index: h.index },
        })),
    emit: (type, x, y, extra = {}) => {
      const e: DrawPointerEvent = {
        point: { x, y },
        lngLat: { lng: x, lat: y },
        preventDefault: vi.fn(),
        ...extra,
      }
      handlers.get(type)?.forEach((h) => h(e))
      return e
    },
  }
  return { map, canvas, handlers }
}

function actions(): DrawActions & Record<keyof DrawActions, ReturnType<typeof vi.fn>> {
  return { append: vi.fn(), move: vi.fn(), insert: vi.fn(), select: vi.fn(), preview: vi.fn() }
}

// A mouse click: down, up, then the map's click.
function click(map: ReturnType<typeof fakeMap>['map'], x: number, y: number) {
  map.emit('mousedown', x, y)
  map.emit('mouseup', x, y)
  map.emit('click', x, y)
}

describe('bindDrawInteraction', () => {
  it('a click on empty map appends a point', () => {
    const { map } = fakeMap()
    const a = actions()
    bindDrawInteraction(map, LAYERS, a)
    click(map, 100, 50)
    expect(a.append).toHaveBeenCalledWith(100, 50)
  })

  it('a click on a control point selects it instead of adding one', () => {
    const { map } = fakeMap([{ x: 100, y: 100, role: 'control', index: 2 }])
    const a = actions()
    bindDrawInteraction(map, LAYERS, a)
    click(map, 103, 98)
    expect(a.select).toHaveBeenCalledWith(2)
    expect(a.append).not.toHaveBeenCalled()
  })

  it('pressing a handle stops the map panning', () => {
    const { map } = fakeMap([{ x: 10, y: 10, role: 'control', index: 0 }])
    bindDrawInteraction(map, LAYERS, actions())
    expect(map.emit('mousedown', 10, 10).preventDefault).toHaveBeenCalled()
    expect(map.emit('mousedown', 200, 200).preventDefault).not.toHaveBeenCalled()
  })

  it('dragging a control point previews, then moves it on release', () => {
    const { map } = fakeMap([{ x: 10, y: 10, role: 'control', index: 1 }])
    const a = actions()
    bindDrawInteraction(map, LAYERS, a)
    map.emit('mousedown', 10, 10)
    map.emit('mousemove', 30, 40, { originalEvent: { buttons: 1 } })
    expect(a.preview).toHaveBeenLastCalledWith({ kind: 'control', index: 1, lng: 30, lat: 40 })
    map.emit('mousemove', 50, 60, { originalEvent: { buttons: 1 } })
    map.emit('mouseup', 50, 60)
    map.emit('click', 50, 60)
    expect(a.move).toHaveBeenCalledWith(1, 50, 60)
    expect(a.preview).toHaveBeenLastCalledWith(null)
    expect(a.append).not.toHaveBeenCalled()
  })

  it('a small movement is still a click', () => {
    const { map } = fakeMap([{ x: 10, y: 10, role: 'control', index: 0 }])
    const a = actions()
    bindDrawInteraction(map, LAYERS, a)
    map.emit('mousedown', 10, 10)
    map.emit('mousemove', 11, 11, { originalEvent: { buttons: 1 } })
    map.emit('mouseup', 11, 11)
    expect(a.move).not.toHaveBeenCalled()
    expect(a.select).toHaveBeenCalledWith(0)
  })

  it('dragging a midpoint inserts a point where it is dropped', () => {
    const { map } = fakeMap([{ x: 10, y: 10, role: 'midpoint', index: 3 }])
    const a = actions()
    bindDrawInteraction(map, LAYERS, a)
    map.emit('mousedown', 10, 10)
    map.emit('mousemove', 20, 25, { originalEvent: { buttons: 1 } })
    map.emit('mouseup', 20, 25)
    expect(a.insert).toHaveBeenCalledWith(3, 20, 25)
  })

  it('clicking a midpoint inserts a point at the midpoint', () => {
    const { map } = fakeMap([{ x: 10, y: 10, role: 'midpoint', index: 0 }])
    const a = actions()
    bindDrawInteraction(map, LAYERS, a)
    click(map, 12, 12)
    expect(a.insert).toHaveBeenCalledWith(0, 10, 10)
    expect(a.append).not.toHaveBeenCalled()
  })

  it('prefers a control point over a midpoint under the pointer', () => {
    const { map } = fakeMap([
      { x: 10, y: 10, role: 'midpoint', index: 0 },
      { x: 12, y: 12, role: 'control', index: 1 },
    ])
    const a = actions()
    bindDrawInteraction(map, LAYERS, a)
    click(map, 11, 11)
    expect(a.select).toHaveBeenCalledWith(1)
  })

  it('finishes a drag released outside the map on the next move', () => {
    const { map } = fakeMap([{ x: 10, y: 10, role: 'control', index: 0 }])
    const a = actions()
    bindDrawInteraction(map, LAYERS, a)
    map.emit('mousedown', 10, 10)
    map.emit('mousemove', 40, 40, { originalEvent: { buttons: 1 } })
    map.emit('mousemove', 60, 60, { originalEvent: { buttons: 0 } })
    expect(a.move).toHaveBeenCalledWith(0, 40, 40)
  })

  it('drags with one finger; taps on empty map still append', () => {
    const { map } = fakeMap([{ x: 10, y: 10, role: 'control', index: 0 }])
    const a = actions()
    bindDrawInteraction(map, LAYERS, a)
    // Within the larger touch radius.
    const start = map.emit('touchstart', 22, 22, { points: [{}] })
    expect(start.preventDefault).toHaveBeenCalled()
    map.emit('touchmove', 40, 50)
    map.emit('touchend', 40, 50)
    expect(a.move).toHaveBeenCalledWith(0, 40, 50)
    // No click follows a handled touch, so the next tap's click must count.
    map.emit('click', 200, 200)
    expect(a.append).toHaveBeenCalledWith(200, 200)
  })

  it('ignores two-finger touches', () => {
    const { map } = fakeMap([{ x: 10, y: 10, role: 'control', index: 0 }])
    bindDrawInteraction(map, LAYERS, actions())
    expect(map.emit('touchstart', 10, 10, { points: [{}, {}] }).preventDefault).not.toHaveBeenCalled()
  })

  it('sets the cursor and restores it on teardown', () => {
    const { map, canvas, handlers } = fakeMap([{ x: 10, y: 10, role: 'control', index: 0 }])
    canvas.style.cursor = 'grab'
    const unbind = bindDrawInteraction(map, LAYERS, actions())
    expect(canvas.style.cursor).toBe('crosshair')
    map.emit('mousemove', 10, 10)
    expect(canvas.style.cursor).toBe('move')
    map.emit('mousemove', 100, 100)
    expect(canvas.style.cursor).toBe('crosshair')
    unbind()
    expect(canvas.style.cursor).toBe('grab')
    expect([...handlers.values()].every((s) => s.size === 0)).toBe(true)
  })
})

describe('bindDrawKeys', () => {
  const press = (init: KeyboardEventInit, target: EventTarget = window) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }))

  it('maps Delete, Backspace, undo and redo', () => {
    const k = { removeSelected: vi.fn(), undo: vi.fn(), redo: vi.fn() }
    const unbind = bindDrawKeys(window, k)
    press({ key: 'Delete' })
    press({ key: 'Backspace' })
    press({ key: 'z', ctrlKey: true })
    press({ key: 'Z', metaKey: true, shiftKey: true })
    press({ key: 'y', ctrlKey: true })
    expect(k.removeSelected).toHaveBeenCalledTimes(2)
    expect(k.undo).toHaveBeenCalledTimes(1)
    expect(k.redo).toHaveBeenCalledTimes(2)
    unbind()
    press({ key: 'Delete' })
    expect(k.removeSelected).toHaveBeenCalledTimes(2)
  })

  it('leaves keys alone while typing in a field', () => {
    const k = { removeSelected: vi.fn(), undo: vi.fn(), redo: vi.fn() }
    const unbind = bindDrawKeys(window, k)
    const input = document.createElement('input')
    document.body.appendChild(input)
    press({ key: 'Backspace' }, input)
    press({ key: 'z', ctrlKey: true }, input)
    expect(k.removeSelected).not.toHaveBeenCalled()
    expect(k.undo).not.toHaveBeenCalled()
    input.remove()
    unbind()
  })
})
