import type { KeyboardEvent } from 'react'
import type { CompassPoint, ElevationBand } from '../../types'
import { ELEVATION_BANDS } from '../conditions/avalancheForecast'
import {
  ROSE_COMPASS_LABELS,
  ROSE_COMPASS_RADIUS,
  rosePoint,
  roseSectorPoints,
  roseWedgePoints,
} from '../conditions/roseGeometry'
import { COMPASS_POINTS } from './snowpackConstants'
import styles from './AspectRosePicker.module.css'

const ASPECT_NAMES: Record<CompassPoint, string> = {
  N: 'North', NE: 'Northeast', E: 'East', SE: 'Southeast',
  S: 'South', SW: 'Southwest', W: 'West', NW: 'Northwest',
}

interface Props {
  aspects: CompassPoint[]
  elevations: ElevationBand[]
  onChange: (next: { aspects: CompassPoint[]; elevations: ElevationBand[] }) => void
  /** Names the group for screen readers, e.g. "Wind slab". */
  label: string
}

function toggle<T>(list: readonly T[], value: T, order: readonly T[]): T[] {
  const set = new Set(list)
  if (set.has(value)) set.delete(value)
  else set.add(value)
  return order.filter((v) => set.has(v))
}

const BAND_ORDER: readonly ElevationBand[] = ELEVATION_BANDS.map((b) => b.id)

// Where a problem is: tap a wedge of the rose to toggle that aspect, and the
// band buttons to toggle elevations. The rose fills like the forecast's
// AspectRose; while only one of the two is chosen it shows that choice dimmed.
export function AspectRosePicker({ aspects, elevations, onChange, label }: Props): JSX.Element {
  const aspectSet = new Set(aspects)
  const bandSet = new Set(elevations)
  const allAspects = aspects.length === COMPASS_POINTS.length

  const sectorClass = (band: ElevationBand, aspect: CompassPoint): string => {
    const a = aspectSet.has(aspect)
    const b = bandSet.has(band)
    if (a && b) return styles.on
    // Only one half chosen so far: hint at it.
    if ((a && bandSet.size === 0) || (b && aspectSet.size === 0)) return styles.partial
    return styles.off
  }

  const setAspects = (next: CompassPoint[]) => onChange({ aspects: next, elevations })
  const onWedgeKey = (e: KeyboardEvent<SVGElement>, aspect: CompassPoint) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    setAspects(toggle(aspects, aspect, COMPASS_POINTS))
  }

  return (
    <div className={styles.picker} role="group" aria-label={`${label} location`}>
      <svg className={styles.rose} viewBox="0 0 160 156">
        {BAND_ORDER.map((band, ring) =>
          COMPASS_POINTS.map((aspect, i) => (
            <polygon key={`${band}-${aspect}`} points={roseSectorPoints(ring, i)} className={sectorClass(band, aspect)} />
          )),
        )}
        {ROSE_COMPASS_LABELS.map(({ label: text, bearing, dx = 0 }) => {
          const [x, y] = rosePoint(ROSE_COMPASS_RADIUS, bearing)
          return (
            <text key={text} x={x + dx} y={y} className={styles.compass} textAnchor="middle" dominantBaseline="central">
              {text}
            </text>
          )
        })}
        {/* Tap targets over the drawing, one wedge per aspect. */}
        {COMPASS_POINTS.map((aspect, i) => (
          <polygon
            key={aspect}
            points={roseWedgePoints(i)}
            className={styles.wedge}
            role="button"
            tabIndex={0}
            aria-label={ASPECT_NAMES[aspect]}
            aria-pressed={aspectSet.has(aspect)}
            onClick={() => setAspects(toggle(aspects, aspect, COMPASS_POINTS))}
            onKeyDown={(e) => onWedgeKey(e, aspect)}
          />
        ))}
      </svg>
      <div className={styles.controls}>
        <button
          type="button"
          className={styles.chip}
          aria-pressed={allAspects}
          onClick={() => setAspects(allAspects ? [] : [...COMPASS_POINTS])}
        >
          All aspects
        </button>
        {ELEVATION_BANDS.map((band) => (
          <button
            key={band.id}
            type="button"
            className={styles.chip}
            aria-pressed={bandSet.has(band.id)}
            onClick={() => onChange({ aspects, elevations: toggle(elevations, band.id, BAND_ORDER) })}
          >
            {band.label}
          </button>
        ))}
      </div>
    </div>
  )
}
