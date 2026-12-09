// Synthetic weather station data for tests, in weather.prod.avalanche.ca's
// shape. Made up: never copy Avalanche Canada's real data into the repo.

export const FIXTURE_NOW = Date.parse('2026-12-09T12:30:00Z')

export const stationsBody: unknown = [
  {
    stationId: 77,
    name: 'Test Ridge',
    latitude: 50.5,
    longitude: -116.25,
    elevation: 2100,
    timezone: 'America/Edmonton',
    externalId: 'TEST01',
    source: 'Test Owner',
  },
  { stationId: 78, name: 'Valley Gauge', latitude: 50.4, longitude: -116.1 },
  // Unusable: no position, a fractional id, no name.
  { stationId: 79, name: 'Nowhere', latitude: null, longitude: -116 },
  { stationId: 1.5, name: 'Half', latitude: 50, longitude: -116 },
  { stationId: 80, latitude: 50, longitude: -116 },
  'not a station',
]

// Newest first, as the service sends it. Test Ridge gains 14 cm of snow over
// the last 24 h and is at -5.6 °C now.
export const measurementsBody: unknown = [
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
  { stationId: 77, measurementDateTime: '2026-12-09T00:00:00Z', snowHeight: 108, airTempAvg: -4 },
  { stationId: 77, measurementDateTime: '2026-12-08T12:00:00Z', snowHeight: 100, airTempAvg: -2 },
  { stationId: 77, measurementDateTime: 'not a date', airTempAvg: 1 },
]
