// Phase 26: Avalanche Canada's weather observation stations. Public data,
// fetched (and on the server, cached) but never stored in the library.

export type WxStationType = 'weatherStation' | 'snowPillow'

export interface WxStation {
  /** Avalanche Canada's network id (`/api/wx-stations` `id`). */
  id: string
  /** The id avalanche.ca's station page and weather.prod use, when the station has one. */
  avcanId: string | null
  name: string
  lat: number
  lng: number
  elevationM: number | null
  /** 'ALP', 'TL', 'BTL_HIGH', 'BTL_LOW' as Avalanche Canada sends it, or null. */
  elevationBand: string | null
  type: WxStationType | null
  owner: string | null
}

/** The latest readings worked out from a station's recent hours. */
export interface WxLatest {
  /** Epoch ms of the newest row with any reading. */
  at: number
  tempC: number | null
  snow24Cm: number | null
  heightCm: number | null
}

export interface WxStationSummary extends WxStation {
  /** Null when the station sent no rows recently enough to trust. */
  latest: WxLatest | null
}

/** GET /api/weather-stations */
export interface WeatherStationsResponse {
  /** When the server last fetched the measurements, epoch ms, or null if never. */
  measuredAt: number | null
  stations: WxStationSummary[]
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
