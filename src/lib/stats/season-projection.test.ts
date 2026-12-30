/** The season projection's one rule: points so far + points per game × games left. */
import { describe, expect, it, vi } from 'vitest'

import { failingTable, fakeSupabase, teamSchedule, weeksThrough } from '@/lib/players/preset-scoring.fixtures'

import { gamesLeft, onLongTermInjuryList, projectedSeasonLine, projectedSeasonPoints, type SeasonSchedule } from './season-projection'
import { logTeamsWithoutSchedule, readSeasonSchedule } from './season-schedule'

const read = (rows: Record<string, unknown>[]) => readSeasonSchedule(fakeSupabase({ nfl_games: rows }), 2026)
const NONE: SeasonSchedule = { started: false, unfinishedWeeks: new Map() }
const preseason = await read(teamSchedule('LAR', { final: [] }))
/** Week 16 is over; weeks 17 and 18 are to come. */
const week17 = await read(teamSchedule('LAR', { final: weeksThrough(16, 10) }))
const LAR = { team: 'LAR', status: 'Active' }

describe('games left', () => {
  it.each([
    ['on IR after 7 games', { ...LAR, status: 'IR', playedWeeks: weeksThrough(7) }, 0],
    ['healthy, every game played', { ...LAR, playedWeeks: weeksThrough(16, 10) }, 2],
    ['back after missing 5', { ...LAR, playedWeeks: weeksThrough(11, 10) }, 2],
    ['no games yet', { ...LAR, playedWeeks: [] }, 2],
    ['no games and on IR', { ...LAR, status: 'IR', playedWeeks: [] }, 0],
    ['no games and on PUP, spelled out', { ...LAR, status: 'Physically Unable to Perform', playedWeeks: [] }, 0],
    ['no games and on NFI, spelled out', { ...LAR, status: 'Non Football Injury', playedWeeks: [] }, 0],
    ['out this week only', { ...LAR, status: 'Out', playedWeeks: weeksThrough(7) }, 2],
    ['no team', { team: null, status: 'Active', playedWeeks: [1] }, 0],
    ['a team that is not on the schedule', { team: 'XXX', status: 'Active', playedWeeks: [1] }, null],
  ])('two weeks to go, %s', (_, player, left) => {
    expect(gamesLeft(player, week17)).toBe(left)
  })

  it('a bye still to come is not a game', async () => {
    const schedule = await read(teamSchedule('LAR', { final: weeksThrough(8), bye: 14 }))
    expect(gamesLeft({ ...LAR, playedWeeks: weeksThrough(8) }, schedule)).toBe(9)
  })

  it('a game in progress counts once: as played with a line, as left without one', () => {
    expect(gamesLeft({ ...LAR, playedWeeks: weeksThrough(17, 10) }, week17)).toBe(1)
    expect(gamesLeft({ ...LAR, playedWeeks: weeksThrough(16, 10) }, week17)).toBe(2)
  })

  it('a traded player follows the team he is on now', async () => {
    const schedule = await read([...teamSchedule('LAR', { final: weeksThrough(9) }), ...teamSchedule('BUF', { final: weeksThrough(9, 5), bye: 5 })])
    // He had BUF's bye already; LAR's (week 10) is still ahead of him.
    expect(gamesLeft({ ...LAR, playedWeeks: weeksThrough(9, 5) }, schedule)).toBe(8)
  })

  it.each(['Active', 'IR', 'PUP'])('before the first final, %s changes nothing', (status) => {
    expect(gamesLeft({ team: 'LAR', status, playedWeeks: [] }, preseason)).toBe(17)
    expect(gamesLeft({ team: null, status, playedWeeks: [] }, preseason)).toBe(17)
    expect(gamesLeft({ team: 'LAR', status, playedWeeks: [1] }, preseason)).toBe(16)
  })

  it('no schedule at all: preseason without games, unknown with them', () => {
    expect(gamesLeft({ ...LAR, playedWeeks: [] }, NONE)).toBe(17)
    expect(gamesLeft({ ...LAR, playedWeeks: [1] }, NONE)).toBeNull()
  })
})

describe('the long-term injury list', () => {
  it.each([
    'IR',
    'ir',
    ' IR ',
    'Injured Reserve',
    'injured',
    'Injured',
    'PUP',
    'pup',
    'Physically Unable to Perform',
    'NFI',
    'Non Football Injury',
  ])('%j is on it', (status) => {
    expect(onLongTermInjuryList(status)).toBe(true)
  })
  it.each(['Out', 'Doubtful', 'Questionable', 'Sus', 'Suspended', 'NA', 'Active', '', null, undefined])('%j is not', (status) => {
    expect(onLongTermInjuryList(status)).toBe(false)
  })
})

describe('projected points', () => {
  it.each([
    ['no games left is exactly his points', { points: 173.6, games: 7, stored: 300, left: 0 }, 173.6],
    ['his pace over the games left', { points: 300, games: 15, stored: 100, left: 2 }, 340],
    ['a K or D/ST paces the same way, below zero too', { points: -6, games: 3, stored: 90, left: 2 }, -10],
    ['no games: the stored number, whole', { points: 0, games: 0, stored: 168.23, left: 17 }, 168.23],
    ['no games: the stored number, cut', { points: 0, games: 0, stored: 170, left: 2 }, 20],
    ['no games and none left', { points: 0, games: 0, stored: 168.2, left: 0 }, 0],
    ['no games and nothing stored', { points: 0, games: 0, stored: null, left: 17 }, null],
    ['games left not known', { points: 100, games: 5, stored: 100, left: null }, null],
    ['games left never sent', { points: 100, games: 5, stored: 100, left: undefined }, null],
  ])('%s', (_, input, expected) => {
    const out = projectedSeasonPoints(input)
    if (expected === null) expect(out).toBeNull()
    else expect(out).toBeCloseTo(expected, 9)
  })
})

describe('the projected stat line', () => {
  const totals = { receptions: 70, receiving_yards: 905 }
  const fullSeason = { receptions: 85.5, targets: null }
  it('paces totals, or cuts the full season, in whole numbers', () => {
    expect(projectedSeasonLine({ totals, games: 7, fullSeason, left: 0 })).toEqual(totals)
    expect(projectedSeasonLine({ totals, games: 7, fullSeason, left: 2 })).toEqual({ receptions: 90, receiving_yards: 1164 })
    expect(projectedSeasonLine({ totals: {}, games: 0, fullSeason, left: 2 })).toEqual({ receptions: 10, targets: null })
  })
  it('a whole season to come is the stored line untouched; an unknown one is empty', () => {
    expect(projectedSeasonLine({ totals: {}, games: 0, fullSeason, left: 17 })).toEqual(fullSeason)
    expect(projectedSeasonLine({ totals, games: 7, fullSeason, left: null })).toEqual({})
  })
})

describe('the schedule read', () => {
  it('keeps each team’s unfinished weeks, this season’s regular weeks only', async () => {
    const game = (over: Record<string, unknown>) => ({ season: 2026, week: 18, home_team: 'BUF', away_team: 'NYJ', status: 'final', ...over })
    const schedule = await read([
      game({ id: 'a' }),
      game({ id: 'b', week: 17, status: 'live' }),
      game({ id: 'c', week: 16, status: null }),
      game({ id: 'd', week: 19, status: 'scheduled' }),
      game({ id: 'e', season: 2025, week: 3, status: 'scheduled' }),
      game({ id: 'f', home_team: 'KC', away_team: 'DEN' }),
    ])
    expect(schedule.started).toBe(true)
    expect([...schedule.unfinishedWeeks].map(([team, weeks]) => [team, [...weeks].sort()])).toEqual([
      ['BUF', [16, 17]],
      ['NYJ', [16, 17]],
      ['KC', []],
      ['DEN', []],
    ])
  })

  it('a failed read throws', async () => {
    await expect(readSeasonSchedule(failingTable(fakeSupabase({}), 'nfl_games'), 2026)).rejects.toThrow('Could not read the 2026 schedule: down')
  })

  it('logs once for all the teams it has no games for, and not at all for none', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    logTeamsWithoutSchedule('here', new Set())
    expect(log).not.toHaveBeenCalled()
    logTeamsWithoutSchedule('here', new Set(['YYY', 'XXX']))
    expect(log).toHaveBeenCalledTimes(1)
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^here: .*XXX, YYY$/))
    log.mockRestore()
  })
})
