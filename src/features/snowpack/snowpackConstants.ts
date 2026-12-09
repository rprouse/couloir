// Phase 25: the fixed choices offered in a snowpack note, in display order.
import type { CompassPoint, RedFlag, SnowpackProblemType, WindSpeed } from '../../types'

export const PROBLEM_TYPES: readonly { id: SnowpackProblemType; label: string; short: string }[] = [
  { id: 'storm_slab', label: 'Storm slab', short: 'Storm' },
  { id: 'wind_slab', label: 'Wind slab', short: 'Wind' },
  { id: 'persistent_slab', label: 'Persistent slab', short: 'Persistent' },
  { id: 'deep_persistent_slab', label: 'Deep persistent slab', short: 'Deep persistent' },
  { id: 'loose_dry', label: 'Loose dry', short: 'Loose dry' },
  { id: 'loose_wet', label: 'Loose wet', short: 'Loose wet' },
  { id: 'wet_slab', label: 'Wet slab', short: 'Wet slab' },
  { id: 'cornice', label: 'Cornices', short: 'Cornices' },
]

export const WIND_SPEEDS: readonly { id: WindSpeed; label: string }[] = [
  { id: 'calm', label: 'Calm' },
  { id: 'light', label: 'Light' },
  { id: 'moderate', label: 'Moderate' },
  { id: 'strong', label: 'Strong' },
]

// Clockwise from north.
export const COMPASS_POINTS: readonly CompassPoint[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']

// `short` is the wording in a note's one-line summary.
export const RED_FLAGS: readonly { id: RedFlag; label: string; short: string }[] = [
  { id: 'whumpfing', label: 'Whumpfing', short: 'whumpfing' },
  { id: 'cracking', label: 'Shooting cracks', short: 'cracking' },
  { id: 'recent_avalanches', label: 'Recent avalanches', short: 'avalanches' },
]

// Value limits checked by parseSnowpackNote().
export const NEW_SNOW_MAX_CM = 300
export const TEMP_MIN_C = -60
export const TEMP_MAX_C = 40
export const NOTES_MAX_LENGTH = 20_000

// A problem span on the season's ribbon breaks after a gap longer than this.
export const PROBLEM_SPAN_GAP_DAYS = 7
