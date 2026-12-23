'use client'

import { useMemo } from 'react'

import { trendLists } from '@/components/mobile/home/home-ops'
import { usePlayerPool } from '@/hooks/use-player-pool'

/**
 * Home's "Trending players" data — the SAME read the desktop Home's trending
 * card makes (`usePlayerPool`, the whole active pool), so every screen
 * shares one copy. The trend is
 * the app's only one: projection vs last season (`trendLists`). There is no
 * add/drop or rostered-% source, so the design's "+502.1K" / "14.8% rostered"
 * are not shown.
 */
export function useMobileHomeTrending(rows = 5) {
  const query = usePlayerPool('ppr')
  const lists = useMemo(() => trendLists(query.data?.players ?? [], rows), [query.data, rows])
  return { ...lists, isPending: query.isPending, isError: query.isError && !query.data, refetch: query.refetch }
}
