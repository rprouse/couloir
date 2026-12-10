import { useState } from 'react'
import styles from './FolderSelect.module.css'
import { useFoldersStore } from '../../store/folders'
import { debug } from '../../utils/debug'

const NEW_FOLDER = '__new__'
const UNFILED = ''

interface Props {
  value: string | null
  onChange: (folderId: string | null) => void
  // Accessible name, e.g. "Folder" or "New items go to".
  label: string
  id?: string
  // Extra class for the select, e.g. a compact pill.
  className?: string
}

// Unfiled, the folders, and "New folder…", which asks for a name inline,
// creates the folder and selects it.
export function FolderSelect({ value, onChange, label, id, className }: Props): JSX.Element {
  const folders = useFoldersStore((s) => s.folders)
  const [naming, setNaming] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  // A value naming a folder that's gone reads as Unfiled.
  const selected = value !== null && folders.some((f) => f.id === value) ? value : UNFILED

  const create = async () => {
    const trimmed = name.trim()
    if (trimmed === '') {
      setNaming(false)
      return
    }
    try {
      const folder = await useFoldersStore.getState().create(trimmed)
      setNaming(false)
      setName('')
      setError(null)
      onChange(folder.id)
    } catch (err) {
      debug('folder create failed', err)
      setError("Couldn't create the folder. Check the connection to the server.")
    }
  }

  if (naming) {
    return (
      <span className={styles.wrap}>
        <input
          id={id}
          className={styles.input}
          aria-label="New folder name"
          placeholder="Folder name"
          value={name}
          autoFocus
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void create()
            } else if (e.key === 'Escape') {
              e.preventDefault()
              setNaming(false)
              setName('')
            }
          }}
        />
        <button type="button" className={styles.button} onClick={() => void create()}>Add</button>
        <button type="button" className={styles.button} onClick={() => { setNaming(false); setName('') }}>
          Cancel
        </button>
        {error && <span className={styles.error} role="alert">{error}</span>}
      </span>
    )
  }

  return (
    <select
      id={id}
      className={className ? `${styles.select} ${className}` : styles.select}
      aria-label={label}
      value={selected}
      onChange={(e) => {
        const next = e.target.value
        if (next === NEW_FOLDER) setNaming(true)
        else onChange(next === UNFILED ? null : next)
      }}
    >
      <option value={UNFILED}>Unfiled</option>
      {folders.map((f) => (
        <option key={f.id} value={f.id}>{f.name}</option>
      ))}
      <option value={NEW_FOLDER}>New folder…</option>
    </select>
  )
}

/** A folder's name for display, or "Unfiled". */
export function useFolderName(folderId: string | null): string {
  return useFoldersStore((s) => (folderId === null ? null : s.folders.find((f) => f.id === folderId)?.name)) ?? 'Unfiled'
}
