import { useState, type DragEvent, type MouseEvent } from 'react'
import styles from './FolderTree.module.css'
import { SYMBOL_VIEWBOX } from '../../icons/symbolPaths'
import { uiIconPath } from '../../icons/uiIcons'
import { useFoldersStore } from '../../store/folders'
import { WaypointBadge } from '../../icons/WaypointBadge'
import { PHOTO_DOT_COLOR } from '../../map/layers/layerStyles'
import type { ItemMarker, LibraryItem } from '../../features/folders/libraryItems'
import type { OffMapReason } from '../../features/folders/visibility'
import { EyeSwitch } from './EyeSwitch'
import { FolderNameInput } from './FolderNameInput'

const TYPE_LABEL = { route: 'Route', track: 'Track', waypoint: 'Waypoint', photo: 'Photo' } as const

const REASON_TEXT: Record<OffMapReason, string> = {
  category: 'Not on the map: this layer is switched off',
  folder: 'Not on the map: the folder is switched off',
  hidden: 'Not on the map: switched off',
  tag: 'Not on the map: hidden by the tag filter',
}

interface Props {
  item: LibraryItem
  offMap: OffMapReason | null
  onOpen: () => void
  onToggle: () => void
  /** Files the item into a folder (null = Unfiled). */
  onMove: (folderId: string | null) => void
  /** Creates a folder with this name and files the item into it. */
  onMoveToNewFolder: (name: string) => void
  /** Drag and drop between folders: the tree tracks the dragged item. */
  onDragStart: () => void
  onDragEnd: () => void
}

export function ItemRow({
  item, offMap, onOpen, onToggle, onMove, onMoveToNewFolder, onDragStart, onDragEnd,
}: Props): JSX.Element {
  const name = item.name.trim() === '' ? `Untitled ${TYPE_LABEL[item.type].toLowerCase()}` : item.name
  const [naming, setNaming] = useState(false)
  const startDrag = (e: DragEvent<HTMLLIElement>) => {
    // Firefox won't start a drag without data; the drop reads the tree's
    // state, not this.
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', name)
    }
    onDragStart()
  }
  return (
    <li
      className={offMap ? `${styles.item} ${styles.dim}` : styles.item}
      data-item={`${item.type}:${item.id}`}
      title={offMap ? REASON_TEXT[offMap] : undefined}
      draggable={!naming}
      onDragStart={startDrag}
      onDragEnd={onDragEnd}
    >
      <Marker marker={item.marker} label={TYPE_LABEL[item.type]} />
      {naming ? (
        <FolderNameInput
          label="New folder name"
          onSave={(n) => { setNaming(false); onMoveToNewFolder(n) }}
          onCancel={() => setNaming(false)}
        />
      ) : (
        <button type="button" className={styles.itemName} onClick={onOpen}>
          {name}
        </button>
      )}
      <MoveMenu itemName={name} folderId={item.folder_id} onMove={onMove} onNewFolder={() => setNaming(true)} />
      <EyeSwitch on={!item.hidden} label={`Show ${name} on map`} onToggle={onToggle} />
    </li>
  )
}

interface MoveMenuProps {
  itemName: string
  folderId: string | null
  onMove: (folderId: string | null) => void
  onNewFolder: () => void
}

// "Move to": every other folder, Unfiled (when filed) and New folder…. The
// way to file an item on a phone or from the keyboard, where drag and drop
// doesn't reach.
function MoveMenu({ itemName, folderId, onMove, onNewFolder }: MoveMenuProps): JSX.Element {
  const folders = useFoldersStore((s) => s.folders)
  const choose = (action: () => void) => (e: MouseEvent<HTMLButtonElement>) => {
    const details = e.currentTarget.closest('details')
    if (details) details.open = false
    action()
  }
  return (
    <details className={`${styles.menu} ${styles.moveMenu}`}>
      <summary aria-label={`Move ${itemName}`} title="Move to folder">
        <svg viewBox={SYMBOL_VIEWBOX} width="16" height="16" aria-hidden="true">
          <path d={uiIconPath('drive_file_move')} fill="currentColor" />
        </svg>
      </summary>
      <div className={styles.popover} role="menu" aria-label={`Move ${itemName} to`}>
        <span className={styles.menuHeading}>Move to</span>
        {folders.filter((f) => f.id !== folderId).map((f) => (
          <button key={f.id} type="button" role="menuitem" onClick={choose(() => onMove(f.id))}>
            {f.name}
          </button>
        ))}
        {folderId !== null && (
          <button type="button" role="menuitem" onClick={choose(() => onMove(null))}>Unfiled</button>
        )}
        <button type="button" role="menuitem" onClick={choose(onNewFolder)}>New folder…</button>
      </div>
    </details>
  )
}

function Marker({ marker, label }: { marker: ItemMarker; label: string }): JSX.Element {
  switch (marker.kind) {
    case 'route':
    case 'track':
      // Routes are dashed and tracks dotted, as on the map.
      return (
        <svg className={styles.marker} viewBox="0 0 16 16" role="img" aria-label={label}>
          <line
            x1="1" y1="8" x2="15" y2="8"
            stroke={marker.color}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={marker.kind === 'route' ? '4 3' : '0.5 3.5'}
          />
        </svg>
      )
    case 'waypoint':
      return <WaypointBadge icon={marker.icon} color={marker.color} size={16} label={label} />
    case 'photo':
      return (
        <svg className={styles.marker} viewBox="0 0 16 16" role="img" aria-label={label}>
          <circle cx="8" cy="8" r="4" fill={PHOTO_DOT_COLOR} stroke="var(--color-photo-frame)" strokeWidth="1.5" />
        </svg>
      )
  }
}
