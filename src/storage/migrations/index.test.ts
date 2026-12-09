import { MIGRATIONS, SCHEMA_VERSION } from './index'

describe('MIGRATIONS', () => {
  it('is contiguous from 1 and ends at SCHEMA_VERSION', () => {
    expect(MIGRATIONS.map((m) => m.version)).toEqual(
      Array.from({ length: SCHEMA_VERSION }, (_, i) => i + 1),
    )
  })

  it('migration 2 moves camera_* into lat/lng/elevation_m and drops the columns', () => {
    const sql = MIGRATIONS.find((m) => m.version === 2)?.sql ?? ''
    expect(sql).toMatch(/SET\s+lat\s*=\s*camera_lat/i)
    for (const col of ['camera_lat', 'camera_lng', 'camera_elevation_m']) {
      expect(sql).toMatch(new RegExp(`DROP COLUMN ${col}\\b`, 'i'))
    }
  })

  it('migration 3 adds the nullable waypoint icon column', () => {
    const sql = MIGRATIONS.find((m) => m.version === 3)?.sql ?? ''
    expect(sql).toMatch(/ALTER TABLE waypoints ADD COLUMN icon TEXT\s*;/i)
  })

  it('migration 5 creates folders and adds folder_id + hidden to every entity table', () => {
    const sql = MIGRATIONS.find((m) => m.version === 5)?.sql ?? ''
    expect(sql).toMatch(/CREATE TABLE folders\s*\(/i)
    for (const table of ['routes', 'tracks', 'waypoints', 'photos']) {
      expect(sql).toMatch(new RegExp(
        `ALTER TABLE ${table}\\s+ADD COLUMN folder_id TEXT REFERENCES folders\\(id\\) ON DELETE SET NULL;`, 'i',
      ))
      expect(sql).toMatch(new RegExp(`ALTER TABLE ${table}\\s+ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;`, 'i'))
    }
  })

  it('migration 4 creates the ates_areas table', () => {
    const sql = MIGRATIONS.find((m) => m.version === 4)?.sql ?? ''
    expect(sql).toMatch(/CREATE TABLE ates_areas\s*\(/i)
    for (const col of ['id', 'name', 'source_filename', 'geojson', 'imported_at', 'updated_at']) {
      expect(sql).toMatch(new RegExp(`\\b${col}\\s+TEXT`, 'i'))
    }
  })

  it('migration 6 adds the nullable route control_indices column', () => {
    const sql = MIGRATIONS.find((m) => m.version === 6)?.sql ?? ''
    expect(sql).toMatch(/ALTER TABLE routes ADD COLUMN control_indices TEXT\s*;/i)
  })

  it('migration 7 creates the snowpack tables, indexed by user and date', () => {
    const sql = MIGRATIONS.find((m) => m.version === 7)?.sql ?? ''
    expect(sql).toMatch(/CREATE TABLE snowpack_notes/i)
    expect(sql).toMatch(/CREATE TABLE snowpack_seasons/i)
    expect(sql).toMatch(/ON snowpack_notes\(user_id, date\)/i)
    expect(sql).toMatch(/PRIMARY KEY \(user_id, season\)/i)
  })

  it('migration 8 adds the route kind column, defaulting to other', () => {
    const sql = MIGRATIONS.find((m) => m.version === 8)?.sql ?? ''
    expect(sql).toMatch(/ALTER TABLE routes ADD COLUMN kind TEXT NOT NULL DEFAULT 'other'\s*;/i)
  })
})
