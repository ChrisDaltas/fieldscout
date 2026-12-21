import type { QueryClient, QueryKey } from '@tanstack/react-query'

/**
 * Putting server-loaded data where a page's hooks read it — the PURE half of
 * `use-seed-queries.ts` (no React).
 *
 * A league page's server render loads its data once
 * (`src/lib/league-prefetch/`); these entries are that data, each under the
 * key of the hook that reads it. Seeding is only ever a head start: it never
 * replaces something newer, never cancels a read that is on its way, and a
 * part the server did not load is simply absent, so its hook fetches it as
 * before.
 */
export interface SeedEntry {
  queryKey: QueryKey
  data: unknown
}

/** When each load was first seen by THIS browser tab, by the load's id. */
const firstSeen = new Map<string, number>()
const FIRST_SEEN_MAX = 64

/**
 * The instant a load's data counts as read at: the moment this tab first
 * received it. Not the server's clock (the two can disagree by minutes) and
 * not "now" on every mount: going Back restores an old page with its old
 * load, and stamping that as fresh would hide data that may be many minutes
 * stale. Remembered by id, an old load keeps its first-seen instant, so the
 * hooks see it as stale, show it at once and re-read it.
 */
export function seedInstant(seedId: string, now: number): number {
  const seen = firstSeen.get(seedId)
  if (seen !== undefined) return seen
  if (firstSeen.size >= FIRST_SEEN_MAX) {
    const oldest = firstSeen.keys().next().value
    if (oldest !== undefined) firstSeen.delete(oldest)
  }
  firstSeen.set(seedId, now)
  return now
}

/** Test seam: forget every load seen. */
export function resetSeedInstants(): void {
  firstSeen.clear()
}

/**
 * Writes each entry into the cache unless the cache already knows better:
 *  · data at least as new as this load stays ("new" by when this tab
 *    received each — a read that landed moments before the load arrived can
 *    be replaced by it; the gap is under one page load);
 *  · where there is already data, a read in flight, or one that was
 *    invalidated and is owed a re-read, is left to finish — its answer is
 *    newer than this load (a query with NO data yet is always given the
 *    load: something to show beats waiting, and the read still lands);
 *  · with `unobservedOnly`, a query some mounted component is reading is
 *    skipped (writing to it while rendering would update another component
 *    mid-render) — the caller seeds those after the render, in an effect.
 * Returns how many entries it wrote.
 */
export function seedQueryCache(
  client: QueryClient,
  entries: readonly SeedEntry[],
  at: number,
  options: { unobservedOnly?: boolean } = {},
): number {
  let written = 0
  for (const entry of entries) {
    if (entry.data === undefined) continue
    const query = client.getQueryCache().find({ queryKey: entry.queryKey, exact: true })
    if (query) {
      if (options.unobservedOnly && query.getObserversCount() > 0) continue
      const { data, dataUpdatedAt, fetchStatus, isInvalidated } = query.state
      // Nothing to show yet: the load is a head start even over a read that
      // is already on its way (whose answer replaces it when it lands).
      if (data !== undefined) {
        if (dataUpdatedAt >= at) continue
        if (fetchStatus === 'fetching' || isInvalidated) continue
      }
    }
    client.setQueryData(entry.queryKey, entry.data, { updatedAt: at })
    written += 1
  }
  return written
}
