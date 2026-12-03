import { decodeTerrainRgb } from '../slope/slopeMath'
import type { TileCodec } from '../slope/overlayProtocol'
import { createDemTemplateLookup, demTileUrl, type DemTemplateLookup } from '../slope/demTemplate'

// Ground elevation at arbitrary points, read straight from the Maptiler
// terrain-rgb tiles (the same tiles as 3D terrain and the slope overlay).
// Unlike queryElevation() on the live map, it works with 3D terrain off and
// for points outside the viewport. Used to fill in drawn route lines; meant to
// serve any feature that needs terrain along a line.

// z12 tiles are ~12 m per pixel at 50° N (512 px tiles), finer than the
// ~30 m DEM itself, and one tile covers ~6 km, so a day's route needs a few.
export const DEM_SAMPLE_ZOOM = 12
const DEFAULT_CACHE_SIZE = 48

export type LngLat = readonly [number, number]

export interface DemSampler {
  // Elevation in metres for each point, or null where there is no DEM tile
  // (204/404: ocean, outside coverage). Rejects on other failures (no key,
  // network, HTTP errors) and with an AbortError when the signal aborts.
  sample(points: readonly LngLat[], signal?: AbortSignal): Promise<(number | null)[]>
}

export interface DemSamplerDeps {
  fetchFn: typeof fetch
  codec: TileCodec
  getKey: () => string | null
  templates?: DemTemplateLookup
  zoom?: number
  cacheSize?: number
}

interface DemGrid {
  elevations: Float32Array
  width: number
  height: number
}

// Fractional Web Mercator tile coordinates of a point at zoom z.
export function tileCoords(lng: number, lat: number, z: number): { tx: number; ty: number } {
  const n = 2 ** z
  const latRad = (Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI) / 180
  const tx = ((lng + 180) / 360) * n
  const ty = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  return { tx, ty }
}

// Bilinear interpolation between pixel centres; (fx, fy) are the point's
// position within the tile as fractions 0..1. Edges clamp to the outer pixels.
export function bilinear(grid: DemGrid, fx: number, fy: number): number {
  const { elevations, width, height } = grid
  const px = Math.max(0, Math.min(width - 1, fx * width - 0.5))
  const py = Math.max(0, Math.min(height - 1, fy * height - 0.5))
  const x0 = Math.floor(px)
  const y0 = Math.floor(py)
  const x1 = Math.min(width - 1, x0 + 1)
  const y1 = Math.min(height - 1, y0 + 1)
  const ax = px - x0
  const ay = py - y0
  const at = (x: number, y: number) => elevations[y * width + x]
  const top = at(x0, y0) * (1 - ax) + at(x1, y0) * ax
  const bottom = at(x0, y1) * (1 - ax) + at(x1, y1) * ax
  return top * (1 - ay) + bottom * ay
}

function abortError(): Error {
  const err = new Error('DEM sampling aborted')
  err.name = 'AbortError'
  return err
}

export function createDemSampler(deps: DemSamplerDeps): DemSampler {
  const { fetchFn, codec, getKey } = deps
  const zoom = deps.zoom ?? DEM_SAMPLE_ZOOM
  const cacheSize = deps.cacheSize ?? DEFAULT_CACHE_SIZE
  const templateFor = deps.templates ?? createDemTemplateLookup(fetchFn)
  // 'z/x/y' → decoded grid (null = no tile there). Map iteration order is
  // insertion order, so re-inserting on use makes the first key the least
  // recently used. In-flight loads are shared; failures are not cached.
  const tiles = new Map<string, Promise<DemGrid | null>>()

  const loadTile = (key: string, x: number, y: number): Promise<DemGrid | null> => {
    const id = `${zoom}/${x}/${y}`
    const cached = tiles.get(id)
    if (cached) {
      tiles.delete(id)
      tiles.set(id, cached)
      return cached
    }
    const pending = (async (): Promise<DemGrid | null> => {
      const template = await templateFor(key)
      // Not given the caller's signal: other callers may share this load.
      const res = await fetchFn(demTileUrl(template, zoom, x, y))
      if (res.status === 204 || res.status === 404) return null
      if (!res.ok) throw new Error(`Terrain tile returned ${res.status}`)
      const { rgba, width, height } = await codec.decode(await res.blob())
      return { elevations: decodeTerrainRgb(rgba, width, height), width, height }
    })()
    pending.catch(() => tiles.delete(id))
    tiles.set(id, pending)
    while (tiles.size > cacheSize) {
      const oldest = tiles.keys().next().value
      if (oldest === undefined) break
      tiles.delete(oldest)
    }
    return pending
  }

  return {
    async sample(points, signal) {
      if (signal?.aborted) throw abortError()
      if (points.length === 0) return []
      const key = getKey()
      if (!key) throw new Error('No Maptiler key set')

      // Group points by tile so each tile is requested once per call.
      const byTile = new Map<string, { x: number; y: number; indices: number[] }>()
      const fractions: { fx: number; fy: number }[] = new Array(points.length)
      const max = 2 ** zoom - 1
      points.forEach(([lng, lat], i) => {
        const { tx, ty } = tileCoords(lng, lat, zoom)
        const x = Math.max(0, Math.min(max, Math.floor(tx)))
        const y = Math.max(0, Math.min(max, Math.floor(ty)))
        fractions[i] = { fx: tx - x, fy: ty - y }
        const id = `${x}/${y}`
        let group = byTile.get(id)
        if (!group) {
          group = { x, y, indices: [] }
          byTile.set(id, group)
        }
        group.indices.push(i)
      })

      const out: (number | null)[] = new Array(points.length).fill(null)
      const loads = [...byTile.values()].map(async ({ x, y, indices }) => {
        const grid = await loadTile(key, x, y)
        if (!grid) return
        for (const i of indices) out[i] = bilinear(grid, fractions[i].fx, fractions[i].fy)
      })
      const settled = Promise.all(loads)
      if (!signal) {
        await settled
        return out
      }
      await new Promise<void>((resolve, reject) => {
        const onAbort = () => reject(abortError())
        signal.addEventListener('abort', onAbort, { once: true })
        settled.then(
          () => {
            signal.removeEventListener('abort', onAbort)
            resolve()
          },
          (err: unknown) => {
            signal.removeEventListener('abort', onAbort)
            reject(err)
          },
        )
      })
      return out
    },
  }
}
