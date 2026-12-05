# Phase 21 — Upgrade MapLibre GL JS 4.7 → 6.x (Issue #7)

**Goal:** move `maplibre-gl` from `^4.7.1` to `^6.21.0`, clearing the critical `npm audit` advisory (GHSA-jrc7-96c5-q579, fixed in 5.24.1 / 6.4.1), without changing how the map behaves.

**Reachability:** the advisory is a sanitizer bypass in `DOM.sanitize()`, reached through the attribution control. Couloir's attribution strings are Maptiler's style plus our own constants (`ATES_ATTRIBUTION`, the Open-Meteo credit); nothing user-supplied or imported reaches a source's `attribution`. So it isn't exploitable without a malicious Maptiler style: worth fixing, not an emergency.

**One step to 6.x**, not via 5.x: the breaks that touch Couloir are few and are listed below.

## Breaking changes that touch Couloir

From the 5.0.0 and 6.0.0 changelogs and the v5→v6 migration guide:

| Change | Where | Fix |
|---|---|---|
| ESM only; no default export (6.0) | every `import maplibregl from 'maplibre-gl'` (value and `import type`) | `import * as maplibregl from 'maplibre-gl'`; the test mock already has named exports |
| Bundlers must call `setWorkerUrl()` (6.0) | `main.tsx` | `setWorkerUrl(workerUrl)` from `maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url` |
| `Map` constructor throws `GPUInitializationError` without WebGL2 (6.0) | `MapView.tsx` | catch it and show a message instead of a blank screen |
| `styleimagemissing` is notify-only (6.0) | `WaypointsLayer`, `AtesLayer` | `map.setMissingStyleImageResolver()`; it's one resolver per map, so a small registry (`src/map/missingImages.ts`) lets both layers add handlers |
| `map.transform` removed (6.0) | `navigation.ts` (`transform.tileZoom`), `terrain.ts` (`transform.elevation`) | public API: `queryTerrainElevation()` and `getTerrain().exaggeration` |
| `queryTerrainElevation` returns the real (exaggerated) altitude (5.0) | `terrain.ts` | divide out the exaggeration; no centre offset to add back |
| Typed `get/setPaintProperty`, `setData` loses its 2nd arg, typed events (6.0) | layers | whatever `npm run typecheck` reports |
| Style spec v25 rejects legacy filter syntax (6.0) | layer filters | check our filters are all expressions |

Not affecting us: `on()` returns a `Subscription` (we never chain `on`), nested GeoJSON properties (we never `JSON.parse` feature properties), icon scaling with offset (no `icon-offset`), `zoomLevelsToOverscale` (only vector basemap labels), WebGL1 removal (handled above).

## Tasks

- [x] 21.1 Upgrade the package, namespace imports, worker URL
- [x] 21.2 Missing-image resolver registry for waypoint and ATES icons
- [x] 21.3 Terrain elevation through the public API (`terrain.ts`, `navigation.ts`)
- [x] 21.4 WebGL2 failure message, typecheck fixes, filter check
- [x] 21.5 Build, audit, docs
- [ ] 21.6 Browser QA (user): 3D terrain on/off and the elevation readout, all basemaps, every layer (clustered photos, waypoint icons, ATES icons and popups), slope/aspect/freezing overlays, waypoint and photo-pin dragging, route drawing, search fly-to, mobile layout, no console errors
