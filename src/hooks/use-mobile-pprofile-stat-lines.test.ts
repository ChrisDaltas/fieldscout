import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeSupabase } from '@/lib/players/preset-scoring.fixtures'

const h = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[] }))

// The hooks hand their options straight back, so the read runs without React.
vi.mock('@tanstack/react-query', async (original) => ({ ...(await original<object>()), useQuery: (options: unknown) => options }))
vi.mock('@/lib/supabase/client', () => ({ createBrowserClient: () => fakeSupabase({ player_stats: h.rows }) }))

import { useMobileListsLatestWeek } from './use-mobile-lists-timeframe-stats'
import { useMobileProfileStatLines } from './use-mobile-pprofile-stat-lines'

const run = <T,>(options: unknown) => (options as { queryFn: () => Promise<T> }).queryFn()
const row = (season: number, week: number) => ({ player_id: 'WR1', season, week, stat_type: 'weekly', is_live: false, source: null })

beforeEach(() => {
  h.rows = [row(2026, 17), row(2026, 19), row(2025, 18), row(2025, 19), row(2022, 1), row(2021, 1)]
})

describe('regular season only on the phone', () => {
  it("the profile's lines: every season on file back to 2022, no playoff week", async () => {
    const lines = await run<{ season: number; week: number }[]>(useMobileProfileStatLines('WR1', 2026))
    expect(lines.map((l) => [l.season, l.week])).toEqual([
      [2026, 17],
      [2025, 18],
      [2022, 1],
    ])
  })

  it("a list's latest week is never a playoff week, which its stats leave out", async () => {
    expect(await run<number | null>(useMobileListsLatestWeek(true))).toBe(17)
  })
})
