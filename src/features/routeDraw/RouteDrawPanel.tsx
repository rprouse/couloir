import { useMemo, useState } from 'react'
import styles from './RouteDrawPanel.module.css'
import panelStyles from '../../panels/DetailPanel/DetailPanel.module.css'
import shared from '../../panels/DetailPanel/DetailPanel.shared.module.css'
import { useRouteDrawStore } from '../../store/routeDraw'
import { useRoutesStore } from '../../store/routes'
import { useMunterStore } from '../../store/munter'
import { resolveImportFolderId } from '../../store/folders'
import { DEFAULTS } from '../../types'
import type { ATES, RouteKind, TechnicalDifficulty } from '../../types'
import { elevationGainLoss, lineDistanceMeters } from '../../utils/geo'
import { formatDistanceKm, formatElevationM, isValidHex } from '../../utils/format'
import { ElevationProfile } from '../../components/ElevationProfile/ElevationProfile'
import { TagPicker } from '../../components/TagPicker/TagPicker'
import { FolderEdit } from '../../panels/DetailPanel/FolderField'
import { Metric } from '../../panels/DetailPanel/Metric'
import { RouteAttributeFields } from '../../panels/DetailPanel/RouteAttributeFields'
import { DEFAULT_TRAVEL, formatHours, splitLine, totals } from '../munter/munter'
import { flatten } from './lineModel'

// The route editor's panel (Phase 17), in the detail panel's place while a
// route is drawn or its line reshaped: live stats, profile, editing buttons,
// and for a new route the fields to save it with.
export function RouteDrawPanel(): JSX.Element | null {
  const session = useRouteDrawStore((s) => s.session)
  const line = useRouteDrawStore((s) => s.line)
  const [step, setStep] = useState<'draw' | 'details'>('draw')
  const [sessionSeen, setSessionSeen] = useState(session)
  // A new session starts on the drawing step.
  if (session !== sessionSeen) {
    setSessionSeen(session)
    setStep('draw')
  }

  if (!session) return null
  const enough = line.controls.length >= 2

  return (
    <aside className={`${panelStyles.panel} ${styles.panel}`} role="complementary" aria-label="Route editor">
      {session.kind === 'new' && step === 'details' && enough ? (
        <NewRouteDetails onBack={() => setStep('draw')} />
      ) : (
        <DrawStep onNext={() => setStep('details')} />
      )}
    </aside>
  )
}

function useLineStats() {
  const line = useRouteDrawStore((s) => s.line)
  const thresholdM = useMunterStore((s) => s.thresholdM)
  return useMemo(() => {
    const { geojson } = flatten(line)
    const { gain, loss } = elevationGainLoss(geojson)
    const legs = splitLine(geojson, thresholdM).map((leg) => ({
      grade: leg.grade,
      travel: DEFAULT_TRAVEL,
      distance_m: leg.distance_m,
      elevation_m: leg.elevation_m,
    }))
    return { geojson, distance: lineDistanceMeters(geojson), gain, loss, hours: totals(legs).travelHours }
  }, [line, thresholdM])
}

function DrawStep({ onNext }: { onNext: () => void }): JSX.Element {
  const s = useRouteDrawStore()
  const editedId = s.session?.kind === 'edit' ? s.session.routeId : null
  const routeName = useRoutesStore((st) => st.routes.find((r) => r.id === editedId)?.name)
  const stats = useLineStats()
  const count = s.line.controls.length
  const enough = count >= 2
  const isNew = s.session?.kind === 'new'

  return (
    <>
      <div className={panelStyles.header}>
        <h2 className={panelStyles.heading}>{isNew ? 'Draw route' : `Edit line: ${routeName ?? ''}`}</h2>
      </div>

      {count === 0 ? (
        <p className={panelStyles.subtle}>Click the map to start the route.</p>
      ) : (
        <p className={panelStyles.subtle}>
          Click to add points, drag a point to move it, drag or click a small handle to insert one.
          Click a point, then Delete to remove it.
        </p>
      )}

      {enough && (
        <section className={shared.section}>
          <div className={shared.metricsGrid}>
            <Metric label="Distance" value={formatDistanceKm(stats.distance)} />
            <Metric label="Gain" value={formatElevationM(stats.gain)} />
            <Metric label="Loss" value={formatElevationM(stats.loss)} />
            <Metric label="Time (skiing)" value={formatHours(stats.hours)} />
          </div>
        </section>
      )}

      {enough && (
        <section className={`${shared.section} ${styles.profile}`}>
          <h3>Elevation profile</h3>
          <ElevationProfile geojson={stats.geojson} height={120} />
        </section>
      )}

      {s.sampleError && <p className={styles.warning} role="alert">{s.sampleError}</p>}
      {s.saveError && <p className={styles.error} role="alert">{s.saveError}</p>}

      <div className={styles.tools}>
        <button type="button" onClick={s.undo} disabled={s.past.length === 0}>Undo</button>
        <button type="button" onClick={s.redo} disabled={s.future.length === 0}>Redo</button>
        <button type="button" onClick={s.removeSelected} disabled={s.selected === null}>Remove point</button>
        <button type="button" onClick={s.reverse} disabled={!enough}>Reverse</button>
      </div>

      {s.confirmingDiscard ? (
        <div className={styles.confirm} role="alertdialog" aria-label="Discard changes?">
          <span>Discard changes?</span>
          <div className={styles.footer}>
            <button type="button" onClick={s.keepEditing}>Keep editing</button>
            <button type="button" className={styles.danger} onClick={s.discard}>Discard</button>
          </div>
        </div>
      ) : (
        <div className={styles.footer}>
          <button type="button" onClick={s.requestCancel}>Cancel</button>
          {isNew ? (
            <button type="button" className={styles.primary} onClick={onNext} disabled={!enough}>
              Next
            </button>
          ) : (
            <button
              type="button"
              className={styles.primary}
              onClick={() => void s.saveEdit()}
              disabled={!enough || s.saving || !s.dirty}
            >
              {s.saving ? 'Saving…' : 'Save'}
            </button>
          )}
        </div>
      )}
    </>
  )
}

function NewRouteDetails({ onBack }: { onBack: () => void }): JSX.Element {
  const saveNew = useRouteDrawStore((s) => s.saveNew)
  const saving = useRouteDrawStore((s) => s.saving)
  const saveError = useRouteDrawStore((s) => s.saveError)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [kind, setKind] = useState<RouteKind>('other')
  const [color, setColor] = useState<string>(DEFAULTS.route.color)
  const [ates, setAtes] = useState<ATES | ''>('')
  const [tech, setTech] = useState<TechnicalDifficulty | ''>('')
  const [tags, setTags] = useState<string[]>([])
  const [folderId, setFolderId] = useState<string | null>(() => resolveImportFolderId())

  const canSave = name.trim().length > 0 && isValidHex(color) && !saving

  const onSave = () => {
    if (!canSave) return
    void saveNew({
      name: name.trim(),
      description,
      color,
      ates: ates === '' ? null : ates,
      technical_difficulty: tech === '' ? null : tech,
      kind,
      folder_id: folderId,
      tags,
    })
  }

  return (
    <>
      <div className={panelStyles.header}>
        <h2 className={panelStyles.heading}>Save route</h2>
      </div>

      <section className={shared.section}>
        <label className={shared.field}>
          <span>Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </label>
        <label className={shared.field}>
          <span>Description</span>
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <RouteAttributeFields
          kind={kind}
          onKind={setKind}
          color={color}
          onColor={setColor}
          ates={ates}
          onAtes={setAtes}
          tech={tech}
          onTech={setTech}
        />
      </section>

      <FolderEdit value={folderId} onChange={setFolderId} />

      <section className={shared.section}>
        <h3>Tags</h3>
        <TagPicker value={tags} onChange={setTags} />
      </section>

      {saveError && <p className={styles.error} role="alert">{saveError}</p>}

      <div className={styles.footer}>
        <button type="button" onClick={onBack} disabled={saving}>Back</button>
        <button type="button" className={styles.primary} onClick={onSave} disabled={!canSave}>
          {saving ? 'Saving…' : 'Save route'}
        </button>
      </div>
    </>
  )
}
