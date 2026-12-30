/** The season cards' numbers: which lines count as games, and the box totals. */
import { describe, expect, it } from 'vitest'

import { CURRENT_SEASON, LAST_SEASON } from '@/lib/stats/seasons'

import { readPlayerStats } from './player-stats-service'
import { fakeSupabase, storedGame, teamSchedule } from './preset-scoring.fixtures'

const BLANK = { pass_attempts: 0, targets: 0 }

describe('readPlayerStats', () => {
  it('a line of zeros is not a game; a target with no catch is', async () => {
    const supabase = fakeSupabase({
      players: [{ id: 'p1', full_name: 'Test Receiver', position: 'WR', team: 'LAR', status: 'Active', projected_stats: null }],
      nfl_games: teamSchedule('LAR', { final: [1] }),
      player_stats: [
        storedGame('p1', LAST_SEASON, 1, { rec: 3, rec_yd: 40 }, { ...BLANK, targets: 5 }),
        storedGame('p1', LAST_SEASON, 2, {}, BLANK),
        storedGame('p1', LAST_SEASON, 3, {}, { ...BLANK, targets: 2 }),
        storedGame('p1', CURRENT_SEASON, 1, {}, BLANK),
      ],
    })
    const result = await readPlayerStats(supabase, 'p1')
    if (result.status !== 200) throw new Error('not found')
    const { current, last, projection } = result.body.seasons
    expect(last.gamesPlayed).toBe(2)
    expect(last.totals).toMatchObject({ targets: 7, receptions: 3, receiving_yards: 40 })
    expect(current.gamesPlayed).toBe(0)
    expect(projection).not.toHaveProperty('gamesPlayed')
  })
})
