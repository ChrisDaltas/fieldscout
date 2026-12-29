/**
 * His ranks by season. The local database holds one season, so past seasons are
 * a fixture whose points and ranks are worked out by hand below.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { CoreStatsPayload } from '@/lib/players/core-stats-ops'
import { fakeSupabase, storedGame } from '@/lib/players/preset-scoring.fixtures'
import type { SeasonRanksPayload } from '@/lib/players/season-ranks-ops'

const h = vi.hoisted(() => ({ cached: [] as string[][], tables: {} as Record<string, Record<string, unknown>[]>, fail: '' }))

vi.mock('next/cache', () => ({
  unstable_cache: (run: () => Promise<unknown>, keys: string[]) => {
    h.cached.push(keys)
    return run
  },
}))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => {
    const db = fakeSupabase(h.tables)
    return {
      from: (table: string) => {
        if (table === h.fail) throw new Error('secret table detail')
        return db.from(table)
      },
    }
  },
}))

import { readPublicCoreStats } from '@/lib/players/public-core-stats'

import { GET } from './route'

const ask = (id: string, query = '') => GET(new Request(`http://test/api/players/${id}/season-ranks${query}`), { params: Promise.resolve({ id }) })
const ranks = async (id: string, query?: string) => {
  const response = await ask(id, query)
  expect(response.status).toBe(200)
  return (await response.json()) as SeasonRanksPayload
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://test')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'test')
  h.cached.length = 0
  h.fail = ''
  const player = (id: string, position: string) => ({ id, position, bye_week: 2 })
  h.tables = {
    players: [player('WR1', 'WR'), player('WR2', 'WR'), player('RB1', 'RB'), player('NEW', 'WR')],
    nfl_weeks: [],
    player_stats: [
      // 2025, PPR: WR1 10 + 10 catches = 20 · WR2 5 + 20 = 25 · RB1 30.
      // Standard: WR1 10 · WR2 20 · RB1 30.
      storedGame('WR1', 2025, 1, { rec: 5, rec_yd: 50 }),
      storedGame('WR1', 2025, 2, { rec: 5, rec_yd: 50 }),
      storedGame('WR1', 2025, 19, { rec: 20, rec_yd: 300 }),
      storedGame('WR2', 2025, 1, { rec: 5, rec_yd: 200 }),
      storedGame('RB1', 2025, 1, { rush_yd: 300 }),
      // 2026: WR1 out-catches WR2, who out-gains him.
      storedGame('WR1', 2026, 1, { rec: 10, rec_yd: 50 }),
      storedGame('WR2', 2026, 1, { rec: 1, rec_yd: 100 }),
    ],
  }
})

describe('GET /api/players/[id]/season-ranks', () => {
  it('every season on file, newest first, under the chosen scoring, and this season under all four', async () => {
    expect(await ranks('WR1', '?scoring=ppr')).toEqual({
      scoring: 'ppr',
      seasons: [
        { season: 2026, games: 1, total: 15, avg: 15, pos_rank: 1, overall_rank: 1 },
        // Week 2 is his bye THIS season; last season he played it. Week 19 is a playoff game.
        { season: 2025, games: 2, total: 20, avg: 10, pos_rank: 2, overall_rank: 3 },
      ],
      this_season: [
        { scoring: 'espn_standard', games: 1, total: 5, avg: 5, pos_rank: 2, overall_rank: 2 },
        { scoring: 'half_ppr', games: 1, total: 10, avg: 10, pos_rank: 2, overall_rank: 2 },
        { scoring: 'ppr', games: 1, total: 15, avg: 15, pos_rank: 1, overall_rank: 1 },
        { scoring: 'quarter_ppr', games: 1, total: 7.5, avg: 7.5, pos_rank: 2, overall_rank: 2 },
      ],
    })
    expect((await ranks('WR1')).scoring).toBe('espn_standard')
  })

  it("this season's line is the player page's tiles, from the same shared copy", async () => {
    const [line] = (await ranks('WR1', '?scoring=ppr')).this_season.filter((r) => r.scoring === 'ppr')
    const fromRanks = h.cached.find((k) => k[0] === 'player-core-stats-pool' && k[1] === 'ppr')
    h.cached.length = 0
    const tiles = (await readPublicCoreStats('WR1', 'ppr')).body as CoreStatsPayload
    expect(h.cached).toEqual([fromRanks])
    expect(line).toMatchObject({ total: tiles.total_points, avg: tiles.avg_points, games: tiles.games, pos_rank: tiles.pos_rank, overall_rank: tiles.overall_rank })
  })

  it('a season he has no lines in is not asked for', async () => {
    expect((await ranks('RB1')).seasons.map((s) => s.season)).toEqual([2025])
    expect(h.cached.some((k) => k[0] === 'player-core-stats-pool')).toBe(false)
    h.cached.length = 0
    const rookie = await ranks('NEW')
    expect(rookie.seasons).toEqual([])
    expect(rookie.this_season[0]).toEqual({ scoring: 'espn_standard', games: 0, total: null, avg: null, pos_rank: null, overall_rank: null })
    expect(h.cached).toEqual([])
  })

  it('an unknown player is a 404; a league, or a scoring that is not a preset, is a 400', async () => {
    expect((await ask('NOBODY')).status).toBe(404)
    expect((await ask('WR1', '?scoring=mine')).status).toBe(400)
    expect((await ask('WR1', '?league=11111111-1111-4111-8111-111111111111')).status).toBe(400)
  })

  it('a failed read is a 500 that says so, never an empty answer or a database message', async () => {
    h.fail = 'player_stats'
    const response = await ask('WR1')
    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ error: 'Could not load his season ranks. Try again.' })
  })
})
