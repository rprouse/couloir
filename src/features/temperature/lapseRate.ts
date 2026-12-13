// Temperature at other elevations from one reading, by a constant lapse rate:
// the air cools by `rate` °C for every 1000 m climbed. Real air often doesn't
// (inversions in valleys on clear winter nights), so the result is a guide.

export const LAPSE_RATES = ['standard', 'dry', 'moist'] as const
export type LapseRate = (typeof LAPSE_RATES)[number]

/** °C lost per 1000 m of climb. */
export const LAPSE_RATE_C_PER_KM: Record<LapseRate, number> = {
  standard: 6.5,
  dry: 9.8,
  moist: 5,
}

export const LAPSE_RATE_LABELS: Record<LapseRate, string> = {
  standard: 'Standard atmosphere (6.5 °C/km)',
  dry: 'Dry, clear air (9.8 °C/km)',
  moist: 'Moist air, in cloud (5 °C/km)',
}

export const DEFAULT_LAPSE_RATE: LapseRate = 'standard'

export const STEP_M = 100
export const BELOW_M = 1000
export const ABOVE_M = 2000

export interface TemperatureRow {
  elevationM: number
  tempC: number
  /** The row the reading was taken at. */
  reference: boolean
}

export function temperatureAt(tempC: number, altitudeM: number, rateCPerKm: number, elevationM: number): number {
  return tempC - ((elevationM - altitudeM) * rateCPerKm) / 1000
}

/**
 * Rows every 100 m from 1000 m below the reading to 2000 m above it, highest
 * first, aligned on the reading's altitude. Rows below sea level are left out.
 */
export function temperatureProfile(tempC: number, altitudeM: number, rateCPerKm: number): TemperatureRow[] {
  const rows: TemperatureRow[] = []
  for (let offset = ABOVE_M; offset >= -BELOW_M; offset -= STEP_M) {
    const elevationM = altitudeM + offset
    if (elevationM < 0) continue
    rows.push({ elevationM, tempC: temperatureAt(tempC, altitudeM, rateCPerKm, elevationM), reference: offset === 0 })
  }
  return rows
}

/** Where the profile crosses 0 °C, or null when the lapse rate can't reach it. */
export function freezingLevelM(tempC: number, altitudeM: number, rateCPerKm: number): number | null {
  if (!(rateCPerKm > 0)) return null
  const level = altitudeM + (tempC * 1000) / rateCPerKm
  return level < 0 ? null : level
}

export interface ElevationRange {
  lowM: number
  highM: number
}

/** The lowest and highest elevation along a line, from its Z values, or null without any. */
export function elevationRange(coordinates: readonly (readonly number[])[]): ElevationRange | null {
  let lowM = Infinity
  let highM = -Infinity
  for (const c of coordinates) {
    const z = c[2]
    if (typeof z !== 'number' || !Number.isFinite(z)) continue
    lowM = Math.min(lowM, z)
    highM = Math.max(highM, z)
  }
  return lowM <= highM ? { lowM: Math.round(lowM), highM: Math.round(highM) } : null
}

/** "-3.5 °C", with a true minus sign and no "-0.0". */
export function formatTempC(tempC: number): string {
  const rounded = Math.round(tempC * 10) / 10
  const value = Object.is(rounded, -0) || rounded === 0 ? 0 : rounded
  return `${value < 0 ? '−' : ''}${Math.abs(value).toFixed(1)} °C`
}
