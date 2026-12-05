import { useEffect, useState } from 'react'
import { getDemSampler } from '../../map/dem'
import { debug } from '../../utils/debug'
import { readTerrainAt, type TerrainAtPoint } from './terrainAtPoint'
import { TerrainReadout, type AtesZoneAtPoint, type TerrainReadoutStatus } from './TerrainReadout'

export interface TerrainAtPointReadoutProps {
  lat: number
  lng: number
  atesZone: AtesZoneAtPoint | null
}

// Reads the terrain at a point and shows it. Unmounting (the popup closing,
// or a new tap replacing it) aborts the read.
export function TerrainAtPointReadout({ lat, lng, atesZone }: TerrainAtPointReadoutProps) {
  const [status, setStatus] = useState<TerrainReadoutStatus>('loading')
  const [terrain, setTerrain] = useState<TerrainAtPoint | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    setStatus('loading')
    setTerrain(null)
    readTerrainAt(lng, lat, getDemSampler(), controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        setTerrain(result)
        setStatus(result ? 'ready' : 'nodata')
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        debug('terrain at point failed', err)
        setStatus('error')
      })
    return () => controller.abort()
  }, [lat, lng])

  return <TerrainReadout status={status} terrain={terrain} lat={lat} lng={lng} atesZone={atesZone} />
}
