import styles from './FolderTree.module.css'
import { SYMBOL_VIEWBOX } from '../../icons/symbolPaths'
import { uiIconPath } from '../../icons/uiIcons'

interface Props {
  on: boolean
  // Accessible name, e.g. "Show Island Lake on map".
  label: string
  onToggle: () => void
  disabled?: boolean
}

// The map switch for a folder or an item: an eye that is open when on.
export function EyeSwitch({ on, label, onToggle, disabled = false }: Props): JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      title={label}
      className={on ? styles.eye : `${styles.eye} ${styles.eyeOff}`}
      onClick={onToggle}
      disabled={disabled}
    >
      <svg viewBox={SYMBOL_VIEWBOX} width="16" height="16" aria-hidden="true">
        <path d={uiIconPath(on ? 'visibility' : 'visibility_off')} fill="currentColor" />
      </svg>
    </button>
  )
}
