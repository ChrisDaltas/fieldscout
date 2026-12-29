import { systemTime } from '@/lib/leagues/time/time-provider'

import { type CoreStatsPayload, DEFAULT_SCORING_SYSTEM, type ScoringSystemKey } from './core-stats-ops'
import { readPlayerCoreStats } from './core-stats-service'
import { publicClient, sharedLeagueStandings, sharedPresetStandings } from './stats-cache'

export type PublicCoreStatsResult =
  | { status: 200; body: CoreStatsPayload }
  | { status: number; body: { error: string } }

/** What `/api/players/[id]/core-stats` answers a signed-out visitor, for a page
 *  built on the server. No cookies are read. */
export async function readPublicCoreStats(
  playerId: string,
  system: ScoringSystemKey = DEFAULT_SCORING_SYSTEM,
): Promise<PublicCoreStatsResult> {
  const result = await readPlayerCoreStats(publicClient(), playerId, { kind: 'system', system }, systemTime, {
    cache: { preset: sharedPresetStandings, league: sharedLeagueStandings },
    projections: 'sign_in',
  })
  return result as unknown as PublicCoreStatsResult
}
