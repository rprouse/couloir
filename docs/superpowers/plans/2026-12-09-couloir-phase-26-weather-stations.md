# Phase 26 — Weather Stations

**Goal:** Show Avalanche Canada's weather observation stations on the map as avalanche.ca does: nothing when zoomed right out, small grey circles over a wider area, and grey pills with a black number when zoomed in: the last 24 hours of snowfall (the default) or the current air temperature, whichever Settings asks for. Clicking a station opens a panel with what Avalanche Canada's station page shows (e.g. https://avalanche.ca/weather/stations/130): the station's details, the latest readings, charts and an hourly table.

API docs: https://avalanche.ca/api-docs (linked from AGENTS.md and README.md).

## Findings (probed 2026-12-09)

| Endpoint | CORS | Notes |
|---|---|---|
| `GET https://avalanche.ca/api/wx-stations` | **none** | 598 stations, 115 KB. `id` (string), `avcanStationId` (string or null; 149 set), `stationName`, `latitude`, `longitude`, `elevation`, `elevationBand` (`ALP`/`TL`/`BTL_HIGH`/`BTL_LOW`), `type` (`weatherStation`/`snowPillow`), `owner`. |
| `GET https://avalanche.ca/api/wx-measurements?startdate=…&enddate=…` | **none** | `startdate`/`enddate` are required but **ignored**, and so is any station filter: it always returns the last ~3 days for every station (5.6 MB, ~5 s). Rows: `{ id, hourlyData: [{ measurementDateTime, airTempAvg, windSpeedAvg, windDirAvg, snowHeight, hourlyPrecip }] }`, values may be null. 16 stations have no rows; snow pillows are mostly null. |
| `GET https://weather.prod.avalanche.ca/stations/{avcanStationId}/measurements?fromDate=&toDate=` | `*` | What the station page uses. `fromDate` defaults to a week ago. Newest first, a bare array (the docs say `{ measurements }`; parse both). Adds `airTempMax/Min`, `windDirCompass`, `windSpeedGust`, `windDirGust`, `relativeHumidity`, `hourlySnow`, `newSnow`, `totalPrecip`, `snowTemp`, `snowWaterEquivalent`, `stationPressure`, all optional. |

The station page's id (130) is `avcanStationId`, not `id` (Morrissey High is `id` 258).

## Decisions

1. **The map's numbers come through the server.** The two `avalanche.ca/api` endpoints send no CORS header, so the browser can't call them. A new `server/weatherStations.ts` fetches them, caches them and serves one small summary at `GET /api/weather-stations`, behind the session guard like every other `/api` route. This is the first server-side call to an external service. It holds only Avalanche Canada's public data, and nothing goes into the database or backups.
2. **Caching.**
   - The station list is cached on disk at `DATA_DIR/cache/wx-stations.json` with its fetch time, and refetched after 30 days. If a refetch fails, the old list is served.
   - The measurements dump is fetched at most once an hour, lazily on request, with one fetch in flight at a time, and held in memory as per-station hourly rows. If a refresh fails, the previous rows are served until they're 6 h old, and then values are dropped (stations still show).
3. **The values.** For each station, from the dump:
   - `tempC` is the `airTempAvg` of the newest row that has one, if that row is no more than 3 h old.
   - `snow24Cm` is `max(0, latest snowHeight − snowHeight 24 h earlier)`, taking the row nearest 24 h before the latest (within ±2 h), if the latest is no more than 3 h old. Settlement means this undercounts in a long storm; that's the usual HN24-from-HS caveat, and the panel says "from snow height".
   - Stations with no rows at all are left off the map (dead stations). A station that reports but lacks the chosen value shows "–".
   - Labels are whole numbers (`-5`, `12`).
4. **Map layer** (revised after the first review, to match avalanche.ca). There are three zoom bands from one source. Below zoom 6, nothing shows. From zoom 6 to 9, a circle layer draws small grey circles with a black border. From zoom 9, a symbol layer draws pills: canvas images drawn on demand through `addMissingImageHandler()`, id `wxs:<label>`, a grey round-ended rectangle (never narrower than 28 px, so even `0` is a pill) with a black border and the number in black. This follows the waypoint icons and doesn't depend on the basemap's glyphs. The source carries the Avalanche Canada credit. Both layers join the entity layers, so `MapClickPopup` stands aside when a station is clicked, and either opens the station.
5. **Settings** (`useSettingsStore`, localStorage `couloir_weather_stations`): `weatherStations: { enabled: boolean, metric: 'temp' | 'snow24' }`. The default is enabled, showing 24 h snow (changed from temperature after the first review). The settings panel gets a **Weather stations** section: a "Show on the map" checkbox and a 24 h snow / Temperature choice. Off means no fetch at all.
6. **Freshness in the browser.** While enabled, the list loads on sign-in or when switched on, then every 15 min. It's cheap: the server answers from its cache.
7. **The panel.**
   - `PanelState` gains `{ mode: 'station'; stationId: string }`, so a station and an entity never fight over the right-hand panel, and opening one closes the other.
   - Stations with an `avcanStationId` load 7 days from `weather.prod.avalanche.ca` in the browser (CORS allows it), cached in memory for 30 min.
   - Other stations get their ~3 days of rows from the server's cache: `GET /api/weather-stations/:id/hourly`.
   - Both are parsed into one `StationHour` shape, and columns that are empty for the whole span are left out.
8. **Panel contents:**
   - The header: name, elevation, elevation band, type, owner, coordinates.
   - The latest readings, with their age: temperature (with max/min), height of snow, 24 h snow, wind (speed, direction, gust) and humidity.
   - Recharts charts (already a dependency) for snow height with hourly new snow, air temperature, and wind speed with gust.
   - An hourly table, newest first.
   - A "View on avalanche.ca" link, only for stations with a numeric `avcanStationId`, built from the number and nothing else.
   - The credit "Data: Avalanche Canada · {owner}" and Avalanche Canada's no-guarantee disclaimer.
   - Load the `dataviz` skill before writing the charts.
9. **Defensive parsing.** Every external field is type-checked, bad rows are skipped, and nothing is rendered as HTML. Tests never reach the services: `src/test/setup.ts` blocks `avalanche.ca` and `weather.prod.avalanche.ca`, and fixtures are synthetic.
10. **No library involvement.** Station data isn't the user's library, so it isn't in `loadLibrary()` / `resetLibrary()`, backups or `StorageProvider`.

## Tasks

### 26.1 Parsers and summary (pure) — `src/features/weatherStations/`
- [x] `types.ts`: `WxStation`, `WxStationSummary` (station + `latest: { at, tempC, snow24Cm, heightCm } | null`), `StationHour`, `WeatherStationsResponse`.
- [x] `parse.ts`: `parseWxStations()`, `parseWxMeasurementsDump()`, `parseStationMeasurements()` (weather.prod, array or `{ measurements }`), `summariseHours()` (decision 3), `stationLabel()`, `avalancheCaStationUrl()`.
- [x] Synthetic fixtures and tests.

### 26.2 Server service and routes
- [x] `server/weatherStations.ts`: `createWeatherStations({ dataDir, fetchFn, now })` with the disk cache for stations, the hourly in-memory dump, single-flight refreshes and stale-on-error.
- [x] `createApp({ weather })` (optional: 503 when absent): `GET /api/weather-stations`, `GET /api/weather-stations/:id/hourly` (id checked).
- [x] Wired in `main.ts` and `devApp.ts`. Errors through `logError()`.
- [x] Tests with a stubbed fetch and clock.

### 26.3 Settings
- [x] `weatherStations` in `useSettingsStore` (persisted, validated on read).
- [x] **Weather stations** section in the settings panel.

### 26.4 Store and map layer
- [x] `useWeatherStationsStore`: summary list, status, `load()` (single flight), per-station hourly cache.
- [x] `WeatherStationsSync` (loads while enabled, 15 min tick) and `WeatherStationsLayer` (source, `minzoom` 8, image handler, click → `openStation`).
- [x] Joins `ENTITY_LAYER_IDS` so `MapClickPopup` stands aside.

### 26.5 Station panel
- [x] `PanelState` `station` mode with `openStation(id)`, handled wherever the panel mode is switched on.
- [x] `WeatherStationDetail`: header, latest, charts, hourly table, link, credits, and the loading, error and no-data states.

### 26.6 Docs
- [x] AGENTS.md (convention bullet + API docs link), README.md (API docs link), ARCHITECTURE.md (server proxy, cache), SPEC.md, DATA-MODEL.md (types, settings key), TASKS.md.

### 26.7 Browser QA (user)
- [ ] Nothing below zoom 6, circles from 6, pills from 9; the numbers are right against avalanche.ca.
- [ ] Switching between temperature and 24 h snow in Settings, and the off switch.
- [ ] The panel for an Avalanche Canada station (e.g. Morrissey High) and for a non-AC station.
- [ ] Mobile layout of the panel.
