import type { AtesClass, AtesPoiType, TerrainOverlay } from '../../types'
import type { WaypointIcon } from '../../icons/waypointIcons'

// Routes are thin and dashed. Dash and gap are in line widths; the round
// caps add half a width to each end, so a [2, 3] dash draws 3 on, 2 off.
export const ROUTE_LINE_WIDTH = 2
export const ROUTE_LINE_DASH: [number, number] = [2, 3]
export const ROUTE_LINE_GLOW_WIDTH = 5
export const ROUTE_LINE_GLOW_OPACITY = 0.25

// Tracks are dotted: a zero-length dash with round caps draws a dot; the gap
// is in line widths.
export const TRACK_LINE_WIDTH = 2
export const TRACK_LINE_DASH: [number, number] = [0, 2]

// Phase 27: runs are drawn solid and a little wider than the dashed Access,
// Tour and Other routes.
export const RUN_LINE_WIDTH = 2.5

export const ROUTES_SOURCE_ID = 'routes-source'
export const ROUTES_GLOW_LAYER_ID = 'routes-glow'
export const ROUTES_LINE_LAYER_ID = 'routes-line'
export const ROUTES_RUN_LINE_LAYER_ID = 'routes-run-line'
export const ROUTES_ARROWS_LAYER_ID = 'routes-arrows'
export const ROUTES_LABELS_LAYER_ID = 'routes-labels'
export const ROUTES_HIT_LAYER_ID = 'routes-hit'

export const TRACKS_SOURCE_ID = 'tracks-source'
export const TRACKS_LINE_LAYER_ID = 'tracks-line'
export const TRACKS_ARROWS_LAYER_ID = 'tracks-arrows'
export const TRACKS_HIT_LAYER_ID = 'tracks-hit'

// Phase 27: arrows along routes and tracks, pointing the way the coordinates
// run, from LINE_ARROWS_MINZOOM. One white arrowhead image registered as SDF,
// so each symbol is tinted with its line's colour.
export const LINE_ARROW_ICON = 'line-arrow'
export const LINE_ARROW_PX = 14
export const LINE_ARROW_PIXEL_RATIO = 2
export const LINE_ARROWS_MINZOOM = 13
export const LINE_ARROW_SPACING = 120
export const LINE_ARROW_HALO_COLOR = '#111827'

// Phase 27: run names along the line, from RUN_LABELS_MINZOOM. Text needs the
// basemap style's glyphs; every MapTiler style serves this font.
export const RUN_LABELS_MINZOOM = 13
export const RUN_LABEL_FONT = ['Noto Sans Bold']
export const RUN_LABEL_SIZE = 12
export const RUN_LABEL_COLOR = '#FFFFFF'
export const RUN_LABEL_HALO_COLOR = '#111827'

// Routes and tracks draw 2px wide, too thin to tap. Each also gets an
// invisible, wider line that takes the clicks: wide for a finger, narrower
// for a mouse so the pointer cursor doesn't show far from the line.
export const LINE_HIT_WIDTH_TOUCH = 28
export const LINE_HIT_WIDTH_MOUSE = 12

// Time calculator (Phase 14): a GPX file loaded into the calculator but not in
// the library, and the leg under the pointer, coloured by grade. Literal hex
// matching --color-accent (climbing) and --color-accent-cool (descending).
export const MUNTER_SOURCE_ID = 'munter-source'
export const MUNTER_LINE_LAYER_ID = 'munter-line'
export const MUNTER_HIGHLIGHT_LAYER_ID = 'munter-highlight'
export const MUNTER_UP_COLOR = '#E05C2A'
export const MUNTER_DOWN_COLOR = '#2A7BE0'
export const MUNTER_LINE_COLOR = '#FFFFFF'
export const MUNTER_LINE_WIDTH = 2.5
export const MUNTER_HIGHLIGHT_WIDTH = 6

// Phase 18: the open route or track in slope-band colours, over the library
// lines and under the markers.
export const SLOPE_LINE_SOURCE_ID = 'slope-line-source'
export const SLOPE_LINE_CASING_LAYER_ID = 'slope-line-casing'
export const SLOPE_LINE_LAYER_ID = 'slope-line'
export const SLOPE_LINE_WIDTH = 4
export const SLOPE_LINE_CASING_WIDTH = 6
export const SLOPE_LINE_CASING_COLOR = '#111827'
export const WAYPOINTS_SOURCE_ID = 'waypoints-source'
export const WAYPOINTS_SYMBOLS_LAYER_ID = 'waypoints-symbols'
// Scale of every wp:<icon>:<HEX> marker on the map: waypoints and ATES
// points of interest.
export const MARKER_ICON_SIZE = 0.8

// CSS pixel size of the generated waypoint marker images (square). Tuned so
// that icons remain readable over satellite/topo basemaps without dominating
// the viewport. They are drawn at WAYPOINT_ICON_PIXEL_RATIO× and registered
// with that pixelRatio, so they render at this size and stay crisp on
// high-DPI screens.
export const WAYPOINT_ICON_PX = 32
export const WAYPOINT_ICON_PIXEL_RATIO = 2

// Draggable pin shown while a photo is created or edited. A literal hex
// because maplibregl.Marker paints it into an SVG fill attribute.
export const PHOTO_PIN_COLOR = '#F472B6'

export const PHOTOS_SOURCE_ID = 'photos-source'
// Bearing arrows sit beneath the dots so the dot covers the arrow's base.
export const PHOTOS_ARROWS_LAYER_ID = 'photos-arrows'
export const PHOTOS_DOTS_LAYER_ID = 'photos-dots'
export const PHOTOS_LAYER_IDS = [PHOTOS_ARROWS_LAYER_ID, PHOTOS_DOTS_LAYER_ID] as const

// Every photo is a small blue dot that grows slightly as you zoom in. From
// PHOTO_ARROW_MIN_ZOOM, photos with a bearing also show an arrow pointing the
// way the camera faced. Literal hex: map paint can't read CSS properties.
export const PHOTO_DOT_COLOR = '#3B82F6'
export const PHOTO_ARROW_MIN_ZOOM = 14
export const PHOTO_DOT_RADIUS = { minZoom: 10, min: 3.5, max: 6 } as const
export const PHOTO_DOT_STROKE = { min: 1.5, max: 2 } as const

// The arrow image is centred on the dot and rotated by the photo's bearing.
// Drawn at PHOTO_ARROW_PIXEL_RATIO× and registered with that pixelRatio.
export const PHOTO_ARROW_ICON = 'photo-arrow'
export const PHOTO_ARROW_PX = 32
export const PHOTO_ARROW_PIXEL_RATIO = 2

// Terrain overlays (slope angle, aspect): one raster source + layer each.
export const OVERLAY_SOURCE_IDS: Record<TerrainOverlay, string> = {
  slope: 'slope-source',
  aspect: 'aspect-source',
  freezing: 'freezing-source',
}
export const OVERLAY_LAYER_IDS: Record<TerrainOverlay, string> = {
  slope: 'slope-raster',
  aspect: 'aspect-raster',
  freezing: 'freezing-raster',
}
// Below this a DEM pixel covers ≥ ~50 m and slope values are meaningless.
export const OVERLAY_MIN_ZOOM = 10
// Maptiler terrain-rgb-v2: pixel size of one tile and deepest zoom served.
export const DEM_TILE_SIZE = 512
export const DEM_MAX_ZOOM = 14

// ATES zones (Phase 12): one GeoJSON source holding every imported area,
// drawn above the slope/aspect raster and below routes, tracks, waypoints and
// photos. Listed bottom to top.
export const ATES_SOURCE_ID = 'ates-source'
export const ATES_FILL_LAYER_ID = 'ates-fill'
export const ATES_OUTLINE_LAYER_ID = 'ates-outline'
export const ATES_AREA_LAYER_ID = 'ates-area'
export const ATES_ACCESS_LAYER_ID = 'ates-access'
export const ATES_PATHS_LAYER_ID = 'ates-paths'
export const ATES_PATH_ARROWS_LAYER_ID = 'ates-path-arrows'
export const ATES_LINES_LAYER_ID = 'ates-lines'
export const ATES_DECISION_LAYER_ID = 'ates-decision-points'
export const ATES_POI_LAYER_ID = 'ates-poi'
export const ATES_LAYER_IDS = [
  ATES_FILL_LAYER_ID,
  ATES_OUTLINE_LAYER_ID,
  ATES_AREA_LAYER_ID,
  ATES_ACCESS_LAYER_ID,
  ATES_PATHS_LAYER_ID,
  ATES_PATH_ARROWS_LAYER_ID,
  ATES_LINES_LAYER_ID,
  ATES_DECISION_LAYER_ID,
  ATES_POI_LAYER_ID,
] as const
export const ATES_ATTRIBUTION = 'ATES ratings © Avalanche Canada'

// Phase 26: Avalanche Canada's weather stations, as avalanche.ca draws them:
// nothing when zoomed out to a province, small circles over a region
// (DOTS_MINZOOM), and pills with the value and unit once zoomed in (LABELS_MINZOOM).
export const WX_STATIONS_SOURCE_ID = 'wx-stations-source'
export const WX_STATIONS_DOTS_LAYER_ID = 'wx-stations-dots'
export const WX_STATIONS_LAYER_ID = 'wx-stations-symbols'
export const WX_STATIONS_DOTS_MINZOOM = 8
export const WX_STATIONS_LABELS_MINZOOM = 10
export const WX_STATIONS_LAYER_IDS = [WX_STATIONS_DOTS_LAYER_ID, WX_STATIONS_LAYER_ID] as const
export const WX_STATIONS_ATTRIBUTION = 'Weather stations © Avalanche Canada'

// Fixed colour per class (the conventional ATES green/blue/black), not the
// KML's own ABGR styles. Literal hex: map paint can't read CSS properties.
// Complex and extreme get ATES_OUTLINE_COLOR so they read on dark satellite.
export const ATES_CLASS_COLORS: Record<AtesClass, string> = {
  non_avalanche: '#F8FAFC',
  simple: '#22C55E',
  challenging: '#2563EB',
  complex: '#111827',
  extreme: '#7F1D1D',
}
export const ATES_OUTLINE_COLOR = '#F8FAFC'
export const ATES_AREA_COLOR = '#FFFFFF'
export const ATES_PATH_COLOR = '#EF4444'
export const ATES_DECISION_COLOR = '#F59E0B'
// One arrow at the middle of each avalanche path, pointing downslope. The
// KML lists a path's coordinates from the top to the runout.
export const ATES_PATH_ARROW_ICON = 'ates-path-arrow'
export const ATES_PATH_ARROW_PX = 18
export const ATES_PATH_ARROW_PIXEL_RATIO = 2
export const ATES_LINE_WIDTH = 5
// Access routes: yellow, as in the Trip Planner.
export const ATES_ACCESS_COLOR = '#FACC15'
// Points of interest are drawn as waypoint-style markers (wp:<icon>:<HEX>
// images, see WaypointsLayer), coloured by type from WAYPOINT_SWATCHES.
export const ATES_POI_COLORS: Record<AtesPoiType, string> = {
  parking: '#22C55E',
  cabin: '#3B82F6',
  destination: '#F97316',
  other: '#A78BFA',
}
export const ATES_POI_ICONS: Record<AtesPoiType, WaypointIcon> = {
  parking: 'local_parking',
  cabin: 'cottage',
  destination: 'flag',
  other: 'location_on',
}

// Every layer Couloir draws on top of the basemap. The terrain
// overlays are inserted beneath all of these.
export const COULOIR_OVERLAY_LAYER_IDS: readonly string[] = [
  ...ATES_LAYER_IDS,
  ...WX_STATIONS_LAYER_IDS,
  ROUTES_GLOW_LAYER_ID,
  ROUTES_LINE_LAYER_ID,
  ROUTES_RUN_LINE_LAYER_ID,
  ROUTES_ARROWS_LAYER_ID,
  ROUTES_LABELS_LAYER_ID,
  ROUTES_HIT_LAYER_ID,
  TRACKS_LINE_LAYER_ID,
  TRACKS_ARROWS_LAYER_ID,
  TRACKS_HIT_LAYER_ID,
  MUNTER_LINE_LAYER_ID,
  MUNTER_HIGHLIGHT_LAYER_ID,
  SLOPE_LINE_CASING_LAYER_ID,
  SLOPE_LINE_LAYER_ID,
  WAYPOINTS_SYMBOLS_LAYER_ID,
  ...PHOTOS_LAYER_IDS,
]
