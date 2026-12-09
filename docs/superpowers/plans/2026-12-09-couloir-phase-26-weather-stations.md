# Phase 26 — Weather Stations

**Goal:** Show Avalanche Canada's weather observation stations on the map as avalanche.ca does: nothing when zoomed right out, small grey circles over a wider area, and grey pills with a black number and unit when zoomed in: the last 24 hours of snowfall (the default) or the current air temperature, whichever Settings asks for. Clicking a station opens a panel with what Avalanche Canada's station page shows (e.g. https://avalanche.ca/weather/stations/130): the station's details, the latest readings, charts and an hourly table.

API docs: https://avalanche.ca/api-docs (linked from AGENTS.md and README.md).

## Findings (probed 2026-12-09)

| Endpoint | CORS | Notes |
|---|---|---|
| `GET https://weather.prod.avalanche.ca/stations` | `*` | 159 stations, ≈30 KB: `stationId` (number, also the avalanche.ca page id: 130 is Morrissey High), `name`, `latitude`, `longitude`, `elevation`, `timezone`, `externalId`, `source`. |
| `GET https://weather.prod.avalanche.ca/stations/{id}/measurements?fromDate=&toDate=` | `*` | What the station page uses. Without dates, the last week (≈160 rows, 34 KB). **`fromDate` is ignored unless `toDate` is given too**; with both, a day is ≈25 rows, 5 KB. Newest first, a bare array (the docs say `{ measurements }`; parse both). Fields: `snowHeight`, `airTempAvg/Max/Min`, `windSpeedAvg`, `windDirAvg`, `windDirCompass`, `windSpeedGust`, `windDirGust`, `relativeHumidity`, `hourlySnow`, `hourlyPrecip`, `newSnow`, `totalPrecip`, `snowTemp`, `snowWaterEquivalent`, `stationPressure`, all optional. |
| `/measurements`, `/stations/latest`, `/stations/1,2/measurements` | | 404 / 400: there is no endpoint for several stations' readings at once. |
| `https://avalanche.ca/api/wx-stations`, `/api/wx-measurements` | **none** | 598 stations (adding Environment Canada, BC snow pillows, BC Hydro, wildfire, SNOTEL, Newfoundland), but no CORS, and `wx-measurements` ignores its dates and station filter (every station's last ~3 days, 5.6 MB). **Not used:** the first build proxied them through the server; it was replaced after review by `weather.prod` alone, which needs no server code. |

## Decisions

1. **Browser only, from `weather.prod.avalanche.ca`.** It allows CORS and needs no key, like the route conditions' services, so there's no server code and nothing in the library. The cost: 159 stations instead of ~600, the avalanche networks only, and no elevation band or station type.
2. **Caching** (`weatherProd.ts`):
   - The station list is kept in `localStorage` (`couloir_wx_stations`, Avalanche Canada's own answer plus its fetch time) and refetched after 30 days. A failed refetch uses the old copy. It's public data, so this doesn't break "nothing sensitive in localStorage".
   - A station's hours are cached in memory for 30 minutes, per span: the map's `'day'` (26 h, with `toDate`) and the panel's `'week'` (the default).
3. **The values.** For each station, from its last day:
   - `tempC` is the `airTempAvg` of the newest row that has one, if that row is no more than 3 h old.
   - `snow24Cm` is `max(0, latest snowHeight − snowHeight 24 h earlier)`, taking the row nearest 24 h before the latest (within ±2 h), if the latest is no more than 3 h old. Settlement means this undercounts in a long storm; that's the usual HN24-from-HS caveat, and the panel says "from snow height".
   - A pill shows "–" until its readings load, or when the station lacks the chosen value.
   - Labels are whole numbers with their unit (`-5°C`, `12 cm`), so snow and temperature can't be confused (added after the second review).
4. **Map layer** (revised after the first and second reviews, to match avalanche.ca). There are three zoom bands from one source. Below zoom 8 (a whole province), nothing shows. From zoom 8 to 10, a circle layer draws small grey circles with a black border; these need only the list. From zoom 10, a symbol layer draws pills: canvas images drawn on demand through `addMissingImageHandler()`, id `wxs:<label>`, a grey round-ended rectangle (never narrower than 28 px, so even `0` is a pill) with a black border and the number and unit in black. This follows the waypoint icons and doesn't depend on the basemap's glyphs. The source carries the Avalanche Canada credit. Both layers join the entity layers, so `MapClickPopup` stands aside when a station is clicked, and either opens the station.
5. **Settings** (`useSettingsStore`, localStorage `couloir_weather_stations`): `weatherStations: { enabled: boolean, metric: 'temp' | 'snow24' }`. The default is enabled, showing 24 h snow (changed from temperature after the first review). The settings panel gets a **Weather stations** section: a "Show on the map" checkbox and a 24 h snow / Temperature choice. Off means no fetch at all.
6. **Readings only for what's in view.** With no bulk endpoint, the layer asks for readings only at pill zoom, for the stations in view (at most 60, nearest the centre first), on each `moveend` and a one-minute tick. `loadLatest` fetches 6 at a time and skips stations fetched or failed in the last 30 minutes.
7. **The panel.** `PanelState` gains `{ mode: 'station'; stationId: string }`, so a station and an entity never fight over the right-hand panel, and opening one closes the other. It loads the station's week, and columns that are empty for the whole week are left out.
8. **Panel contents:**
   - The header: name, elevation, who runs it, coordinates.
   - The latest readings, with their age: temperature (with max/min), height of snow, 24 h snow, wind (speed, direction, gust) and humidity.
   - Recharts charts (already a dependency) for snow height, air temperature, and wind speed with gust, one measure per chart.
   - An hourly table, newest first.
   - A "View on avalanche.ca" link, built from the numeric id and nothing else.
   - The credit "Data: Avalanche Canada · {source}" and Avalanche Canada's no-guarantee disclaimer.
   - Load the `dataviz` skill before writing the charts.
9. **Defensive parsing.** Every external field is type-checked, bad rows are skipped, and nothing is rendered as HTML. Tests never reach the service: `src/test/setup.ts` blocks `weather.prod.avalanche.ca`, and fixtures are synthetic.
10. **No library involvement.** Station data isn't the user's library, so it isn't in `loadLibrary()` / `resetLibrary()`, backups or `StorageProvider`.

## Tasks

### 26.1 Parsers and summary (pure) — `src/features/weatherStations/`
- [x] `types.ts`: `WxStation`, `WxLatest`, `StationHour`, `StationMetric`.
- [x] `parse.ts`: `parseStations()`, `parseStationMeasurements()` (array or `{ measurements }`), `summariseHours()` (decision 3), `stationLabel()`, `avalancheCaStationUrl()`.
- [x] Synthetic fixtures and tests.

### 26.2 Fetching (was: server service and routes)
- [x] First built as a server proxy for `avalanche.ca/api/wx-*`; replaced after review (decision 1).
- [x] `weatherProd.ts`: `fetchStations()` (localStorage, 30 days) and `fetchStationHours(id, span)` (memory, 30 minutes), with tests.

### 26.3 Settings
- [x] `weatherStations` in `useSettingsStore` (persisted, validated on read).
- [x] **Weather stations** section in the settings panel.

### 26.4 Store and map layer
- [x] `useWeatherStationsStore`: the list (`loadStations()`, once) and the latest readings per station (`loadLatest(ids)`).
- [x] `WeatherStationsLayer`: source, circles from zoom 8, pills from 10, image handler, readings for the stations in view, click → `openStation`.
- [x] Joins `ENTITY_LAYER_IDS` so `MapClickPopup` stands aside.

### 26.5 Station panel
- [x] `PanelState` `station` mode with `openStation(id)`, handled wherever the panel mode is switched on.
- [x] `WeatherStationDetail`: header, latest, charts, hourly table, link, credits, and the loading, error and no-data states.

### 26.6 Docs
- [x] AGENTS.md (convention bullet + API docs link), README.md (API docs link), ARCHITECTURE.md (fetching, caching, layer, panel), SPEC.md, DATA-MODEL.md (types, settings key), TASKS.md.

### 26.7 Browser QA (user)
- [x] Nothing below zoom 8, circles from 8, pills (with units) from 10; the numbers are right against avalanche.ca.
- [x] Switching between temperature and 24 h snow in Settings, and the off switch.
- [x] The panel for a station (e.g. Morrissey High), and its link to avalanche.ca.
- [x] Mobile layout of the panel.
