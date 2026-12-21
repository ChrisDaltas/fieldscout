import type { SupabaseClient } from '@supabase/supabase-js'

import type { TeamLineupRow } from '@/hooks/use-lineup'
import type { LineupStarter } from '@/lib/leagues/api/lineup-service'
import type { Database } from '@/types/database'

/**
 * One team's stored lineup for one week, or `null` when no row exists yet —
 * the read behind `useLineup`, taking the client it is given so the league
 * pages' server load (`src/lib/league-prefetch/`) runs the SAME function.
 * Row-level security decides what the caller sees.
 */
export async function readTeamLineup(supabase: SupabaseClient<Database>, teamId: string, week: number): Promise<TeamLineupRow | null> {
  const { data, error } = await supabase
    .from('team_lineups')
    .select('id, team_id, season, week, slot_map, starters, bench, locked_at, edited_by_commish, set_at')
    .eq('team_id', teamId)
    .eq('week', week)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return {
    ...data,
    slot_map: (data.slot_map ?? {}) as Record<string, string>,
    starters: (data.starters ?? []) as unknown as LineupStarter[],
    bench: (data.bench ?? []) as unknown as string[],
  }
}
