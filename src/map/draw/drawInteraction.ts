// Pointer and keyboard handling for the route editor (Phase 17), against a
// small map interface so it can be tested with a fake map.
//
//   click / tap on the map      append a control point
//   click / tap a control point select it
//   drag a control point        move it
//   click or drag a midpoint    insert a control point there
//
// Pressing on a handle calls preventDefault() on the MapLibre event, which
// stops that gesture from panning the map. A press that moves less than
// DRAG_THRESHOLD_PX is a click.

import type { DragPreview } from './drawLayerData'

export const DRAG_THRESHOLD_PX = 3
// Half the side of the box searched for a handle under the pointer.
export const HIT_RADIUS_PX = { mouse: 8, touch: 16 } as const

export interface DrawPointerEvent {
  point: { x: number; y: number }
  lngLat: { lng: number; lat: number }
  points?: unknown[]
  originalEvent?: { buttons?: number }
  preventDefault(): void
}

type Handler = (e: DrawPointerEvent) => void
type EventName = 'mousedown' | 'mousemove' | 'mouseup' | 'click' | 'touchstart' | 'touchmove' | 'touchend'

interface HitFeature {
  geometry?: { type: string; coordinates?: unknown }
  properties?: Record<string, unknown> | null
}

export interface DrawMap {
  on(type: EventName, handler: Handler): unknown
  off(type: EventName, handler: Handler): unknown
  queryRenderedFeatures(
    box: [[number, number], [number, number]],
    options: { layers: string[] },
  ): HitFeature[]
  getLayer(id: string): unknown
  getCanvas(): { style: { cursor: string } }
}

export interface DrawActions {
  append(lng: number, lat: number): void
  move(index: number, lng: number, lat: number): void
  insert(segmentIndex: number, lng: number, lat: number): void
  select(index: number | null): void
  preview(drag: DragPreview | null): void
}

interface Hit {
  kind: 'control' | 'midpoint'
  index: number
  lng: number
  lat: number
}

export function hitTest(
  map: DrawMap,
  point: { x: number; y: number },
  layers: { controls: string; midpoints: string },
  radius: number,
): Hit | null {
  const ids = [layers.controls, layers.midpoints].filter((id) => map.getLayer(id))
  if (ids.length === 0) return null
  const features = map.queryRenderedFeatures(
    [[point.x - radius, point.y - radius], [point.x + radius, point.y + radius]],
    { layers: ids },
  )
  const pick = (role: string) => features.find((f) => f.properties?.role === role)
  const f = pick('control') ?? pick('midpoint')
  const index = f?.properties?.index
  const coords = f?.geometry?.coordinates
  if (!f || typeof index !== 'number' || index < 0 || !Array.isArray(coords)) return null
  return {
    kind: f.properties?.role === 'control' ? 'control' : 'midpoint',
    index,
    lng: Number(coords[0]),
    lat: Number(coords[1]),
  }
}

export function bindDrawInteraction(
  map: DrawMap,
  layers: { controls: string; midpoints: string },
  actions: DrawActions,
): () => void {
  const canvas = map.getCanvas()
  const previousCursor = canvas.style.cursor
  canvas.style.cursor = 'crosshair'

  let press: (Hit & { x: number; y: number; touch: boolean }) | null = null
  let dragging = false
  let last: { lng: number; lat: number } | null = null
  // A mouse press on a handle is followed by a map click; that click must
  // not also add a point. (Touch presses on handles are preventDefault-ed,
  // so no click follows them.)
  let swallowClick = false

  const down = (e: DrawPointerEvent, touch: boolean) => {
    if (touch && e.points && e.points.length !== 1) return
    const hit = hitTest(map, e.point, layers, touch ? HIT_RADIUS_PX.touch : HIT_RADIUS_PX.mouse)
    if (!hit) return
    e.preventDefault()
    press = { ...hit, x: e.point.x, y: e.point.y, touch }
    dragging = false
    last = null
  }

  const up = () => {
    const p = press
    if (!p) return
    press = null
    if (!p.touch) swallowClick = true
    if (dragging && last) {
      if (p.kind === 'control') actions.move(p.index, last.lng, last.lat)
      else actions.insert(p.index, last.lng, last.lat)
    } else if (p.kind === 'control') {
      actions.select(p.index)
    } else {
      actions.insert(p.index, p.lng, p.lat)
    }
    dragging = false
    last = null
    actions.preview(null)
  }

  const move = (e: DrawPointerEvent, touch: boolean) => {
    if (!press) {
      if (!touch) {
        const over = hitTest(map, e.point, layers, HIT_RADIUS_PX.mouse)
        canvas.style.cursor = over ? 'move' : 'crosshair'
      }
      return
    }
    // The button was released outside the map: finish the press there.
    if (!touch && e.originalEvent?.buttons === 0) {
      up()
      return
    }
    if (!dragging && Math.hypot(e.point.x - press.x, e.point.y - press.y) < DRAG_THRESHOLD_PX) return
    dragging = true
    last = { lng: e.lngLat.lng, lat: e.lngLat.lat }
    actions.preview({ kind: press.kind, index: press.index, lng: last.lng, lat: last.lat })
  }

  const click = (e: DrawPointerEvent) => {
    if (swallowClick) {
      swallowClick = false
      return
    }
    if (hitTest(map, e.point, layers, HIT_RADIUS_PX.mouse)) return
    actions.append(e.lngLat.lng, e.lngLat.lat)
  }

  const handlers: [EventName, Handler][] = [
    ['mousedown', (e) => down(e, false)],
    ['touchstart', (e) => down(e, true)],
    ['mousemove', (e) => move(e, false)],
    ['touchmove', (e) => move(e, true)],
    ['mouseup', () => up()],
    ['touchend', () => up()],
    ['click', click],
  ]
  for (const [type, h] of handlers) map.on(type, h)

  return () => {
    for (const [type, h] of handlers) map.off(type, h)
    canvas.style.cursor = previousCursor
    actions.preview(null)
  }
}

export interface DrawKeyActions {
  removeSelected(): void
  undo(): void
  redo(): void
}

function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

// Delete/Backspace removes the selected point; Ctrl/Cmd+Z undoes,
// Ctrl/Cmd+Shift+Z and Ctrl+Y redo. Ignored while typing in a field.
export function bindDrawKeys(target: Window, actions: DrawKeyActions): () => void {
  const onKey = (e: KeyboardEvent) => {
    if (isTextEntry(e.target)) return
    const mod = e.ctrlKey || e.metaKey
    const key = e.key.toLowerCase()
    if (!mod && (e.key === 'Delete' || e.key === 'Backspace')) {
      actions.removeSelected()
    } else if (mod && key === 'z') {
      if (e.shiftKey) actions.redo()
      else actions.undo()
    } else if (mod && key === 'y') {
      actions.redo()
    } else {
      return
    }
    e.preventDefault()
  }
  target.addEventListener('keydown', onKey)
  return () => target.removeEventListener('keydown', onKey)
}
