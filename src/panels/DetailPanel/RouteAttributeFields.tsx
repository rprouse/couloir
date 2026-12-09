import styles from './DetailPanel.module.css'
import shared from './DetailPanel.shared.module.css'
import { ATES_LABELS, ROUTE_KINDS, ROUTE_KIND_COLORS, ROUTE_KIND_LABELS, TECHNICAL_DIFFICULTY_LABELS } from '../../types'
import type { ATES, RouteKind, TechnicalDifficulty } from '../../types'
import { isValidHex } from '../../utils/format'

// A route's kind, colour, ATES rating and technical difficulty, shared by the
// route edit form and the save form of a newly drawn route. Choosing a kind
// sets the colour to that kind's colour, as switching between route and track
// does; the colour can still be changed afterwards.

interface Props {
  kind: RouteKind
  onKind: (kind: RouteKind) => void
  color: string
  onColor: (color: string) => void
  ates: ATES | ''
  onAtes: (ates: ATES | '') => void
  tech: TechnicalDifficulty | ''
  onTech: (tech: TechnicalDifficulty | '') => void
}

export function RouteAttributeFields({ kind, onKind, color, onColor, ates, onAtes, tech, onTech }: Props): JSX.Element {
  const colorOk = isValidHex(color)
  const chooseKind = (next: RouteKind) => {
    onKind(next)
    onColor(ROUTE_KIND_COLORS[next])
  }
  return (
    <>
      <label className={shared.field}>
        <span>Kind</span>
        <select value={kind} onChange={(e) => chooseKind(e.target.value as RouteKind)}>
          {ROUTE_KINDS.map((k) => (
            <option key={k} value={k}>{ROUTE_KIND_LABELS[k]}</option>
          ))}
        </select>
      </label>
      <label className={shared.field}>
        <span>Color</span>
        <div className={shared.row}>
          <input type="color" value={color} onChange={(e) => onColor(e.target.value)} />
          <input value={color} onChange={(e) => onColor(e.target.value)} aria-invalid={!colorOk} />
        </div>
        {!colorOk && <span className={styles.subtle}>Use #RRGGBB hex.</span>}
      </label>
      <label className={shared.field}>
        <span>ATES</span>
        <select value={ates} onChange={(e) => onAtes(e.target.value as ATES | '')}>
          <option value="">— not rated</option>
          {(Object.keys(ATES_LABELS) as ATES[]).map((k) => (
            <option key={k} value={k}>{ATES_LABELS[k]}</option>
          ))}
        </select>
      </label>
      <label className={shared.field}>
        <span>Technical difficulty</span>
        <select value={tech} onChange={(e) => onTech(e.target.value as TechnicalDifficulty | '')}>
          <option value="">— not rated</option>
          {(Object.keys(TECHNICAL_DIFFICULTY_LABELS) as TechnicalDifficulty[]).map((k) => (
            <option key={k} value={k}>{TECHNICAL_DIFFICULTY_LABELS[k]}</option>
          ))}
        </select>
      </label>
    </>
  )
}
