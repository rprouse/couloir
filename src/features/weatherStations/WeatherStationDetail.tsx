import { useEffect, useMemo, useState } from 'react'
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import styles from './WeatherStationDetail.module.css'
import shared from '../../panels/DetailPanel/DetailPanel.shared.module.css'
import { Metric } from '../../panels/DetailPanel/Metric'
import { findStation, useWeatherStationsStore } from '../../store/weatherStations'
import { formatElevationM } from '../../utils/format'
import { formatLatLng } from '../../utils/coords'
import { avalancheCaStationUrl, summariseHours } from './parse'
import { fetchStationHours, type StationHours } from './stationHours'
import {
  ageText,
  cellText,
  columnsWithData,
  compassPoint,
  elevationBandLabel,
  newestValue,
  stationTypeLabel,
} from './stationView'
import type { StationHour } from './types'

// Phase 26: what Avalanche Canada's station page shows, for one station:
// its details, the latest readings, charts and the hourly table.

type ChartId = 'snow' | 'temp' | 'wind'

interface ChartSpec {
  id: ChartId
  label: string
  unit: string
  lines: { key: keyof StationHour; name: string; color: string; width: number }[]
}

// One measure per chart, so each has a single axis.
const CHARTS: readonly ChartSpec[] = [
  { id: 'snow', label: 'Snow height', unit: 'cm', lines: [{ key: 'heightCm', name: 'Snow height', color: 'var(--color-accent-cool)', width: 2 }] },
  { id: 'temp', label: 'Temperature', unit: '°C', lines: [{ key: 'tempC', name: 'Air temperature', color: 'var(--color-accent)', width: 2 }] },
  {
    id: 'wind',
    label: 'Wind',
    unit: 'km/h',
    lines: [
      { key: 'windKmh', name: 'Average', color: 'var(--color-text)', width: 2 },
      { key: 'gustKmh', name: 'Gust', color: 'var(--color-model-gem)', width: 1.5 },
    ],
  },
]

const hourFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' })
const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric' })

function round(value: number | null, digits = 0): string | null {
  if (value === null) return null
  const text = value.toFixed(digits)
  return Number(text) === 0 ? (0).toFixed(digits) : text
}

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: StationHours }

export function WeatherStationDetail({ stationId }: { stationId: string }): JSX.Element {
  const station = useWeatherStationsStore((s) => findStation(s.stations, stationId))
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [chart, setChart] = useState<ChartId>('snow')

  // The station object is replaced on every summary refresh, so the effect
  // keys on what identifies it rather than the object.
  const known = station !== undefined
  const avcanId = station?.avcanId ?? null
  useEffect(() => {
    if (!known) return
    let cancelled = false
    setLoad({ status: 'loading' })
    fetchStationHours({ id: stationId, avcanId })
      .then((data) => {
        if (!cancelled) setLoad({ status: 'ready', data })
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoad({ status: 'error', message: err instanceof Error ? err.message : String(err) })
      })
    return () => {
      cancelled = true
    }
  }, [stationId, avcanId, known])

  if (!station) {
    return (
      <div className={styles.body}>
        <h2 className={styles.title}>Weather station</h2>
        <p className={styles.dim}>This station isn&apos;t loaded. Turn weather stations on in Settings.</p>
      </div>
    )
  }

  const pageUrl = avalancheCaStationUrl(station.avcanId)
  const details = [
    station.elevationM !== null ? formatElevationM(station.elevationM) : null,
    elevationBandLabel(station.elevationBand),
    stationTypeLabel(station.type),
  ].filter(Boolean).join(' · ')

  return (
    <div className={styles.body}>
      <div>
        <h2 className={styles.title}>{station.name}</h2>
        <p className={styles.dim}>{details}</p>
        <p className={styles.dim}>
          {formatLatLng(station.lat, station.lng)}
          {station.owner ? ` · ${station.owner}` : ''}
        </p>
      </div>

      {load.status === 'loading' && <p className={styles.dim}>Loading measurements…</p>}
      {load.status === 'error' && (
        <p className={styles.error}>Measurements unavailable: {load.message}</p>
      )}
      {load.status === 'ready' && (
        <StationReadings
          hours={load.data.hours}
          fallbackSnow24={station.latest?.snow24Cm ?? null}
          chart={chart}
          onChart={setChart}
        />
      )}

      <p className={styles.credit}>
        Data:{' '}
        <a href="https://avalanche.ca/weather" target="_blank" rel="noopener noreferrer">
          Avalanche Canada
        </a>
        {station.owner ? ` · ${station.owner}` : ''}. Avalanche Canada makes no guarantee regarding the
        completeness or accuracy of this data.
        {pageUrl && (
          <>
            {' '}
            <a href={pageUrl} target="_blank" rel="noopener noreferrer">
              View on avalanche.ca
            </a>
          </>
        )}
      </p>
    </div>
  )
}

function StationReadings({
  hours,
  fallbackSnow24,
  chart,
  onChart,
}: {
  hours: StationHour[]
  fallbackSnow24: number | null
  chart: ChartId
  onChart: (id: ChartId) => void
}): JSX.Element {
  const now = Date.now()
  const columns = useMemo(() => columnsWithData(hours), [hours])
  const newestFirst = useMemo(() => [...hours].reverse(), [hours])

  if (hours.length === 0 || columns.length === 0) {
    return <p className={styles.dim}>No recent measurements from this station.</p>
  }

  const summary = summariseHours(hours, now)
  const temp = newestValue(hours, 'tempC')
  const height = newestValue(hours, 'heightCm')
  const wind = newestValue(hours, 'windKmh')
  const humidity = newestValue(hours, 'humidityPct')
  const latestAt = hours[hours.length - 1].time
  const snow24 = summary?.snow24Cm ?? fallbackSnow24

  const metrics: { label: string; value: string }[] = []
  if (temp?.tempC != null) {
    const range = temp.tempMinC !== null && temp.tempMaxC !== null ? ` (${round(temp.tempMinC, 1)} to ${round(temp.tempMaxC, 1)})` : ''
    metrics.push({ label: 'Air temperature', value: `${round(temp.tempC, 1)} °C${range}` })
  }
  if (height?.heightCm != null) metrics.push({ label: 'Snow height', value: `${round(height.heightCm)} cm` })
  if (snow24 !== null) metrics.push({ label: '24 h snow (from snow height)', value: `${round(snow24)} cm` })
  if (wind?.windKmh != null) {
    const dir = wind.windDirDeg !== null ? ` ${compassPoint(wind.windDirDeg)}` : ''
    const gust = wind.gustKmh !== null ? `, gusting ${round(wind.gustKmh)}` : ''
    metrics.push({ label: 'Wind', value: `${round(wind.windKmh)} km/h${dir}${gust}` })
  }
  if (humidity?.humidityPct != null) metrics.push({ label: 'Humidity', value: `${round(humidity.humidityPct)} %` })

  const available = CHARTS.filter((c) => c.lines.some((l) => hours.some((h) => h[l.key] !== null)))
  const spec = available.find((c) => c.id === chart) ?? available[0]

  return (
    <>
      <section className={shared.section}>
        <h3>Latest · {ageText(latestAt, now)}</h3>
        {metrics.length > 0 ? (
          <div className={shared.metricsGrid}>
            {metrics.map((m) => <Metric key={m.label} label={m.label} value={m.value} />)}
          </div>
        ) : (
          <p className={styles.dim}>No readings in the latest hours.</p>
        )}
      </section>

      {spec && (
        <section className={shared.section}>
          <div className={styles.segmented} role="group" aria-label="Chart">
            {available.map((c) => (
              <button key={c.id} type="button" aria-pressed={c.id === spec.id} onClick={() => onChart(c.id)}>
                {c.label}
              </button>
            ))}
          </div>
          <div className={styles.chart}>
            <ResponsiveContainer width="100%" height={170}>
              <LineChart data={hours} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="var(--color-border)" strokeDasharray="2 4" vertical={false} />
                <XAxis
                  dataKey="time"
                  type="number"
                  scale="time"
                  domain={['dataMin', 'dataMax']}
                  stroke="var(--color-text-dim)"
                  tick={{ fontSize: 11 }}
                  tickFormatter={(t: number) => dayFormat.format(t)}
                  minTickGap={24}
                />
                <YAxis
                  stroke="var(--color-text-dim)"
                  tick={{ fontSize: 11 }}
                  width={40}
                  domain={['auto', 'auto']}
                  unit={spec.unit === '°C' ? '°' : ''}
                />
                {spec.id === 'temp' && <ReferenceLine y={0} stroke="var(--color-text-dim)" strokeDasharray="4 4" />}
                <Tooltip
                  contentStyle={{ background: 'var(--color-bg-2)', border: '1px solid var(--color-border)' }}
                  labelFormatter={(t: number) => hourFormat.format(t)}
                  formatter={(v) => (typeof v === 'number' ? `${round(v, spec.id === 'temp' ? 1 : 0)} ${spec.unit}` : '—')}
                />
                {spec.lines.length > 1 && <Legend wrapperStyle={{ fontSize: 11 }} />}
                {spec.lines.map((l) => (
                  <Line
                    key={l.key}
                    type="monotone"
                    dataKey={l.key}
                    name={l.name}
                    stroke={l.color}
                    strokeWidth={l.width}
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      <section className={shared.section}>
        <h3>Hourly</h3>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Time</th>
                {columns.map((c) => (
                  <th key={c.key} scope="col">
                    {c.label}
                    {c.unit && <span className={styles.unit}>{c.unit}</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {newestFirst.map((h) => (
                <tr key={h.time}>
                  <th scope="row">{hourFormat.format(h.time)}</th>
                  {columns.map((c) => <td key={c.key}>{cellText(h, c)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
