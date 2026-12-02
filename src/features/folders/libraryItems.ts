import type { EntityType, Photo, Route, Track, Waypoint } from '../../types'
import type { LayerKey } from '../../store/ui'
import { resolveWaypointStyle, type WaypointIcon } from '../../icons/waypointIcons'

// One row of the Layers tree: any entity type, with what its marker needs.

export type ItemMarker =
  | { kind: 'route'; color: string }
  | { kind: 'track'; color: string }
  | { kind: 'waypoint'; icon: WaypointIcon; color: string }
  | { kind: 'photo' }

export interface LibraryItem {
  type: EntityType
  id: string
  name: string
  folder_id: string | null
  hidden: boolean
  tags: string[]
  marker: ItemMarker
}

export const LAYER_OF: Record<EntityType, LayerKey> = {
  route: 'routes',
  track: 'tracks',
  waypoint: 'waypoints',
  photo: 'photos',
}

const TYPE_ORDER: Record<EntityType, number> = { route: 0, track: 1, waypoint: 2, photo: 3 }

const byTypeThenName = (a: LibraryItem, b: LibraryItem) =>
  TYPE_ORDER[a.type] - TYPE_ORDER[b.type] ||
  a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) ||
  a.id.localeCompare(b.id)

export function libraryItems(
  routes: readonly Route[],
  tracks: readonly Track[],
  waypoints: readonly Waypoint[],
  photos: readonly Photo[],
): LibraryItem[] {
  const base = (type: EntityType, e: Route | Track | Waypoint | Photo) => ({
    type, id: e.id, name: e.name, folder_id: e.folder_id, hidden: e.hidden, tags: e.tags,
  })
  return [
    ...routes.map((r) => ({ ...base('route', r), marker: { kind: 'route', color: r.color } as const })),
    ...tracks.map((t) => ({ ...base('track', t), marker: { kind: 'track', color: t.color } as const })),
    ...waypoints.map((w) => ({ ...base('waypoint', w), marker: { kind: 'waypoint', ...resolveWaypointStyle(w) } as const })),
    ...photos.map((p) => ({ ...base('photo', p), marker: { kind: 'photo' } as const })),
  ].sort(byTypeThenName)
}

/** Items keyed by folder id (null = Unfiled), each list in tree order. */
export function groupByFolder(items: readonly LibraryItem[]): Map<string | null, LibraryItem[]> {
  const groups = new Map<string | null, LibraryItem[]>()
  for (const item of items) {
    const list = groups.get(item.folder_id)
    if (list) list.push(item)
    else groups.set(item.folder_id, [item])
  }
  return groups
}

export type Bounds = [[number, number], [number, number]]

/** Bounding box of every route, track, waypoint and photo in the folder (null = Unfiled), or null when it's empty. */
export function folderBounds(
  folderId: string | null,
  routes: readonly Route[],
  tracks: readonly Track[],
  waypoints: readonly Waypoint[],
  photos: readonly Photo[],
): Bounds | null {
  let minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity
  const add = (lng: number, lat: number) => {
    if (lng < minLng) minLng = lng
    if (lng > maxLng) maxLng = lng
    if (lat < minLat) minLat = lat
    if (lat > maxLat) maxLat = lat
  }
  for (const line of [...routes, ...tracks]) {
    if (line.folder_id === folderId) for (const [lng, lat] of line.geojson.coordinates) add(lng, lat)
  }
  for (const point of [...waypoints, ...photos]) {
    if (point.folder_id === folderId) add(point.lng, point.lat)
  }
  return minLng === Infinity ? null : [[minLng, minLat], [maxLng, maxLat]]
}
