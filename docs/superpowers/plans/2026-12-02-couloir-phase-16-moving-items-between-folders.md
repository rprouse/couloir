# Phase 16 — Moving Items Between Folders

Filing an item today takes too many clicks: open it, Edit, pick the folder,
Save. The user asked (2026-12-02) for drag and drop between folders in the
Layers tab; failing that, move buttons on the tree rows; failing that, a move
button in the detail panels.

## Decisions

- **All three, because each covers a case the others miss.**
  - **Drag and drop** in the Layers tree (desktop): drag an item row onto any
    folder, or onto Unfiled. Native HTML5 drag and drop, no new dependency.
  - **A Move button on every item row**, which opens a short menu: the other
    folders, Unfiled, and "New folder…". Native drag and drop doesn't work
    with touch on phones, and it isn't reachable from the keyboard; this is
    the path for both.
  - **The detail panel's Folder field changes the folder straight away** in
    view mode (a picker that saves on change), so no Edit → Save round trip.
    Edit mode keeps its picker, saved with the rest of the form.
- **One shared action**, `moveToFolder(type, id, folderId)` in
  `src/features/folders/folderActions.ts`, used by all three. It goes through
  each store's `update` (photos: `updatePhotoMetadata`), so filing is an edit:
  it bumps `updated_at`, the same as the Edit form already does.
- Moving to the item's current folder does nothing (no write).
- Moving doesn't change the item's own switch. Moved into a folder that is
  off, the item leaves the map; that is what the folder switch means.
- While an item is being dragged, Unfiled shows as a drop target even when it
  has no items, and the folder under the pointer is highlighted. Collapsed
  folders accept drops on their header row; they don't expand.
- The tree keeps the dragged item in React state (not only in
  `dataTransfer`), so the drop handler doesn't depend on what the browser lets
  a drop read. `dataTransfer.setData` is still called, because Firefox won't
  start a drag without it.
- One item at a time. Multi-select is a possible follow-up.
- No schema, storage or API changes. No new dependencies. One new UI icon,
  `drive_file_move`, for the row button.

## Tasks

- [ ] 16.1 `moveToFolder` and the Move menu on tree rows
- [ ] 16.2 Drag and drop between folders
- [ ] 16.3 Folder picker that saves in the detail panels' view mode
- [ ] 16.4 Docs
- [ ] 16.5 Browser QA (user)

---

### 16.1 `moveToFolder` and the Move menu on tree rows

- [ ] `moveToFolder(type, id, folderId)` in `folderActions.ts`: finds the
      item, returns without writing when it's already there, else calls the
      type's store `update(id, { folder_id })`.
- [ ] Tests (`folderActions.test.ts`): each type moves and persists; Unfiled
      (null) works; same folder → no write.
- [ ] Add `drive_file_move` to `UI_ICONS` and `NAMES`; run
      `node scripts/fetch-material-symbols.mjs`.
- [ ] `ItemRow`: a Move button (`aria-label="Move <name>"`) between the name
      and the eye, opening a `<details>` popover like the folder `⋯` menu:
      "Move to" heading, the other folders, Unfiled (when filed), and
      "New folder…", which asks for a name inline (`FolderNameInput`),
      creates the folder and moves the item into it.
- [ ] `FolderTree` passes `moveItem(item, folderId)` through
      `FolderGroupActions`, run through `run()` so failures show above the
      tree.
- [ ] The empty-folder hint changes to "Empty. Drag items here, or use their
      Move button."
- [ ] Tests (`FolderTree.test.tsx`): Move menu lists the right targets; moving
      updates the store and storage; New folder… creates and moves; a failed
      move shows the error.

### 16.2 Drag and drop between folders

- [ ] `ItemRow` is `draggable`; `onDragStart` sets the dragged item (via a
      callback) and `dataTransfer` (`effectAllowed = 'move'`, `text/plain` =
      name); `onDragEnd` clears it.
- [ ] `FolderGroup` `<li>` is a drop target while something is dragged:
      `dragover` → `preventDefault`, `dropEffect = 'move'`, highlight unless it
      is the item's own folder; `dragleave` clears the highlight only when the
      pointer leaves the group (`relatedTarget` outside it); `drop` →
      `moveItem`.
- [ ] `FolderTree` holds `dragging: LibraryItem | null` and renders Unfiled
      while dragging even when it is empty.
- [ ] CSS: `.dropTarget` outline in the accent colour; `cursor: grab` on rows.
- [ ] Tests: drag a route from Unfiled onto a folder → filed; drag back onto
      Unfiled; dropping on its own folder writes nothing; Unfiled appears only
      while dragging when it's empty.

### 16.3 Folder picker that saves in view mode

- [ ] `FolderView` becomes a `FolderSelect` that calls a `onMove(folderId)`
      prop; each detail panel passes
      `(f) => moveToFolder(type, entity.id, f)` and shows a failure inline.
- [ ] Tests (`RouteDetail.test.tsx`, plus one other type): changing the
      picker in view mode files the item without entering Edit.

### 16.4 Docs

- [ ] SPEC.md (Folders), ARCHITECTURE.md ("Folders and map visibility"),
      README if it describes filing, TASKS.md.

### 16.5 Browser QA (user)

- [ ] Drag between folders and to/from Unfiled on desktop; highlight looks
      right; collapsed folders accept drops.
- [ ] Move menu on a phone-width window, including New folder….
- [ ] Changing the folder from a detail panel without Edit.
- [ ] No console errors.
