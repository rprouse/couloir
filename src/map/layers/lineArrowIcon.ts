import {
  LINE_ARROW_HALO_COLOR,
  LINE_ARROW_ICON,
  LINE_ARROW_PIXEL_RATIO,
  LINE_ARROW_PX,
  LINE_ARROW_SPACING,
  LINE_ARROWS_MINZOOM,
} from './layerStyles'
import { makeEmptyImageData } from './wpIcons'

// Draws a white arrowhead pointing right (east) in a square image, for the
// route and track direction arrows. A symbol layer with line placement turns
// the image's x-axis along the line, so the arrow points the way the line's
// coordinates run. Register it as SDF (sdf: true) with pixelRatio
// LINE_ARROW_PIXEL_RATIO, so icon-color can tint it with each line's colour.
export function buildLineArrowIcon(): ImageData {
  const px = LINE_ARROW_PX * LINE_ARROW_PIXEL_RATIO
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null
  if (!canvas) return makeEmptyImageData(px)
  canvas.width = px
  canvas.height = px
  const ctx = canvas.getContext('2d')
  if (!ctx) return makeEmptyImageData(px)

  ctx.scale(LINE_ARROW_PIXEL_RATIO, LINE_ARROW_PIXEL_RATIO)
  const size = LINE_ARROW_PX
  // Inset leaves room for the SDF halo around the shape.
  const inset = 3
  ctx.beginPath()
  ctx.moveTo(size - inset, size / 2)
  ctx.lineTo(inset, inset)
  ctx.lineTo(size * 0.35, size / 2)
  ctx.lineTo(inset, size - inset)
  ctx.closePath()
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  return ctx.getImageData(0, 0, px, px)
}

// The symbol layer that draws direction arrows along a line source, tinted
// with each feature's `color`. Shared by the routes and tracks layers.
export function lineArrowLayer(id: string, source: string, visibility: 'visible' | 'none'): Record<string, unknown> {
  return {
    id,
    type: 'symbol',
    source,
    minzoom: LINE_ARROWS_MINZOOM,
    layout: {
      visibility,
      'symbol-placement': 'line',
      'symbol-spacing': LINE_ARROW_SPACING,
      'icon-image': LINE_ARROW_ICON,
      'icon-rotation-alignment': 'map',
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
    paint: {
      'icon-color': ['get', 'color'],
      'icon-halo-color': LINE_ARROW_HALO_COLOR,
      'icon-halo-width': 1,
    },
  }
}

// Adds the arrow image to the map's style if it isn't there yet. A style
// swap drops it, so each layer's install() calls this.
export function ensureLineArrowImage(map: { hasImage: (id: string) => boolean; addImage: (id: string, data: ImageData, opts: { pixelRatio: number; sdf: boolean }) => void }): void {
  if (map.hasImage(LINE_ARROW_ICON)) return
  map.addImage(LINE_ARROW_ICON, buildLineArrowIcon(), { pixelRatio: LINE_ARROW_PIXEL_RATIO, sdf: true })
}
