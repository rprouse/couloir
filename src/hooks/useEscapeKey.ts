import { useEffect } from 'react'
import { useUiStore } from '../store/ui'
import { useRouteDrawStore } from '../store/routeDraw'

// Global ESC handler implementing the precedence in ARCHITECTURE.md
// "Global ESC key handler":
//   0. While drawing a route, the draw store decides (deselect, then cancel).
//   1. If placement is active, cancel placement.
//   2. Else if panel is in edit mode, exit to view.
//   3. Else if panel is open, close it.
//   4. Else no-op.
export function useEscapeKey(): void {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return

      const { panel, placement, cancelPlacement, closePanel, openEntity } =
        useUiStore.getState()

      if (placement.mode === 'route') {
        // Drawing a route: deselect a point, else cancel (asking first when
        // there are changes).
        useRouteDrawStore.getState().escape()
        event.preventDefault()
        return
      }
      if (placement.mode !== 'idle') {
        cancelPlacement()
        event.preventDefault()
        return
      }
      if (panel.mode === 'edit') {
        // Exit edit → view by re-issuing openEntity with the same identity.
        openEntity(panel.entityType, panel.entityId)
        event.preventDefault()
        return
      }
      if (panel.mode !== 'idle') {
        closePanel()
        event.preventDefault()
        return
      }
    }

    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])
}
