# Couloir - Data Model

## TypeScript Types

These are the canonical types used throughout the application. The SQLite schema below is derived from these types.

```typescript
// src/types/index.ts

export type EntityType = 'route' | 'track' | 'waypoint' | 'photo'

export type ATES = 'simple' | 'challenging' | 'complex' | 'extreme'

export type TechnicalDifficulty = 'easy' | 'moderate' | 'hard' | 'expert'

// Phase 27: what part of a day a route is. 'other' is the default.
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

// Phase 15: a named group of routes, tracks, waypoints and photos, usually an
// area. One level (no nesting); an item is in at most one folder.
export interface Folder {
  id: string           // uuid
  user_id: string      // 'local' until Phase 24 (private libraries); accounts are in auth.db
  name: string
  visible: boolean     // the folder's map switch
  sort_order: number   // storage order only; the app lists folders by name (sortFolders())
  created_at: string
  updated_at: string
}

export interface Tag {
  id: string           // uuid
  name: string
  color: string        // hex color string '#RRGGBB'
  created_at: string   // ISO 8601
}

export interface Route {
  id: string           // uuid
  user_id: string      // 'local' until Phase 24 (private libraries); accounts are in auth.db
  name: string
  description: string
  geojson: GeoJSON.LineString  // parsed from GPX, stored as JSON string in DB
  source_hash: string  // SHA-256 of the imported GPX bytes (for dedup detection)
  source_filename: string | null  // original filename, display only
  color: string        // hex color for map rendering
  ates: ATES | null                      // Avalanche Terrain Exposure Scale
  technical_difficulty: TechnicalDifficulty | null
  kind: RouteKind      // Phase 27: Access, Run, Tour or Other; anything else reads as 'other'
  distance_m: number   // metres, derived from geometry
  elevation_gain_m: number
  elevation_loss_m: number
  control_indices: number[] | null  // Phase 17: indices into geojson.coordinates of the points the user placed (see below); null = none recorded
  folder_id: string | null   // Phase 15: the folder it's filed in; null = Unfiled
  hidden: boolean            // Phase 15: its own map switch (view state; setHidden leaves updated_at alone)
  tags: string[]       // array of tag ids; hydrated from entity_tags by storage layer
  created_at: string   // ISO 8601, set by app via new Date().toISOString()
  updated_at: string   // ISO 8601, set by app on every save
}

export interface Track {
  id: string
  user_id: string
  name: string
  description: string
  geojson: GeoJSON.LineString
  source_hash: string
  source_filename: string | null
  color: string
  distance_m: number
  elevation_gain_m: number
  elevation_loss_m: number
  duration_s: number | null      // total elapsed time: last_ts - first_ts
  moving_time_s: number | null   // sum of inter-point dt where speed >= MOVING_SPEED_THRESHOLD_M_S
  recorded_at: string | null     // ISO 8601, from first GPX timestamp
  folder_id: string | null   // Phase 15: the folder it's filed in; null = Unfiled
  hidden: boolean            // Phase 15: its own map switch (view state; setHidden leaves updated_at alone)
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
  icon: WaypointIcon | null  // Material Symbol name; overrides the category icon if set
  folder_id: string | null   // Phase 15: the folder it's filed in; null = Unfiled
  hidden: boolean            // Phase 15: its own map switch (view state; setHidden leaves updated_at alone)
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

  folder_id: string | null   // Phase 15: the folder it's filed in; null = Unfiled
  hidden: boolean            // Phase 15: its own map switch (view state; setHidden leaves updated_at alone)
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

// ATES terrain ratings (Phase 12), imported from Avalanche Canada KMZ files.
// One AtesArea per downloaded area. Not tagged, not searchable.
export type AtesClass = 'non_avalanche' | ATES   // zones can also be Class 0
export const ATES_CLASS_LABELS: Record<AtesClass, string>   // 'Non-avalanche (Class 0)' + ATES_LABELS

export type LngLat = [number, number]            // 2D: ATES has no elevation

export interface AtesPolygon { type: 'Polygon'; coordinates: LngLat[][] }  // outer ring, then holes
export interface AtesLineString { type: 'LineString'; coordinates: LngLat[] }
export interface AtesPoint { type: 'Point'; coordinates: LngLat }

// Feature<G, P> = { type: 'Feature'; geometry: G; properties: P }
export type AtesFeature =
  | Feature<AtesPolygon, { kind: 'zone'; ates: AtesClass; description: string }>  // description = the ATES class definition
  | Feature<AtesLineString, { kind: 'ates_line'; ates: AtesClass; name: string }>
  | Feature<AtesPolygon, { kind: 'area' }>                                     // the area boundary
  | Feature<AtesLineString, { kind: 'avalanche_path'; name: string }>
  | Feature<AtesPoint, { kind: 'decision_point'; name: string; description: string }>
  | Feature<AtesLineString, { kind: 'access_route'; name: string; description: string }>
  | Feature<AtesPoint, { kind: 'poi'; poi: AtesPoiType; name: string; description: string }>

// From point_of_interest_{type}_styles; unknown types become 'other'.
type AtesPoiType = 'parking' | 'cabin' | 'destination' | 'other'

export interface AtesArea {
  id: string
  name: string               // the KML Document name, e.g. 'Tunnel Creek South'
  source_filename: string
  geojson: { type: 'FeatureCollection'; features: AtesFeature[] }
  imported_at: string        // first import; kept when the area is re-imported
  updated_at: string
}

// Snowpack journal (Phase 25): dated notes on the snowpack in the home area.
// Not entities in the EntityType sense: no tags, folder, hidden flag or map layer.
export type ElevationBand = 'alp' | 'tln' | 'btl'   // shared with the avalanche forecast
export type WindSpeed = 'calm' | 'light' | 'moderate' | 'strong'
export type CompassPoint = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW'
export type SnowpackProblemType =                    // Avalanche Canada's problem types
  | 'storm_slab' | 'wind_slab' | 'persistent_slab' | 'deep_persistent_slab'
  | 'loose_dry' | 'loose_wet' | 'wet_slab' | 'cornice'
export type RedFlag = 'whumpfing' | 'cracking' | 'recent_avalanches'

export interface SnowpackProblem {
  type: SnowpackProblemType
  aspects: CompassPoint[]        // clockwise from N, no duplicates
  elevations: ElevationBand[]    // alp, tln, btl order
}

export interface SnowpackNote {
  id: string                     // uuid (newId())
  user_id: string                // 'local' until Phase 24
  date: string                   // local date 'YYYY-MM-DD'; several notes may share one
  notes: string                  // trimmed, never blank
  new_snow_cm: number | null     // 0..NEW_SNOW_MAX_CM
  temp_low_c: number | null      // TEMP_MIN_C..TEMP_MAX_C, low <= high
  temp_high_c: number | null
  wind_speed: WindSpeed | null
  wind_direction: CompassPoint | null   // always null when calm
  problems: SnowpackProblem[]    // at most one per type, in the order added
  red_flags: RedFlag[]           // RED_FLAGS order
  created_at: string
  updated_at: string
}

// A season's phase dates, stored only when changed from the defaults.
export interface SnowpackSeason {
  season: string                 // '2026-27' (Aug 1 2026 to Jul 31 2027)
  user_id: string
  winter_starts: string          // 'YYYY-MM-DD', inside the season
  spring_starts: string          // 'YYYY-MM-DD', after winter_starts
  created_at: string
  updated_at: string
}

// Backup bundle — written as `metadata.json` inside the ZIP archive
export interface ExportBundle {
  bundle_version: number     // BUNDLE_VERSION (4); increment for breaking format changes
  app_version: string        // for diagnostics
  exported_at: string        // ISO 8601
  routes: Route[]
  tracks: Track[]
  waypoints: Waypoint[]
  photos: Photo[]            // metadata only; blobs live alongside in `photos/{id}.jpg`
  tags: Tag[]
  entity_tags: EntityTagRow[] // serialised junction rows
  ates_areas?: AtesArea[]    // bundle v2; absent from v1 bundles, which restore with no areas
  folders?: Folder[]         // bundle v3; absent from v1/v2 bundles, whose items restore Unfiled and visible
  snowpack_notes?: SnowpackNote[]      // bundle v4; absent from v1–v3 bundles, which restore with no notes
  snowpack_seasons?: SnowpackSeason[]  // bundle v4
}

export interface EntityTagRow {
  entity_type: EntityType
  entity_id: string
  tag_id: string
}

// Manifest — written as `manifest.json` at the root of the ZIP archive
export interface BackupManifest {
  bundle_version: number
  app_version: string
  exported_at: string
  photo_count: number
  total_size_bytes: number
}
```

---

## SQLite Schema

```sql
-- src/storage/migrations/1.sql
-- Keep types portable (plain TEXT/REAL/INTEGER) so moving to another
-- SQL engine later stays cheap.

-- Note: PRAGMAs are intentionally NOT in this migration.
-- `PRAGMA foreign_keys = ON` is connection-scoped, so we run it from
-- NodeSqlBackend.init() (server/nodeBackend.ts) on every open, along with
-- journal_mode = WAL and busy_timeout, rather than once during migration.

CREATE TABLE schema_version (
  version     INTEGER PRIMARY KEY,
  applied_at  TEXT NOT NULL
);

CREATE TABLE tags (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  color       TEXT NOT NULL DEFAULT '#888888',
  created_at  TEXT NOT NULL          -- set by app, ISO 8601
);

CREATE TABLE routes (
  id                    TEXT PRIMARY KEY,
  user_id               TEXT NOT NULL DEFAULT 'local',
  name                  TEXT NOT NULL,
  description           TEXT NOT NULL DEFAULT '',
  geojson               TEXT NOT NULL,        -- JSON string of GeoJSON LineString
  source_hash           TEXT NOT NULL,        -- SHA-256 of imported GPX bytes
  source_filename       TEXT,
  color                 TEXT NOT NULL DEFAULT '#E05C2A',
  ates                  TEXT,                 -- simple | challenging | complex | extreme
  technical_difficulty  TEXT,                 -- easy | moderate | hard | expert
  distance_m            REAL NOT NULL DEFAULT 0,
  elevation_gain_m      REAL NOT NULL DEFAULT 0,
  elevation_loss_m      REAL NOT NULL DEFAULT 0,
  created_at            TEXT NOT NULL,
  updated_at            TEXT NOT NULL
);

CREATE TABLE tracks (
  id                TEXT PRIMARY KEY,
  user_id           TEXT NOT NULL DEFAULT 'local',
  name              TEXT NOT NULL,
  description       TEXT NOT NULL DEFAULT '',
  geojson           TEXT NOT NULL,
  source_hash       TEXT NOT NULL,
  source_filename   TEXT,
  color             TEXT NOT NULL DEFAULT '#2A7BE0',
  distance_m        REAL NOT NULL DEFAULT 0,
  elevation_gain_m  REAL NOT NULL DEFAULT 0,
  elevation_loss_m  REAL NOT NULL DEFAULT 0,
  duration_s        REAL,                     -- nullable: GPX may have no timestamps
  moving_time_s     REAL,                     -- nullable: same condition
  recorded_at       TEXT,
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL
);

CREATE TABLE waypoints (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL DEFAULT 'local',
  name          TEXT NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  lat           REAL NOT NULL,
  lng           REAL NOT NULL,
  elevation_m   REAL,
  category      TEXT NOT NULL DEFAULT 'poi',
  color         TEXT,
  icon          TEXT,                        -- added by migration 3
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE photos (
  id                  TEXT PRIMARY KEY,
  user_id             TEXT NOT NULL DEFAULT 'local',
  name                TEXT NOT NULL,
  description         TEXT NOT NULL DEFAULT '',

  -- Where the photo was taken
  lat                 REAL NOT NULL,
  lng                 REAL NOT NULL,
  elevation_m         REAL,
  bearing             REAL,                   -- 0-359 degrees

  blob_ref            TEXT NOT NULL,          -- path under DATA_DIR, e.g. photos/{id}.jpg
  width               INTEGER NOT NULL,
  height              INTEGER NOT NULL,
  file_size_bytes     INTEGER NOT NULL,
  taken_at            TEXT,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL
);

-- Tags are stored in a single junction table for all four entity types.
-- ON DELETE CASCADE on tag_id removes references automatically when a tag is deleted.
CREATE TABLE entity_tags (
  entity_type  TEXT NOT NULL,                 -- 'route' | 'track' | 'waypoint' | 'photo'
  entity_id    TEXT NOT NULL,
  tag_id       TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (entity_type, entity_id, tag_id)
);
CREATE INDEX idx_entity_tags_tag ON entity_tags(tag_id);

-- src/storage/migrations/4.sql (Phase 12)
-- ATES terrain ratings, one row per imported area. geojson is the
-- AtesArea FeatureCollection. Not tagged.
CREATE TABLE ates_areas (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  source_filename TEXT NOT NULL,
  geojson         TEXT NOT NULL,
  imported_at     TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);

-- src/storage/migrations/5.sql (Phase 15)
-- Folders and per-item map visibility.
CREATE TABLE folders (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL,
  name        TEXT NOT NULL,
  visible     INTEGER NOT NULL DEFAULT 1,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
-- On routes, tracks, waypoints and photos alike:
ALTER TABLE routes ADD COLUMN folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL;
ALTER TABLE routes ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
CREATE INDEX idx_routes_folder ON routes(folder_id);

-- src/storage/migrations/6.sql (Phase 17)
-- Route control points: JSON array of indices into geojson, or NULL.
ALTER TABLE routes ADD COLUMN control_indices TEXT;

-- src/storage/migrations/8.sql (Phase 27)
-- Route kind: access | run | tour | other.
ALTER TABLE routes ADD COLUMN kind TEXT NOT NULL DEFAULT 'other';

-- src/storage/migrations/7.sql (Phase 25)
-- The snowpack journal. Single values have their own columns; problems and
-- red_flags are JSON arrays, read whole with their note.
CREATE TABLE snowpack_notes (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL,
  date           TEXT NOT NULL,                -- local date 'YYYY-MM-DD'
  notes          TEXT NOT NULL,
  new_snow_cm    REAL,
  temp_low_c     REAL,
  temp_high_c    REAL,
  wind_speed     TEXT,                         -- calm | light | moderate | strong
  wind_direction TEXT,                         -- N | NE | ... | NW
  problems       TEXT NOT NULL DEFAULT '[]',   -- JSON SnowpackProblem[]
  red_flags      TEXT NOT NULL DEFAULT '[]',   -- JSON RedFlag[]
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);
CREATE INDEX idx_snowpack_notes_user_date ON snowpack_notes(user_id, date);

-- One row per user and season whose phase dates were changed.
CREATE TABLE snowpack_seasons (
  season         TEXT NOT NULL,                -- '2026-27'
  user_id        TEXT NOT NULL,
  winter_starts  TEXT NOT NULL,
  spring_starts  TEXT NOT NULL,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL,
  PRIMARY KEY (user_id, season)
);
```

**Notes**:

- No `photo_routes` or `photo_tracks` tables. Photos relate to routes and tracks visually, by spatial proximity on the map; there are no explicit links.
- No `idx_waypoints_lat_lng` or `idx_photos_lat_lng` indexes. The current read pattern is "load all rows" and B-tree indexes on independent dimensions don't accelerate spatial queries. Re-introduce an `rtree` virtual table if viewport-based filtering is added later.
- All timestamps are ISO 8601 strings, set by the app via `new Date().toISOString()` at insert and update time. There are no SQL `DEFAULT (datetime('now'))` defaults — a row inserted without explicit timestamps is a bug, not a fallback case.
- `folder_id` is a real foreign key (`ON DELETE SET NULL`), so an item can only point at a folder that exists. `deleteFolder` also clears `folder_id` explicitly before deleting the row, and `importAll` files an item Unfiled when its folder is in neither the bundle nor the database.
- `control_indices` (Phase 17) marks the points the user placed when drawing or editing a route's line; the points between them were filled in. Valid only as a strictly ascending list of integers from `0` to the last coordinate index (`validControlIndices()`, `src/utils/controlIndices.ts`); anything else is stored and read as `NULL`. `NULL` on every imported route, on routes from older backups, and after a duplicate GPX replaces the line. A route drawn in Couloir has `source_hash` `drawn:<uuid>` and `source_filename` `NULL`.
- `kind` (Phase 27) is one of `access`, `run`, `tour` or `other`. `validRouteKind()` (`src/types/index.ts`) turns anything else, or a missing value, into `other`: both providers apply it on write and the SQL provider on read too. Choosing a kind in the panel sets the route's colour to `ROUTE_KIND_COLORS[kind]`; the colour stays editable. Converting a route to a track drops the kind; a track converted to a route is `other`.
- Snowpack notes and seasons (Phase 25) are checked by `parseSnowpackNote()` / `parseSnowpackSeason()` (`src/features/snowpack/validate.ts`) before they're written: by the server's `PUT` routes, the backup reader and the note dialog. A JSON list column that doesn't parse reads back as `[]`. A note stores no season or phase: `seasonOf(date)` and `phaseOf(date, phases)` (`src/features/snowpack/season.ts`) work them out, and `phaseDatesFor()` falls back to the defaults for a season without a row. The `(user_id, date)` index serves Phase 24's per-user listing.
- `hidden` is view state: `setHidden` changes it without touching `updated_at`, so switching items on and off never wins a backup merge or looks like an edit.
- `entity_tags` has a foreign key on `tag_id` (cleaned up automatically when a tag is deleted) but **no foreign key on `entity_id`** — it would have to span four tables. The storage layer is responsible for deleting matching `entity_tags` rows when an entity is deleted: each of `deleteRoute`/`deleteTrack`/`deleteWaypoint`/`deletePhoto` runs `DELETE FROM entity_tags WHERE entity_type = ? AND entity_id = ?` in the same transaction as the entity row delete.

---

## Default Values and Constants

```typescript
// src/types/index.ts (or a constants file)

// Default colors per entity type
export const DEFAULTS = {
  route: { color: '#2A7BE0' },   // sky blue
  track: { color: '#E05C2A' },   // burnt orange
}

// Phase 27: each route kind's colour, set on the route when its kind is chosen.
export const ROUTE_KIND_COLORS: Record<RouteKind, string> = {
  access: '#1892A5',  // teal
  run:    '#EC4899',  // pink
  tour:   '#684CBD',  // violet
  other:  DEFAULTS.route.color,
}

// Default color and icon per waypoint category. A waypoint's own `icon` and
// `color` override these; null means "use the category's".
export const WAYPOINT_CATEGORIES: Record<WaypointCategory, {
  label: string
  color: string
  icon: WaypointIcon   // Material Symbol name from the catalogue in src/icons/waypointIcons.ts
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

// WaypointIcon (src/icons/waypointIcons.ts) is the union of the ~29 curated
// Material Symbol names in WAYPOINT_ICONS: skiing, ski touring, parking,
// camp, cabin, hut, summit, warning, … grouped Travel / Shelter / Terrain /
// Safety / General for the picker. Unknown names read back as null.

// ATES (Avalanche Terrain Exposure Scale) display labels
export const ATES_LABELS: Record<ATES, string> = {
  simple:      'Simple (Class 1)',
  challenging: 'Challenging (Class 2)',
  complex:     'Complex (Class 3)',
  extreme:     'Extreme (Class 4)',
}

// Technical difficulty display labels
export const TECHNICAL_DIFFICULTY_LABELS: Record<TechnicalDifficulty, string> = {
  easy:     'Easy',
  moderate: 'Moderate',
  hard:     'Hard',
  expert:   'Expert',
}

// Movement-speed threshold for moving-time computation.
// 0.14 m/s ≈ 0.5 km/h. Anything slower is treated as "stopped" (transition,
// rest, eating). Tuned for backcountry skinning, where uphill skinning at
// ~1.5 km/h is "moving". The only fudge factor in the system; revisit if
// recorded tracks consistently show surprising moving-time values.
export const MOVING_SPEED_THRESHOLD_M_S = 0.14

// Map settings defaults
export const MAP_DEFAULTS = {
  center: [-115.063, 49.504] as [number, number],  // Fernie, BC
  zoom: 11,
  pitch: 45,
  bearing: 0,
  terrainExaggeration: 1.5,
  basemap: 'outdoor' as Basemap,
}

export type Basemap = 'satellite' | 'hybrid' | 'outdoor' | 'winter'

// Photo re-encoding (src/utils/image.ts). The full-size cap keeps a 24 MP
// phone photo around 2-3 MB on the server while leaving plenty of zoom detail.
export const PHOTO_MAX_EDGE_PX = 4096
export const PHOTO_THUMB_EDGE_PX = 128
export const PHOTO_JPEG_QUALITY = 0.9
```

Snowpack journal constants (`src/features/snowpack/snowpackConstants.ts` and `season.ts`):

```typescript
// Display order and labels of the fixed choices
export const PROBLEM_TYPES   // { id, label, short }: Storm slab … Cornices; `short` labels the season strip
export const WIND_SPEEDS     // { id, label }: Calm, Light, Moderate, Strong
export const COMPASS_POINTS  // ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
export const RED_FLAGS       // { id, label, short }: Whumpfing, Shooting cracks, Recent avalanches

// Limits checked by parseSnowpackNote()
export const NEW_SNOW_MAX_CM = 300
export const TEMP_MIN_C = -60
export const TEMP_MAX_C = 40
export const NOTES_MAX_LENGTH = 20_000

// A problem's span on the season strip breaks after a gap longer than this
export const PROBLEM_SPAN_GAP_DAYS = 7

// Seasons run Aug 1 – Jul 31. defaultSeason(season): winter starts Dec 15,
// spring starts Mar 21.
```

Weather stations (Phase 26, `src/features/weatherStations/types.ts`). Avalanche Canada's public data from `weather.prod.avalanche.ca`, fetched by the browser and never stored in the library, so there's no table, migration or backup field:

```typescript
export interface WxStation {
  id: string                 // weather.prod's stationId, also the avalanche.ca page id
  name: string
  lat: number
  lng: number
  elevationM: number | null
  source: string | null      // who runs it, e.g. 'Parks Canada'
}

// The map's numbers, worked out from a station's last day of hours
export interface WxLatest { at: number; tempC: number | null; snow24Cm: number | null; heightCm: number | null }

// One hour at a station (epoch ms); every reading may be null.
export interface StationHour {
  time: number
  tempC, tempMaxC, tempMinC, heightCm, newSnowCm, precipMm,
  windKmh, windDirDeg, gustKmh, humidityPct, sweMm: number | null
}

export type StationMetric = 'temp' | 'snow24'   // the map label (default snow24); localStorage couloir_weather_stations
```

Constants: `WX_STATIONS_DOTS_MINZOOM = 8`, `WX_STATIONS_LABELS_MINZOOM = 10` (`layerStyles.ts`); `LATEST_MAX_AGE_MS` = 3 h (`parse.ts`); `STATIONS_TTL_MS` = 30 days (the list in `localStorage` `couloir_wx_stations`) and `STATION_HOURS_TTL_MS` = 30 min (`weatherProd.ts`).

---

## GeoJSON Structures

Routes and tracks are stored as GeoJSON with elevation in the Z coordinate:

```json
{
  "type": "LineString",
  "coordinates": [
    [-116.123, 49.456, 1820.5],
    [-116.124, 49.457, 1835.2]
  ]
}
```

The elevation profile is derived from the Z coordinates at render time — no separate elevation array is stored.

**Multi-segment GPX tracks**: trackpoints from all `<trkseg>` elements are concatenated into a single `LineString` for storage and rendering. `duration_s` and `moving_time_s` are computed across all trackpoints.

ATES areas store a `FeatureCollection` of 2D (`[lng, lat]`) features, each with a `kind` property (`zone`, `ates_line`, `area`, `avalanche_path`, `decision_point`, `access_route`, `poi`). Zones and ATES lines also carry their `ates` class. A real area (Tunnel Creek South) is about 235 KB of GeoJSON. The map layer merges every area into one source and stamps each feature with `areaId` and `areaName`.

Waypoints and photos are rendered from individual coordinate fields (`lat`, `lng`) rather than GeoJSON, assembled into a GeoJSON `FeatureCollection` by the layer components at render time. Photos are not clustered; a photo's `bearing` rides along as a feature property (omitted when null) to rotate its direction arrow.

---

## ID Generation

All entity IDs are UUIDs generated client-side by `newId()` (`src/utils/id.ts`): `crypto.randomUUID()` where available, otherwise a v4 UUID built from `crypto.getRandomValues` (plain-HTTP origins lack `randomUUID`). The server never assigns IDs; it validates them (`^[A-Za-z0-9_-]{1,64}$`) because they become photo file names. Client-side UUIDs also keep IDs globally unique if offline sync is ever added.

**The one exception** is `snowpack_seasons` (Phase 25), keyed by `(user_id, season)` with no id. There is only ever one row per season, so two backups that both changed a season's dates merge into one row (newer `updated_at` wins) instead of clashing. The season key is checked by `isSeasonKey()` (`^\d{4}-\d{2}$`, consecutive years) wherever it arrives, including the `/api/snowpack/seasons/:season` path.

---

## Tag Storage and Hydration

Tags are stored in the `entity_tags` junction table. The TypeScript types still expose `tags: string[]` on each entity for convenience; the storage layer hydrates this array on read and writes through to the junction table on save.

When a tag is deleted, `ON DELETE CASCADE` automatically removes every junction row referencing it. No application-level cleanup is required.

Reverse queries ("all entities that have tag X") use the index on `entity_tags(tag_id)`.

---

## Schema Versioning

```sql
CREATE TABLE schema_version (
  version     INTEGER PRIMARY KEY,
  applied_at  TEXT NOT NULL
);
```

Single-row table. `ensureSchema` (`src/storage/schema.ts`), run by the server's `SqlStorageProvider.init()`, reads the current version on startup, compares to a `SCHEMA_VERSION` constant in code, and applies any pending migrations from `src/storage/migrations/{n}.sql` in numeric order. Each migration is wrapped in a transaction.

If the DB version is **greater** than the build's `SCHEMA_VERSION`, the server throws `SchemaVersionError` and refuses to start: an older build must not silently operate on a newer database. The browser makes the same check against `/api/health` and asks for a reload.

Initial schema is migration `1.sql`. Future schema changes are numbered sequentially.

Migration `2.sql` (Phase 5) collapses the photo subject/camera split into a single position: rows with `camera_lat`/`camera_lng` adopt them as `lat`/`lng` (and `camera_elevation_m` as `elevation_m`), then the three `camera_*` columns are dropped.

Migration `3.sql` (Phase 10) adds the nullable `waypoints.icon` column. Existing rows get `NULL` and keep their category icon; ZIP bundles exported before it carry no `icon` key and import as `NULL`.

Migration `4.sql` (Phase 12) adds the `ates_areas` table. The ZIP backup format goes to `BUNDLE_VERSION` 2 with an `ates_areas` list in `metadata.json`; version 1 bundles have no such key and restore without touching existing areas.

Migration `6.sql` (Phase 17) adds the nullable `routes.control_indices` column. Existing routes get `NULL`. The backup bundle stays at version 3: a route without the field restores with `NULL`, and an older build restoring a newer backup just drops it (the editor re-derives control points).

Migration `5.sql` (Phase 15) adds the `folders` table and `folder_id` + `hidden` on all four entity tables; existing rows become Unfiled and visible. The ZIP format goes to `BUNDLE_VERSION` 3 with a `folders` list; v1/v2 bundles have no such key (nor `folder_id` / `hidden` on items) and restore Unfiled and visible.

Migration `7.sql` (Phase 25) adds the `snowpack_notes` and `snowpack_seasons` tables; existing databases start with an empty journal. The ZIP format goes to `BUNDLE_VERSION` 4 with `snowpack_notes` and `snowpack_seasons` lists; v1–v3 bundles have neither and restore without touching the journal. Each note and season in a bundle goes through the same checks as an API write, and one bad entry rejects the backup with its date and reason.

Migration `8.sql` (Phase 27) adds `routes.kind`, `NOT NULL DEFAULT 'other'`, so every existing route is Other. The backup bundle stays at version 4: a route without the field restores as `other`, and an older build restoring a newer backup drops it.

---

## Accounts

Accounts and sessions are not in this schema. They live in `DATA_DIR/auth.db`, a separate SQLite file whose tables (`user`, `session`, `account`, `verification`) belong to BetterAuth and are created and migrated by it at startup (`server/auth.ts`), never by `src/storage/migrations`. The two files never reference each other: `user_id` is TEXT with no foreign key. A ZIP restore doesn't touch accounts, and `auth.db` is snapshotted on its own (`backups/auth-YYYYMMDD.db`).

Until Phase 24 every row's `user_id` stays `'local'` and every signed-in user sees the one library. Phase 24 moves the rows to the first real user's id and filters by the session's user; ATES areas stay shared.

## Deferred schema changes

Intentionally *not* added now; each is a small migration when its feature arrives (see ARCHITECTURE.md, "Deferred items"):

- **Private libraries (Phase 24):** no new columns. `user_id` already exists on every entity table; a migration moves `'local'` rows to a real user id and the server starts filtering by it.
- **Offline sync:** `deleted_at TEXT` on every entity table, with all read paths gaining `WHERE deleted_at IS NULL`, plus whatever per-device sync state the chosen approach needs.

Only the cheapest, no-runtime-cost preparation has been done (`user_id`, client-generated UUIDs, ISO 8601 timestamps).
