import type { SupabaseClient } from '@supabase/supabase-js'

import { PRESET_LINE_COLUMNS } from '@/lib/players/preset-scoring'
import { CURRENT_SEASON, FIRST_STATS_SEASON, REGULAR_SEASON_WEEKS } from '@/lib/stats/seasons'
import type { Database } from '@/types/database'

/**
 * One player's weekly box lines, for the career table and the game log: the
 * regular season of every year on file, read straight from the world-readable
 * `player_stats` (005). ≤ 5 × 18 rows; the read asserts it stayed far below
 * PostgREST's 1000-row cap so a short answer is a real one. No 'use client':
 * the public player page reads it on the server.
 */
export const PROFILE_BOX_COLUMNS = [
  'pass_attempts',
  'pass_completions',
  'pass_yards',
  'pass_tds',
  'interceptions',
  'rush_attempts',
  'rush_yards',
  'rush_tds',
  'targets',
  'receptions',
  'receiving_yards',
  'receiving_tds',
  'fumbles_lost',
  'two_point_conversions',
  'fg_made',
  'fg_attempted',
  'fg_made_40_plus',
  'fg_made_50_plus',
  'xp_made',
  'xp_attempted',
  'def_sacks',
  'def_interceptions',
  'def_fumble_recoveries',
  'def_tds',
  'def_safeties',
  'def_points_allowed',
  'def_yards_allowed',
] as const
export type ProfileBoxColumn = (typeof PROFILE_BOX_COLUMNS)[number]

/** The box columns plus what the preset scorer needs (past-season Fpts). */
const PROFILE_LINE_SELECT = ['season', 'week', 'is_live', ...new Set([...PROFILE_BOX_COLUMNS, ...PRESET_LINE_COLUMNS])].join(', ')

export type ProfileStatLine = {
  season: number
  week: number
  is_live: boolean | null
} & Partial<Record<ProfileBoxColumn, number | null>>

/** Seasons read: every one on file. */
export const PROFILE_SEASON_SPAN = CURRENT_SEASON - FIRST_STATS_SEASON + 1

export const profileStatLinesKey = (playerId: string | null, currentSeason: number | undefined) =>
  ['mobile-pprofile-stat-lines', playerId ?? 'none', currentSeason ?? 0] as const

export async function readProfileStatLines(
  supabase: SupabaseClient<Database>,
  playerId: string,
  currentSeason: number,
): Promise<ProfileStatLine[]> {
  const seasons = Array.from({ length: PROFILE_SEASON_SPAN }, (_, i) => currentSeason - i)
  const { data, error } = await supabase
    .from('player_stats')
    .select(PROFILE_LINE_SELECT)
    .eq('player_id', playerId)
    .eq('stat_type', 'weekly')
    .in('season', seasons)
    .gte('week', 1)
    .lte('week', REGULAR_SEASON_WEEKS)
    .order('season', { ascending: false })
    .order('week', { ascending: true })
  if (error) throw error
  const rows = (data ?? []) as unknown as ProfileStatLine[]
  if (rows.length >= 1000) throw new Error('player_stats: the profile read hit the 1000-row cap')
  return rows
}
