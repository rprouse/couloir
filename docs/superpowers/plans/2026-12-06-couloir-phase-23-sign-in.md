# Phase 23 — Sign-in (step 1 of multi-user)

**Goal:** Couloir can be reached safely over the internet, so it works from a phone away from home. Every request for library data needs a signed-in session. In this phase there is one account (Rob).

The database download and restore leave the app and become server commands, which closes the two API endpoints that could read or change everything at once. Phase 24 adds private libraries for friends; this phase builds the parts Phase 24 needs and nothing more.

**What comes next (Phase 24, not in scope here):** routes, tracks, waypoints, tags, folders and photos become private per user, and ATES areas stay shared. Data rows keep `user_id = 'local'` for now. Phase 24 moves them to Rob's real user id and filters every query by the session's user.

## Decisions

1. **BetterAuth** (`better-auth`, MIT, currently 1.7.x) is the **one new dependency**, server-side only. **It needs Rob's approval before 23.0 starts** (AGENTS.md: flag dependencies for review). The SPA talks to BetterAuth's HTTP endpoints with plain `fetch`, so the browser bundle doesn't take `better-auth/client` (that would bring nanostores and better-fetch).
2. **Database: Node's built-in `node:sqlite`.** BetterAuth's docs show `betterAuth({ database: new DatabaseSync(path) })`. That means no `better-sqlite3` and no native module in the Docker image. We pass the `DatabaseSync` we load through `server/sqlite.ts`, never BetterAuth importing `node:sqlite` itself. 23.0 checks this works under Vitest, in the Vite dev server and in the bundled server.
3. **Its own file: `DATA_DIR/auth.db`**, not tables inside `couloir.db`. Reasons:
   - BetterAuth's schema and migrations stay out of our numbered migrations and `SCHEMA_VERSION`.
   - A restore never touches accounts.
   - `user_id` is TEXT with no foreign key, so being in another file costs nothing in Phase 24.
4. **Sign in with a username and password** via BetterAuth's `username` plugin, as Rob asked. BetterAuth still requires an email on each user. When none is given, the CLI fills in a placeholder, `<username>@users.couloir.invalid`. Nothing sends email.
5. **No public sign-up** (`emailAndPassword.disableSignUp: true`). Accounts are made with the server CLI (23.3), run with `docker exec`, so a password never goes in an environment variable or the Unraid template. Phase 24 can add invites or an admin screen.
6. **Database download and restore are server-only** (chosen 2026-12-06):
   - **Removed from the app:**
     - Settings' "Download the database only (no photos)" link
     - the **Restore from backup…** button and its confirm dialog
     - the `GET /api/backup/db` and `POST /api/import` endpoints
     - `HttpStorageProvider.importAll`
     - the dev console's `reimport` helper
   - **Kept in the app:** **Export backup…** (the ZIP). It only reads through the normal list and blob endpoints. In Phase 24 it's how each person keeps a copy of their own library.
   - **Server CLI instead:**
     - `cli.js backup` writes a database snapshot now, on top of the daily ones, to `backups/couloir-YYYYMMDD.db`, replacing today's.
     - `cli.js restore <zip>` merges a ZIP export into the library with the existing `readBackup` → `prepareImport` → `importAll` path. It merges the same way the button did: newer rows win, nothing is deleted. It prints what it read and asks for confirmation unless `--yes`.
     - Restoring a database snapshot stays a file swap with the container stopped, as `docs/DEPLOY.md` already describes.
   - `restore` can run while the server is up. It opens its own connection with `busy_timeout` set, so it waits for the server's transactions rather than failing. Open browsers see the restored data after a reload. The CLI says so.
   - Phase 24 adds `--user <username>` to `restore` (whose library it goes into).
7. **`importAll` leaves the browser-facing interface.** `StorageProvider` loses `importAll`. A new `ImportableStorage extends StorageProvider { importAll(…) }` is implemented by `SqlStorageProvider` and `InMemoryStorageProvider`, not `HttpStorageProvider`. The contract splits to match:
   - `storageContract()`: every provider, including HTTP over the app
   - `importContract()`: the existing `importAll` cases, run against SQL and in-memory only

   This is an interface change, so per AGENTS.md: every implementation, the contract suite, ARCHITECTURE.md and AGENTS.md are updated in the same task.
8. **What needs a session:** everything under `/api` except:
   - `/api/health` (Docker's healthcheck; it reveals only the schema version)
   - `/api/auth/*` (BetterAuth's own endpoints, which apply their own rules)

   `/api/config` **is** gated, because it hands out the server's `MAPTILER_KEY`. The SPA shell (`index.html`, JS, CSS, icons) stays public: it holds no data, and it has to load before it can show the sign-in screen. Without a valid session, the API answers `401 {"error":"sign in required"}`.
9. **Photo caching becomes `private`.** Blob responses are `public, max-age=31536000, immutable` today. Behind a CDN or tunnel (Cloudflare), `public` would let a shared cache hand one person's photo to anyone who has the URL. Change to `private, max-age=31536000, immutable`.
10. **One public HTTPS origin.** New env var `PUBLIC_URL` (e.g. `https://couloir.example.com`), passed as BetterAuth's `baseURL`. It sets the origin check (CSRF) and turns on `Secure` cookies. Once it's set, sign in through that URL, at home too. Plain `http://unraid:8080` still serves the app but can't keep a session cookie. Optional `TRUSTED_ORIGINS` (comma-separated) adds more origins, e.g. a Tailscale name. Without `PUBLIC_URL` (dev, LAN-only), cookies aren't `Secure` and the request's own host is trusted over either scheme (23.7: behind `tailscale serve` or an HTTPS proxy the server sees `http://host` while the browser sends `Origin: https://host`). The startup log says which mode it's in.
11. **Secret:** `BETTER_AUTH_SECRET` from the environment if set. Otherwise the server generates 32 random bytes on first start and keeps them in `DATA_DIR/auth-secret` (mode 0600). Unraid then needs no extra setup, and sessions survive restarts and image updates.
12. **Sessions:**
    - Last 60 days and are renewed when used (`updateAge` 1 day), so the phone stays signed in.
    - Signing out ends that session. The CLI's `user reset-password` ends all of a user's sessions.
    - **No cookie cache** (changed in 23.2). BetterAuth's `session.cookieCache` would let a session keep working for up to 5 minutes after it was ended. Every request reads the session row instead: one indexed lookup in a local file. Ending sessions takes effect at once.
13. **Rate limiting:**
    - BetterAuth's built-in limiter, turned on explicitly in every environment, in memory (one process).
    - Sign-in gets a tight rule: 5 attempts per minute per IP (`customRules['/sign-in/username']`).
    - **The client IP comes from us, never from the client** (23.0 finding). Left alone, BetterAuth reads `X-Forwarded-For`, which a client can fake to dodge the limit, and in production it skips rate limiting when it finds no IP. So:
      - Couloir's server deletes any incoming `x-couloir-client-ip` header.
      - It then sets the header from the socket's remote address, or, when `TRUST_PROXY=1`, from the rightmost `X-Forwarded-For` entry (the one our proxy added).
      - It sets this before handing the request to BetterAuth.
      - BetterAuth reads only that header (`advanced.ipAddress.ipAddressHeaders: ['x-couloir-client-ip']`).
13a. **Couloir checks `Origin` itself** (23.0 finding):
    - BetterAuth's username sign-in endpoint skips its CSRF middleware, and its global origin check only applies to requests that carry a cookie, so a cross-origin sign-in is accepted.
    - Couloir's own middleware therefore refuses any non-GET `/api` request (auth and data alike) whose `Origin` isn't `PUBLIC_URL`, a `TRUSTED_ORIGINS` entry or, with no `PUBLIC_URL`, the request's own host over `http` or `https`. It answers `403 {"error":"cross-origin request refused"}`. A missing `Origin` falls back to `Sec-Fetch-Site`: `cross-site` is refused. Requests with neither header (curl, the CLI's tests) pass, since a browser always sends one.
    - BetterAuth is also configured with `advanced.disableOriginCheck: false` explicitly. It turns the check off by default whenever `NODE_ENV=test`, which would make our tests check something different from production.
14. **Telemetry off:** `telemetry: { enabled: false }` in config, plus `BETTER_AUTH_TELEMETRY=0` in the Dockerfile.
15. **Testable without BetterAuth:** `createApp` takes an `auth` option of our own small interface, not the BetterAuth instance:
    ```ts
    interface AppAuth {
      /** The signed-in user for these headers, or null. */
      getUser(headers: Headers): Promise<SessionUser | null>
      /** BetterAuth's handler for /api/auth/*. */
      handler(request: Request): Promise<Response>
    }
    interface SessionUser { id: string; username: string; name: string }
    ```
    `createApp` requires `auth`. No env var turns auth off, so a misconfiguration can't open the server. Route tests pass a stub `AppAuth`. One server test file runs real BetterAuth on a temp `auth.db`.
16. **Dev uses auth too.** `npm run dev` signs in like production does, with `PUBLIC_URL` unset. Create a dev account with `npm run cli -- user add rob` (it uses `DATA_DIR`, default `./data`). The dev console helpers (`window.__couloir`) work once signed in.
17. **Client behaviour:**
    - On start the app asks `GET /api/auth/get-session`. Signed out, it shows a full-screen sign-in form instead of the map.
    - Any `401` from the storage provider moves the auth store to `signedOut` and shows the form. Unsaved form edits are lost, the same as a page reload today.
    - Settings gets an **Account** section showing the username, with **Sign out**.
    - No in-app password change in this phase. The CLI covers it (fine for one user). Phase 24 adds it to Settings.
18. **Backups:** the daily snapshot (and `cli.js backup`) also copies `auth.db` to `backups/auth-YYYYMMDD.db`, with the same `BACKUP_KEEP`. Losing `auth.db` is recoverable (re-add the user), but once Phase 24 uses real user ids, those ids matter.
19. **Not in this phase:**
    - Ownership checks: Phase 24. With one user, every signed-in request is the owner.
    - Two-factor and passkeys: possible later as BetterAuth plugins.
    - Upload size limits: the proxy's body limit covers it for now.

## 23.0 spike findings (2026-12-06)

`better-auth@1.7.29` was installed with an exact version. Each point below was checked with a throwaway Vitest test, a bundled build of the same flow run from a folder with no `node_modules`, and a load through Vite's `ssrLoadModule`. All three passed.

- **`node:sqlite` works as is.** `betterAuth({ database: <DatabaseSync from server/sqlite.ts> })` works under Vitest, in the dev server and in the bundle. BetterAuth's own `import('node:sqlite')` (to check `instanceof`) succeeds in all three, so the dialect needs no special handling.
- **Migrations:** `getMigrations(auth.options)` from `better-auth/db/migration`, then `runMigrations()`. It creates `user`, `session`, `account` and `verification` (with the username plugin's columns). A second run plans nothing.
- **Creating users with sign-up off:** `disableSignUp` also blocks the server-side `auth.api.signUpEmail`. The CLI uses:
  - **create:** `ctx = await auth.$context`, then `ctx.internalAdapter.createUser({ email, name, username, displayUsername })`, then `ctx.internalAdapter.linkAccount({ userId, providerId: 'credential', accountId: userId, password: await ctx.password.hash(pw) })`
  - **reset-password:** `internalAdapter.updatePassword(userId, hash)`, then `deleteUserSessions(userId)`
  - **remove:** `deleteUser`
- **Sign-in:**
  - `POST /api/auth/sign-in/username` with `{ username, password }` answers 200 with the session cookie. A wrong password is 401.
  - `POST /api/auth/sign-up/email` is 400.
  - `auth.api.getSession({ headers })` resolves the cookie to the user, with `username` on it.
  - After `deleteUserSessions` the cookie no longer resolves.
- **Rate limit:** with `customRules`, the 6th quick sign-in attempt from one IP got 429. Another IP was unaffected.
- **Security gaps found:** spoofable IP and no CSRF on username sign-in. Both are handled by Decisions 13 and 13a.
- **Bundle:** `dist-server/main.js` grows from about 160 KB to about 1.5 MB. Everything is still inlined, plus a few small dialect chunks in `dist-server/assets/`, which the Dockerfile already copies with `dist-server/`. Two bundling fixes are needed:
  - `@opentelemetry/api` must be `external` in `vite.server.config.ts` (done on this branch). Otherwise Vite swaps the missing optional package for an empty stub, BetterAuth's no-op fallback never runs, and every adapter error turns into `Cannot read properties of undefined (reading 'ERROR')`.
  - **The server entry (and `cli.ts`) must not use top-level `await`.** Rollup inlines BetterAuth's dynamic `import('@better-auth/kysely-adapter')` as a reference to a module namespace it places after the entry code, and a top-level `await` pauses evaluation before that line runs ("Cannot access 'index' before initialization"). `server/main.ts` moves its startup into `async function start()`, called with `start().catch(…)` that logs and exits 1.
- **`npm audit --omit=dev`** now lists Vitest, Vite and their dependencies. That's a false positive: `better-auth` names `vitest` as an *optional* peer dependency, so npm treats our dev tree as reachable from production. None of it is in the bundle.

## Design

### Server

- `server/auth.ts` (as built in 23.2):
  - `createAuth({ dataDir, secret, publicUrl, trustedOrigins, log? })` returns `{ auth, migrate(), appAuth, close() }`. `trustProxy` isn't its concern: the server sets the client-IP header (23.3). `log` defaults to stderr; tests silence it. It builds the BetterAuth instance:
    - `database: new DatabaseSync(join(dataDir, 'auth.db'))`, using `server/sqlite.ts`
    - `username()` plugin
    - `emailAndPassword: { enabled: true, disableSignUp: true }`
    - the session, rate-limit and telemetry settings from Decisions 12–14
  - `migrate()` runs `getMigrations(auth.options).runMigrations()` from `better-auth/db/migration` at startup. Never the BetterAuth CLI at runtime.
  - `appAuth: AppAuth` wraps `auth.api.getSession({ headers })` into `SessionUser | null` and passes `auth.handler` through. `CLIENT_IP_HEADER` (`x-couloir-client-ip`) is exported for 23.3.
  - `createAccount(auth, { username, password, name?, email? })` (for the CLI): checks the username pattern (3–30 of `[a-zA-Z0-9_.]`), password length (10–128) and duplicates, case-insensitively. It stores the username lowercased, as the plugin matches on that. It goes through `internalAdapter.createUser(…, { method: 'admin' })`, `linkAccount` and `ctx.password.hash`. Errors are `AccountError` with a message meant for the person at the terminal.
  - `loadSecret(dataDir)` reads `BETTER_AUTH_SECRET`, or creates and reads `auth-secret` (Decision 11).
  - Closes its `DatabaseSync` on shutdown.
- `server/app.ts`:
  - `createApp({ storage, config, auth, staticDir })`. The `databaseSnapshot` option goes, and so do the `/api/backup/db` and `/api/import` routes (Decision 6).
  - Mount `app.all('/api/auth/*', (c) => auth.handler(c.req.raw))` before the guard.
  - Guard middleware on `/api/*`: skip `/api/health` and `/api/auth/*`. Otherwise `const user = await auth.getUser(c.req.raw.headers)`, `401` if null, else `c.set('user', user)` (typed Hono variables) for Phase 24 to use.
  - `BLOB_HEADERS` Cache-Control becomes `private, …` (Decision 9).
  - `storage` stays typed `StorageProvider`: the app can no longer call `importAll` at all.
- `server/main.ts` and `server/devApp.ts`: build the auth (dev keeps it on `globalThis`, like the database), run `migrateAuth` once, pass `toAppAuth(auth)` into `createApp`, and close it on shutdown. Stop passing `databaseSnapshot`. Read the new env vars: `PUBLIC_URL`, `TRUSTED_ORIGINS`, `TRUST_PROXY`, `BETTER_AUTH_SECRET`. The startup line adds `auth: https://… (secure cookies)` or `auth: LAN mode (no PUBLIC_URL)`.
- `server/backups.ts`:
  - Generalize `backupFileName`, `prune` and the file pattern over a prefix (`couloir` | `auth`).
  - `scheduleBackups` takes a list of `{ db, prefix }`.
  - The auth snapshot uses `VACUUM INTO` on the auth connection, through a small `Snapshotter`.
  - `snapshotBytes` is removed (its only caller was `/api/backup/db`).
  - A `backupNow(targets, dir, keep)` helper is shared by the scheduler and `cli.js backup`.
- `server/cli.ts` (`runCli(argv, io)`, no side effects on import, so tests call it directly) and `server/cliMain.ts` (the entry, bundled as `dist-server/cli.js` through a second `rollupOptions.input` in `vite.server.config.ts`). `npm run cli -- <command>` runs it with `vite-node`, which Vitest already installs. Commands:
  - `user add <username> [--name "…"] [--email …]`: prompts twice for the password with no echo, or reads it from stdin when piped. Minimum 10 characters.
  - `user reset-password <username>`: new password, and ends all of that user's sessions.
  - `user list`: username, name, created, active sessions.
  - `user remove <username>`: asks first on a terminal (like `restore`); without one, refuses unless `--yes`. The library is kept (one shared library in this phase).
  - `backup`: snapshot `couloir.db` and `auth.db` now, then prune. Prints the file paths.
  - `restore <zip> [--yes]`:
    - reads the file in chunks, then `readBackup` → `prepareImport`
    - prints the counts (routes, tracks, waypoints, photos, tags, folders, ATES areas, and any photos skipped by `prepareImport`), then confirms
    - calls `SqlStorageProvider.importAll` on its own `NodeSqlBackend` (which already sets `busy_timeout`)
    - a photo whose thumbnail is missing from the ZIP gets its full image as the thumbnail, since the server has no image library (23.1); exports always include both, so only a damaged ZIP hits this
    - prints "Done. Reload Couloir in your browser to see it."
    - errors go through `BackupFormatError`'s message; exit code 1

  Creating a user while sign-up is off goes through BetterAuth's server-side API or its internal adapter plus password hasher. 23.0 confirms which, so the hash format is always BetterAuth's own.
- `server/nodeBackend.ts`: unchanged. Every connection already sets `busy_timeout = 5000` (23.1 finding).
- `Dockerfile`:
  - `ENV BETTER_AUTH_TELEMETRY=0`
  - both bundle files ship (already covered by copying `dist-server/`)
  - healthcheck unchanged (`/api/health` stays open)

### Storage interface

- `src/storage/interface.ts`: move `importAll` from `StorageProvider` to a new `ImportableStorage extends StorageProvider`.
- `SqlStorageProvider` and `InMemoryStorageProvider` implement `ImportableStorage`. `HttpStorageProvider` drops `importAll`.
- `src/storage/contract.ts`: the `importAll` cases move into `importContract()`, which runs from the SQL and in-memory test files. `server/httpProvider.test.ts` keeps running `storageContract()` only.
- Anything that typed a provider as `StorageProvider` and called `importAll`, such as `backup.test.ts`, uses `ImportableStorage`.

### Client

- **Removed:**
  - the download link and the "daily snapshots" sentence's link in `SettingsPanel.tsx`
  - the restore button, file input, confirm dialog and restore state in `BackupSection.tsx`, plus their tests
  - `reimport` in `src/dev/devConsole.ts`
- **Changed:** the Backup section's text becomes "Your library is stored on your Couloir server, which keeps daily snapshots. Export a backup to keep a copy somewhere else." `readBackup.ts` and `prepareImport.ts` stay in `src/features/backup/`: the CLI imports them, and they're browser-free.
- `src/features/auth/authApi.ts`: `getSession()`, `signIn(username, password)` (`POST /api/auth/sign-in/username`) and `signOut()`, with plain `fetch`, `credentials: 'same-origin'`, and responses parsed defensively. Error messages:
  - "Wrong username or password."
  - "Too many attempts, try again in a minute." (429)
  - "Couldn't reach the server."
- `src/store/auth.ts`: `useAuthStore`, with `status: 'checking' | 'signedIn' | 'signedOut'`, `user: SessionUser | null`, `check()`, `signIn()`, `signOut()` and `markSignedOut()`.
  - `signOut()` also clears the in-memory library stores, so the next user never sees the last one's library.
- `src/storage/http.ts`: on a `401`, call an `onUnauthorized` callback given at construction (wired to `markSignedOut` in `provider.ts`), then throw `HttpStorageError` as today. The provider takes no store import, so tests stay simple.
- `src/features/auth/SignInScreen.tsx` + `.module.css`: dark theme, the app's name and icon, username and password fields with `autocomplete="username"` / `"current-password"` (so password managers work), a submit button with a busy state, and the error line. No "sign up" or "forgot password" links.
- `App.tsx`:
  - `checking` shows the existing splash or loading state.
  - `signedOut` shows `SignInScreen`.
  - `signedIn` shows the app as today.
  - Library loading (the stores' initial fetches) starts only once signed in.
- Settings: an **Account** section with "Signed in as rob" and a **Sign out** button.

### Tests

Vitest, synthetic data, no real network:

- `server/auth.test.ts` (node env, real BetterAuth, temp `DATA_DIR`):
  - migrations create the tables, and running them twice is a no-op
  - the CLI's create-user path makes an account that can sign in
  - wrong password → 401
  - public sign-up endpoint refused
  - sign-out ends the session
  - `reset-password` ends existing sessions
  - the secret file is created with 0600 and reused
  - the sign-in rate limit returns 429 after 5 tries
- `server/app.test.ts` (stub `AppAuth`):
  - every existing route answers 401 without a user and works with one; existing tests pass a signed-in stub by default
  - `/api/health` is open
  - `/api/config` is gated
  - `/api/auth/*` reaches the handler
  - static files and `index.html` are served without a session
  - blob responses say `private`
  - `GET /api/backup/db` and `POST /api/import` are 404
- `server/cli.test.ts` (node env, temp `DATA_DIR`):
  - argument parsing and unknown-command help
  - each `user` command
  - `backup` writes both snapshots
  - `restore` of a synthetic ZIP (built with `writeBackup`) merges into an existing library, refuses a non-Couloir ZIP with exit 1, and doesn't write without `--yes` when stdin isn't a TTY
- `server/backups.test.ts`: both prefixes are snapshotted and pruned independently.
- `importContract()` runs for SQL and in-memory. The HTTP contract still passes without it.
- `src/storage/http.test.ts`: a 401 calls `onUnauthorized` and still throws.
- `BackupSection` / `SettingsPanel` tests: export still works; no restore button; no download link.
- `src/store/auth.test.ts` and `SignInScreen` component tests (stubbed `fetch`):
  - each state
  - the error messages
  - sign-out clears the library stores
  - 401 → sign-in screen

## Tasks

### 23.0 Spike: BetterAuth on `node:sqlite` (needs Rob's OK on the dependency first)

- [x] Get Rob's approval to add `better-auth` (approved 2026-12-06)
- [x] `npm install better-auth` (exact current 1.7.x)
- [x] Throwaway script plus a node-env Vitest test, both in the scratchpad or the branch, to confirm each of:
  - [x] `betterAuth({ database: <DatabaseSync from server/sqlite.ts> })` works under Vitest, the Vite dev server (`ssrLoadModule`) and the bundled `dist-server/main.js`
  - [x] the programmatic migration call
  - [x] the `username` plugin's sign-in endpoint path and request body
  - [x] the server-side create-user path with `disableSignUp: true`
  - [x] `auth.api.getSession({ headers })` from a cookie
  - [x] the rate-limit config and the 429 response
  - [x] `X-Forwarded-For` handling
- [x] Check the bundle size added to `dist-server/main.js` and that the runtime image still needs no `node_modules`
- [x] Write down the findings in this plan (adjust Decisions and Design if anything differs), and delete the spike code

### 23.1 Database download and restore leave the app

This task doesn't depend on BetterAuth, so it can land before 23.0 is approved.

- [x] Split `ImportableStorage` out of `StorageProvider`; update the SQL, in-memory and HTTP providers
- [x] `importContract()` split, and wire it into the SQL and in-memory test files
- [x] Remove `/api/import`, `/api/backup/db`, the `databaseSnapshot` option and `snapshotBytes` (replaced by `backupNow()`)
- [x] Remove the restore button, dialog and state, the download link, and `reimport`; update the Backup section text and tests
- [x] `server/cli.ts` + `server/cliMain.ts` with `backup` and `restore`; the `dist-server/cli.js` bundle entry; the `npm run cli` script (`busyTimeoutMs` not needed: `busy_timeout` was already set)
- [x] `server/cli.test.ts` for `backup` and `restore`
- [x] Docs in the same change, since the interface changed: AGENTS.md (the StorageProvider "Never Do" line lists `ImportableStorage`; commands list), ARCHITECTURE.md (Storage Interface, Backup Format, Server), DEPLOY.md (Backups: `cli.js backup` and `cli.js restore`, how to get a ZIP into the container through the appdata share)

### 23.2 Auth module

- [x] `server/auth.ts`: `createAuth` (`migrate`, `appAuth`, `close`), `loadSecret`, `createAccount`
- [x] `server/auth.test.ts`: migrations, sign-in (case-insensitive), wrong password, sign-up refused, sign-out, ending sessions, cross-origin refused with a cookie, rate limit per IP, Secure cookies, LAN mode, TRUSTED_ORIGINS, account checks, secret file

### 23.3 Gate the API

- [x] `AppAuth` / `SessionUser` types and Hono variables (`AppEnv`)
- [x] Mount `/api/auth/*`
- [x] Guard middleware
- [x] Origin middleware for non-GET `/api` (Decision 13a)
- [x] Client-IP header set by the server, with any incoming copy stripped (Decision 13). With no socket address at all, the IP is `unknown` (one shared bucket) rather than BetterAuth skipping the limit.
- [x] `private` blob caching
- [x] Wire into `server/main.ts` (startup in `start()`, no top-level `await`) and `server/devApp.ts`, with the new env vars and startup log line. `settingsFromEnv()` in `server/auth.ts` reads the env once into `AccessSettings { publicUrl, trustedOrigins, trustProxy }`, which goes to `createAuth` and to `createApp`'s `access` option (LAN mode by default). `allowedOrigins()` is shared by BetterAuth's `trustedOrigins` and Couloir's Origin check; `describeAccess()` makes the log line.
- [x] Tests: a cross-origin POST to `/api/auth/sign-in/username` and to a data route is 403; a forged `x-couloir-client-ip` is ignored (with the stub, and with real BetterAuth through `createApp`)
- [x] Update `server/app.test.ts`, `server/httpProvider.test.ts` and `server/toolchain.test.ts` to pass a stub auth (`server/testAuth.ts`); add the 401, open-route and gated-route tests

Until 23.5 lands, the app itself can't sign in: under `npm run dev` the library answers 401.

### 23.4 User commands in the CLI

- [x] `user add`, `reset-password`, `list`, `remove`, with a hidden password prompt and stdin support. `server/auth.ts` adds `checkNewAccount` (split out of `createAccount`, so a bad or taken username is refused before the password prompt), `requireAccount`, `listAccounts`, `resetPassword` and `removeAccount`. The raw-mode prompt and the piped-line reader are in `server/passwordPrompt.ts`.
- [x] Tests against a temp `DATA_DIR` (each command signs in or fails through the real `auth.db`), plus the prompt's key handling

Finding: with two bundle entries sharing BetterAuth, Rollup moves it into a shared chunk (`dist-server/assets/index-*.js`, about 1.6 MB); `main.js` is now about 120 KB and `cli.js` about 26 KB. Both still run with no `node_modules` (the Dockerfile copies `dist-server/` whole).

### 23.5 Client sign-in

- [x] `authApi.ts` and `useAuthStore`. The store has a fourth status, `unreachable` (the session check couldn't reach the server), with a **Try again** screen. `check()` and `signIn()` call `loadLibrary()` themselves (server key, then the store loads), so it runs once per sign-in rather than from a React effect that StrictMode would run twice.
- [x] `onUnauthorized` in `HttpStorageProvider`
- [x] `SignInScreen` (plus the loading and unreachable screens, in the same file)
- [x] Gating: `AuthGate` (`src/features/auth/AuthGate.tsx`) wraps `<App />` in `main.tsx`, which no longer loads the library itself. `App.tsx` is unchanged.
- [x] Settings **Account** section with sign-out. `resetLibrary()` (`src/features/auth/library.ts`) empties the library stores (zustand `getInitialState()`), the conditions cache and the time calculator, closes the panel and placement, and drops the server's Maptiler key; localStorage preferences, including the browser's own key, stay. A 401 does the same, with "Your session ended. Sign in again." on the form.
- [x] Tests: `authApi`, the store, `AuthGate` with the screens and `AccountSection`, and the provider's 401 hook, against a scripted server (`src/test/fakeAuthServer.ts`). Checked the real server's `get-session`, sign-in and sign-out JSON against what `authApi` parses.

### 23.6 Backups include `auth.db`

- [x] Generalize the snapshot names and prune over a prefix: `BackupTarget { name: 'couloir' | 'auth', db }`; `backupNow(targets, dir, keep)` returns `{ files, removed, failures }`, carrying on past a failed target and not pruning it
- [x] Add the auth snapshotter to `scheduleBackups` and `cli.js backup`. `CouloirAuth.snapshotTo()` runs `VACUUM INTO` from its own read-only connection: on the main one it fails whenever BetterAuth has a transaction open (a test checks this)
- [x] Tests

### 23.7 Deployment

- [x] `Dockerfile`: `BETTER_AUTH_TELEMETRY=0`
- [x] `deploy/unraid/` template: add `PUBLIC_URL`, `TRUSTED_ORIGINS` and `TRUST_PROXY` (and an optional, masked `BETTER_AUTH_SECRET`)
- [x] `docs/DEPLOY.md`:
  - [x] new settings rows
  - [x] "Create your account" (`docker exec -it couloir node dist-server/cli.js user add rob`)
  - [x] rewrite "Reaching it from other computers": internet access through Cloudflare Tunnel, or a reverse proxy with a real certificate, `PUBLIC_URL` set to that URL and `TRUST_PROXY=1`; keep the body-size note; Tailscale stays as the no-exposure option
  - [x] Backups section mentions `auth.db` and `auth-secret`
  - [x] Troubleshooting: "signed out on every request" → `PUBLIC_URL` doesn't match the address in the browser, or it's plain HTTP with `PUBLIC_URL` set

Finding: LAN mode as first built (the request's exact origin) refused sign-in behind `tailscale serve`, the setup DEPLOY.md recommended: the server sees `http://host`, the browser sends `https://host`. `allowedOrigins()` now accepts the request's host over either scheme when `PUBLIC_URL` is unset (tests with the stub and with real BetterAuth). Whether `tailscale serve` passes the original `Host` through is for 23.9 to confirm; if it doesn't, adding the `ts.net` address to `TRUSTED_ORIGINS` works, and DEPLOY.md says so.

### 23.8 Docs

- [x] `AGENTS.md`:
  - [x] replace "Do not expose the server to the internet: it has no authentication" with the new rule: every `/api` route except health and `/api/auth/*` needs a session; never add an unauthenticated data route; expose only over HTTPS with `PUBLIC_URL` set
  - [x] add a Server convention for `AppAuth` and `c.get('user')`, and that bulk restore and database download are CLI-only, never API routes
  - [x] update the commands list (`npm run cli`)
- [x] `ARCHITECTURE.md`: tech stack row (BetterAuth); Server section (auth, `auth.db`, the guard, env vars, the CLI); Project Structure; PWA note (the shell is public, `/api` is not)
- [x] `DATA-MODEL.md`: note that accounts live in `auth.db`, owned by BetterAuth, and that `user_id` is still `'local'` until Phase 24
- [x] `TASKS.md`: backlog line "Multi-user support with auth (forward-auth `Remote-User` header …)" → Phases 23–24

Also updated: README (account step in the quick start and dev setup, sign-in in the stack and settings) and SPEC.md (no longer single-user or LAN-only; Phase 24 in Future Considerations). AGENTS.md gains Server conventions for the client IP header and for no top-level `await`, and the `AGENTS.md` client convention for `loadLibrary` / `resetLibrary` landed with 23.5.

### 23.9 Browser QA (user)

Rob checks these in the browser. Playwright can't run on this machine.

Checked by Rob on 2026-12-07; the production account is `rob` (usernames can't contain `@`, so the email went in with `--email`).

- [x] Dev: signed out → sign-in screen; wrong password message; sign in → library loads
- [x] Reload stays signed in; sign out → sign-in screen, library gone
- [x] Settings → Backup shows only **Export backup…**; an export still downloads a complete ZIP
- [x] `cli.js restore` of that ZIP into a fresh data folder, then reload → the library is back, photos included
- [x] Production container behind HTTPS with `PUBLIC_URL` set: sign in from the phone over mobile data; photos load; add a waypoint and a photo
- [x] PWA install works from the HTTPS URL
- [x] Force a 401 (run `cli.js user reset-password` while signed in) → the next action shows the sign-in screen
- [x] Six quick wrong passwords → "Too many attempts"
- [x] Over `tailscale serve` with **Public URL** empty: sign-in works (confirms it passes the original `Host`; if refused, adding the `ts.net` address to `TRUSTED_ORIGINS` must fix it, as DEPLOY.md says)
- [x] The phone's password manager offers to save the login, and fills it next time
- [x] The sign-in screen looks right on the phone and on desktop
- [x] `curl https://…/api/routes` with no cookie → 401; `curl …/api/health` → 200; `curl -X POST …/api/import` with a session → 404
