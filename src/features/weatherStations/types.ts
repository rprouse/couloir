// Phase 26: Avalanche Canada's weather observation stations, from
// weather.prod.avalanche.ca. Public data, fetched from the browser and cached
// there, never stored in the library.

export interface WxStation {
  /** weather.prod's `stationId`, also the id of the station's page on avalanche.ca. */
  id: string
  name: string
  lat: number
  lng: number
  elevationM: number | null
  /** Who runs the station (`source`), e.g. 'Parks Canada'. */
  source: string | null
}

/** The latest readings worked out from a station's recent hours. */
export interface WxLatest {
  /** Epoch ms of the newest row with any reading. */
  at: number
  tempC: number | null
  snow24Cm: number | null
  heightCm: number | null
}

/** One hour at a station. Every reading is optional: stations report different things. */
export interface StationHour {
  /** Epoch ms. */
  time: number
  tempC: number | null
  tempMaxC: number | null
  tempMinC: number | null
  heightCm: number | null
  /** New snow in the hour, cm (`hourlySnow`, else `newSnow`). */
  newSnowCm: number | null
  precipMm: number | null
  windKmh: number | null
  windDirDeg: number | null
  gustKmh: number | null
  humidityPct: number | null
  sweMm: number | null
}

export type StationMetric = 'temp' | 'snow24'
