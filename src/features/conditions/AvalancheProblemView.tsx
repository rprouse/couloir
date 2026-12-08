import {
  COMPASS,
  ELEVATION_BANDS,
  LIKELIHOOD_SCALE,
  SIZE_SCALE,
  type AvalancheProblem,
  type ElevationBand,
} from './avalancheForecast'
import styles from './Conditions.module.css'

// The rose: one octagonal ring per elevation band (alpine in the middle,
// below treeline outside), split into the eight aspects, each sector centred
// on its compass point. A sector is filled where the problem is found.
const CX = 80
const CY = 78
const RADII = [0, 20, 40, 60]
const COMPASS_RADIUS = 70
// The leader lines leave each ring at this bearing and drop to the labels.
const LEADER_BEARING = 215
const LABEL_Y = [158, 172, 186]

function point(radius: number, bearing: number): [number, number] {
  const rad = (bearing * Math.PI) / 180
  return [CX + radius * Math.sin(rad), CY - radius * Math.cos(rad)]
}

function sectorPoints(ring: number, aspect: number): string {
  const from = aspect * 45 - 22.5
  const to = aspect * 45 + 22.5
  const inner = RADII[ring]
  const outer = RADII[ring + 1]
  const pts = inner === 0 ? [point(0, 0)] : [point(inner, from), point(inner, to)]
  pts.push(point(outer, to), point(outer, from))
  return pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')
}

const COMPASS_LABELS: { label: string; bearing: number; dx?: number }[] = [
  { label: 'N', bearing: 0 },
  { label: 'E', bearing: 90 },
  { label: 'S', bearing: 180, dx: 4 },
  { label: 'W', bearing: 270 },
]

export function AspectRose({ elevations, aspects }: Pick<AvalancheProblem, 'elevations' | 'aspects'>): JSX.Element {
  const bands = new Set<ElevationBand>(elevations)
  const shownAspects = new Set(aspects.map((a) => a.toLowerCase()))
  const where = [
    ELEVATION_BANDS.filter((b) => bands.has(b.id))
      .map((b) => b.label)
      .join(', ') || 'No elevations',
    aspects.join(' ') || 'no aspects',
  ].join(' · ')

  return (
    <svg className={styles.rose} viewBox="0 0 160 194" role="img" aria-label={`Location: ${where}`}>
      {ELEVATION_BANDS.map((band, ring) =>
        COMPASS.map((aspect, i) => (
          <polygon
            key={`${band.id}-${aspect}`}
            points={sectorPoints(ring, i)}
            className={bands.has(band.id) && shownAspects.has(aspect) ? styles.roseOn : styles.roseOff}
          />
        )),
      )}
      {COMPASS_LABELS.map(({ label, bearing, dx = 0 }) => {
        const [x, y] = point(COMPASS_RADIUS, bearing)
        return (
          <text key={label} x={x + dx} y={y} className={styles.roseCompass} textAnchor="middle" dominantBaseline="central">
            {label}
          </text>
        )
      })}
      {ELEVATION_BANDS.map((band, ring) => {
        const [x, y] = point((RADII[ring] + RADII[ring + 1]) / 2, LEADER_BEARING)
        return (
          <g key={band.id} className={styles.roseLeader}>
            <circle cx={x} cy={y} r={1.8} />
            <line x1={x} y1={y + 1.8} x2={x} y2={LABEL_Y[ring]} />
            <text x={x + 4} y={LABEL_Y[ring]} dominantBaseline="central">
              {band.label}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

interface ScaleStep {
  key: string
  label: string
  on: boolean
}

function Scale({ title, steps, summary }: { title: string; steps: ScaleStep[]; summary: string }): JSX.Element {
  return (
    <div className={styles.scaleBlock}>
      <h6 className={styles.graphicTitle}>{title}</h6>
      <ul className={styles.scale} aria-label={`${title}: ${summary}`}>
        {steps.map((s) => (
          <li key={s.key} className={s.on ? styles.scaleOn : undefined}>
            <span className={styles.scaleRail} aria-hidden="true" />
            {s.label}
          </li>
        ))}
      </ul>
    </div>
  )
}

const SIZE_WORDS: Record<number, string> = { 1: 'Small', 2: 'Large', 3: 'Very large' }

// One avalanche problem as Avalanche Canada draws it: the forecaster's comment
// (plain text, from htmlToText), a rose of where it is, and its likelihood and
// size on their scales.
export function AvalancheProblemView({ problem }: { problem: AvalancheProblem }): JSX.Element {
  const { likelihoodRange: range, sizeMin, sizeMax } = problem
  const likelihoodSteps = LIKELIHOOD_SCALE.map((label, i) => ({
    key: label,
    label,
    on: range !== null && i >= range.min && i <= range.max,
  })).reverse()
  const sizeSteps = SIZE_SCALE.map((n) => ({
    key: String(n),
    label: SIZE_WORDS[n] ? `${n} ${SIZE_WORDS[n]}` : String(n),
    on: sizeMin !== null && sizeMax !== null && n >= Math.floor(sizeMin) && n <= Math.ceil(sizeMax),
  })).reverse()
  const sizeSummary =
    sizeMin === null || sizeMax === null
      ? 'not given'
      : sizeMin === sizeMax
        ? String(sizeMin)
        : `${sizeMin} to ${sizeMax}`

  return (
    <li className={styles.problem}>
      <strong>{problem.type}</strong>
      {problem.comment
        .split('\n')
        .filter((line) => line)
        .map((line, i) => (
          <p key={i} className={styles.problemComment}>
            {line}
          </p>
        ))}
      <div className={styles.problemGraphic}>
        <div>
          <h6 className={styles.graphicTitle}>Location</h6>
          <AspectRose elevations={problem.elevations} aspects={problem.aspects} />
        </div>
        <div className={styles.scales}>
          {range ? (
            <Scale title="Likelihood" steps={likelihoodSteps} summary={problem.likelihood ?? ''} />
          ) : (
            problem.likelihood && (
              <div className={styles.scaleBlock}>
                <h6 className={styles.graphicTitle}>Likelihood</h6>
                <p className={styles.note}>{problem.likelihood}</p>
              </div>
            )
          )}
          {sizeMin !== null && <Scale title="Size" steps={sizeSteps} summary={sizeSummary} />}
        </div>
      </div>
    </li>
  )
}
