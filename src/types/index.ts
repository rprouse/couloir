// ============================================================================
// Domain types — canonical shapes for every Couloir entity.
// SQLite schema in src/storage/migrations/1.sql is derived from these types.
// ============================================================================

import type { WaypointIcon } from '../icons/waypointIcons'

export type EntityType = 'route' | 'track' | 'waypoint' | 'photo'

export type ATES = 'simple' | 'challenging' | 'complex' | 'extreme'

export type TechnicalDifficulty = 'easy' | 'moderate' | 'hard' | 'expert'

// Phase 27: what part of a day a route is. Every route has one; 'other' is
// the default and what every route from before Phase 27 reads as.
export type RouteKind = 'access' | 'run' | 'tour' | 'other'

export type WaypointCategory =
  | 'entry_gate'
  | 'cliff_band'
  | 'rollover'
  | 'hazard'
  | 'skin_track'
  | 'cache'
  | 'summit'
  | 'poi'
  | 'other'

// GeoJSON LineString with [lng, lat, elevation_m] tuples. We don't pull in
// @types/geojson because we only need this one shape and the standard type
// allows 2D coordinates which we want to forbid by convention here.
export interface LineStringZ {
  type: 'LineString'
  coordinates: Array<[number, number, number]>
}

// Phase 15: a named group of routes, tracks, waypoints and photos (usually an
// area). One level, no nesting; an item is in at most one folder.
export interface Folder {
  id: string           // uuid
  user_id: string      // 'local' until there are multiple users
  name: string
  visible: boolean     // the folder's map switch
  sort_order: number   // ascending; ties sort by name
  created_at: string
  updated_at: string
}

export interface Tag {
  id: string           // uuid
  name: string
  color: string        // hex '#RRGGBB'
  created_at: string   // ISO 8601
}

export interface Route {
  id: string
  user_id: string
  name: string
  description: string
  geojson: LineStringZ
  source_hash: string
  source_filename: string | null
  color: string
  ates: ATES | null
  technical_difficulty: TechnicalDifficulty | null
  // Phase 27: Access, Run, Tour or Other. Never invalid: validRouteKind()
  // reads anything else as 'other'.
  kind: RouteKind
  distance_m: number
  elevation_gain_m: number
  elevation_loss_m: number
  // Phase 17: indices into geojson.coordinates of the points the user placed
  // when drawing or editing the line (ascending, first 0, last the final
  // point); the line between them was filled in. Null = none recorded, as on
  // every imported route.
  control_indices: number[] | null
  // Phase 15: the folder the item is filed in (null = Unfiled) and its own
  // map switch. `hidden` is view state: StorageProvider.setHidden changes it
  // without touching updated_at.
  folder_id: string | null
  hidden: boolean
  tags: string[]
  created_at: string
  updated_at: string
}

export interface Track {
  id: string
  user_id: string
  name: string
  description: string
  geojson: LineStringZ
  source_hash: string
  source_filename: string | null
  color: string
  distance_m: number
  elevation_gain_m: number
  elevation_loss_m: number
  duration_s: number | null
  moving_time_s: number | null
  recorded_at: string | null
  // Phase 15: the folder the item is filed in (null = Unfiled) and its own
  // map switch. `hidden` is view state: StorageProvider.setHidden changes it
  // without touching updated_at.
  folder_id: string | null
  hidden: boolean
  tags: string[]
  created_at: string
  updated_at: string
}

export interface Waypoint {
  id: string
  user_id: string
  name: string
  description: string
  lat: number
  lng: number
  elevation_m: number | null
  category: WaypointCategory
  color: string | null       // overrides the category colour if set
  icon: WaypointIcon | null  // overrides the category icon if set
  // Phase 15: the folder the item is filed in (null = Unfiled) and its own
  // map switch. `hidden` is view state: StorageProvider.setHidden changes it
  // without touching updated_at.
  folder_id: string | null
  hidden: boolean
  tags: string[]
  created_at: string
  updated_at: string
}

export interface Photo {
  id: string
  user_id: string
  name: string
  description: string

  // Where the photo was taken. Seeded from EXIF GPS when present, otherwise
  // placed by the user; draggable while the photo is being created or edited.
  lat: number
  lng: number
  elevation_m: number | null            // EXIF GPSAltitude, else terrain lookup
  bearing: number | null                // 0-359, compass direction the camera faced

  blob_ref: string                      // 'photos/{id}.jpg'
  width: number
  height: number
  file_size_bytes: number
  taken_at: string | null

  // Phase 15: the folder the item is filed in (null = Unfiled) and its own
  // map switch. `hidden` is view state: StorageProvider.setHidden changes it
  // without touching updated_at.
  folder_id: string | null
  hidden: boolean
  tags: string[]
  created_at: string
  updated_at: string
}

// Fields a photo edit may change. File metadata (blob_ref, dimensions, size)
// is fixed at import.
export type PhotoMetadataPatch = Partial<Pick<
  Photo,
  'name' | 'description' | 'lat' | 'lng' | 'elevation_m' | 'bearing' | 'taken_at' | 'tags' | 'folder_id'
>>

// EXIF fields Couloir reads at import (src/utils/exif.ts). Any of them can be
// absent from a file, so every field is nullable.
export interface PhotoExif {
  lat: number | null
  lng: number | null
  altitude_m: number | null
  bearing: number | null     // GPSImgDirection, normalised to 0-359
  taken_at: string | null    // DateTimeOriginal as ISO 8601
}

// A photo that has been read and re-encoded but not yet saved. Lives in the
// UI store from startPhotoPlacement until the create form saves or cancels.
export interface PendingPhoto {
  blob: Blob            // full-size JPEG, EXIF stripped
  thumb: Blob           // thumbnail JPEG
  preview: string       // object URL of `thumb`; owned and revoked by the UI store
  width: number
  height: number
  filename: string      // original file name, seeds the Name field
  exif: PhotoExif
}

// ============================================================================
// ATES terrain ratings (Phase 12) — imported from Avalanche Canada KMZ files
// (src/utils/atesKml.ts). One AtesArea per downloaded area; its geometry is a
// FeatureCollection with 2D [lng, lat] coordinates (ATES has no elevation).
// ============================================================================

// A zone rating. ATES (above) is the route rating; zones can also be Class 0.
export type AtesClass = 'non_avalanche' | ATES
export const ATES_CLASSES: readonly AtesClass[] = [
  'non_avalanche', 'simple', 'challenging', 'complex', 'extreme',
]
export type LngLat = [number, number]

interface AtesGeoFeature<G, P> {
  type: 'Feature'
  geometry: G
  properties: P
}
export interface AtesPolygon { type: 'Polygon'; coordinates: LngLat[][] }  // outer ring, then holes
export interface AtesLineString { type: 'LineString'; coordinates: LngLat[] }
export interface AtesPoint { type: 'Point'; coordinates: LngLat }

// Points of interest, from the KML's point_of_interest_{type}_styles.
export type AtesPoiType = 'parking' | 'cabin' | 'destination' | 'other'
export const ATES_POI_TYPES: readonly AtesPoiType[] = ['parking', 'cabin', 'destination', 'other']
export const ATES_POI_LABELS: Record<AtesPoiType, string> = {
  parking: 'Parking',
  cabin: 'Hut, cabin or shelter',
  destination: 'Destination',
  other: 'Point of interest',
}

export type AtesFeature =
  | AtesGeoFeature<AtesPolygon, { kind: 'zone'; ates: AtesClass; description: string }>
  | AtesGeoFeature<AtesLineString, { kind: 'ates_line'; ates: AtesClass; name: string }>
  | AtesGeoFeature<AtesPolygon, { kind: 'area' }>
  | AtesGeoFeature<AtesLineString, { kind: 'avalanche_path'; name: string }>
  | AtesGeoFeature<AtesPoint, { kind: 'decision_point'; name: string; description: string }>
  | AtesGeoFeature<AtesLineString, { kind: 'access_route'; name: string; description: string }>
  | AtesGeoFeature<AtesPoint, { kind: 'poi'; poi: AtesPoiType; name: string; description: string }>

export type AtesFeatureKind = AtesFeature['properties']['kind']

export interface AtesFeatureCollection {
  type: 'FeatureCollection'
  features: AtesFeature[]
}

export interface AtesArea {
  id: string
  name: string               // the KML Document name, e.g. 'Tunnel Creek South'
  source_filename: string
  geojson: AtesFeatureCollection
  imported_at: string        // first import; kept when the area is re-imported
  updated_at: string
}

// ============================================================================
// Snowpack journal (Phase 25): dated notes on the snowpack in the home area,
// and each season's fall/winter/spring dates. Constants and helpers live in
// src/features/snowpack/.
// ============================================================================

// Avalanche forecast elevation bands: alpine, treeline, below treeline.
export type ElevationBand = 'alp' | 'tln' | 'btl'

export type WindSpeed = 'calm' | 'light' | 'moderate' | 'strong'

export type CompassPoint = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW'

// Avalanche Canada's problem types.
export type SnowpackProblemType =
  | 'storm_slab'
  | 'wind_slab'
  | 'persistent_slab'
  | 'deep_persistent_slab'
  | 'loose_dry'
  | 'loose_wet'
  | 'wet_slab'
  | 'cornice'

export type RedFlag = 'whumpfing' | 'cracking' | 'recent_avalanches'

export interface SnowpackProblem {
  type: SnowpackProblemType
  aspects: CompassPoint[]        // clockwise from N, no duplicates
  elevations: ElevationBand[]    // alp, tln, btl order
}

export interface SnowpackNote {
  id: string                     // uuid (newId())
  user_id: string                // 'local' until there are multiple users
  date: string                   // local date 'YYYY-MM-DD'
  notes: string                  // never blank
  new_snow_cm: number | null
  temp_low_c: number | null
  temp_high_c: number | null
  wind_speed: WindSpeed | null
  wind_direction: CompassPoint | null
  problems: SnowpackProblem[]    // at most one per type
  red_flags: RedFlag[]           // RED_FLAGS order
  created_at: string
  updated_at: string
}

// A season's phase dates, stored only when changed from the defaults. Keyed by
// (user_id, season), not a UUID: there is one per season.
export interface SnowpackSeason {
  season: string                 // '2026-27' (Aug 1 2026 to Jul 31 2027)
  user_id: string
  winter_starts: string          // 'YYYY-MM-DD'
  spring_starts: string          // 'YYYY-MM-DD'
  created_at: string
  updated_at: string
}

// ============================================================================
// Backup bundle — written as `metadata.json` inside the ZIP archive (Phase 6).
// The Phase 2 storage layer returns this in-memory shape from `exportAll()`.
// ============================================================================

export interface ExportBundle {
  bundle_version: number
  app_version: string
  exported_at: string
  routes: Route[]
  tracks: Track[]
  waypoints: Waypoint[]
  photos: Photo[]
  tags: Tag[]
  entity_tags: EntityTagRow[]
  // Bundle v2 (Phase 12). Absent from v1 bundles, which restore with no areas.
  ates_areas?: AtesArea[]
  // Bundle v3 (Phase 15). Absent from v1/v2 bundles, whose items restore
  // Unfiled and visible.
  folders?: Folder[]
  // Bundle v4 (Phase 25). Absent from v1-v3 bundles, which restore with an
  // empty journal.
  snowpack_notes?: SnowpackNote[]
  snowpack_seasons?: SnowpackSeason[]
}

export interface EntityTagRow {
  entity_type: EntityType
  entity_id: string
  tag_id: string
}

export interface BackupManifest {
  bundle_version: number
  app_version: string
  exported_at: string
  photo_count: number
  total_size_bytes: number
}

// ============================================================================
// Panel / placement state machine drafts.
// EntityDraft is intentionally permissive — Phase 2 only needs a placeholder
// for the create/edit forms that arrive in Phases 3–5.
// ============================================================================

export type EntityDraft =
  | Partial<Omit<Route, 'id' | 'created_at'>>
  | Partial<Omit<Track, 'id' | 'created_at'>>
  | Partial<Omit<Waypoint, 'id' | 'created_at'>>
  | Partial<Omit<Photo, 'id' | 'created_at'>>

// ============================================================================
// Constants
// ============================================================================

export const DEFAULTS = {
  route: { color: '#2A7BE0' },
  track: { color: '#E05C2A' },
} as const

// Phase 27: route kinds, in the order the kind picker lists them, and each
// kind's default colour. Other keeps the route default, so routes from before
// Phase 27 look the same. Choosing a kind sets the route's colour to its kind
// colour; the colour can still be changed afterwards.
export const ROUTE_KINDS: readonly RouteKind[] = ['access', 'run', 'tour', 'other']

export const ROUTE_KIND_LABELS: Record<RouteKind, string> = {
  access: 'Access',
  run:    'Run',
  tour:   'Tour',
  other:  'Other',
}

export const ROUTE_KIND_COLORS: Record<RouteKind, string> = {
  access: '#1892A5',  // teal
  run:    '#EC4899',  // pink
  tour:   '#684CBD',  // violet
  other:  DEFAULTS.route.color,
}

export function validRouteKind(value: unknown): RouteKind {
  return typeof value === 'string' && (ROUTE_KINDS as readonly string[]).includes(value)
    ? (value as RouteKind)
    : 'other'
}

// Default colours offered for new tags, cycled in order.
export const TAG_PALETTE = [
  '#E05C2A', '#2A7BE0', '#22C55E', '#F59E0B',
  '#A78BFA', '#EF4444', '#14B8A6', '#F472B6',
] as const

export const WAYPOINT_CATEGORIES: Record<WaypointCategory, {
  label: string
  color: string
  icon: WaypointIcon
}> = {
  entry_gate:  { label: 'Entry Gate',        color: '#22C55E', icon: 'fence' },
  cliff_band:  { label: 'Cliff Band',        color: '#EF4444', icon: 'landslide' },
  rollover:    { label: 'Rollover',          color: '#F59E0B', icon: 'arrow_downward' },
  hazard:      { label: 'Hazard',            color: '#EF4444', icon: 'warning' },
  skin_track:  { label: 'Skin Track',        color: '#A78BFA', icon: 'route' },
  cache:       { label: 'Cache',             color: '#60A5FA', icon: 'backpack' },
  summit:      { label: 'Summit',            color: '#FBBF24', icon: 'landscape' },
  poi:         { label: 'Point of Interest', color: '#94A3B8', icon: 'star' },
  other:       { label: 'Other',             color: '#94A3B8', icon: 'location_on' },
}

export const ATES_LABELS: Record<ATES, string> = {
  simple:      'Simple (Class 1)',
  challenging: 'Challenging (Class 2)',
  complex:     'Complex (Class 3)',
  extreme:     'Extreme (Class 4)',
}

export const ATES_CLASS_LABELS: Record<AtesClass, string> = {
  non_avalanche: 'Non-avalanche (Class 0)',
  ...ATES_LABELS,
}

export const TECHNICAL_DIFFICULTY_LABELS: Record<TechnicalDifficulty, string> = {
  easy:     'Easy',
  moderate: 'Moderate',
  hard:     'Hard',
  expert:   'Expert',
}

// 0.14 m/s ≈ 0.5 km/h. Tuned for backcountry skinning. See DATA-MODEL.md.
export const MOVING_SPEED_THRESHOLD_M_S = 0.14

// Photo re-encoding (src/utils/image.ts). The full-size cap keeps a 24 MP
// phone photo around 2-3 MB on the server while leaving plenty of zoom detail.
export const PHOTO_MAX_EDGE_PX = 4096
export const PHOTO_THUMB_EDGE_PX = 128
export const PHOTO_JPEG_QUALITY = 0.9

// ============================================================================
// Map types/constants — preserved from Phase 1
// ============================================================================

export type Basemap = 'satellite' | 'hybrid' | 'outdoor' | 'winter'

// Terrain shading computed from the DEM. At most one is shown at a time.
export type TerrainOverlay = 'slope' | 'aspect' | 'freezing'
export const TERRAIN_OVERLAYS: readonly TerrainOverlay[] = ['slope', 'aspect', 'freezing']

export const MAP_DEFAULTS = {
  center: [-115.063, 49.504] as [number, number],  // Fernie, BC
  zoom: 11,
  pitch: 45,
  bearing: 0,
  terrainExaggeration: 1.5,
  // Default basemap lives in the UI store's initial state — see notes in
  // src/store/ui.ts. Don't reintroduce it here.
} as const

// Semantic versioning, bumped with every change (AGENTS.md). Must match
// package.json's version; src/types/version.test.ts checks it.
export const APP_VERSION = '1.11.1'

// Backup ZIP format (src/features/backup). Bump BUNDLE_VERSION only for
// breaking changes to metadata.json; readers reject newer versions.
export const BUNDLE_VERSION = 4   // v2: ates_areas; v3: folders, folder_id, hidden; v4: snowpack_notes, snowpack_seasons
export const BACKUP_MANIFEST_FILE = 'manifest.json'
export const BACKUP_METADATA_FILE = 'metadata.json'
