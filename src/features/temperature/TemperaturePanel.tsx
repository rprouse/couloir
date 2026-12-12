import { useEffect, useMemo } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import styles from './TemperaturePanel.module.css'
import { CloseButton } from '../../components/CloseButton/CloseButton'
import { useTemperatureStore } from '../../store/temperature'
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

      {!valid ? (
        <p className={styles.subtle}>Enter a temperature and the altitude it was read at.</p>
      ) : (
        <>
          <dl className={styles.summary}>
            <dt>Freezing level</dt>
            <dd>{freezing === null ? 'Below sea level' : `≈ ${formatElevationM(Math.round(freezing))}`}</dd>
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
