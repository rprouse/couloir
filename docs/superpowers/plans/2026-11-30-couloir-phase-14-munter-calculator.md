# Phase 14 — Munter Time Calculator

Estimate travel time with the Munter method, ported from the standalone
WildernessTools calculator: `time [h] = (distance [km] + elevation [m] / 100) / rate`.

## Decisions (agreed with the user, 2026-11-30)

- A right-side panel over the map, in the detail panel's place. Desktop is the
  target, so the map stays visible for leg highlighting. On mobile it is the same
  bottom sheet as the detail panel.
- Opened three ways: the **Time** button in the sidebar (manual legs), the
  **Estimate time** button on a route or track detail panel, and **Load GPX…**
  inside the calculator. A loaded file can be added to the library with the normal
  import, including the duplicate prompt.
- Routes and tracks are split into uphill and downhill legs at their high and low
  points, ignoring reversals smaller than a threshold (default 30 m, set in
  Settings). Each leg's travel mode (default Skiing) and grade can be edited.
- Metric only. Rates are fixed: Hiking 4/6, Skiing 4/10, Bushwhacking 2/2.
- Tracks compare overall time only: calculated travel time against moving time,
  and calculated total (with breaks) against elapsed time.
- Nothing goes to the database. Manual legs, breaks, start time and the threshold
  are kept in `localStorage`.
- Elevation chart with climbs and descents in different colours. Hovering the chart
  or a leg highlights that leg on the map and marks the hovered point.

## Tasks

- [x] 14.1 Munter maths: rates, leg time, splitting a line into legs, totals,
      profile series (`src/features/munter/munter.ts`, tests)
- [x] 14.2 Calculator store: open/source, manual legs, leg overrides, breaks, start
      time, threshold, hovered leg; persisted fields (`src/store/munter.ts`, tests)
- [x] 14.3 Calculator panel: legs, results, comparison, GPX upload and add to
      library, coloured elevation chart (`src/features/munter/`, tests)
- [x] 14.4 Entry points: sidebar Time button, Estimate time on route/track detail
      (`timer` UI icon), threshold in Settings
- [x] 14.5 Map highlight layer for the hovered leg and a loaded (unsaved) GPX line
- [x] 14.6 Docs: SPEC, ARCHITECTURE, README, TASKS
- [ ] 14.7 Browser QA (user)
