import { useMemo } from 'react'
import type { LineStringZ } from '../../types'
import { useRoutesStore } from '../../store/routes'
import { useTracksStore } from '../../store/tracks'
import { useMunterStore, type LegEdit } from '../../store/munter'
import { DEFAULT_TRAVEL, splitLine, type Grade, type LegInput, type LineLeg, type TravelMode } from './munter'

/** The line the calculator is working on, from a route, a track or a loaded file. */
export interface MunterLine {
  kind: 'route' | 'track'
  name: string
  geojson: LineStringZ
  /** Recorded times, for tracks with timestamps. */
  duration_s: number | null
  moving_time_s: number | null
  /** True for a loaded file that isn't in the library. */
  unsaved: boolean
}

export interface EffectiveLeg extends LineLeg, LegInput {
  grade: Grade
  travel: TravelMode
}

// Null in manual mode, or when the route/track has been deleted.
export function useMunterLine(): MunterLine | null {
  const source = useMunterStore((s) => s.source)
  const route = useRoutesStore((s) =>
    source.kind === 'route' ? s.routes.find((r) => r.id === source.id) : undefined,
  )
  const track = useTracksStore((s) =>
    source.kind === 'track' ? s.tracks.find((t) => t.id === source.id) : undefined,
  )

  return useMemo((): MunterLine | null => {
    if (source.kind === 'route' && route) {
      return { kind: 'route', name: route.name, geojson: route.geojson, duration_s: null, moving_time_s: null, unsaved: false }
    }
    if (source.kind === 'track' && track) {
      return {
        kind: 'track',
        name: track.name,
        geojson: track.geojson,
        duration_s: track.duration_s,
        moving_time_s: track.moving_time_s,
        unsaved: false,
      }
    }
    if (source.kind === 'file') {
      const p = source.parsed
      return {
        kind: p.kind,
        name: p.name,
        geojson: p.geojson,
        duration_s: p.kind === 'track' ? p.duration_s : null,
        moving_time_s: p.kind === 'track' ? p.moving_time_s : null,
        unsaved: !source.added,
      }
    }
    return null
  }, [source, route, track])
}

// The line's legs at the current threshold, with the user's edits applied.
export function applyLegEdits(legs: readonly LineLeg[], edits: Record<number, LegEdit>): EffectiveLeg[] {
  return legs.map((leg, k) => ({
    ...leg,
    grade: edits[k]?.grade ?? leg.grade,
    travel: edits[k]?.travel ?? DEFAULT_TRAVEL,
  }))
}

export function useMunterLegs(line: MunterLine | null): EffectiveLeg[] {
  const thresholdM = useMunterStore((s) => s.thresholdM)
  const legEdits = useMunterStore((s) => s.legEdits)
  const legs = useMemo(() => (line ? splitLine(line.geojson, thresholdM) : []), [line, thresholdM])
  return useMemo(() => applyLegEdits(legs, legEdits), [legs, legEdits])
}
