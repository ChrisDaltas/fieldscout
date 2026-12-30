import type { SupabaseClient } from '@supabase/supabase-js'

import type { SeasonSchedule } from '@/lib/stats/season-projection'
import { REGULAR_SEASON_WEEKS } from '@/lib/stats/seasons'
import { type PageResponse, pageAll } from '@/lib/supabase/page-all'

interface GameRow {
  week: number
  home_team: string
  away_team: string
  status: string | null
}

/**
 * Which games each team still has to finish: the schedule behind every season
 * projection. `nfl_games` is readable by everyone, so any client works, the
 * browser's included. A season is 272 rows, one page.
 *
 * THROWS on a failed read: it must never look like "no games left".
 */
export async function readSeasonSchedule(supabase: SupabaseClient, season: number): Promise<SeasonSchedule> {
  let rows: GameRow[]
  try {
    rows = await pageAll<GameRow>(
      (from, to) =>
        supabase
          .from('nfl_games')
          .select('id, week, home_team, away_team, status', { count: 'exact' })
          .eq('season', season)
          .lte('week', REGULAR_SEASON_WEEKS)
          .order('id', { ascending: true })
          .range(from, to) as unknown as PageResponse<GameRow>,
    )
  } catch (err) {
    throw new Error(`Could not read the ${season} schedule: ${err instanceof Error ? err.message : String(err)}`)
  }

  const unfinishedWeeks = new Map<string, Set<number>>()
  let started = false
  for (const { week, home_team, away_team, status } of rows) {
    const final = status === 'final'
    if (final) started = true
    for (const team of [home_team, away_team]) {
      const weeks = unfinishedWeeks.get(team) ?? new Set<number>()
      if (!final) weeks.add(week)
      unfinishedWeeks.set(team, weeks)
    }
  }
  return { started, unfinishedWeeks }
}

/** Says which teams had no schedule, so a dash in the app has a reason in the
 *  log. One line per read, not one per player. */
export function logTeamsWithoutSchedule(where: string, teams: ReadonlySet<string>): void {
  if (teams.size === 0) return
  console.error(`${where}: no season projection, these teams have no games on the schedule: ${[...teams].sort().join(', ')}`)
}
