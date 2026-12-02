import { useState, useEffect } from 'react'
import styles from './DetailPanel.module.css'
import shared from './DetailPanel.shared.module.css'
import { useRoutesStore } from '../../store/routes'
import { useUiStore } from '../../store/ui'
import { ATES_LABELS, TECHNICAL_DIFFICULTY_LABELS } from '../../types'
import type { ATES, Route, TechnicalDifficulty } from '../../types'
import { formatDistanceKm, formatElevationM, isValidHex } from '../../utils/format'
import { debug } from '../../utils/debug'
import { ElevationProfile } from '../../components/ElevationProfile/ElevationProfile'
import { TagPills } from './TagPills'
import { TagPicker } from '../../components/TagPicker/TagPicker'
import { ConfirmDelete } from './ConfirmDelete'
import { FolderEdit, FolderView } from './FolderField'
import { Metric } from './Metric'
import { IconButton } from './IconButton'
import { useMunterStore } from '../../store/munter'
import { routeToGpx, gpxFilename } from '../../utils/gpxWrite'
import { downloadText } from '../../utils/download'
import { LineTypeField, type LineType } from './LineTypeField'
import { convertRouteToTrack } from '../../features/convert/convertLine'

interface Props {
  routeId: string
  mode: 'view' | 'edit'
}

export function RouteDetail({ routeId, mode }: Props): JSX.Element {
  const route = useRoutesStore((s) => s.routes.find((r) => r.id === routeId)) ?? null
  if (!route) {
    return <div className={styles.subtle}>Route not found.</div>
  }
  return mode === 'view' ? <RouteView route={route} /> : <RouteEdit route={route} />
}

function RouteView({ route }: { route: Route }): JSX.Element {
  const editCurrent = useUiStore((s) => s.editCurrent)
  const closePanel = useUiStore((s) => s.closePanel)
  const remove = useRoutesStore((s) => s.remove)
  const openMunter = useMunterStore((s) => s.openLine)

  const handleDelete = async () => {
    try {
      await remove(route.id)
      closePanel()
    } catch (err) {
      // Error UI lands later (Phase 6 toast/error infrastructure). Log
      // for now so a stale UI race or storage hiccup doesn't surface as
      // an unhandled rejection.
      debug('route delete failed', err)
    }
  }

  return (
    <>
      <div className={styles.header}>
        <h2 className={styles.heading}>{route.name}</h2>
        <div className={styles.actions}>
          <IconButton
            icon="download"
            label="Download GPX"
            onClick={() =>
              downloadText(routeToGpx(route), gpxFilename(route.name, 'route'), 'application/gpx+xml')
            }
          />
          <IconButton icon="timer" label="Estimate time" onClick={() => openMunter('route', route.id)} />
          <IconButton icon="edit" label="Edit" onClick={() => editCurrent()} />
          <ConfirmDelete onConfirm={handleDelete} />
        </div>
      </div>

      {route.description && (
        <p className={styles.subtle}>{route.description}</p>
      )}

      <section className={shared.section}>
        <div className={shared.metricsGrid}>
          <Metric label="Distance" value={formatDistanceKm(route.distance_m)} />
          <Metric label="Gain" value={formatElevationM(route.elevation_gain_m)} />
          <Metric label="Loss" value={formatElevationM(route.elevation_loss_m)} />
          <Metric
            label="ATES"
            value={route.ates ? ATES_LABELS[route.ates] : 'Not rated'}
          />
          <Metric
            label="Technical"
            value={
              route.technical_difficulty
                ? TECHNICAL_DIFFICULTY_LABELS[route.technical_difficulty]
                : 'Not rated'
            }
          />
        </div>
      </section>

      <section className={shared.section}>
        <h3>Elevation profile</h3>
        <ElevationProfile geojson={route.geojson} />
      </section>

      <FolderView entityType="route" entityId={route.id} folderId={route.folder_id} />

      <section className={shared.section}>
        <h3>Tags</h3>
        <TagPills tagIds={route.tags} />
      </section>

      <section className={shared.section}>
        <h3>Source</h3>
        <p className={styles.subtle}>{route.source_filename ?? 'Unknown'}</p>
      </section>
    </>
  )
}

function RouteEdit({ route }: { route: Route }): JSX.Element {
  const update = useRoutesStore((s) => s.update)
  const openEntity = useUiStore((s) => s.openEntity)

  const [name, setName] = useState(route.name)
  const [description, setDescription] = useState(route.description)
  const [color, setColor] = useState(route.color)
  const [ates, setAtes] = useState<ATES | ''>(route.ates ?? '')
  const [tech, setTech] = useState<TechnicalDifficulty | ''>(route.technical_difficulty ?? '')
  const [tags, setTags] = useState<string[]>(route.tags)
  const [folderId, setFolderId] = useState<string | null>(route.folder_id)
  const [lineType, setLineType] = useState<LineType>('route')
  const converting = lineType === 'track'

  // Reload local state if the underlying route is replaced (e.g. duplicate
  // import re-applied). Keying on id+updated_at makes this exact.
  useEffect(() => {
    setName(route.name)
    setDescription(route.description)
    setColor(route.color)
    setAtes(route.ates ?? '')
    setTech(route.technical_difficulty ?? '')
    setTags(route.tags)
    setFolderId(route.folder_id)
    setLineType('route')
  }, [route.id, route.updated_at])

  const colorOk = isValidHex(color)
  const canSave = name.trim().length > 0 && (converting || colorOk)

  const onSave = async () => {
    if (!canSave) return
    try {
      if (converting) {
        const track = await convertRouteToTrack({ ...route, name: name.trim(), description, tags, folder_id: folderId })
        openEntity('track', track.id)
        return
      }
      await update(route.id, {
        name: name.trim(),
        description,
        color,
        ates: ates === '' ? null : ates,
        technical_difficulty: tech === '' ? null : tech,
        tags,
        folder_id: folderId,
      })
      openEntity('route', route.id)
    } catch (err) {
      // See note in RouteView.handleDelete — Phase 6 will replace this
      // with a user-visible error surface.
      debug('route save failed', err)
    }
  }

  const onCancel = () => openEntity('route', route.id)

  return (
    <>
      <div className={styles.header}>
        <h2 className={styles.heading}>Edit route</h2>
        <div className={styles.actions}>
          <button type="button" onClick={onCancel}>Cancel</button>
          <button type="button" onClick={onSave} disabled={!canSave}>
            Save
          </button>
        </div>
      </div>

      <section className={shared.section}>
        <label className={shared.field}>
          <span>Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className={shared.field}>
          <span>Description</span>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <LineTypeField current="route" value={lineType} onChange={setLineType} />
        {!converting && (
          <>
            <label className={shared.field}>
              <span>Color</span>
              <div className={shared.row}>
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                />
                <input
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  aria-invalid={!colorOk}
                />
              </div>
              {!colorOk && (
                <span className={styles.subtle}>Use #RRGGBB hex.</span>
              )}
            </label>
            <label className={shared.field}>
              <span>ATES</span>
              <select value={ates} onChange={(e) => setAtes(e.target.value as ATES | '')}>
                <option value="">— not rated</option>
                {(Object.keys(ATES_LABELS) as ATES[]).map((k) => (
                  <option key={k} value={k}>{ATES_LABELS[k]}</option>
                ))}
              </select>
            </label>
            <label className={shared.field}>
              <span>Technical difficulty</span>
              <select value={tech} onChange={(e) => setTech(e.target.value as TechnicalDifficulty | '')}>
                <option value="">— not rated</option>
                {(Object.keys(TECHNICAL_DIFFICULTY_LABELS) as TechnicalDifficulty[]).map((k) => (
                  <option key={k} value={k}>{TECHNICAL_DIFFICULTY_LABELS[k]}</option>
                ))}
              </select>
            </label>
          </>
        )}
      </section>

      <FolderEdit value={folderId} onChange={setFolderId} />

      <section className={shared.section}>
        <h3>Tags</h3>
        <TagPicker value={tags} onChange={setTags} />
      </section>
    </>
  )
}
