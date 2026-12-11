import { forwardRef } from 'react'
import styles from './CloseButton.module.css'
import { SYMBOL_VIEWBOX } from '../../icons/symbolPaths'
import { uiIconPath } from '../../icons/uiIcons'

interface Props {
  onClick: () => void
  // Accessible name and tooltip.
  label?: string
  // Placement from the host (e.g. pinned to a panel's top-right corner).
  className?: string
}

// The close control every panel and dialog uses: a square red button with an X,
// at the top right of what it closes.
export const CloseButton = forwardRef<HTMLButtonElement, Props>(function CloseButton(
  { onClick, label = 'Close', className },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      className={className ? `${styles.close} ${className}` : styles.close}
      onClick={onClick}
      aria-label={label}
      title={label}
    >
      <svg viewBox={SYMBOL_VIEWBOX} width="20" height="20" aria-hidden="true">
        <path d={uiIconPath('close')} fill="currentColor" />
      </svg>
    </button>
  )
})
