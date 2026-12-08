import { useEffect, useMemo } from 'react'
import type { LineStringZ } from '../../types'
import { ElevationProfile } from '../../components/ElevationProfile/ElevationProfile'
import { useSlopeProfileStore } from '../../store/slopeProfile'
import { useUiStore } from '../../store/ui'
import { SLOPE_BANDS } from '../../map/slope/slopeBands'
import { formatDistanceKm } from '../../utils/format'
import { STEEP_SLOPE_DEG, summarizeSlope } from './slopeProfile'
import shared from '../../panels/DetailPanel/DetailPanel.shared.module.css'
import styles from './SlopeProfileSection.module.css'

interface Props {
  entityId: string
  geojson: LineStringZ
}

// The elevation profile of a route or track, shaded by the slope of the
// terrain under the line, with a "how much avalanche terrain" summary and the
// switch that colours the line on the map.
export function SlopeProfileSection({ entityId, geojson }: Props): JSX.Element {
  const load = useSlopeProfileStore((s) => s.load)
  const clear = useSlopeProfileStore((s) => s.clear)
  const loadedId = useSlopeProfileStore((s) => s.entityId)
  const loadedGeojson = useSlopeProfileStore((s) => s.geojson)
  const status = useSlopeProfileStore((s) => s.status)
  const samples = useSlopeProfileStore((s) => s.samples)
  const error = useSlopeProfileStore((s) => s.error)
  const colorLine = useSlopeProfileStore((s) => s.colorLine)
  const setColorLine = useSlopeProfileStore((s) => s.setColorLine)

  const canSample = geojson.coordinates.length >= 2
  useEffect(() => {
    if (canSample) void load(entityId, geojson)
  }, [load, entityId, geojson, canSample])
  // Out of memory when the panel changes line or switches to something else.
  // Closing the panel with the line coloured leaves it on the map (the panel
  // covers most of a phone screen), until another line opens; SlopeLineLayer
  // drops it if the line is deleted, hidden or changed meanwhile.
  useEffect(
    () => () => {
      const closed = useUiStore.getState().panel.mode === 'idle'
      if (closed && useSlopeProfileStore.getState().colorLine) return
      clear()
    },
    [clear, entityId],
  )

  const current = loadedId === entityId && loadedGeojson === geojson
  const ready = current && status === 'ready'
  const summary = useMemo(() => (ready ? summarizeSlope(samples) : null), [ready, samples])

  return (
    <section className={shared.section}>
      <h3>Elevation profile</h3>
      <ElevationProfile geojson={geojson} slope={ready ? samples : undefined} />
      {canSample && (
        <>
          {current && status === 'loading' && <p className={styles.note}>Measuring slope…</p>}
          {current && status === 'error' && (
            <p className={styles.note}>Slope unavailable: {error}</p>
          )}
          {summary && (
            <p className={styles.summary} data-testid="slope-summary">
              {summary.maxDeg === null
                ? 'No terrain data under this line.'
                : `${summary.steepMeters > 0 ? formatDistanceKm(summary.steepMeters) : 'None'} at ${STEEP_SLOPE_DEG}°+ · max ${Math.round(summary.maxDeg)}°`}
            </p>
          )}
          {ready && (
            <ul className={styles.legend} aria-label="Slope bands">
              {SLOPE_BANDS.map((band) => (
                <li key={band.label}>
                  <i className={styles.swatch} style={{ background: band.color }} />
                  {band.label}
                </li>
              ))}
            </ul>
          )}
          <label className={styles.toggle}>
            <input
              type="checkbox"
              role="switch"
              checked={colorLine}
              onChange={(e) => setColorLine(e.target.checked)}
            />
            <span>Colour line by slope on the map</span>
          </label>
        </>
      )}
    </section>
  )
}
