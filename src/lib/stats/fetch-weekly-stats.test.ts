import { describe, expect, it } from 'vitest'

import { fakeSupabase } from '@/lib/players/preset-scoring.fixtures'

import { fetchWeeklyStatsForPlayers } from './fetch-weekly-stats'

const row = (season: number, week: number | null) => ({ id: `${season}-${week}`, player_id: 'WR1', season, week })
const supabase = fakeSupabase({ player_stats: [row(2025, 18), row(2025, 19), row(2025, 22), row(2025, null), row(2026, 1)] })

const ids = async (includeWeekNull?: boolean) => {
  const rows = await fetchWeeklyStatsForPlayers<{ id: string }>({ supabase, playerIds: ['WR1'], seasons: [2025, 2026], select: 'id', includeWeekNull })
  return rows.map((r) => r.id)
}

describe('fetchWeeklyStatsForPlayers', () => {
  it('stops at week 18: playoff weeks never reach a season total', async () => {
    expect(await ids()).toEqual(['2025-18', '2026-1'])
  })

  it('the season-total rows (no week) still come back when asked for, and playoff weeks still do not', async () => {
    expect(await ids(true)).toEqual(['2025-18', '2025-null', '2026-1'])
  })
})
