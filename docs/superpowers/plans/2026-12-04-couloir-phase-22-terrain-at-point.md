# Phase 22 — Terrain at a Point (Issue #37)

**Goal:** tap empty map to read the terrain there: ground elevation, slope angle (with its slope-band colour) and aspect, plus the coordinates with a copy button. You can check a line against the slope and aspect overlays without guessing colour bands.

## Decisions

1. **Trigger: a plain click or tap on empty map** (chosen 2026-12-04 over long-press and a tool toggle). It does nothing while placing a waypoint or photo or while drawing or editing a route (`placement.mode !== 'idle'`). Clicking a route, track, waypoint or photo still opens that item, and no readout appears.
2. **One click handler, one popup.** The ATES click popup moves into the same handler, so the two popups can't stack:
   - An ATES point of interest, decision point or access route under the click shows its ATES popup as today, with no readout.
   - An ATES zone, or nothing, shows the terrain readout. When ATES is on and a zone is under the point, the readout adds the zone's area name and class (swatch + label), and the ATES-only zone popup goes away.
3. **Data from the DEM sampler**, so it works with 3D terrain off. One `sampler.sample()` call reads the same 3×3 stencil the slope-along-a-line feature uses (`stencilPoints` + `stencilTerrain`, 15 m spacing, z12 DEM). Elevation is the stencil centre.
4. **Aspect.** Shown as compass point plus bearing ("NE · 47°"), with the aspect overlay's sector colour. Under 3° of slope the aspect is DEM noise, so it reads "Flat".
5. **Resolution note.** The readout says "From a ~25 m elevation grid: short steep rolls read gentler." The cell size comes from the z12 pixel size at that latitude (`40075016.686 · cos(lat) / (256 · 2^12)`), rounded to 5 m.
6. **Coordinates** are decimal degrees, 5 places ("49.51234, -116.12345", lat first, as most apps paste). The copy button goes through `copyText()` (works on plain HTTP) and shows "Copied" or "Couldn't copy".
7. **States.** The popup opens at the point straight away with "Reading terrain…" and fills in when the sample resolves. A new click aborts the read in flight. No DEM data → "No elevation data here." Other failures → "Couldn't read the terrain here." (`debug()` logs the error). Nothing is stored. No storage, schema or backup changes.
8. **Rendering.** The popup body is a React component (`TerrainReadout`) mounted with `createRoot` into the popup's DOM node and unmounted when the popup closes. The popup reuses the ATES popup's dark styling (moved into a shared `mapPopup.module.css`). Imported ATES strings are rendered as React text, never HTML.
9. **No new dependencies.**

## Design

- `src/features/terrainPoint/terrainAtPoint.ts` (pure, plus the sampler call):
  - `TerrainAtPoint { lng, lat, elevationM, slopeDeg, aspectDeg | null }`
  - `readTerrainAt(lng, lat, sampler, signal)`: returns `TerrainAtPoint | null`, where null means no DEM data
  - `FLAT_SLOPE_DEG = 3`
  - `demCellSizeM(lat)`
  - `formatLatLng(lat, lng)`
  - `describeAspect(aspectDeg, slopeDeg)`: returns `{ label, color } | null`
- `src/features/terrainPoint/TerrainReadout.tsx` + `.module.css`: props `{ status: 'loading' | 'ready' | 'nodata' | 'error', terrain?, lat, lng, atesZone? }`. Shows rows for elevation, slope (band swatch + "34°", gentle colour under 12°), aspect, and the ATES zone, then the coordinates with copy, then the resolution note.
- `src/map/layers/MapClickPopup.tsx` (renders null, mounted in `MapView`): the single map-wide click handler.
  - Clears the popup it showed before, then skips if not idle.
  - Stands aside when an entity layer was hit.
  - Looks for ATES hits (when `atesEnabled`): a POI, decision point or access route opens `atesPopupContent`; a zone or nothing opens the readout. A zone adds `{ areaName, ates }` to the readout.
  - Owns an AbortController per read and drops stale results.
  - `ENTITY_LAYER_IDS` and the ATES click layers/priority are exported from `AtesLayer.tsx` (or `layerStyles.ts`), and AtesLayer's own click handler and popup are removed. AtesLayer keeps the pointer cursor.
- Tests (Vitest, sampler swapped with `setDemSampler()`, synthetic data only):
  - Maths/formatting: a tilted plane gives a known slope and aspect, flat ground, null cells, cell size, formatting.
  - Readout component: each state, band colour, copy button with `copyText` mocked.
  - Click handler, moved from AtesLayer's click tests and extended: the readout on empty map, skipped in placement and route-draw modes, skipped on entity hits, the ATES POI popup, the zone merged into the readout, abort on a second click, the popup closing and unmounting.

## Tasks

- [x] 22.1 Terrain-at-a-point maths and formatting
- [x] 22.2 TerrainReadout component
- [x] 22.3 One map click handler (readout + ATES popups)
- [x] 22.4 Docs
- [x] 22.5 Browser QA (user)
