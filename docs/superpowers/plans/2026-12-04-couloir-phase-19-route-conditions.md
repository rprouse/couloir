# Phase 19 — Conditions for a Route (Issue #38)

**Goal:** a route's detail panel shows the conditions for a chosen day: the avalanche forecast for the route's location, plus an hourly weather forecast at the trailhead and the high point from three models side by side. Planning the day, including the turnaround, happens in one place.

**Not a forecast app.** Following the AGENTS.md rule, the avalanche forecast only appears as part of a route's conditions. There's no region map, no bulletin browser and no summaries copied out of the bulletin. The panel shows what matters for the day on this route and links to the full bulletin.

## Decisions

1. **Sources, both from the browser.** Both sources send `Access-Control-Allow-Origin: *` (checked 2026-12-04), so no server proxy is needed and the server stays out of it.
   - Avalanche Canada: `GET https://api.avalanche.ca/forecasts/en/products/point?lat=…&long=…` returns the bulletin covering the point, whoever issues it (Avalanche Canada, Parks Canada, …). A point outside every forecast region returns a product with an empty `id`.
   - Open-Meteo: `GET https://api.open-meteo.com/v1/forecast` with `models=gem_seamless,ecmwf_ifs025,gfs_seamless`. Each variable comes back once per model, suffixed `_<model>`.
2. **Two weather points.** The trailhead is the route's first coordinate and the high point is its highest coordinate. Each is requested with `elevation=<the point's Z>`, so Open-Meteo downscales its temperatures to that height instead of the model grid cell's height. If the two are within 50 m vertically and 500 m apart, only one point is shown.
3. **Variables**: `temperature_2m`, `wind_speed_10m`, `wind_gusts_10m`, `wind_direction_10m`, `precipitation`, `snowfall`, `cloud_cover`, `freezing_level_height`, plus temperature and geopotential height at 1000–500 hPa. Only GFS publishes `freezing_level_height`. For GEM and ECMWF, `computeFreezingLevel()` reads the free-air column from sea level up, ignoring the point's downscaled height (pressure-level values aren't affected by `elevation=`), so a freezing level below the route still reads. A column below 0 °C all the way down is `FREEZING_AT_SURFACE` and shows as "Surface". *(Changed during 19.5: the first version used the point as ground, which reported the point's own height whenever it was below freezing. A live check showed it.)* `forecast_days=7`, `timezone=auto`, `timeformat=unixtime`. Times are bucketed into days in the location's own time zone, using `utc_offset_seconds`.
4. **Blend and spread.** For each hour, the blend is the median of the models that have a value; the spread is their min to max. The daily summary uses the blend: low/high temperature, strongest gust, total precipitation, new snow, and the freezing level range.
5. **The day.** Day chips run from today to today + 6 (Today, Tomorrow, then weekday names), keyed `YYYY-MM-DD` in the route's local time. Danger ratings come from the bulletin's `dangerRatings` for the same date: its `date.value`, read in the report's `timezone`. Days beyond the bulletin's three say "No danger rating issued for this day yet".
6. **What shows from the bulletin:**
   - region title, who issued it, when it was issued and until when it's valid
   - danger by elevation band for the chosen day, in the standard danger colours
   - each problem: type, elevations, aspects, likelihood and expected size
   - highlights, confidence, and travel and terrain advice
   - a "Full forecast" link to `url`, used only if it's https on `avalanche.ca` or `pc.gc.ca`
   - a credit to the bulletin's `owner.display`

   Left out: the avalanche/snowpack/weather summaries, media, and the snowpack model. The link covers those.
7. **HTML in bulletins** (`highlights`, problem `comment`) becomes plain text through `DOMParser` and `textContent`, never `innerHTML`. Problem comments are left out to keep the section short.
8. **Loading.** A collapsible "Conditions" section in `RouteView`, under the elevation profile. Its open/closed state is saved in `localStorage` (`couloir_conditions_open`, default open). It fetches only while open. Responses are cached in memory for 30 minutes, keyed by the rounded point (and elevation for weather), so reopening a route doesn't refetch. Switching routes aborts loads still in flight.
9. **Failures are local.** Each source has its own loading, error and empty state. Without network the section says so and the rest of the panel works. "Out of season / no bulletin" is detected when a product has an `id` but no `dangerRatings`; the panel then shows `report.message` or the `highlights` as text, if present.
10. **Nothing is stored.** No storage, migration or backup changes. The trip sheet (#34) and the day log (#44) will reuse these fetchers and parsers.
11. **Routes only.** Tracks are past days; conditions for those come with #44, from Open-Meteo's archive.
12. **No new dependencies.** The charts use Recharts, which is already in the project.

## Design

- `src/features/conditions/routePoints.ts` (pure): `conditionsPoints(geojson)` returns `{ trailhead, highPoint | null }`, each `{ lng, lat, elevationM }`, and drops the high point when it's too close to the trailhead.
- `src/features/conditions/avalancheForecast.ts` (pure, plus a fetch wrapper):
  - `avalancheForecastUrl(lat, lng)`
  - `parseAvalancheForecast(json)`: returns `AvalancheForecast | null`, where null means no region covers the point. Missing or odd fields are tolerated.
  - `htmlToText(html)`
  - `ratingsForDay(forecast, dayKey)`
  - `DANGER_LEVELS` (value, label, colour)
  - `safeForecastUrl(url)`
  - `fetchAvalancheForecast(lat, lng, fetchFn, signal)`
- `src/features/conditions/weatherForecast.ts` (pure, plus a fetch wrapper):
  - `WEATHER_MODELS` (id, label)
  - `weatherForecastUrl(point)`
  - `parseWeatherForecast(json, point, fetchedAt)`: per-model hourly series plus the blend
  - `dayKeys(forecast)`
  - `hoursForDay(forecast, dayKey)`
  - `daySummary(forecast, dayKey)`
  - `fetchWeatherForecast(point, fetchFn, signal)`
- `src/features/conditions/conditionsCache.ts`: a small TTL cache with in-flight sharing, keyed by string.
- `src/store/conditions.ts` (Zustand): `routeId`, the day (reset to today per route), the weather point (`trailhead` / `high`), the chart variable (`temp` / `wind` / `precip` / `freezing`), each source's status, data and error, the persisted `open` flag, `load(routeId, geojson)` and `clear()`. One AbortController per route.
- Components in `src/features/conditions/`:
  - `ConditionsSection`: the collapsible section, day chips and loading
  - `AvalancheForecastView`
  - `WeatherView`: summary cards, point switch, variable switch, a Recharts line chart with one line per model and the blend, and the credit
  - CSS Modules using theme tokens. Danger colours are literal, because they're a standard.
- Tests (Vitest), all with **synthetic** fixtures (no Avalanche Canada data committed):
  - parsers, days, blend and summary
  - the store (fetch stubbed, abort, cache)
  - the components (states, day switch, link safety, no HTML injection)

## Tasks

- [x] 19.1 Route points and the weather forecast: URL, multi-model parsing, freezing level per model, blend, days, daily summary (tests)
- [x] 19.2 Avalanche forecast: URL, parsing, no coverage and off-season, HTML to text, ratings for a day, safe link (tests)
- [x] 19.3 Conditions store: TTL cache, loading both sources, abort on route change, persisted open flag (tests)
- [x] 19.4 Conditions section in the route detail view: day chips, avalanche block, weather block with chart (tests)
- [x] 19.5 Docs: SPEC, ARCHITECTURE, AGENTS.md (Avalanche Canada rule plus a conditions convention), README, About dialog credits, TASKS
- [ ] 19.6 Browser QA (user)

## Follow-ups (not this phase)

- Cross the bulletin's problem `aspectElevations` with the aspects under the route (#31) to flag where the route meets a forecast problem.
- Reuse in the trip sheet (#34) and its email (#45), and freeze the conditions into a logged day (#44).
