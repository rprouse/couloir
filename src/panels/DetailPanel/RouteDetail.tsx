import { useState, useEffect } from 'react'
import styles from './DetailPanel.module.css'
import shared from './DetailPanel.shared.module.css'
import { useRoutesStore } from '../../store/routes'
import { useUiStore } from '../../store/ui'
import { ATES_LABELS, ROUTE_KIND_LABELS, TECHNICAL_DIFFICULTY_LABELS } from '../../types'
import type { ATES, Route, RouteKind, TechnicalDifficulty } from '../../types'
import { formatDistanceKm, formatElevationM, isValidHex } from '../../utils/format'
import { debug } from '../../utils/debug'
import { SlopeProfileSection } from '../../features/slopeProfile/SlopeProfileSection'
import { AspectSummarySection } from '../../features/aspectSummary/AspectSummarySection'
import { ConditionsSection } from '../../features/conditions/ConditionsSection'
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
import { reverseRoute } from '../../features/convert/reverseLine'
import { RouteAttributeFields } from './RouteAttributeFields'
import { isDrawnRoute, useRouteDrawStore } from '../../store/routeDraw'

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
  const update = useRoutesStore((s) => s.update)
  const openMunter = useMunterStore((s) => s.openLine)
  const startEditLine = useRouteDrawStore((s) => s.startEdit)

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

  // The map's arrows follow the line; pressing it again flips it back.
  const handleReverse = async () => {
    try {
      await update(route.id, reverseRoute(route))
    } catch (err) {
      debug('route reverse failed', err)
    }
  }

  return (
    <>
      <div className={styles.header}>
        <h2 className={styles.heading} title={route.name}>{route.name}</h2>
        <div className={styles.actions}>
          <IconButton
            icon="download"
            label="Download GPX"
            onClick={() =>
              downloadText(routeToGpx(route), gpxFilename(route.name, 'route'), 'application/gpx+xml')
            }
          />
          <IconButton icon="timer" label="Estimate time" onClick={() => openMunter('route', route.id)} />
          <IconButton icon="polyline" label="Edit line" onClick={() => startEditLine(route.id)} />
          <IconButton icon="swap_horiz" label="Reverse direction" onClick={() => void handleReverse()} />
          <IconButton icon="edit" label="Edit" onClick={() => editCurrent()} />
          <ConfirmDelete onConfirm={handleDelete} />
        </div>
      </div>

      {route.description && (
        <p className={styles.subtle}>{route.description}</p>
      )}

      <section className={shared.section}>
        <div className={shared.metricsGrid}>
          <Metric label="Kind" value={ROUTE_KIND_LABELS[route.kind]} />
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

      <SlopeProfileSection entityId={route.id} geojson={route.geojson} />

      <AspectSummarySection entityId={route.id} geojson={route.geojson} />

      <ConditionsSection routeId={route.id} geojson={route.geojson} />

      <FolderView entityType="route" entityId={route.id} folderId={route.folder_id} />

      <section className={shared.section}>
        <h3>Tags</h3>
        <TagPills tagIds={route.tags} />
      </section>

      <section className={shared.section}>
        <h3>Source</h3>
        <p className={styles.subtle}>
          {isDrawnRoute(route) ? 'Drawn in Couloir' : route.source_filename ?? 'Unknown'}
        </p>
      </section>
    </>
  )
}

function RouteEdit({ route }: { route: Route }): JSX.Element {
  const update = useRoutesStore((s) => s.update)
  const openEntity = useUiStore((s) => s.openEntity)

  const [name, setName] = useState(route.name)
  const [description, setDescription] = useState(route.description)
  const [kind, setKind] = useState<RouteKind>(route.kind)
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
    setKind(route.kind)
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
        kind,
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
          <button type="button" className={styles.save} onClick={onSave} disabled={!canSave}>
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
