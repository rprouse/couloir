# Couloir - MVP Task List

## How to Use This Document

Feed tasks to Claude Code one phase at a time. Complete all tasks in a phase and verify them before moving to the next phase. Each task has clear acceptance criteria so you know when it is done.

Before starting any session, ask Claude Code to read `SPEC.md`, `ARCHITECTURE.md`, and `DATA-MODEL.md` first.

---

## Progress

Tick each task as it's completed. **The first unchecked item is the current task.** Update this list with `- [x]` immediately after a task is finished.

Implementation plans for each phase are written just-in-time and live in `docs/superpowers/plans/`. Each plan contains bite-sized step checkboxes; tick those as you work through them.

### Phase 1 — Project Shell  ·  Plan: [`2026-05-05-couloir-phase-1-project-shell.md`](docs/superpowers/plans/2026-05-05-couloir-phase-1-project-shell.md)

- [x] [1.1 Scaffold the project](#task-11---scaffold-the-project)
- [x] [1.2 App layout shell](#task-12---app-layout-shell)
- [x] [1.3 MapLibre map with Maptiler](#task-13---maplibre-map-with-maptiler)
- [x] [1.4 3D terrain](#task-14---3d-terrain)
- [x] [1.5 Basemap switcher](#task-15---basemap-switcher)
- [x] [1.6 Settings panel](#task-16---settings-panel)
- [x] [1.7 Layer panel scaffold](#task-17---layer-panel-scaffold)

### Phase 2 — Storage Foundation  ·  Plan: [`2026-05-06-couloir-phase-2-storage-foundation.md`](docs/superpowers/plans/2026-05-06-couloir-phase-2-storage-foundation.md)

- [x] [2.1 wa-sqlite setup](#task-21---wa-sqlite-setup)
- [x] [2.2 Route and track CRUD](#task-22---route-and-track-crud)
- [x] [2.3 Waypoint and photo CRUD](#task-23---waypoint-and-photo-crud)
- [x] [2.4 Tags and backup](#task-24---tags-and-backup)
- [x] [2.5 Zustand store wiring](#task-25---zustand-store-wiring)

### Phase 3 — Routes and Tracks  ·  Plan: [`2026-05-07-couloir-phase-3-routes-and-tracks.md`](docs/superpowers/plans/2026-05-07-couloir-phase-3-routes-and-tracks.md)

- [x] [3.1 GPX parser](#task-31---gpx-parser)
- [x] [3.2 GPX import UI](#task-32---gpx-import-ui)
- [x] [3.3 Routes layer](#task-33---routes-layer)
- [x] [3.4 Tracks layer](#task-34---tracks-layer)
- [x] [3.5 Route detail panel](#task-35---route-detail-panel)
- [x] [3.6 Track detail panel](#task-36---track-detail-panel)
- [x] [3.7 Layer panel counts](#task-37---layer-panel-counts)

### Phase 4 — Waypoints  ·  Plan: [`2026-05-10-couloir-phase-4-waypoints.md`](docs/superpowers/plans/2026-05-10-couloir-phase-4-waypoints.md)

- [x] [4.1 Waypoint placement mode](#task-41---waypoint-placement-mode)
- [x] [4.2 Waypoint creation form](#task-42---waypoint-creation-form)
- [x] [4.3 Waypoints layer](#task-43---waypoints-layer)
- [x] [4.4 Waypoint detail panel](#task-44---waypoint-detail-panel)
- [x] [4.5 Waypoint count badge](#task-45---waypoint-count-badge)

### Phase 5 — Photos  ·  Plan: [`2026-10-26-couloir-phase-5-photos.md`](docs/superpowers/plans/2026-10-26-couloir-phase-5-photos.md)

- [x] [5.0 Photo model simplification and storage prep](#task-50---photo-model-simplification-and-storage-prep)
- [x] [5.1 Photo placement mode and EXIF processing](#task-51---photo-placement-mode-and-exif-processing)
- [x] [5.2 Photo creation form](#task-52---photo-creation-form)
- [x] [5.3 Photos layer with clustering](#task-53---photos-layer-with-clustering)
- [x] [5.4 Photo viewer](#task-54---photo-viewer)
- [x] [5.5 Photo count badge](#task-55---photo-count-badge)

### Phase 6 — Polish and MVP Completion  ·  Plan: [`2026-10-26-couloir-phase-6-polish.md`](docs/superpowers/plans/2026-10-26-couloir-phase-6-polish.md)

- [x] [6.1 Tag management](#task-61---tag-management)
- [x] [6.2 Tag filtering](#task-62---tag-filtering)
- [x] [6.3 Global search](#task-63---global-search)
- [x] [6.4 Export and import (ZIP backup)](#task-64---export-and-import-zip-backup)
- [x] [6.5 PWA manifest and icons](#task-65---pwa-manifest-and-icons)
- [x] [6.6 Mobile layout](#task-66---mobile-layout)
- [x] [6.7 Empty states and onboarding](#task-67---empty-states-and-onboarding)
- [x] [6.8 Final QA pass](#task-68---final-qa-pass)

### Phase 7 — Slope Angle Overlay  ·  Plan: [`2026-10-26-couloir-phase-7-slope-overlay.md`](docs/superpowers/plans/2026-10-26-couloir-phase-7-slope-overlay.md)

- [x] [7.0 Confirm DEM tile facts](#task-70---confirm-dem-tile-facts)
- [x] [7.1 Slope maths and colour bands](#task-71---slope-maths-and-colour-bands)
- [x] [7.2 Slope tile protocol](#task-72---slope-tile-protocol)
- [x] [7.3 Slope UI state](#task-73---slope-ui-state)
- [x] [7.4 Slope layer](#task-74---slope-layer)
- [x] [7.5 Slope controls and legend](#task-75---slope-controls-and-legend)
- [x] [7.6 Docs and browser QA](#task-76---docs-and-browser-qa)

### Phase 8 — Server Storage  ·  Plan: [`2026-10-26-couloir-phase-8-server-storage.md`](docs/superpowers/plans/2026-10-26-couloir-phase-8-server-storage.md)

- [x] [8.0 Spike: toolchain compatibility](#task-80---spike-toolchain-compatibility)
- [x] [8.1 Extract SqlStorageProvider and the contract suite](#task-81---extract-sqlstorageprovider-and-the-contract-suite)
- [x] [8.2 Node backend](#task-82---node-backend)
- [x] [8.3 HTTP API](#task-83---http-api)
- [x] [8.4 HttpStorageProvider](#task-84---httpstorageprovider)
- [x] [8.5 Wire the app to the server](#task-85---wire-the-app-to-the-server)
- [x] [8.6 Remove OPFS](#task-86---remove-opfs)
- [x] [8.7 Server backups](#task-87---server-backups)
- [x] [8.8 Docker, CI and Unraid](#task-88---docker-ci-and-unraid)
- [x] [8.9 Data migration and end-to-end QA](#task-89---data-migration-and-end-to-end-qa)
- [x] [8.10 Docs](#task-810---docs)

### Phase 9 — Aspect Overlay

- [x] [9.1 Aspect overlay](#task-91---aspect-overlay)
- [x] [9.2 Browser QA](#task-92---browser-qa)

### Phase 11 — Photo Markers

- [x] [11.1 Dots and bearing arrows](#task-111---dots-and-bearing-arrows)
- [x] [11.2 Browser QA](#task-112---browser-qa)

### Phase 10 — Waypoint Icons and Colours  ·  Plan: [`2026-10-29-couloir-phase-10-waypoint-icons.md`](docs/superpowers/plans/2026-10-29-couloir-phase-10-waypoint-icons.md)

- [x] [10.1 Icon catalogue](#task-101---icon-catalogue)
- [x] [10.2 Waypoint icon field](#task-102---waypoint-icon-field)
- [x] [10.3 Render icon and colour on the map](#task-103---render-icon-and-colour-on-the-map)
- [x] [10.4 Icon and colour picker](#task-104---icon-and-colour-picker)
- [x] [10.5 Docs](#task-105---docs)
- [x] [10.6 Browser QA](#task-106---browser-qa)

### Phase 12 — ATES Terrain Ratings  ·  Plan: [`2026-10-29-couloir-phase-12-ates-terrain.md`](docs/superpowers/plans/2026-10-29-couloir-phase-12-ates-terrain.md)

- [x] [12.1 KMZ parser](#task-121---kmz-parser)
- [x] [12.2 ATES area storage](#task-122---ates-area-storage)
- [x] [12.3 ATES areas in backups](#task-123---ates-areas-in-backups)
- [x] [12.4 ATES map layer](#task-124---ates-map-layer)
- [x] [12.5 ATES controls, legend and area management](#task-125---ates-controls-legend-and-area-management)
- [x] [12.6 Docs](#task-126---docs)
- [x] [12.7 Browser QA](#task-127---browser-qa)

### Phase 13 — Freezing Level Overlay

- [x] 13.1 Freezing level from Open-Meteo (GEM pressure levels, ported from the esp32_avalanche display), fetched for the map centre
- [x] 13.2 `freezing://` overlay tiles, Freezing option in the terrain control, legend with a forecast-hour slider (now to +72 h)
- [x] 13.3 Browser QA

### Phase 14 — Munter Time Calculator  ·  Plan: [`2026-11-30-couloir-phase-14-munter-calculator.md`](docs/superpowers/plans/2026-11-30-couloir-phase-14-munter-calculator.md)

- [x] 14.1 Munter maths: rates, leg time, splitting a line into legs, totals, profile series
- [x] 14.2 Calculator store with browser-persisted legs, breaks, start time and split threshold
- [x] 14.3 Calculator panel: legs, results, track comparison, GPX load and add to library, coloured profile
- [x] 14.4 Entry points: sidebar Time button, Estimate time on route/track, threshold in Settings
- [x] 14.5 Map highlight for the hovered leg and a loaded GPX line
- [x] 14.6 Docs
- [x] 14.7 Browser QA

### Phase 15 — Folders and Per-Item Visibility  ·  Plan: [`2026-12-01-couloir-phase-15-folders-and-visibility.md`](docs/superpowers/plans/2026-12-01-couloir-phase-15-folders-and-visibility.md)

- [x] 15.1 Types and migration 5 (`folders` table, `folder_id` + `hidden` on every entity)
- [x] 15.2 SqlStorageProvider and the contract suite (`getFolders`, `saveFolder`, `deleteFolder`, `setHidden`)
- [x] 15.3 InMemory provider, HTTP provider and server routes
- [x] 15.4 Backup bundle v3
- [x] 15.5 Folders store, visibility selectors, map layers
- [x] 15.6 Library tree in the Layers tab (folder/item switches, Show all / Hide all, Show only, Zoom, Rename, Delete)
- [x] 15.7 Filing items: folder field in forms, "New items go to", import paths
- [x] 15.8 Search shows folders and reveals hidden items
- [x] 15.9 Docs
- [x] 15.10 Browser QA

### Phase 16 — Moving Items Between Folders  ·  Plan: [`2026-12-02-couloir-phase-16-moving-items-between-folders.md`](docs/superpowers/plans/2026-12-02-couloir-phase-16-moving-items-between-folders.md)

- [x] 16.1 `moveToFolder` and the Move menu on tree rows
- [x] 16.2 Drag and drop between folders
- [x] 16.3 Folder picker that saves in the detail panels' view mode
- [x] 16.4 Docs
- [x] 16.5 Browser QA

### Phase 17 — Draw and Edit Routes  ·  Plan: [`2026-12-02-couloir-phase-17-draw-and-edit-routes.md`](docs/superpowers/plans/2026-12-02-couloir-phase-17-draw-and-edit-routes.md)  ·  Issue #28

- [x] 17.1 Data model: `control_indices` on routes, migration 6
- [x] 17.2 DEM sampler
- [x] 17.3 Line model: control points, segments, densify, simplify, edits
- [x] 17.4 Draw store: session, undo/redo, async elevations, save
- [x] 17.5 Map layer and interaction
- [x] 17.6 Draw panel, entry points and save form
- [x] 17.7 Docs
- [x] 17.8 Browser QA (user)

### Phase 18 — Slope Along Routes and Tracks  ·  Plan: [`2026-12-02-couloir-phase-18-slope-along-lines.md`](docs/superpowers/plans/2026-12-02-couloir-phase-18-slope-along-lines.md)  ·  Issue #29

- [x] 18.1 Slope sampling maths: resample the line, 3×3 DEM stencils, Horn slope, summary and band runs
- [x] 18.2 Slope profile store (samples for the open line, persisted colour-line switch)
- [x] 18.3 Profile shaded by slope band, summary line and legend in the route and track detail views
- [x] 18.4 Map layer colouring the open line by slope
- [x] 18.5 Docs
- [x] 18.6 Browser QA (user)

### Phase 19 — Conditions for a Route  ·  Plan: [`2026-12-04-couloir-phase-19-route-conditions.md`](docs/superpowers/plans/2026-12-04-couloir-phase-19-route-conditions.md)  ·  Issue #38

- [x] 19.1 Route points and multi-model weather forecast (Open-Meteo)
- [x] 19.2 Avalanche forecast for a point (Avalanche Canada)
- [x] 19.3 Conditions store: cache, loading, abort
- [x] 19.4 Conditions section in the route detail view
- [x] 19.5 Docs
- [x] 19.6 Browser QA (user)

### Phase 20 — Aspect and Elevation Summary  ·  Plan: [`2026-12-04-couloir-phase-20-aspect-elevation-summary.md`](docs/superpowers/plans/2026-12-04-couloir-phase-20-aspect-elevation-summary.md)  ·  Issue #31

- [x] 20.1 Aspect and ground elevation in the slope samples
- [x] 20.2 Aspect/elevation summary maths and tests
- [x] 20.3 Treeline band setting (store + Settings panel)
- [x] 20.4 Aspect rose and section in the detail panels
- [x] 20.5 Docs
- [x] 20.6 Browser QA (user)

### Phase 21 — Upgrade MapLibre GL JS to 6.x  ·  Plan: [`2026-12-04-couloir-phase-21-maplibre-6.md`](docs/superpowers/plans/2026-12-04-couloir-phase-21-maplibre-6.md)  ·  Issue #7

- [x] 21.1 Upgrade the package, namespace imports, worker URL
- [x] 21.2 Missing-image resolver registry for waypoint and ATES icons
- [x] 21.3 Terrain elevation through the public API
- [x] 21.4 WebGL2 failure message, typecheck fixes, filter check
- [x] 21.5 Build, audit, docs
- [x] 21.6 Browser QA (user)

### Phase 22 — Terrain at a Point  ·  Plan: [`2026-12-04-couloir-phase-22-terrain-at-point.md`](docs/superpowers/plans/2026-12-04-couloir-phase-22-terrain-at-point.md)  ·  Issue #37

- [x] 22.1 Terrain-at-a-point maths and formatting
- [x] 22.2 TerrainReadout component
- [x] 22.3 One map click handler (readout + ATES popups)
- [x] 22.4 Docs
- [x] 22.5 Browser QA (user)

### Phase 23 — Sign-in (step 1 of multi-user)  ·  Plan: [`2026-12-06-couloir-phase-23-sign-in.md`](docs/superpowers/plans/2026-12-06-couloir-phase-23-sign-in.md)

- [x] 23.0 Spike: BetterAuth on `node:sqlite` (dependency approval first)
- [x] 23.1 Database download and restore leave the app (server CLI `backup` / `restore`)
- [x] 23.2 Auth module
- [x] 23.3 Gate the API
- [x] 23.4 User commands in the CLI
- [x] 23.5 Client sign-in
- [x] 23.6 Backups include `auth.db`
- [x] 23.7 Deployment
- [x] 23.8 Docs
- [x] 23.9 Browser QA (user)

### Phase 25 — Snowpack Journal  ·  Plan: [`2026-12-08-couloir-phase-25-snowpack-journal.md`](docs/superpowers/plans/2026-12-08-couloir-phase-25-snowpack-journal.md)

- [x] 25.1 Types, constants and pure helpers (seasons, validation, summaries)
- [x] 25.2 Migration 7, SQL provider, in-memory provider and contract
- [x] 25.3 HTTP provider and server routes
- [x] 25.4 Backups (bundle v4)
- [x] 25.5 Snowpack store
- [x] 25.6 Add note dialog
- [x] 25.7 Season view: frame, summary and notes list
- [x] 25.8 Season view: chart and problem ribbon
- [x] 25.9 Entry point and layout
- [x] 25.10 Docs
- [x] 25.11 Browser QA (user)

### Phase 26 — Weather Stations  ·  Plan: [`2026-12-09-couloir-phase-26-weather-stations.md`](docs/superpowers/plans/2026-12-09-couloir-phase-26-weather-stations.md)

- [x] 26.1 Parsers and summary (pure)
- [x] 26.2 Server service and routes
- [x] 26.3 Settings
- [x] 26.4 Store and map layer
- [x] 26.5 Station panel
- [x] 26.6 Docs
- [x] 26.7 Browser QA (user)

### Phase 27 — Route Kinds, Direction Arrows and Run Names  ·  Plan: [`2026-12-09-couloir-phase-27-route-kinds.md`](docs/superpowers/plans/2026-12-09-couloir-phase-27-route-kinds.md)

- [x] 27.1 Type, migration and storage
- [x] 27.2 Kind in the panel
- [x] 27.3 Kind on the map
- [ ] 27.4 Direction arrows and reverse
- [x] 27.5 Run names
- [ ] 27.6 Docs
- [ ] 27.7 Browser QA (user)

---

## Phase 1 - Project Shell

**Goal**: A running Vite + React app with MapLibre rendering a 3D Maptiler map. No data yet. Just the skeleton.

### Task 1.1 - Scaffold the project

Create a new Vite + React + TypeScript project named `couloir`. Install dependencies:
- `maplibre-gl`
- `zustand`
- `recharts`
- `vite-plugin-pwa`

Set up the folder structure as defined in `ARCHITECTURE.md`. Create empty placeholder files for all modules so imports resolve.

**Acceptance criteria**:
- `npm run dev` starts without errors
- No TypeScript errors
- Folder structure matches ARCHITECTURE.md

### Task 1.2 - App layout shell

Create the main layout: a full-viewport map area with a collapsible left sidebar panel and a top bar. Dark theme using CSS custom properties. No map yet - use a dark placeholder div.

The sidebar should have three icon tabs: Layers, Search, Settings. Clicking a tab opens the corresponding panel. The sidebar can be collapsed to just icons.

**Acceptance criteria**:
- Layout renders correctly on desktop (1280px+) and mobile (375px)
- Sidebar collapses and expands
- Tab switching works
- Dark theme applied consistently

### Task 1.3 - MapLibre map with Maptiler

Implement `MapView.tsx`. If no Maptiler API key is in localStorage, show the Settings panel with a prompt to enter the key. Once a key is set, initialize the MapLibre map with the Outdoor basemap.

Add:
- Zoom and compass controls
- Pitch reset button (returns to 0° pitch, north-up)
- The map fills the remaining viewport after the sidebar

Implement Maptiler error handling per `ARCHITECTURE.md`:
- A non-2xx response on the basemap style fetch surfaces an inline error and auto-opens the Settings panel with the key field focused.
- Subscribe to MapLibre's `error` event; if 3+ tile errors occur within a 10s rolling window, show a non-modal dismissable banner above the map.
- When the user changes the key in Settings, re-create map sources without a full page reload.

**Acceptance criteria**:
- Map renders with Outdoor basemap when a valid API key is entered
- Settings panel shown automatically if no key is set
- Invalid/revoked key produces an inline error and reopens Settings
- Sustained tile failures show the banner; banner dismisses but reappears if errors continue
- Controls render and function
- Map resizes correctly when sidebar is toggled
- Changing the key in Settings rebinds sources without a reload

### Task 1.4 - 3D terrain

Enable Maptiler terrain on the map. Add a terrain toggle button and an exaggeration slider (range 1.0 to 3.0, default 1.5). Store the exaggeration value in the UI Zustand slice. The terrain exaggeration persists in localStorage.

**Acceptance criteria**:
- 3D terrain renders and responds to exaggeration slider
- Toggle button enables/disables terrain
- Exaggeration value persists across page reloads

### Task 1.5 - Basemap switcher

Add a basemap switcher control on the map (not in the sidebar - inline on the map). Options: Satellite, Outdoor, Winter. Switching basemaps reloads the map style while preserving all custom sources and layers (MapLibre style diffing or manual source re-add). Active basemap persists in localStorage.

**Acceptance criteria**:
- All three basemaps load correctly
- Switching basemaps does not lose map position or zoom
- Active basemap persists across reloads

### Task 1.6 - Settings panel

Implement the Settings panel with:
- Maptiler API key field (input + save button, shows masked value when set)
- Map defaults: center lat/lng, zoom (editable, with a "use current map position" button)
- Terrain exaggeration default
- App version display

**Acceptance criteria**:
- API key saves to localStorage and reloads the map immediately
- Map position defaults save and are applied on next cold load
- All fields persist across page reloads

### Task 1.7 - Layer panel scaffold

Implement the Layer panel with four toggle rows: Routes, Tracks, Waypoints, Photos. Each row has a visibility toggle, a color swatch, and a count badge showing `0`. Toggles connect to the UI Zustand slice but have no map effect yet (no layers exist).

**Acceptance criteria**:
- Layer panel renders with four rows
- Toggles function and update Zustand state
- Count badges show 0

---

## Phase 2 - Storage Foundation

**Goal**: SQLite running in OPFS with all CRUD operations working. No UI for data yet - just the storage layer verified to work.

### Task 2.1 - wa-sqlite setup

Install `wa-sqlite`. Implement `src/storage/opfs.ts` as the `StorageProvider` interface, using the `OPFSCoopSyncVFS` backend (does not require COOP/COEP cross-origin-isolation headers). On app startup, open (or create) the SQLite database file in OPFS at `couloir.db`.

Implement the migration framework described in `ARCHITECTURE.md`:
- Migrations live at `src/storage/migrations/{n}.sql` and are applied in numeric order.
- `SCHEMA_VERSION = 1` constant; only `1.sql` exists at this point.
- `ensureSchema()` reads the current version and applies pending migrations in transactions.
- If the DB version is greater than `SCHEMA_VERSION`, throw `SchemaVersionError`.
- The `schema_version` table has a single row with `version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL`.

**Acceptance criteria**:
- Database file created in OPFS on first load
- `1.sql` applies without errors
- `schema_version` table contains exactly one row with `version = 1`
- Reopening the app does not re-run the migration
- Manually setting `schema_version.version` to `2` triggers `SchemaVersionError` on next load
- No errors in console on startup

### Task 2.2 - Route and track CRUD

Implement all `StorageProvider` methods for routes and tracks per the interface in `ARCHITECTURE.md`. Routes carry `ates`, `technical_difficulty`, `source_hash`, `source_filename`, `user_id`, and ISO 8601 `created_at`/`updated_at`; tracks carry the same plus `duration_s` and `moving_time_s`. Neither stores raw GPX XML.

Implement `getRouteBySourceHash()` and `getTrackBySourceHash()` for the duplicate-import-detection flow described in `ARCHITECTURE.md`.

Write a test harness (a temporary browser console helper or a `__dev__` panel hidden behind a keyboard shortcut) that lets you:
- Create a dummy route with fake GeoJSON, a fake `source_hash`, and ATES/technical values
- Read it back
- Update its name (verify `updated_at` advances)
- Look it up by `source_hash`
- Delete it

**Acceptance criteria**:
- All CRUD operations work without errors
- `created_at` and `updated_at` are ISO 8601 strings set by app code, not SQL defaults
- `getRouteBySourceHash()` and `getTrackBySourceHash()` return the right row or null
- Data persists across page reloads
- No data loss on repeated open/close

### Task 2.3 - Waypoint and photo CRUD

Implement all `StorageProvider` methods for waypoints and photos per the interface in `ARCHITECTURE.md`. Photo rows include subject coordinates (`lat`/`lng`/`elevation_m`), camera coordinates (`camera_lat`/`camera_lng`/`camera_elevation_m`), and `bearing`. The implementation:
- Writes the full-size blob to OPFS at `photos/{id}.jpg` and the thumbnail to `photos/{id}_thumb.jpg`.
- Implements `getPhotoBlob(id)` and `getPhotoThumb(id)` to read from OPFS.
- Deletes both files on `deletePhoto(id)`.

**Acceptance criteria**:
- Waypoint CRUD works and persists
- Photo metadata CRUD works and persists, including all camera_* fields
- Full-size blob and thumbnail both save to OPFS and are retrievable by ID
- Both files survive page reload
- Deleting a photo removes both files from OPFS

### Task 2.4 - Tags and backup

Implement tag CRUD. Tags are stored in the `tags` table; entity-tag relationships are stored in the `entity_tags` junction table with `ON DELETE CASCADE`. The entity getters (`getRoutes`, etc.) hydrate `tags: string[]` on each entity by joining on `entity_tags`. Implement `setEntityTags(entityType, entityId, tagIds)` which replaces the junction rows for that entity in a single transaction.

Implement `exportAll()` and `importAll()` per the backup format described in `ARCHITECTURE.md`. Defer the actual ZIP packaging and download UI to Task 6.4 — for this task, return the in-memory `{ bundle, photos, thumbs }` shape and accept the same shape for import. Import is additive (insert new IDs; update existing IDs only when the bundle's `updated_at` is newer).

There are no `linkPhotoToRoute` / `linkPhotoToTrack` methods. Photos do not link to routes, tracks, or waypoints in the data model.

**Acceptance criteria**:
- Tags can be created, read, updated, deleted
- Tagging and untagging entities updates `entity_tags` correctly via `setEntityTags`
- Deleting a tag automatically removes its `entity_tags` rows (verify by re-reading affected entities — their `tags` arrays should no longer contain the deleted tag id)
- `exportAll()` returns a valid `{ bundle, photos, thumbs }`
- `importAll()` restores data; running it twice is a no-op (idempotent)

### Task 2.5 - Zustand store wiring

Wire all Zustand store slices (routes, tracks, waypoints, photos, tags) to the storage provider. Each slice should:
- Load all entities from storage on app startup.
- Expose `add`, `update`, `delete` actions that write through to storage then update local state.
- Generate ISO 8601 timestamps via `new Date().toISOString()` at write time (`created_at` on insert, `updated_at` on every save).
- Expose loading and error state.

Also wire the `ui` slice's panel-state and placement-state machines per `ARCHITECTURE.md` ("Panel and placement state"). Implement the explicit transition actions: `openEntity`, `editCurrent`, `closePanel`, `startWaypointPlacement`, `startPhotoPlacement`, `completePlacement`, `cancelPlacement`. Add the `useEscapeKey()` hook with the precedence specified in the architecture doc.

**Acceptance criteria**:
- On app startup, all entities are loaded from SQLite into Zustand
- Adding an entity via a Zustand action persists it to SQLite with valid ISO 8601 timestamps
- Page reload shows previously saved entities
- Panel and placement state-machine transitions go through the named actions only; direct mutation is not used in components
- ESC handler honors the placement → edit-exit → close-panel precedence

---

## Phase 3 - Routes and Tracks

**Goal**: GPX import working, routes and tracks visible on the map, detail panel showing elevation profile.

### Task 3.1 - GPX parser

Implement `src/utils/gpx.ts`. Parse GPX files containing `<rte>` (route) or `<trk>` (track) elements. Output a normalized object containing: name, description, GeoJSON `LineString` with Z coordinates, distance, elevation gain/loss, recorded_at (tracks only), `duration_s` (total elapsed time, tracks only), `moving_time_s` (speed-thresholded, tracks only), source filename.

Implement `src/utils/hash.ts` with a SHA-256 helper (using `crypto.subtle.digest`). The import flow (Task 3.2) computes this hash on the raw file bytes; the parser does not need to.

Handle edge cases:
- Missing elevation: store `0` in distance/gain/loss (geometry coordinates use `0` for Z too).
- Missing timestamps: `duration_s` and `moving_time_s` are both `null`; `recorded_at` is `null`.
- Multiple `<trkseg>` elements: concatenate trackpoints into a single `LineString`. Time fields are computed across all trackpoints — `duration_s` is `last_ts - first_ts` (includes any segment gap); `moving_time_s` is the sum of inter-point durations where `dist_m / dt_s >= MOVING_SPEED_THRESHOLD_M_S` (constant from `DATA-MODEL.md`).

The parser does **not** retain the raw GPX XML.

**Acceptance criteria**:
- Parses a real-world route GPX file correctly
- Parses a real-world track GPX file correctly
- Handles GPX files with no elevation data gracefully (elevation fields `0` or `null`)
- Handles multi-segment tracks: trackpoints concatenated; time fields computed correctly
- A track with a known 30-minute mid-segment idle period reports `moving_time_s` materially smaller than `duration_s`
- A track with no timestamps yields both `duration_s` and `moving_time_s` as `null`

### Task 3.2 - GPX import UI

Add a GPX import button to the Layer panel (one button handles both routes and tracks — the type is determined by whether the file contains `<rte>` or `<trk>` elements). Implement a drag-and-drop zone on the map for GPX files. Support dropping multiple files at once.

For each file:
1. Compute the SHA-256 of the file bytes (`source_hash`).
2. Look it up via `getRouteBySourceHash` / `getTrackBySourceHash`.
3. If found, prompt the user: **Replace** (overwrite the existing entity), **Skip** (ignore this file), or **Import as new copy** (allow a duplicate, with a different UUID). The prompt should let the user apply the same choice to all subsequent duplicates in the same drop.
4. Otherwise parse and store as new.

After import, show a brief summary toast: "Imported 2 routes, 1 track. 1 duplicate skipped."

**Acceptance criteria**:
- Click-to-browse file picker works
- Drag and drop onto map works
- Multiple files import in one drop
- Routes and tracks are correctly identified and stored with `source_hash` and `source_filename`
- Re-importing a previously imported file triggers the duplicate prompt
- "Apply to all" works across the rest of the drop
- Toast confirmation reflects the actual outcome

### Task 3.3 - Routes layer

Implement `RoutesLayer.tsx`. Render all routes from the Zustand store as MapLibre line layers. Each route uses its stored color. Line width 3px, with a subtle glow effect (wider semi-transparent line underneath). Routes are hidden when the Routes toggle in Layer panel is off.

**Acceptance criteria**:
- Routes render as colored lines on the map
- Colors match stored route colors
- Layer toggle shows/hides all routes
- Routes render correctly over 3D terrain

### Task 3.4 - Tracks layer

Implement `TracksLayer.tsx`. Same as routes layer but visually distinct: dashed line pattern to differentiate tracks (recorded) from routes (planned). Tracks layer toggle independent of routes.

**Acceptance criteria**:
- Tracks render with dashed line style
- Visually distinct from routes at a glance
- Layer toggle works independently

### Task 3.5 - Route detail panel

Clicking a route line on the map dispatches `openEntity('route', id)`. The detail panel renders the route's:
- Name and description
- Distance, elevation gain, elevation loss
- ATES rating (display label from `ATES_LABELS`) and technical difficulty (from `TECHNICAL_DIFFICULTY_LABELS`); each shows "Not rated" when null
- Tags (as colored pills)
- Source filename (read-only)
- Elevation profile chart (Recharts, using Z coordinates from GeoJSON)
- Edit button (transitions panel to `edit` mode via `editCurrent`)
- Delete button (with confirmation)

The edit form lets the user change name, description, color, tags, ATES, and technical difficulty. ATES and technical are independent dropdowns, each with a "— not rated" option. Saving writes through to storage and updates `updated_at`.

**Acceptance criteria**:
- Clicking a route on the map opens the panel via `openEntity`
- All metadata displays correctly, including both rating fields
- Elevation profile renders with correct values
- ATES and technical difficulty save and round-trip correctly, including the null state
- Edit saves changes and updates the map immediately
- Delete removes from map and storage with confirmation

### Task 3.6 - Track detail panel

Same as route detail panel but shows: date recorded, **total elapsed time** (`duration_s`) and **moving time** (`moving_time_s`) side by side, distance, elevation gain/loss, color, tags, source filename, elevation profile. No ATES or technical difficulty fields on tracks.

The total/moving display reads "Total: 6h 12m · Moving: 4h 47m" (using `format.ts` duration helpers). When timestamps are unavailable both fields render "—".

**Acceptance criteria**:
- All track-specific fields display correctly
- Total time and moving time render as separate values; tracks without timestamps show "—" for both
- Elevation profile works
- Edit and delete work

### Task 3.7 - Layer panel counts

Update the Routes and Tracks count badges in the Layer panel to show the actual count of stored entities.

**Acceptance criteria**:
- Counts update immediately after import or delete
- Counts are accurate

---

## Phase 4 - Waypoints

**Goal**: Waypoints can be created by clicking the map, displayed with category icons, and edited via detail panel.

### Task 4.1 - Waypoint placement mode

Add an "Add Waypoint" button (Layer panel or floating action button on the map). Clicking it dispatches `startWaypointPlacement()`. The map subscribes to `PlacementState`: while placement is active, the cursor changes to a crosshair with a pin icon, and a dismissible banner appears ("Click the map to place a waypoint. Press Escape to cancel.").

Clicking the map dispatches `completePlacement(lat, lng)`, which transitions the panel to `create` mode for a waypoint with the lat/lng pre-filled. ESC fires `cancelPlacement` (handled by the global ESC hook from Task 2.5).

**Acceptance criteria**:
- Placement mode activates and deactivates correctly via the named actions
- ESC cancels placement
- Clicking the map in placement mode opens the create form with lat/lng pre-filled
- Map cursor and banner are driven entirely by `PlacementState`, not by ad-hoc local state

### Task 4.2 - Waypoint creation form

The waypoint creation form (in the detail panel) contains: name (required), description, category picker (dropdown with icon preview), tags, elevation (auto-filled if terrain elevation is queryable, otherwise blank). Save creates the waypoint and drops it on the map. Cancel discards.

**Acceptance criteria**:
- All fields save correctly
- Category picker shows all categories with icons
- Waypoint appears on map immediately after save

### Task 4.3 - Waypoints layer

Implement `WaypointsLayer.tsx`. Render waypoints as MapLibre symbol layers using category icons. Use a custom icon set (SVG icons compiled to a MapLibre sprite, or individual images added via `map.addImage()`). Each category has its color from the constants in DATA-MODEL.md.

**Acceptance criteria**:
- All waypoint categories render with distinct icons
- Icons are visible over satellite and topo basemaps (use a white halo/outline)
- Layer toggle shows/hides all waypoints

### Task 4.4 - Waypoint detail panel

Clicking a waypoint marker dispatches `openEntity('waypoint', id)`. The detail panel shows name, description, category, elevation, coordinates, tags. Edit and delete actions follow the panel state machine (`editCurrent` to enter edit mode; the form's Save writes through and returns to view; Cancel returns to view without writing).

Dragging the marker on the map updates the waypoint's coordinates: on drag-end, write the new lat/lng through the storage layer (and update `updated_at`).

**Acceptance criteria**:
- Detail panel shows all fields
- Edit saves correctly
- Delete removes with confirmation
- Drag to reposition updates coordinates in storage and persists across reload

### Task 4.5 - Waypoint count badge

Update the Waypoints count badge in the Layer panel.

**Acceptance criteria**:
- Count is accurate and updates on add/delete

---

## Phase 5 - Photos

**Goal**: Photos can be uploaded, pinned to the map, viewed as thumbnails, and opened in a full viewer.

### Task 5.0 - Photo model simplification and storage prep

Design decisions taken in planning (2026-10-26); these supersede the earlier subject/camera wording in this phase:

1. **One position per photo, the camera position.** The subject/camera split is removed. `lat`/`lng`/`elevation_m` mean "where the photo was taken". Migration `2.sql` copies any `camera_*` values into `lat`/`lng`/`elevation_m` and drops the `camera_*` columns. `bearing` stays, so a future direction arrow on the pin has its data.
2. **Bearing comes from EXIF `GPSImgDirection` when present.** The form prefills it when available and accepts manual input otherwise. A compass rose shows the value, and clicking the rose sets it.
3. **The pin can be dragged in create and edit modes only.** While a photo's panel is in `create` or `edit`, a draggable marker sits at the draft position, and edit mode also takes typed lat/lng. In view mode the position is locked. Thumbnails in the clustered layer can be clicked but not dragged.
4. **Stored full-size JPEG is capped at 4096 px on the longest edge**, at quality 0.9 (`PHOTO_MAX_EDGE_PX`, `PHOTO_JPEG_QUALITY`).
5. **New `StorageProvider.updatePhotoMetadata(photo)`.** It rewrites only the row and tags. `usePhotosStore.update()` stops re-reading and re-writing the blobs.
6. **New dependency: `exifr@7.1.3`** (MIT, zero runtime dependencies; approved 2026-10-26).

**Acceptance criteria**:
- DB migrates v1→v2 preserving photos
- `Photo` has no `camera_*` fields
- `updatePhotoMetadata` exists on both providers
- `exifr` installed

### Task 5.1 - Photo placement mode and EXIF processing

Add an "Add Photo" button. Clicking it opens a file picker. Reject HEIC files with a guidance message ("HEIC is not supported. On iPhone: Settings → Camera → Formats → Most Compatible") and abort the import.

For accepted JPEG/PNG files, run the import pipeline from `ARCHITECTURE.md`:
1. Read EXIF via `exifr`: orientation, GPS, GPSImgDirection, GPSAltitude, DateTimeOriginal.
2. Decode with the browser applying EXIF orientation → canvas → re-encode JPEG with EXIF stripped.
3. Generate a thumbnail (max 128px on the longest edge).
4. Dispatch `startPhotoPlacement(blob, exif)`.

Branching by EXIF GPS:

- **EXIF GPS present**: fly the map to the GPS position, then immediately dispatch `completePlacement(lat, lng)`. The detail panel opens in `create` mode with the pin draggable. Bearing/elevation/taken_at are prefilled from EXIF.
- **EXIF GPS absent**: stay in placement mode. A thumbnail-of-the-photo follows the cursor; the instruction banner reads "Click the map where this photo was taken. Press Escape to cancel." Clicking dispatches `completePlacement(lat, lng)`.

ESC cancels placement (global ESC hook).

**Acceptance criteria**:
- File picker opens on button click; HEIC files are rejected with the guidance message
- An imported JPEG with EXIF orientation displays upright in the preview and on save
- An imported JPEG with EXIF GPS auto-flies the map and drops the pin at the GPS position; bearing/elevation/taken_at are prefilled
- An imported JPEG without EXIF GPS uses thumbnail-follow-cursor placement
- ESC cancels and discards the selected photo
- Saved photo blob in OPFS contains no EXIF

### Task 5.2 - Photo creation form

The photo creation form (panel `create` mode for a photo) contains:
- Name (required)
- Description
- Bearing (0-359° number input with a compass rose visual helper) — prefilled from EXIF when available
- Tags
- Taken-at date (date picker) — prefilled from EXIF when available
- Elevation (prefilled from EXIF altitude, else terrain)
- Location: lat/lng of the pin (drag the pin to adjust)

The photo preview is shown alongside the form. The user can drag the pin on the map at any time during creation; the create form's lat/lng update live.

Save stores the full-size blob and thumbnail in OPFS and writes the metadata row to SQLite. After save, the panel transitions to `view` mode for the new photo.

**Acceptance criteria**:
- All fields save correctly, including bearing, elevation and taken_at
- Blob and thumbnail are stored in OPFS
- Photo appears on map (at its position) immediately after save
- Cancel discards both the form state and the un-saved blob

### Task 5.3 - Photos layer with clustering

Implement `PhotosLayer.tsx` per the layer architecture in `ARCHITECTURE.md`. The Photos source uses native MapLibre clustering (`cluster: true`, `clusterMaxZoom: 13`, `clusterRadius: 50`, both from `PHOTO_CLUSTER` constants). Three layers:

- `photos-clusters` — circle layer, filtered to features with `point_count`. The circle's color and radius scale with `point_count`.
- `photos-cluster-count` — text layer rendering `point_count` on top of the cluster.
- `photos-thumbnails` — symbol layer, filtered to features without `point_count`. Each photo's thumbnail (loaded via `getPhotoThumb` and registered with `map.addImage`) is the symbol icon, ~48px on the map, with a subtle white border and drop shadow.

Clicking a cluster eases the map to the cluster's expansion zoom. Clicking a thumbnail dispatches `openEntity('photo', id)`.

The thumbnails are placed at the photo's position (`lat`/`lng`).

**Acceptance criteria**:
- At low zoom (≤13), clusters render as count badges
- At high zoom (>13) and for un-clustered points, individual thumbnails render at the photo's position
- Clicking a cluster zooms in (cluster splits naturally)
- Clicking an individual thumbnail opens its detail panel
- Layer toggle shows/hides every photos-* layer in concert
- Performance is acceptable with 100+ photos in the dataset

### Task 5.4 - Photo viewer

Clicking a photo thumbnail dispatches `openEntity('photo', id)`. The detail panel shows:
- Full-resolution photo (scrollable if larger than panel)
- Name, description
- Bearing (with a compass indicator)
- Date taken
- Location (lat/lng; editable in edit mode by typing or dragging the pin)
- Elevation
- Tags
- Edit button (transitions panel to `edit` mode via `editCurrent`)
- Delete button (removes both the full-size blob and the thumbnail from OPFS plus the row from SQLite, with confirmation)

There is no "associate with route/track" UI — the data model has no such links.

**Acceptance criteria**:
- Full photo loads and displays correctly
- All metadata shows correctly
- Edit saves correctly
- Dragging the pin in edit mode and saving updates `lat`/`lng` in storage
- Delete removes the full blob, thumbnail, and metadata

### Task 5.5 - Photo count badge

Update the Photos count badge in the Layer panel.

**Acceptance criteria**:
- Count is accurate and updates on add/delete

---

## Phase 6 - Polish and MVP Completion

**Goal**: Tag filtering, UX polish, PWA manifest, export/import working end to end.

### Task 6.1 - Tag management

Add a tag management section to the Settings panel: create tags (name + color), rename tags, and delete tags. Show a count of how many entities reference each tag (computed from `entity_tags`).

Color input validates against `/^#[0-9a-fA-F]{6}$/` at the form boundary; invalid values are rejected before save.

Deleting a tag automatically removes its rows from `entity_tags` via the `ON DELETE CASCADE` foreign key — no application-level cleanup is needed. Affected entities' `tags` arrays will reflect the deletion the next time they're loaded. Show a confirmation prompt when the tag is in use (e.g. "Tag 'Steep' is used by 7 entities. Delete?"). Includes a `TagPicker` in every entity edit form and the waypoint/photo create forms (tag assignment; needed by QA step 7).

**Acceptance criteria**:
- Tags can be created, renamed, and deleted from Settings
- Invalid hex colors are rejected before save
- Tags used by entities show a confirmation before deletion
- Deleting a tag removes its `entity_tags` rows automatically (verified by re-reading affected entities)
- Tag colors render correctly as pills throughout the app

### Task 6.2 - Tag filtering

Add a tag filter to each layer row in the Layer panel: a multi-select dropdown of all tags. When one or more tags are selected for a layer, only entities with at least one matching tag are shown on the map. A "clear filter" button resets to show all.

**Acceptance criteria**:
- Filtering by tag correctly shows/hides entities on the map
- Multiple tags selected = OR logic (show if any tag matches)
- Clear filter restores all entities
- Filter state is per-layer and independent

### Task 6.3 - Global search

Implement the Search panel. A text input searches across names and descriptions of all entity types. Results are grouped by type (Routes, Tracks, Waypoints, Photos). Clicking a result flies the map to that entity and opens its detail panel.

**Acceptance criteria**:
- Search returns results from all entity types
- Results grouped and labeled by type
- Clicking a result centers the map on the entity
- Empty state shown when no results

### Task 6.4 - Export and import (ZIP backup)

Implement `src/utils/backup.ts` using `fflate` for streaming ZIP read/write. Wire up the export/import buttons in Settings.

**Export** produces `couloir-backup-{YYYY-MM-DD}.zip` containing:
- `manifest.json` — `BackupManifest` (bundle_version, app_version, exported_at, photo_count, total_size_bytes)
- `metadata.json` — `ExportBundle` (entities, tags, entity_tags rows)
- `photos/{id}.jpg` — one full-size blob per photo
- `photos/{id}_thumb.jpg` — one thumbnail per photo

Before triggering the download, show the estimated bundle size (sum of photo `file_size_bytes` plus a small overhead) and a "Continue?" confirmation.

**Import** reads a user-supplied ZIP, validates the manifest's `bundle_version`, and calls `importAll(bundle, photos, thumbs)`. If `photos/{id}_thumb.jpg` is missing for any photo, regenerate the thumbnail from the full-size blob during import. Show a confirmation dialog before applying ("Restore from backup? Existing entities will be updated when the backup's data is newer; new entities will be added.").

**Acceptance criteria**:
- Export downloads a valid ZIP with manifest, metadata, full-size blobs, and thumbnails
- Pre-export size estimate is shown and reasonably accurate
- Import reads the ZIP and restores entities and blobs into OPFS
- Re-running import on the same bundle is idempotent (no duplicates, no conflicts)
- Importing a bundle missing thumbnails regenerates them on the fly
- Confirmation dialog appears before applying the import

### Task 6.5 - PWA manifest and icons

Configure `vite-plugin-pwa`. Add `manifest.json` with: name "Couloir", short name "Couloir", theme color dark, background color dark, display standalone. Generate app icons at 192px and 512px (a simple mountain/couloir glyph on dark background). Configure Workbox for app shell caching.

**Acceptance criteria**:
- App is installable from Chrome/Safari "Add to Home Screen"
- App icon appears correctly on home screen
- App loads offline after first visit (app shell cached)

### Task 6.6 - Mobile layout

Audit and fix the layout on a 375px wide screen (iPhone SE baseline). The map must fill the full screen. The sidebar becomes a bottom sheet on mobile (slides up from the bottom). The detail panel appears as a bottom sheet rather than a side panel. Map controls reposition to not overlap with the bottom sheet handle.

**Acceptance criteria**:
- App is usable one-handed on a 375px screen
- Bottom sheet opens and closes smoothly
- Map is not obscured when panels are closed
- No horizontal scroll

### Task 6.7 - Empty states and onboarding

Add empty states for each layer when no data exists. For a brand new install with no API key set, show a welcome screen overlaying the map with two steps: (1) enter Maptiler API key, (2) import your first GPX. Include a link to the Maptiler free tier signup.

**Acceptance criteria**:
- Each layer panel row shows a helpful empty state message when count is 0
- Welcome screen appears on first launch (no API key)
- Welcome screen does not appear after API key is set

### Task 6.8 - Final QA pass

Run through the full workflow end to end:
1. Fresh install - welcome screen appears
2. Enter API key - map loads in 3D
3. Import a GPX route - appears on map, detail panel opens, elevation profile renders
4. Import a GPX track - appears on map with different style
5. Add a waypoint by clicking - form opens, waypoint appears with correct icon
6. Add a photo - pin placed, thumbnail visible on map, viewer opens on click
7. Create a tag, apply to a route and a photo
8. Filter routes layer by tag - only tagged route shows
9. Search for the route by name - result appears, clicking flies to it
10. Export data - ZIP backup downloads (manifest + metadata + full-size photos + thumbnails)
11. Delete all data, import the ZIP - all entities and photos restored
12. Toggle terrain off and on - works correctly
13. Switch basemaps - all three load without errors
14. Resize to mobile width - layout adapts correctly

**Acceptance criteria**:
- All steps above complete without errors
- No console errors during normal use
- App feels fast and responsive throughout

---

## Phase 7 - Slope Angle Overlay

**Goal**: A toggleable overlay that shades terrain by slope angle in the standard avalanche bands, computed in the browser from the Maptiler terrain-rgb tiles already used for 3D terrain. No new dependencies.

### Task 7.0 - Confirm DEM tile facts

Fetch the Maptiler terrain-rgb-v2 `tiles.json` and one tile with a real key. Confirm the tile URL template, pixel size, max zoom and elevation encoding.

**Acceptance criteria**:
- Tile size, max zoom and encoding recorded in the plan; constants adjusted if they differ from expectations

### Task 7.1 - Slope maths and colour bands

Pure functions: decode terrain-rgb to elevations, ground metres per pixel for a tile, slope in degrees (Horn's method with extrapolated edges), and colouring into bands 12–24°, 25–29°, 30–34°, 35–39°, 40–44°, 45°+.

**Acceptance criteria**:
- A tilted plane yields the exact slope at every pixel including edges and corners
- Slopes below 27° are transparent; each band maps to its colour

### Task 7.2 - Slope tile protocol

Register a `slope://` MapLibre protocol that fetches the matching DEM tile, computes slope, and returns a coloured PNG. Uses the `tiles.json` template (fetched once per key), passes the abort signal through, and returns a transparent tile for missing DEM tiles.

**Acceptance criteria**:
- Unit tests cover URL parsing, template caching and retry, 404 vs other errors, and the colours it produces
- Tiles render in the browser

### Task 7.3 - Slope UI state

Add a slope on/off setting (default off) and an opacity setting (0.2–1, default 0.6) to the UI store, both saved in `localStorage`.

**Acceptance criteria**:
- Defaults, clamping, persistence and restoring on load are covered by tests

### Task 7.4 - Slope layer

A `SlopeLayer` component adds the raster source and layer under basemap labels and under all Couloir layers, re-adds them after basemap switches, and reacts to the on/off and opacity settings. Hidden below zoom 10.

**Acceptance criteria**:
- Overlay sits under labels and routes/tracks/waypoints/photos on every basemap
- Toggling and opacity changes apply live without re-adding the layer

### Task 7.5 - Slope controls and legend

Extend `TerrainControl` with a "Slope angle" switch, an opacity slider, a band legend with an accuracy caveat, and a "Zoom in to see slope" hint below zoom 10.

**Acceptance criteria**:
- Controls and legend work and fit at 375 px width
- Legend colours match the overlay

### Task 7.6 - Docs and browser QA

Update `ARCHITECTURE.md` and `SPEC.md`. Run the browser QA checklist in the plan: placement in the layer stack, seams, 3D drape, basemap switching, zoom limits, persistence, per-tile timing, ocean tiles, mobile.

**Acceptance criteria**:
- All QA steps pass with no console errors
- Docs describe the slope pipeline and layer

---

## Phase 8 - Server Storage

**Goal**: Move data out of browser OPFS onto a self-hosted server: one Docker container on Unraid serving the SPA and a JSON/blob API, backed by SQLite and photo files on a volume, so Couloir works from any computer and a lost browser profile can't lose data. Server-authoritative and online-only; offline is deferred. New deps: `hono`, `@hono/node-server`, `@types/node` (approved). `wa-sqlite` is removed.

### Task 8.0 - Spike: toolchain compatibility

Prove `node:sqlite` under Vitest and the Vite SSR build, the bundled server starting, and the Hono app mounted as Vite dev middleware.

**Acceptance criteria**:
- Findings recorded in the plan; fallbacks chosen if any seam fails

### Task 8.1 - Extract SqlStorageProvider and the contract suite

Lift the SQL logic out of `OPFSStorageProvider` into `SqlStorageProvider` over a `SqlBackend` interface, lift `ensureSchema` into a shared module, and turn the memory tests into a reusable `storageContract` suite.

**Acceptance criteria**:
- No behaviour change; OPFS app still works
- Contract suite passes against `InMemoryStorageProvider`

### Task 8.2 - Node backend

`NodeSqlBackend` over `node:sqlite` (WAL, foreign keys) and the filesystem (atomic writes, path containment), running the shared migrations.

**Acceptance criteria**:
- Contract suite passes against `SqlStorageProvider` on the node backend

### Task 8.3 - HTTP API

Hono app exposing every `StorageProvider` method under `/api`, plus health, config and multipart import. IDs validated before any filesystem access.

**Acceptance criteria**:
- Round-trip, 400/404, traversal, header and multipart tests pass

### Task 8.4 - HttpStorageProvider

Browser `StorageProvider` over `fetch`, with an injectable fetch function.

**Acceptance criteria**:
- Contract suite passes end-to-end: HttpStorageProvider → in-process Hono app → SQL → disk
- Server-down and schema-ahead errors are clear

### Task 8.5 - Wire the app to the server

Production server entry (static + SPA fallback + graceful shutdown), dev middleware plugin, `main.tsx` switch, `newId()` insecure-context fallback, server-provided Maptiler key, PWA API denylist, build/start scripts.

**Acceptance criteria**:
- `npm run dev` and `npm run build && npm start` both serve a working app backed by `./data`
- Two tabs work at once

### Task 8.6 - Remove OPFS

Tag `last-opfs`, delete the OPFS provider, worker and wa-sqlite, and update the Settings storage copy.

**Acceptance criteria**:
- Tests, typecheck and build green; no OPFS/wa-sqlite code left

### Task 8.7 - Server backups

Daily and on-startup `VACUUM INTO` snapshots with retention, plus a DB snapshot download endpoint.

**Acceptance criteria**:
- Snapshot and prune tests pass

### Task 8.8 - Docker, CI and Unraid

Multi-stage Dockerfile, GHCR publish workflow, Unraid template, and `docs/DEPLOY.md` covering migration and HTTPS options.

**Acceptance criteria**:
- Image runs on Unraid; data survives a container restart; backups appear on the volume

### Task 8.9 - Data migration and end-to-end QA

Move existing data via ZIP export/import and run the full browser QA checklist against the server, including plain-HTTP LAN access.

**Acceptance criteria**:
- Existing library fully present on the server; QA checklist passes with no console errors

### Task 8.10 - Docs

Update `ARCHITECTURE.md`, `DATA-MODEL.md`, `AGENTS.md`, `SPEC.md` and the backlog for the server architecture.

**Acceptance criteria**:
- Docs describe the server, API, storage layout, backups and deployment; no stale OPFS guidance

---

## Phase 9 - Aspect Overlay

**Goal**: Shade terrain by the direction it faces, from the same DEM tiles and pipeline as the slope overlay, and slim down the map's terrain control.

### Task 9.1 - Aspect overlay

Compute aspect from the shared Horn gradient, colour it in eight compass sectors (transparent below 12°), and serve it over an `aspect://` protocol sharing the slope loader. Replace the slope switch with an Off / Slope / Aspect picker and a compass-rose legend. Move the overlay opacity slider to Settings and drop the exaggeration slider from the map control (Settings already has it).

**Acceptance criteria**:
- Unit tests cover aspect bearings, sector colouring, the shared loader and the overlay picker
- Only one overlay shows at a time; the choice and opacity persist

### Task 9.2 - Browser QA

Check on a real map: a north-facing bowl shades red and a south face teal, the legend matches, switching overlays and basemaps works, the control fits at 375 px.

**Acceptance criteria**:
- Aspect colours match known terrain with no console errors

---

## Phase 10 - Waypoint Icons and Colours

**Goal**: Each waypoint can have its own icon (parking, skier, camp, cabin, …) and colour, picked from a curated set of Material Symbols. Waypoints without overrides look like their category.

### Task 10.1 - Icon catalogue

Vendor about 28 Material Symbols (Rounded, filled, Apache 2.0) as SVG path data via a pinned fetch script. No icon package. Define the `WaypointIcon` catalogue, the colour swatches, and a real pictogram for each category.

**Acceptance criteria**:
- Every catalogue icon has path data and vice versa; licence file committed; no new dependency

### Task 10.2 - Waypoint icon field

Add a nullable `icon` column (migration 3) and `Waypoint.icon` across every storage provider. Unknown names read as `null`; pre-Phase-10 ZIP imports get `null`.

**Acceptance criteria**:
- Contract suite covers the icon round-trip, overwrite, export and legacy import

### Task 10.3 - Render icon and colour on the map

Draw a disc in the resolved colour with a white glyph, generated on demand through `styleimagemissing` (`wp:<icon>:<HEX>` ids, 2× pixel ratio). This also makes the existing colour override visible for the first time.

**Acceptance criteria**:
- Unit tests cover style resolution, image ids and the layer's image handler; overrides and category defaults both render

### Task 10.4 - Icon and colour picker

A shared `WaypointStyleFields` (icon grid with a category-default option, swatches plus custom hex) in the create and edit forms, and a badge in the waypoint view.

**Acceptance criteria**:
- Icon and colour can be set when creating and editing, and reset to the category default; fits at 375 px

### Task 10.5 - Docs

Update `DATA-MODEL.md`, `ARCHITECTURE.md`, `SPEC.md` and `AGENTS.md` for the icon field, `src/icons/` and the vendoring rule.

**Acceptance criteria**:
- Docs describe the icon field, catalogue, image ids and how to add an icon

### Task 10.6 - Browser QA

Check on a real map: overrides and defaults render, survive a basemap switch and a ZIP round-trip, and the picker works at 375 px.

**Acceptance criteria**:
- Icons and colours render crisply over topo and satellite, with no console errors

---

## Phase 11 - Photo Markers

**Goal**: Photos stop covering the map with 48 px thumbnails. Each photo is a small blue dot; zoomed in, a photo with a bearing shows which way the camera faced.

### Task 11.1 - Dots and bearing arrows

Replace the clustered thumbnail layers with an unclustered `photos-dots` circle layer (blue, white ring, radius growing from zoom 10 to 14) and a `photos-arrows` symbol layer (from zoom 14, only features with a `bearing`) drawing one generated arrowhead image rotated by the bearing and aligned to the map. Drop thumbnail decoding from the layer and the `PHOTO_CLUSTER` constants.

**Acceptance criteria**:
- Unit tests cover the bearing property, the layer specs, the arrow image and click-to-open

### Task 11.2 - Browser QA

**Acceptance criteria**:
- Zoomed out: small blue dots, no clusters or thumbnails
- From zoom 14: arrows point the photo's bearing, stay correct when the map is rotated or pitched, and photos without a bearing have none
- Clicking a dot opens the photo; arrows and dots survive a basemap switch

---

## Phase 12 - ATES Terrain Ratings

**Goal**: Import Avalanche Canada ATES ratings (the per-area KMZ downloads from the Trip Planner) and show them as Simple/Challenging/Complex zones on the map, switchable on top of the slope or aspect overlay.

### Task 12.1 - KMZ parser

Unzip with `fflate` and read the KML with `DOMParser`. The ATES class comes from each placemark's `styleUrl`, or from the `Class N – …` folder name as a fallback. Keep zones, ATES lines, the area boundary, avalanche paths and decision points; drop POIs and access routes. Test fixtures are synthetic.

**Acceptance criteria**:
- Unit tests cover every class, holes, MultiGeometry, skipped zones, dropped features and bad input; no new dependency

### Task 12.2 - ATES area storage

Migration 4 adds `ates_areas` (geometry as a GeoJSON FeatureCollection). Add `getAtesAreas`, `saveAtesArea` and `deleteAtesArea` to every provider and `/api/ates-areas`. Re-importing an area with the same name replaces it in place.

**Acceptance criteria**:
- The contract suite covers the round-trip, replace and delete on every provider

### Task 12.3 - ATES areas in backups

`ExportBundle.ates_areas`, `BUNDLE_VERSION = 2`. Version 1 bundles still restore.

**Acceptance criteria**:
- Contract tests cover export, legacy import and newer-wins merge

### Task 12.4 - ATES map layer

A GeoJSON source with class-coloured fills, outlines, ATES lines, the area boundary, avalanche paths and decision points. The layer goes above the slope and aspect rasters and below Couloir layers, with Avalanche Canada attribution. It has persisted `atesEnabled` and `atesOpacity` settings, and click popups that never take priority over routes, tracks, waypoints or photos.

**Acceptance criteria**:
- Unit tests cover layer data, specs, visibility, opacity and popup priority

### Task 12.5 - ATES controls, legend and area management

An ATES switch and legend (with the exposure-not-danger caveat) in the terrain control. A Settings section to import, list, zoom to and delete areas, plus the opacity slider. Dropping a `.kmz` on the map imports it.

**Acceptance criteria**:
- Import, replace, delete and error toasts work; fits at 375 px

### Task 12.6 - Docs

Update `DATA-MODEL.md`, `ARCHITECTURE.md`, `SPEC.md` and `AGENTS.md` for the ATES types, table, API, layers, backup format and the "user-imported KMZ only" rule.

**Acceptance criteria**:
- Docs describe the import pipeline, storage, layer stacking and bundle v2

### Task 12.7 - Browser QA

Import a real KMZ and check zone alignment against the Trip Planner, stacking with slope, popups, basemap switches, re-import, the ZIP round-trip and drag and drop.

**Acceptance criteria**:
- ATES zones render correctly over topo and satellite with no console errors

---

## Post-MVP Backlog

These are confirmed future features, not part of the MVP:

- Bearing cone / FOV footprint visualization for photo pins
- ~~Slope angle shading overlay (derived from Maptiler DEM)~~ → Phase 7
- ~~Aspect shading layer~~ → Phase 9
- Offline use in the field: cache library data (`/api` GETs) and map tiles (Workbox), or local-first sync if editing offline matters
- ~~Cloud sync via PowerSync or ElectricSQL~~ → superseded by Phase 8 (self-hosted server)
- ~~Photo blob sync to S3 / MinIO~~ → superseded by Phase 8 (photos as files on the server)
- ~~Multi-user support with auth (forward-auth `Remote-User` header + filtering by `user_id`)~~ → Phase 23 (sign-in on BetterAuth) and Phase 24 (private libraries)
- Stale-write detection: `409` when another computer changed the item since it was loaded
- Capacitor wrapper for native iOS/Android
- Waypoint import from GPX `<wpt>` elements
- Route/track export back to GPX
- Print view / PDF export of route with map and elevation profile
- Bulk tag operations
- Route comparison (overlay two routes on the same elevation profile)
