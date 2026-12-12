import { useEffect, useMemo } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import styles from './TemperaturePanel.module.css'
import { CloseButton } from '../../components/CloseButton/CloseButton'
import { useTemperatureStore, type TemperatureForecast } from '../../store/temperature'
import { getMap } from '../../hooks/useMap'
import { getDemSampler } from '../../map/dem'
import { conditionsPoints } from '../conditions/routePoints'
import { useOpenLine } from './useOpenLine'
import { formatElevationM } from '../../utils/format'
import {
  ABOVE_M,
  BELOW_M,
  LAPSE_RATES,
  LAPSE_RATE_C_PER_KM,
  LAPSE_RATE_LABELS,
  STEP_M,
  formatTempC,
  freezingLevelM,
  temperatureProfile,
  type LapseRate,
  type TemperatureRow,
} from './lapseRate'

function parseNumber(raw: string): number | null {
  if (raw.trim() === '') return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

// Temperature at elevations above and below one reading, in the detail
// panel's place like the time calculator.
export function TemperaturePanel(): JSX.Element | null {
  const open = useTemperatureStore((s) => s.open)
  const close = useTemperatureStore((s) => s.close)
  const tempRaw = useTemperatureStore((s) => s.tempC)
  const altitudeRaw = useTemperatureStore((s) => s.altitudeM)
  const lapseRate = useTemperatureStore((s) => s.lapseRate)
  const setTempC = useTemperatureStore((s) => s.setTempC)
  const setAltitudeM = useTemperatureStore((s) => s.setAltitudeM)
  const setLapseRate = useTemperatureStore((s) => s.setLapseRate)
  const forecast = useTemperatureStore((s) => s.forecast)
  const forecastStatus = useTemperatureStore((s) => s.forecastStatus)
  const fillFromForecast = useTemperatureStore((s) => s.fillFromForecast)
  const forecastFailed = useTemperatureStore((s) => s.forecastFailed)
  const line = useOpenLine()

  // ESC closes the calculator. Captured on document so the global handler
  // doesn't also close the detail panel hidden behind it.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      e.preventDefault()
      close()
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [open, close])

  const tempC = parseNumber(tempRaw)
  const altitudeM = parseNumber(altitudeRaw)
  const rate = LAPSE_RATE_C_PER_KM[lapseRate]
  const valid = tempC !== null && altitudeM !== null && altitudeM >= 0
  const rows = useMemo(
    () => (valid ? temperatureProfile(tempC, altitudeM, rate) : []),
    [valid, tempC, altitudeM, rate],
  )

  if (!open) return null

  const freezing = valid ? freezingLevelM(tempC, altitudeM, rate) : null
  const loading = forecastStatus.status === 'loading'
  const routeStart = line ? conditionsPoints(line.geojson)?.trailhead ?? null : null

  const forecastAtMapCentre = async () => {
    const map = getMap()
    if (!map) return forecastFailed('The map isn\'t ready yet.')
    const { lng, lat } = map.getCenter()
    let elevation: number | null = null
    try {
      ;[elevation] = await getDemSampler().sample([[lng, lat]])
    } catch {
      elevation = null
    }
    if (elevation === null || elevation === undefined) {
      return forecastFailed('Couldn\'t read the terrain height at the map centre.')
    }
    await fillFromForecast('map centre', { lng, lat, elevationM: elevation })
  }

  return (
    <aside className={styles.panel} role="complementary" aria-label="Temperature calculator">
      <div className={styles.header}>
        <div>
          <h2 className={styles.heading}>Temperature by elevation</h2>
          <p className={styles.subtle}>
            Every {STEP_M} m from {BELOW_M} m below to {ABOVE_M} m above a reading
          </p>
        </div>
        <CloseButton onClick={close} />
      </div>

      <div className={styles.inputs}>
        <label className={styles.field}>
          <span>Temperature (°C)</span>
          <input
            type="number"
            step={0.5}
            inputMode="decimal"
            placeholder="-5"
            value={tempRaw}
            onChange={(e) => setTempC(e.target.value)}
          />
        </label>
        <label className={styles.field}>
          <span>At altitude (m)</span>
          <input
            type="number"
            min={0}
            step={100}
            inputMode="numeric"
            placeholder="1500"
            value={altitudeRaw}
            onChange={(e) => setAltitudeM(e.target.value)}
          />
        </label>
        <label className={`${styles.field} ${styles.wide}`}>
          <span>Lapse rate</span>
          <select value={lapseRate} onChange={(e) => setLapseRate(e.target.value as LapseRate)}>
            {LAPSE_RATES.map((r) => (
              <option key={r} value={r}>{LAPSE_RATE_LABELS[r]}</option>
            ))}
          </select>
        </label>
      </div>

      <div className={styles.forecastButtons}>
        <button type="button" disabled={loading} onClick={() => void forecastAtMapCentre()}>
          Forecast at map centre
        </button>
        {routeStart && (
          <button
            type="button"
            disabled={loading}
            onClick={() => void fillFromForecast('route start', routeStart)}
          >
            Forecast at {line?.kind ?? 'route'} start
          </button>
        )}
      </div>
      {loading && <p className={styles.subtle}>Getting the forecast…</p>}
      {forecastStatus.status === 'error' && (
        <p role="alert" className={styles.error}>Couldn't get the forecast: {forecastStatus.message}</p>
      )}
      {forecast && <ForecastNote forecast={forecast} lineName={line?.name ?? null} />}

      {!valid ? (
        <p className={styles.subtle}>Enter a temperature and the altitude it was read at.</p>
      ) : (
        <>
          <dl className={styles.summary}>
            <dt>Freezing level</dt>
            <dd>{freezing === null ? 'Below sea level' : `≈ ${formatElevationM(Math.round(freezing))}`}</dd>
            {forecast && forecast.freezingM !== null && (
              <>
                <dt>Forecast freezing level</dt>
                <dd>{forecast.freezingM <= 0 ? 'At the surface' : `≈ ${formatElevationM(forecast.freezingM)}`}</dd>
              </>
            )}
          </dl>

          <section className={styles.section}>
            <h3>Graph</h3>
            <TemperatureChart rows={rows} altitudeM={altitudeM} />
          </section>

          <section className={styles.section}>
            <h3>Temperatures</h3>
            <table className={styles.table} aria-label="Temperature by elevation">
              <thead>
                <tr>
                  <th scope="col">Elevation</th>
                  <th scope="col" className={styles.num}>Temperature</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.elevationM}
                    data-reference={row.reference ? 'true' : 'false'}
                    data-freezing={row.tempC < 0 ? 'true' : 'false'}
                  >
                    <td>{formatElevationM(row.elevationM)}{row.reference && <span className={styles.subtle}> · reading</span>}</td>
                    <td className={styles.num}>{formatTempC(row.tempC)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className={styles.subtle}>
              A steady lapse rate is a guide only: on clear, calm nights cold air pools in valleys
              (an inversion) and it can be warmer higher up.
            </p>
          </section>
        </>
      )}
    </aside>
  )
}

const clockFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' })

// Where a forecast reading came from, with Open-Meteo's credit (CC BY).
function ForecastNote({ forecast, lineName }: { forecast: TemperatureForecast; lineName: string | null }): JSX.Element {
  const where = forecast.place === 'route start' && lineName ? `the start of ${lineName}` : `the ${forecast.place}`
  return (
    <p className={styles.subtle}>
      Forecast for {clockFormat.format(forecast.time)} at {where} ({formatElevationM(forecast.point.elevationM)}):
      the median of the GEM, ECMWF and GFS models. Weather:{' '}
      <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a> (CC BY 4.0).
      A big gap between the two freezing levels suggests an inversion.
    </p>
  )
}

// Elevation up the side, temperature along the bottom, like a sounding.
function TemperatureChart({ rows, altitudeM }: { rows: TemperatureRow[]; altitudeM: number }): JSX.Element {
  const data = useMemo(() => [...rows].reverse(), [rows])
  return (
    <div data-testid="temperature-chart">
      <ResponsiveContainer width="100%" height={240}>
        <LineChart data={data} layout="vertical" margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--color-border)" strokeDasharray="2 4" />
          <XAxis
            type="number"
            dataKey="tempC"
            domain={['auto', 'auto']}
            tickFormatter={(v: number) => `${Math.round(v)}°`}
            stroke="var(--color-text-dim)"
            tick={{ fontSize: 11 }}
          />
          <YAxis
            type="number"
            dataKey="elevationM"
            domain={['dataMin', 'dataMax']}
            tickFormatter={(v: number) => `${Math.round(v)} m`}
            stroke="var(--color-text-dim)"
            tick={{ fontSize: 11 }}
            width={60}
          />
          <ReferenceLine
            x={0}
            stroke="var(--color-accent-cool)"
            strokeDasharray="4 3"
            label={{ value: '0 °C', position: 'insideTopRight', fill: 'var(--color-accent-cool)', fontSize: 11 }}
          />
          <ReferenceLine y={altitudeM} stroke="var(--color-text-dim)" strokeDasharray="2 3" />
          <Tooltip
            content={({ active, payload }) => {
              const row = payload?.[0]?.payload as TemperatureRow | undefined
              if (!active || !row) return null
              return (
                <div className={styles.tooltip}>
                  {formatElevationM(row.elevationM)} · {formatTempC(row.tempC)}
                </div>
              )
            }}
          />
          <Line
            type="linear"
            dataKey="tempC"
            stroke="var(--color-accent)"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
