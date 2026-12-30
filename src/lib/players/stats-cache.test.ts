/**
 * The shared stats (stats-cache.ts): one copy per version of the stats, a new
 * one the moment a stat line or player changes, and nothing of a viewer in it.
 * No database: `unstable_cache` is a plain keyed store here.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { forkTemplateDoc } from '@/lib/leagues/scoring/rules-doc'
import { SCORING_TEMPLATES } from '@/lib/leagues/scoring/templates'
import { fakeSupabase, storedGame, teamSchedule } from '@/lib/players/preset-scoring.fixtures'

const h = vi.hoisted(() => ({
  store: new Map<string, unknown>(),
  keptFor: [] as (number | undefined)[],
  tables: {} as Record<string, Record<string, unknown>[]>,
  clientKeys: [] as string[],
  fail: false,
  reads: 0,
}))

vi.mock('next/cache', () => ({
  unstable_cache: (run: () => Promise<unknown>, parts: string[], opts?: { revalidate?: number }) => async () => {
    h.keptFor.push(opts?.revalidate)
    const key = JSON.stringify(parts)
    if (!h.store.has(key)) h.store.set(key, await run())
    return h.store.get(key)
  },
}))
vi.mock('@supabase/supabase-js', () => ({
  createClient: (_url: string, key: string) => {
    h.clientKeys.push(key)
    const db = fakeSupabase(h.tables)
    return {
      from: (table: string) => {
        h.reads += 1
        if (h.fail) throw new Error('database down')
        return db.from(table)
      },
    }
  },
}))

import { sharedLeagueStandings, sharedPastSeasonStandings, sharedPlayerPool, sharedPresetStandings } from './stats-cache'

const rules = (name: string) => forkTemplateDoc(SCORING_TEMPLATES.find((t) => t.name === name)!.rules)
const wr = (yards: number, at: string) => ({ ...storedGame('WR1', 2026, 1, { rec: 5, rec_yd: yards }), updated_at: at })

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://test')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'public-key')
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key')
  h.store.clear()
  h.clientKeys.length = 0
  h.fail = false
  h.reads = 0
  h.tables = {
    players: [{ id: 'WR1', full_name: 'W One', position: 'WR', team: 'BUF', bye_week: null, updated_at: '2026-12-01T00:00:00Z' }],
    player_stats: [wr(100, '2026-12-20T18:00:00Z')],
    nfl_games: teamSchedule('BUF', { final: [1] }),
  }
})

describe('the shared pool', () => {
  it('is worked out once while the stats stay the same', async () => {
    const first = await sharedPlayerPool('ppr')
    h.reads = 0
    const second = await sharedPlayerPool('ppr')
    expect(second.players[0]?.current_pts).toBe(first.players[0]?.current_pts)
    // Only the two version checks, one per table.
    expect(h.reads).toBe(2)
    expect(h.store.size).toBe(1)
  })

  it('a changed stat line is seen by the very next reader', async () => {
    expect((await sharedPlayerPool('standard')).players[0]?.current_pts).toBe(10)
    h.tables.player_stats = [wr(150, '2026-12-20T18:00:30Z')]
    expect((await sharedPlayerPool('standard')).players[0]?.current_pts).toBe(15)
  })

  it('a copy made while an update may still be landing is made again once it settles', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T18:00:05Z') })
    try {
      expect((await sharedPlayerPool('standard')).players[0]?.current_pts).toBe(10)
      // The second batch: same row count, same time.
      h.tables.player_stats = [wr(150, '2026-12-20T18:00:00Z')]
      vi.setSystemTime(new Date('2026-12-20T18:01:05Z'))
      expect((await sharedPlayerPool('standard')).players[0]?.current_pts).toBe(15)
    } finally {
      vi.useRealTimers()
    }
  })

  it('lasts through a quiet spell: an expired copy is gone, not served while a new one is made', async () => {
    h.keptFor.length = 0
    await sharedPlayerPool('ppr')
    expect(h.keptFor).toEqual([24 * 60 * 60])
  })

  it('keeps each scoring apart', async () => {
    const [ppr, standard] = await Promise.all([sharedPlayerPool('ppr'), sharedPlayerPool('standard')])
    expect([ppr.players[0]?.current_pts, standard.players[0]?.current_pts]).toEqual([15, 10])
  })

  it('people who arrive together wait for one piece of work', async () => {
    await Promise.all([sharedPlayerPool('ppr'), sharedPlayerPool('ppr'), sharedPlayerPool('ppr')])
    expect(h.store.size).toBe(1)
  })

  it('a failed read throws and is not kept', async () => {
    h.fail = true
    await expect(sharedPlayerPool('ppr')).rejects.toThrow('database down')
    h.fail = false
    expect((await sharedPlayerPool('ppr')).players).toHaveLength(1)
  })

  it('is read with the public key, never the service role', async () => {
    await sharedPlayerPool('ppr')
    await sharedPresetStandings('ppr', 2026, 16)
    await sharedLeagueStandings(rules('ESPN Standard'), new Map(), 2026, 16)
    await sharedPastSeasonStandings('ppr', 2025)
    expect(new Set(h.clientKeys)).toEqual(new Set(['public-key']))
  })
})

describe("a past season's standings", () => {
  const last = (week: number, yards: number, at: string) => ({ ...storedGame('WR1', 2025, week, { rec: 5, rec_yd: yards }), updated_at: at })
  const copies = () => [...h.store.keys()].filter((key) => key.includes('player-past-season-pool')).length

  it('leaves out playoff weeks', async () => {
    h.tables.player_stats = [last(18, 100, '2026-02-01T00:00:00Z'), last(19, 100, '2026-02-01T00:00:00Z')]
    expect((await sharedPastSeasonStandings('ppr', 2025)).WR1).toMatchObject({ total: 15, games: 1 })
  })

  it("a game this season keeps the copy; a change to that season's own lines replaces it", async () => {
    const old = last(1, 100, '2026-02-01T00:00:00Z')
    h.tables.player_stats = [old, wr(100, '2026-12-20T18:00:00Z')]
    await sharedPastSeasonStandings('ppr', 2025)
    h.tables.player_stats = [old, wr(150, '2026-12-20T18:00:30Z')]
    await sharedPastSeasonStandings('ppr', 2025)
    expect(copies()).toBe(1)
    h.tables.player_stats = [last(1, 200, '2026-12-20T19:00:00Z'), wr(150, '2026-12-20T18:00:30Z')]
    expect((await sharedPastSeasonStandings('ppr', 2025)).WR1?.total).toBe(25)
    expect(copies()).toBe(2)
  })

  it('a copy made while that season is still being written is made again once it settles', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T18:00:05Z') })
    try {
      h.tables.player_stats = [last(1, 100, '2026-12-20T18:00:00Z')]
      expect((await sharedPastSeasonStandings('ppr', 2025)).WR1?.total).toBe(15)
      h.tables.player_stats = [last(1, 200, '2026-12-20T18:00:00Z')]
      vi.setSystemTime(new Date('2026-12-20T18:01:05Z'))
      expect((await sharedPastSeasonStandings('ppr', 2025)).WR1?.total).toBe(25)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('the shared league standings', () => {
  it('the same rules share a copy; different rules, or a different past week, do not', async () => {
    const std = rules('ESPN Standard')
    const ppr = rules('ESPN Full PPR')
    expect((await sharedLeagueStandings(std, new Map(), 2026, 16)).WR1?.total).toBe(10)
    await sharedLeagueStandings(rules('ESPN Standard'), new Map(), 2026, 16)
    expect(h.store.size).toBe(1)
    expect((await sharedLeagueStandings(ppr, new Map(), 2026, 16)).WR1?.total).toBe(15)
    expect((await sharedLeagueStandings(std, new Map([[1, ppr]]), 2026, 16)).WR1?.total).toBe(15)
    expect(h.store.size).toBe(3)
  })

  it('a preset and a league with the same rules stay apart (they prepare lines differently)', async () => {
    await sharedPresetStandings('espn_standard', 2026, 16)
    await sharedLeagueStandings(rules('ESPN Standard'), new Map(), 2026, 16)
    expect(h.store.size).toBe(2)
  })
})
