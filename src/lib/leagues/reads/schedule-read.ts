import type { SupabaseClient } from '@supabase/supabase-js'

import type { LeagueSchedule, ScheduleMatchup, ScheduleMedianResult, ScheduleWeek } from '@/hooks/use-schedule'
import { playoffsFirst, POSTGREST_ROW_CAP } from '@/lib/leagues/api/inseason-reads'
import type { Database } from '@/types/database'

/**
 * The league's whole season — the week ladder, every pairing and the stored
 * median results — as ONE read that takes the client it is given.
 *
 * `useSchedule` runs it in the browser; the league pages' server load
 * (`src/lib/league-prefetch/`) runs the SAME function with the request's
 * client, so the data the server hands the page is by construction the data
 * the hook would have fetched. Row-level security decides what either sees:
 * a non-member reads two empty arrays (`useSchedule`'s header says why the
 * surface is the gate).
 *
 * A transport error THROWS rather than reading as an empty season, and a
 * full page of median rows is PostgREST's cap, not the whole season
 * (CLAUDE.md's loud-emptiness rule).
 */
export async function readLeagueSchedule(supabase: SupabaseClient<Database>, leagueId: string): Promise<LeagueSchedule> {
  const [weeksRes, matchupsRes, medianRes] = await Promise.all([
    supabase
      .from('league_weeks')
      .select('id, season, week, status, finalized_at, median_score')
      .eq('league_id', leagueId)
      .order('season', { ascending: true })
      .order('week', { ascending: true }),
    supabase
      .from('matchups')
      .select(
        'id, season, week, round_type, status, home_team_id, away_team_id, home_score, away_score, result, is_overridden',
      )
      .eq('league_id', leagueId)
      .order('week', { ascending: true })
      .order('round_type', { ascending: true })
      .order('id', { ascending: true }),
    supabase
      .from('team_week_results')
      .select('season, week, team_id, median_result, is_final')
      .eq('league_id', leagueId)
      .not('median_result', 'is', null)
      .order('season', { ascending: true })
      .order('week', { ascending: true })
      .order('team_id', { ascending: true }),
  ])
  if (weeksRes.error) throw weeksRes.error
  if (matchupsRes.error) throw matchupsRes.error
  if (medianRes.error) throw medianRes.error
  const medianResults = (medianRes.data ?? []) as ScheduleMedianResult[]
  // A full page is PostgREST's cap, not the whole season — a streak
  // counted from it could be wrong, so say so (CLAUDE.md).
  if (medianResults.length >= POSTGREST_ROW_CAP) {
    throw new Error(`team_week_results: ${medianResults.length} median rows reached the PostgREST cap — the read cannot be trusted as complete`)
  }
  return {
    weeks: (weeksRes.data ?? []) as ScheduleWeek[],
    matchups: playoffsFirst((matchupsRes.data ?? []) as ScheduleMatchup[]),
    median_results: medianResults,
  }
}
