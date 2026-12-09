// Synthetic weather station data for tests. Made up: never copy Avalanche
// Canada's real data into the repo.

export const FIXTURE_NOW = Date.parse('2026-12-09T12:30:00Z')

export const stationsBody: unknown = [
  {
    id: '901',
    avcanStationId: '77',
    stationName: 'Test Ridge',
    latitude: 50.5,
    longitude: -116.25,
    elevation: 2100,
    elevationBand: 'TL',
    type: 'weatherStation',
    owner: 'Test Owner',
  },
  {
    id: '902',
    avcanStationId: null,
    stationName: 'Valley Gauge',
    latitude: 50.4,
    longitude: -116.1,
    elevation: 1200,
    elevationBand: 'BTL_LOW',
    type: 'snowPillow',
    owner: 'Other Owner',
  },
  { id: '903', stationName: 'Silent Station', latitude: 50, longitude: -116 },
  // Unusable: no position.
  { id: '904', stationName: 'Nowhere', latitude: null, longitude: -116 },
  'not a station',
]

function hour(iso: string, values: Record<string, number | null>): Record<string, unknown> {
  return { measurementDateTime: iso, ...values }
}

// Station 901 gains 14 cm of snow over the last 24 h and is at -5.6 °C now.
export const measurementsDumpBody: unknown = [
  {
    id: '901',
    hourlyData: [
      hour('2026-12-08T12:00:00Z', { airTempAvg: -2, snowHeight: 100, windSpeedAvg: 10, windDirAvg: 270, hourlyPrecip: 0 }),
      hour('2026-12-09T00:00:00Z', { airTempAvg: -4, snowHeight: 108, windSpeedAvg: 12, windDirAvg: 280, hourlyPrecip: 1 }),
      hour('2026-12-09T12:00:00Z', { airTempAvg: -5.6, snowHeight: 114, windSpeedAvg: 8, windDirAvg: 290, hourlyPrecip: 0.5 }),
    ],
  },
  {
    id: '902',
    hourlyData: [
      hour('2026-12-09T11:00:00Z', { airTempAvg: null, snowHeight: null, windSpeedAvg: null, windDirAvg: null, hourlyPrecip: 2 }),
    ],
  },
  { id: '903', hourlyData: [hour('2026-12-09T12:00:00Z', { airTempAvg: null, snowHeight: null })] },
  { id: 'bad', hourlyData: 'nope' },
]

// weather.prod's shape: newest first, with the extra fields.
export const stationMeasurementsBody: unknown = [
  {
    stationId: 77,
    measurementDateTime: '2026-12-09T12:00:00Z',
    snowHeight: 114,
    airTempAvg: -5.6,
    airTempMax: -3.5,
    airTempMin: -5.7,
    windSpeedAvg: 6.8,
    windDirAvg: 0,
    windDirCompass: 'N',
    windSpeedGust: 20.1,
    relativeHumidity: 97.1,
    hourlySnow: 1.5,
  },
  {
    stationId: 77,
    measurementDateTime: '2026-12-09T11:00:00Z',
    snowHeight: 112.5,
    airTempAvg: -5.3,
    relativeHumidity: 97.7,
  },
  { stationId: 77, measurementDateTime: 'not a date', airTempAvg: 1 },
]
