import { terrainSourceUrl } from '../mapConfig'

// Looks up the Maptiler terrain-rgb tile URL template ({z}/{x}/{y}) from
// tiles.json, once per key. A failed lookup is dropped so the next caller
// retries instead of reusing the failure. Shared by the overlay protocols and
// the DEM sampler so the app makes one lookup per key.
export type DemTemplateLookup = (key: string) => Promise<string>

export function createDemTemplateLookup(fetchFn: typeof fetch): DemTemplateLookup {
  const templates = new Map<string, Promise<string>>()
  return (key) => {
    let pending = templates.get(key)
    if (!pending) {
      pending = (async () => {
        const res = await fetchFn(terrainSourceUrl(key))
        if (!res.ok) throw new Error(`Terrain tiles.json returned ${res.status}`)
        const json = (await res.json()) as { tiles?: unknown }
        const tile = Array.isArray(json.tiles) ? json.tiles[0] : undefined
        if (typeof tile !== 'string') throw new Error('Terrain tiles.json has no tile URL')
        return tile
      })()
      pending.catch(() => templates.delete(key))
      templates.set(key, pending)
    }
    return pending
  }
}

export function demTileUrl(template: string, z: number, x: number, y: number): string {
  return template.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))
}
