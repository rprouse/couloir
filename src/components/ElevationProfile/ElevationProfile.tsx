import { useEffect, useId, useMemo } from 'react'
import { Area, ComposedChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import type { LineStringZ } from '../../types'
import { useUiStore } from '../../store/ui'
import { cumulativeDistanceMeters } from '../../utils/geo'
import { slopeRuns, type SlopeSample } from '../../features/slopeProfile/slopeProfile'
import styles from './ElevationProfile.module.css'

interface Props {
  geojson: LineStringZ
  height?: number
  // Phase 18: terrain slope along the line. When given, the profile is drawn
  // from these samples and shaded by slope band.
  slope?: readonly SlopeSample[]
}

interface Datum {
  distanceKm: number
  elevationM: number
  lng: number
  lat: number
  slopeDeg: number | null
}

// Colour where a stretch has no slope data.
const NO_DATA_COLOR = 'var(--color-text-dim)'

interface Stop {
  offset: number
  color: string
}

// Hard-edged horizontal gradient stops, one band per run of samples. The
// x axis spans exactly the data, so offsets are fractions of the distance.
function gradientStops(samples: readonly SlopeSample[]): Stop[] {
  const total = samples[samples.length - 1]?.distanceM ?? 0
  if (total <= 0) return []
  return slopeRuns(samples).flatMap((run) => {
    const color = run.color ?? NO_DATA_COLOR
    return [
      { offset: samples[run.start].distanceM / total, color },
      { offset: samples[run.end].distanceM / total, color },
    ]
  })
}

export function ElevationProfile({ geojson, height = 160, slope }: Props): JSX.Element {
  const setProfileHover = useUiStore((s) => s.setProfileHover)
  // Drop the map marker if the profile goes away while hovered.
  useEffect(() => () => setProfileHover(null), [setProfileHover])
  // useId() contains colons, which don't survive a url(#…) reference.
  const gradientId = `slope-${useId().replace(/:/g, '')}`

  const shaded = slope !== undefined && slope.length >= 2
  const data = useMemo<Datum[]>(() => {
    if (shaded) {
      return slope.map((s) => ({
        distanceKm: s.distanceM / 1000,
        elevationM: s.elevationM,
        lng: s.lng,
        lat: s.lat,
        slopeDeg: s.slopeDeg,
      }))
    }
    const distances = cumulativeDistanceMeters(geojson)
    return geojson.coordinates.map(([lng, lat, ele], i) => ({
      distanceKm: distances[i] / 1000,
      elevationM: ele,
      lng,
      lat,
      slopeDeg: null,
    }))
  }, [geojson, slope, shaded])
  const stops = useMemo(() => (shaded ? gradientStops(slope) : []), [slope, shaded])

  if (geojson.coordinates.length < 2) {
    return <div className={styles.empty}>Profile unavailable (need ≥ 2 points).</div>
  }

  return (
    <div className={styles.wrap} data-testid="elevation-profile">
      <ResponsiveContainer width="100%" height={height}>
        <ComposedChart
          data={data}
          margin={{ top: 8, right: 8, bottom: 16, left: 8 }}
          onMouseMove={(state) => {
            const i = state.activeTooltipIndex
            const point = typeof i === 'number' ? data[i] : undefined
            setProfileHover(point ? [point.lng, point.lat] : null)
          }}
          onMouseLeave={() => setProfileHover(null)}
        >
          {shaded && (
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
                {stops.map((stop, i) => (
                  <stop key={i} offset={stop.offset} style={{ stopColor: stop.color }} />
                ))}
              </linearGradient>
            </defs>
          )}
          <XAxis
            dataKey="distanceKm"
            type="number"
            domain={['dataMin', 'dataMax']}
            tickFormatter={(v: number) => `${v.toFixed(1)} km`}
            stroke="var(--color-text-dim)"
            tick={{ fontSize: 11 }}
          />
          <YAxis
            dataKey="elevationM"
            type="number"
            domain={['auto', 'auto']}
            tickFormatter={(v: number) => `${Math.round(v)} m`}
            stroke="var(--color-text-dim)"
            tick={{ fontSize: 11 }}
          />
          <Tooltip
            contentStyle={{
              background: 'var(--color-bg-2)',
              border: '1px solid var(--color-border)',
            }}
            // The label is the hovered distance; the value is the elevation,
            // shown without a series name, plus the terrain slope when known.
            labelFormatter={(km: number) => `${km.toFixed(2)} km`}
            formatter={(v: number, _name, item) => {
              const deg = (item.payload as Datum | undefined)?.slopeDeg
              const slopeText = shaded && deg !== null && deg !== undefined ? ` · ${Math.round(deg)}° slope` : ''
              return [`${Math.round(v)} m${slopeText}`, '']
            }}
            separator=""
          />
          {shaded ? (
            <Area
              type="linear"
              dataKey="elevationM"
              stroke={`url(#${gradientId})`}
              fill={`url(#${gradientId})`}
              fillOpacity={0.35}
              strokeWidth={2}
              baseValue="dataMin"
              dot={false}
              isAnimationActive={false}
            />
          ) : (
            <Line
              type="monotone"
              dataKey="elevationM"
              stroke="var(--color-accent)"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
