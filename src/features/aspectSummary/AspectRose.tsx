import { ASPECT_SECTORS } from '../../map/slope/aspectBands'
import {
  ELEVATION_ZONES,
  ELEVATION_ZONE_LABELS,
  type AspectSummary,
} from './aspectSummary'
import styles from './AspectRose.module.css'

interface Props {
  summary: AspectSummary
  label: string
}

// Ring radii in the -100..100 viewBox, from the centre out: alpine,
// treeline, below treeline (the bulletin rose's layout), then the thin arc
// in each aspect's overlay colour, then the compass labels.
const RING_RADII = [0, 30, 54, 78] as const
const ARC_INNER = 81
const ARC_OUTER = 86
const LABEL_RADIUS = 94
const HALF_WEDGE = 22.5
// Faintest fill for a cell with any steep terrain, so a small share still shows.
const MIN_OPACITY = 0.2

// Two decimals, with -0 (from rounding sin/cos) written as 0.
function coord(value: number): string {
  return (Math.round(value * 100) / 100 + 0).toFixed(2)
}

function point(bearingDeg: number, r: number): string {
  const rad = (bearingDeg * Math.PI) / 180
  return `${coord(r * Math.sin(rad))} ${coord(-r * Math.cos(rad))}`
}

// Annular wedge between radii r0 < r1 and bearings a0 < a1 (clockwise).
export function wedgePath(a0: number, a1: number, r0: number, r1: number): string {
  const outer = `M ${point(a0, r1)} A ${r1} ${r1} 0 0 1 ${point(a1, r1)}`
  if (r0 === 0) return `${outer} L 0 0 Z`
  return `${outer} L ${point(a1, r0)} A ${r0} ${r0} 0 0 0 ${point(a0, r0)} Z`
}

// The aspect/elevation rose: eight wedges by three rings, each cell shaded by
// its share of the line's steep terrain. One hue for the amount; the outer arcs
// carry the aspect overlay's colours so the rose reads against the map.
export function AspectRose({ summary, label }: Props): JSX.Element {
  const maxCell = Math.max(0, ...ELEVATION_ZONES.flatMap((zone) => summary.cells[zone]))
  return (
    <svg className={styles.rose} viewBox="-100 -100 200 200" role="img" aria-label={label}>
      {ELEVATION_ZONES.map((zone, ring) =>
        ASPECT_SECTORS.map((sector, i) => {
          const meters = summary.cells[zone][i]
          const share = summary.totalM > 0 ? meters / summary.totalM : 0
          const opacity = maxCell > 0 && meters > 0 ? MIN_OPACITY + (1 - MIN_OPACITY) * (meters / maxCell) : 0
          return (
            <path
              key={`${zone}-${sector.label}`}
              className={meters > 0 ? styles.cell : styles.emptyCell}
              d={wedgePath(
                sector.centerDeg - HALF_WEDGE,
                sector.centerDeg + HALF_WEDGE,
                RING_RADII[ring],
                RING_RADII[ring + 1],
              )}
              fillOpacity={meters > 0 ? opacity : undefined}
              data-testid={`rose-${zone}-${sector.label}`}
            >
              <title>{`${sector.label} · ${ELEVATION_ZONE_LABELS[zone]} · ${Math.round(share * 100)}%`}</title>
            </path>
          )
        }),
      )}
      {ASPECT_SECTORS.map((sector) => (
        <path
          key={`arc-${sector.label}`}
          className={styles.arc}
          d={wedgePath(sector.centerDeg - HALF_WEDGE, sector.centerDeg + HALF_WEDGE, ARC_INNER, ARC_OUTER)}
          fill={sector.color}
        />
      ))}
      {ASPECT_SECTORS.map((sector) => {
        const rad = (sector.centerDeg * Math.PI) / 180
        return (
          <text
            key={`label-${sector.label}`}
            className={styles.label}
            x={coord(LABEL_RADIUS * Math.sin(rad))}
            y={coord(-LABEL_RADIUS * Math.cos(rad))}
            textAnchor="middle"
            dominantBaseline="central"
          >
            {sector.label}
          </text>
        )
      })}
    </svg>
  )
}
