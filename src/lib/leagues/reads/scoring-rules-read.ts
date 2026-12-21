import type { SupabaseClient } from '@supabase/supabase-js'

import type { Database, Json } from '@/types/database'

/**
 * The scoring rules a league (or a standalone practice draft's template)
 * scores by — the read behind `useLeagueScoringFamily`, taking the client it
 * is given so the league pages' server load (`src/lib/league-prefetch/`)
 * runs the SAME function.
 *
 * A league's own snapshot wins; a league with no snapshot yet, and a
 * standalone draft (no `leagues` row at all — MP.6c / ledger F117), resolve
 * through `scoring_systems.rules`. `null` is an answer ("no rules to read"),
 * not a failure; a transport error THROWS.
 */
export async function readScoringRules(
  supabase: SupabaseClient<Database>,
  leagueId: string | null | undefined,
  scoringSystemId?: string | null,
): Promise<Json | null> {
  let systemId = scoringSystemId ?? null
  if (leagueId) {
    const { data: league, error } = await supabase
      .from('leagues')
      .select('scoring_rules_snapshot, scoring_system_id')
      .eq('id', leagueId)
      .maybeSingle()
    if (error) throw error
    if (league?.scoring_rules_snapshot != null) return league.scoring_rules_snapshot
    systemId = league?.scoring_system_id ?? null
  }
  if (!systemId) return null
  const { data: system, error: systemError } = await supabase
    .from('scoring_systems')
    .select('rules')
    .eq('id', systemId)
    .maybeSingle()
  if (systemError) throw systemError
  return system?.rules ?? null
}
