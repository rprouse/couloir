-- Migration 6: route control points (Phase 17).
-- A route drawn or edited in Couloir remembers which of its coordinates are
-- the points the user placed, as a JSON array of indices into geojson
-- (ascending, first 0, last the final coordinate). NULL = none recorded:
-- every imported route, which gets control points when its line is edited.
ALTER TABLE routes ADD COLUMN control_indices TEXT;
