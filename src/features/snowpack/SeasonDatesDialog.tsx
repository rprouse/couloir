import { useEffect, useId, useRef, useState } from 'react'
import { useSeasonPhases, useSnowpackStore } from '../../store/snowpack'
import { defaultSeason, seasonLabel, seasonRange } from './season'
import { SnowpackNoteError } from './validate'
import styles from './SnowpackNoteDialog.module.css'
import { CloseButton } from '../../components/CloseButton/CloseButton'

interface Props {
  season: string
  onClose: () => void
}

// Phase 25: move the start of winter and spring for one season. Fall is
// whatever comes before winter. Reset puts the defaults back in the inputs;
// nothing is saved until Save.
export function SeasonDatesDialog({ season, onClose }: Props): JSX.Element {
  const phases = useSeasonPhases(season)
  const saveSeasonDates = useSnowpackStore((s) => s.saveSeasonDates)
  const [winter, setWinter] = useState(phases.winter_starts)
  const [spring, setSpring] = useState(phases.spring_starts)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const winterId = useId()
  const springId = useId()
  const firstRef = useRef<HTMLInputElement>(null)
  const { start, end } = seasonRange(season)

  useEffect(() => {
    firstRef.current?.focus()
  }, [])

  // ESC closes this dialog only (the season view ignores ESC while it's open).
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      e.preventDefault()
      onCloseRef.current()
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [])

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      await saveSeasonDates(season, { winter_starts: winter, spring_starts: spring })
      onClose()
    } catch (err) {
      setError(
        err instanceof SnowpackNoteError
          ? err.message.charAt(0).toUpperCase() + err.message.slice(1)
          : `Couldn't save the dates: ${err instanceof Error ? err.message : String(err)}`,
      )
      setBusy(false)
    }
  }

  const reset = () => {
    const d = defaultSeason(season)
    setWinter(d.winter_starts)
    setSpring(d.spring_starts)
  }

  return (
    <div
      className={styles.backdrop}
      data-fullscreen="false"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className={`${styles.dialog} ${styles.narrow}`} role="dialog" aria-modal="true" aria-labelledby="season-dates-title">
        <header className={styles.header}>
          <h2 id="season-dates-title" className={styles.title}>{seasonLabel(season)} season dates</h2>
          <CloseButton onClick={onClose} />
        </header>
        <form
          className={styles.form}
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <div className={styles.body}>
            <p className={styles.hint}>
              Fall runs until winter starts. Move spring to the first real melt-freeze cycle.
            </p>
            <div className={styles.field}>
              <label className={styles.label} htmlFor={winterId}>Winter starts</label>
              <input id={winterId} ref={firstRef} type="date" min={start} max={end} value={winter}
                onChange={(e) => setWinter(e.target.value)} />
            </div>
            <div className={styles.field}>
              <label className={styles.label} htmlFor={springId}>Spring starts</label>
              <input id={springId} type="date" min={start} max={end} value={spring}
                onChange={(e) => setSpring(e.target.value)} />
            </div>
            {error && <p className={styles.formError} role="alert">{error}</p>}
          </div>
          <div className={styles.footer}>
            <button type="button" className={styles.link} onClick={reset}>Reset to defaults</button>
            <div className={styles.footerActions}>
              <button type="button" className={styles.secondary} onClick={onClose}>Cancel</button>
              <button type="submit" className={styles.primary} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
