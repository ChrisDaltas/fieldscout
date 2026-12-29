'use client'

import { useQuery } from '@tanstack/react-query'

import { profileStatLinesKey, type ProfileStatLine, readProfileStatLines } from '@/lib/players/profile-stat-lines'
import { createBrowserClient } from '@/lib/supabase/client'

export {
  PROFILE_BOX_COLUMNS,
  PROFILE_SEASON_SPAN,
  type ProfileBoxColumn,
  type ProfileStatLine,
} from '@/lib/players/profile-stat-lines'

/** One player's weekly box lines, every season on file (`readProfileStatLines`). */
export function useMobileProfileStatLines(playerId: string | null, currentSeason: number | undefined) {
  return useQuery({
    queryKey: profileStatLinesKey(playerId, currentSeason),
    enabled: Boolean(playerId) && currentSeason !== undefined,
    staleTime: 5 * 60_000,
    queryFn: (): Promise<ProfileStatLine[]> => readProfileStatLines(createBrowserClient(), playerId!, currentSeason!),
  })
}
