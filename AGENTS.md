# Couloir - Claude Code Context

This file is read automatically by Claude Code at the start of every session.

## What This Project Is

Couloir is a personal backcountry ski route library. A map-centric web application for managing GPX routes, recorded tracks, terrain waypoints, and geolocated recon photographs. Built with React + Vite + TypeScript + MapLibre GL JS + Maptiler, backed by a small self-hosted Node server (Hono + SQLite via `node:sqlite`, photos as files, sign-in on BetterAuth) that runs as one Docker container on Unraid. See `docs/DEPLOY.md` for deployment.

## Always Read First

Before writing any code in a new session, read these documents in order:

1. `SPEC.md` - what we are building and why
2. `ARCHITECTURE.md` - tech stack, folder structure, storage interface, conventions
3. `DATA-MODEL.md` - TypeScript types, SQLite schema, constants

## Commands

```bash
npm run dev        # Vite dev server with the API mounted in it; data in ./data (or DATA_DIR)
npm test           # Vitest run (jsdom by default; server tests opt into the node env)
npm run typecheck  # tsc for the browser (tsconfig.json) and the server (server/tsconfig.json)
npm run build      # Typecheck + SPA build (dist/) + server bundle (dist-server/main.js)
npm start          # Run the production server on :8080 (PORT, DATA_DIR, MAPTILER_KEY, BACKUP_KEEP, PUBLIC_URL, TRUSTED_ORIGINS, TRUST_PROXY)
npm run cli -- user add <name>|backup|restore <zip>   # Server command line (dist-server/cli.js in the container)
docker build -t couloir:local .   # The image CI publishes to ghcr.io/rprouse/couloir
```

Pushes to `main` run `.github/workflows/docker.yml`: typecheck + tests, then publish `:latest` and `:sha-<short>` to GHCR.

If `npm test` hangs or errors with a Vitest "esbuild service" issue on Windows, run with `npx vitest run --pool=forks --poolOptions.forks.singleFork=true`. Do not change `package.json` — the workaround is per-invocation.

On Node 25+, Node's built-in `localStorage` shadows jsdom's and breaks every test that touches it. `vitest.config.ts` passes `--no-experimental-webstorage` to the test workers (only when the running Node knows the flag), so no `NODE_OPTIONS` is needed. Don't remove it.

## Key Conventions

- All data access goes through the `StorageProvider` interface in `src/storage/interface.ts`. Never call SQLite directly from feature code.
- The browser uses `HttpStorageProvider` (`src/storage/http.ts`), which calls the server's `/api` (`server/app.ts`). On the server, `SqlStorageProvider` (`src/storage/sqlProvider.ts`) holds all of the SQL and runs on `NodeSqlBackend` (`server/nodeBackend.ts`). Every provider must pass `storageContract()` (`src/storage/contract.ts`). See ARCHITECTURE.md, "Storage Interface" and "Server".
- All entity IDs are UUIDs generated client-side with `newId()` (`src/utils/id.ts`), never `crypto.randomUUID()` directly.
- Tags are stored in the `entity_tags` junction table; each entity's `tags: string[]` is hydrated from that table by the storage layer on read.
- GeoJSON LineStrings include Z coordinate (elevation) for routes and tracks.
- Photo blobs are files on the server at `DATA_DIR/photos/{id}.jpg`, thumbnails at `DATA_DIR/photos/{id}_thumb.jpg`.
- Waypoint icons are vendored Material Symbols in `src/icons/`. To add one, add it to `WAYPOINT_ICONS` (`src/icons/waypointIcons.ts`) and `NAMES` in `scripts/fetch-material-symbols.mjs`, then run `node scripts/fetch-material-symbols.mjs`. A UI icon (not offered for waypoints) goes in `UI_ICONS` (`src/icons/uiIcons.ts`) instead of `WAYPOINT_ICONS`. Never hand-edit `symbolPaths.ts` or add an icon package.
- Avalanche Canada data: Couloir may call Avalanche Canada's endpoints (e.g. the avalanche forecast for a point or region) and link out to its pages where that helps. The API is documented at https://avalanche.ca/api-docs. Use the data inside Couloir's own features, such as a route's conditions, the trip plan (#34) or a logged day. Don't turn Couloir into a copy of Avalanche Canada's forecast app: no forecast region map and no standalone bulletin browser. Credit Avalanche Canada wherever its data is shown, and handle the forecast being unavailable or out of season. ATES ratings still come from the KMZ files the user downloads and imports (`src/utils/atesKml.ts`, `src/features/ates/`). Never commit Avalanche Canada data: test fixtures are synthetic (`src/utils/atesKml.fixture.ts`).
- The freezing level overlay's forecast comes from Open-Meteo (`src/features/freezing/freezingLevel.ts`, model `gem_seamless`, no key), fetched from the browser for the map centre. Its tiles carry the level in the URL (`freezing://{z}/{x}/{y}?m=…`); keep Open-Meteo's CC BY attribution on the source and in the legend.
- Route conditions (Phase 19): the avalanche forecast and multi-model weather for a route live in `src/features/conditions/` and `useConditionsStore`, fetched from the browser and cached in memory, never stored. Parse external responses defensively, render bulletin HTML only as text via `htmlToText()`, link out only through `safeForecastUrl()`, and keep the Open-Meteo and forecast-issuer credits. Reuse these fetchers and parsers for the trip sheet and logged days rather than calling the APIs again elsewhere; a point forecast goes through `loadPointWeather()` (`src/features/conditions/pointWeather.ts`), which the temperature calculator shares. Tests never reach the real services: `src/test/setup.ts` blocks them, so stub `fetch` with synthetic data.
- Bulk restore and database snapshots are server commands (`server/cli.ts`: `backup`, `restore <zip>`), never API routes or app UI. `importAll` is on `ImportableStorage` (SQL and in-memory providers), not `StorageProvider`, so the browser can't call it. The app keeps **Export backup…**, which only reads through the normal endpoints.
- Sign-in (Phase 23): every `/api` route except `/api/health` and `/api/auth/*` needs a session (`server/app.ts`), and non-GET `/api` requests must come from a trusted origin. In the browser, `useAuthStore` (`src/store/auth.ts`) and `AuthGate` decide what shows; the library loads through `loadLibrary()` on sign-in and is dropped by `resetLibrary()` (`src/features/auth/library.ts`) on sign-out or a 401. A new store holding library data goes into both. Talk to `/api/auth` only through `src/features/auth/authApi.ts`; the browser never imports `better-auth`.
- Snowpack journal (Phase 25): notes and season phase dates are stored through `StorageProvider`'s `*Snowpack*` methods and checked by `parseSnowpackNote()` / `parseSnowpackSeason()` (`src/features/snowpack/validate.ts`) wherever they enter: the server's PUT routes, the backup reader and the note dialog. Seasons and phases come from `src/features/snowpack/season.ts` (`seasonOf()`, `phaseOf()`), never stored on a note. A season row is keyed by `(user_id, season)`, the one table without a UUID id. Read a season's phase dates through `useSeasonPhases()` (or `phaseDatesFor()`), which falls back to the defaults. `useSnowpackStore` is in `loadLibrary()` / `resetLibrary()`. The season view is a full-screen overlay outside the panel/placement state, and its dialogs handle ESC themselves. Notes hold only what the user typed: no Avalanche Canada or Open-Meteo data is copied in.
- Weather stations (Phase 26) come from `weather.prod.avalanche.ca`, fetched from the browser (it allows CORS, no key), only through `src/features/weatherStations/weatherProd.ts`: `fetchStations()` (the list, kept in `localStorage` for 30 days: public data, not sensitive) and `fetchStationHours(id, 'day' | 'week')` (cached in memory for 30 minutes; the service ignores `fromDate` without `toDate`). There's no bulk readings endpoint, so the map fetches readings only for stations in view at pill zoom (`useWeatherStationsStore.loadLatest`). Every field passes the parsers in `parse.ts`; tests stub `fetch` with the synthetic `weatherStations.fixture.ts`. Station data isn't library data: never in `StorageProvider`, backups, the server or `loadLibrary()`. Open a station with `openStation()` (panel mode `station`). Don't use `avalanche.ca/api/wx-*`: no CORS, and it would need a server proxy.
- Photo metadata edits go through `StorageProvider.updatePhotoMetadata` (row + tags only); `savePhoto` is for new photos and writes the blobs.
- Folders and map visibility (Phase 15): every map layer and the Layers counts draw through `selectShown()` (`src/features/folders/visibility.ts`), never `filterByTags` alone. An item's `hidden` changes only through `StorageProvider.setHidden` (the stores' `setHidden`), which leaves `updated_at` alone. Read the "New items go to" folder through `resolveImportFolderId()`, never `ui.importFolderId` directly: a stale id would break the `folder_id` foreign key. A new full-row column on an entity table goes into its `INSERT_*_SQL` list and `*ToRow` serializer in `sqlProvider.ts`, or `INSERT OR REPLACE` resets it on every save. Never save a row that others reference by foreign key (`folders`, `tags`) with `INSERT OR REPLACE`: REPLACE deletes the old row first, firing `ON DELETE SET NULL` / `CASCADE`, which unfiles every item in the folder or strips the tag from every item. Use `upsertSql()` (`INSERT … ON CONFLICT(id) DO UPDATE`).
- Maptiler API key: the browser's own key in `localStorage` under `couloir_maptiler_key`, else the server's `MAPTILER_KEY` from `/api/config` (in memory only). Read the effective key from the settings store's `maptilerKey`.
- The app must work on plain-HTTP LAN addresses (`http://unraid:8080`), where browsers withhold secure-context APIs (`crypto.randomUUID`, `crypto.subtle`, `navigator.clipboard`, service workers, …). Use the existing wrappers (`newId()`, `sha256Hex()`, `copyText()` in `src/utils/clipboard.ts`, `downloadText()` in `src/utils/download.ts`) and give any new secure-context API a fallback or feature detection.
- Route and track defaults: colour from `DEFAULTS` (`src/types/index.ts`), line width and dash from `layerStyles.ts` (routes thin and dashed, tracks thin and dotted). Each entity stores its own colour, so changing a default affects only new imports. Route ↔ track conversion (`src/features/convert/convertLine.ts`) keeps the id and gives the line the new type's default colour.
- Route kinds (Phase 27): every route has a `kind` (`access` | `run` | `tour` | `other`, default `other`), never invalid: storage reads anything else through `validRouteKind()`. Choosing a kind sets the route's colour to `ROUTE_KIND_COLORS[kind]` (`RouteAttributeFields`), as converting between route and track does. The map styles by `kind`, never by tag: runs solid (`routes-run-line`) and named along the line (`routes-labels`, skipped on a style without glyphs), the rest dashed. Direction arrows on routes and tracks share one SDF image (`lineArrowIcon.ts`); `reverseRoute()` (`src/features/convert/reverseLine.ts`) flips a route and remaps its `control_indices`.
- Route drawing and line editing (Phase 17) go through `useRouteDrawStore` (`src/store/routeDraw.ts`) and the pure line model (`src/features/routeDraw/lineModel.ts`). A route's `control_indices` marks the points the user placed; validate them with `validControlIndices()` and set them to `null` whenever a route's geometry is replaced from elsewhere (a GPX Replace, a conversion). Edits regenerate only the segments next to the changed control point, so an imported line keeps its original points elsewhere; don't flatten or resample a whole line on save. Drawn routes have `source_hash` `drawn:<uuid>` (`isDrawnRoute()`).
- Slope along a route or track (Phase 18) is the slope of the terrain under the line, not the line's gradient: `sampleSlopeProfile()` (`src/features/slopeProfile/`) through the DEM sampler, bands from `SLOPE_BANDS`. The open line's samples (slope, aspect, ground elevation) live in `useSlopeProfileStore`, shared by the detail panel's profile, `SlopeLineLayer` and the aspect/elevation summary (Phase 20, `src/features/aspectSummary/`), which counts only terrain at 12°+ and takes its elevation bands from the settings store's `treelineBand`.
- MapLibre GL JS is 6.x: ESM-only, so `import * as maplibregl from 'maplibre-gl'` (never a default import), and only its public API (no `map.transform`). Images drawn on demand go through `addMissingImageHandler()` (`src/map/missingImages.ts`), since MapLibre takes one `setMissingStyleImageResolver` per map; don't listen to `styleimagemissing` to add images. `src/test/mocks/maplibre-gl.ts` mirrors the API the app uses (`resolveMissingImage(id)` plays MapLibre asking for an image).
- Map rebuild: `requestMapRebuild()` (`src/store/mapRebuild.ts`) makes `MapView` remove the MapLibre map and build a new one at the same camera. It's the cure for scrambled GPU textures (tiles drawn as stretched icons or letters, maplibre-gl-js#2811): Settings → **Redraw map**, and automatically after a WebGL context loss. Layers must reinstall on a new map through `useMap()`, never hold on to the old one.
- Map click popups (Phase 22) all go through `MapClickPopup` (`src/map/layers/MapClickPopup.tsx`): the terrain readout at a clicked or long-pressed point (a finger's tap doesn't open it) (`src/features/terrainPoint/`) and ATES feature popups. Don't add another map-wide `click` listener that opens a popup; extend that one. Entity layers keep their own layer-scoped click handlers, and the popup stands aside when one was hit.
- For terrain elevations away from the live map (3D terrain off, off-screen, along a line), use the DEM sampler (`getDemSampler()`, `src/map/dem/`), not `queryElevation()`. Tests swap it with `setDemSampler()`.
- To add a basemap, update the `Basemap` type (`src/types/index.ts` and DATA-MODEL.md), `VALID_BASEMAPS` (`src/store/ui.ts`), `STYLE_PATHS` (`src/map/mapConfig.ts`) and `OPTIONS` (`src/map/controls/BasemapControl.tsx`).
- Map data credits stay on the map: MapTiler and OpenStreetMap require it, and Open-Meteo (CC BY) and Avalanche Canada credits ride on their sources. `MapView` turns off MapLibre's default control and adds a compact `AttributionControl` in the bottom left beside the scale (shown on load, folded into an ⓘ on the first pan). Don't remove it or move the credits off the map.
- Collapsible map controls (terrain box, basemap switcher, map-centre readout) keep a persisted `boolean | null` in the UI store: `null` means the user hasn't chosen yet, so the control collapses on mobile (`MOBILE_QUERY`) and expands on desktop.
- Images committed to the repo (`src/assets/`) must be re-encoded without EXIF: phone photos carry GPS tags.
- Dark theme throughout. CSS custom properties for all colors.
- CSS Modules for component styles.

### Server conventions

- Server code lives in `server/` and is type-checked with `server/tsconfig.json`. Server test files start with `// @vitest-environment node`.
- Import `DatabaseSync` from `server/sqlite.ts`, never from `node:sqlite` directly: Vitest 2 can't resolve the `node:sqlite` import.
- One SQLite connection serves every request. Keep `NodeSqlBackend.tx()` synchronous from `BEGIN` to `COMMIT`; an `await` inside it lets another request's statements into the transaction.
- Validate any id before it reaches a file path (`server/app.ts` does this for every route).
- Schema changes are new numbered files in `src/storage/migrations/`, plus a bump to `SCHEMA_VERSION`. Never edit an applied migration.
- Log server errors with `logError()` (`server/log.ts`, stderr = container log). Pass request text through `forLog()` first, and never log a request body. Unexpected errors reach the client only as a reference; throw `HTTPException` for a message the user should see.
- Request bodies are size-limited in `server/app.ts` (`limitBody()`): a new route that needs more than 25 MB gets its own limit there, after the session guard. Create files holding account data through `server/privateFile.ts`.
- When adding a BetterAuth plugin or option, check which endpoints it opens and add unused ones to `disabledPaths` (`server/auth.ts`).
- Sign-in lives in `server/auth.ts` (BetterAuth on its own `DATA_DIR/auth.db`, migrated by BetterAuth, never by `src/storage/migrations`). `createApp` takes `auth: AppAuth`, never the BetterAuth instance; route tests pass `stubAuth()` (`server/testAuth.ts`). The signed-in user is `c.get('user')` (typed by `AppEnv`); Phase 24's per-user queries start from it. Read `PUBLIC_URL`, `TRUSTED_ORIGINS` and `TRUST_PROXY` only through `settingsFromEnv()`, and trusted origins only through `allowedOrigins()`.
- The client IP BetterAuth rate-limits by comes only from the server (`x-couloir-client-ip`, set in `server/app.ts` after stripping any copy the client sent). Never point BetterAuth at a header the client controls.
- Server entries (`main.ts`, `cliMain.ts`) never use top-level `await`: the bundle inlines BetterAuth's dynamic imports after the entry code. Keep `@opentelemetry/api` external in `vite.server.config.ts`.

## Current Phase

Always check the `## Progress` section near the top of `TASKS.md` first — the first unchecked task is the current one. Update it with `- [x]` immediately after each task is completed.

The detailed implementation plan for the phase in flight lives in `docs/superpowers/plans/` (the Progress section links to the active plan). Each plan has bite-sized checkbox steps — tick those as you work through them.

If no plan exists yet for the current phase, write one (`superpowers:writing-plans`) before starting implementation. Plans are written just-in-time, one phase at a time.

## Tooling

- All `git` commands must be run via the PowerShell tool, not Bash. The 1Password agent that signs commits is wired into the PowerShell session; Bash invocations of `git commit` fail with "Could not connect to socket".
- The Playwright MCP browser can't launch on this machine (Chrome isn't installed), so ask the user to check visual changes rather than claiming they were seen.
- Browser-side smoke testing: in dev mode `window.__couloir` exposes the live `StorageProvider` plus dummy-entity helpers (`createDummyRoute`, `createDummyTrack`, `createDummyWaypoint`, `createDummyPhoto`, `exportAll`, `listAll`). Defined in `src/dev/devConsole.ts`.

## Coding Style

- TypeScript strict mode. No `any` types without a comment explaining why.
- Functional React components only. No class components.
- Zustand for all state. No prop drilling beyond one level.
- Prefer explicit over implicit. Name things clearly.
- No console.log left in committed code. Use a `debug()` utility if needed.
- Error states must be handled. No unhandled promise rejections.

## Versioning

Always increment the version for every change, using semantic versioning (`MAJOR.MINOR.PATCH`), in the same commit as the change:

- **MAJOR** for a change that breaks something already in use: a backup bundle or database an older Couloir can't read, a removed feature, or an incompatible change to the server's API or configuration.
- **MINOR** for a new feature or a user-visible change in behaviour.
- **PATCH** for a bug fix, a small tweak, a refactor, docs or tests.

The version lives in two places that must match: `version` in `package.json` (plus the two root entries in `package-lock.json`) and `APP_VERSION` in `src/types/index.ts`, which the About dialog shows and backups record. `src/types/version.test.ts` fails if they differ. `BUNDLE_VERSION` and `SCHEMA_VERSION` are separate format versions with their own rules: don't bump them for a release.

## Never Do

- Do not write SQL directly in component or store files. Storage goes through the interface.
- Do not store sensitive data in localStorage beyond the API key.
- Do not use `any` in TypeScript types for entity data.
- Do not add dependencies without flagging it for review first.
- Do not modify the StorageProvider or ImportableStorage interface without updating every implementation (`SqlStorageProvider`, `HttpStorageProvider` plus its `/api` route in `server/app.ts`, `InMemoryStorageProvider`), the contract suites (`storageContract()`, `importContract()`), ARCHITECTURE.md, and this document.
- Do not add an `/api` route that skips the session guard, or answers before it. Only `/api/health` and BetterAuth's `/api/auth/*` are open.
- Do not expose the server to the internet except over HTTPS with `PUBLIC_URL` set (and `TRUST_PROXY=1` behind a proxy). See `docs/DEPLOY.md`.
