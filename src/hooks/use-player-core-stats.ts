'use client'

import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'

import { useAuth } from '@/hooks/use-auth'
import {
  coreStatsQuery,
  type CoreStatsPayload,
  heldFromBeforeSignIn,
  playerCoreStatsKey,
  type ScoringChoice,
} from '@/lib/players/core-stats-ops'

/** The player page's core-stats row (D486(10)/(11)) — `/api/players/[id]/core-stats`,
 *  scored under the chosen preset system or league; the key moves with the choice. */
export function usePlayerCoreStats(playerId: string, choice: ScoringChoice) {
  const { user } = useAuth()
  const query = useQuery({
    queryKey: playerCoreStatsKey(playerId, choice),
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<CoreStatsPayload> => {
      const res = await fetch(`/api/players/${encodeURIComponent(playerId)}/core-stats${coreStatsQuery(choice)}`)
      const body = await res.json().catch(() => null)
      if (!res.ok) throw new Error((body as { error?: string } | null)?.error ?? `core stats failed (${res.status})`)
      return body as CoreStatsPayload
    },
  })

  // The key holds no viewer: it would be unknown on first paint, and a signed-in
  // reader would read twice. The signed-out copy says so itself; read over it.
  const { refetch } = query
  const outdated = heldFromBeforeSignIn(Boolean(user), query.data?.projections)
  useEffect(() => {
    if (outdated) void refetch({ cancelRefetch: false })
  }, [outdated, refetch])

  return query
}
