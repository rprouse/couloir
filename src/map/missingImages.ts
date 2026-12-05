import type * as maplibregl from 'maplibre-gl'

// MapLibre asks for images the style names but doesn't have through a single
// resolver per map (setMissingStyleImageResolver, MapLibre 6). Several layers
// draw images on demand, so each adds a handler here; the registry installs one
// resolver that offers the id to every handler. A handler ignores ids that
// aren't its own and adds the image synchronously with map.addImage().

export type MissingImageHandler = (id: string) => void

type ResolverMap = Pick<maplibregl.Map, 'setMissingStyleImageResolver'>

const handlersByMap = new WeakMap<ResolverMap, Set<MissingImageHandler>>()

// Returns the function that removes the handler again (for effect cleanup).
export function addMissingImageHandler(map: ResolverMap, handler: MissingImageHandler): () => void {
  let handlers = handlersByMap.get(map)
  if (!handlers) {
    const set = new Set<MissingImageHandler>()
    handlers = set
    handlersByMap.set(map, set)
    map.setMissingStyleImageResolver((id) => {
      for (const h of set) h(id)
    })
  }
  handlers.add(handler)
  return () => {
    const current = handlersByMap.get(map)
    if (!current) return
    current.delete(handler)
    if (current.size > 0) return
    handlersByMap.delete(map)
    map.setMissingStyleImageResolver(null)
  }
}
