import { useEffect, useState } from 'react'
import styles from './TerrainReadout.module.css'
import { ATES_CLASS_LABELS, ATES_CLASSES, type AtesClass } from '../../types'
import { ATES_CLASS_COLORS } from '../../map/layers/layerStyles'
import { slopeColor } from '../slopeProfile/slopeProfile'
import { formatElevation } from '../aspectSummary/aspectSummary'
import { copyText } from '../../utils/clipboard'
import { demCellSizeM, describeAspect, formatLatLng, type TerrainAtPoint } from './terrainAtPoint'

export type TerrainReadoutStatus = 'loading' | 'ready' | 'nodata' | 'error'

// ATES zone under the point. Strings come from an imported file, so they're
// only ever rendered as React text.
export interface AtesZoneAtPoint {
  areaName: string
  ates: string
  description: string
}

export interface TerrainReadoutProps {
  status: TerrainReadoutStatus
  terrain: TerrainAtPoint | null
  lat: number
  lng: number
  atesZone: AtesZoneAtPoint | null
}

const COPIED_MS = 1500

// Popup body for a tap on empty map: the terrain there, from the DEM.
export function TerrainReadout({ status, terrain, lat, lng, atesZone }: TerrainReadoutProps) {
  return (
    <div className={styles.root}>
      {status === 'loading' && <p className={styles.message}>Reading terrain…</p>}
      {status === 'nodata' && <p className={styles.message}>No elevation data here.</p>}
      {status === 'error' && <p className={styles.message}>Couldn't read the terrain here.</p>}
      {status === 'ready' && terrain && <TerrainValues terrain={terrain} />}
      {atesZone && <AtesZoneRow zone={atesZone} />}
      <CoordinatesRow lat={lat} lng={lng} />
      {status === 'ready' && (
        <p className={styles.note}>
          From a ~{demCellSizeM(lat)} m elevation grid: short steep rolls read gentler.
        </p>
      )}
    </div>
  )
}

function TerrainValues({ terrain }: { terrain: TerrainAtPoint }) {
  const aspect = describeAspect(terrain.aspectDeg, terrain.slopeDeg)
  return (
    <dl className={styles.values} aria-label="Terrain at this point">
      <dt>Elevation</dt>
      <dd>{formatElevation(terrain.elevationM)}</dd>
      <dt>Slope</dt>
      <dd>
        <span
          className={styles.swatch}
          style={{ backgroundColor: slopeColor(terrain.slopeDeg) ?? undefined }}
          data-testid="slope-swatch"
          aria-hidden="true"
        />
        {Math.round(terrain.slopeDeg)}°
      </dd>
      <dt>Aspect</dt>
      <dd>
        {aspect ? (
          <>
            <span
              className={styles.swatch}
              style={{ backgroundColor: aspect.color }}
              data-testid="aspect-swatch"
              aria-hidden="true"
            />
            {aspect.label}
          </>
        ) : (
          'Flat'
        )}
      </dd>
    </dl>
  )
}

function AtesZoneRow({ zone }: { zone: AtesZoneAtPoint }) {
  const ates = (ATES_CLASSES as readonly string[]).includes(zone.ates) ? (zone.ates as AtesClass) : null
  return (
    <div className={styles.ates}>
      <div className={styles.atesLabel}>
        {ates && (
          <span
            className={styles.swatch}
            style={{ backgroundColor: ATES_CLASS_COLORS[ates] }}
            aria-hidden="true"
          />
        )}
        {ates ? ATES_CLASS_LABELS[ates] : 'ATES zone'}
      </div>
      {zone.areaName && <div className={styles.subtle}>{zone.areaName}</div>}
      {zone.description && <p className={styles.description}>{zone.description}</p>}
    </div>
  )
}

function CoordinatesRow({ lat, lng }: { lat: number; lng: number }) {
  const [status, setStatus] = useState<string | null>(null)
  const text = formatLatLng(lat, lng)

  useEffect(() => {
    if (status === null) return
    const timer = setTimeout(() => setStatus(null), COPIED_MS)
    return () => clearTimeout(timer)
  }, [status])

  const copy = () => {
    copyText(text)
      .then((ok) => setStatus(ok ? 'Copied' : "Couldn't copy"))
      .catch(() => setStatus("Couldn't copy"))
  }

  return (
    <div className={styles.coords}>
      <span className={styles.mono}>{text}</span>
      <button type="button" className={styles.copy} onClick={copy} aria-label="Copy lat, lng">
        {status ?? 'Copy'}
      </button>
    </div>
  )
}
