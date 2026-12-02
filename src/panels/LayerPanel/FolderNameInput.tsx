import { useState } from 'react'
import styles from './FolderTree.module.css'

interface Props {
  initial?: string
  label: string
  onSave: (name: string) => void
  onCancel: () => void
}

// Inline folder name field: Enter or leaving the field saves a non-blank
// name, Escape cancels.
export function FolderNameInput({ initial = '', label, onSave, onCancel }: Props): JSX.Element {
  const [value, setValue] = useState(initial)
  const commit = () => {
    const name = value.trim()
    if (name === '') onCancel()
    else onSave(name)
  }
  return (
    <input
      className={styles.nameInput}
      aria-label={label}
      value={value}
      autoFocus
      maxLength={80}
      onChange={(e) => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          commit()
        } else if (e.key === 'Escape') {
          e.preventDefault()
          onCancel()
        }
      }}
    />
  )
}
