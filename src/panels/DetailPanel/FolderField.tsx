import { useState } from 'react'
import styles from './DetailPanel.module.css'
import shared from './DetailPanel.shared.module.css'
import type { EntityType } from '../../types'
import { FolderSelect } from '../../components/FolderSelect/FolderSelect'
import { moveToFolder } from '../../features/folders/folderActions'
import { debug } from '../../utils/debug'

// The Folder section of the detail panels. In view mode the picker files the
// item straight away (no Edit → Save); in edit and create mode it is part of
// the form and saved with it.

interface ViewProps {
  entityType: EntityType
  entityId: string
  folderId: string | null
}

export function FolderView({ entityType, entityId, folderId }: ViewProps): JSX.Element {
  const [error, setError] = useState<string | null>(null)
  const move = (next: string | null) => {
    setError(null)
    moveToFolder(entityType, entityId, next).catch((err: unknown) => {
      debug('move to folder failed', err)
      setError("Couldn't move it. Check the connection to the server and try again.")
    })
  }
  return (
    <section className={shared.section}>
      <h3>Folder</h3>
      <FolderSelect value={folderId} onChange={move} label="Folder" />
      {error && <p className={styles.folderError} role="alert">{error}</p>}
    </section>
  )
}

interface EditProps {
  value: string | null
  onChange: (folderId: string | null) => void
}

export function FolderEdit({ value, onChange }: EditProps): JSX.Element {
  return (
    <section className={shared.section}>
      <h3>Folder</h3>
      <FolderSelect value={value} onChange={onChange} label="Folder" />
    </section>
  )
}
