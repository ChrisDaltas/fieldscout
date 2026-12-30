/**
 * The list payload's numbers (K0): each game scored alone by the one preset
 * scorer, with the current-versus-live split kept. No database: a stand-in that
 * returns only the columns the read selected.
 */
import { describe, expect, it, vi } from 'vitest'

import {
  BASS_2026_WK1,
  BOSWELL_2026_WK8,
  cowboysThroughKickoff,
  failingTable,
  fakeSupabase,
  KICKOFF_DST,
  storedGame,
  teamSchedule,
  weeksThrough,
} from '@/lib/players/preset-scoring.fixtures'

import { aggregateFantasyStats } from './aggregate-fantasy'

const players = [
  { id: 'BASS', position: 'K', team: 'BUF', status: 'Active', projected_pts_ppr: 116, projected_pts_standard: 116, projected_pts_half_ppr: 116 },
  { id: 'DAL', position: 'DEF', team: 'DAL', status: 'Active', projected_pts_ppr: 106, projected_pts_standard: 106, projected_pts_half_ppr: 106 },
  { id: 'SEA', position: 'DEF', team: 'SEA', status: 'Active', projected_pts_ppr: 106, projected_pts_standard: 106, projected_pts_half_ppr: 106 },
  { id: 'WR1', position: 'WR', team: 'LAR', status: 'Active', projected_pts_ppr: 200, projected_pts_standard: 150, projected_pts_half_ppr: 175 },
  { id: 'NONE', position: 'K', team: 'NYJ', status: 'Active', projected_pts_ppr: null, projected_pts_standard: null, projected_pts_half_ppr: null },
]

/** Only the weeks these players have finished games in are over. */
const nfl_games = [
  ...teamSchedule('BUF', { final: [1, 8] }),
  ...teamSchedule('DAL', { final: [5, 6] }),
  ...['SEA', 'LAR', 'NYJ'].flatMap((team) => teamSchedule(team, { final: [] })),
]

describe('aggregateFantasyStats', () => {
  it('a kicker reads ESPN table and paces on points per game: 21 over 2 games, 178.5', async () => {
    const client = fakeSupabase({
      players,
      nfl_games,
      player_stats: [storedGame('BASS', 2026, 1, BASS_2026_WK1), storedGame('BASS', 2026, 8, BOSWELL_2026_WK8)],
    })
    const stats = await aggregateFantasyStats(client, ['BASS'], 'standard')
    expect(stats.get('BASS')).toEqual({ current_pts: 21, current_games: 2, last_pts: null, last_games: 0, projected_pts: 178.5, games_left: 15 })
  })

  it('a refused game counts for nothing: Cowboys 5 and 6 final, 7 live at kickoff, is 3 over 2 games, pace 25.5, under every scoring', async () => {
    const client = fakeSupabase({ players, nfl_games, player_stats: cowboysThroughKickoff() })
    for (const scoring of ['ppr', 'half_ppr', 'standard'] as const) {
      const stats = await aggregateFantasyStats(client, ['DAL'], scoring)
      expect(stats.get('DAL'), scoring).toEqual({ current_pts: 3, current_games: 2, last_pts: null, last_games: 0, projected_pts: 25.5, games_left: 15 })
    }
  })

  it('every game refused falls through to the stored projection, as the Stats Center does', async () => {
    const client = fakeSupabase({ players, nfl_games, player_stats: [storedGame('SEA', 2026, 1, KICKOFF_DST, { is_live: true })] })
    const stats = await aggregateFantasyStats(client, ['SEA'], 'ppr')
    expect(stats.get('SEA')).toEqual({ current_pts: null, current_games: 0, last_pts: null, last_games: 0, projected_pts: 106, games_left: 17 })
  })

  it('K and D/ST with no number read null, not 0; a WR with no games still reads 0', async () => {
    const client = fakeSupabase({ players, nfl_games, player_stats: [] })
    const stats = await aggregateFantasyStats(client, ['NONE', 'WR1'], 'ppr')
    expect(stats.get('NONE')).toEqual({ current_pts: null, current_games: 0, last_pts: null, last_games: 0, projected_pts: null, games_left: 17 })
    expect(stats.get('WR1')).toEqual({ current_pts: 0, current_games: 0, last_pts: 0, last_games: 0, projected_pts: 200, games_left: 17 })
  })

  it('offense scores under the chosen scoring, and last season is its own bucket', async () => {
    const line = { rec: 10, rec_yd: 100, rec_td: 1 }
    const client = fakeSupabase({ players, nfl_games, player_stats: [storedGame('WR1', 2025, 1, line)] })
    const ppr = await aggregateFantasyStats(client, ['WR1'], 'ppr')
    const std = await aggregateFantasyStats(client, ['WR1'], 'standard')
    expect(ppr.get('WR1')?.last_pts).toBe(26)
    expect(std.get('WR1')?.last_pts).toBe(16)
    expect(ppr.get('WR1')?.last_games).toBe(1)
  })

  it('mock rows count toward current but never toward the live pace', async () => {
    const client = fakeSupabase({
      players,
      nfl_games: teamSchedule('BUF', { final: [1] }),
      player_stats: [
        storedGame('BASS', 2026, 1, BASS_2026_WK1),
        storedGame('BASS', 2026, 2, BOSWELL_2026_WK8, { source: 'mock' }),
      ],
    })
    const stats = await aggregateFantasyStats(client, ['BASS'], 'ppr')
    expect(stats.get('BASS')?.current_pts).toBe(21)
    expect(stats.get('BASS')?.current_games).toBe(2)
    expect(stats.get('BASS')?.projected_pts).toBe(221) // 13 live, paced over 17
  })

  it('a player with rows and no position fails loudly, so a list route shows no stats rather than a 0', async () => {
    const client = fakeSupabase({
      players: [{ id: 'GHOST', position: null, projected_pts_ppr: null }],
      player_stats: [storedGame('GHOST', 2026, 1, BASS_2026_WK1)],
    })
    await expect(aggregateFantasyStats(client, ['GHOST'], 'ppr')).rejects.toThrow(/no position/)
  })
})

describe('the season projection, with week 16 final and two games to come', () => {
  const nfl_games = ['LAR', 'BUF'].flatMap((team) => teamSchedule(team, { final: weeksThrough(16, 10) }))
  const wr = (id: string, over: Record<string, unknown> = {}) => ({
    id, position: 'WR', team: 'LAR', status: 'Active', projected_pts_ppr: 170, projected_pts_standard: 119, projected_pts_half_ppr: 144.5, ...over,
  })
  // 10 catches for 100 yards: 20 PPR points.
  const games = (id: string, weeks: number[]) => weeks.map((week) => storedGame(id, 2026, week, { rec: 10, rec_yd: 100 }))

  it('IR adds nothing, missed games are not added back, and no games yet is cut to what is left', async () => {
    const client = fakeSupabase({
      players: [wr('IR7', { status: 'IR' }), wr('BACK'), wr('FULL', { team: 'BUF' }), wr('IR0', { status: 'IR' }), wr('NEW'), wr('FA', { team: null })],
      nfl_games,
      player_stats: [...games('IR7', weeksThrough(7)), ...games('BACK', weeksThrough(11, 10)), ...games('FULL', weeksThrough(16, 10)), ...games('FA', [1])],
    })
    const stats = await aggregateFantasyStats(client, ['IR7', 'BACK', 'FULL', 'IR0', 'NEW', 'FA'], 'ppr')
    const read = Object.fromEntries([...stats].map(([id, s]) => [id, [s.projected_pts, s.games_left]]))
    expect(read).toEqual({ IR7: [140, 0], BACK: [240, 2], FULL: [340, 2], IR0: [0, 0], NEW: [20, 2], FA: [20, 0] })
  })

  it('a team with no schedule reads null, and the log says which', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const client = fakeSupabase({ players: [wr('X', { team: 'XXX' })], nfl_games, player_stats: games('X', [1]) })
    expect((await aggregateFantasyStats(client, ['X'], 'ppr')).get('X')).toMatchObject({ current_pts: 20, projected_pts: null, games_left: null })
    expect(log).toHaveBeenCalledWith(expect.stringContaining('XXX'))
    log.mockRestore()
  })

  it('a failed schedule read throws', async () => {
    const client = failingTable(fakeSupabase({ players: [wr('X')], nfl_games, player_stats: [] }), 'nfl_games')
    await expect(aggregateFantasyStats(client, ['X'], 'ppr')).rejects.toThrow(/schedule: down/)
  })
})
