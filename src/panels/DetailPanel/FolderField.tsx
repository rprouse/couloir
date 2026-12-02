import styles from './DetailPanel.module.css'
import shared from './DetailPanel.shared.module.css'
import { FolderSelect, useFolderName } from '../../components/FolderSelect/FolderSelect'

// The Folder section of the detail panels: the folder's name in view mode, a
// picker (with "New folder…") in edit and create mode.

export function FolderView({ folderId }: { folderId: string | null }): JSX.Element {
  const name = useFolderName(folderId)
  return (
    <section className={shared.section}>
      <h3>Folder</h3>
      <p className={styles.subtle}>{name}</p>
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
