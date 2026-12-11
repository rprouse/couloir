import { useEffect, useMemo, useRef, useState } from 'react'
import styles from './MunterPanel.module.css'
import { CloseButton } from '../../components/CloseButton/CloseButton'
import { useMunterStore, type ManualLeg } from '../../store/munter'
import { useUiStore } from '../../store/ui'
import { parseGpx } from '../../utils/gpx'
import { formatDistanceKm, formatElevationM } from '../../utils/format'
import { debug } from '../../utils/debug'
import { runImport } from '../import/ImportButton'
import type { DuplicateDecision, DuplicatePromptArgs } from '../import/gpxImport'
import {
  GRADES,
  GRADE_LABELS,
  TRAVEL_LABELS,
  TRAVEL_MODES,
  finishClock,
  formatHours,
  legHours,
  lineProfile,
  manualProfile,
  totals,
  type Grade,
  type LegInput,
  type ProfileDatum,
  type TravelMode,
} from './munter'
import { useMunterLegs, useMunterLine, type MunterLine } from './useMunterLine'
import { MunterProfile } from './MunterProfile'

interface Props {
  promptDuplicate: (args: DuplicatePromptArgs) => Promise<DuplicateDecision>
}

// Munter time calculator, in the detail panel's place on the right so the map
// stays visible for leg highlighting.
export function MunterPanel({ promptDuplicate }: Props): JSX.Element | null {
  const open = useMunterStore((s) => s.open)
  const source = useMunterStore((s) => s.source)
  const close = useMunterStore((s) => s.close)
  const openManual = useMunterStore((s) => s.openManual)
  const openFile = useMunterStore((s) => s.openFile)
  const markFileAdded = useMunterStore((s) => s.markFileAdded)
  const setProfileHover = useUiStore((s) => s.setProfileHover)
  const line = useMunterLine()
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)

  // ESC closes the calculator. Captured on document so the global handler
  // doesn't also close the detail panel hidden behind it.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      e.preventDefault()
      close()
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [open, close])

  // Drop the map marker when the calculator closes.
  useEffect(() => {
    if (!open) setProfileHover(null)
  }, [open, setProfileHover])

  if (!open) return null

  const onFile = async (file: File) => {
    setLoadError(null)
    try {
      openFile(file, parseGpx(await file.text(), file.name))
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err))
    }
  }

  const onAdd = async () => {
    if (source.kind !== 'file') return
    setAdding(true)
    try {
      await runImport([source.file], promptDuplicate)
      markFileAdded()
    } catch (err) {
      debug('munter add to library failed', err)
    } finally {
      setAdding(false)
    }
  }

  const title =
    source.kind === 'manual' ? 'Manual legs' : line ? line.name : 'Not found'

  return (
    <aside className={styles.panel} role="complementary" aria-label="Time calculator">
      <div className={styles.header}>
        <div>
          <h2 className={styles.heading}>Time estimate</h2>
          <p className={styles.subtle}>{title}</p>
        </div>
        <div className={styles.actions}>
          {source.kind !== 'manual' && (
            <button type="button" onClick={openManual}>Manual</button>
          )}
          <button type="button" onClick={() => fileRef.current?.click()}>Load GPX…</button>
          <input
            ref={fileRef}
            type="file"
            accept=".gpx,application/gpx+xml"
            hidden
            data-testid="munter-file"
            onChange={(e) => {
              const file = e.target.files?.[0]
              // Reset so picking the same file again fires onChange.
              e.target.value = ''
              if (file) void onFile(file)
            }}
          />
          <CloseButton onClick={close} />
        </div>
      </div>

      {loadError && <p role="alert" className={styles.error}>Couldn't read that file: {loadError}</p>}

      {source.kind === 'file' && (
        <div className={styles.fileRow}>
          {source.added ? (
            <span className={styles.subtle}>Added to the library.</span>
          ) : (
            <>
              <span className={styles.subtle}>Loaded {source.parsed.kind} · not in the library</span>
              <button type="button" onClick={() => void onAdd()} disabled={adding}>
                Add to library
              </button>
            </>
          )}
        </div>
      )}

      <TripFields />

      {source.kind === 'manual' ? (
        <ManualCalculator />
      ) : line ? (
        <LineCalculator line={line} />
      ) : (
        <p className={styles.subtle}>This {source.kind} no longer exists.</p>
      )}
    </aside>
  )
}

function TripFields(): JSX.Element {
  const breaksMin = useMunterStore((s) => s.breaksMin)
  const startTime = useMunterStore((s) => s.startTime)
  const setBreaksMin = useMunterStore((s) => s.setBreaksMin)
  const setStartTime = useMunterStore((s) => s.setStartTime)
  return (
    <div className={styles.tripFields}>
      <label className={styles.field}>
        <span>Breaks and transitions (min)</span>
        <input
          type="number"
          min={0}
          step={5}
          inputMode="numeric"
          value={breaksMin}
          onChange={(e) => setBreaksMin(Number(e.target.value))}
        />
      </label>
      <label className={styles.field}>
        <span>Start time</span>
        <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
      </label>
    </div>
  )
}

function GradeSelect({ value, onChange, label }: { value: Grade; onChange: (g: Grade) => void; label: string }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as Grade)}>
      {GRADES.map((g) => (
        <option key={g} value={g}>{GRADE_LABELS[g]}</option>
      ))}
    </select>
  )
}

function TravelSelect({ value, onChange, label }: { value: TravelMode; onChange: (t: TravelMode) => void; label: string }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as TravelMode)}>
      {TRAVEL_MODES.map((t) => (
        <option key={t} value={t}>{TRAVEL_LABELS[t]}</option>
      ))}
    </select>
  )
}

function manualLegInput(leg: ManualLeg): LegInput {
  const km = parseFloat(leg.distanceKm)
  const m = parseFloat(leg.elevationM)
  return {
    grade: leg.grade,
    travel: leg.travel,
    distance_m: Number.isFinite(km) ? Math.max(0, km) * 1000 : 0,
    elevation_m: Number.isFinite(m) ? Math.abs(m) : 0,
  }
}

function ManualCalculator(): JSX.Element {
  const legs = useMunterStore((s) => s.manualLegs)
  const addManualLeg = useMunterStore((s) => s.addManualLeg)
  const updateManualLeg = useMunterStore((s) => s.updateManualLeg)
  const removeManualLeg = useMunterStore((s) => s.removeManualLeg)
  const hoveredLeg = useMunterStore((s) => s.hoveredLeg)
  const setHoveredLeg = useMunterStore((s) => s.setHoveredLeg)

  const inputs = useMemo(() => legs.map(manualLegInput), [legs])
  const profile = useMemo(() => manualProfile(inputs), [inputs])

  return (
    <>
      <section className={styles.section}>
        <h3>Legs</h3>
        {legs.length === 0 && <p className={styles.subtle}>No legs yet. Add an uphill or downhill leg.</p>}
        <ol className={styles.manualLegs}>
          {legs.map((leg, k) => (
            <li
              key={leg.id}
              className={styles.manualLeg}
              data-hovered={hoveredLeg === k ? 'true' : 'false'}
              onMouseEnter={() => setHoveredLeg(k)}
              onMouseLeave={() => setHoveredLeg(null)}
            >
              <div className={styles.legHead}>
                <span className={leg.grade === 'up' ? styles.dotUp : styles.dotDown} aria-hidden="true" />
                <span>Leg {k + 1}</span>
                <span className={styles.legTime}>{formatHours(legHours(inputs[k]))}</span>
                <button
                  type="button"
                  className={styles.remove}
                  aria-label={`Remove leg ${k + 1}`}
                  onClick={() => removeManualLeg(leg.id)}
                >
                  ✕
                </button>
              </div>
              <div className={styles.legFields}>
                <GradeSelect label={`Leg ${k + 1} grade`} value={leg.grade} onChange={(grade) => updateManualLeg(leg.id, { grade })} />
                <TravelSelect label={`Leg ${k + 1} travel`} value={leg.travel} onChange={(travel) => updateManualLeg(leg.id, { travel })} />
                <label className={styles.unitInput}>
                  <input
                    type="number"
                    min={0}
                    step={0.1}
                    inputMode="decimal"
                    placeholder="0"
                    aria-label={`Leg ${k + 1} distance (km)`}
                    value={leg.distanceKm}
                    onChange={(e) => updateManualLeg(leg.id, { distanceKm: e.target.value })}
                  />
                  <span>km</span>
                </label>
                <label className={styles.unitInput}>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    inputMode="decimal"
                    placeholder="0"
                    aria-label={`Leg ${k + 1} elevation change (m)`}
                    value={leg.elevationM}
                    onChange={(e) => updateManualLeg(leg.id, { elevationM: e.target.value })}
                  />
                  <span>m</span>
                </label>
              </div>
            </li>
          ))}
        </ol>
        <div className={styles.row}>
          <button type="button" onClick={() => addManualLeg('up')}>+ Uphill leg</button>
          <button type="button" onClick={() => addManualLeg('down')}>+ Downhill leg</button>
        </div>
      </section>

      <Results legs={inputs} />

      <section className={styles.section}>
        <h3>Profile</h3>
        <MunterProfile data={profile} relative onHover={(d) => setHoveredLeg(d ? d.leg : null)} />
      </section>
    </>
  )
}

function LineCalculator({ line }: { line: MunterLine }): JSX.Element {
  const legs = useMunterLegs(line)
  const setLegEdit = useMunterStore((s) => s.setLegEdit)
  const thresholdM = useMunterStore((s) => s.thresholdM)
  const hoveredLeg = useMunterStore((s) => s.hoveredLeg)
  const setHoveredLeg = useMunterStore((s) => s.setHoveredLeg)
  const setProfileHover = useUiStore((s) => s.setProfileHover)

  const profile = useMemo(
    () => lineProfile(line.geojson, legs, legs.map((l) => l.grade)),
    [line, legs],
  )

  const onProfileHover = (d: ProfileDatum | null) => {
    setHoveredLeg(d ? d.leg : null)
    const c = d?.coord != null ? line.geojson.coordinates[d.coord] : undefined
    setProfileHover(c ? [c[0], c[1]] : null)
  }

  if (legs.length === 0) {
    return <p className={styles.subtle}>This {line.kind} has too few points to estimate.</p>
  }

  return (
    <>
      <section className={styles.section}>
        <h3>Legs</h3>
        <p className={styles.subtle}>
          Split at high and low points, ignoring changes under {thresholdM} m (set in Settings).
        </p>
        <table className={styles.legTable}>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Grade</th>
              <th scope="col">Travel</th>
              <th scope="col" className={styles.num}>Dist</th>
              <th scope="col" className={styles.num}>Elev</th>
              <th scope="col" className={styles.num}>Time</th>
            </tr>
          </thead>
          <tbody>
            {legs.map((leg, k) => (
              <tr
                key={`${leg.start}-${leg.end}`}
                data-hovered={hoveredLeg === k ? 'true' : 'false'}
                onMouseEnter={() => setHoveredLeg(k)}
                onMouseLeave={() => setHoveredLeg(null)}
              >
                <td>
                  <span className={leg.grade === 'up' ? styles.dotUp : styles.dotDown} aria-hidden="true" /> {k + 1}
                </td>
                <td>
                  <GradeSelect label={`Leg ${k + 1} grade`} value={leg.grade} onChange={(grade) => setLegEdit(k, { grade })} />
                </td>
                <td>
                  <TravelSelect label={`Leg ${k + 1} travel`} value={leg.travel} onChange={(travel) => setLegEdit(k, { travel })} />
                </td>
                <td className={styles.num}>{formatDistanceKm(leg.distance_m)}</td>
                <td className={styles.num}>{formatElevationM(leg.elevation_m)}</td>
                <td className={styles.num}>{formatHours(legHours(leg))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <Results legs={legs} line={line} />

      <section className={styles.section}>
        <h3>Profile</h3>
        <MunterProfile data={profile} relative={false} onHover={onProfileHover} />
      </section>
    </>
  )
}

function Results({ legs, line }: { legs: readonly LegInput[]; line?: MunterLine }): JSX.Element {
  const breaksMin = useMunterStore((s) => s.breaksMin)
  const startTime = useMunterStore((s) => s.startTime)
  const t = totals(legs)
  const totalHours = t.travelHours + breaksMin / 60
  const finish = finishClock(startTime, totalHours * 60)
  const isTrack = line?.kind === 'track'

  return (
    <section className={styles.section}>
      <h3>Results</h3>
      <dl className={styles.results}>
        <dt>Distance</dt><dd>{formatDistanceKm(t.distance_m)}</dd>
        <dt>Gain / loss</dt><dd>{formatElevationM(t.gain_m)} / {formatElevationM(t.loss_m)}</dd>
        <dt>Travel time</dt><dd>{formatHours(t.travelHours)}</dd>
        <dt>Breaks</dt><dd>{formatHours(breaksMin / 60)}</dd>
        <dt className={styles.total}>Total</dt><dd className={styles.total}>{formatHours(totalHours)}</dd>
        <dt>Finish</dt><dd>{finish ?? '—'}</dd>
      </dl>
      {isTrack && line && (
        <Comparison travelHours={t.travelHours} totalHours={totalHours} line={line} />
      )}
    </section>
  )
}

// Recorded against calculated: moving time against travel time, elapsed time
// against the total with breaks.
function Comparison({ travelHours, totalHours, line }: { travelHours: number; totalHours: number; line: MunterLine }) {
  if (line.duration_s === null && line.moving_time_s === null) {
    return <p className={styles.subtle}>This track has no timestamps to compare against.</p>
  }
  return (
    <table className={styles.compare} aria-label="Calculated against actual">
      <thead>
        <tr>
          <th scope="col" />
          <th scope="col" className={styles.num}>Calculated</th>
          <th scope="col" className={styles.num}>Actual</th>
          <th scope="col" className={styles.num}>Difference</th>
        </tr>
      </thead>
      <tbody>
        <CompareRow label="Moving" calculatedHours={travelHours} actualS={line.moving_time_s} />
        <CompareRow label="Elapsed" calculatedHours={totalHours} actualS={line.duration_s} />
      </tbody>
    </table>
  )
}

function CompareRow({ label, calculatedHours, actualS }: { label: string; calculatedHours: number; actualS: number | null }) {
  const actualHours = actualS === null ? null : actualS / 3600
  let diff = '—'
  if (actualHours !== null) {
    const delta = actualHours - calculatedHours
    const mins = Math.round(Math.abs(delta) * 60)
    diff = mins === 0 ? 'on time' : `${formatHours(Math.abs(delta))} ${delta > 0 ? 'slower' : 'faster'}`
  }
  return (
    <tr>
      <th scope="row">{label}</th>
      <td className={styles.num}>{formatHours(calculatedHours)}</td>
      <td className={styles.num}>{actualHours === null ? '—' : formatHours(actualHours)}</td>
      <td className={styles.num}>{diff}</td>
    </tr>
  )
}
