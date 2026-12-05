import { useMemo } from 'react'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Loadable, WeatherPointId, WeatherVariable } from '../../store/conditions'
import type { RouteConditionsPoints } from './routePoints'
import {
  FREEZING_AT_SURFACE,
  WEATHER_MODELS,
  hoursForDay,
  summarizeHours,
  type WeatherForecast,
  type WeatherHour,
  type WeatherModelId,
} from './weatherForecast'
import { Metric } from '../../panels/DetailPanel/Metric'
import shared from '../../panels/DetailPanel/DetailPanel.shared.module.css'
import styles from './Conditions.module.css'

interface Props {
  points: RouteConditionsPoints
  weather: Record<WeatherPointId, Loadable<WeatherForecast>>
  weatherPoint: WeatherPointId
  onWeatherPoint: (point: WeatherPointId) => void
  variable: WeatherVariable
  onVariable: (variable: WeatherVariable) => void
  dayKey: string
}

const VARIABLES: { id: WeatherVariable; label: string; unit: string; field: keyof WeatherHour; digits: number }[] = [
  { id: 'temp', label: 'Temp', unit: '°C', field: 'tempC', digits: 0 },
  { id: 'wind', label: 'Wind', unit: 'km/h', field: 'windKmh', digits: 0 },
  { id: 'precip', label: 'Precip', unit: 'mm', field: 'precipMm', digits: 1 },
  { id: 'freezing', label: 'Freezing level', unit: 'm', field: 'freezingM', digits: 0 },
]

const MODEL_COLORS: Record<WeatherModelId, string> = {
  gem_seamless: 'var(--color-model-gem)',
  ecmwf_ifs025: 'var(--color-model-ecmwf)',
  gfs_seamless: 'var(--color-model-gfs)',
}

const round = (v: number | null, digits = 0): string =>
  // No thousands separator, like formatElevationM. String(-0) is '0'.
  v === null ? '—' : String(Math.round(v * 10 ** digits) / 10 ** digits)

function range(min: number | null, max: number | null, unit: string): string {
  if (min === null || max === null) return '—'
  return Math.round(min) === Math.round(max) ? `${round(min)} ${unit}` : `${round(min)} to ${round(max)} ${unit}`
}

const freezingText = (m: number): string => (m === FREEZING_AT_SURFACE ? 'Surface' : `${round(m)} m`)

function freezingRange(min: number | null, max: number | null): string {
  if (min === null || max === null) return '—'
  return Math.round(min) === Math.round(max) ? freezingText(min) : `${freezingText(min)} to ${freezingText(max)}`
}

// A chart value with its unit; the freezing level can be "Surface".
function valueText(v: number, spec: (typeof VARIABLES)[number]): string {
  return spec.id === 'freezing' ? freezingText(v) : `${round(v, spec.digits)} ${spec.unit}`
}

// 'HH' in the route's local time.
function localHour(time: number, utcOffsetSeconds: number): string {
  return String(new Date(time + utcOffsetSeconds * 1000).getUTCHours()).padStart(2, '0')
}

// The weather for one point and day: a summary from the blend of models, new
// snow by model, and an hourly chart with one line per model.
export function WeatherView({
  points,
  weather,
  weatherPoint,
  onWeatherPoint,
  variable,
  onVariable,
  dayKey,
}: Props): JSX.Element {
  const id: WeatherPointId = weatherPoint === 'high' && points.highPoint ? 'high' : 'trailhead'
  const point = id === 'high' && points.highPoint ? points.highPoint : points.trailhead
  const state = weather[id]
  const forecast = state.data
  const spec = VARIABLES.find((v) => v.id === variable) ?? VARIABLES[0]

  const day = useMemo(() => {
    if (!forecast) return null
    const offset = forecast.utcOffsetSeconds
    const blend = hoursForDay(forecast.blend, dayKey, offset)
    const byModel = WEATHER_MODELS.map((m) => ({ ...m, hours: hoursForDay(forecast.models[m.id], dayKey, offset) }))
    const rows = blend.map((h, i) => {
      const row: Record<string, number | string | null> = { hour: localHour(h.time, offset), blend: h[spec.field] }
      for (const m of byModel) row[m.id] = m.hours[i]?.[spec.field] ?? null
      return row
    })
    return {
      summary: summarizeHours(blend),
      snowByModel: byModel.map((m) => ({ label: m.label, snowCm: summarizeHours(m.hours)?.snowCm ?? null })),
      rows,
    }
  }, [forecast, dayKey, spec.field])

  return (
    <div className={styles.block} data-testid="weather-forecast">
      <h4 className={styles.blockTitle}>Weather</h4>
      {points.highPoint && (
        <div className={styles.segmented} role="group" aria-label="Forecast point">
          <button type="button" aria-pressed={id === 'trailhead'} onClick={() => onWeatherPoint('trailhead')}>
            Trailhead · {Math.round(points.trailhead.elevationM)} m
          </button>
          <button type="button" aria-pressed={id === 'high'} onClick={() => onWeatherPoint('high')}>
            High point · {Math.round(points.highPoint.elevationM)} m
          </button>
        </div>
      )}

      {state.status === 'loading' && <p className={styles.note}>Loading the weather…</p>}
      {state.status === 'error' && <p className={styles.note}>Weather unavailable: {state.error}</p>}

      {forecast && day && (
        <>
          {day.summary ? (
            <div className={shared.metricsGrid}>
              <Metric label="Temperature" value={range(day.summary.tempMinC, day.summary.tempMaxC, '°C')} />
              <Metric
                label={day.summary.gustMaxKmh !== null ? 'Gusts to' : 'Wind to'}
                value={`${round(day.summary.gustMaxKmh ?? day.summary.windMaxKmh)} km/h`}
              />
              <Metric label="New snow" value={`${round(day.summary.snowCm, 1)} cm`} />
              <Metric label="Precipitation" value={`${round(day.summary.precipMm, 1)} mm`} />
              <Metric label="Freezing level" value={freezingRange(day.summary.freezingMinM, day.summary.freezingMaxM)} />
            </div>
          ) : (
            <p className={styles.note}>No forecast hours for this day.</p>
          )}

          {day.summary && (
            <p className={styles.note} data-testid="snow-by-model">
              New snow by model:{' '}
              {day.snowByModel.map((m) => `${m.label} ${m.snowCm === null ? '—' : `${round(m.snowCm, 1)} cm`}`).join(' · ')}
            </p>
          )}

          <div className={styles.segmented} role="group" aria-label="Chart">
            {VARIABLES.map((v) => (
              <button key={v.id} type="button" aria-pressed={v.id === spec.id} onClick={() => onVariable(v.id)}>
                {v.label}
              </button>
            ))}
          </div>

          {day.rows.length > 0 && (
            <div className={styles.chart}>
              <ResponsiveContainer width="100%" height={170}>
                <LineChart data={day.rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke="var(--color-border)" strokeDasharray="2 4" vertical={false} />
                  <XAxis dataKey="hour" stroke="var(--color-text-dim)" tick={{ fontSize: 11 }} interval={2} />
                  <YAxis
                    stroke="var(--color-text-dim)"
                    tick={{ fontSize: 11 }}
                    width={44}
                    domain={['auto', 'auto']}
                    tickFormatter={(v: number) => round(v, spec.digits)}
                  />
                  <Tooltip
                    contentStyle={{ background: 'var(--color-bg-2)', border: '1px solid var(--color-border)' }}
                    labelFormatter={(h: string) => `${h}:00`}
                    formatter={(v) => (typeof v === 'number' ? valueText(v, spec) : '—')}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {WEATHER_MODELS.map((m) => (
                    <Line
                      key={m.id}
                      type="monotone"
                      dataKey={m.id}
                      name={m.label}
                      stroke={MODEL_COLORS[m.id]}
                      strokeWidth={1.5}
                      dot={false}
                      connectNulls
                      isAnimationActive={false}
                    />
                  ))}
                  <Line
                    type="monotone"
                    dataKey="blend"
                    name="Blend"
                    stroke="var(--color-text)"
                    strokeWidth={2.5}
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </>
      )}

      <p className={styles.credit}>
        Weather:{' '}
        <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">
          Open-Meteo
        </a>{' '}
        (CC BY 4.0) · {WEATHER_MODELS.map((m) => m.label).join(', ')} · for {Math.round(point.elevationM)} m
      </p>
    </div>
  )
}
