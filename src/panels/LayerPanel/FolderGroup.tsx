import { useState, type DragEvent, type MouseEvent } from 'react'
import styles from './FolderTree.module.css'
import type { Folder } from '../../types'
import { SYMBOL_VIEWBOX } from '../../icons/symbolPaths'
import { uiIconPath } from '../../icons/uiIcons'
import type { LibraryItem } from '../../features/folders/libraryItems'
import { folderSummary, type OffMapReason } from '../../features/folders/visibility'
import { EyeSwitch } from './EyeSwitch'
import { FolderNameInput } from './FolderNameInput'
import { ItemRow } from './ItemRow'

export interface FolderGroupActions {
  toggleExpanded: () => void
  setVisible: (visible: boolean) => void
  rename: (name: string) => void
  zoom: () => void
  showOnly: () => void
  showAll: () => void
  hideAll: () => void
  moveUp: () => void
  moveDown: () => void
  remove: () => void
  openItem: (item: LibraryItem) => void
  toggleItem: (item: LibraryItem) => void
  moveItem: (item: LibraryItem, folderId: string | null) => void
  moveItemToNewFolder: (item: LibraryItem, name: string) => void
  startDrag: (item: LibraryItem) => void
  endDrag: () => void
}

interface Props {
  /** null for the Unfiled group, which has no switch and can't be renamed, moved or deleted. */
  folder: Folder | null
  items: LibraryItem[]
  expanded: boolean
  isFirst: boolean
  isLast: boolean
  offMapReason: (item: LibraryItem) => OffMapReason | null
  /** The item being dragged in the tree, if any. */
  dragging: LibraryItem | null
  actions: FolderGroupActions
}

export function FolderGroup({ folder, items, expanded, isFirst, isLast, offMapReason, dragging, actions }: Props): JSX.Element {
  const [renaming, setRenaming] = useState(false)
  const [dropHover, setDropHover] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const name = folder ? folder.name : 'Unfiled'
  const summary = folderSummary(items, (item) => offMapReason(item) === null)
  const contentId = `folder-content-${folder?.id ?? 'unfiled'}`

  // Drop target for a dragged item from any other group. The whole group
  // (header and items) takes the drop, so collapsed folders do too.
  const folderId = folder?.id ?? null
  const accepts = dragging !== null && dragging.folder_id !== folderId
  const dragOver = (e: DragEvent<HTMLLIElement>) => {
    if (!accepts) return
    e.preventDefault()
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
    if (!dropHover) setDropHover(true)
  }
  const dragLeave = (e: DragEvent<HTMLLIElement>) => {
    // Moving between the group's own children fires dragleave too.
    if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return
    setDropHover(false)
  }
  const drop = (e: DragEvent<HTMLLIElement>) => {
    setDropHover(false)
    if (!accepts || dragging === null) return
    e.preventDefault()
    actions.moveItem(dragging, folderId)
    // The row remounts in its new group, so its dragend may never fire.
    actions.endDrag()
  }
  const highlighted = accepts && dropHover

  // Runs a menu action and closes the menu.
  const menuAction = (action: () => void) => (e: MouseEvent<HTMLButtonElement>) => {
    const details = e.currentTarget.closest('details')
    if (details) details.open = false
    action()
  }

  return (
    <li
      className={highlighted ? `${styles.group} ${styles.dropTarget}` : styles.group}
      data-folder={folder?.id ?? 'unfiled'}
      data-drop-target={highlighted || undefined}
      onDragOver={dragOver}
      onDragEnter={dragOver}
      onDragLeave={dragLeave}
      onDrop={drop}
    >
      <div className={folder && !folder.visible ? `${styles.folderRow} ${styles.dim}` : styles.folderRow}>
        <button
          type="button"
          className={styles.chevron}
          aria-expanded={expanded}
          aria-controls={contentId}
          aria-label={expanded ? `Collapse ${name}` : `Expand ${name}`}
          onClick={actions.toggleExpanded}
        >
          <svg
            viewBox={SYMBOL_VIEWBOX} width="16" height="16" aria-hidden="true"
            className={expanded ? styles.chevronOpen : undefined}
          >
            <path d={uiIconPath('chevron_right')} fill="currentColor" />
          </svg>
        </button>

        {renaming && folder ? (
          <FolderNameInput
            initial={folder.name}
            label="Folder name"
            onSave={(n) => { setRenaming(false); actions.rename(n) }}
            onCancel={() => setRenaming(false)}
          />
        ) : (
          <button type="button" className={styles.folderName} onClick={actions.toggleExpanded}>
            {name}
          </button>
        )}

        <span className={styles.count} data-count={summary.total}>
          {summary.shown === summary.total ? summary.total : `${summary.shown} of ${summary.total}`}
        </span>

        {folder ? (
          <EyeSwitch on={folder.visible} label={`Show ${name} on map`} onToggle={() => actions.setVisible(!folder.visible)} />
        ) : (
          <span className={styles.eyeSpacer} aria-hidden="true" />
        )}

        <details className={styles.menu}>
          <summary aria-label={`${name} actions`} title={`${name} actions`}>
            <svg viewBox={SYMBOL_VIEWBOX} width="16" height="16" aria-hidden="true">
              <path d={uiIconPath('more_horiz')} fill="currentColor" />
            </svg>
          </summary>
          <div className={styles.popover} role="menu">
            {folder && <button type="button" role="menuitem" onClick={menuAction(() => setRenaming(true))}>Rename</button>}
            <button type="button" role="menuitem" onClick={menuAction(actions.zoom)} disabled={items.length === 0}>
              Zoom to folder
            </button>
            {folder && <button type="button" role="menuitem" onClick={menuAction(actions.showOnly)}>Show only this folder</button>}
            <button type="button" role="menuitem" onClick={menuAction(actions.showAll)} disabled={items.length === 0}>
              Show all items
            </button>
            <button type="button" role="menuitem" onClick={menuAction(actions.hideAll)} disabled={items.length === 0}>
              Hide all items
            </button>
            {folder && (
              <>
                <button type="button" role="menuitem" onClick={menuAction(actions.moveUp)} disabled={isFirst}>Move up</button>
                <button type="button" role="menuitem" onClick={menuAction(actions.moveDown)} disabled={isLast}>Move down</button>
                <button
                  type="button" role="menuitem" className={styles.danger}
                  onClick={menuAction(() => setConfirmingDelete(true))}
                >
                  Delete folder
                </button>
              </>
            )}
          </div>
        </details>
      </div>

      {confirmingDelete && folder && (
        <div className={styles.confirm} role="alertdialog" aria-label={`Delete ${name}`}>
          <span>{`Delete “${name}”? Its ${items.length} item${items.length === 1 ? '' : 's'} move to Unfiled.`}</span>
          <button type="button" className={styles.danger} onClick={() => { setConfirmingDelete(false); actions.remove() }}>
            Delete
          </button>
          <button type="button" onClick={() => setConfirmingDelete(false)}>Cancel</button>
        </div>
      )}

      {expanded && (
        <div id={contentId} className={styles.content}>
          {summary.mixed && (
            <div className={styles.bulk}>
              <button type="button" onClick={actions.showAll}>Show all</button>
              <button type="button" onClick={actions.hideAll}>Hide all</button>
            </div>
          )}
          {items.length === 0 ? (
            <p className={styles.empty}>Empty. Drag items here, or use their Move button.</p>
          ) : (
            <ul className={styles.items} aria-label={`${name} items`}>
              {items.map((item) => (
                <ItemRow
                  key={`${item.type}:${item.id}`}
                  item={item}
                  offMap={offMapReason(item)}
                  onOpen={() => actions.openItem(item)}
                  onToggle={() => actions.toggleItem(item)}
                  onMove={(folderId) => actions.moveItem(item, folderId)}
                  onMoveToNewFolder={(name) => actions.moveItemToNewFolder(item, name)}
                  onDragStart={() => actions.startDrag(item)}
                  onDragEnd={actions.endDrag}
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  )
}
