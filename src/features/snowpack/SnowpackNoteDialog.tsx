import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import type { CompassPoint, RedFlag, SnowpackProblem, SnowpackProblemType, WindSpeed } from '../../types'
import { useSnowpackStore } from '../../store/snowpack'
import { MOBILE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery'
import { AspectRosePicker } from './AspectRosePicker'
import { PROBLEM_TYPES, RED_FLAGS, WIND_SPEEDS } from './snowpackConstants'
import { todayLocal } from './season'
import { SnowpackNoteError } from './validate'
import {
  draftError,
  draftFromNote,
  draftsEqual,
  draftToFields,
  emptyDraft,
  PROBLEM_LABELS,
  type DraftErrorKey,
  type NoteDraft,
} from './noteDraft'
import styles from './SnowpackNoteDialog.module.css'
import { CloseButton } from '../../components/CloseButton/CloseButton'

// The compass buttons in a 3×3 grid, centre empty.
const WIND_GRID: (CompassPoint | null)[] = ['NW', 'N', 'NE', 'W', null, 'E', 'SW', 'S', 'SE']

type Confirming = null | 'discard' | 'delete'

// Phase 25: add or edit a snowpack note. Only the date and notes are needed;
// everything else is a tap or a number. Opened through the snowpack store's
// `editor`; renders nothing while it's null.
export function SnowpackNoteDialog(): JSX.Element | null {
  const editor = useSnowpackStore((s) => s.editor)
  // Re-mount the form for each opening so it starts from a fresh draft.
  if (editor === null) return null
  const key = editor.mode === 'edit' ? `edit-${editor.id}` : `create-${editor.date ?? ''}`
  return <NoteForm key={key} />
}

function NoteForm(): JSX.Element | null {
  const editor = useSnowpackStore((s) => s.editor)
  const notes = useSnowpackStore((s) => s.notes)
  const createNote = useSnowpackStore((s) => s.createNote)
  const updateNote = useSnowpackStore((s) => s.updateNote)
  const deleteNote = useSnowpackStore((s) => s.deleteNote)
  const closeEditor = useSnowpackStore((s) => s.closeEditor)
  const isMobile = useMediaQuery(MOBILE_QUERY)

  const editing = editor?.mode === 'edit' ? notes.find((n) => n.id === editor.id) ?? null : null
  // Built once per opening: the component re-mounts for each editor target.
  const [initial] = useState<NoteDraft>(() =>
    editing ? draftFromNote(editing) : emptyDraft(editor?.mode === 'create' && editor.date ? editor.date : todayLocal()),
  )
  const [draft, setDraft] = useState<NoteDraft>(initial)
  const [errors, setErrors] = useState<Partial<Record<DraftErrorKey, string>>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState<Confirming>(null)
  const [addingProblem, setAddingProblem] = useState(false)
  const notesRef = useRef<HTMLTextAreaElement>(null)
  const dateId = useId()
  const notesId = useId()

  const dirty = !draftsEqual(draft, initial)
  const canSave = draft.notes.trim() !== '' && !busy

  const requestClose = () => {
    if (busy) return
    if (dirty) setConfirming('discard')
    else closeEditor()
  }

  useEffect(() => {
    notesRef.current?.focus()
  }, [])

  // ESC asks to close. Captured on document, and stopped there, so the season
  // view behind and the app's global ESC handler don't act on the same press.
  const requestCloseRef = useRef(requestClose)
  requestCloseRef.current = requestClose
  const confirmingRef = useRef(confirming)
  confirmingRef.current = confirming
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      e.preventDefault()
      if (confirmingRef.current !== null) setConfirming(null)
      else requestCloseRef.current()
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [])

  // The note being edited was deleted elsewhere (or never loaded): nothing to edit.
  if (editor?.mode === 'edit' && editing === null) {
    return (
      <Shell onBackdrop={closeEditor} title="Edit note" fullScreen={isMobile}>
        <p className={styles.formError}>That note no longer exists.</p>
        <div className={styles.footer}>
          <span />
          <button type="button" className={styles.secondary} onClick={closeEditor}>Close</button>
        </div>
      </Shell>
    )
  }

  const patch = (p: Partial<NoteDraft>) => {
    setDraft((d) => ({ ...d, ...p }))
    setConfirming((c) => (c === 'discard' ? null : c))
  }

  const save = async () => {
    if (!canSave) return
    setBusy(true)
    setErrors({})
    setFormError(null)
    try {
      const fields = draftToFields(draft)
      if (editing) await updateNote(editing.id, fields)
      else await createNote(fields)
      closeEditor()
    } catch (err) {
      if (err instanceof SnowpackNoteError) {
        const { key, message } = draftError(err)
        setErrors({ [key]: message })
      } else {
        setFormError(`Couldn't save the note: ${err instanceof Error ? err.message : String(err)}`)
      }
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!editing) return
    setBusy(true)
    try {
      await deleteNote(editing.id)
      closeEditor()
    } catch (err) {
      setFormError(`Couldn't delete the note: ${err instanceof Error ? err.message : String(err)}`)
      setConfirming(null)
      setBusy(false)
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    void save()
  }

  const onFormKey = (e: KeyboardEvent<HTMLFormElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      void save()
    }
  }

  const setWindSpeed = (speed: WindSpeed) => {
    const next = draft.windSpeed === speed ? null : speed
    patch({ windSpeed: next, windDirection: next === null || next === 'calm' ? null : draft.windDirection })
  }

  const toggleFlag = (flag: RedFlag) => {
    const set = new Set(draft.redFlags)
    if (set.has(flag)) set.delete(flag)
    else set.add(flag)
    patch({ redFlags: RED_FLAGS.map((f) => f.id).filter((id) => set.has(id)) })
  }

  const usedTypes = new Set(draft.problems.map((p) => p.type))
  const addProblem = (type: SnowpackProblemType) => {
    patch({ problems: [...draft.problems, { type, aspects: [], elevations: [] }] })
    setAddingProblem(false)
  }
  const updateProblem = (index: number, next: SnowpackProblem) =>
    patch({ problems: draft.problems.map((p, i) => (i === index ? next : p)) })
  const removeProblem = (index: number) => patch({ problems: draft.problems.filter((_, i) => i !== index) })

  const directionDisabled = draft.windSpeed === null || draft.windSpeed === 'calm'
  const title = editing ? 'Edit note' : 'New note'

  return (
    <Shell onBackdrop={requestClose} title={title} fullScreen={isMobile}>
      <form className={styles.form} onSubmit={onSubmit} onKeyDown={onFormKey} noValidate>
        <div className={styles.body}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor={dateId}>Date</label>
            <input
              id={dateId}
              type="date"
              value={draft.date}
              required
              onChange={(e) => patch({ date: e.target.value })}
              aria-invalid={errors.date ? true : undefined}
            />
            <FieldError message={errors.date} />
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor={notesId}>Notes</label>
            <textarea
              id={notesId}
              ref={notesRef}
              rows={4}
              value={draft.notes}
              placeholder="What did you see? Snowfall, wind effect, tests, terrain…"
              onChange={(e) => patch({ notes: e.target.value })}
              aria-invalid={errors.notes ? true : undefined}
            />
            <FieldError message={errors.notes} />
          </div>

          <div className={styles.numbers}>
            <NumberField label="New snow" unit="cm" value={draft.newSnow} error={errors.newSnow} min={0}
              onChange={(v) => patch({ newSnow: v })} />
            <NumberField label="Low" unit="°C" value={draft.low} error={errors.low}
              onChange={(v) => patch({ low: v })} />
            <NumberField label="High" unit="°C" value={draft.high} error={errors.high}
              onChange={(v) => patch({ high: v })} />
          </div>

          <fieldset className={styles.group}>
            <legend className={styles.label}>Wind</legend>
            <div className={styles.wind}>
              <div className={styles.segments} role="group" aria-label="Wind speed">
                {WIND_SPEEDS.map((w) => (
                  <button key={w.id} type="button" className={styles.segment}
                    aria-pressed={draft.windSpeed === w.id} onClick={() => setWindSpeed(w.id)}>
                    {w.label}
                  </button>
                ))}
              </div>
              <div className={styles.compass} role="group" aria-label="Wind direction (from)">
                {WIND_GRID.map((dir, i) =>
                  dir === null ? (
                    <span key={i} className={styles.compassCentre} aria-hidden="true" />
                  ) : (
                    <button key={dir} type="button" className={styles.compassButton}
                      aria-pressed={draft.windDirection === dir} disabled={directionDisabled}
                      onClick={() => patch({ windDirection: draft.windDirection === dir ? null : dir })}>
                      {dir}
                    </button>
                  ),
                )}
              </div>
            </div>
            <FieldError message={errors.wind} />
          </fieldset>

          <fieldset className={styles.group}>
            <legend className={styles.label}>Red flags</legend>
            <div className={styles.chips}>
              {RED_FLAGS.map((f) => (
                <button key={f.id} type="button" className={`${styles.chip} ${styles.flag}`}
                  aria-pressed={draft.redFlags.includes(f.id)} onClick={() => toggleFlag(f.id)}>
                  {f.label}
                </button>
              ))}
            </div>
            <FieldError message={errors.redFlags} />
          </fieldset>

          <fieldset className={styles.group}>
            <legend className={styles.label}>Avalanche problems</legend>
            {draft.problems.map((p, i) => {
              const label = PROBLEM_LABELS.get(p.type) ?? p.type
              return (
                <div key={p.type} className={styles.problem}>
                  <div className={styles.problemHeader}>
                    <strong>{label}</strong>
                    <button type="button" className={styles.link} onClick={() => removeProblem(i)}
                      aria-label={`Remove ${label}`}>
                      Remove
                    </button>
                  </div>
                  <AspectRosePicker
                    label={label}
                    aspects={p.aspects}
                    elevations={p.elevations}
                    onChange={(where) => updateProblem(i, { ...p, ...where })}
                  />
                  <FieldError message={errors[`problem-${i}`]} />
                </div>
              )
            })}
            {addingProblem ? (
              <div className={styles.chips} role="group" aria-label="Problem type">
                {PROBLEM_TYPES.map((t) => (
                  <button key={t.id} type="button" className={styles.chip} disabled={usedTypes.has(t.id)}
                    onClick={() => addProblem(t.id)}>
                    {t.label}
                  </button>
                ))}
                <button type="button" className={styles.link} onClick={() => setAddingProblem(false)}
                  aria-label="Don't add a problem">
                  Cancel
                </button>
              </div>
            ) : (
              usedTypes.size < PROBLEM_TYPES.length && (
                <button type="button" className={styles.addProblem} onClick={() => setAddingProblem(true)}>
                  + Add problem
                </button>
              )
            )}
            <FieldError message={errors.problems} />
          </fieldset>

          {formError && <p className={styles.formError} role="alert">{formError}</p>}
        </div>

        <div className={styles.footer}>
          {confirming === 'discard' ? (
            <div className={styles.confirm} role="alert">
              <span>Discard this note?</span>
              <button type="button" className={styles.danger} onClick={closeEditor}>Discard</button>
              <button type="button" className={styles.secondary} onClick={() => setConfirming(null)}>Keep editing</button>
            </div>
          ) : confirming === 'delete' ? (
            <div className={styles.confirm} role="alert">
              <span>Delete this note?</span>
              <button type="button" className={styles.danger} onClick={() => void remove()} disabled={busy}>Delete</button>
              <button type="button" className={styles.secondary} onClick={() => setConfirming(null)}>Cancel</button>
            </div>
          ) : (
            <>
              <div>
                {editing && (
                  <button type="button" className={styles.link} onClick={() => setConfirming('delete')}>Delete</button>
                )}
              </div>
              <div className={styles.footerActions}>
                <button type="button" className={styles.secondary} onClick={requestClose}>Cancel</button>
                <button type="submit" className={styles.primary} disabled={!canSave} title="Save (Ctrl+Enter)">
                  {busy ? 'Saving…' : 'Save'}
                </button>
              </div>
            </>
          )}
        </div>
      </form>
    </Shell>
  )
}

function Shell({
  title,
  onBackdrop,
  fullScreen,
  children,
}: {
  title: string
  onBackdrop: () => void
  fullScreen: boolean
  children: ReactNode
}): JSX.Element {
  return (
    <div
      className={styles.backdrop}
      data-fullscreen={fullScreen ? 'true' : 'false'}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onBackdrop()
      }}
    >
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="snowpack-note-title">
        <header className={styles.header}>
          <h2 id="snowpack-note-title" className={styles.title}>{title}</h2>
          <CloseButton onClick={onBackdrop} />
        </header>
        {children}
      </div>
    </div>
  )
}

function NumberField({
  label,
  unit,
  value,
  error,
  min,
  onChange,
}: {
  label: string
  unit: string
  value: string
  error?: string
  min?: number
  onChange: (value: string) => void
}): JSX.Element {
  const id = useId()
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>{label}</label>
      <span className={styles.unitInput}>
        {/* type=number brings up a keypad with a minus sign on phones. */}
        <input id={id} type="number" step="any" min={min} value={value} onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined} />
        <span className={styles.unit} aria-hidden="true">{unit}</span>
      </span>
      <FieldError message={error} />
    </div>
  )
}

function FieldError({ message }: { message?: string }): JSX.Element | null {
  return message ? <span className={styles.fieldError} role="alert">{message}</span> : null
}
