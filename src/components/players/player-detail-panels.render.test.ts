/**
 * The desktop card's fantasy panels with a game that can't be scored (K0): a
 * dash on that game, the average and bars over the rest, and never NaN.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import type { GameLogRow, PlayedSeason, PlayerStatsResponse, SeasonBlock } from '@/hooks/use-player-stats'

import { GameLogPanel, seasonsWithNumbers, StatsPanel, WeeklyPointsList } from './player-detail-panels'

const game = (week: number, ppr: number | null, standard: number | null = ppr): GameLogRow => ({
  week,
  source: 'sleeper',
  is_live: false,
  stats: {} as GameLogRow['stats'],
  fantasy: { ppr, standard },
})

const season = (fantasy: SeasonBlock['fantasy'], gamesPlayed: number): PlayedSeason => ({
  season: 2026,
  gamesPlayed,
  totals: {} as SeasonBlock['totals'],
  fantasy,
})

const response = (gameLog: GameLogRow[], fantasy: SeasonBlock['fantasy'], gamesPlayed: number): PlayerStatsResponse =>
  ({
    player: { position: 'DEF' },
    seasons: { current: season(fantasy, gamesPlayed), last: season(fantasy, gamesPlayed), projection: { season: 2026, totals: {}, fantasy, basis: gamesPlayed > 0 ? 'pace' : 'last_season' } },
    gameLog,
  }) as unknown as PlayerStatsResponse

describe('WeeklyPointsList', () => {
  it('skips a refused game in the average and bars and shows it as a dash', () => {
    const html = renderToStaticMarkup(createElement(WeeklyPointsList, { data: response([game(5, -2), game(6, 5), game(7, null)], { ppr: 3, standard: 3 }, 2) }))
    expect(html).toContain('>1.5<') // (−2 + 5) ÷ 2 scored games, not 3
    expect(html).toContain('>3<')
    expect(html).toContain('>–<')
    expect(html).not.toContain('NaN')
  })

  it('with every game refused it says there are none, and never prints NaN', () => {
    const html = renderToStaticMarkup(createElement(WeeklyPointsList, { data: response([game(1, null)], { ppr: null, standard: null }, 0) }))
    expect(html).toContain('No games logged yet')
    expect(html).not.toContain('NaN')
  })
})

describe('GameLogPanel and StatsPanel', () => {
  it('a null reads as a dash in the game log, with no NaN', () => {
    const html = renderToStaticMarkup(createElement(GameLogPanel, { data: response([game(5, -2), game(7, null)], { ppr: -2, standard: -2 }, 1) }))
    expect(html).toContain('-2.0')
    expect(html).toContain('–')
    expect(html).not.toContain('NaN')
  })

  it('a K or D/ST season with no number reads as a dash', () => {
    const html = renderToStaticMarkup(createElement(StatsPanel, { data: response([], { ppr: null, standard: null }, 0) }))
    expect(html).toContain('–')
    expect(html).not.toContain('NaN')
    expect(html).not.toContain('0.0') // not even "PPR / game 0.0" beside the dash
  })

  it('a projection has no games count, so no games and no per-game number', () => {
    const html = renderToStaticMarkup(createElement(StatsPanel, { data: response([], { ppr: 30, standard: 20 }, 2) }))
    expect(html.split('PPR / game')).toHaveLength(3) // this season and last season
    expect(html.match(/<\/span> games?/g)).toHaveLength(2)
  })

  it('on his page: his NFL stats first, and no card with nothing in it', () => {
    const text = (data: PlayerStatsResponse) => renderToStaticMarkup(createElement(StatsPanel, { data, onPage: true }))
    const both = text(response([], { ppr: 30, standard: 20 }, 2))
    expect(both).toContain('2026 projected')
    expect(both).not.toContain('PPR / game')
    const data = response([], { ppr: 0, standard: 0 }, 0)
    expect(text(data)).not.toContain('projected')
    expect(text(data)).not.toContain('2026 season')
    data.seasons.last = season({ ppr: 9, standard: 9 }, 3)
    data.seasons.projection.basis = 'pace'
    expect(seasonsWithNumbers(data.seasons)).toEqual({ current: false, projection: false, last: true })
    data.seasons.projection.basis = 'last_season'
    expect(seasonsWithNumbers(data.seasons).projection).toBe(true)
  })
})
