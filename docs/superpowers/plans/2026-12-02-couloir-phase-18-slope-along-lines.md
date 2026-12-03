# Phase 18 — Slope Along Routes and Tracks (Issue #29)

**Goal:** show how steep the terrain under a route or track is, so it's obvious where the line crosses avalanche terrain.

**Decision:** measure the slope of the terrain *under* the line (Horn's method on the DEM, the same maths and bands as the slope overlay), not the line's own gradient, which the profile already shows.

## Design

- `src/features/slopeProfile/slopeProfile.ts` (pure):
  - `resampleLine(geojson, stepM)`: every vertex, plus points every `SLOPE_SAMPLE_STEP_M` (20 m) along longer legs, with distance and elevation interpolated from the line's own Z.
  - `stencilPoints(lng, lat, h)`: the 3×3 grid around a point, `SLOPE_STENCIL_M` (15 m, about one z12 DEM pixel) apart.
  - `hornSlopeDeg(z9, h)`: Horn's kernel, as in `slopeMath.ts`.
  - `sampleSlopeProfile(geojson, sampler, signal)`: one `DemSampler.sample()` call for every stencil; `slopeDeg` is null where a stencil point has no DEM.
  - `summarizeSlope(samples)`: metres at 30°+ and the max angle. A leg between two samples counts at the steeper of its two ends.
  - `slopeRuns(samples)`: consecutive legs in the same band (`bandForSlope`, below 12° = no band), for the map line and the chart gradient.
- `src/store/slopeProfile.ts` (Zustand): the samples for the line open in the detail panel (`load`, `clear`, status, error), and the persisted `colorLineBySlope` switch.
- `ElevationProfile` takes optional slope samples: the area is filled and stroked by band through a horizontal SVG gradient, and the tooltip shows the angle. Hover still drives `profileHover`.
- `SlopeProfileSection` in the route and track detail views: profile, summary line, band legend, "Colour line by slope" switch, loading and error notes (no key, network). Without slope data the profile draws as before.
- `SlopeLineLayer`: when the switch is on and the open route/track has samples, draws its runs in band colours over the library lines (under waypoints).

## Tasks

- [x] 18.1 Slope sampling maths and tests
- [x] 18.2 Slope profile store and tests
- [x] 18.3 Profile shading, summary and section in the detail panels
- [x] 18.4 Map layer for the coloured line
- [x] 18.5 Docs
- [ ] 18.6 Browser QA (user)
