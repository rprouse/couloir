import styles from './FolderTree.module.css'
import { WaypointBadge } from '../../icons/WaypointBadge'
import { PHOTO_DOT_COLOR } from '../../map/layers/layerStyles'
import type { ItemMarker, LibraryItem } from '../../features/folders/libraryItems'
import type { OffMapReason } from '../../features/folders/visibility'
import { EyeSwitch } from './EyeSwitch'

const TYPE_LABEL = { route: 'Route', track: 'Track', waypoint: 'Waypoint', photo: 'Photo' } as const

const REASON_TEXT: Record<OffMapReason, string> = {
  category: 'Not on the map: this layer is switched off',
  folder: 'Not on the map: the folder is switched off',
  hidden: 'Not on the map: switched off',
  tag: 'Not on the map: hidden by the tag filter',
}

interface Props {
  item: LibraryItem
  offMap: OffMapReason | null
  onOpen: () => void
  onToggle: () => void
}

export function ItemRow({ item, offMap, onOpen, onToggle }: Props): JSX.Element {
  const name = item.name.trim() === '' ? `Untitled ${TYPE_LABEL[item.type].toLowerCase()}` : item.name
  return (
    <li
      className={offMap ? `${styles.item} ${styles.dim}` : styles.item}
      data-item={`${item.type}:${item.id}`}
      title={offMap ? REASON_TEXT[offMap] : undefined}
    >
      <Marker marker={item.marker} label={TYPE_LABEL[item.type]} />
      <button type="button" className={styles.itemName} onClick={onOpen}>
        {name}
      </button>
      <EyeSwitch on={!item.hidden} label={`Show ${name} on map`} onToggle={onToggle} />
    </li>
  )
}

function Marker({ marker, label }: { marker: ItemMarker; label: string }): JSX.Element {
  switch (marker.kind) {
    case 'route':
    case 'track':
      // Routes are dashed and tracks dotted, as on the map.
      return (
        <svg className={styles.marker} viewBox="0 0 16 16" role="img" aria-label={label}>
          <line
            x1="1" y1="8" x2="15" y2="8"
            stroke={marker.color}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={marker.kind === 'route' ? '4 3' : '0.5 3.5'}
          />
        </svg>
      )
    case 'waypoint':
      return <WaypointBadge icon={marker.icon} color={marker.color} size={16} label={label} />
    case 'photo':
      return (
        <svg className={styles.marker} viewBox="0 0 16 16" role="img" aria-label={label}>
          <circle cx="8" cy="8" r="4" fill={PHOTO_DOT_COLOR} stroke="var(--color-photo-frame)" strokeWidth="1.5" />
        </svg>
      )
  }
}
