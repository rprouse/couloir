# Couloir - Architecture

## Guiding Principles

- **Self-hosted and server-authoritative**: All data lives on a small Couloir server: one Docker container (on Unraid) serving the web app and a JSON/blob API from SQLite plus photo files on a volume. Browsers hold no entity data, so any computer on the network sees the same library and a lost browser profile loses nothing. The app is online-only; offline field use is deferred.
- **Storage abstraction**: All data access goes through a storage interface. The implementation is swappable without touching application code.
- **Sync-aware schema**: The SQLite schema is shaped so that adopting offline sync later is a code change, not a schema redesign. We pay the costs that are nearly free now and defer those that aren't (see "Deferred items" below).
- **One codebase**: The same React app runs as a desktop web app, a PWA, and (eventually) a Capacitor mobile app.

---

## Tech Stack

| Concern | Choice | Rationale |
|---|---|---|
| Framework | React 18 + Vite | Component model suits a panel-heavy map app; Vite is fast; good PWA support |
| Language | TypeScript | Type safety is worth it for a data-model-heavy app |
| Map renderer | MapLibre GL JS | Open source, Maptiler-compatible, excellent 3D terrain support |
| Terrain & tiles | Maptiler | RGB terrain tiles, satellite, topo, and winter basemaps |
| Server | Node 26 + [Hono](https://hono.dev) (`@hono/node-server`) | Small, TypeScript-first, Web-standard `Request`/`Response`; serves the SPA and `/api` from one process |
| Sign-in | [BetterAuth](https://www.better-auth.com) (server only), username plugin | Sessions, password hashing and rate limiting done carefully, on the same `node:sqlite`, in its own `auth.db`; the browser talks to its HTTP endpoints with plain `fetch` |
| Database | SQLite via Node's built-in `node:sqlite` | No native module to compile, no dependency; WAL mode; one file on the volume |
| Photo storage | Plain JPEG files on the server's data volume | Immutable per id, so they're cached forever by browsers and backed up with the volume |
| Deployment | Docker image on GHCR, built by GitHub Actions; Unraid template | One container, one port, one data directory |
| State management | Zustand | Lightweight, no boilerplate, works well with async storage layer |
| Styling | CSS Modules + CSS custom properties | Scoped styles, no runtime cost, easy theming |
| Charts | Recharts | Elevation profiles; React-native, lightweight |
| GPX parsing | Custom parser (`DOMParser`) | GPX is simple XML; no library dependency needed |
| EXIF parsing | `exifr` | Small, fast, reads only the tags we need (orientation, GPS, bearing, altitude, date) |
| ZIP backup | `fflate` | ~9 KB minified, streaming-capable; used for the export bundle |
| Build | Vite | Fast HMR, good PWA plugin support |

---

## Project Structure

```
couloir/
├── Dockerfile                 # Multi-stage node:26-alpine image (SPA + single-file server)
├── .github/workflows/docker.yml  # Test, then publish ghcr.io/rprouse/couloir on push to main
├── deploy/unraid/couloir.xml  # Unraid container template
├── docs/DEPLOY.md             # Install, backups, HTTPS, updates, troubleshooting
├── vite.server.config.ts      # Bundles server/main.ts → dist-server/main.js and server/cliMain.ts → cli.js
├── public/
│   └── icons/                 # App icons (icon.svg source + rendered PNGs)
├── server/                    # Node server (own tsconfig; tests use the node environment)
│   ├── main.ts                # Production entry: env → storage → app → listen; backups; SIGTERM
│   ├── app.ts                 # createApp(): the /api routes + static SPA serving, behind sign-in
│   ├── auth.ts                # Sign-in on BetterAuth (DATA_DIR/auth.db), env settings, account functions
│   ├── testAuth.ts            # stubAuth() for route tests
│   ├── nodeBackend.ts         # SqlBackend over node:sqlite + files under DATA_DIR
│   ├── sqlite.ts              # Loads node:sqlite via createRequire (see Server below)
│   ├── backups.ts             # Daily VACUUM INTO snapshots + retention; backupNow() for the CLI
│   ├── cli.ts / cliMain.ts    # Server command line: user accounts, backup, restore (never API routes)
│   ├── passwordPrompt.ts      # Hidden password input for the CLI
│   ├── devApp.ts / devPlugin.ts  # Mount the API inside the Vite dev server
│   └── log.ts                 # stderr logging for the container log
├── src/
│   ├── main.tsx               # App entry point
│   ├── App.tsx                # Root component, layout shell
│   ├── storage/
│   │   ├── interface.ts       # StorageProvider (the abstraction) + ImportableStorage (adds importAll)
│   │   ├── errors.ts          # SchemaVersionError, StorageNotInitializedError
│   │   ├── provider.ts        # getStorage / setStorage DI seam
│   │   ├── http.ts            # HttpStorageProvider: the browser's provider, over /api
│   │   ├── sqlProvider.ts     # SqlStorageProvider: all of Couloir's SQL, over a SqlBackend
│   │   ├── sqlBackend.ts      # SqlBackend interface + SqlValue/SqlRow/SqlOp
│   │   ├── schema.ts          # ensureSchema(): runs pending migrations
│   │   ├── memory.ts          # InMemoryStorageProvider (used by tests)
│   │   ├── contract.ts        # storageContract() for every provider; importContract() for ImportableStorage
│   │   └── migrations/
│   │       ├── 1.sql … 6.sql  # Schema migrations (the source of truth)
│   │       └── index.ts       # MIGRATIONS list + SCHEMA_VERSION constant
│   ├── dev/
│   │   └── devConsole.ts      # window.__couloir helper, dev-only
│   ├── store/
│   │   ├── index.ts           # Zustand store root
│   │   ├── routes.ts          # Route slice
│   │   ├── tracks.ts          # Track slice
│   │   ├── waypoints.ts       # Waypoint slice
│   │   ├── photos.ts          # Photo slice
│   │   ├── tags.ts            # Tag slice
│   │   ├── atesAreas.ts       # Imported ATES areas: load, importFile, remove
│   │   ├── folders.ts         # Folders: create, rename, switch, show only, move, remove; resolveImportFolderId
│   │   ├── routeDraw.ts       # Drawing/reshaping a route line: session, undo/redo, DEM elevations, save
│   │   ├── conditions.ts      # Conditions for the open route: points, day, loads, cache
│   │   ├── auth.ts            # Sign-in state: check, signIn, signOut, markSignedOut (401)
│   │   └── ui.ts              # Panel state, placement state, layer toggles, etc.
│   ├── icons/
│   │   ├── waypointIcons.ts   # Waypoint icon catalogue, swatches, style resolution, marker image ids
│   │   ├── symbolPaths.ts     # GENERATED Material Symbols path data (scripts/fetch-material-symbols.mjs)
│   │   ├── WaypointBadge.tsx  # The waypoint marker as a DOM element (panels)
│   │   └── LICENSE-material-symbols.txt
│   ├── map/
│   │   ├── MapView.tsx        # MapLibre GL JS wrapper
│   │   ├── layers/
│   │   │   ├── RoutesLayer.tsx
│   │   │   ├── TracksLayer.tsx
│   │   │   ├── WaypointsLayer.tsx # + wpIcons.ts: draws marker images on demand
│   │   │   ├── PhotosLayer.tsx
│   │   │   ├── TerrainOverlayLayer.tsx # Raster slope/aspect/freezing overlay (slope://, aspect://, freezing:// tiles)
│   │   │   ├── FreezingLevelSync.tsx # Fetches the freezing level for the map centre while that overlay is on
│   │   │   ├── AtesLayer.tsx  # ATES zones; atesLayerData.ts, atesPopup.ts (popup body)
│   │   │   └── MapClickPopup.tsx # The one map click popup: terrain readout or ATES feature
│   │   ├── draw/              # Route editor on the map: RouteDrawLayer, drawLayerData, drawInteraction
│   │   ├── dem/               # demSampler: terrain elevation at any point from the DEM tiles; the app instance
│   │   ├── slope/
│   │   │   ├── slopeMath.ts    # terrain-rgb decode, ground resolution, Horn gradient, slope, aspect
│   │   │   ├── slopeBands.ts   # Avalanche angle bands + RGBA colouring
│   │   │   ├── aspectBands.ts  # Eight compass sectors + RGBA colouring
│   │   │   ├── freezingBands.ts # Above/below freezing level RGBA colouring
│   │   │   ├── overlayProtocol.ts # slope:// and aspect:// MapLibre protocols (DEM fetch → PNG)
│   │   │   ├── demTemplate.ts  # tiles.json DEM URL template lookup, shared with the DEM sampler
│   │   │   └── browserCodec.ts # createImageBitmap / OffscreenCanvas decode+encode
│   │   ├── controls/
│   │   │   ├── TerrainControl.tsx # 3D terrain switch + Off/Slope/Aspect/Freezing overlay picker
│   │   │   ├── FreezingLegend.tsx # Freezing level readout, forecast-hour slider, bands
│   │   │   ├── OverlayLegend.tsx  # Slope bands or aspect compass rose
│   │   │   ├── AtesLegend.tsx     # ATES class swatches + exposure-not-danger caveat
│   │   │   ├── NavigationAid.tsx  # Centre crosshair + lat/lng, elevation, bearing readout
│   │   │   ├── LocateControl.tsx  # GPS toggle: centre on the user once, then a moving dot
│   │   │   └── BasemapControl.tsx
│   │   ├── navigation.ts      # Reads the map centre for NavigationAid
│   │   ├── missingImages.ts   # One missing-image resolver per map, shared by the layers that draw icons on demand
│   │   └── mapConfig.ts       # Maptiler styles, source definitions
│   ├── panels/
│   │   ├── LayerPanel/        # Layer toggles, item counts, filter by tag
│   │   ├── DetailPanel/       # Route/track/waypoint/photo view/edit/create
│   │   ├── SettingsPanel/     # API key, map defaults, ATES areas, export/import, tags
│   │   └── SearchPanel/       # Global search
│   ├── features/
│   │   ├── auth/              # Sign-in: authApi (fetch to /api/auth), AuthGate, SignInScreen, library load/reset
│   │   ├── routes/            # Route import, form, list
│   │   ├── tracks/            # Track import, form, list
│   │   ├── waypoints/         # Waypoint creation, form
│   │   ├── photos/            # Photo upload, EXIF processing, placement, viewer
│   │   ├── convert/           # Route ↔ track conversion from the edit form (takes the new type's default colour)
│   │   ├── ates/              # ATES KMZ import (atesImport.ts) and its toast/layer/framing (runAtesImport.ts)
│   │   ├── munter/            # Munter time calculator: maths (munter.ts), panel, coloured profile
│   │   ├── temperature/       # Temperature by elevation: lapse-rate maths (lapseRate.ts), TemperaturePanel
│   │   ├── routeDraw/         # Route drawing: line model (controls + filled-in segments), RouteDrawPanel
│   │   ├── slopeProfile/      # Terrain slope under a route/track: sampling maths, summary, SlopeProfileSection
│   │   ├── aspectSummary/     # Aspects and elevation bands a route/track crosses: maths, AspectRose, AspectSummarySection
│   │   ├── conditions/        # Route conditions: avalanche forecast + multi-model weather, parsers, ConditionsSection
│   │   ├── terrainPoint/      # Terrain at a tapped point: readTerrainAt, TerrainReadout (popup body)
│   │   ├── snowpack/          # Snowpack journal: season maths, validate, summary, note dialog, season view and charts
│   │   └── backup/            # ZIP backup read/write via fflate
│   ├── components/
│   │   ├── ElevationProfile/  # Recharts elevation chart; hover marks the point on the map (layers/ProfileHoverMarker.tsx)
│   │   ├── TagPicker/
│   │   └── FileDropzone/
│   ├── hooks/
│   │   ├── useStorage.ts      # Storage provider hook
│   │   ├── useMap.ts          # MapLibre map instance access
│   │   ├── useGpx.ts          # GPX parsing hook
│   │   └── useEscapeKey.ts    # Global ESC handler with placement/edit/close precedence
│   ├── utils/
│   │   ├── gpx.ts             # GPX parser
│   │   ├── atesKml.ts         # Avalanche Canada ATES KMZ/KML reader
│   │   ├── exif.ts            # EXIF reading (orientation, GPS, bearing, altitude, date)
│   │   ├── image.ts           # Re-encode JPEG with applied orientation, generate thumbnails
│   │   ├── hash.ts            # SHA-256 of bytes (for source_hash); pure-JS fallback off HTTPS
│   │   ├── id.ts              # newId(): UUID v4, with a fallback off HTTPS
│   │   ├── geo.ts             # Coordinate utilities, distance, elevation
│   │   ├── format.ts          # Distance, elevation, duration formatting; isValidHex
│   │   └── debug.ts           # Debug-logging helper, gated by localStorage flag
│   └── types/
│       └── index.ts           # Shared TypeScript types
```

---

## Storage Interface

All data access in application code must go through the `StorageProvider` interface, never directly to the SQLite implementation. This is the key abstraction that makes the backend swappable.

```typescript
// src/storage/interface.ts

export interface StorageProvider {
  // Routes
  getRoutes(): Promise<Route[]>
  getRoute(id: string): Promise<Route | null>
  saveRoute(route: Route): Promise<void>
  deleteRoute(id: string): Promise<void>
  getRouteBySourceHash(hash: string): Promise<Route | null>

  // Tracks
  getTracks(): Promise<Track[]>
  getTrack(id: string): Promise<Track | null>
  saveTrack(track: Track): Promise<void>
  deleteTrack(id: string): Promise<void>
  getTrackBySourceHash(hash: string): Promise<Track | null>

  // Waypoints
  getWaypoints(): Promise<Waypoint[]>
  getWaypoint(id: string): Promise<Waypoint | null>
  saveWaypoint(waypoint: Waypoint): Promise<void>
  deleteWaypoint(id: string): Promise<void>

  // Photos
  getPhotos(): Promise<Photo[]>
  getPhoto(id: string): Promise<Photo | null>
  savePhoto(photo: Photo, blob: Blob, thumb: Blob): Promise<void>
  updatePhotoMetadata(photo: Photo): Promise<void>
  getPhotoBlob(id: string): Promise<Blob | null>
  getPhotoThumb(id: string): Promise<Blob | null>
  deletePhoto(id: string): Promise<void>

  // Tags
  getTags(): Promise<Tag[]>
  saveTag(tag: Tag): Promise<void>
  deleteTag(id: string): Promise<void>
  setEntityTags(entityType: EntityType, entityId: string, tagIds: string[]): Promise<void>
  // Reads of tag arrays are baked into the entity getters above (the storage layer
  // hydrates `tags: string[]` from the entity_tags junction table).

  // ATES areas (Phase 12): listed by name (case-insensitive) with full geometry; not tagged
  getAtesAreas(): Promise<AtesArea[]>
  saveAtesArea(area: AtesArea): Promise<void>   // insert or replace by id
  deleteAtesArea(id: string): Promise<void>

  // Folders (Phase 15): one level; items point at a folder through folder_id (null = Unfiled)
  getFolders(): Promise<Folder[]>               // sort_order, then name ignoring case, then id
  saveFolder(folder: Folder): Promise<void>     // insert or replace by id
  deleteFolder(id: string): Promise<void>       // its items become Unfiled, never deleted
  // Map visibility: sets `hidden` on items of one type, leaving updated_at alone
  setHidden(entityType: EntityType, ids: string[], hidden: boolean): Promise<void>

  // Snowpack journal (Phase 25): dated notes and each season's phase dates; not tagged, filed or mapped
  getSnowpackNotes(): Promise<SnowpackNote[]>            // date, then created_at, then id
  saveSnowpackNote(note: SnowpackNote): Promise<void>     // insert or replace by id
  deleteSnowpackNote(id: string): Promise<void>           // unknown ids are a no-op
  getSnowpackSeasons(): Promise<SnowpackSeason[]>         // only changed seasons, by season
  saveSnowpackSeason(season: SnowpackSeason): Promise<void> // insert or replace by (user_id, season)

  // Backup
  exportAll(): Promise<{ bundle: ExportBundle; photos: Map<string, Blob>; thumbs: Map<string, Blob> }>
}

// SQL and in-memory only. The browser's HttpStorageProvider is deliberately not
// one: bulk restore is a server command (`cli.js restore`), never an API route.
export interface ImportableStorage extends StorageProvider {
  importAll(bundle: ExportBundle, photos: Map<string, Blob>, thumbs: Map<string, Blob>): Promise<void>
}
```

### Implementations

```
browser                                   server
HttpStorageProvider ── fetch /api/* ──▶  Hono app (server/app.ts)
                                            │
                                            ▼
                                         SqlStorageProvider ── SqlBackend ──▶ NodeSqlBackend
                                         (src/storage/sqlProvider.ts)         node:sqlite + files
```

- **`HttpStorageProvider`** (`src/storage/http.ts`) is the only provider the app uses. It maps each method to an `/api` call: 404 on a read becomes `null`, other failures throw `HttpStorageError` with the server's message, and an unreachable server or a server schema newer than the build fails `init()` clearly. `exportAll` assembles the bundle from the list endpoints; the server has no export endpoint, because it would have to load every blob to answer one.
- **`SqlStorageProvider`** (`src/storage/sqlProvider.ts`) is the only code that contains SQL. It runs `ensureSchema` in `init()` and talks to a `SqlBackend` (`all`/`one`/`run`/`tx` plus blob read/write/delete).
- **`NodeSqlBackend`** (`server/nodeBackend.ts`) implements `SqlBackend` on `node:sqlite` and the filesystem under `DATA_DIR`.
- **`InMemoryStorageProvider`** (`src/storage/memory.ts`) backs most unit tests.

All four run the same `storageContract()` suite (`src/storage/contract.ts`); `SqlStorageProvider` and `InMemoryStorageProvider` also run `importContract()`, the `importAll` cases. `server/httpProvider.test.ts` runs it end to end: `HttpStorageProvider` → the Hono app in-process (via `app.fetch`, no network) → `SqlStorageProvider` → `node:sqlite` in a temp directory.

`updatePhotoMetadata` rewrites only the row and tag junction rows; it never touches the stored photo files. All photo edits (including drag-to-reposition) use it.

**Notable absences**: there are no `linkPhotoToRoute` / `linkPhotoToTrack` / `unlinkPhoto` methods. Photos do not link to routes, tracks, or waypoints; spatial proximity on the map is the relationship.

---

## Server

One Node process serves the built SPA and the API (`server/main.ts`, bundled by `vite.server.config.ts` into `dist-server/main.js` with its dependencies inlined, so the Docker image carries no `node_modules`). The same build bundles the command line (`server/cliMain.ts` → `dist-server/cli.js`, see "Command line" below); code both use goes into a shared chunk in `dist-server/assets/`. In development, `server/devPlugin.ts` mounts the same API inside the Vite dev server, so `npm run dev` is still one process on one port, with data in `./data`.

### Data directory

```
DATA_DIR (/data in Docker)
├── couloir.db             the library: SQLite, WAL mode, foreign keys on
├── auth.db                accounts and sessions: SQLite, owned by BetterAuth's own schema
├── auth-secret            session-signing key (mode 0600), unless BETTER_AUTH_SECRET is set
├── photos/{id}.jpg        full-size photo
├── photos/{id}_thumb.jpg  thumbnail
└── backups/               daily snapshots: couloir-YYYYMMDD.db, auth-YYYYMMDD.db
```

### API

One route per `StorageProvider` method, plus BetterAuth's endpoints under `/api/auth/`. Everything except `/api/health` and `/api/auth/*` needs a session (`401 { error: 'sign in required' }`; see "Sign-in" below). Writes return `204`; missing entities and blobs `404 { error }`; bad input `400 { error }`; an oversized body `413 { error }`; anything else `500 { error: 'internal error (reference …)' }`, with the real error logged to stderr under the same reference. Bodies are limited to 16 KB under `/api/auth/`, 50 MB for a photo upload and 25 MB otherwise (`limitBody()` in `server/app.ts`); the library limits apply after the session check. Every response carries `nosniff`, `frame-ancestors 'none'` and a referrer policy, plus HSTS when `PUBLIC_URL` is https (`securityHeaders()`).

| Method | Path | |
|---|---|---|
| GET | `/api/health` | `{ ok, schemaVersion }`. No session needed (Docker's healthcheck) |
| GET / POST | `/api/auth/*` | BetterAuth: `get-session`, `sign-in/username`, `sign-out`, … No session needed; its own rules apply |
| GET | `/api/config` | `{ maptilerKey }` from `MAPTILER_KEY`, or null |
| GET / PUT / DELETE | `/api/routes[/:id]`, `/api/tracks[/:id]`, `/api/waypoints[/:id]` | list / read / upsert / delete |
| GET | `/api/routes/by-hash/:hash`, `/api/tracks/by-hash/:hash` | duplicate detection |
| GET | `/api/photos[/:id]`, `/api/photos/:id/full`, `/api/photos/:id/thumb` | metadata and JPEGs |
| PUT | `/api/photos/:id` | new photo: multipart `photo` (JSON) + `full` + `thumb` |
| PATCH | `/api/photos/:id` | metadata and tags only |
| GET / PUT / DELETE | `/api/tags[/:id]` | |
| GET / PUT / DELETE | `/api/ates-areas[/:id]` | list (with geometry) / upsert / delete |
| PUT | `/api/entity-tags/:type/:id` | `{ tagIds }` |
| GET / PUT / DELETE | `/api/folders[/:id]` | list / upsert / delete (items become Unfiled) |
| PUT | `/api/hidden/:type` | `{ ids, hidden }`: set the map switch on items of one type |
| GET / PUT / DELETE | `/api/snowpack/notes[/:id]` | list / upsert / delete. A `PUT` body goes through `parseSnowpackNote()`; a bad one is `400` with its reason |
| GET / PUT | `/api/snowpack/seasons[/:season]` | list / upsert one season's phase dates. `:season` is a season name (`2026-27`) and must match the body; checked by `parseSnowpackSeason()` |


There is deliberately no route for bulk restore or for downloading the database: those act on the whole library and are server commands.

- **IDs** must match `^[A-Za-z0-9_-]{1,64}$` before they reach storage, since they become file names; the backend also refuses any blob path that resolves outside `DATA_DIR`. A `PUT` body's `id` must match the URL.
- **Caching**: photo JPEGs are immutable per id (`Cache-Control: private, max-age=31536000, immutable`): `private` so a CDN or tunnel in front never hands one person's photo to another. Hashed `/assets/*` bundles are immutable; `index.html`, `sw.js` and the manifest are `no-cache`. Extension-less paths fall back to `index.html`.
- **Concurrency**: one SQLite connection serves every request, so `NodeSqlBackend.tx()` is synchronous from `BEGIN` to `COMMIT`: an `await` inside it would let another request's statements join the transaction. Writes are last-write-wins.
- **`node:sqlite` is loaded through `createRequire`** (`server/sqlite.ts`). Vitest 2's module runner strips the `node:` prefix from every builtin except `node:test`, so `import 'node:sqlite'` fails under test. Import `DatabaseSync` from `./sqlite`, never from `node:sqlite`.
- **Shutdown**: on SIGTERM/SIGINT the server stops accepting connections, waits for in-flight requests and any running snapshot (up to 5 s), then closes both databases, which checkpoints their WALs.

### Backups

At startup and every 24 hours, `VACUUM INTO` writes `backups/couloir-YYYYMMDD.db` and `backups/auth-YYYYMMDD.db` (UTC date) via a temp file and rename; the newest `BACKUP_KEEP` (default 14) of each are kept. Each is snapshotted and pruned on its own, so one failing (logged) doesn't stop the other, and a failed one's old snapshots stay. The auth snapshot reads through a separate read-only connection, since BetterAuth may hold a transaction open on its own and `VACUUM` can't run inside one. A tick that arrives while a snapshot is running is skipped. Photos are not in the snapshots: they're immutable files covered by backing up the volume. The ZIP export (below) is the all-in-one copy.

### Command line

`server/cli.ts` holds the commands; `server/cliMain.ts` is the entry (`dist-server/cli.js`, or `npm run cli -- <command>` in development). It reads `DATA_DIR` and `BACKUP_KEEP` like the server and can run while the server is up: its connection has the same `busy_timeout`, so SQLite's WAL serializes its writes with the server's.

- `backup`: `backupNow()`, the same snapshots and prune the daily schedule does, for both databases. Exits 1 if either snapshot failed.
- `restore <zip> [--yes]`: `readBackup` → `prepareImport` → `SqlStorageProvider.importAll`, after printing what the ZIP holds and asking. There is no image library on the server, so a photo whose thumbnail is missing from the ZIP gets its full image as the thumbnail. Open browsers see the result after a reload.
- `user add <username> [--name …] [--email …]`, `user reset-password <username>`, `user list`, `user remove <username> [--yes]`: accounts in `auth.db`, through `server/auth.ts` (`createAccount`, `resetPassword`, `listAccounts`, `removeAccount`). There is no public sign-up, so this is the only way to make an account. The username is checked before the password is asked for. On a terminal the password is typed twice without echo (`server/passwordPrompt.ts`); otherwise it's the next line of stdin. Resetting a password ends that account's sessions.

A question (restore, remove) is only asked on a terminal; without one the answer is no, so scripts pass `--yes`.

Neither entry may use top-level `await`: the bundle inlines BetterAuth's dynamic imports as module namespaces placed after the entry code, and a top-level `await` would run before they're initialized.

### Plain HTTP

Browsers only provide some APIs in secure contexts (HTTPS or localhost), and on a LAN address like `http://unraid:8080` they are missing. The app works there anyway: `newId()` builds UUIDs from `getRandomValues` when `crypto.randomUUID` is absent, `sha256Hex` falls back to a pure-JS SHA-256 when `crypto.subtle` is absent (identical digests), and service-worker registration failure is ignored (the app just can't be installed). Any new use of a secure-context-only API needs the same treatment. HTTPS options (Tailscale, reverse proxy) are in `docs/DEPLOY.md`.

### Sign-in

Every `/api` request needs a session except `/api/health` and BetterAuth's own `/api/auth/*`. The app shell (`index.html`, JS, CSS, icons) is public: it holds no data and must load before it can show the sign-in screen.

- **`server/auth.ts`** builds BetterAuth on its own `DatabaseSync` (`DATA_DIR/auth.db`, from `server/sqlite.ts`) and migrates it at startup with `getMigrations()`, never through `src/storage/migrations`. Username and password sign-in (the `username` plugin), no public sign-up (`disableSignUp`), sessions of 60 days renewed daily, no cookie cache (ending a session takes effect at once), telemetry off. Accounts are made only by the CLI (`createAccount`, through BetterAuth's internal adapter and password hasher). BetterAuth needs an email per user, so a placeholder `<username>@users.couloir.invalid` stands in.
- **`createApp({ storage, config, auth, access })`** takes `auth: AppAuth` (`getUser(headers)`, `handler(request)`), not BetterAuth itself, so route tests pass `stubAuth()` (`server/testAuth.ts`); `server/auth.test.ts` runs the real thing. `auth` is required: no setting turns sign-in off. Middleware order on `/api/*`:
  1. **Origin check.** A non-GET request whose `Origin` isn't trusted gets `403 { error: 'cross-origin request refused' }`. With no `Origin`, `Sec-Fetch-Site: cross-site` is refused; requests with neither header (curl) pass. Needed because BetterAuth's username sign-in skips its own CSRF check.
  2. **`/api/auth/*` → BetterAuth**, after the server replaces `x-couloir-client-ip` with the client's address: the socket's, or with `TRUST_PROXY` the rightmost `X-Forwarded-For` entry (`unknown` if there's none). BetterAuth rate-limits by that header only (sign-in: 5 a minute per address), so a client can't fake its way around the limit.
  3. **Guard.** `auth.getUser()`, then `401` or `c.set('user', user)` (typed by `AppEnv`), for Phase 24's per-user queries.
- **Access settings** (`settingsFromEnv()`): `PUBLIC_URL` (the one public https address: trusted origin, BetterAuth's `baseURL`, Secure cookies), `TRUSTED_ORIGINS`, `TRUST_PROXY`. Without `PUBLIC_URL` (LAN mode) the request's own host is trusted over http or https, since behind `tailscale serve` or an HTTPS proxy the server sees http while the browser's `Origin` says https. `allowedOrigins()` feeds both the origin check and BetterAuth's `trustedOrigins`. The startup log says which mode is in effect (`describeAccess()`).
- **Unused BetterAuth endpoints are off** (`disabledPaths` in `server/auth.ts`): email sign-in, which would sit outside the sign-in rate limit, and the username availability check.
- **Sign-in log**: one line per attempt with the status, client address and username (`logSignIn()`), cleaned by `forLog()`. The body is never logged.
- **File modes**: `auth.db` and its snapshots are `0600` (`server/privateFile.ts`), set per file rather than by a umask so the library and photos stay manageable from shares.
- **Secret**: `BETTER_AUTH_SECRET`, else `DATA_DIR/auth-secret`, generated once (`loadSecret()`), so sessions survive restarts and image updates.
- **Browser**: `src/features/auth/authApi.ts` calls the endpoints with `fetch` (no `better-auth/client` in the bundle). `useAuthStore` (`checking` | `signedIn` | `signedOut` | `unreachable`) and `AuthGate`, which wraps `<App />` in `main.tsx`, show the loading, sign-in or unreachable screen until signed in. `check()` and `signIn()` call `loadLibrary()` (the server's Maptiler key, then every store's load); `signOut()` and any `401` (`HttpStorageProvider`'s `onUnauthorized` → `markSignedOut()`) call `resetLibrary()`, which empties the library stores and closes what's open, so the next person on that browser never sees the last one's library. Settings → Account shows the username and **Sign out**.

With one account, every signed-in request is the owner. Data rows still carry `user_id = 'local'`; Phase 24 gives each user a private library (ATES areas stay shared).

---

## Maptiler Integration

The key in effect is the browser's own key, stored in `localStorage` under `couloir_maptiler_key`, or failing that the server's `MAPTILER_KEY`, fetched from `/api/config` at startup and held in memory only (so a change on the server applies on reload). The settings store exposes the effective `maptilerKey` plus `maptilerKeySource` (`'local' | 'server'`); Settings labels a server key and offers "Use server key" to drop a local override. The key is injected into all map style URLs and terrain source URLs.

### Style URLs

```
Satellite:  https://api.maptiler.com/maps/satellite/style.json?key={KEY}
Outdoor:    https://api.maptiler.com/maps/outdoor-v2/style.json?key={KEY}
Winter:     https://api.maptiler.com/maps/winter-v2/style.json?key={KEY}
```

### Terrain Source

```javascript
map.addSource('maptiler-dem', {
  type: 'raster-dem',
  url: `https://api.maptiler.com/tiles/terrain-rgb-v2/tiles.json?key=${KEY}`,
  tileSize: 256
})

map.setTerrain({
  source: 'maptiler-dem',
  exaggeration: 1.5  // user-adjustable, stored in settings
})
```

The map will not initialize if no API key is set. The app shows the settings panel with a prompt to enter the key.

### Terrain Overlays

Slope-angle and aspect shading are computed in the browser from the same terrain-rgb tiles as 3D terrain. No third-party slope tiles are involved. At most one overlay shows at a time: two opaque colour schemes on top of each other are unreadable.

- `main.tsx` registers two MapLibre custom protocols, `slope://{z}/{x}/{y}` and `aspect://{z}/{x}/{y}` (`src/map/slope/overlayProtocol.ts`). Both use one loader, so they share the `tiles.json` lookup. The handler reads the Maptiler key live from the settings store.
- For each tile, it looks up the DEM tile URL template from `terrain-rgb-v2/tiles.json`. This is fetched once per key and cached; a failed lookup is dropped from the cache so the next tile retries. It then fetches the matching DEM tile, using MapLibre's abort signal.
- Decode: `elevation = -10000 + (R·65536 + G·256 + B) · 0.1`. `createImageBitmap` is called with `colorSpaceConversion: 'none'` so colour management can't alter the encoded elevations.
- Gradient: Horn's 3×3 method, computed once per tile; slope and aspect both derive from it. Ground pixel size comes from the tile's centre latitude. Pixels past the tile edge are linearly extrapolated, so seams stay minimal without fetching neighbouring tiles.
- Colours (`SLOPE_BANDS`): 12–24° green, 25–29° yellow, 30–34° orange, 35–39° red, 40–44° purple, 45°+ blue. Below 12° is transparent. The colours are literal hex because they're painted into pixels.
- Aspect is the compass bearing the slope faces (downhill direction), coloured in eight 45° sectors (`ASPECT_SECTORS`): N red, NE orange, E yellow, SE green, S teal, SW blue, W violet, NW magenta. Pixels flatter than 12° (`ASPECT_MIN_SLOPE_DEG`, the first slope band) are transparent. The legend is a compass rose.
- DEM 404/204 returns a transparent tile, so it doesn't trip the tile-error monitor. Other HTTP errors are thrown and count toward the banner.
- `TerrainOverlayLayer` (one instance per overlay) adds a `raster` source (`tileSize` 512, minzoom 10, maxzoom 14; MapLibre stretches tiles above that). Its layer goes before the first layer that is either a basemap `symbol` layer or a Couloir layer, so it sits under the labels and under our own data. The layer is always installed; toggling only changes `visibility`.
- Off by default, since every overlay tile costs a Maptiler request. The map control picks Off / Slope / Aspect; the shared opacity is set in Settings. Both are saved in `localStorage` (`couloir_terrain_overlay`, `couloir_overlay_opacity`).
- Accuracy: the DEM is roughly 30 m, so short steep features (cliff bands, rolls, gully walls) read lower than reality. The legend says so.

#### DEM sampler

`createDemSampler()` (`src/map/dem/demSampler.ts`) returns ground elevations for any list of points from the same terrain-rgb tiles, fetched directly at `DEM_SAMPLE_ZOOM` (12: ~12 m per pixel at 50° N on 512 px tiles, finer than the ~30 m DEM; a tile covers ~6 km). Points are grouped by tile, each tile is fetched once (in-flight loads are shared), decoded with `decodeTerrainRgb` and kept in an LRU of 48 tiles; elevations are bilinear between pixel centres. 204/404 give `null`; other failures reject; an aborted signal rejects with `AbortError`. Unlike `queryElevation()` on the live map it works with 3D terrain off and away from the viewport. The app instance (`getDemSampler()`, `src/map/dem/index.ts`, swappable with `setDemSampler()` in tests) shares the `tiles.json` lookup (`demTemplate.ts`) with the overlay protocols. Route drawing and the slope profile (see "Slope Along Routes and Tracks") use it; it is meant for any feature that needs terrain along a line.

#### Freezing level

- The third overlay, `freezing://{z}/{x}/{y}?m=<metres>`, colours each DEM pixel blue at or above the freezing level and orange below it (`FREEZING_BANDS`, `src/map/slope/freezingBands.ts`). No gradient is computed. The level is in the URL, so `TerrainOverlayLayer` calls `setTiles()` on its source when it changes; with no `m` the loader returns an empty tile without fetching the DEM.
- The level comes from Open-Meteo (`api.open-meteo.com`, free, no key, CORS-enabled, called from the browser): model `gem_seamless`, hourly `temperature_2m` plus temperature and geopotential height at 850/700/600/500 hPa, `forecast_hours=73`. GEM publishes no `freezing_level_height`, so `computeFreezingLevel()` (`src/features/freezing/freezingLevel.ts`, ported from the esp32_avalanche display) takes the highest height where the temperature drops through 0 °C going up, interpolated between the model ground and the pressure levels above it. Freezing at the model ground paints everything blue (`FREEZING_EVERYWHERE_M`).
- One point: the map centre, rounded to 0.01°. `FreezingLevelSync` fetches when the overlay is switched on, then on `moveend` once the centre is more than 10 km from the forecast point or the forecast is over an hour old (also checked every 5 minutes). A newer load aborts an older one.
- `useFreezingLevelStore` (`src/store/freezingLevel.ts`) holds the forecast, load state, the clock (`now`) and the forecast-hour offset (0–72, not persisted). The legend's slider sets the offset; the tiles use the hour nearest `now + offset`.
- Open-Meteo data is CC BY 4.0: the source carries a map attribution and the legend links to open-meteo.com.

### ATES Ratings

Avalanche Canada's ATES ratings are imported from the per-area KMZ files its Trip Planner offers ("Download ATES data as KMZ", behind a usage and disclaimer dialog). Avalanche Canada has no public ATES API or tile service. For ATES, Couloir only reads files the user downloads. Other Avalanche Canada data, such as the avalanche forecast, may be fetched for Couloir's own features (see AGENTS.md).

- **Reading** (`src/utils/atesKml.ts`): `readKmz` unzips with `fflate` and takes `doc.kml` (or the first `.kml`); `parseAtesKml` reads it with `DOMParser`. Placemarks are typed by `styleUrl`: `area_styles` is the boundary, `zone_{green,blue,black}_style` are Simple/Challenging/Complex zones, `ates_line_*` are rated lines, plus `avalanche_path_styles`, `decision_point_styles`, `access_road_styles` (access routes) and `point_of_interest_{parking,cabin,destination,other}_styles` (points of interest; an unknown type becomes `other`). A zone whose style isn't recognised takes its class from the enclosing `Class N – …` folder (0 = non-avalanche, 4 = extreme); one with neither is skipped and counted. The KMZ's icons are dropped: points of interest are drawn as waypoint-style markers (`wp:<icon>:<HEX>` images, `ATES_POI_ICONS`). `MultiGeometry` becomes one feature per part; altitude is dropped.
- **Import** (`src/features/ates`): `importAtesKmz` saves the area. Re-importing an area with the same name (ignoring case) replaces it in place, keeping its id and `imported_at`, because Avalanche Canada revises ratings. `runAtesImport` (from Settings or a `.kmz` dropped on the map) toasts each outcome, turns the layer on and frames the last area.
- **Layer**: `AtesLayer` draws every area from one GeoJSON source (attribution "ATES ratings © Avalanche Canada"). Its layers are inserted before the first basemap `symbol` layer or Couloir entity layer, so they sit above the slope/aspect raster (which goes under all Couloir layers, ATES included) and below routes, tracks, waypoints and photos. Fill colours are fixed per class (`ATES_CLASS_COLORS`), not taken from the KML.
- **Controls**: a separate ATES switch in the terrain control (shown once an area exists) with a legend of the classes present and the caveat that ATES rates exposure, not today's danger. Its fill opacity is set in Settings. Both are saved in `localStorage` (`couloir_ates_enabled`, default on; `couloir_ates_opacity`, default 0.45).
- **Click**: handled by `MapClickPopup` (see Terrain at a Point). When the layer is on, a point of interest, decision point or access route under the click opens its own popup (`atesPopupContent`, built with `textContent` because the strings come from an imported file), preferred in that order. A zone adds its area, class and definition to the terrain readout. Switching the layer off closes a popup showing ATES data.

### Error handling

API key and tile failures are surfaced explicitly rather than producing a silent dark map:

1. **Startup style fetch**: when loading a basemap style URL, a non-2xx response surfaces an inline error message ("Couldn't load Maptiler style — your key may be invalid or revoked") and auto-opens the Settings panel with the key field focused.
2. **Runtime tile errors**: subscribe to MapLibre's `error` event. If three or more tile errors occur within a 10-second rolling window, show a non-modal banner at the top of the map area: "Tile loading is failing — your key may be invalid or over quota. Open Settings."
3. **Key change**: when the user updates the key in Settings, re-create the map sources in place (no full page reload). The active basemap and all custom layers persist.

The error banner is dismissable but reappears if errors continue.

---

## State Management

Zustand is used for all application state. The store is divided into slices:

- **routes, tracks, waypoints, photos, tags, atesAreas, folders, snowpack**: mirror the storage layer. Each slice loads on app startup (and again after a restore), and mutations call through to the storage provider then update local state.
- **ui**: panel state, placement state, layer visibility toggles, tag filters, the Layers tree's expanded groups and the "New items go to" folder (both per browser), active basemap, terrain exaggeration, terrain overlay choice (off/slope/aspect/freezing) and its opacity, the ATES switch and its opacity, error banner state.

### Panel and placement state

The detail panel doubles as a viewer, an editor, and a creation form. Placement mode runs in parallel on the map. To prevent invalid combinations, both states are modeled as discriminated unions:

```typescript
type PanelState =
  | { mode: 'idle' }
  | { mode: 'view';   entityType: EntityType; entityId: string }
  | { mode: 'edit';   entityType: EntityType; entityId: string; draft: EntityDraft }
  | { mode: 'create'; entityType: 'waypoint'; draft: EntityDraft }
  | { mode: 'create'; entityType: 'photo'; draft: EntityDraft; pending: PendingPhoto }
  | { mode: 'station'; stationId: string }   // Phase 26: a weather station, not a library entity

type PlacementState =
  | { mode: 'idle' }
  | { mode: 'waypoint' }
  | { mode: 'photo'; pending: PendingPhoto }
  | { mode: 'route' }   // Phase 17: drawing or reshaping a route line (see Route Drawing)
```

The pending photo moves from `placement.photo` to the `create` photo panel on `completePlacement`. The UI store owns its `preview` object URL and revokes it on the transition that drops the last reference.

All transitions go through explicit actions on the UI slice:

| Action | From → to |
|---|---|
| `openEntity(type, id)` | any → `panel.view` |
| `editCurrent()` | `panel.view` → `panel.edit` |
| `closePanel()` | any → `panel.idle` |
| `startWaypointPlacement()` | `placement.idle` → `placement.waypoint` |
| `startPhotoPlacement(pending)` | `placement.idle` → `placement.photo` |
| `startRouteDrawing()` | → `placement.route` (called by the route draw store) |
| `completePlacement(lat, lng)` | `placement.waypoint` / `placement.photo` → `panel.create` (placement → idle); no-op for `route` |
| `cancelPlacement()` | `placement.*` → `placement.idle` |

The map subscribes only to `PlacementState` (cursor and click handling). The detail panel subscribes only to `PanelState`. They communicate via actions, never via shared mutable state.

### Tag filters

`ui.tagFilters` holds a list of tag IDs per layer (`routes`, `tracks`, `waypoints`, `photos`). An entity passes when it carries **any** of the selected tags (OR semantics); an empty list means no filter. Filtering runs in JS (`filterByTags`) before each layer builds its GeoJSON, not through MapLibre filter expressions. Deleting a tag prunes it from every filter.

Global search ignores tag filters. Clicking a search result turns the entity's layer on if it is hidden, switches the item and its folder back on (`revealItem`), frames the entity on the map and opens its detail panel. A hit that is tag-filtered out still opens and is framed, but does not render on the map (accepted for the MVP).

### Folders and map visibility

Phase 15. Routes, tracks, waypoints and photos can be filed in one folder each (`folder_id`, null = Unfiled). Folders are one level deep. An item is drawn only when all of these hold:

```
category switch on (ui.layerVisibility, the layer's layout visibility)
AND folder on (folder.visible; Unfiled is always on)
AND item on (!item.hidden)
AND passes the category's tag filter
```

The switches are independent: turning a folder off leaves its items' `hidden` flags alone, so turning it back on restores what was hidden item by item. `selectShown()` (`src/features/folders/visibility.ts`) applies the folder, item and tag conditions; every map layer and the Layers-tab counts use it, never `filterByTags` alone. `offMapReason()` gives the Layers tree the reason an item isn't drawn, broadest first (category, folder, item, tag).

**Show all / Hide all** inside a folder (`src/features/folders/folderActions.ts`) write every item's own switch across all four types, ignoring tag filters and category switches, with one `setHidden` request per type. Show all also turns the folder on; Hide all leaves the folder's switch alone, so switching a few items back on shows just those. The tree offers them in each folder's menu, and inline while a folder is mixed.

The Layers tab opens with **Add to library** (`AddMenu.tsx`), one button whose menu holds Import GPX, Add Waypoint, Add Photo and the "New items go to" folder; the menu is hidden rather than unmounted when it closes, so the file inputs survive the picker opening. It then lists folders in alphabetical order (then Unfiled) with their items (`src/panels/LayerPanel/FolderTree.tsx`): a map switch per folder and item, shown-of-total counts, and a menu with Rename, Zoom to folder, Show only this folder, Show/Hide all items and Delete. New items (GPX imports by any path, waypoints, photos) are filed into the "New items go to" folder, read through `resolveImportFolderId()`, which drops an id whose folder no longer exists so a save can't break the foreign key. Replacing a duplicate GPX keeps the existing item's folder.

**Moving items** (Phase 16) goes through one action, `moveToFolder(type, id, folderId)` in `folderActions.ts`, which calls the type's store `update` (so filing is an edit and bumps `updated_at`, as the Edit form does), writes nothing when the item is already there, and leaves the item's own switch alone. Three ways in: drag an item row onto another folder or Unfiled in the tree (native HTML5 drag and drop; the tree keeps the dragged item in React state, shows Unfiled as a drop target while dragging even when empty, and highlights the group under the pointer); the Move button on each row (the other folders, Unfiled and New folder…), which is the path on touch screens and from the keyboard, where native drag and drop doesn't reach; and the Folder picker in every detail panel's view mode, which saves on change.

### Global ESC key handler

`useEscapeKey()` owns the ESC key with this precedence:

0. If `placement.mode === 'route'`, the route draw store handles it: deselect a selected point, else close an open discard prompt, else Cancel (which asks first when there are changes).
1. If `placement.mode !== 'idle'`, cancel placement.
2. Else if `panel.mode === 'edit'`, exit to view.
3. Else if `panel.mode !== 'idle'`, close the panel.
4. Else no-op.

The snowpack journal's season view and its dialogs aren't in this chain: each listens for ESC itself in the capture phase and stops it there (see "Snowpack Journal").

---

## GPX Parsing and Import

GPX files are parsed client-side using the browser's `DOMParser`. No external library is needed.

- `<rte>` / `<rtept>` elements → Route geometry
- `<trk>` / `<trkpt>` elements → Track geometry
- `<wpt>` elements → ignored in MVP (post-MVP: optional waypoint import)
- Elevation from `<ele>` child elements
- Timestamps from `<time>` child elements (tracks)
- Name from `<name>`, description from `<desc>`

Parsed geometry is stored as a GeoJSON `LineString` with elevation in the Z coordinate. The raw GPX XML is **not** stored; the SHA-256 hash of the imported file bytes is stored as `source_hash` for duplicate detection.

### Multi-segment tracks

Trackpoints from all `<trkseg>` elements are concatenated into one `LineString`. Time fields are computed across all trackpoints (see below) — segment boundaries are not preserved.

### Time computation

For tracks with timestamps:

- `duration_s` = total elapsed time = `last_ts - first_ts`. Includes any gap.
- `moving_time_s` = sum of inter-point durations where instantaneous speed (haversine distance / dt) is at or above `MOVING_SPEED_THRESHOLD_M_S` (defined in `DATA-MODEL.md`). Excludes both recorder-paused gaps *and* within-segment idle.

Both fields are nullable when the GPX has no timestamps.

## Time Calculator

A Munter-method time estimate (`src/features/munter/`): `time [h] = (distance [km] + elevation [m] / 100) / rate`, with fixed rates per travel mode and grade in `MUNTER_RATES` (Hiking 4 up / 6 down, Skiing 4 / 10, Bushwhacking 2 / 2). Metric only.

- **Panel**: `MunterPanel` takes the detail panel's place on the right (`App.tsx` renders one or the other), so the map stays visible. Opened from the sidebar's Tools tab (manual legs), Estimate time on a route or track detail panel, or Load GPX… inside the panel. Opening another entity (a map click, a search result) closes it; ESC closes it first.
- **State**: `useMunterStore` (`src/store/munter.ts`): open flag, source (`manual` / `route` / `track` / `file`), manual legs, per-leg edits for the current line, breaks, start time, split threshold and the hovered leg. Manual legs, breaks, start time and threshold are saved in `localStorage` (`couloir_munter_legs`, `couloir_munter_breaks`, `couloir_munter_start`, `couloir_munter_threshold`). Nothing goes to the server.
- **Legs**: `splitLine()` splits a line into alternating uphill and downhill legs at its turning points, ignoring reversals smaller than the threshold (Settings, default 30 m); a smaller tail joins the last leg. A leg's elevation is the net change between its turning points. The user can change each leg's grade and travel mode (default Skiing); edits reset when the line or the threshold changes.
- **Comparison**: for a track with timestamps, calculated travel time against `moving_time_s` and the total with breaks against `duration_s`. Per-leg actual times aren't available, since stored tracks keep no per-point timestamps.
- **Loaded files**: parsed with `parseGpx` and held in the store with the `File`; Add to library calls `runImport`, so the duplicate prompt and toast apply.
- **Profile**: `MunterProfile` draws the line as two Recharts areas, climbing in `--color-accent` and descending in `--color-accent-cool` (`lineProfile()` / `manualProfile()` put each point in the series for its leg's grade, both at a turning point). Manual legs plot a relative elevation from 0.
- **Map**: `MunterLayer` (`munter-line`, `munter-highlight`) draws a loaded file that isn't in the library and the hovered leg (from a table row or the chart) in its grade colour; the chart hover also moves the profile hover marker. A loaded file is framed on load.

## Temperature by Elevation

`src/features/temperature/`. `temperatureProfile()` (`lapseRate.ts`, pure) gives a row every `STEP_M` from `BELOW_M` below a reading to `ABOVE_M` above it, at a constant lapse rate from `LAPSE_RATE_C_PER_KM`; `freezingLevelM()` gives the 0 °C crossing.

- **Panel**: `TemperaturePanel` takes the detail panel's place like `MunterPanel` (it borrows that panel's frame through CSS `composes`). Opened from the Tools tab (`ToolsPanel`). `App.tsx` keeps one calculator open at a time, and opening another entity closes it; ESC closes it first.
- **State**: `useTemperatureStore` (`src/store/temperature.ts`): open flag and the raw inputs, saved in `localStorage` under `couloir_temperature_inputs`. Nothing goes to the server.
- **Forecast**: `fillFromForecast(place, point)` loads the route conditions' multi-model forecast for the point through `loadPointWeather()` (`src/features/conditions/pointWeather.ts`, shared with `useConditionsStore` and its 30-minute cache) and takes the blend's hour nearest now. The map centre's height comes from the DEM sampler; a route's start from `conditionsPoints()`. The panel credits Open-Meteo. Typing a reading drops the forecast.
- **Graph**: a vertical-layout Recharts `LineChart`, elevation up the side, with reference lines at 0 °C and at the reading's altitude, and shaded `ReferenceArea`s for the settings store's `treelineBand` and the open line's `elevationRange()`.
- **Open line**: `useOpenLine()` reads the route or track the detail panel holds behind the calculator (the panel state stays while a calculator covers it).

## Route Drawing

Phase 17. A route can be drawn on the map, and any route's line reshaped (`src/features/routeDraw/`, `src/store/routeDraw.ts`, `src/map/draw/`).

- **Line model** (`lineModel.ts`, pure): a `DrawLine` is the *control points* the user placed plus a *segment* of interior points between each pair. A new or reshaped segment is filled in every `DENSIFY_STEP_M` (20 m) with elevations from the DEM. Every control and segment has an id that changes whenever its geometry does; elevation results apply by id, so an answer for a point that has since moved is dropped. `flatten()` produces the stored `LineStringZ` and `control_indices`, interpolating any elevation still unknown.
- **Imported routes** (no `control_indices`): `fromRoute()` chooses controls by Douglas–Peucker on horizontal distance (15 m, raised until ≤ 200 controls) and keeps the original points as segment interiors. Only the segments next to a moved, inserted or removed control are regenerated, so the rest of the GPX line is untouched.
- **Store** (`useRouteDrawStore`): `startNew()` / `startEdit(routeId)` close the detail panel and the Munter panel and put the UI in `placement.route`, so every entity layer ignores clicks. Edits push undo history (100 steps). Pending controls and segments are sampled through `getDemSampler()`; results are applied to the line and the undo history alike; a failed sample resolves with no elevation (interpolated) and a warning. `saveNew(fields)` / `saveEdit()` wait for samples in flight, compute distance and gain/loss with the GPX parser's functions, then `add` (with `source_hash` `drawn:<uuid>`) or `update` (geometry and stats only; the source hash stays, so re-importing the original GPX still offers Replace), end the session and open the route. Anything else that ends placement (a search result opening an entity) ends the session.
- **Panel** (`RouteDrawPanel`): in the detail panel's place (`App.tsx` renders the draw panel, else the Munter panel, else the detail panel). Distance, gain, loss, a Munter estimate (Skiing, the Settings split threshold), the profile, Undo / Redo / Remove point / Reverse, Cancel with an inline discard prompt, and Save; a new route goes through a second step with the route fields (colour, ATES and difficulty via `RouteAttributeFields`, shared with the edit form) and the "New items go to" folder preselected. On phones the panel is capped at 45 % of the height and hides the profile.
- **Map** (`RouteDrawLayer`, on top of every layer): segments (pending ones dashed in their own layer, since dashes can't be data-driven), a midpoint insert handle per segment and a handle per control, larger on coarse pointers. `bindDrawInteraction()` (tested against a fake map): click/tap appends, pressing a handle calls the MapLibre event's `preventDefault()` so the gesture doesn't pan, a press that moves under 3 px is a click (select a control, or insert at a midpoint), a drag previews locally and commits once on release. `bindDrawKeys()`: Delete/Backspace, Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl+Y, ignored in text fields. `RoutesLayer` leaves out the route being edited.

## Slope Along Routes and Tracks

Phase 18 (issue #29). The route and track detail views show how steep the terrain *under* the line is, so it's obvious where it crosses avalanche terrain. It measures the ground's slope, not the line's own gradient (the profile already shows that).

- **Sampling** (`src/features/slopeProfile/slopeProfile.ts`, pure): `resampleLine()` keeps every vertex and adds a point every `SLOPE_SAMPLE_STEP_M` (20 m) along longer legs, with elevation interpolated from the line's Z. Each point gets a 3×3 stencil `SLOPE_STENCIL_M` (15 m, about one z12 DEM pixel) apart; all stencils go to `getDemSampler()` in one call, and the slope is Horn's kernel from `slopeMath.ts`, as in the slope overlay. The same stencil gives `aspectDeg` (Horn's aspect, null when flat) and `groundM` (DEM elevation at the centre). A sample whose stencil touches a missing tile has `slopeDeg` and `aspectDeg` null.
- **Bands and summary**: a leg counts at the steeper of its two ends. `slopeRuns()` groups legs by `SLOPE_BANDS` (under 12° is `SLOPE_GENTLE_COLOR`, no data is `null`); `summarizeSlope()` gives the distance at `STEEP_SLOPE_DEG` (30°)+ and the maximum.
- **State** (`useSlopeProfileStore`, `src/store/slopeProfile.ts`): the samples for the one line open in the detail panel, keyed by entity id and geometry object; a new load aborts the previous one. `colorLine` is saved in `localStorage` (`couloir_slope_color_line`, default off). Nothing goes to the server.
- **Panel** (`SlopeProfileSection`, in `RouteView` / `TrackView`): loads on open and clears when the panel moves on to anything else; closing the panel with the switch on keeps the samples, so the coloured line stays on the map until another line opens; `ElevationProfile` takes the samples and fills and strokes its area through a hard-stopped horizontal SVG gradient by band, with the angle in the tooltip. Below it: "1.2 km at 30°+ · max 38°", the band legend and the "Colour line by slope on the map" switch. Without a key or tiles the plain profile shows with "Slope unavailable: …".
- **Map** (`SlopeLineLayer`, `slope-line-casing` and `slope-line`, over the library lines and under the markers): when the switch is on, the open line's runs in band colours; stretches without data are left out. After the panel closes it keeps drawing only while the sampled line is still shown as it was sampled (same geometry object, through `selectShown()` and the layer switch), so deleting, hiding, filtering or reshaping the line drops it.

## Aspect and Elevation Summary

Phase 20 (issue #31). The route and track detail views show which aspects and elevation bands the line crosses on avalanche terrain, to read against the aspect/elevation rose in a bulletin. It reuses the Phase 18 samples, so it costs no extra tile requests.

- **Maths** (`src/features/aspectSummary/aspectSummary.ts`, pure): only samples at `ASPECT_MIN_SLOPE_DEG` (12°, the aspect overlay's cut-off)+ with an aspect count. Each stands for half the distance to each neighbour and goes into a cell by `sectorForAspect()` (the aspect overlay's eight sectors) and `zoneFor()` (below treeline / treeline / alpine), using the ground elevation, or the line's Z where the DEM has none. `topAspects()` names up to three aspects with 10%+ of that distance; `describeAspects()` gives "32% NE · 31% N · 1,820–2,310 m".
- **Treeline**: one global `TreelineBand` (`treelineBand` in `useSettingsStore`, Settings → Elevation bands), saved in `localStorage` (`couloir_treeline_band`, default 1,900–2,300 m). Invalid bands (not whole metres, low ≥ high, over 9,000 m) are refused.
- **Panel** (`AspectSummarySection`, after `SlopeProfileSection`): reads `useSlopeProfileStore` and shows nothing until the samples for this line are ready (the profile reports loading and errors). `AspectRose` is an SVG of three rings by eight wedges, alpine in the centre as in Avalanche Canada's rose, each cell shaded in `--color-accent-cool` by its share of the steep distance with a `<title>` tooltip; a thin outer arc per wedge carries the aspect overlay's colour. Below: the summary line and the ring legend with the thresholds.

## Snowpack Journal

Phase 25. One journal of dated notes for the home area (`src/features/snowpack/`). Types and schema are in DATA-MODEL.md.

- **Pure helpers:** `season.ts` (season keys, `seasonOf()`, `phaseOf()`, `phaseDatesFor()`, `phaseRanges()`, date arithmetic on `YYYY-MM-DD` strings, `formatDay()` in the viewer's locale), `validate.ts` (`parseSnowpackNote()`, `parseSnowpackSeason()`, shared by the server routes, the backup reader and the dialog), `summary.ts` (a note's chips, `seasonStats()`, `problemSpans()`), `seasonChartData.ts` (one entry per day for the charts and strip) and `noteDraft.ts` (the dialog's form state and friendly errors).
- **State:** `useSnowpackStore` (`src/store/snowpack.ts`) holds the notes and changed seasons, plus the view state: `viewOpen`, `viewSeason` and `editor` (`null`, `{ mode: 'create'; date? }` or `{ mode: 'edit'; id }`). Writes are optimistic and roll back on failure. It's in `loadLibrary()` and `resetLibrary()`. `useSeasonPhases(season)` gives a season's phase dates, stored or default.
- **Overlay, not a panel:** the season view is outside the panel and placement unions. It's a full-screen overlay (`SeasonView`, z-index 110) mounted in `App.tsx`, with `SnowpackNoteDialog` (120) over it; the season dates dialog is rendered by the view. The sidebar's **Snow** button opens it; on mobile, opening it collapses the sidebar sheet like the other overlays. ESC is captured on `document` by the topmost open layer: a dialog closes itself, and the view ignores ESC while one is open.
- **Charts** (`SeasonChart.tsx`, Recharts): new snow and temperature are two charts, never one chart with two y-axes, on one category axis with a column per day and a shared `syncId`. The problem strip below is plain HTML positioned in the same columns by `spanPosition()`; every row shares one label width (`--gutter`) so the days line up. Clicking a day with notes expands those notes in the list and scrolls to the first.
- **No external data:** notes hold only what the user typed. Any later pre-fill from Open-Meteo or Avalanche Canada goes through the existing `src/features/conditions/` fetchers and stores only what the user keeps.

## Terrain at a Point

Phase 22 (issue #37). Clicking empty map, or a long press with a finger, shows the terrain at that point: ground elevation, slope angle (in its `SLOPE_BANDS` colour), aspect (compass point and bearing, in the aspect overlay's sector colour, "Flat" under 3°), and the coordinates with a copy button (`copyText()`). Nothing is stored.

- **Reading** (`src/features/terrainPoint/terrainAtPoint.ts`): `readTerrainAt()` reads one 3×3 stencil through `getDemSampler()` (`stencilPoints` + `stencilTerrain`, the same as the slope along a line), so it works with 3D terrain off and matches the line's profile at that spot. `null` means no DEM data. `demCellSizeM()` gives the z12 cell width at that latitude for the note "From a ~25 m elevation grid: short steep rolls read gentler."
- **Popup** (`src/map/layers/MapClickPopup.tsx`, mounted in `MapView`): the one map-wide `click` handler for popups, so two can't stack. It does nothing in placement mode (waypoint, photo, route drawing and editing) and stands aside when a route, track, waypoint or photo was hit, whose own handlers open the entity. It shows an ATES feature's popup (see ATES Ratings) or else the readout. With a finger the readout needs a long press (`LONG_PRESS_MS`, cancelled by a pan past 10 px or a second finger), so it doesn't open on every tap; a tap still opens an ATES feature's popup and closes the open popup. A click is treated as a finger's when its `pointerType` is `touch` or it follows a touch within 800 ms, and the click after a long press is swallowed. Popups are made with `closeOnClick: false`, since this handler does the closing and MapLibre's would close what a long press just opened. The readout is React (`TerrainAtPointReadout` → `TerrainReadout`) mounted with `createRoot` into the popup's DOM node. The popup's `close` event (× button, the next click, unmount) unmounts it, deferred a microtask because the cleanup runs during React's commit, and unmounting aborts the read in flight. States: "Reading terrain…", the values, "No elevation data here.", or "Couldn't read the terrain here.". Popup styling is shared in `MapPopup.module.css`.

### Duplicate detection

On import, the app computes the SHA-256 of the file bytes, then checks for an existing route or track with the same hash. If found, the user is prompted: replace, skip, or import as a new copy. This prevents accidental duplicate libraries when re-importing from external tools.

## Route Conditions

Phase 19 (issue #38). A route's detail panel shows the conditions for a chosen day: the avalanche forecast and the weather (`src/features/conditions/`, `src/store/conditions.ts`). Both are fetched from the browser (both APIs send `Access-Control-Allow-Origin: *`, no key), so the server isn't involved, and nothing is stored.

- **Points** (`routePoints.ts`): the trailhead is the route's first coordinate, the high point its highest. The high point is dropped when it is within 50 m of height and 500 m of the trailhead.
- **Avalanche forecast** (`avalancheForecast.ts`): `GET https://api.avalanche.ca/forecasts/en/products/point?lat=…&long=…` for the trailhead returns the bulletin covering it, Avalanche Canada's or Parks Canada's. A product with an empty `id` means no region covers the point (`null`). `parseAvalancheForecast` is defensive about every field.
  - Danger ratings are keyed by day: the rating's `date.value` read in the report's `timezone` (`dayKeyInZone`).
  - Bulletin HTML (`highlights`, advice, `message`) becomes plain text through `DOMParser` and `textContent` and is only rendered as text.
  - The "Full forecast" link is kept only if it is https on `avalanche.ca`, `pc.gc.ca` or `parks.canada.ca`.
  - Kept: danger by band, problems (the forecaster's comment as plain text, elevations, aspects in compass order, likelihood, size, drawn as Avalanche Canada does: an aspect/elevation rose and likelihood and size scales, `AvalancheProblemView.tsx`), highlights, advice and confidence. Left out: the summaries and media, which the link covers. This follows the AGENTS.md rule that Couloir uses the data inside its own features and doesn't rebuild Avalanche Canada's forecast app.
- **Weather** (`weatherForecast.ts`): one Open-Meteo request per point with `models=gem_seamless,ecmwf_ifs025,gfs_seamless`, `elevation=<the point's Z>` (downscaled to that height), `forecast_days=7`, `timezone=auto`, `timeformat=unixtime`. Variables come back once per model, suffixed `_<model>`.
  - Hourly: temperature, wind, gusts, direction, precipitation, snowfall, cloud, `freezing_level_height`, plus temperature and geopotential height at 1000–500 hPa (`CONDITIONS_PRESSURE_LEVELS`).
  - Freezing level: the model's own `freezing_level_height` where it publishes one (only GFS). Otherwise `computeFreezingLevel()` (the freezing overlay's) runs over the free-air column from sea level up, ignoring the point's own height, so a level below the route still reads. Pressure-level values aren't affected by `elevation=`. Below 0 °C all the way down is `FREEZING_AT_SURFACE` (0), shown as "Surface". Levels the model extrapolates under the terrain count too, so a cold valley can read as a few hundred metres.
  - The blend is the per-hour median of the models that have a value (circular mean for wind direction).
  - Days are `YYYY-MM-DD` in the location's time (`utc_offset_seconds`). `summarizeHours` gives the day's temperature range, strongest wind and gust, totals of precipitation and new snow, and the freezing level range.
- **Days** (`conditionsDays.ts`): the weather forecast's days. If the weather failed, the next seven days by the browser's calendar, so the avalanche forecast still reads.
- **Store** (`useConditionsStore`):
  - Holds the route, its points, the chosen day (reset to today for a new route), the weather point and chart variable, and a `Loadable` (status, data, error) per source. The avalanche forecast and each weather point load independently, so one failing leaves the others.
  - A new route aborts the previous loads. A failed source is retried on the next `load`.
  - Answers are cached in memory for 30 minutes (`conditionsCache.ts`), keyed by the rounded point (and height for weather).
  - `open` is saved in `localStorage` (`couloir_conditions_open`, default open). Nothing goes to the server.
- **Panel** (`ConditionsSection` in `RouteView`, under the elevation profile):
  - A collapsible "Conditions" header (it fetches only while open), then day chips (Today, Tomorrow, then weekdays).
  - `AvalancheForecastView`: danger table in the scale's own colours, problems, highlights, advice, confidence, credit and link.
  - `WeatherView`: trailhead / high point switch, summary metrics, new snow by model, and a Recharts line chart (one line per model in `--color-model-*`, the blend in `--color-text`) for temperature, wind, precipitation or freezing level, with the Open-Meteo credit.
  - A caveat line closes the section.
- **Tests** never reach either service: `src/test/setup.ts` rejects `fetch` to `api.avalanche.ca` and `api.open-meteo.com` unless a test stubs `fetch`. Fixtures are synthetic.

## Weather Stations

Phase 26. Avalanche Canada's weather observation stations on the map, with a panel of each one's readings (`src/features/weatherStations/`, `src/store/weatherStations.ts`, `src/map/layers/WeatherStationsLayer.tsx`). Everything comes from `https://weather.prod.avalanche.ca` (docs: https://avalanche.ca/api-docs), fetched from the browser: it sends `Access-Control-Allow-Origin: *` and needs no key. The server isn't involved and nothing is stored in the library.

- **Stations** (`fetchStations()`, `weatherProd.ts`): `GET /stations` (159 stations, ≈30 KB: the avalanche networks, BC Ministry of Transportation, Parks Canada, Avalanche Canada, Kananaskis and others). Avalanche Canada's answer is kept in `localStorage` (`couloir_wx_stations`, with its fetch time) and refetched after 30 days; a failed refetch uses the old copy. `parseStations()` checks it on every read. A station's `id` is also the id of its page on avalanche.ca.
- **Readings** (`fetchStationHours(id, span)`): `GET /stations/{id}/measurements`, newest first. Without dates it returns the last week (the panel's `'week'`). The map's `'day'` passes `fromDate` (26 h ago) and `toDate` (an hour ahead): the service ignores `fromDate` without `toDate`. Each answer is cached in memory for 30 minutes. There's no endpoint for several stations at once, so the map asks only for the stations in view.
- **Latest values** (`summariseHours()`): `tempC` is the newest air temperature and `heightCm` the newest snow height, each only if no older than 3 h. `snow24Cm` is how much the snow height rose over the 24 h before that newest height (the base within ±2 h of 24 h earlier, never below 0), so settlement makes it undercount in a long storm.
- **Store** (`useWeatherStationsStore`): the station list (`loadStations()`, once; while it's in error the layer tries again every minute) and `latest` / `latestAt` per station id. `loadLatest(ids)` fetches up to 6 stations at a time and skips any fetched in the last 30 minutes. A failed fetch keeps the station's last readings and is tried again after 5 minutes (`LATEST_RETRY_MS`).
- **Settings** (`useSettingsStore.weatherStations`, `localStorage` `couloir_weather_stations`, default `{ enabled: true, metric: 'snow24' }`): Settings → Weather stations shows or hides them and picks the label. Off means no fetching.
- **Layer**: drawn as avalanche.ca draws them, under the library's layers, from one source. Below zoom 8 (a whole province) nothing shows. From zoom 8 to 10 (`WX_STATIONS_DOTS_MINZOOM`, `WX_STATIONS_LABELS_MINZOOM`) a circle layer draws small grey circles with a black border; these need only the list. From zoom 10 a symbol layer draws pills: canvas images drawn on demand through `addMissingImageHandler()`, id `wxs:<label>`, a grey round-ended rectangle with a black border and the whole number and its unit in black (`18 cm`, `-6°C`; `– cm` until the readings load, or when the station lacks the value), so snow and temperature can't be confused. No basemap glyphs are needed. Pills don't overlap: colliding ones give way, and stations with a number win (`symbol-sort-key`). At pill zoom, each `moveend` and a one-minute tick call `loadLatest` for the stations in view, at most 60, nearest the centre first (`stationsInView()`). The source carries "Weather stations © Avalanche Canada". Both layers are in `COULOIR_OVERLAY_LAYER_IDS` (`WX_STATIONS_LAYER_IDS`), so `MapClickPopup` stands aside when one is hit, and either opens the station.
- **Panel** (`WeatherStationDetail`, panel mode `station` via `openStation()`, keyed on the station id so each station starts fresh): the station's name, elevation, who runs it and its coordinates; the latest readings, dated from the newest hour with any reading, each value from within 3 h of it (a stopped sensor drops out rather than pass as current); a Recharts chart of snow height, temperature or wind (one measure per chart); a week of hours in a table, newest first, with only the columns the station reports; the credit, Avalanche Canada's no-guarantee line and "View on avalanche.ca" (built only from a numeric id).
- **Tests** never reach the service: `src/test/setup.ts` blocks `weather.prod.avalanche.ca`, and tests stub `fetch` with the synthetic `weatherStations.fixture.ts`.

---

## Photo Import Pipeline

```
file picked (Add Photo)
  → classify: HEIC/HEIF → guidance message, abort; not JPEG/PNG → message, abort
  → in parallel:
      • read EXIF from the original file: GPS lat/lng, GPSAltitude(+Ref), GPSImgDirection, DateTimeOriginal
      • createImageBitmap(file, { imageOrientation: 'from-image' })  — the browser applies EXIF orientation
        → canvas → JPEG (longest edge ≤ 4096 px, q 0.9) — drawing through canvas strips all EXIF
        → canvas → thumbnail JPEG (longest edge ≤ 128 px)
  → startPhotoPlacement(pending)
  → if EXIF GPS present:
      • map flies to the GPS position
      • completePlacement(lat, lng) immediately → panel.create (pin draggable)
  → else:
      • placement.photo stays active; thumbnail follows the cursor
      • click map → completePlacement(lat, lng) → panel.create
  → create form: bearing / elevation / taken_at prefilled from EXIF; elevation falls back to terrain
  → on save: storage.savePhoto writes photos/{id}.jpg + photos/{id}_thumb.jpg, then the row
```

Orientation is not applied manually. `createImageBitmap` with `imageOrientation: 'from-image'` already returns upright pixels, so rotating by the EXIF tag again would double-rotate.

Re-encoded JPEGs have all EXIF stripped before storage — both for privacy (no embedded GPS, device serial, or photographer identification) and for size.

---

## Map Layer Architecture

MapLibre GL JS 6 is ESM-only with no default export: import it as `import * as maplibregl from 'maplibre-gl'` (or named imports). `main.tsx` calls `setWorkerUrl()` with the worker URL from Vite's `?worker&url` import before any map is created. The map needs WebGL 2; without it the `Map` constructor throws `GPUInitializationError` and `MapView` shows a banner instead of a blank map. Use only MapLibre's public API: there is no `map.transform` in 6.x, and `queryTerrainElevation()` returns the exaggerated altitude above sea level (`queryElevation()` in `src/map/terrain.ts` divides the exaggeration out).

The GPU can scramble MapLibre's textures (tiles drawn as stretched icons or glyphs, maplibre-gl-js#2811), most likely under memory pressure with 3D terrain on. `MapView` recovers by building a new map in place: `requestMapRebuild()` (`src/store/mapRebuild.ts`) bumps a counter, and `MapView` removes the map and creates another with the old camera, basemap and key; `installDem` and the layer components reinstall on it through `style.load` and `useMap()`. Settings → **Redraw map** asks for it, and so does a WebGL context loss: on `webglcontextrestored`, or `CONTEXT_RESTORE_WAIT_MS` after `webglcontextlost` if the context never comes back. Both events log a `console.warn`, so a scrambled map can be traced to a context loss.

Each data type is a self-contained MapLibre layer component that subscribes to its Zustand slice. Layers add their own sources and layers to the map on mount and remove them on unmount.

```
RoutesLayer    → source: 'routes-source'    → layers: 'routes-glow', 'routes-line', 'routes-run-line',
                                                'routes-arrows', 'routes-labels', 'routes-hit'
TracksLayer    → source: 'tracks-source'    → layers: 'tracks-line', 'tracks-arrows', 'tracks-hit'
                 (Phase 27: 'routes-line' draws Access, Tour and Other dashed, 'routes-run-line'
                 draws runs solid, both filtered on the feature's `kind`. '*-arrows' are symbol
                 layers from zoom 13 with line placement: one white arrowhead image registered as
                 SDF ('line-arrow', lineArrowIcon.ts) tinted by `icon-color` with the line's colour,
                 pointing the way the coordinates run. 'routes-labels' puts a run's name along the
                 line from zoom 13 in Noto Sans Bold; it is left out when the style has no `glyphs`.)
                 ('*-hit' is an invisible, wider line that takes clicks: 28 px for a
                 coarse pointer, 12 px for a mouse (lineHitWidth()). A waypoint or photo
                 under the tap wins over the line (pointEntityAt()).)
WaypointsLayer → source: 'waypoints-source' → layer: 'waypoints-symbols'

TerrainOverlayLayer (one per overlay)
               → source: 'slope-source' (raster, slope://{z}/{x}/{y}) → layer: 'slope-raster'
               → source: 'aspect-source' (raster, aspect://{z}/{x}/{y}) → layer: 'aspect-raster'
               → source: 'freezing-source' (raster, freezing://{z}/{x}/{y}?m=…) → layer: 'freezing-raster'
                 (inserted beneath basemap labels and all Couloir layers; see Terrain Overlays)

AtesLayer      → source: 'ates-source' (every imported area; see ATES Ratings)
                 ├── 'ates-fill'            (fill, zones, class colour, atesOpacity)
                 ├── 'ates-outline'         (line, zones, light 1 px edge)
                 ├── 'ates-area'            (line, area boundary, white dashed)
                 ├── 'ates-access'          (line, access routes, yellow)
                 ├── 'ates-paths'           (line, avalanche paths, red)
                 ├── 'ates-path-arrows'     (symbol, line-center arrow pointing downslope)
                 ├── 'ates-lines'           (line, rated lines, class colour)
                 ├── 'ates-decision-points' (circle, amber)
                 └── 'ates-poi'             (symbol, points of interest as wp: markers: parking green, hut blue, destination orange, other violet)
                 (above the terrain overlays, beneath basemap labels and the entity layers)

RouteDrawLayer → source: 'route-draw-source' (Phase 17; empty unless drawing; on top of everything)
                 ├── 'route-draw-casing' / 'route-draw-line' / 'route-draw-pending' (segments)
                 ├── 'route-draw-midpoints' (circle, insert handles)
                 └── 'route-draw-controls'  (circle, control handles, selected in amber)

PhotosLayer    → source: 'photos-source' (unclustered)
                 ├── 'photos-arrows' (symbol layer, minzoom 14, filter ['has', 'bearing'],
                 │                    'photo-arrow' image rotated by bearing, map-aligned)
                 └── 'photos-dots'   (circle layer, blue with white ring, radius grows with zoom)
```

Each layer uses a GeoJSON source. When data changes in the Zustand store, the layer updates the source data via `map.getSource(id).setData(geojson)`. The data is `selectShown(items, hiddenFolderIds, tagFilter)` (see Folders and map visibility); the category switch is the layer's own `visibility` layout property.

Waypoint markers are drawn on demand. Each feature carries an `image` property naming its marker as `wp:<icon>:<HEX>` (e.g. `wp:cabin:22C55E`), from `resolveWaypointStyle()`: the waypoint's own `icon`/`color`, else its category's. The symbol layer's `icon-image` is `['get', 'image']`. When MapLibre meets an image it doesn't have, it asks the map's missing-image resolver (`setMissingStyleImageResolver`, MapLibre 6; `styleimagemissing` is only a notification now). MapLibre allows one resolver per map, so layers add handlers through `addMissingImageHandler()` (`src/map/missingImages.ts`), which offers each id to all of them; `WaypointsLayer` (and `AtesLayer`, for point-of-interest markers) parses the id and registers a disc in that colour with the white Material Symbol glyph (`buildWaypointIcon`, drawn at 2× with `pixelRatio: 2`). Ids it didn't make are ignored. That covers every icon/colour combination without pre-registering them, and restores them after a basemap switch clears the style's images.

Waypoint icons are vendored Material Symbols (Rounded, filled, Apache 2.0), not an npm package. `scripts/fetch-material-symbols.mjs` downloads the chosen symbols from a pinned `google/material-design-icons` commit and writes their SVG path data to `src/icons/symbolPaths.ts`. The same paths draw the map markers (canvas `Path2D`) and the panel badges and picker (inline SVG).

Photo thumbnails are placed at the photo's position (`lat`/`lng`). Photo thumbnail icons are fetched from the server on demand, framed on a canvas, and registered as `photo-{id}`; until ready, a `photo-placeholder` tile is shown via `['coalesce', ['image', ['get','icon']], ['image','photo-placeholder']]`. Cluster click eases to `getClusterExpansionZoom`.

Click handlers:

- Route / track / waypoint click → `openEntity(type, id)`.
- Individual photo thumbnail click → `openEntity('photo', id)`.
- Photo cluster click → ease the map to the cluster's expansion zoom (`getClusterExpansionZoom`), so the cluster splits naturally.
- Any other click (outside placement mode) → `MapClickPopup`: an ATES point of interest, decision point or access route popup, or else the terrain readout (a long press with a finger), with the ATES zone's rating when one is under the point (see Terrain at a Point).

---

## Photo Storage Detail

Photos are stored as files on the server, under `DATA_DIR` beside the SQLite database. The SQLite `photos` table stores metadata and a `blob_ref` filename. Blobs live at predictable paths:

- `photos/{id}.jpg` — full-size, EXIF-stripped JPEG
- `photos/{id}_thumb.jpg` — thumbnail (max 128 px on longest edge)

The browser uploads both in one multipart `PUT /api/photos/:id` and reads them from `/api/photos/:id/full` and `/thumb`. Writes go to a temp file and are renamed into place, so a crash never leaves a truncated photo. Photos never change after upload, so browsers cache them indefinitely.

---

## Schema Migrations

`ensureSchema(db)` (`src/storage/schema.ts`) runs from `SqlStorageProvider.init()` when the server starts. It reads the current version (0 for a fresh database), applies each pending `src/storage/migrations/{n}.sql` in its own transaction, and throws `SchemaVersionError` if the database is newer than the build, so the server refuses to start rather than run an older build on a newer schema. The browser checks too: `HttpStorageProvider.init()` throws `SchemaVersionError` if `/api/health` reports a schema newer than its own `SCHEMA_VERSION` (a stale cached app; reloading fixes it).

**Conventions**:

- Each migration is a single `.sql` file at `src/storage/migrations/{n}.sql`, applied in numeric order.
- Each migration runs inside a transaction; partial application is impossible.
- The app's `SCHEMA_VERSION` constant is bumped in the same commit that adds a migration file.
- The `schema_version` table is single-row (PK on `version`); writing a new version replaces, not appends.

---

## Backup Format

A backup is a single ZIP archive written via `fflate` (`src/features/backup`):

```
couloir-backup-2026-05-05.zip
  manifest.json          — { bundle_version, app_version, exported_at, photo_count, total_size_bytes }
  metadata.json          — ExportBundle (entities, tags, entity_tags rows, ATES areas, folders, snowpack notes and seasons)
  photos/{id}.jpg        — one full-size blob per photo
  photos/{id}_thumb.jpg  — one thumbnail per photo (regenerable on import if missing)
```

**Export** builds `metadata.json` from the entity getters (`getRoutes()`, `getTags()`, …; the `entity_tags` rows are rebuilt from each entity's hydrated `tags`), then reads photos from storage one at a time and streams everything through `fflate.Zip`. JPEGs are stored, not deflated. The ZIP goes either to a File System Access writable (`showSaveFilePicker`, Chrome/Edge), so it streams straight to disk, or, in other browsers, into an in-memory `Blob` that downloads when the archive is complete.

**Import** (`cli.js restore` on the server) reads the ZIP file through the ZIP central directory with `fflate.unzipSync`, holding the extracted entries in memory because `importAll` takes `Map`s of every blob. It deliberately does not use the streaming `fflate.Unzip`: `fflate.Zip` writes every entry with a trailing data descriptor, and the streaming reader finds the end of such an entry by scanning for the descriptor's signature bytes, which can occur inside JPEG data and truncate a photo. Backups whose `bundle_version` is newer than `BUNDLE_VERSION` are rejected. `BUNDLE_VERSION` is 4: version 2 added `ates_areas`, which version 1 backups lack (they restore with existing areas untouched); version 3 added `folders` plus `folder_id` and `hidden` on items, which older backups lack (their items restore Unfiled and visible); version 4 added `snowpack_notes` and `snowpack_seasons`, which older backups lack (they restore with the journal untouched). Folders merge before the items that reference them. `readBackup` runs every snowpack note and season through `parseSnowpackNote()` / `parseSnowpackSeason()`, and one bad entry rejects the backup, naming its date and the reason.

`StorageProvider.exportAll()` remains (the dev console's `window.__couloir.exportAll` uses it), but the backup UI doesn't. Restore is not in the app: it runs on the server through `ImportableStorage.importAll()` (see "Command line" under Server). The browser's provider has no `importAll`.

The Settings UI shows a pre-export size estimate ("Backup will be ~412 MB. Continue?") computed by summing photo `file_size_bytes` plus a small overhead.

**Import behavior**: additive, not destructive. For each entity in the bundle:

- If no row with this UUID exists → insert.
- If a row with this UUID exists and the bundle's `updated_at` is newer → update.
- Otherwise → skip.

ATES areas and snowpack notes follow the same newer-`updated_at`-wins rule. Snowpack seasons match on `(user_id, season)` rather than an id, with the same rule.

Thumbnails are regenerated from full-size blobs at import time if missing from the bundle (older bundles, or bundles where the user manually trimmed the archive).

---

## Debug Logging

`CLAUDE.md` requires no `console.log` in committed code. Use the `debug()` helper instead:

```typescript
// src/utils/debug.ts
const ENABLED = typeof localStorage !== 'undefined' &&
                localStorage.getItem('couloir_debug') === '1'

export function debug(...args: unknown[]): void {
  if (ENABLED) console.log('[couloir]', ...args)
}
```

Enable from DevTools: `localStorage.setItem('couloir_debug', '1')` (then reload). No build flag, no env var. Disabled output is a no-op short-circuit.

---

## Deferred items

Intentionally not implemented yet; each has a clear path:

- **Private libraries per user (Phase 24).** Sign-in is in place (see "Sign-in" under Server). Every entity row already has `user_id` (`'local'` today); Phase 24 moves the rows to the first real user's id and filters every query by the session's user (`c.get('user')`). ATES areas stay shared.
- **Stale-write detection.** Writes are last-write-wins. If two computers editing the same item becomes a real problem, the client sends the `updated_at` it loaded and the server answers `409` when the row has moved on.
- **Offline use in the field.** The app is online-only. Options, cheapest first: a read-only cache of `/api` GETs and map tiles in the service worker; or local-first storage with two-way sync to the server, which would need `deleted_at` tombstones (one `ALTER TABLE` per entity table plus `WHERE deleted_at IS NULL` on list queries) and per-device sync cursors.

The schema is prepared in the cheap ways (`user_id`, client-generated UUIDs, ISO 8601 `updated_at`), and the storage interface is abstracted, so none of these needs feature-code changes.

---

## PWA Configuration

- `vite-plugin-pwa` (dev dependency) in `generateSW` mode, configured in `vite.config.ts`. `registerType: 'autoUpdate'`: a new build's service worker activates on the next visit.
- Workbox precaches everything the build emits that matches `**/*.{js,css,html,svg,png,webmanifest}`: `index.html`, the main JS/CSS chunks, the icons and the manifest. `maximumFileSizeToCacheInBytes` is raised to 4 MB because the ~2 MB main chunk (mostly MapLibre) is at Workbox's 2 MB default, which would silently drop it. MapLibre's worker is its own ~0.5 MB file (`maplibre-gl-worker-*.js`), precached the same way. `navigateFallback: '/index.html'`, with `navigateFallbackDenylist: [/^\/api\//]` so the shell never answers for the API.
- Neither `/api` data nor map tiles are cached, so the cached shell can start offline but has no data until the server is reachable (see "Deferred items"). The shell is public; everything under `/api` but health and sign-in needs a session, and the service worker never answers for it.
- The service worker exists only in production builds: `devOptions.enabled` is false, and `src/main.tsx` registers it via a dynamic `import('virtual:pwa-register')` behind `import.meta.env.PROD`, so the dev server and Vitest never see it. Registration fails on plain-HTTP origins and that failure is ignored.
- The plugin emits `manifest.webmanifest` (name/short_name "Couloir", `display: standalone`, theme and background `#0e1014`) and injects the `<link rel="manifest">` into `index.html`.
- Icons live in `public/icons/`. `icon.svg` is the hand-written source (full-bleed so it doubles as maskable). `icon-192.png`, `icon-512.png` (also the maskable entry) and `apple-touch-icon.png` (180 px) are rendered once from it and committed; no icon tooling is in the repo.
