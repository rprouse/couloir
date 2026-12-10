import { useRef, type ReactNode } from 'react'
import { sha256Hex } from '../../utils/hash'
import { parseGpx } from '../../utils/gpx'
import { useRoutesStore } from '../../store/routes'
import { useTracksStore } from '../../store/tracks'
import { resolveImportFolderId } from '../../store/folders'
import { getStorage } from '../../storage/provider'
import { importGpxFiles, type DuplicateDecision, type DuplicatePromptArgs } from './gpxImport'
import { showImportSummaryToast } from './importToast'

interface Props {
  promptDuplicate: (args: DuplicatePromptArgs) => Promise<DuplicateDecision>
  className?: string
  // Button content; defaults to the plain "Import GPX" label.
  children?: ReactNode
  // Called once the file picker has been asked to open, e.g. to close a menu.
  onPick?: () => void
}

export function ImportButton({ promptDuplicate, className, children, onPick }: Props): JSX.Element {
  const inputRef = useRef<HTMLInputElement | null>(null)

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => {
          inputRef.current?.click()
          onPick?.()
        }}
      >
        {children ?? 'Import GPX'}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".gpx,application/gpx+xml"
        multiple
        style={{ display: 'none' }}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          // Reset so picking the same file twice fires onChange again.
          e.target.value = ''
          void runImport(files, promptDuplicate)
        }}
      />
    </>
  )
}

// Exported separately so the FileDropzone path can call the same code.
export async function runImport(
  files: File[],
  promptDuplicate: (args: DuplicatePromptArgs) => Promise<DuplicateDecision>,
): Promise<void> {
  const summary = await importGpxFiles(files, {
    parseGpx,
    hashBytes: sha256Hex,
    lookupRouteByHash: (h) => getStorage().getRouteBySourceHash(h),
    lookupTrackByHash: (h) => getStorage().getTrackBySourceHash(h),
    saveRoute: useRoutesStore.getState().add,
    saveTrack: useTracksStore.getState().add,
    replaceRoute: useRoutesStore.getState().update,
    replaceTrack: useTracksStore.getState().update,
    promptDuplicate,
    folderId: resolveImportFolderId(),
  })
  showImportSummaryToast(summary)
}
