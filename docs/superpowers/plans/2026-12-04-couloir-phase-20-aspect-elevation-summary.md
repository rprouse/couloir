# Phase 20 — Aspect and Elevation Summary (Issue #31)

**Goal:** show which aspects and elevation bands a route or track crosses on avalanche terrain, so the line can be read against the aspect/elevation rose in an avalanche bulletin.

**Decision:** build on the Phase 18 samples. Each sample already reads a 3×3 DEM stencil for its slope; the same stencil gives the aspect (Horn's kernel, as in the aspect overlay) and the ground elevation at its centre, so the summary costs no extra tile requests. Only terrain at 12°+ (`ASPECT_MIN_SLOPE_DEG`, the aspect overlay's cut-off) counts.

**Elevation bands** follow the bulletin: below treeline, treeline, alpine. Treeline differs by range, so the two thresholds are one global setting (Settings → Elevation bands, saved in `localStorage` as `couloir_treeline_band`), default treeline 1,900–2,300 m. Per-folder thresholds are left for later.

## Design

- `src/features/slopeProfile/slopeProfile.ts`: `SlopeSample` gains `aspectDeg` (null when flat or no DEM) and `groundM` (DEM elevation at the stencil centre, null without DEM). `stencilTerrain(window)` returns slope and aspect from one gradient.
- `src/features/aspectSummary/aspectSummary.ts` (pure):
  - `ElevationZone` (`below` / `treeline` / `alpine`), `TreelineBand { lowM, highM }`, `DEFAULT_TREELINE_BAND`, `zoneFor(elevation, band)`, `validTreelineBand()`.
  - `summarizeAspects(samples, band)`: each sample stands for half the distance to its neighbours; samples at 12°+ with an aspect add that distance to their `[zone][sector]` cell. Returns the cell metres, per-aspect metres, the total, and the ground elevation range of that terrain (line Z where the DEM has none).
  - `topAspects(summary)`: aspects with at least 10% of the steep distance, largest first, at most three.
- `AspectRose` (SVG): three rings by eight wedges, alpine in the centre as in Avalanche Canada's rose. Cells are shaded in one hue (`--color-accent-cool`) by share of the steep distance; empty cells stay as an outline. A thin outer arc per wedge in the aspect overlay's sector colour ties the rose to the map. Each cell has a `<title>` tooltip ("NE · Treeline · 18%") and the SVG an `aria-label` with the text summary.
- `AspectSummarySection` (route and track detail views, after the elevation profile): reads `useSlopeProfileStore` (the profile section does the loading) and `treelineBand` from the settings store. Shows the rose, "1.2 km on slopes 12°+ · 40% NE · 25% N · 1,820–2,310 m" and the ring legend with the thresholds; "No slopes 12°+ under this line." when there are none. Renders nothing until the samples are ready (the profile shows loading and errors).
- Settings store: `treelineBand`, `setTreelineBand` (validated: whole metres, 0–9,000, low < high), persisted.
- Settings panel: "Elevation bands" section with "Treeline from (m)" and "Alpine from (m)".

## Tasks

- [x] 20.1 Aspect and ground elevation in the slope samples
- [x] 20.2 Aspect/elevation summary maths and tests
- [x] 20.3 Treeline band setting (store + Settings panel)
- [x] 20.4 Aspect rose and section in the detail panels
- [x] 20.5 Docs
- [ ] 20.6 Browser QA (user)
