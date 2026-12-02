# Phase 15 — Folders and Per-Item Visibility

The map is getting crowded. Put routes, tracks, waypoints and photos into named
folders (one per area), and turn whole folders or single items on and off.

## Decisions (agreed with the user, 2026-12-01)

- **One level of folders.** No nesting. An item is in at most one folder
  (`folder_id`, null = "Unfiled"). Tags stay the many-to-many grouping.
  `parent_id` can be added later without breaking anything.
- **All four entity types** can be filed: routes, tracks, waypoints and photos.
- **Visibility is stored in the library (server)**, so every device shows the
  same map. Folders have `visible`; items have `hidden`.
- **The switches are independent.** An item is drawn only when all of these
  hold:
  `category switch on AND folder visible (Unfiled: always) AND !item.hidden AND passes tag filter`.
  Turning a folder off doesn't change its items' `hidden` flags, so turning it
  back on restores the items the user had hidden one by one.
- **Show all / Hide all inside a folder write to the items.** The user asked
  for this so a folder can be fully re-enabled in one go, or cleared and then
  a few items picked:
  - **Show all**: sets `hidden = false` on every item in the folder, and turns
    the folder on.
  - **Hide all**: sets `hidden = true` on every item in the folder and leaves
    the folder **on**, so switching single items back on shows them right away.
  - Both cover every item in the folder (all four types), whatever the tag
    filters and category switches say. They're one bulk request
    (`setHidden(type, ids, hidden)`, one call per type).
  - They're always in the folder's `⋯` menu. When a folder is *mixed* (some
    items hidden, some not) they also appear as two buttons at the top of the
    expanded folder. Unfiled gets the same two actions.
- Switching visibility (`setHidden`) **doesn't touch `updated_at`**. It's view
  state, so it shouldn't win backup merges or look like an edit. Changing a
  folder's `visible` goes through `saveFolder` and does bump the folder's
  `updated_at`.
- Deleting a folder **moves its items to Unfiled** (`ON DELETE SET NULL`). It
  never deletes them.
- New items are filed into the **"New items go to"** folder: a dropdown at the
  top of the Layers tab, saved in the browser (`couloir_import_folder`). This
  covers the GPX picker, drag and drop, Munter "Add to library", Add Waypoint
  and Add Photo, with no extra dialog. Each create form also shows the folder
  so it can be changed.
- Opening a hidden item from Search **makes it visible**: it unhides the item
  and turns its folder on, the same way Search already turns on a layer that's
  off.
- No new dependencies.

## Visibility model

```
layerVisibility[type]  (ui store, existing, not persisted)
folder.visible         (folders table)      ─┐
entity.hidden          (entity tables)       ├─ isShown(entity) = all true
tagFilters[type]       (ui store, existing) ─┘
```

`src/features/folders/visibility.ts` exports pure helpers, and every consumer
uses them:

- `isOnMap(entity, folderVisibleById, layerOn, tagFilter): boolean`
- `selectShown<T>(entities, folders, layerOn, tagFilter): T[]`, which replaces
  `filterByTags` in the four map layers and the Layers counts
- `folderSummary(folderId | null, all entities, ...) → { total, shown, hidden, mixed }`.
  `mixed` means at least one item has `hidden = true` and at least one has
  `hidden = false`.

## Layers tab layout

```
Layers
[Import GPX] [Add Waypoint] [Add Photo]
New items go to: [Island Lake ▾]

Routes 42 ⏷ ●  Tracks 18 ⏷ ●  Waypoints 30 ⏷ ●  Photos 55 ⏷ ●

Folders                         [Show all folders] [+ New folder]
▾ Island Lake            7 of 9   👁  ⋯
    [Show all] [Hide all]                ← only while mixed
    ╌╌ Bear Bowl skin             👁
    ╌╌ Papa Bear couloir          👁̸
    ·· 2026-02-14 tour            👁
    ◆  Upper gate                 👁
    ●  Bear Bowl from ridge       👁
▸ Lizard Range north    12 of 12  👁  ⋯
▸ Unfiled               23 of 23      ⋯   ← no folder switch
```

Folder `⋯` menu: Rename, Zoom to folder, Show only this folder, Show all, Hide
all, Delete.

Items whose category switch is off, or that fail the tag filter, are still
listed but dimmed (with a `title` saying why), so the tree stays a complete
index of the folder.

## Tasks

- [x] 15.1 Types and migration 5
- [x] 15.2 SqlStorageProvider and the contract suite
- [x] 15.3 InMemory provider, HTTP provider and server routes
- [x] 15.4 Backup bundle v3
- [x] 15.5 Folders store, visibility selectors, map layers
- [x] 15.6 Library tree in the Layers tab
- [x] 15.7 Filing items: forms, "New items go to", import paths
- [x] 15.8 Search shows folders and reveals hidden items
- [x] 15.9 Docs
- [x] 15.10 Browser QA (user)

---

### 15.1 Types and migration 5

- [x] Add `Folder` to `src/types/index.ts`:
      `{ id, user_id, name, visible: boolean, sort_order: number, created_at, updated_at }`.
- [x] Add `folder_id: string | null` and `hidden: boolean` to `Route`, `Track`,
      `Waypoint` and `Photo`. Add `folder_id` to `PhotoMetadataPatch`. (`hidden`
      isn't in the patch; it goes through `setHidden`.)
- ~~Add `folders?` to `ExportBundle` and bump `BUNDLE_VERSION` to 3.~~ Moved to
  15.4, so the bundle version changes in the same task that starts exporting
  folders.
- [x] `src/storage/migrations/5.sql`:
      ```sql
      CREATE TABLE folders (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL,
        visible INTEGER NOT NULL DEFAULT 1, sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      );
      ALTER TABLE routes    ADD COLUMN folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL;
      ALTER TABLE routes    ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
      -- same two columns on tracks, waypoints, photos
      CREATE INDEX idx_routes_folder ON routes(folder_id);  -- and the other three
      ```
      Register the migration in `migrations/index.ts` and bump `SCHEMA_VERSION`
      to 5.
- [x] Fix every place that builds entities: dev console dummies
      (`src/dev/devConsole.ts`), GPX import patches, photo and waypoint create,
      and the test fixtures. `tsc` will list them. Default `folder_id: null` and
      `hidden: false` for now; 15.7 wires the real folder.
- [x] `convertLine.ts` keeps `folder_id` and `hidden` when converting route ↔
      track. Add a test.
- [x] Migration test: an existing v4 database migrates, its rows read back
      `folder_id = null` and `hidden = false`, and `schema.test.ts` passes.
- [x] Done early (the new required fields made them necessary): the SQL row
      mappers read and write `folder_id` / `hidden`. The INSERT statements are
      now shared constants (`INSERT_*_SQL`) used by both the save methods and
      `importAll`. `updatePhotoMetadata` writes `folder_id`. Both providers
      import pre-folder bundles as Unfiled and visible. Contract tests: new
      items read back Unfiled/visible, `hidden` round-trips on all four types,
      photo metadata edits keep `hidden`, a pre-folder bundle imports
      Unfiled/visible. A server test upgrades a hand-built v4 database.
- [x] `npm run typecheck` and `npm test` pass (979 tests).

### 15.2 SqlStorageProvider and the contract suite

- [x] Add `folder_id` and `hidden` to the column lists and `*ToRow` / `rowTo*`
      mappers of all four tables. `INSERT OR REPLACE` writes every column, so a
      save that left them out would reset them. *(Done in 15.1.)*
- [x] Add these to `StorageProvider` (`src/storage/interface.ts`):
      ```ts
      getFolders(): Promise<Folder[]>            // ORDER BY sort_order, name
      saveFolder(folder: Folder): Promise<void>  // insert or replace
      /** Deletes the folder; its items become Unfiled. */
      deleteFolder(id: string): Promise<void>
      /** Sets `hidden` on the given items without touching updated_at. Unknown ids are ignored. */
      setHidden(entityType: EntityType, ids: string[], hidden: boolean): Promise<void>
      ```
- [x] `deleteFolder`: `UPDATE <each table> SET folder_id = NULL WHERE folder_id = ?`
      and then `DELETE FROM folders`, in one `tx`. This doesn't rely only on
      the FK action, so the in-memory provider can do the same.
- [x] `setHidden`: a single `UPDATE <table> SET hidden = ? WHERE id IN (...)`,
      chunked at 500 ids (see the parameter-cap note in `tagsByEntity`). The
      table is chosen from a fixed `EntityType → table` map, never
      interpolated from input.
- [x] Add these to the contract suite (`src/storage/contract.ts`):
  - [x] folders round-trip, and the list comes back in `sort_order` order
  - [x] saving an entity with a real `folder_id` round-trips it, and a photo
        moves between folders through `updatePhotoMetadata`
  - [x] more ids than one 500-id chunk
  - [x] `deleteFolder` makes its items Unfiled and leaves other folders' items alone
  - [x] `setHidden` changes only the listed ids, keeps `updated_at`, and ignores unknown ids
  - [x] `setHidden` with an empty list does nothing
- [x] Tests pass for `SqlStorageProvider`.

### 15.3 InMemory provider, HTTP provider and server routes

Done together with 15.2: the contract suite runs against all three providers,
so neither task could pass alone.

- [x] `InMemoryStorageProvider` (`src/storage/memory.ts`): folders map,
      `deleteFolder` sets items Unfiled, `setHidden`. It passes the contract.
- [x] `server/app.ts`:
  - `GET /api/folders`, `PUT /api/folders/:id`, `DELETE /api/folders/:id`
  - `PUT /api/hidden/:type` with body `{ ids: string[], hidden: boolean }`.
    Validate `:type` against `EntityType`, every id with the existing id
    validator, and `hidden` as a boolean; return 400 otherwise.
- [x] `HttpStorageProvider` (`src/storage/http.ts`): the four methods. It passes
      the contract through the HTTP round-trip test.
- [x] Server tests for the 400 cases (`// @vitest-environment node`).

### 15.4 Backup bundle v3

- [x] Add `folders?: Folder[]` to `ExportBundle` (absent from v1/v2 bundles) and
      bump `BUNDLE_VERSION` to 3.
- [x] `exportAll` includes `folders`.
- [x] `importAll`:
  - [x] Folders are merged first, by `updated_at` like other entities, so items
        that reference them don't break the FK.
  - [x] An item whose `folder_id` names a folder in neither the bundle nor the
        database is imported as Unfiled.
  - [x] v1/v2 bundles (no `folders`, items without `folder_id` / `hidden`)
        import as Unfiled and visible. *(Done in 15.1.)*
- [x] `readBackup.ts` accepts bundle versions ≤ 3. Add `backup.test.ts` cases
      for v2 → Unfiled and a v3 round-trip.
- [x] Contract tests for the merge rules above.
- [x] Not in the original plan: the ZIP writer (`writeBackup.ts`) builds its
      own bundle rather than calling `exportAll`, so it needed `folders` as
      well (caught by the ZIP round-trip test). The restore summary counts
      folders.

### 15.5 Folders store, visibility selectors, map layers

- [x] `src/store/folders.ts` (Zustand): `folders`, `load`, `create(name)`
      (`sort_order` = max + 1), `rename`, `setVisible(id, visible)`,
      `showOnly(id)` (one save per folder whose flag changes), `showAllFolders`,
      `remove(id)` (also sets `folder_id = null` in the four entity stores, not
      a reload), `reorder` (kept simple: move up/down). Write tests.
- [x] Add `setHidden(ids, hidden)` to each entity store. It calls storage first
      and then patches the items in memory, without changing `updated_at`.
      On failure it rejects and leaves state alone, like the stores' `update`;
      the UI catches it and shows the error.
- [x] `src/features/folders/folderActions.ts`: `showAllInFolder(folderId | null)`
      and `hideAllInFolder(folderId | null)`. They collect the folder's ids from
      all four stores and call each store's `setHidden`. Show all also turns the
      folder on; Hide all leaves the folder's switch as it is. Tests cover
      mixed folders, Unfiled, and empty types (no request sent).
- [x] `src/features/folders/visibility.ts` with `selectShown`, `isSwitchedOn`,
      `offMapReason` (the per-item check for the tree, replacing `isOnMap`),
      `folderSummary`, `hiddenFolderIds` / `useHiddenFolderIds`, and unit
      tests. The category switch stays the layers' own layout visibility, so
      `selectShown` covers folder, item and tags only.
- [x] Load folders at startup alongside the other stores (wherever
      `useRoutesStore.load` is called today).
- [x] Switch `RoutesLayer`, `TracksLayer`, `WaypointsLayer` and `PhotosLayer`
      from `filterByTags` to `selectShown`: in the `useMemo` and in
      `install()`'s initial read. Layer tests check that a hidden item and an
      item in a folder that's off are not in the source data.
- [x] Layers-tab category counts use `selectShown`, showing "shown of total"
      whenever anything is hidden, not only while a tag filter is active.

### 15.6 Library tree in the Layers tab

- [x] Make the four category rows compact (`LayerPanel.tsx`): same switches,
      same `TagFilterMenu`, smaller. Keep the existing `data-row` and
      `data-count` test hooks.
- [x] `src/panels/LayerPanel/FolderTree.tsx` + `FolderRow.tsx` + `ItemRow.tsx`
      (CSS Modules, colours from theme variables):
  - [x] Folders in `sort_order`, then Unfiled last (only when it has items).
  - [x] Folder row: chevron, name, `shown of total`, eye switch
        (`role="switch"`, `aria-label="Show <name> on map"`; none for Unfiled),
        and the `⋯` menu.
  - [x] Expanded folder: the Show all / Hide all buttons while
        `folderSummary().mixed`, then items grouped Routes → Tracks →
        Waypoints → Photos, sorted by name within each group.
  - [x] Item row: type marker in the item's colour (dashed for a route, dotted
        for a track, the waypoint's icon, a dot for a photo), name, eye switch.
        Clicking the name flies to the item and opens it (reuse
        `flyToEntity` / `openEntity`, as `SearchPanel` does). Items the
        category switch or tag filter keeps off the map are dimmed, with a
        `title` saying why.
  - [x] `⋯` menu: Rename (inline edit), Zoom to folder (fit bounds of all its
        items' coordinates), Show only this folder, Show all, Hide all,
        Delete (confirm: "Items move to Unfiled").
  - [x] Header: "+ New folder" (inline name input, Enter saves, Esc cancels)
        and "Show all folders".
  - [x] Expanded/collapsed state per folder, saved in the browser
        (`couloir_folders_expanded`, a JSON id list in try/catch, like the other
        UI keys in `ui.ts`).
- [x] Empty states: no folders ("Create a folder to group routes by area"), and
      the existing per-category hints.
- [x] Layout works at mobile width inside the sidebar sheet.
- [x] Tests: switching a folder; switching an item; Show all and Hide all
      update the items' `hidden` and Show all turns the folder on; the mixed
      buttons appear and disappear; Show only; Delete moves items to Unfiled;
      clicking a name opens the entity.
- [x] As built: the menu also has Move up / Move down (the store's `move`).
      New UI icons `chevron_right`, `create_new_folder`, `more_horiz`,
      `visibility_off` (plus `visibility` in `UI_ICONS`), fetched with the
      script. Fly-and-open moved from `SearchPanel` into
      `src/map/entityTarget.ts` (`flyToAndOpen`), shared with the tree. Errors
      from any tree action show as an alert above the tree.

### 15.7 Filing items: forms, "New items go to", import paths

- [x] Add `importFolderId: string | null` to the UI store, persisted as
      `couloir_import_folder`. Fall back to null if the folder is deleted (the
      folders store clears it in `remove`).
- [x] "New items go to" dropdown under the Layers action buttons, listing
      Unfiled plus the folders.
- [x] `src/components/FolderSelect/FolderSelect.tsx`: a select of Unfiled plus
      the folders, plus "New folder…", which asks for a name inline, creates
      the folder, and selects it.
- [x] Add a Folder field to the edit forms in `RouteDetail`, `TrackDetail`,
      `WaypointDetail` and `PhotoDetail`/`PhotoFields`, and to `WaypointCreate`
      and `PhotoCreate` (default `importFolderId`). The view mode shows the
      folder name.
- [x] GPX import (`gpxImport.ts` deps / `ImportButton`, `dropRouting.ts`) and
      Munter "Add to library" set `folder_id = importFolderId` and
      `hidden = false` on new items. **Replace** on a duplicate keeps the
      existing item's folder and `hidden`; **New copy** uses `importFolderId`.
- [x] Tests: each import path files into the selected folder; Replace keeps the
      folder; editing the folder in each detail form saves it.
- [x] As built: the stale-id guard is `resolveImportFolderId()` in
      `store/folders.ts`; every create path reads the folder through it. All
      GPX paths (picker, drop, Munter) share `runImport`, which passes
      `folderId` to `importGpxFiles`. The Folder section in the detail panels
      is `FolderView` / `FolderEdit` (`DetailPanel/FolderField.tsx`).

### 15.8 Search shows folders and reveals hidden items

- [x] Search results show the folder name (subtle text) next to the item.
- [x] `SearchPanel.open`: if the hit is hidden, call that store's
      `setHidden([id], false)`; if its folder is off, `setVisible(folderId, true)`.
      Keep the existing category-switch behaviour.
- [x] Tests for both reveal cases.
- [x] As built: `revealItem(type, id)` in `folderActions.ts`; search hits
      carry `folder_id`.

### 15.9 Docs

- [x] `DATA-MODEL.md`: `Folder`, new entity fields, migration 5 SQL, bundle v3.
- [x] `ARCHITECTURE.md`: interface additions, `/api/folders` and
      `/api/hidden/:type`, the visibility model and `selectShown`, the folders
      store.
- [x] `SPEC.md`: Folders section under Layer System, and the visibility rules.
- [x] `AGENTS.md`: under Key Conventions, a line saying map layers and counts
      must use `selectShown` (never `filterByTags` alone), and that `setHidden`
      doesn't bump `updated_at`.
- [x] `README.md` if it lists features.
- [x] `TASKS.md` progress ticks.

### 15.10 Browser QA (user)

- [x] Run migration 5 against a copy of the real library: everything Unfiled
      and visible.
- [x] Create folders, file items through each path (edit form, "New items go
      to" with the GPX picker, drag and drop, Add Waypoint, Add Photo).
- [x] Turn folders and items on and off; turn a folder back on and check that
      items hidden one by one stay hidden.
- [x] Hide all, then switch a couple of items on; Show all; the mixed buttons
      appear and disappear.
- [x] Show only, Zoom to folder, Rename, Delete → Unfiled.
- [x] A second browser/device shows the same visibility after a reload.
- [x] ZIP export → import round-trip keeps folders; an older v2 backup still
      imports.
- [x] Mobile width; no console errors.
