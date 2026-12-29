/**
 * How he ranked, season by season. Every number comes from the shared pool
 * standings, so this season's line is the player page's own tiles.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

import type { TimeProvider } from '@/lib/leagues/time/time-provider'
import { REGULAR_SEASON_WEEKS } from '@/lib/stats/seasons'
import type { Database } from '@/types/database'

import { SCORING_SYSTEM_KEYS, type ScoringSystemKey } from './core-stats-ops'
import { CORE_STATS_DEFAULT_SEASON, type PoolEntry, type PoolStandings, presetWeek } from './core-stats-service'
import type { SeasonRankLine, SeasonRanksPayload } from './season-ranks-ops'
import { sharedPastSeasonStandings, sharedPresetStandings } from './stats-cache'

export type SeasonRanksResult =
  | { status: 200; body: SeasonRanksPayload }
  | { status: 404 | 500; body: { error: string } }

const NO_GAMES: SeasonRankLine = { games: 0, total: null, avg: null, pos_rank: null, overall_rank: null }

const rankLine = (entry: PoolEntry | undefined): SeasonRankLine =>
  entry
    ? { games: entry.games, total: entry.total, avg: entry.avg, pos_rank: entry.pos_rank, overall_rank: entry.overall_rank }
    : NO_GAMES

/** The seasons he has a regular-season line in, newest first. */
async function seasonsOnFile(supabase: SupabaseClient<Database>, playerId: string): Promise<number[]> {
  const { data, error } = await supabase
    .from('player_stats')
    .select('season')
    .eq('player_id', playerId)
    .gte('week', 1)
    .lte('week', REGULAR_SEASON_WEEKS)
  if (error) throw new Error(`player_stats: ${error.message}`)
  return [...new Set((data ?? []).map((row) => row.season))].sort((a, b) => b - a)
}

export async function readSeasonRanks(
  supabase: SupabaseClient<Database>,
  playerId: string,
  scoring: ScoringSystemKey,
  time: TimeProvider,
): Promise<SeasonRanksResult> {
  const current = CORE_STATS_DEFAULT_SEASON
  try {
    const { data: player, error } = await supabase.from('players').select('id').eq('id', playerId).maybeSingle()
    if (error) throw new Error(`players: ${error.message}`)
    if (!player) return { status: 404, body: { error: 'Player not found' } }

    const onFile = await seasonsOnFile(supabase, playerId)
    const week = onFile.includes(current) ? await presetWeek(supabase, current, time) : null
    const [thisSeason, past] = await Promise.all([
      Promise.all(
        SCORING_SYSTEM_KEYS.map(async (system): Promise<[ScoringSystemKey, PoolStandings]> => [
          system,
          onFile.includes(current) ? await sharedPresetStandings(system, current, week) : {},
        ]),
      ),
      Promise.all(
        onFile
          .filter((season) => season !== current)
          .map(async (season): Promise<[number, PoolStandings]> => [season, await sharedPastSeasonStandings(scoring, season)]),
      ),
    ])
    const bySystem = new Map(thisSeason)
    const bySeason = new Map<number, PoolStandings>([...past, [current, bySystem.get(scoring) ?? {}]])
    return {
      status: 200,
      body: {
        scoring,
        seasons: onFile.map((season) => ({ season, ...rankLine(bySeason.get(season)?.[playerId]) })),
        this_season: SCORING_SYSTEM_KEYS.map((system) => ({ scoring: system, ...rankLine(bySystem.get(system)?.[playerId]) })),
      },
    }
  } catch (err) {
    console.error('season ranks read failed:', err)
    return { status: 500, body: { error: 'Could not load his season ranks. Try again.' } }
  }
}
