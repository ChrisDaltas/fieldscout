import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * The Stats Center's numbers (K0): a kicker reads ESPN's table, and a refused
 * game adds no points, no count and no season totals. No database.
 */
import { BASS_2026_WK1, BOSWELL_2026_WK8, cowboysThroughKickoff, storedGame, teamSchedule, weeksThrough } from '@/lib/players/preset-scoring.fixtures'

const tables = vi.hoisted(() => ({ current: {} as Record<string, readonly Record<string, unknown>[]> }))

// The pool is read with the public key and shared (stats-cache.ts).
vi.mock('next/cache', () => ({ unstable_cache: (run: () => Promise<unknown>) => run }))
vi.mock('@supabase/supabase-js', async () => {
  const { fakeSupabase } = await import('@/lib/players/preset-scoring.fixtures')
  return { createClient: () => fakeSupabase(tables.current) }
})

import { GET } from './route'

const pool = [
  { id: 'K1', full_name: 'K One', position: 'K', team: 'BUF', projected_pts_ppr: 116 },
  { id: 'DAL', full_name: 'Dallas', position: 'DEF', team: 'DAL', projected_pts_ppr: 90 },
  { id: 'SEA', full_name: 'Seattle', position: 'DEF', team: 'SEA', projected_pts_ppr: 106 },
]

interface PoolPlayer {
  id: string
  current_pts: number
  current_games: number
  last_pts: number
  last_games: number
  projected_pts: number | null
  games_left: number | null
  stats_current: Record<string, number>
}

async function read(): Promise<Map<string, PoolPlayer>> {
  const res = await GET(new Request('http://x.test/api/players/builder?scoring=ppr'))
  expect(res.status).toBe(200)
  const body = (await res.json()) as { players: PoolPlayer[] }
  return new Map(body.players.map((p) => [p.id, p]))
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://test')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'test')
  tables.current = {
    players: pool,
    // Only the weeks these players have finished games in are over.
    nfl_games: [...teamSchedule('BUF', { final: [1, 8] }), ...teamSchedule('DAL', { final: [5, 6] }), ...teamSchedule('SEA', { final: [] })],
    player_stats: [
      storedGame('K1', 2026, 1, BASS_2026_WK1),
      storedGame('K1', 2026, 8, BOSWELL_2026_WK8),
      ...cowboysThroughKickoff(),
      storedGame('SEA', 2026, 1, { sack: 2 }, { def_points_allowed: null, def_yards_allowed: 300, is_live: true }),
    ],
  }
})

describe('/api/players/builder', () => {
  it('a kicker reads ESPN table: Bass 13 + Boswell 8, paced on scored games', async () => {
    const k = (await read()).get('K1')
    expect(k).toMatchObject({ current_pts: 21, current_games: 2, projected_pts: 178.5 })
  })

  it('a refused game adds no points, no count and no totals', async () => {
    const dal = (await read()).get('DAL')
    expect(dal).toMatchObject({ current_pts: 3, current_games: 2, projected_pts: 25.5 })
    expect(dal?.stats_current.def_sacks).toBe(4)
  })

  it('a D/ST whose only game is refused has 0 games and falls through to its stored projection', async () => {
    const sea = (await read()).get('SEA')
    expect(sea).toMatchObject({ current_pts: 0, current_games: 0, projected_pts: 106 })
    expect(sea?.stats_current.def_sacks).toBeUndefined()
  })

  it('projects over the games left: none on IR, none added back, and a preseason number cut to what is left', async () => {
    const wr = (id: string, status: string) => ({ id, full_name: id, position: 'WR', team: 'LAR', status, projected_pts_ppr: 170 })
    const games = (id: string, weeks: number[]) => weeks.map((week) => storedGame(id, 2026, week, { rec: 10, rec_yd: 100 }))
    tables.current = {
      players: [wr('IR7', 'IR'), wr('BACK', 'Questionable'), wr('IR0', 'IR'), wr('NEW', 'Active'), { ...wr('LOST', 'Active'), team: 'XXX' }],
      nfl_games: teamSchedule('LAR', { final: weeksThrough(16, 10) }),
      player_stats: [...games('IR7', weeksThrough(7)), ...games('BACK', weeksThrough(11, 10))],
    }
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const out = await read()
    const shown = Object.fromEntries([...out].map(([id, p]) => [id, [p.projected_pts, p.games_left]]))
    expect(shown).toEqual({ IR7: [140, 0], BACK: [240, 2], IR0: [0, 0], NEW: [20, 2], LOST: [null, null] })
    expect(log).toHaveBeenCalledWith(expect.stringContaining('XXX'))
    log.mockRestore()
  })

  it('cuts the shared pool to the positions, teams and limit asked for', async () => {
    const ids = async (query: string) => {
      const res = await GET(new Request(`http://x.test/api/players/builder?${query}`))
      return ((await res.json()) as { players: PoolPlayer[] }).players.map((p) => p.id)
    }
    // Projection order: K1 178.5, SEA 106, DAL 25.5.
    expect(await ids('scoring=ppr')).toEqual(['K1', 'SEA', 'DAL'])
    expect(await ids('scoring=ppr&positions=DEF')).toEqual(['SEA', 'DAL'])
    expect(await ids('scoring=ppr&positions=k,def&teams=dal')).toEqual(['DAL'])
    expect(await ids('scoring=ppr&limit=1')).toEqual(['K1'])
    expect(await ids('scoring=ppr&teams=GB')).toEqual([])
  })
})
