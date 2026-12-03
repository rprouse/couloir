import styles from './PlacementBanner.module.css'
import { useUiStore } from '../../store/ui'
import { useRouteDrawStore } from '../../store/routeDraw'

// Subscribes to the placement state machine. Renders nothing in idle mode;
// otherwise shows the click-the-map prompt for the active placement and a
// Cancel button.
export function PlacementBanner(): JSX.Element | null {
  const mode = useUiStore((s) => s.placement.mode)
  const cancelPlacement = useUiStore((s) => s.cancelPlacement)

  if (mode === 'idle') return null

  const message =
    mode === 'waypoint'
      ? 'Click the map to place a waypoint. Press Escape to cancel.'
      : mode === 'route'
        ? 'Drawing a route: click the map to add points. Press Escape to cancel.'
        : 'Click the map where this photo was taken. Press Escape to cancel.'
  // Drawing asks before throwing away changes, so its Cancel goes through
  // the draw store rather than straight to the placement machine.
  const onCancel = mode === 'route' ? () => useRouteDrawStore.getState().requestCancel() : cancelPlacement

  return (
    <div role="status" aria-live="polite" className={styles.banner}>
      <span>{message}</span>
      <button type="button" onClick={onCancel}>Cancel</button>
    </div>
  )
}
