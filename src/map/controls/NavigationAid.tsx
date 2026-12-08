import { useEffect, useState } from 'react'
import styles from './NavigationAid.module.css'
import { useMap } from '../../hooks/useMap'
import { useUiStore } from '../../store/ui'
import { formatCoordinate, readNavigation, type NavigationReading } from '../navigation'
import { formatBearing, formatElevationM } from '../../utils/format'
import { copyText } from '../../utils/clipboard'
import { MOBILE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery'

// Live reading for the map centre. Updates at most once per animation frame
// while the map moves, and again on idle so the elevation fills in once the
// DEM tile under the centre has loaded.
function useNavigationReading(): NavigationReading | null {
  const map = useMap()
  const [reading, setReading] = useState<NavigationReading | null>(null)
  useEffect(() => {
    if (!map) {
      setReading(null)
      return
    }
    let frame: number | null = null
    const update = () => {
      frame = null
      setReading(readNavigation(map))
    }
    const schedule = () => {
      if (frame === null) frame = requestAnimationFrame(update)
    }
    update()
    map.on('move', schedule)
    map.on('idle', schedule)
    return () => {
      map.off('move', schedule)
      map.off('idle', schedule)
      if (frame !== null) cancelAnimationFrame(frame)
    }
  }, [map])
  return reading
}

const COPIED_MS = 1500

// Collapses to a chip showing only the elevation, so it takes less of the map
// (collapsed by default on mobile). Tapping the chip expands it again.
function Readout() {
  const reading = useNavigationReading()
  const isMobile = useMediaQuery(MOBILE_QUERY)
  const storedCollapsed = useUiStore((s) => s.navigationAidCollapsed)
  const setCollapsed = useUiStore((s) => s.setNavigationAidCollapsed)
  const collapsed = storedCollapsed ?? isMobile

  if (!reading) return null

  if (collapsed) {
    return (
      <button
        type="button"
        className={`${styles.readout} ${styles.chip}`}
        aria-expanded={false}
        aria-label="Show map centre readout"
        title="Show map centre readout"
        onClick={() => setCollapsed(false)}
      >
        <span className={styles.chipLabel}>Elev</span>
        <span>{formatElevation(reading)}</span>
        <span className={styles.chevron} aria-hidden="true">▾</span>
      </button>
    )
  }

  return (
    <div className={`${styles.readout} ${styles.expanded}`}>
      <CopyArea reading={reading} />
      <button
        type="button"
        className={styles.collapse}
        aria-expanded={true}
        aria-label="Hide map centre readout"
        title="Hide map centre readout"
        onClick={() => setCollapsed(true)}
      >
        <span aria-hidden="true">▴</span>
      </button>
    </div>
  )
}

// Clicking the values copies the centre as "lat, lng", the order mapping
// apps accept when pasted.
function CopyArea({ reading }: { reading: NavigationReading }) {
  const [status, setStatus] = useState<string | null>(null)

  useEffect(() => {
    if (status === null) return
    const timer = setTimeout(() => setStatus(null), COPIED_MS)
    return () => clearTimeout(timer)
  }, [status])

  const copy = () => {
    const text = `${formatCoordinate(reading.lat)}, ${formatCoordinate(reading.lng)}`
    copyText(text)
      .then((ok) => setStatus(ok ? 'Copied lat, lng' : 'Copy failed'))
      .catch(() => setStatus('Copy failed'))
  }

  return (
    <div
      className={styles.copyArea}
      role="button"
      tabIndex={0}
      title="Copy lat, lng"
      aria-label="Copy lat, lng"
      onClick={copy}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          copy()
        }
      }}
    >
      <ReadoutValues reading={reading} />
      <div className={styles.status} aria-live="polite">
        {status}
      </div>
    </div>
  )
}

function formatElevation(reading: NavigationReading): string {
  return reading.elevationM === null ? '—' : formatElevationM(reading.elevationM)
}

function ReadoutValues({ reading }: { reading: NavigationReading }) {
  return (
    <dl className={styles.values} aria-label="Map centre">
      <dt>Lat</dt>
      <dd>{formatCoordinate(reading.lat)}</dd>
      <dt>Lng</dt>
      <dd>{formatCoordinate(reading.lng)}</dd>
      <dt>Elev</dt>
      <dd title={reading.elevationM === null ? 'Turn on 3D terrain to read elevation' : undefined}>
        {formatElevation(reading)}
      </dd>
      <dt>Bearing</dt>
      <dd>{formatBearing(reading.bearingDeg)}</dd>
    </dl>
  )
}

export function NavigationAid() {
  const enabled = useUiStore((s) => s.navigationAidEnabled)
  if (!enabled) return null
  return (
    <>
      <div className={styles.crosshair} data-testid="map-crosshair" aria-hidden="true" />
      <Readout />
    </>
  )
}
