# Phase 25 — Snowpack Journal

**Goal:** Rob keeps dated notes on the snowpack in his home area over the season. Each note has free text and a few optional fields: new snow, temperatures, wind, avalanche problems and red flags. A quick **Add note** dialog makes a note take under a minute. A detailed **season view** shows the whole season in fall, winter and spring: a chart of snowfall and temperature, when each avalanche problem was present, and every note in date order.

**Numbering:** Phase 24 is reserved for private libraries (see the Phase 23 plan). This phase doesn't depend on it. Notes carry `user_id = 'local'` like every other row, and Phase 24 moves them to the real user along with everything else.

## Decisions

1. **One journal, for one home area.** Notes have no location, folder, tags, map layer or links to tracks and photos. Those can be added later without changing the shape. There's no `EntityType` for notes, so tag, folder and `setHidden` code is untouched.
2. **The note's fields** (all optional except `date` and `notes`):

   | Field | Type | Input |
   |---|---|---|
   | `date` | `'YYYY-MM-DD'` (local date) | date picker, defaults to today |
   | `notes` | string, not blank | text box |
   | `new_snow_cm` | number ≥ 0, or null | number |
   | `temp_low_c`, `temp_high_c` | number, or null | two numbers on one row |
   | `wind_speed` | `'calm' \| 'light' \| 'moderate' \| 'strong'`, or null | segmented buttons |
   | `wind_direction` | compass point `'N'…'NW'`, or null | 8-button compass |
   | `problems` | `{ type, aspects, elevations }[]` | problem picker (below) |
   | `red_flags` | subset of `'whumpfing' \| 'cracking' \| 'recent_avalanches'` | three toggles |

   Snow depth, sky, freezing level, layers of concern, observed avalanches, a danger rating and confidence go in the notes text. A separate "layers of concern" list is the likeliest later addition.
3. **Problems reuse the forecast's vocabulary.** `elevations` are `ElevationBand`s (`alp`/`tln`/`btl`) and `aspects` are upper-case compass points in clockwise order, the same as `AvalancheProblem` (`src/features/conditions/avalancheForecast.ts`), so `AspectRose` draws them unchanged. A problem's `type` is one of the eight Avalanche Canada problem types: storm slab, wind slab, persistent slab, deep persistent slab, loose dry, loose wet, wet slab, cornices. A note has at most one problem of each type. No likelihood or size: they take the most effort to enter and are the hardest to judge alone.
4. **Several notes on one day are allowed** (a morning and an afternoon, say). They sort by `date`, then `created_at`.
5. **Seasons are worked out from the date.** The season runs from Aug 1 to Jul 31 and is named by its two years: `2026-12-08` is in `2026-27`. Nothing stores the season of a note.
6. **Fall, winter and spring are dates per season, not per note.** Defaults: winter starts Dec 15 and spring starts Mar 21. Rob can move either date for a season from the season view, because spring arrives with the first real melt-freeze cycle, not on a fixed date. Only seasons with changed dates have a row. A row is keyed by the season name (`2026-27`) plus `user_id`, not a UUID. There's one per season, and two backups that both edited a season then merge into one row instead of clashing. This is the one exception to "every id is a UUID", and DATA-MODEL.md says so.
7. **Storage:** migration 7 adds `snowpack_notes` and `snowpack_seasons`. The single values get their own columns so they can be queried later. `problems` and `red_flags` are JSON text columns, since they're only ever read whole with their note.
8. **The server checks note bodies.** `PUT /api/snowpack/notes/:id` runs `parseSnowpackNote()`, shared with the browser and the backup reader. It checks the date format, blank notes, number ranges, every enum value, duplicate problem types, and a low above the high. A bad body gets `400`. This matters more than for other entities because two columns are JSON the UI renders.
9. **No external data is stored.** Couloir keeps only what Rob types. Pre-filling temperatures from Open-Meteo could come later, through the existing fetchers, saving only the values he keeps. Nothing from Avalanche Canada is copied into notes.
10. **Backups:** bundle v4 adds `snowpack_notes?` and `snowpack_seasons?`. v1–v3 bundles restore with no notes. `importAll` merges them by the usual rule: newer `updated_at` wins and nothing is deleted.
11. **Where it lives in the UI:**
    - A new **Snow** (❄) button in the sidebar opens the season view, the same way **Time** opens the calculator. It isn't a tab.
    - The season view is a full-screen overlay above the map, not the right-hand panel: it needs the width, and it doesn't use the map. ESC or ✕ closes it.
    - **Add note** sits in the season view's header. The dialog opens over the view, centred on desktop and full-screen on mobile. Editing a note opens the same dialog.
12. **Charts use Recharts**, which the elevation and Munter profiles already use, so there's no new dependency. Load the `dataviz` skill before writing the chart (25.8).

## Design

### Types and pure helpers (`src/features/snowpack/`)

```ts
// src/types/index.ts
export type WindSpeed = 'calm' | 'light' | 'moderate' | 'strong'
export type CompassPoint = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW'
export type SnowpackProblemType =
  | 'storm_slab' | 'wind_slab' | 'persistent_slab' | 'deep_persistent_slab'
  | 'loose_dry' | 'loose_wet' | 'wet_slab' | 'cornice'
export type RedFlag = 'whumpfing' | 'cracking' | 'recent_avalanches'

export interface SnowpackProblem {
  type: SnowpackProblemType
  aspects: CompassPoint[]        // clockwise from N, no duplicates
  elevations: ElevationBand[]    // ELEVATION_BANDS order
}

export interface SnowpackNote {
  id: string                     // uuid (newId())
  user_id: string                // 'local' until Phase 24
  date: string                   // 'YYYY-MM-DD'
  notes: string
  new_snow_cm: number | null
  temp_low_c: number | null
  temp_high_c: number | null
  wind_speed: WindSpeed | null
  wind_direction: CompassPoint | null
  problems: SnowpackProblem[]
  red_flags: RedFlag[]           // RED_FLAGS order
  created_at: string
  updated_at: string
}

export interface SnowpackSeason {
  season: string                 // '2026-27'
  user_id: string
  winter_starts: string          // 'YYYY-MM-DD'
  spring_starts: string          // 'YYYY-MM-DD'
  created_at: string
  updated_at: string
}
```

`ElevationBand` moves from `avalancheForecast.ts` to `src/types` (which re-exports it, so imports don't change).

- `snowpackConstants.ts`: `PROBLEM_TYPES` (id, label, short label for the ribbon), `WIND_SPEEDS`, `COMPASS_POINTS`, `RED_FLAGS` (id, label, icon), value limits (`NEW_SNOW_MAX_CM = 300`, temperatures −60…40 °C).
- `season.ts`:
  - `seasonOf(date)`: `'2026-27'`
  - `seasonRange(season)`: `{ start: '2026-08-01', end: '2027-07-31' }`
  - `defaultSeason(season)`: the default winter and spring dates
  - `phaseOf(date, season)`: `'fall' | 'winter' | 'spring'`
  - `seasonsWithNotes(notes)`: newest first, always including the current season
  - `todayLocal()`: today's local date as `'YYYY-MM-DD'`
- `validate.ts`: `parseSnowpackNote(raw: unknown): SnowpackNote`, which throws `SnowpackNoteError` with a readable message. It normalises the order of `aspects`, `elevations` and `red_flags`, and trims `notes`. Also `parseSnowpackSeason(raw)`.
- `summary.ts`:
  - `noteChips(note)`: the parts of the one-line summary, e.g. `['❄ 18 cm', '−9 / −3°', 'Strong SW', 'Wind slab (N–E, alp)', '⚠ cracking']`. Aspects are compressed into runs (`N–E`, `all aspects`), and empty fields are left out.
  - `seasonStats(notes, season)`: notes count, total new snow, biggest day, days with red flags, coldest low, and per-phase totals.
  - `problemSpans(notes)`: for each problem type, spans of consecutive notes that include it. A span is broken by a note without the type or a gap of more than 7 days.

### Storage

Migration 7 (`src/storage/migrations/7.sql`), `SCHEMA_VERSION = 7`:

```sql
CREATE TABLE snowpack_notes (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL,
  date           TEXT NOT NULL,          -- 'YYYY-MM-DD'
  notes          TEXT NOT NULL,
  new_snow_cm    REAL,
  temp_low_c     REAL,
  temp_high_c    REAL,
  wind_speed     TEXT,
  wind_direction TEXT,
  problems       TEXT NOT NULL DEFAULT '[]',  -- JSON SnowpackProblem[]
  red_flags      TEXT NOT NULL DEFAULT '[]',  -- JSON RedFlag[]
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);
-- user_id first: Phase 24 lists one user's notes in date order.
CREATE INDEX idx_snowpack_notes_user_date ON snowpack_notes(user_id, date);

CREATE TABLE snowpack_seasons (
  season         TEXT NOT NULL,          -- '2026-27'
  user_id        TEXT NOT NULL,
  winter_starts  TEXT NOT NULL,
  spring_starts  TEXT NOT NULL,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL,
  PRIMARY KEY (user_id, season)
);
```

`StorageProvider` gains:

```ts
// Snowpack journal (Phase 25): dated notes for the home area, and each
// season's fall/winter/spring dates.
/** Sorted by date, then created_at. */
getSnowpackNotes(): Promise<SnowpackNote[]>
/** Insert or replace by id. */
saveSnowpackNote(note: SnowpackNote): Promise<void>
/** Unknown ids are a no-op. */
deleteSnowpackNote(id: string): Promise<void>
/** Only seasons whose dates were changed. */
getSnowpackSeasons(): Promise<SnowpackSeason[]>
/** Insert or replace by season. */
saveSnowpackSeason(season: SnowpackSeason): Promise<void>
```

There's no way to delete a season row. Resetting a season to the defaults saves the default dates.

### Server routes (`server/app.ts`, behind the session guard like every data route)

| Route | Body / result |
|---|---|
| `GET /api/snowpack/notes` | `SnowpackNote[]` |
| `PUT /api/snowpack/notes/:id` | `SnowpackNote`. `idParam`, then `parseSnowpackNote`, and the id must match. `204`, or `400` with the parser's message |
| `DELETE /api/snowpack/notes/:id` | `204` |
| `GET /api/snowpack/seasons` | `SnowpackSeason[]` |
| `PUT /api/snowpack/seasons/:season` | `SnowpackSeason`. `:season` must match `/^\d{4}-\d{2}$/` and the body. `204` / `400` |

### State (`src/store/snowpack.ts`)

```ts
interface SnowpackState {
  notes: SnowpackNote[]
  seasons: SnowpackSeason[]          // stored overrides only
  loaded: boolean
  error: string | null
  load(): Promise<void>
  saveNote(note: SnowpackNote): Promise<void>   // optimistic, rolls back on failure
  deleteNote(id: string): Promise<void>
  saveSeason(season: SnowpackSeason): Promise<void>

  // View state (not persisted)
  viewOpen: boolean
  viewSeason: string                 // defaults to seasonOf(todayLocal())
  editor: null | { mode: 'create' } | { mode: 'edit'; id: string }
  openView(): void
  closeView(): void
  setViewSeason(season: string): void
  openEditor(target: { mode: 'create' } | { mode: 'edit'; id: string }): void
  closeEditor(): void
}
```

`useSeasonPhases(season)` returns the stored row or `defaultSeason(season)`. The store goes into both `loadLibrary()` and `LIBRARY_STORES` in `src/features/auth/library.ts`, so signing out drops the journal and closes the view.

### Add note dialog (`SnowpackNoteDialog.tsx`)

Sections, top to bottom. Only the date and notes are required.

1. **Date** (defaults to today) and **Notes** (a text box, focused on open).
2. **Weather row:** New snow (cm), Low (°C), High (°C), as three short number inputs side by side. On mobile they use `inputMode="decimal"` so the keypad offers a minus sign.
3. **Wind:** speed as four segmented buttons (Calm / Light / Moderate / Strong). Tapping the selected one clears it. Direction is a 3×3 grid of eight compass buttons around an empty centre. It's disabled when the speed is Calm or unset.
4. **Red flags:** three toggle chips.
5. **Problems:** one card per problem, with **+ Add problem** below. Each card has:
   - type chips (types already used in this note are disabled)
   - an interactive rose (`AspectRosePicker`): tapping a sector toggles that aspect, and three band buttons below it (Alpine / Treeline / Below treeline) toggle elevations. The rose fills as `AspectRose` does, and the toggles are real buttons with `aria-pressed`, so keyboards and screen readers can use it.
   - an **All** shortcut for aspects
   - **Remove**
6. **Footer:** Cancel, Save, plus Delete when editing (it asks to confirm). Ctrl/⌘+Enter saves. Save is disabled until the notes have text. Field errors come from `parseSnowpackNote` and show under the field.

ESC closes the dialog, captured on document so the season view behind stays open. If the form has changed, closing asks "Discard this note?" first.

### Season view (`SeasonView.tsx`)

Full screen over the map. Top to bottom:

1. **Header:** ‹ season name › (moves between `seasonsWithNotes`, with the current season always reachable), **Add note** (primary), **Season dates…**, ✕.
2. **Summary tiles:** notes, total new snow, biggest day (date and cm), days with red flags, coldest low. Each phase's new-snow total sits under its name in the chart's shading.
3. **Snowfall and temperature chart** (Recharts `ComposedChart`, full width):
   - x axis: one tick per day from the season's first note (or Nov 1) to its last note (or today, for the current season), labelled by month
   - new snow per day as bars on the left axis (cm); several notes on one day add up
   - the low and high as two lines on the right axis (°C), joined across days without notes, with a 0 °C reference line
   - fall, winter and spring as shaded bands with labels (`ReferenceArea`)
   - a small ⚠ marker above days with any red flag
   - a tooltip with the day's chips; clicking a day scrolls the list to its notes
4. **Problem ribbon:** one row for each problem type seen in the season, in `PROBLEM_TYPES` order, on the chart's x axis. Each row has a bar for each `problemSpans` span. Hovering or tapping a span shows its dates and the aspects and elevations from its latest note. This is where a persistent slab that lingers from December into March shows up.
5. **Notes list**, grouped under **Fall**, **Winter** and **Spring** headings (with each phase's dates and note count), in date order. The view scrolls to the latest note on open. Each row is the date and `noteChips`. Expanding a row shows the full notes text, an `AspectRose` for each problem, and **Edit** and **Delete**.
6. **Empty season:** "No notes for 2026–27 yet", with Add note.

**Season dates…** opens a small dialog with two date inputs (winter starts, spring starts), limited to the season's range, with winter before spring. It also has **Reset to defaults**.

Mobile: the tiles wrap two to a row, the chart is 180 px tall, and the ribbon's labels move above its rows. The list is unchanged.

## Tasks

### 25.1 Types, constants and pure helpers

- [x] Move `ElevationBand` to `src/types` (re-exported from `avalancheForecast.ts`) and add the snowpack types above
- [x] `src/features/snowpack/snowpackConstants.ts`
- [x] `season.ts` + tests: season edges (Jul 31 / Aug 1), Dec 31 → Jan 1, phase edges on the winter and spring dates, an override, `seasonsWithNotes` including the current season with no notes
- [x] `validate.ts` + tests: a minimal note, a full note, every rejection in Decision 8, order normalising, trimming, unknown keys dropped
- [x] `summary.ts` + tests: chips with empty fields left out, aspect runs (`N–E`, wrapping `NW–NE`, `all aspects`), `seasonStats` with several notes on one day, `problemSpans` broken by a missing type and by a gap of more than 7 days
- [x] `npm test`, `npm run typecheck`

**As built (2026-12-08):**
- `phaseOf(date, phases)` takes the phase dates, not a season name. `phaseDatesFor(season, stored)` gives the stored row's dates or the defaults (the store's `useSeasonPhases` wraps it in 25.5).
- Also in `season.ts`: `isDateKey`, `isSeasonKey`, `addDays`, `daysBetween` (UTC, so daylight saving never shifts a day), `compareNotes`, `notesInSeason`, `seasonLabel` (`2026–27`).
- `parseSnowpackNote` also limits notes to 20,000 characters (`NOTES_MAX_LENGTH`), and drops the wind direction when the speed is Calm instead of rejecting it. A direction without a speed is kept. `parseSnowpackSeason` throws the same `SnowpackNoteError`.
- `noteChips` returns `{ kind, text }` so the list can style each kind. Red flags use a short word each (`whumpfing`, `cracking`, `avalanches`). `0 cm` new snow is shown, since "no new snow" is an observation.
- `summary.ts` also exports `dailyNewSnow` (for the chart), `aspectRuns`, `elevationText`, `problemText` and `formatNumber`.
- Test notes come from `snowpackNote.fixture.ts` (`makeNote`, `makeSeason`).

### 25.2 Migration 7, SQL provider, in-memory provider and contract

- [x] `7.sql`, `SCHEMA_VERSION = 7`, entry in `MIGRATIONS`
- [x] `SqlStorageProvider`: the five methods, `INSERT_SNOWPACK_NOTE_SQL` and `snowpackNoteToRow` / `rowToSnowpackNote` (JSON columns parsed defensively: a bad value reads as `[]`)
- [x] `InMemoryStorageProvider`: the same five
- [x] `storageContract()`: save and read back, sort order (date, then created_at), replace by id, delete (including an unknown id), seasons insert and replace by season, empty lists
- [x] Migration test: a v6 database upgrades with its data intact
- [x] `npm test`

**As built (2026-12-08):** 25.2 and 25.3 landed together. The interface change doesn't typecheck until `HttpStorageProvider` has the methods, and the HTTP contract run needs the routes. The `StorageProvider` block and API table in ARCHITECTURE.md, and a Key Conventions line in AGENTS.md, were updated in the same commit, as AGENTS.md requires for interface changes. 25.10 covers the rest of the docs. The contract also checks that a stored note doesn't share arrays with the object it was saved from. `nodeBackend.test.ts` checks that unreadable JSON list columns read as `[]`. Seasons sort by `season`, then `user_id`.

### 25.3 HTTP provider and server routes

- [x] The routes in the table above, behind the session guard
- [x] `HttpStorageProvider`: the five methods
- [x] `server/app.test.ts`: 401 signed out, a cross-origin PUT refused, 400 for a bad body, a bad season key and an id mismatch, and a round trip
- [x] The HTTP contract run passes
- [x] `npm test`, `npm run typecheck`

### 25.4 Backups

- [x] `BUNDLE_VERSION = 4`, `ExportBundle.snowpack_notes?` / `snowpack_seasons?`
- [x] `exportAll` in every provider, `writeBackup`
- [x] `readBackup`: optional arrays, each note through `parseSnowpackNote` (a bad note fails the restore with its date in the message)
- [x] `importAll` (SQL + in-memory): newer wins for notes by id and seasons by key, nothing deleted
- [x] `importContract()` + `backup.test.ts`: a v3 bundle restores with no notes, a v4 round trip, newer wins
- [x] `npm test`

**As built (2026-12-08):** `readBackup` replaces each note and season with its cleaned copy, so a restore stores exactly what the API would. Seasons go through `parseSnowpackSeason` too, and a bad one names its season. `summarizeBundle` (the line `cli.js restore` prints before asking) now counts snowpack notes. The Backup Format section of ARCHITECTURE.md and DATA-MODEL.md is still to do in 25.10.

### 25.5 Snowpack store

- [x] `src/store/snowpack.ts` as designed, with optimistic save/delete that rolls back and sets `error` on failure
- [x] `useSeasonPhases(season)`
- [x] Added to `loadLibrary()` and `LIBRARY_STORES`. `resetLibrary()` closes the view and editor.
- [x] `src/dev/devConsole.ts`: `createDummySnowpackNote(date?)`
- [x] Tests: load, save, a failed save rolling back, delete, the view and editor state, reset on sign-out
- [x] `npm test`

**As built (2026-12-08):**
- The store takes `createNote(fields)` and `updateNote(id, fields)` instead of one `saveNote(note)`. `SnowpackNoteFields` is a note without `id`, `user_id` and timestamps, so the dialog never builds those. Both run `parseSnowpackNote` first: a bad note throws `SnowpackNoteError` before anything changes, so the dialog can show the field error. `updateNote` keeps `created_at`.
- `saveSeasonDates(season, dates)` builds and checks the row, keeping `created_at` on later changes. "Reset to defaults" (25.7) saves the default dates through it.
- The editor target can carry a date (`{ mode: 'create', date }`), so a click on a day in the chart can start a note on that day.
- A failed save or delete puts the previous notes and seasons back, sets `error` and rethrows. `loaded` tells the view a first load has finished.
- The dev console also has `createDummySnowpackSeason(days = 90)`: a run of varied notes ending today, for QA of the chart and ribbon. Both helpers reload the store.
- `auth.test.ts` checks that sign-in loads the journal and sign-out empties it and closes the view and editor.

### 25.6 Add note dialog

- [x] `AspectRosePicker` (in `src/features/snowpack/`, exporting the rose geometry (`sectorPoints`, `point`, radii) from `AvalancheProblemView.tsx` and reusing it rather than copying it) + tests: tapping a sector, band buttons, All, `aria-pressed`
- [x] `SnowpackNoteDialog` with create and edit modes, the sections in the design, Ctrl/⌘+Enter, ESC with the discard prompt, Delete with confirm
- [x] CSS Module, dark theme tokens, full-screen sheet under `MOBILE_QUERY`
- [x] Tests: saves a note with only date and notes, saves a full note, Save disabled while notes are blank, field errors, wind direction disabled when calm, problem types used once, edit prefill, delete, discard prompt
- [x] `npm test`

**As built (2026-12-08):**
- The rose geometry moved to its own module, `src/features/conditions/roseGeometry.ts`, rather than being exported from `AvalancheProblemView.tsx`. `AspectRose` draws from it unchanged. It adds `roseWedgePoints(aspect)`, a whole-aspect wedge across all three rings, which is the picker's tap target.
- **Picker:** tapping a wedge toggles that aspect, in all bands. The wedges are SVG `role="button"` elements with `aria-pressed`, Enter and Space. "All aspects" and the three band buttons are HTML buttons beside the rose. While only aspects or only bands are chosen, the rose shows that half dimmed, so a tap always shows something.
- **Problem type:** chosen once, when the problem is added. **+ Add problem** shows the type chips (used ones disabled), and changing a type means Remove and add again. This keeps each card to its name, the rose and Remove, instead of eight chips per card.
- **Form state** lives in `noteDraft.ts`: numbers stay as typed text until save, a typographic minus and a decimal comma are accepted, and `draftError()` turns a `SnowpackNoteError` into the dialog's wording (e.g. "New snow must be between 0 and 300") under the field it's about. Problem errors go to that problem's card.
- Number inputs are `type="number"` so phones offer a minus sign. Saving with Calm drops the direction. A failed save shows "Couldn't save the note: …" and keeps the form.
- **Closing:** ESC, ✕, Cancel and the backdrop close at once if nothing changed, or show "Discard this note?" in the footer. Delete uses the same footer confirm. ESC is captured on `document` and stopped, so the season view (25.7) must ignore ESC while `editor` isn't null: its own capture listener is registered first.
- The dialog is mounted in `App.tsx` (z-index 120, above the season view's planned 110) and renders nothing while `editor` is null. Editing a note that no longer exists says so.

### 25.7 Season view: frame, summary and notes list

- [x] `SeasonView` overlay: header with season navigation, Add note, Season dates…, ✕. ESC closes it (unless a dialog is open).
- [x] Summary tiles from `seasonStats`
- [x] Notes list grouped by phase, expanding rows, Edit and Delete, scrolled to the latest note on open, empty state
- [x] `SeasonDatesDialog`: two dates, range and order checks, Reset to defaults
- [x] Tests: grouping by phase with default and changed dates, moving between seasons, empty season, expand, edit opens the dialog, changing the season dates regroups the list
- [x] `npm test`

**As built (2026-12-08):**
- `SeasonView` is mounted in `App.tsx` (z-index 110) just before `SnowpackNoteDialog`, and renders nothing until `viewOpen`. It's a `role="dialog"` named "Snowpack journal 2026–27". Focus starts on its ✕.
- **Season navigation:** ‹ goes to older seasons and › to newer ones, among the seasons with notes plus the current one. The season shown is always included, so a past season stays reachable after its last note is deleted.
- **Add note in a past season** starts the dialog on that season's last note day (or the start of winter, if it has none), so the new note lands in the season being viewed. In the current season it starts on today.
- **Phases:** each heading shows its date range, note count and new-snow total. A phase without notes says "No notes." rather than disappearing, so all three are always visible.
- **Rows:** a collapsed row shows the weekday and date, the chips (new snow in blue, red flags in amber, temperature and wind dimmed), and the start of the notes text. Expanded, it shows the full notes (line breaks kept), an `AspectRose` per problem with `problemText` under it, and Edit and Delete (inline "Delete this note?" confirm).
- **Season dates dialog:** shares the note dialog's CSS. **Reset to defaults** fills in the default dates without saving. Errors use the check's wording ("Spring must start after winter").
- **ESC:** each dialog (note, season dates) captures ESC on `document` and stops it there. The view's own listener is registered first, so it skips ESC while either dialog is open.
- New helpers in `season.ts`: `phaseRanges(season, phases)` and `formatDay(date, { weekday?, year? })` (viewer's locale).
- The chart (25.8) goes between the tiles and the first phase.

### 25.8 Season view: chart and problem ribbon

- [x] Load the `dataviz` skill first
- [x] `SeasonChart`: daily new-snow bars, low and high lines, 0 °C line, phase bands, red-flag markers, tooltip with chips, a click scrolling to the day's notes. Colours from CSS custom properties.
- [x] `ProblemRibbon` on the same x scale, from `problemSpans`, with a hover/tap summary
- [x] Tests (logic, not pixels): chart data with daily totals and gaps, the domain for the current and a past season, ribbon rows only for problem types seen, span bounds
- [x] `npm test`

**As built (2026-12-08):**
- **Two charts, not one.** The dataviz rules forbid two y-axes on one chart, and new snow (cm) and temperature (°C) would need them. So it's three stacked rows on one shared day axis, with Recharts' `syncId` moving the hover between the charts:
  1. **New snow (cm):** daily bars.
  2. **Temperature (°C):** the day's low-to-high range as a band, with the high and low as lines in the same hue and a dashed 0 °C line. Month ticks are on this chart only.
  3. **Avalanche problems:** the ribbon.
- **Alignment:** every chart's y-axis and every ribbon label column share one width (`--gutter`: 116 px on desktop, 40 px on phones, where ribbon labels move above their rows), plus one right margin. Each day is an equal column (a category axis over every day), so the ribbon's percentage positions match the bars.
- **Red flags** are the ribbon's last row, as amber diamonds on each flagged day, rather than markers on the snow chart. Like the problem bars, they're buttons whose label names the day and flags.
- **Colour:** one series hue (`--color-accent-cool`) for snow, temperature and problem bars, with identity carried by row labels and captions. `--color-warn` is used only for red flags, always with the ⚠ label. So no categorical palette is needed, and the validator has nothing to check.
- **Phases** are alternating background bands (`--color-bg-1` / `--color-bg-0`), labelled on the snow chart, with thin dividers in the ribbon tracks.
- **Axis range:** from Nov 1 (or an earlier first note) to the last note, or to today in the current season. Computed by `seasonChartData()` in `seasonChartData.ts`; not `seasonChart.ts`, which would clash with `SeasonChart.tsx` on Windows' case-insensitive file system. A day sums its new snow and takes its coldest low, warmest high and any red flag.
- **Click and tooltip:** clicking a chart on a day with notes expands those notes in the list and scrolls the first into view. The tooltip shows the day's chips and "Click to open".
- **Empty charts:** a chart with nothing to draw says so ("No new snow recorded.", and so on) instead of drawing an empty frame. The notes list below is the table view of the same data.

### 25.9 Entry point and layout

- [x] **Snow** (❄) button in the sidebar, `aria-pressed` while the view is open
- [x] Mounted in `App.tsx` above the map. On mobile, opening it collapses the sidebar sheet (as the other overlays do).
- [x] `Sidebar.test.tsx` for the new button
- [x] `npm test`, `npm run typecheck`, `npm run build`

**As built (2026-12-08):**
- The **Snow** button sits after **Draw** and before **About**. Like Time and Draw it isn't a tab: it opens the view and shows `aria-pressed` while it's open. The view itself covers the sidebar, so it is closed with ✕ or ESC rather than the button.
- `SeasonView` and `SnowpackNoteDialog` were already mounted in `App.tsx` in 25.7. On mobile, `viewOpen` joins the overlays that collapse the sidebar sheet, so the sheet is closed when the view closes. Covered in `App.test.tsx` as well as `Sidebar.test.tsx`.

### 25.10 Docs

- [x] SPEC.md: a "Snowpack Journal" feature section
- [x] DATA-MODEL.md: types, schema (migration 7), constants, the season-key exception to UUIDs, bundle v4
- [x] ARCHITECTURE.md: the `StorageProvider` methods, API routes, backup format v4, the snowpack store, the overlay in the panel/placement notes
- [x] AGENTS.md: a Key Conventions line (notes go through `parseSnowpackNote`, seasons from `seasonOf()`, phases through `useSeasonPhases()`, the store is in `loadLibrary`/`resetLibrary`, no external data stored in notes)
- [x] README feature list

**As built (2026-12-08):** ARCHITECTURE.md also gains a "Snowpack Journal" section (helpers, store, overlay and ESC layering, chart alignment, no external data) and a note under the global ESC handler. DATA-MODEL.md documents that a note's problems keep the order they were added, not `PROBLEM_TYPES` order. README's ZIP export line mentions the journal.

### 25.11 Browser QA (user)

- [ ] Add a minimal note and a full note on desktop and phone width
- [ ] Edit, delete, and several notes on one day
- [ ] The season view with a few weeks of dummy notes (`__couloir.createDummySnowpackNote`): chart, ribbon, phase bands, moving the spring date, past and current seasons
- [ ] Export backup includes the notes, and `cli.js restore` of it on a fresh data dir brings them back
- [ ] Signing out closes the view and clears the journal
