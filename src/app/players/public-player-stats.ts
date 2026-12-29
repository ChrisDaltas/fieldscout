import { dehydrate, type DehydratedState, QueryClient } from '@tanstack/react-query'

import { DEFAULT_SCORING_SYSTEM, playerCoreStatsKey } from '@/lib/players/core-stats-ops'
import { playerStatsKeys } from '@/lib/players/player-stats-keys'
import { readPlayerStats } from '@/lib/players/player-stats-service'
import { profileStatLinesKey, readProfileStatLines } from '@/lib/players/profile-stat-lines'
import { readPublicCoreStats } from '@/lib/players/public-core-stats'
import { publicClient } from '@/lib/players/stats-cache'
import { CURRENT_SEASON } from '@/lib/stats/seasons'

/**
 * What the public page's first draw needs, under the keys its hooks read, so
 * the numbers are in the HTML. His past-season ranks are left to the browser:
 * a first read of them scores every season's whole player pool.
 *
 * A failed read throws. The cached page then keeps its last good copy, and an
 * empty one is never saved for an hour.
 */
export async function readPublicPlayerStats(playerId: string): Promise<DehydratedState> {
  const supabase = publicClient()
  const [stats, core, lines] = await Promise.all([
    readPlayerStats(supabase, playerId),
    readPublicCoreStats(playerId),
    readProfileStatLines(supabase, playerId, CURRENT_SEASON),
  ])
  for (const read of [stats, core]) {
    if ('error' in read.body) throw new Error(`Could not read the player's stats: ${read.body.error}`)
  }
  const client = new QueryClient()
  client.setQueryData(playerStatsKeys.detail(playerId), stats.body)
  client.setQueryData(playerCoreStatsKey(playerId, { kind: 'system', system: DEFAULT_SCORING_SYSTEM }), core.body)
  client.setQueryData(profileStatLinesKey(playerId, CURRENT_SEASON), lines)
  return dehydrate(client)
}
