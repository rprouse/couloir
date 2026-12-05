// Phase 19: forecasts change a few times a day, so reopening a route (or
// switching between routes that share a trailhead) reuses an answer for a
// while instead of refetching. In memory only.

export const CONDITIONS_TTL_MS = 30 * 60 * 1000

interface Entry {
  at: number
  value: unknown
}

const entries = new Map<string, Entry>()

export function cacheGet<T>(key: string, now = Date.now()): T | undefined {
  const entry = entries.get(key)
  if (!entry) return undefined
  if (now - entry.at > CONDITIONS_TTL_MS) {
    entries.delete(key)
    return undefined
  }
  return entry.value as T
}

export function cacheSet(key: string, value: unknown, now = Date.now()): void {
  entries.set(key, { at: now, value })
}

// For tests.
export function resetConditionsCache(): void {
  entries.clear()
}
