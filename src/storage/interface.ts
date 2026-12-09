import type {
  AtesArea,
  EntityType,
  ExportBundle,
  Folder,
  Photo,
  Route,
  SnowpackNote,
  SnowpackSeason,
  Tag,
  Track,
  Waypoint,
} from '../types'

export interface StorageProvider {
  /** Open the database, run pending migrations, and prepare for use. */
  init(): Promise<void>

  /** Release resources. Idempotent. */
  close(): Promise<void>

  // Routes
  getRoutes(): Promise<Route[]>
  getRoute(id: string): Promise<Route | null>
  saveRoute(route: Route): Promise<void>
  deleteRoute(id: string): Promise<void>
  getRouteBySourceHash(hash: string): Promise<Route | null>

  // Tracks
  getTracks(): Promise<Track[]>
  getTrack(id: string): Promise<Track | null>
  saveTrack(track: Track): Promise<void>
  deleteTrack(id: string): Promise<void>
  getTrackBySourceHash(hash: string): Promise<Track | null>

  // Waypoints
  getWaypoints(): Promise<Waypoint[]>
  getWaypoint(id: string): Promise<Waypoint | null>
  saveWaypoint(waypoint: Waypoint): Promise<void>
  deleteWaypoint(id: string): Promise<void>

  // Photos
  getPhotos(): Promise<Photo[]>
  getPhoto(id: string): Promise<Photo | null>
  savePhoto(photo: Photo, blob: Blob, thumb: Blob): Promise<void>
  /** Rewrite a photo's metadata row and tags. Blobs are untouched. Throws if the photo doesn't exist. */
  updatePhotoMetadata(photo: Photo): Promise<void>
  getPhotoBlob(id: string): Promise<Blob | null>
  getPhotoThumb(id: string): Promise<Blob | null>
  deletePhoto(id: string): Promise<void>

  // Tags
  getTags(): Promise<Tag[]>
  saveTag(tag: Tag): Promise<void>
  deleteTag(id: string): Promise<void>
  setEntityTags(
    entityType: EntityType,
    entityId: string,
    tagIds: string[],
  ): Promise<void>

  // ATES areas (Phase 12): terrain ratings imported from Avalanche Canada KMZ
  // files. Listed by name with full geometry; not tagged.
  getAtesAreas(): Promise<AtesArea[]>
  /** Insert or replace by id. */
  saveAtesArea(area: AtesArea): Promise<void>
  deleteAtesArea(id: string): Promise<void>

  // Folders (Phase 15): one level of named groups. Items point at a folder
  // through their own folder_id (null = Unfiled).
  /** Sorted by sort_order, then name ignoring case. */
  getFolders(): Promise<Folder[]>
  /** Insert or replace by id. */
  saveFolder(folder: Folder): Promise<void>
  /** Delete the folder; its items become Unfiled (never deleted). Unknown ids are a no-op. */
  deleteFolder(id: string): Promise<void>

  /**
   * Set the map switch (`hidden`) on the given items of one type. View state:
   * updated_at is left alone. Unknown ids are ignored; an empty list does nothing.
   */
  setHidden(entityType: EntityType, ids: string[], hidden: boolean): Promise<void>

  // Snowpack journal (Phase 25): dated notes on the home area's snowpack, and
  // each season's fall/winter/spring dates. Not tagged, filed or on the map.
  /** Sorted by date, then created_at, then id. */
  getSnowpackNotes(): Promise<SnowpackNote[]>
  /** Insert or replace by id. */
  saveSnowpackNote(note: SnowpackNote): Promise<void>
  /** Unknown ids are a no-op. */
  deleteSnowpackNote(id: string): Promise<void>
  /** Only seasons whose dates were changed, sorted by season. */
  getSnowpackSeasons(): Promise<SnowpackSeason[]>
  /** Insert or replace by (user_id, season). */
  saveSnowpackSeason(season: SnowpackSeason): Promise<void>

  // Backup (in-memory shape; ZIP packaging lives in src/features/backup)
  exportAll(): Promise<{
    bundle: ExportBundle
    photos: Map<string, Blob>
    thumbs: Map<string, Blob>
  }>
}

/**
 * A provider that can also merge a whole backup in: SQL (on the server) and
 * in-memory. The browser's HttpStorageProvider deliberately isn't one: bulk
 * restore is a server command (`cli.js restore`), never an API route.
 */
export interface ImportableStorage extends StorageProvider {
  /** Merge a backup: newer rows win by updated_at, nothing is deleted. */
  importAll(
    bundle: ExportBundle,
    photos: Map<string, Blob>,
    thumbs: Map<string, Blob>,
  ): Promise<void>
}
