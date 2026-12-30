'use client'

import { useQueryClient } from '@tanstack/react-query'
import { useLayoutEffect, useMemo } from 'react'

import { seedInstant, seedQueryCache, type SeedEntry } from './use-seed-queries-ops'

/**
 * Seeds the query cache with data the server already loaded for this page,
 * so the hooks below find it there instead of fetching it
 * (`src/lib/league-prefetch/`; the rules are in `use-seed-queries-ops.ts`).
 *
 * BROWSER RENDERS ONLY — mount it behind `SeededQueries`
 * (`components/providers/seeded-queries.tsx`), which keeps it out of the
 * server's render and out of the render that attaches to the server's HTML.
 *
 * It writes in two steps. During the render: every query no mounted
 * component is reading yet, so the page's first paint already has the data.
 * Straight after it, in a layout effect: the ones a mounted component IS
 * reading (the league sidebar reads the league on every league page) — React
 * forbids updating another component mid-render. A hook's first fetch starts
 * from a later (passive) effect of the same commit, so by then the data is
 * there and no request is made.
 *
 * The same load is never taken as fresh twice (`seedInstant`).
 */
export function useSeedQueries(seedId: string, entries: readonly SeedEntry[]): void {
  const client = useQueryClient()

  useMemo(() => {
    seedQueryCache(client, entries, seedInstant(seedId, Date.now()), { unobservedOnly: true })
  }, [client, seedId, entries])

  useLayoutEffect(() => {
    seedQueryCache(client, entries, seedInstant(seedId, Date.now()))
  }, [client, seedId, entries])
}
