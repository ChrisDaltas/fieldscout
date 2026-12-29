import type { ScoringSystemKey } from './core-stats-ops'

/** One season under one scoring. Null points or ranks: no scored game. */
export interface SeasonRankLine {
  games: number
  total: number | null
  avg: number | null
  pos_rank: number | null
  overall_rank: number | null
}

/** The answer of `/api/players/[id]/season-ranks`. */
export interface SeasonRanksPayload {
  scoring: ScoringSystemKey
  /** Every season he has lines in, newest first, under `scoring`. */
  seasons: (SeasonRankLine & { season: number })[]
  /** The current season under each preset, in `SCORING_SYSTEM_KEYS` order. */
  this_season: (SeasonRankLine & { scoring: ScoringSystemKey })[]
}

export function playerSeasonRanksKey(playerId: string, scoring: ScoringSystemKey) {
  return ['player-season-ranks', playerId, scoring] as const
}
