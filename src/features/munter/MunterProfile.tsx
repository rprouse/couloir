import { Area, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { ProfileDatum } from './munter'
import styles from './MunterPanel.module.css'

interface Props {
  data: ProfileDatum[]
  /** Manual legs have no real elevation: the axis reads as a change from the start. */
  relative: boolean
  onHover: (datum: ProfileDatum | null) => void
  height?: number
}

// Elevation profile with climbs and descents in different colours. Each point
// carries its elevation in `up` or `down` (both at a turning point), so the
// two areas meet without overlapping.
export function MunterProfile({ data, relative, onHover, height = 150 }: Props): JSX.Element {
  if (data.length < 2) {
    return <div className={styles.subtle}>Add a leg with a distance to see the profile.</div>
  }
  const formatElevation = (v: number) => {
    const m = Math.round(v)
    return relative && m > 0 ? `+${m} m` : `${m} m`
  }

  return (
    <div className={styles.profile} data-testid="munter-profile">
      <ResponsiveContainer width="100%" height={height}>
        <ComposedChart
          data={data}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
          onMouseMove={(state) => {
            const i = state.activeTooltipIndex
            onHover(typeof i === 'number' ? data[i] ?? null : null)
          }}
          onMouseLeave={() => onHover(null)}
        >
          <XAxis
            dataKey="distanceKm"
            type="number"
            domain={['dataMin', 'dataMax']}
            tickFormatter={(v: number) => `${v.toFixed(1)} km`}
            stroke="var(--color-text-dim)"
            tick={{ fontSize: 11 }}
          />
          <YAxis
            type="number"
            domain={['auto', 'auto']}
            tickFormatter={formatElevation}
            stroke="var(--color-text-dim)"
            tick={{ fontSize: 11 }}
            width={56}
          />
          <Tooltip
            contentStyle={{ background: 'var(--color-bg-2)', border: '1px solid var(--color-border)' }}
            // Both series hold the same value at a turning point; show one line.
            content={({ active, payload, label }) => {
              const datum = payload?.[0]?.payload as ProfileDatum | undefined
              if (!active || !datum) return null
              return (
                <div className={styles.tooltip}>
                  <div>{Number(label).toFixed(2)} km</div>
                  <div>{formatElevation(datum.elevationM)} · leg {datum.leg + 1}</div>
                </div>
              )
            }}
          />
          <Area
            type="linear"
            dataKey="up"
            name="Climbing"
            stroke="var(--color-accent)"
            fill="var(--color-accent)"
            fillOpacity={0.2}
            strokeWidth={2}
            baseValue="dataMin"
            isAnimationActive={false}
            dot={false}
            activeDot={false}
          />
          <Area
            type="linear"
            dataKey="down"
            name="Descending"
            stroke="var(--color-accent-cool)"
            fill="var(--color-accent-cool)"
            fillOpacity={0.2}
            strokeWidth={2}
            baseValue="dataMin"
            isAnimationActive={false}
            dot={false}
            activeDot={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
      <div className={styles.legend} aria-hidden="true">
        <span><i className={styles.swatchUp} /> Climbing</span>
        <span><i className={styles.swatchDown} /> Descending</span>
      </div>
    </div>
  )
}
