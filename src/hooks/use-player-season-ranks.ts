'use client'

import { useQuery } from '@tanstack/react-query'

import type { ScoringSystemKey } from '@/lib/players/core-stats-ops'
import { playerSeasonRanksKey, type SeasonRanksPayload } from '@/lib/players/season-ranks-ops'

/** His points and ranks in every season on file (`/api/players/[id]/season-ranks`). */
export function usePlayerSeasonRanks(playerId: string, scoring: ScoringSystemKey, enabled: boolean) {
  return useQuery({
    queryKey: playerSeasonRanksKey(playerId, scoring),
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<SeasonRanksPayload> => {
      const res = await fetch(`/api/players/${encodeURIComponent(playerId)}/season-ranks?scoring=${scoring}`)
      const body = await res.json().catch(() => null)
      if (!res.ok || !body) throw new Error((body as { error?: string } | null)?.error ?? `season ranks failed (${res.status})`)
      return body as SeasonRanksPayload
    },
  })
}
