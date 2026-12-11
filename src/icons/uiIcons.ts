import { SYMBOL_PATHS } from './symbolPaths'

// Vendored Material Symbols used by the UI itself rather than offered as
// waypoint icons. Add the name here and to NAMES in
// scripts/fetch-material-symbols.mjs, then rerun the script.
export const UI_ICONS = [
  'add', 'add_a_photo', 'add_location_alt', 'chevron_right', 'close', 'create_new_folder', 'delete', 'download', 'drive_file_move', 'edit', 'more_horiz', 'polyline', 'swap_horiz', 'timer',
  'folder', 'upload_file', 'visibility', 'visibility_off',
] as const

export type UiIcon = (typeof UI_ICONS)[number]

export function uiIconPath(icon: UiIcon): string {
  return SYMBOL_PATHS[icon]
}
