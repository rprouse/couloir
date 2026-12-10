import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import styles from './AddMenu.module.css'
import { SYMBOL_VIEWBOX } from '../../icons/symbolPaths'
import { uiIconPath, type UiIcon } from '../../icons/uiIcons'
import { ImportButton } from '../../features/import/ImportButton'
import { AddPhotoButton } from '../../features/photos/AddPhotoButton'
import type { DuplicateDecision, DuplicatePromptArgs } from '../../features/import/gpxImport'
import { FolderSelect } from '../../components/FolderSelect/FolderSelect'
import { useUiStore } from '../../store/ui'
import { DEFAULTS } from '../../types'

interface Props {
  promptDuplicate: (args: DuplicatePromptArgs) => Promise<DuplicateDecision>
}

// Matches the layer swatches in the Layers panel rows.
const ITEM_COLORS = {
  gpx: DEFAULTS.route.color,
  waypoint: '#FBBF24',
  photo: '#94A3B8',
} as const

function Icon({ icon, size }: { icon: UiIcon; size: number }): JSX.Element {
  return (
    <svg viewBox={SYMBOL_VIEWBOX} width={size} height={size} aria-hidden="true">
      <path d={uiIconPath(icon)} fill="currentColor" />
    </svg>
  )
}

function ItemContent({ icon, color, title, hint }: { icon: UiIcon; color: string; title: string; hint: string }): JSX.Element {
  return (
    <>
      <span className={styles.itemIcon} style={{ '--item-color': color } as CSSProperties}>
        <Icon icon={icon} size={18} />
      </span>
      <span className={styles.itemText}>
        <span className={styles.itemTitle}>{title}</span>
        <span className={styles.itemHint}>{hint}</span>
      </span>
    </>
  )
}

// "Add to library": one button opening Import GPX, Add Waypoint and Add Photo,
// with the folder new items go to. The popover stays mounted while closed
// (only hidden) so the file inputs inside survive the menu closing as the
// file picker opens.
export function AddMenu({ promptDuplicate }: Props): JSX.Element {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const popoverId = useId()
  const startWaypointPlacement = useUiStore((s) => s.startWaypointPlacement)
  const importFolderId = useUiStore((s) => s.importFolderId)
  const setImportFolderId = useUiStore((s) => s.setImportFolderId)

  const close = () => setOpen(false)

  useEffect(() => {
    if (!open) return
    popoverRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
    const onPointerDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  return (
    <div
      ref={wrapRef}
      className={styles.wrap}
      onKeyDown={(e) => {
        // The new-folder input handles its own Escape and marks it handled.
        if (e.key !== 'Escape' || !open || e.defaultPrevented) return
        e.preventDefault()
        setOpen(false)
        triggerRef.current?.focus()
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-controls={popoverId}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon icon="add" size={20} />
        Add to library
      </button>
      <div id={popoverId} ref={popoverRef} className={styles.popover} hidden={!open}>
        <ImportButton promptDuplicate={promptDuplicate} className={styles.item} onPick={close}>
          <ItemContent icon="upload_file" color={ITEM_COLORS.gpx} title="Import GPX" hint="Routes and tracks from a file" />
        </ImportButton>
        <button
          type="button"
          className={styles.item}
          onClick={() => {
            close()
            startWaypointPlacement()
          }}
        >
          <ItemContent icon="add_location_alt" color={ITEM_COLORS.waypoint} title="Add Waypoint" hint="Click the map to place it" />
        </button>
        <AddPhotoButton className={styles.item} onPick={close}>
          <ItemContent icon="add_a_photo" color={ITEM_COLORS.photo} title="Add Photo" hint="Pinned from its GPS or by hand" />
        </AddPhotoButton>
        <div className={styles.dest}>
          <Icon icon="folder" size={16} />
          <label htmlFor="import-folder">New items go to</label>
          <FolderSelect
            id="import-folder"
            value={importFolderId}
            onChange={setImportFolderId}
            label="New items go to"
            className={styles.folderPill}
          />
        </div>
      </div>
    </div>
  )
}
