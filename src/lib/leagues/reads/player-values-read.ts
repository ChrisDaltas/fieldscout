import type { SupabaseClient } from '@supabase/supabase-js'

import type { LeaguePlayerValue } from '@/hooks/use-league-player-values'
import type { Database } from '@/types/database'

/**
 * One week's `league_player_values` for one league — the read behind
 * `useLeaguePlayerValues`, taking the client it is given so the league
 * pages' server load (`src/lib/league-prefetch/`) runs the SAME function.
 * A read that fills PostgREST's page THROWS: 1000 rows is the cap, not the
 * week (CLAUDE.md).
 */
export async function readLeaguePlayerValues(
  supabase: SupabaseClient<Database>,
  leagueId: string,
  season: number,
  week: number,
): Promise<LeaguePlayerValue[]> {
  const { data, error } = await supabase
    .from('league_player_values')
    .select('player_id, projected_points, projected_missing, season_points, season_games')
    .eq('league_id', leagueId)
    .eq('season', season)
    .eq('week', week)
  if (error) throw error
  const rows = data ?? []
  if (rows.length >= 1000) throw new Error('league_player_values: the read hit the 1000-row cap')
  return rows.map((r) => ({
    ...r,
    projected_points: r.projected_points === null ? null : Number(r.projected_points),
    season_points: r.season_points === null ? null : Number(r.season_points),
  }))
}
