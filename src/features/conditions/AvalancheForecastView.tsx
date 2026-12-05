import type { Loadable } from '../../store/conditions'
import {
  DANGER_LEVELS,
  ELEVATION_BANDS,
  ratingsForDay,
  type AvalancheForecast,
  type DangerRating,
} from './avalancheForecast'
import { longDayLabel } from './conditionsDays'
import styles from './Conditions.module.css'

interface Props {
  state: Loadable<AvalancheForecast | null>
  dayKey: string
}

function formatIssued(iso: string | null): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

function DangerBadge({ rating }: { rating: DangerRating | undefined }): JSX.Element {
  const level = rating ? DANGER_LEVELS[rating.value] : undefined
  if (!level) {
    return <span className={`${styles.danger} ${styles.dangerNone}`}>{rating?.label ?? 'No rating'}</span>
  }
  return (
    <span className={styles.danger} style={{ background: level.color, color: level.text }}>
      {level.level} - {level.label}
    </span>
  )
}

// The avalanche forecast covering a route, for one day: danger by elevation
// band, the problems, the highlights and advice, and a link to the full bulletin.
export function AvalancheForecastView({ state, dayKey }: Props): JSX.Element {
  if (state.status === 'idle') return <></>
  if (state.status === 'loading') return <p className={styles.note}>Loading the avalanche forecast…</p>
  if (state.status === 'error') {
    return <p className={styles.note}>Avalanche forecast unavailable: {state.error}</p>
  }
  const forecast = state.data
  if (!forecast) {
    return <p className={styles.note}>No avalanche forecast region covers this route's trailhead.</p>
  }

  const day = ratingsForDay(forecast, dayKey)
  const issued = formatIssued(forecast.issued)

  return (
    <div className={styles.block} data-testid="avalanche-forecast">
      <h4 className={styles.blockTitle}>Avalanche forecast</h4>
      <p className={styles.meta}>
        {forecast.title}
        {issued && <> · issued {issued}</>}
      </p>

      {forecast.message && <p className={styles.text}>{forecast.message}</p>}

      {day ? (
        <table className={styles.dangerTable} aria-label={`Danger ratings for ${longDayLabel(dayKey)}`}>
          <tbody>
            {ELEVATION_BANDS.map((band) => (
              <tr key={band.id}>
                <th scope="row">{band.label}</th>
                <td>
                  <DangerBadge rating={day.ratings[band.id]} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        forecast.days.length > 0 && (
          <p className={styles.note}>No danger rating issued for {longDayLabel(dayKey)} yet.</p>
        )
      )}

      {forecast.highlights && (
        <div className={styles.text}>
          {forecast.highlights.split('\n').map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      )}

      {forecast.problems.length > 0 && (
        <ul className={styles.problems} aria-label="Avalanche problems">
          {forecast.problems.map((p, i) => (
            <li key={i}>
              <strong>{p.type}</strong>
              <span className={styles.problemDetail}>
                {[
                  p.elevations.join(', '),
                  p.aspects.join(' '),
                  p.likelihood,
                  p.sizeMin && p.sizeMax ? `size ${Number(p.sizeMin)}–${Number(p.sizeMax)}` : null,
                ]
                  .filter((part) => part)
                  .join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      )}

      {forecast.advice.length > 0 && (
        <ul className={styles.advice} aria-label="Terrain and travel advice">
          {forecast.advice.map((a, i) => (
            <li key={i}>{a}</li>
          ))}
        </ul>
      )}

      {forecast.confidence && (
        <p className={styles.note}>
          Confidence: {forecast.confidence}
          {forecast.confidenceStatements.length > 0 && <> · {forecast.confidenceStatements.join(' ')}</>}
        </p>
      )}

      <p className={styles.credit}>
        Forecast © {forecast.owner}
        {forecast.url && (
          <>
            {' · '}
            <a href={forecast.url} target="_blank" rel="noopener noreferrer">
              Full forecast
            </a>
          </>
        )}
      </p>
    </div>
  )
}
