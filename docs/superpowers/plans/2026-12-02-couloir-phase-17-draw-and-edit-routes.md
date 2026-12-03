# Phase 17 — Draw and Edit Routes

GitHub issue #28. Every route today comes from a GPX file made in another
tool. This phase lets a route be drawn on the map in Couloir, and lets the
line of any existing route (drawn or imported) be reshaped.

## Decisions

Agreed with the user on 2026-12-02:

- **Clicked points plus a filled-in line.** The user places *control points*.
  Between each pair the line is filled in with points every
  `DENSIFY_STEP_M` (20 m), each with its elevation from the DEM, so the
  profile and gain/loss follow the ground rather than jumping between clicks.
  The route remembers which of its points are control points, so editing
  shows handles only on those.
- **Draw new routes and edit existing ones, imports included.** An imported
  route has no control points; when its line is first edited, control points
  are chosen by simplifying the line (Douglas–Peucker), and **the original
  points between two control points are kept until one of those two control
  points moves**. Only the segments next to a moved, inserted or removed
  control point are regenerated, so editing one corner of a GPX route doesn't
  flatten the rest of it.
- **Elevations from the Maptiler DEM tiles, fetched directly** (as the slope
  overlay does), at zoom `DEM_SAMPLE_ZOOM` (12, about 12 m per pixel at
  50° N on 512 px tiles, finer than the ~30 m DEM itself; one tile covers
  about 6 km, so a day's route needs only a few), with bilinear interpolation and a small
  in-memory tile cache. Works with 3D terrain off and away from the viewport.
  The same sampler will serve #29 (slope along a route) and #31 (aspect and
  elevation summary).

Made while planning:

- **Storage:** one new nullable column, `routes.control_indices` (JSON array
  of indices into `geojson.coordinates`, ascending, first `0`, last
  `length - 1`). `null` means "no control points recorded" (every imported
  route, and every route from an older backup). Migration 6. No change to the
  `StorageProvider` interface, the API or the backup bundle shape beyond the
  new field on routes.
- **`BUNDLE_VERSION` stays 3.** An older build restoring a newer backup just
  drops the field, which is harmless (it re-derives control points when that
  route is next edited). A missing field restores as `null`.
- **Replacing a route from a re-imported GPX** (duplicate prompt → Replace)
  sets `control_indices` to `null`: the geometry is the file's again.
- **Converting** a route to a track drops `control_indices`; a track converted
  to a route gets `null`.
- **Drawn routes:** `source_hash` is `drawn:<uuid>` (never collides with a
  file hash, so it never triggers the duplicate prompt), `source_filename` is
  `null`, and the detail panel's Source reads "Drawn in Couloir". Editing an
  imported route's line keeps its `source_hash`, so re-importing the original
  file still offers Replace.
- **Stats are recomputed on save** with the same functions the GPX parser uses
  (`lineDistanceMeters`, `elevationGainLoss`).
- **Drawing is a placement mode**, `placement: { mode: 'route' }`, so the
  existing guards in every entity layer (no entity clicks, no pointer cursor
  while placing) apply unchanged. The drawing itself (control points,
  segments, undo history, the route being edited) lives in its own store,
  `useRouteDrawStore` (`src/store/routeDraw.ts`), like the Munter calculator.
- **Panel:** a `RouteDrawPanel` takes the right-hand panel slot while drawing
  (`App.tsx` renders Munter, else Draw, else the detail panel). It shows
  distance, gain, loss and a Munter estimate (Skiing, current split
  threshold), the elevation profile, Undo / Redo, Remove point (when one is
  selected), Reverse, Cancel and Save. For a new route, Save shows the normal
  route fields (name, description, colour, ATES, technical difficulty,
  folder, tags) in the same panel before writing; for an existing route, Save
  writes the new line straight away and returns to its detail panel.
- **Map interaction** (`src/map/draw/`):
  - Click or tap the map: add a control point at the end of the line.
  - Drag a control point to move it.
  - A midpoint handle sits halfway along each segment; dragging or clicking
    it inserts a control point there.
  - Click or tap a control point to select it; Delete / Backspace or the
    panel's Remove point removes it.
  - Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z (or Ctrl+Y) undo and redo; also buttons.
  - Esc: deselects a selected point first, then acts as Cancel. Cancel asks
    "Discard changes?" when there are unsaved changes.
  - Handles are MapLibre `circle` layers on one GeoJSON source
    (`route-draw-source`), larger on coarse pointers (touch). Dragging uses
    `mousedown`/`touchstart` on the handle layers, calls the MapLibre event's
    `preventDefault()` so the gesture doesn't pan the map, and commits on
    release; a drag that moves less than 3 px is a click.
  - While a route's line is being edited, `RoutesLayer` leaves that route out
    so it isn't drawn twice.
- **Pending elevations.** A regenerated segment is drawn straight away with
  elevations interpolated from its two ends, marked pending, and replaced
  when the DEM samples arrive. Results for a segment that has changed again
  since are discarded (each segment carries a version). Save waits for
  pending samples. A failed sample (no key, network error, outside coverage)
  leaves the interpolated values and shows a one-line warning in the panel.
- **Simplification for imported routes:** Douglas–Peucker on horizontal
  distance (metres, local equirectangular projection) with a 15 m tolerance,
  raised step by step until there are at most `MAX_INITIAL_CONTROLS` (200)
  control points. Endpoints are always control points.
- **Entry points:** a **Draw** button in the sidebar (beside Time), and an
  **Edit line** button on the route detail panel (beside Edit). Tracks have
  no Edit line; convert a track to a route first.
- **Not in this phase:** snapping to existing tracks or trails, adding points
  at the start of the line (use Reverse), splitting or joining routes,
  editing track geometry, freehand drawing.
- **No new dependencies.** Two new UI icons: `draw` (sidebar) and `polyline`
  (Edit line). Run `node scripts/fetch-material-symbols.mjs` after adding them.

## Tasks

- [x] 17.1 Data model: `control_indices` on routes, migration 6
- [x] 17.2 DEM sampler
- [x] 17.3 Line model: control points, segments, densify, simplify, edits
- [x] 17.4 Draw store: session, undo/redo, async elevations, save
- [x] 17.5 Map layer and interaction
- [ ] 17.6 Draw panel, entry points and save form
- [ ] 17.7 Docs
- [ ] 17.8 Browser QA (user)

---

### 17.1 Data model: `control_indices` on routes, migration 6

- [x] `Route.control_indices: number[] | null` in `src/types/index.ts`.
- [x] `src/storage/migrations/6.sql`:
      `ALTER TABLE routes ADD COLUMN control_indices TEXT;` and
      `SCHEMA_VERSION = 6` in `migrations/index.ts` (plus the migrations test).
- [x] `sqlProvider.ts`: add the column to `INSERT_ROUTE_SQL`, `routeToRow`
      (`JSON.stringify` or `null`) and `rowToRoute` (parse; anything that
      isn't an ascending array of integers starting at 0 and ending at the
      last index reads as `null`). Backup import of a route without the field
      writes `null`.
- [x] Every place that builds a `Route` literal: GPX import (new route and the
      Replace patch → `null`), `convertLine.ts` (track → route `null`),
      `devConsole.ts`, the contract suite's `buildRoute`, test fixtures.
- [x] Contract tests: `control_indices` round-trips; `null` round-trips;
      a route saved without it (older backup bundle) reads `null`.
- [x] Import test: Replace clears `control_indices`.

### 17.2 DEM sampler

- [x] Move the `tiles.json` template lookup out of `overlayProtocol.ts` into
      `src/map/slope/demTemplate.ts` (`createDemTemplateLookup(fetchFn)`),
      used by both the overlay loader and the sampler. Overlay tests still pass.
- [x] `src/map/dem/demSampler.ts`:
      `createDemSampler({ fetchFn, codec, getKey, zoom?, cacheSize? })` →
      `sample(points: [lng, lat][], signal?): Promise<(number | null)[]>`.
      Groups points by tile, fetches each tile once (in flight requests are
      shared), decodes with `decodeTerrainRgb`, bilinear-interpolates inside
      the tile (clamping at the edge), keeps an LRU of decoded tiles
      (default 48). 204/404 → `null` for those points; other failures reject.
- [x] `src/map/dem/index.ts`: the app's sampler instance, built with
      `browserCodec` and the settings store's key (as `main.tsx` does for the
      overlay protocols).
- [x] Tests (`demSampler.test.ts`) with a fake fetch and codec: correct
      tile/pixel maths at a known point, bilinear interpolation, one fetch per
      tile across calls, LRU eviction, 404 → null, HTTP 500 rejects, abort.

### 17.3 Line model

Pure functions in `src/features/routeDraw/lineModel.ts`, no React or map.

- [x] Types: `DrawLine = { controls: LngLat[]; segments: Segment[] }`, where
      `segments[i]` holds the interior points between control `i` and `i + 1`
      (`[lng, lat, ele][]`), plus each control's elevation, a `pending` flag
      and a `version`.
- [x] `fromRoute(route)`: with valid `control_indices`, split the coordinates
      at them; with `null`, choose controls with `simplifyIndices()` and split
      there (original points kept as segment interiors).
- [x] `toLineString(line)` and `toControlIndices(line)`: flatten back for
      saving.
- [x] `densify(a, b, stepM)`: interior points every `DENSIFY_STEP_M` along
      the straight segment (none when shorter than the step).
- [x] `simplifyIndices(coords, toleranceM, maxControls)`: Douglas–Peucker as
      described in Decisions.
- [x] Edits returning a new `DrawLine` plus the indices of segments that need
      elevations: `appendControl`, `moveControl`, `insertControl(segmentIndex,
      point)`, `removeControl` (joins its two neighbours with one new
      segment), `reverse`.
- [x] `withElevations(line, segmentIndex, version, elevations)`: applies a
      sample result only when the version still matches.
- [x] Tests for each, including: editing one control of an imported route
      leaves every other segment's points identical; removing the first or
      last control; a one-point line; reverse twice is the identity.

### 17.4 Draw store

`src/store/routeDraw.ts`, `useRouteDrawStore`.

- [x] State: `session: null | { kind: 'new' } | { kind: 'edit'; routeId }`,
      `line`, `selected: number | null`, `past` / `future` stacks (capped at
      100), `dirty`, `sampleError: string | null`, `saving`.
- [x] `startNew()` / `startEdit(routeId)`: set the session and
      `placement: { mode: 'route' }` (new `PlacementState` variant), close the
      Munter panel, close the detail panel for a new route.
- [x] Edit actions wrap the line-model edits, push undo history, and request
      elevations for the changed segments and controls from the sampler
      (aborting older requests for the same segment).
- [x] `undo()`, `redo()`, `select()`, `removeSelected()`, `reverse()`.
- [x] `cancel()`: clears the session and placement; reopens the edited
      route's detail panel.
- [x] `saveNew(fields)` / `saveEdit()`: wait for pending samples, build the
      `LineStringZ`, `control_indices`, distance and gain/loss, then
      `useRoutesStore.add` (with `source_hash: drawn:<uuid>`, folder through
      `resolveImportFolderId()` unless chosen in the form) or `update`; then
      end the session and open the route.
- [x] `ui.ts`: `PlacementState` gains `{ mode: 'route' }`;
      `usePlacementMapBinding` ignores it (drawing has its own binding);
      `completePlacement` no-ops for it. `useEscapeKey`: while drawing, Esc
      goes to the draw store (deselect, else cancel with confirm).
- [x] Tests with the in-memory provider and a fake sampler: new route saved
      with the right geometry, control indices, stats, folder and
      `source_hash`; editing an imported route keeps untouched segments and
      its `source_hash`; undo/redo; stale samples ignored; Esc precedence.

### 17.5 Map layer and interaction

`src/map/draw/RouteDrawLayer.tsx` (mounted in `MapView` after `MunterLayer`)
and `src/map/draw/drawInteraction.ts` (pure handlers against a small map
interface, testable with a fake map, like `applyPlacementBinding`).

- [x] One GeoJSON source, layers: line (route colour, solid, a little wider
      than library routes), pending segments dashed, midpoint handles (small,
      hollow), control handles (filled, white ring), selected handle
      (accent). Re-installed on `style.load`, like the other layers.
- [x] `RoutesLayer` filters out the route being edited.
- [x] Interaction: click to append, drag control, drag or click midpoint to
      insert, click control to select, 3 px drag threshold, no map pan from
      a handle press (`preventDefault()`), crosshair cursor on the map, `move`
      cursor over handles; touch equivalents (single finger on a handle
      drags, elsewhere pans the map as usual; tap adds).
- [x] Keyboard: Delete/Backspace (not while focus is in a text field),
      Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl+Y.
- [x] Tests (`drawInteraction.test.ts`) with a fake map: click adds; click on
      a handle selects instead of adding; drag moves and doesn't pan;
      midpoint drag inserts; small movement counts as a click.

### 17.6 Draw panel, entry points and save form

- [ ] `src/features/routeDraw/RouteDrawPanel.tsx` (+ CSS module), in the
      right-hand slot (`App.tsx`). Header "Draw route" / "Edit line: <name>".
      Hint text while empty ("Click the map to start the route"). Metrics,
      Munter estimate (`splitLine` + `totals`, Skiing, the Settings split
      threshold), `ElevationProfile` of the current line, Undo, Redo, Remove
      point, Reverse, Cancel, Save (disabled under two control points or
      while saving). The `sampleError` warning. Compact on mobile.
- [ ] Save for a new route: the route fields (name required, description,
      colour defaulting to `DEFAULTS.route`, ATES, technical difficulty,
      folder defaulting to "New items go to", tags) then Save route / Back.
      Reuse the field components from `RouteEdit` where they are separate,
      or split them out.
- [ ] Sidebar Draw button (`draw` icon) → `startNew()`. Route detail panel
      Edit line (`polyline` icon) → `startEdit(id)`.
- [ ] Route detail Source: "Drawn in Couloir" for `drawn:` hashes.
- [ ] `PlacementBanner` text for route mode ("Drawing a route — click to add
      points, Esc to cancel").
- [ ] Tests (`RouteDrawPanel.test.tsx`): stats update as points are added;
      Save disabled until two points; new-route save creates the route and
      opens it; Edit line saves and returns to the detail panel; Cancel with
      changes asks first.

### 17.7 Docs

- [ ] SPEC.md (Routes: drawing and editing the line), ARCHITECTURE.md (panel
      and placement state, draw store, DEM sampler, map layer list, project
      structure), DATA-MODEL.md (`control_indices`, migration 6), AGENTS.md
      (convention: control points and segment preservation; the DEM sampler
      for terrain lookups), README if it lists features, TASKS.md.

### 17.8 Browser QA (user)

- [ ] Draw a new route on desktop: add, drag, insert from a midpoint, select
      and remove, undo/redo, reverse; profile and stats update; save with
      fields; it appears in the right folder.
- [ ] Edit line on an imported GPX route: handles are a sensible number;
      moving one handle changes only the nearby line; save; the GPX export
      and duplicate re-import (Replace) behave.
- [ ] Phone-width window: tap to add, drag handles, the panel doesn't cover
      the line, pan still works.
- [ ] With 3D terrain off, elevations still fill in.
- [ ] Esc and Cancel behaviour, discard prompt.
- [ ] No console errors.
