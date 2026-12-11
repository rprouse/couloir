import { useEffect, useMemo, useRef, useState, type Ref } from 'react'
import type { SnowpackNote } from '../../types'
import { useSeasonPhases, useSnowpackStore } from '../../store/snowpack'
import { AspectRose } from '../conditions/AvalancheProblemView'
import { SeasonChart } from './SeasonChart'
import { SeasonDatesDialog } from './SeasonDatesDialog'
import {
  formatDay,
  notesInSeason,
  phaseOf,
  phaseRanges,
  SEASON_PHASES,
  seasonLabel,
  seasonOf,
  seasonsWithNotes,
  todayLocal,
  type SeasonPhase,
} from './season'
import { formatNumber, noteChips, problemText, seasonStats } from './summary'
import styles from './SeasonView.module.css'
import { CloseButton } from '../../components/CloseButton/CloseButton'

// Phase 25: the whole season's journal, full screen over the map. Opened from
// the sidebar's Snow button through useSnowpackStore().openView().
export function SeasonView(): JSX.Element | null {
  const open = useSnowpackStore((s) => s.viewOpen)
  if (!open) return null
  return <SeasonViewBody />
}

function SeasonViewBody(): JSX.Element {
  const allNotes = useSnowpackStore((s) => s.notes)
  const season = useSnowpackStore((s) => s.viewSeason)
  const loading = useSnowpackStore((s) => s.loading)
  const loaded = useSnowpackStore((s) => s.loaded)
  const error = useSnowpackStore((s) => s.error)
  const editor = useSnowpackStore((s) => s.editor)
  const setViewSeason = useSnowpackStore((s) => s.setViewSeason)
  const openEditor = useSnowpackStore((s) => s.openEditor)
  const closeView = useSnowpackStore((s) => s.closeView)
  const deleteNote = useSnowpackStore((s) => s.deleteNote)
  const phases = useSeasonPhases(season)
  const [datesOpen, setDatesOpen] = useState(false)
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  const latestRef = useRef<HTMLLIElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  const notes = useMemo(() => notesInSeason(allNotes, season), [allNotes, season])
  const stats = useMemo(() => seasonStats(notes, phases), [notes, phases])
  const ranges = phaseRanges(season, phases)
  const byPhase = useMemo(() => {
    const groups: Record<SeasonPhase, SnowpackNote[]> = { fall: [], winter: [], spring: [] }
    for (const n of notes) groups[phaseOf(n.date, phases)].push(n)
    return groups
  }, [notes, phases])

  // Older seasons to the left, newer to the right; the one shown is always in the list.
  const seasons = useMemo(() => {
    const list = new Set(seasonsWithNotes(allNotes))
    list.add(season)
    return [...list].sort()
  }, [allNotes, season])
  const index = seasons.indexOf(season)
  const older = index > 0 ? seasons[index - 1] : null
  const newer = index < seasons.length - 1 ? seasons[index + 1] : null

  useEffect(() => {
    closeRef.current?.focus()
  }, [])

  // Show the latest note on opening and on moving to another season.
  const latestId = notes.length > 0 ? notes[notes.length - 1].id : null
  useEffect(() => {
    latestRef.current?.scrollIntoView?.({ block: 'nearest' })
    // Only on a season change or first load, not on every edit.
  }, [season, loaded])

  // ESC closes the view, unless one of its dialogs is open: they handle their own ESC.
  const blockedRef = useRef(false)
  blockedRef.current = editor !== null || datesOpen
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || blockedRef.current) return
      e.stopPropagation()
      e.preventDefault()
      closeView()
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [closeView])

  const addNote = () => {
    if (season === seasonOf(todayLocal())) openEditor({ mode: 'create' })
    // A past season: start on its last note's day (or the start of winter), so the note lands here.
    else openEditor({ mode: 'create', date: latestId ? notes[notes.length - 1].date : phases.winter_starts })
  }

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  // A day clicked on the chart: open its notes and bring the first into view.
  const showDay = (date: string) => {
    const ids = notes.filter((n) => n.date === date).map((n) => n.id)
    if (ids.length === 0) return
    setExpanded((prev) => new Set([...prev, ...ids]))
    requestAnimationFrame(() => {
      document.getElementById(noteRowId(ids[0]))?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
    })
  }

  const label = seasonLabel(season)

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label={`Snowpack journal ${label}`}>
      <header className={styles.header}>
        <div className={styles.seasonNav}>
          <button type="button" className={styles.navButton} disabled={older === null}
            onClick={() => older && setViewSeason(older)}
            aria-label={older ? `Previous season, ${seasonLabel(older)}` : 'No earlier season'}>
            ‹
          </button>
          <h2 className={styles.title}>
            <span className={styles.titleKicker}>Snowpack</span> {label}
          </h2>
          <button type="button" className={styles.navButton} disabled={newer === null}
            onClick={() => newer && setViewSeason(newer)}
            aria-label={newer ? `Next season, ${seasonLabel(newer)}` : 'No later season'}>
            ›
          </button>
        </div>
        <div className={styles.headerActions}>
          <button type="button" className={styles.secondary} onClick={() => setDatesOpen(true)}>Season dates…</button>
          <button type="button" className={styles.primary} onClick={addNote}>Add note</button>
          <CloseButton ref={closeRef} onClick={closeView} label="Close snowpack journal" />
        </div>
      </header>

      <div className={styles.scroll}>
        <div className={styles.content}>
          {error && <p className={styles.error} role="alert">{error}</p>}

          {!loaded && loading ? (
            <p className={styles.muted}>Loading notes…</p>
          ) : notes.length === 0 ? (
            <div className={styles.empty}>
              <p>No notes for {label} yet.</p>
              <button type="button" className={styles.primary} onClick={addNote}>Add note</button>
            </div>
          ) : (
            <>
              <section className={styles.tiles} aria-label="Season summary">
                <Tile label="Notes" value={String(stats.notes)} />
                <Tile label="New snow" value={`${formatNumber(stats.totalNewSnowCm)} cm`} />
                <Tile
                  label="Biggest day"
                  value={stats.biggestDay ? `${formatNumber(stats.biggestDay.cm)} cm` : '—'}
                  detail={stats.biggestDay ? formatDay(stats.biggestDay.date) : undefined}
                />
                <Tile label="Red-flag days" value={String(stats.redFlagDays)} />
                <Tile
                  label="Coldest low"
                  value={stats.coldestLow ? `${formatNumber(stats.coldestLow.c)}°C` : '—'}
                  detail={stats.coldestLow ? formatDay(stats.coldestLow.date) : undefined}
                />
              </section>

              <SeasonChart notes={notes} season={season} phases={phases} onDayClick={showDay} />

              {SEASON_PHASES.map(({ id, label: phaseLabel }) => {
                const group = byPhase[id]
                const totals = stats.phases[id]
                return (
                  <section key={id} className={styles.phase} aria-labelledby={`phase-${id}`}>
                    <header className={styles.phaseHeader}>
                      <h3 id={`phase-${id}`} className={styles.phaseTitle}>{phaseLabel}</h3>
                      <span className={styles.phaseMeta}>
                        {formatDay(ranges[id].start)} – {formatDay(ranges[id].end)}
                        {' · '}
                        {group.length === 1 ? '1 note' : `${group.length} notes`}
                        {totals.newSnowCm > 0 && ` · ${formatNumber(totals.newSnowCm)} cm new snow`}
                      </span>
                    </header>
                    {group.length === 0 ? (
                      <p className={styles.muted}>No notes.</p>
                    ) : (
                      <ul className={styles.list}>
                        {group.map((n) => (
                          <NoteRow
                            key={n.id}
                            note={n}
                            expanded={expanded.has(n.id)}
                            onToggle={() => toggle(n.id)}
                            onEdit={() => openEditor({ mode: 'edit', id: n.id })}
                            onDelete={() => deleteNote(n.id)}
                            rowRef={n.id === latestId ? latestRef : undefined}
                          />
                        ))}
                      </ul>
                    )}
                  </section>
                )
              })}
            </>
          )}
        </div>
      </div>

      {datesOpen && <SeasonDatesDialog season={season} onClose={() => setDatesOpen(false)} />}
    </div>
  )
}

function noteRowId(id: string): string {
  return `snowpack-note-${id}`
}

function Tile({ label, value, detail }: { label: string; value: string; detail?: string }): JSX.Element {
  return (
    <div className={styles.tile}>
      <span className={styles.tileLabel}>{label}</span>
      <span className={styles.tileValue}>{value}</span>
      {detail && <span className={styles.tileDetail}>{detail}</span>}
    </div>
  )
}

interface NoteRowProps {
  note: SnowpackNote
  expanded: boolean
  onToggle: () => void
  onEdit: () => void
  onDelete: () => Promise<void>
  rowRef?: Ref<HTMLLIElement>
}

function NoteRow({ note, expanded, onToggle, onEdit, onDelete, rowRef }: NoteRowProps): JSX.Element {
  const chips = noteChips(note)
  const [confirming, setConfirming] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const remove = async () => {
    try {
      await onDelete()
    } catch (err) {
      setConfirming(false)
      setDeleteError(`Couldn't delete the note: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
  const bodyId = `note-body-${note.id}`
  return (
    <li ref={rowRef} id={noteRowId(note.id)} className={styles.row} data-expanded={expanded ? 'true' : 'false'}>
      <button type="button" className={styles.rowButton} aria-expanded={expanded} aria-controls={bodyId} onClick={onToggle}>
        <span className={styles.rowDate}>{formatDay(note.date, { weekday: true })}</span>
        <span className={styles.chips}>
          {chips.map((c, i) => (
            <span key={i} className={styles.chip} data-kind={c.kind}>{c.text}</span>
          ))}
          {!expanded && <span className={styles.preview}>{note.notes}</span>}
        </span>
      </button>
      {expanded && (
        <div id={bodyId} className={styles.rowBody}>
          <p className={styles.notesText}>{note.notes}</p>
          {note.problems.length > 0 && (
            <div className={styles.problems}>
              {note.problems.map((p) => (
                <figure key={p.type} className={styles.problem}>
                  <AspectRose aspects={p.aspects} elevations={p.elevations} />
                  <figcaption>{problemText(p)}</figcaption>
                </figure>
              ))}
            </div>
          )}
          {deleteError && <p className={styles.error} role="alert">{deleteError}</p>}
          <div className={styles.rowActions}>
            {confirming ? (
              <>
                <span>Delete this note?</span>
                <button type="button" className={styles.danger} onClick={() => void remove()}>Delete</button>
                <button type="button" className={styles.secondary} onClick={() => setConfirming(false)}>Cancel</button>
              </>
            ) : (
              <>
                <button type="button" className={styles.secondary} onClick={onEdit}>Edit</button>
                <button type="button" className={styles.secondary} onClick={() => setConfirming(true)}>Delete</button>
              </>
            )}
          </div>
        </div>
      )}
    </li>
  )
}
