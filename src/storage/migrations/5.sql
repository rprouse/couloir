-- Migration 5: folders and per-item map visibility (Phase 15).
-- A folder groups routes, tracks, waypoints and photos (usually one area).
-- One level, no nesting; each item is in at most one folder, NULL = Unfiled.
-- Deleting a folder leaves its items Unfiled (deleteFolder also clears
-- folder_id explicitly, so it doesn't depend on foreign_keys being on).
-- `hidden` is the item's own map switch; it is view state and is changed
-- without touching updated_at.
CREATE TABLE folders (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL,
  name        TEXT NOT NULL,
  visible     INTEGER NOT NULL DEFAULT 1,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

ALTER TABLE routes    ADD COLUMN folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL;
ALTER TABLE routes    ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
ALTER TABLE tracks    ADD COLUMN folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL;
ALTER TABLE tracks    ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
ALTER TABLE waypoints ADD COLUMN folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL;
ALTER TABLE waypoints ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
ALTER TABLE photos    ADD COLUMN folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL;
ALTER TABLE photos    ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;

CREATE INDEX idx_routes_folder    ON routes(folder_id);
CREATE INDEX idx_tracks_folder    ON tracks(folder_id);
CREATE INDEX idx_waypoints_folder ON waypoints(folder_id);
CREATE INDEX idx_photos_folder    ON photos(folder_id);
