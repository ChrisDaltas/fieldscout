/**
 * The cached pool (R1503) is what production reads for a preset player page's
 * total, average and ranks, so it has to prepare lines the way the page's own
 * weekly cells do (K0). A pool that read stored lines would show a kicker a top
 * row of 10 above cells of 13 and 8. No database: the Supabase stand-in returns
 * only what a read selected.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { CoreStatsPayload } from '@/lib/players/core-stats-ops'
import { BASS_2026_WK1, BOSWELL_2026_WK8, cowboysThroughKickoff, fakeSupabase, storedGame } from '@/lib/players/preset-scoring.fixtures'

import { readPublicCoreStats } from '@/lib/players/public-core-stats'

import { GET } from './route'

const cached = vi.hoisted(() => [] as string[][])
const viewer = vi.hoisted(() => ({ user: { id: 'viewer' } as { id: string } | null, touched: [] as string[] }))

vi.mock('next/cache', () => ({
  unstable_cache: (run: () => Promise<unknown>, keys: string[]) => {
    cached.push(keys)
    return run
  },
}))

const tables = {
  players: [
    { id: 'BASS', position: 'K', bye_week: null },
    { id: 'DAL', position: 'DEF', bye_week: null },
  ],
  // The calendar, so there is a week whose projection could be read.
  nfl_weeks: [{ season: 2026, week: 9, starts_at: '2026-11-03T00:00:00Z', correction_window_ends_at: null }],
  player_weekly_projections: [{ week: 10, season: 2026, player_id: 'BASS', stats: { pat_made: 3 }, fetched_at: '2026-11-03T00:00:00Z' }],
  player_stats: [storedGame('BASS', 2026, 1, BASS_2026_WK1), storedGame('BASS', 2026, 8, BOSWELL_2026_WK8), ...cowboysThroughKickoff()],
}

vi.mock('@supabase/supabase-js', () => ({ createClient: () => fakeSupabase(tables) }))
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => {
    const db = fakeSupabase(tables)
    return {
      from: (table: string) => {
        viewer.touched.push(table)
        return db.from(table)
      },
      rpc: (name: string) => {
        viewer.touched.push(name)
        return db.rpc(name)
      },
      auth: { getUser: async () => ({ data: { user: viewer.user } }) },
    }
  },
}))

async function read(id: string) {
  const response = await GET(new Request(`http://test/api/players/${id}/core-stats?scoring=espn_standard`), { params: Promise.resolve({ id }) })
  expect(response.status).toBe(200)
  return (await response.json()) as { total_points: number; weekly: Array<{ week: number; points: number | null }> }
}

describe('GET /api/players/[id]/core-stats, a preset, through the cached pool', () => {
  beforeEach(() => {
    cached.length = 0
    viewer.user = { id: 'viewer' }
    viewer.touched.length = 0
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://test')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'test')
  })

  it('a kicker: the total is his worked-out games, 13 + 8, and agrees with the weekly cells', async () => {
    const body = await read('BASS')
    expect(cached).toHaveLength(1)
    expect(cached[0]?.slice(0, 3)).toEqual(['player-core-stats-pool', 'espn_standard', '2026'])
    expect(body.total_points).toBe(21)
    expect(body.weekly.filter((cell) => cell.points !== null).map((cell) => [cell.week, cell.points])).toEqual([
      [1, 13],
      [8, 8],
    ])
  })

  it('a D/ST: a refused live game adds nothing, −2 + 5 = 3 (stored lines would pay it +5)', async () => {
    const body = await read('DAL')
    expect(cached).toHaveLength(1)
    expect(body.total_points).toBe(3)
  })
})

describe('GET /api/players/[id]/core-stats, by who asks', () => {
  const ask = (query: string) => GET(new Request(`http://test/api/players/BASS/core-stats${query}`), { params: Promise.resolve({ id: 'BASS' }) })

  beforeEach(() => {
    viewer.user = null
    viewer.touched.length = 0
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://test')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'test')
  })

  it('signed out, a league is refused before anything is read', async () => {
    const response = await ask('?league=11111111-1111-4111-8111-111111111111')
    expect(response.status).toBe(401)
    expect(viewer.touched).toEqual([])
  })

  it.each(['', '?scoring=ppr'])('signed out, a preset answers, says projections need sign-in, and never asks for them (%s)', async (query) => {
    const response = await ask(query)
    expect(response.status).toBe(200)
    const body = (await response.json()) as CoreStatsPayload
    expect(body).toMatchObject({ projections: 'sign_in', projected_points: null, total_points: 21, week: 9 })
    expect(body.weekly.every((cell) => cell.proj === null)).toBe(true)
    expect(viewer.touched).toContain('player_stats')
    expect(viewer.touched).not.toContain('player_weekly_projections')
  })

  it('signed in, projections are read as before', async () => {
    viewer.user = { id: 'viewer' }
    const body = (await (await ask('')).json()) as CoreStatsPayload
    expect(body.projections).toBe('on')
    expect(body.weekly.find((cell) => cell.week === 10)?.proj).toBe(3)
    expect(viewer.touched).toContain('player_weekly_projections')
  })

  it('is never cached publicly, whoever asks: one address, two answers', async () => {
    for (const user of [null, { id: 'viewer' }]) {
      viewer.user = user
      const response = await ask('')
      expect(response.headers.get('cache-control') ?? '').not.toMatch(/public|s-maxage/)
      expect(response.headers.get('cdn-cache-control')).toBeNull()
    }
  })

  it("the public page's own read is the signed-out answer, with no viewer's client", async () => {
    const signedOut = await (await ask('?scoring=ppr')).json()
    viewer.touched.length = 0
    expect(await readPublicCoreStats('BASS', 'ppr')).toEqual({ status: 200, body: signedOut })
    expect((await readPublicCoreStats('NOBODY')).status).toBe(404)
    expect(viewer.touched).toEqual([])
  })
})
