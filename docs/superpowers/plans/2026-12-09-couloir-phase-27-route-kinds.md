# Phase 27 — Route Kinds, Direction Arrows and Run Names

**Goal:** Tell the parts of a day apart on the map. Every route has a kind: **Access** (the approach), **Run** (a descent), **Tour** (a line that goes up and down) or **Other** (the default, and every existing route). Each kind has its own default colour, runs are drawn solid, routes and tracks carry arrows showing which way they go, and runs show their name along the line.

## Decisions

1. **A `kind` column, not tags.** `RouteKind = 'access' | 'run' | 'tour' | 'other'`, migration 8: `ALTER TABLE routes ADD COLUMN kind TEXT NOT NULL DEFAULT 'other'`. Tags stay free text for the user; the map never styles by tag.
2. **Never invalid.** `validRouteKind()` turns anything that isn't a kind into `'other'`. The SQL provider applies it on write and read, the in-memory provider on write, so a bad PUT body, a backup from before Phase 27 (no `kind` key) or a typo reads back as `'other'`. `BUNDLE_VERSION` stays 4: an older Couloir restoring a newer backup just drops the key.
3. **Kind colours** (`ROUTE_KIND_COLORS`, `src/types/index.ts`):
   - Other `#2A7BE0` (sky blue, the current route default, so existing routes don't change)
   - Access `#22D3EE` (cyan)
   - Run `#EC4899` (pink; red is taken by ATES avalanche paths, yellow by ATES access routes)
   - Tour `#A78BFA` (violet)
   `DEFAULTS.route.color` stays the Other colour.
4. **Choosing a kind recolours the route**, as the route/track switch does: in the edit form (and the save form of a drawn route), picking a kind sets the colour field to that kind's colour. The colour can still be changed afterwards, and a route keeps its stored colour; only a change of kind resets it. Converting a route to a track drops the kind; a track converted to a route is Other.
5. **Line style.** Runs are solid and slightly wider; Access, Tour and Other keep the dashed route line. Two line layers filtered on `kind` (`routes-line` and `routes-run-line`), since a data-driven `line-dasharray` isn't needed for one exception.
6. **Direction arrows** on every route and track, from zoom 13: a symbol layer per source, `symbol-placement: 'line'`, an arrowhead image registered as SDF so `icon-color` tints it with the line's colour (white halo). Arrows point the way the coordinates run. They hide with their layer's switch.
7. **Reverse direction** on a route (view-mode action, confirm-free and undoable by pressing it again): reverses the coordinates, swaps gain and loss, remaps `control_indices` (`i → n−1−i`, re-sorted) and keeps the id. `reverseRoute()` in `src/features/convert/reverseLine.ts`. Tracks aren't reversible: a recording's order is the order it was skied.
8. **Run names on the map**, from zoom 13: a symbol layer filtered to `kind == 'run'`, `text-field` the name, `symbol-placement: 'line'`, white text with a dark halo, letting MapLibre drop labels that collide. Text needs the basemap's glyphs; every MapTiler style has them, and the layer is skipped if a style has no `glyphs` URL. Font: `Noto Sans Bold` (served by MapTiler's font endpoint for all styles).
9. **No other kind filters yet.** The Layers panel and tag filters are unchanged; a kind filter can come later.

## Tasks

### 27.1 Type, migration and storage
- [x] `RouteKind`, `ROUTE_KINDS`, `ROUTE_KIND_LABELS`, `ROUTE_KIND_COLORS`, `validRouteKind()`; `kind` on `Route`.
- [x] Migration `8.sql`, `SCHEMA_VERSION = 8`.
- [x] `SqlStorageProvider`: `kind` in `INSERT_ROUTE_SQL`, `routeToRow`, `rowToRoute`. `InMemoryStorageProvider` normalises it.
- [x] Contract: round-trips each kind, reads a bad kind as `'other'`, imports an older bundle's route as `'other'`.
- [x] Every place that builds a `Route` (GPX import, drawn routes, track → route, dev console, test builders).

### 27.2 Kind in the panel
- [x] `RouteAttributeFields` gets a Kind select; choosing one sets the colour to the kind's colour.
- [x] Route view shows the kind; route edit and the drawn-route save form save it.

### 27.3 Kind on the map
- [x] `kind` in the routes source; runs solid and wider (`routes-run-line`), others dashed.

### 27.4 Direction arrows and reverse
- [x] SDF arrow image; arrow layers on routes and tracks from zoom 13.
- [ ] `reverseRoute()` with tests; **Reverse direction** button in the route view.

### 27.5 Run names
- [x] Label layer for runs, skipped without glyphs.

### 27.6 Docs
- [ ] DATA-MODEL.md (type, column, migration 8, colours), ARCHITECTURE.md (layers), SPEC.md, AGENTS.md convention bullet, TASKS.md.

### 27.7 Browser QA (user)
- [ ] Existing routes read as Other and look unchanged.
- [ ] Picking a kind recolours the route; runs are solid.
- [ ] Arrows from zoom 13 on routes and tracks, tinted to the line, pointing the right way; Reverse direction flips them.
- [ ] Run names follow the line on each basemap (satellite, hybrid, outdoor, winter).
- [ ] Backup and restore keep the kind.
