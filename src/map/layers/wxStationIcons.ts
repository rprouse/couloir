import { makeEmptyImageData } from './wpIcons'

// Phase 26: a zoomed-in weather station marker, a grey pill (a round-ended
// rectangle) with a black border and the number in black, drawn on demand per
// label ('wxs:18 cm', 'wxs:-6°C', 'wxs:– cm'). Drawn rather than set as text so it
// needs no basemap glyphs.

const PREFIX = 'wxs:'
// A dash or a whole number of up to three digits, then the unit.
const LABEL = /^(–|-?\d{1,3})( cm|°C)$/

export const WX_ICON_PIXEL_RATIO = 2
/** CSS px. Never narrower than MIN_WIDTH_PX, so even '0' is a pill, not a disc. */
const HEIGHT_PX = 18
const MIN_WIDTH_PX = 28
const PADDING_PX = 6
const BORDER_PX = 1.5
const FONT_PX = 11

// Shared with the zoomed-out circles (WeatherStationsLayer).
export const WX_STATION_FILL = '#c8c8c8'
export const WX_STATION_INK = '#000000'
const FILL = WX_STATION_FILL
const INK = WX_STATION_INK

export function wxStationImageId(label: string): string {
  return `${PREFIX}${label}`
}

export function parseWxStationImageId(id: string): string | null {
  if (!id.startsWith(PREFIX)) return null
  const label = id.slice(PREFIX.length)
  return LABEL.test(label) ? label : null
}

// Falls back to a transparent image of roughly the right size when the
// platform has no 2D canvas (jsdom).
export function buildWxStationIcon(label: string): { data: ImageData; pixelRatio: number } {
  const pixelRatio = WX_ICON_PIXEL_RATIO
  const height = HEIGHT_PX * pixelRatio
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null
  const probe = canvas?.getContext('2d') ?? null
  if (!canvas || !probe) return { data: makeEmptyImageData(height), pixelRatio }

  const font = `700 ${FONT_PX * pixelRatio}px system-ui, -apple-system, 'Segoe UI', sans-serif`
  probe.font = font
  const textWidth = probe.measureText(label).width
  const width = Math.max(MIN_WIDTH_PX * pixelRatio, Math.ceil(textWidth + 2 * PADDING_PX * pixelRatio))
  canvas.width = width
  canvas.height = height
  // Resizing a canvas resets its state, so get a fresh context.
  const ctx = canvas.getContext('2d')
  if (!ctx) return { data: makeEmptyImageData(height), pixelRatio }

  const border = BORDER_PX * pixelRatio
  const radius = height / 2 - border / 2
  ctx.beginPath()
  ctx.moveTo(radius + border / 2, border / 2)
  ctx.arc(width - radius - border / 2, height / 2, radius, -Math.PI / 2, Math.PI / 2)
  ctx.arc(radius + border / 2, height / 2, radius, Math.PI / 2, (3 * Math.PI) / 2)
  ctx.closePath()
  ctx.fillStyle = FILL
  ctx.fill()
  ctx.lineWidth = border
  ctx.strokeStyle = INK
  ctx.stroke()

  ctx.font = font
  ctx.fillStyle = INK
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  // Nudged down a touch: 'middle' sits a little high for digits.
  ctx.fillText(label, width / 2, height / 2 + pixelRatio * 0.5)

  return { data: ctx.getImageData(0, 0, width, height), pixelRatio }
}
