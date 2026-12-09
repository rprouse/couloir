// Synthetic snowpack notes for tests.
import type { SnowpackNote, SnowpackSeason } from '../../types'

let counter = 0

/** A minimal valid note on `date`; override any field. */
export function makeNote(overrides: Partial<SnowpackNote> = {}): SnowpackNote {
  counter += 1
  const date = overrides.date ?? '2026-12-08'
  return {
    id: `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`,
    user_id: 'local',
    date,
    notes: 'Settling storm snow.',
    new_snow_cm: null,
    temp_low_c: null,
    temp_high_c: null,
    wind_speed: null,
    wind_direction: null,
    problems: [],
    red_flags: [],
    created_at: `${date}T16:00:00.000Z`,
    updated_at: `${date}T16:00:00.000Z`,
    ...overrides,
  }
}

/** A season with changed phase dates. */
export function makeSeason(overrides: Partial<SnowpackSeason> = {}): SnowpackSeason {
  return {
    season: '2026-27',
    user_id: 'local',
    winter_starts: '2026-12-01',
    spring_starts: '2027-04-01',
    created_at: '2026-12-08T16:00:00.000Z',
    updated_at: '2026-12-08T16:00:00.000Z',
    ...overrides,
  }
}
