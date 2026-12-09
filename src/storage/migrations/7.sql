-- Migration 7: the snowpack journal (Phase 25).
-- Dated notes on the snowpack in the home area. The single values have their
-- own columns; problems and red_flags are JSON arrays, read whole with their
-- note. Several notes may share a date. Bodies are checked by
-- parseSnowpackNote() before they reach the database.
CREATE TABLE snowpack_notes (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL,
  date           TEXT NOT NULL,                -- local date 'YYYY-MM-DD'
  notes          TEXT NOT NULL,
  new_snow_cm    REAL,
  temp_low_c     REAL,
  temp_high_c    REAL,
  wind_speed     TEXT,                         -- calm | light | moderate | strong
  wind_direction TEXT,                         -- N | NE | ... | NW
  problems       TEXT NOT NULL DEFAULT '[]',   -- JSON SnowpackProblem[]
  red_flags      TEXT NOT NULL DEFAULT '[]',   -- JSON RedFlag[]
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);

-- user_id first: once libraries are per user, each lists its notes by date.
CREATE INDEX idx_snowpack_notes_user_date ON snowpack_notes(user_id, date);

-- Each season's fall/winter/spring split, stored only when the user changes
-- the defaults (winter Dec 15, spring Mar 21). Keyed by season name, not a
-- UUID: there is one row per user and season.
CREATE TABLE snowpack_seasons (
  season         TEXT NOT NULL,                -- '2026-27'
  user_id        TEXT NOT NULL,
  winter_starts  TEXT NOT NULL,                -- 'YYYY-MM-DD'
  spring_starts  TEXT NOT NULL,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL,
  PRIMARY KEY (user_id, season)
);
