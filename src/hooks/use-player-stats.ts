'use client'

import { queryOptions, useQuery } from '@tanstack/react-query'

import { playerStatsKeys } from '@/lib/players/player-stats-keys'

// ---------------------------------------------------------------------------
// Response shape of /api/players/[id]/stats. The stat key list mirrors the
// columns that route selects, not the full PlayerStat row.
// ---------------------------------------------------------------------------

export interface StatTotals {
  pass_yards: number | null
  pass_tds: number | null
  interceptions: number | null
  pass_attempts: number | null
  pass_completions: number | null
  sacks_taken: number | null
  rush_attempts: number | null
  rush_yards: number | null
  rush_tds: number | null
  targets: number | null
  receptions: number | null
  receiving_yards: number | null
  receiving_tds: number | null
  fumbles_lost: number | null
  fg_made: number | null
  fg_attempted: number | null
  xp_made: number | null
  def_sacks: number | null
  def_interceptions: number | null
  def_tds: number | null
}

export interface SeasonBlock {
  season: number
  totals: StatTotals
  /** Null: a K or D/ST with no scored game, or no stored projection. A dash. */
  fantasy: { ppr: number | null; standard: number | null }
}

export interface PlayedSeason extends SeasonBlock {
  gamesPlayed: number
}

/** A whole season's worth: it has no games count. */
export interface ProjectedSeason extends SeasonBlock {
  basis: 'pace' | 'projections' | 'last_season'
}

export interface GameLogRow {
  week: number
  source: string | null
  is_live: boolean | null
  stats: StatTotals
  /** Null: this game can't be scored (a K or D/ST line with a stat missing). */
  fantasy: { ppr: number | null; standard: number | null }
}

export interface PlayerStatsPlayer {
  id: string
  full_name: string
  position: string
  team: string | null
  headshot_url: string | null
  status: string | null
  jersey_number: number | null
  height: string | null
  weight: number | null
  birth_date: string | null
  college: string | null
  experience_years: number
  bye_week: number | null
  draft_year: number | null
  draft_round: number | null
  draft_pick: number | null
  adp: number | null
  /** Strength of schedule rank, 1 = easiest – 32 = hardest. */
  sos: number | null
  /** Average auction price in dollars (ESPN live draft data). */
  auction_value: number | null
  injury_body_part: string | null
  injury_notes: string | null
  injury_start_date: string | null
  practice_participation: string | null
}

export interface PlayerStatsResponse {
  player: PlayerStatsPlayer
  seasons: { current: PlayedSeason; last: PlayedSeason; projection: ProjectedSeason }
  gameLog: GameLogRow[]
}

export { playerStatsKeys }

/** The player card's read — shared with the read-ahead (`use-warm-players`). */
export function playerStatsQuery(playerId: string) {
  return queryOptions({
    queryKey: playerStatsKeys.detail(playerId),
    staleTime: 60_000,
    queryFn: async () => {
      const res = await fetch(`/api/players/${playerId}/stats`)
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? `Stats failed (${res.status})`)
      }
      return (await res.json()) as PlayerStatsResponse
    },
  })
}

export function usePlayerStats(playerId: string | null | undefined) {
  return useQuery({
    ...playerStatsQuery(playerId ?? 'undefined'),
    enabled: Boolean(playerId),
  })
}
