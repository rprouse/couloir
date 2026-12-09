import { useMemo } from 'react'
import { create } from 'zustand'
import type { SnowpackNote, SnowpackSeason } from '../types'
import { getStorage } from '../storage/provider'
import { newId } from '../utils/id'
import { now } from '../utils/time'
import { compareNotes, phaseDatesFor, seasonOf, todayLocal, type SeasonPhaseDates } from '../features/snowpack/season'
import { parseSnowpackNote, parseSnowpackSeason } from '../features/snowpack/validate'

// Phase 25: the snowpack journal (notes and changed season dates), plus the
// season view and note dialog's open state. Library data: loaded by
// loadLibrary() and reset by resetLibrary(), which also closes the view.

/** What the note dialog edits: a note without its id, owner and timestamps. */
export type SnowpackNoteFields = Omit<SnowpackNote, 'id' | 'user_id' | 'created_at' | 'updated_at'>

export type SnowpackEditor = null | { mode: 'create'; date?: string } | { mode: 'edit'; id: string }

interface SnowpackState {
  notes: SnowpackNote[]            // compareNotes order
  seasons: SnowpackSeason[]        // stored (changed) seasons only
  loading: boolean
  loaded: boolean
  error: string | null

  load: () => Promise<void>
  /**
   * Checks the fields (parseSnowpackNote), shows the note at once and saves
   * it. A bad note throws SnowpackNoteError before anything changes; a failed
   * save puts the list back, sets `error` and rethrows.
   */
  createNote: (fields: SnowpackNoteFields) => Promise<SnowpackNote>
  updateNote: (id: string, fields: SnowpackNoteFields) => Promise<SnowpackNote>
  deleteNote: (id: string) => Promise<void>
  /** Saves a season's phase dates (checked by parseSnowpackSeason). */
  saveSeasonDates: (season: string, dates: SeasonPhaseDates) => Promise<void>
  clearError: () => void

  // View state, not persisted.
  viewOpen: boolean
  viewSeason: string
  editor: SnowpackEditor
  /** Opens the season view on the current season. */
  openView: () => void
  closeView: () => void
  setViewSeason: (season: string) => void
  openEditor: (editor: Exclude<SnowpackEditor, null>) => void
  closeEditor: () => void
}

function insertSorted(notes: readonly SnowpackNote[], note: SnowpackNote): SnowpackNote[] {
  return [...notes.filter((n) => n.id !== note.id), note].sort(compareNotes)
}

export const useSnowpackStore = create<SnowpackState>((set, get) => {
  // Optimistic write: apply `next` now, undo it if the save fails.
  const withRollback = async (next: Partial<SnowpackState>, save: () => Promise<void>): Promise<void> => {
    const before = { notes: get().notes, seasons: get().seasons }
    set({ ...next, error: null })
    try {
      await save()
    } catch (err) {
      set({ ...before, error: err instanceof Error ? err.message : String(err) })
      throw err
    }
  }

  const saveNote = async (note: SnowpackNote): Promise<SnowpackNote> => {
    const checked = parseSnowpackNote(note)
    await withRollback({ notes: insertSorted(get().notes, checked) }, () => getStorage().saveSnowpackNote(checked))
    return checked
  }

  return {
    notes: [],
    seasons: [],
    loading: false,
    loaded: false,
    error: null,

    load: async () => {
      set({ loading: true, error: null })
      try {
        const storage = getStorage()
        const [notes, seasons] = await Promise.all([storage.getSnowpackNotes(), storage.getSnowpackSeasons()])
        set({ notes: [...notes].sort(compareNotes), seasons, loading: false, loaded: true })
      } catch (err) {
        set({ error: err instanceof Error ? err.message : String(err), loading: false })
      }
    },

    createNote: (fields) => {
      const ts = now()
      return saveNote({ ...fields, id: newId(), user_id: 'local', created_at: ts, updated_at: ts })
    },

    updateNote: (id, fields) => {
      const existing = get().notes.find((n) => n.id === id)
      if (!existing) return Promise.reject(new Error(`snowpack note ${id} not found`))
      return saveNote({ ...existing, ...fields, id, updated_at: now() })
    },

    deleteNote: async (id) => {
      if (!get().notes.some((n) => n.id === id)) return
      await withRollback({ notes: get().notes.filter((n) => n.id !== id) }, () => getStorage().deleteSnowpackNote(id))
    },

    saveSeasonDates: async (season, dates) => {
      const existing = get().seasons.find((s) => s.season === season)
      const ts = now()
      const row = parseSnowpackSeason({
        season,
        user_id: existing?.user_id ?? 'local',
        winter_starts: dates.winter_starts,
        spring_starts: dates.spring_starts,
        created_at: existing?.created_at ?? ts,
        updated_at: ts,
      })
      const seasons = [...get().seasons.filter((s) => s.season !== season), row].sort((a, b) =>
        a.season < b.season ? -1 : a.season > b.season ? 1 : 0,
      )
      await withRollback({ seasons }, () => getStorage().saveSnowpackSeason(row))
    },

    clearError: () => set({ error: null }),

    viewOpen: false,
    viewSeason: seasonOf(todayLocal()),
    editor: null,
    openView: () => set({ viewOpen: true, viewSeason: seasonOf(todayLocal()) }),
    closeView: () => set({ viewOpen: false, editor: null }),
    setViewSeason: (season) => set({ viewSeason: season }),
    openEditor: (editor) => set({ editor }),
    closeEditor: () => set({ editor: null }),
  }
})

/** A season's phase dates: the stored ones, else the defaults. */
export function useSeasonPhases(season: string): SeasonPhaseDates {
  const row = useSnowpackStore((s) => s.seasons.find((r) => r.season === season))
  return useMemo(() => phaseDatesFor(season, row ? [row] : []), [season, row])
}
