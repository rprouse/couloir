import { useState } from 'react'
import styles from './SettingsPanel.module.css'
import { getStorage } from '../../storage/provider'
import { useRoutesStore } from '../../store/routes'
import { useTracksStore } from '../../store/tracks'
import { useWaypointsStore } from '../../store/waypoints'
import { usePhotosStore } from '../../store/photos'
import { useTagsStore } from '../../store/tags'
import { useAtesAreasStore } from '../../store/atesAreas'
import { backupFilename, estimateBackupBytes, writeBackup } from '../../features/backup/writeBackup'
import { openSaveTarget } from '../../features/backup/saveTarget'
import { formatBytes } from '../../utils/format'
import { debug } from '../../utils/debug'

type State =
  | { step: 'idle'; message?: string }
  | { step: 'confirm-export'; estimate: number }
  | { step: 'working'; label: string }

export function BackupSection(): JSX.Element {
  const [state, setState] = useState<State>({ step: 'idle' })

  const askExport = () =>
    setState({
      step: 'confirm-export',
      estimate: estimateBackupBytes({
        routes: useRoutesStore.getState().routes,
        tracks: useTracksStore.getState().tracks,
        waypoints: useWaypointsStore.getState().waypoints,
        photos: usePhotosStore.getState().photos,
        tags: useTagsStore.getState().tags,
        atesAreas: useAtesAreasStore.getState().areas,
      }),
    })

  const runExport = async () => {
    const filename = backupFilename(new Date())
    try {
      // Open the save dialog first, while the click still counts as a user gesture.
      const sink = await openSaveTarget(filename)
      if (!sink) {
        setState({ step: 'idle' })
        return
      }
      setState({ step: 'working', label: 'Exporting…' })
      const manifest = await writeBackup(getStorage(), sink)
      setState({ step: 'idle', message: `Saved ${filename} (${manifest.photo_count} photos).` })
    } catch (err) {
      debug('backup export failed', err)
      setState({ step: 'idle', message: `Export failed: ${String(err)}` })
    }
  }

  return (
    <div className={styles.column}>
      {state.step === 'idle' && (
        <>
          <div className={styles.row}>
            <button type="button" onClick={askExport}>Export backup…</button>
          </div>
          {state.message && <p role="status" className={styles.subtle}>{state.message}</p>}
        </>
      )}
      {state.step === 'confirm-export' && (
        <div className={styles.column}>
          <p className={styles.subtle}>{`Backup will be ~${formatBytes(state.estimate)}. Continue?`}</p>
          <div className={styles.row}>
            <button type="button" onClick={() => void runExport()}>Continue</button>
            <button type="button" onClick={() => setState({ step: 'idle' })}>Cancel</button>
          </div>
        </div>
      )}
      {state.step === 'working' && <p role="status" className={styles.subtle}>{state.label}</p>}
    </div>
  )
}
