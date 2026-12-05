import { useMemo } from 'react'
import type { LineStringZ } from '../../types'
import { useSlopeProfileStore } from '../../store/slopeProfile'
import { useSettingsStore } from '../../store/settings'
import { ASPECT_MIN_SLOPE_DEG } from '../../map/slope/aspectBands'
import { formatDistanceKm } from '../../utils/format'
import { AspectRose } from './AspectRose'
import { describeAspects, formatElevation, summarizeAspects } from './aspectSummary'
import shared from '../../panels/DetailPanel/DetailPanel.shared.module.css'
import styles from './AspectSummarySection.module.css'

interface Props {
  entityId: string
  geojson: LineStringZ
}

// Aspects and elevation bands the line crosses on slopes 12°+, to read against
// a bulletin's rose. Uses the samples SlopeProfileSection loads; until they're
// ready (or when they fail) it shows nothing, as the profile reports that.
export function AspectSummarySection({ entityId, geojson }: Props): JSX.Element | null {
  const loadedId = useSlopeProfileStore((s) => s.entityId)
  const loadedGeojson = useSlopeProfileStore((s) => s.geojson)
  const status = useSlopeProfileStore((s) => s.status)
  const samples = useSlopeProfileStore((s) => s.samples)
  const band = useSettingsStore((s) => s.treelineBand)

  const ready = loadedId === entityId && loadedGeojson === geojson && status === 'ready'
  const summary = useMemo(() => (ready ? summarizeAspects(samples, band) : null), [ready, samples, band])
  if (!summary) return null
  const description = describeAspects(summary)

  return (
    <section className={shared.section}>
      <h3>Aspect and elevation</h3>
      {description === null ? (
        <p className={styles.note} data-testid="aspect-summary">
          No slopes {ASPECT_MIN_SLOPE_DEG}°+ under this line.
        </p>
      ) : (
        <>
          <AspectRose
            summary={summary}
            label={`Aspect and elevation rose: ${formatDistanceKm(summary.totalM)} on slopes ${ASPECT_MIN_SLOPE_DEG}°+, ${description}`}
          />
          <p className={styles.summary} data-testid="aspect-summary">
            {formatDistanceKm(summary.totalM)} on slopes {ASPECT_MIN_SLOPE_DEG}°+ · {description}
          </p>
          <ul className={styles.legend} aria-label="Elevation bands">
            <li>Centre: alpine, {formatElevation(band.highM)}+</li>
            <li>
              Middle: treeline, {formatElevation(band.lowM)}–{formatElevation(band.highM)}
            </li>
            <li>Outer: below treeline</li>
          </ul>
          <p className={styles.note}>
            Brighter cells hold more of the line. Treeline elevations are in Settings.
          </p>
        </>
      )}
    </section>
  )
}
