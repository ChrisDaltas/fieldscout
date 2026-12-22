/**
 * losers-bracket.test.ts — the losers bracket on both layouts and in the
 * service that carries it (§11.5, v2.16.123; migration 228; D854).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { MobileBracket } from '@/components/mobile/league/league/mobile-bracket'
import { playoffsFirst } from '@/lib/leagues/api/inseason-reads'
import { readPlayoffBracket, type PlayoffBracketDoc } from '@/lib/leagues/api/playoffs-service'
import { defaultsForTeamCount } from '@/lib/leagues/settings/league-settings'
import { useOverrideMode } from '@/stores/commish-override-store'

import { postseasonLabel } from './matchup-view-ops'
import { PlayoffBracket } from './playoff-bracket'
import { bracketProjectionWeeks, losersBracketOf, losersLeftOutCopy, losersRoundLabel } from './playoff-bracket-ops'
import { BRACKET_NAMES, BUILT_DOC, BUILT_WITH_LOSERS_DOC, LOSERS_BRACKET, PROJECTED_DOC, T } from './playoff-bracket.fixtures'
import { overriddenWeeksByTeam } from './standings-table-ops'

vi.mock('@/stores/commish-override-store', async (importOriginal) => {
  const orig = await importOriginal<typeof import('@/stores/commish-override-store')>()
  return { ...orig, useOverrideMode: vi.fn(() => false) }
})

const withLosers = (over: Partial<typeof LOSERS_BRACKET>): PlayoffBracketDoc => ({ ...BUILT_DOC, losers_bracket: { ...LOSERS_BRACKET, ...over } })

function render(node: React.ReactElement): string {
  return renderToStaticMarkup(createElement(QueryClientProvider, { client: new QueryClient() }, node))
}
const desktop = (doc: PlayoffBracketDoc, myRole = 'manager', compact = false) =>
  render(createElement(PlayoffBracket, { doc, teamNames: BRACKET_NAMES, leagueTimeZone: null, myRole, myTeamId: T.golf, finalStandings: null, irSlots: [], compact }))
const mobile = (doc: PlayoffBracketDoc) =>
  render(createElement(MobileBracket, { doc, pending: false, problem: false, onRetry: () => {}, teamNames: BRACKET_NAMES, teamIds: [...BRACKET_NAMES.keys()], myTeamId: T.golf, irSlots: [] }))
/** The markup from the losers bracket on. */
const losersPart = (html: string) => html.slice(html.indexOf('data-losers-bracket'))

describe('when there is a losers bracket to show', () => {
  it('on by default for a new league', () => {
    expect(defaultsForTeamCount(12).consolation_bracket).toBe(true)
  })

  it.each([
    ['a database without migration 228', BUILT_DOC],
    ['the setting off', { ...BUILT_DOC, losers_bracket: { enabled: false, reason: 'off' } } as PlayoffBracketDoc],
    ['one team out', withLosers({ reason: 'too_few_teams', rounds: 0, round_list: [] })],
    ['no weeks left', withLosers({ reason: 'no_weeks_left', rounds: 0, round_list: [] })],
  ])('%s: nothing is drawn', (_, doc) => {
    expect(losersBracketOf(doc)).toBeNull()
    expect(desktop(doc)).not.toContain('Losers bracket')
    expect(mobile(doc)).not.toContain('Losers bracket')
  })
})

describe.each([
  ['desktop', desktop],
  ['mobile', mobile],
])('the losers bracket on %s', (_, draw) => {
  it('sits under the title bracket with its games, and names who has none', () => {
    const html = draw(BUILT_WITH_LOSERS_DOC)
    expect(html.indexOf('Championship')).toBeLessThan(html.indexOf('data-losers-bracket'))
    const part = losersPart(html)
    for (const name of ['Golf', 'Juliet', 'Hotel', 'India']) expect(part).toContain(name)
    expect(part).toContain('88.50')
    expect(part).toContain('Losers final')
    expect(part).not.toContain('Championship')
    expect(part).toContain('No game for Kilo and Lima')
  })

  it('mid-season it is a projection', () => {
    const doc: PlayoffBracketDoc = {
      ...PROJECTED_DOC,
      losers_bracket: {
        ...LOSERS_BRACKET,
        left_out: [],
        start_round: 1,
        projected_round_1: [
          { home: LOSERS_BRACKET.entrants[0]!, away: LOSERS_BRACKET.entrants[3]! },
          { home: LOSERS_BRACKET.entrants[1]!, away: LOSERS_BRACKET.entrants[2]! },
        ],
        round_list: LOSERS_BRACKET.round_list.map((r) => ({ ...r, built: false, games: [] })),
      },
    }
    const part = losersPart(draw(doc))
    expect(part).toContain('Golf')
    expect(part).toContain('TBD')
    expect(part).not.toContain('No game for')
  })

  it('names its winner', () => {
    expect(losersPart(draw(withLosers({ winner_team_id: T.india })))).toMatch(/Losers bracket winner.*India/)
  })
})

describe('the commissioner', () => {
  it('can reach a losers game’s score, and has no pairing door on it', () => {
    vi.mocked(useOverrideMode).mockReturnValue(true)
    const part = losersPart(desktop(BUILT_WITH_LOSERS_DOC, 'commissioner'))
    expect(part).toContain('data-result-link="m-l1-a"')
    expect(part).not.toContain('data-hand-pick-open')
    expect(losersPart(desktop(BUILT_WITH_LOSERS_DOC, 'manager'))).not.toContain('data-result-link')
    vi.mocked(useOverrideMode).mockReturnValue(false)
  })
})

describe('ops', () => {
  it('reads projections for the losers games with no score yet', () => {
    const wk16 = bracketProjectionWeeks(BUILT_WITH_LOSERS_DOC).find((w) => w.week === 16)
    expect(wk16?.teamIds).toEqual([T.delta, T.juliet])
  })
  it('labels and copy', () => {
    expect([1, 2, 3].map((r) => losersRoundLabel(r, 3))).toEqual(['Quarterfinals', 'Semifinals', 'Losers final'])
    expect(losersLeftOutCopy([])).toBeNull()
    expect(losersLeftOutCopy(['Kilo'])).toContain('No game for Kilo:')
    expect(['regular', 'secondary', 'playoff', 'consolation'].map(postseasonLabel)).toEqual([null, null, 'Playoffs', 'Losers bracket'])
  })
  it('lists the playoffs before the losers bracket, otherwise in stored order', () => {
    const rows = ['consolation', 'consolation', 'playoff', 'playoff'].map((round_type, id) => ({ id, round_type }))
    expect(playoffsFirst(rows).map((r) => r.id)).toEqual([2, 3, 0, 1])
  })
  it('a commissioner-adjusted losers game never marks the regular-season table', () => {
    const row = { week: 16, home_team_id: T.golf, away_team_id: T.juliet, is_overridden: true }
    expect(overriddenWeeksByTeam([{ ...row, round_type: 'consolation' }]).size).toBe(0)
    expect(overriddenWeeksByTeam([{ ...row, round_type: 'regular' }]).size).toBe(2)
  })
})

describe('the service', () => {
  const read = async (data: unknown) => readPlayoffBracket({ rpc: async () => ({ data, error: null }) } as unknown as Parameters<typeof readPlayoffBracket>[0], 'l')

  it('coerces a losers game’s figures like a title game’s, and keeps a missing score missing', async () => {
    const asText = JSON.parse(JSON.stringify(BUILT_WITH_LOSERS_DOC).replace(/"home_score":88.5/, '"home_score":"88.50"').replace(/"home_total":88.5/, '"home_total":"88.50"'))
    const { status, body } = await read(asText)
    expect(status).toBe(200)
    const game = losersBracketOf(body as unknown as PlayoffBracketDoc)!.round_list[0]!.games[0]!
    expect([game.home_total, game.weeks[0]!.home_score, game.weeks[0]!.away_score]).toEqual([88.5, 88.5, null])
  })
  it('fails loudly on a losers bracket without rounds', async () => {
    expect((await read({ ...BUILT_DOC, losers_bracket: { ...LOSERS_BRACKET, round_list: undefined } })).status).toBe(500)
  })
  it('passes the switched-off and older-database shapes through', async () => {
    expect((await read({ ...BUILT_DOC, losers_bracket: { enabled: false, reason: 'off' } })).status).toBe(200)
    expect((await read(BUILT_DOC)).status).toBe(200)
  })
})
