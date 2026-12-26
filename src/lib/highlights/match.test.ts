import { describe, expect, it } from 'vitest'

import { FIXTURE_PLAYERS } from './__fixtures__/players'
import { findGame, type FindGameInput, type MatchGame, readVideo } from './match'
import { buildNameBook, readNames as readNamesIn } from './match-names'
import { teamsNamed } from './match-teams'

const index = buildNameBook(FIXTURE_PLAYERS)
const readNames = (title: string, team: string | null, book: typeof index) => {
  const { matches, refused } = readNamesIn(title, { team }, book)
  return { matches, refused }
}
const game = (week: number, away_team: string, home_team: string, kickoff_at: string): MatchGame => ({
  id: `${week}-${away_team}-${home_team}`,
  season: 2026,
  week,
  away_team,
  home_team,
  kickoff_at,
})
const games = [
  game(5, 'KC', 'NE', '2026-10-11T17:00:00Z'),
  game(14, 'NE', 'MIN', '2026-12-18T01:15:00Z'),
  game(15, 'NE', 'KC', '2026-12-22T01:15:00Z'),
  game(15, 'DEN', 'LV', '2026-12-20T21:05:00Z'),
  game(16, 'BUF', 'DEN', '2026-12-25T21:30:00Z'),
]
const read = (title: string, sourceTeam: string | null = null, durationSeconds: number | null = 40) =>
  readVideo({ title, sourceTeam, durationSeconds, publishedAt: '2026-12-22T04:44:00Z' }, index, games)
const featured = (title: string, sourceTeam: string | null = null) =>
  read(title, sourceTeam)?.players.find((p) => p.role === 'featured')?.playerId ?? null

describe('featured player', () => {
  it('is the one the title is about', () => {
    expect(featured('GAME WINNING TD BY HUNTER HENRY!!')).toBe('NE:Hunter Henry')
    expect(featured("Josh Allen's best plays vs. DJ Moore | Week 15", 'BUF')).toBe('BUF:Josh Allen')
  })

  it('is nobody when two share the play; both still appear', () => {
    const r = read('Tommy DeVito and Hunter Henry TD!')
    expect(r?.players.map((p) => p.role)).toEqual(['appears', 'appears'])
    expect(featured('Carson Beck & Tre Wallace touchdowns', 'ARI')).toBeNull()
    expect(featured("Somebody Else & Tre Wallace's best plays", 'ARI')).toBeNull()
  })

  it('is not the player the play happened to', () => {
    expect(featured('Riley Moss INT vs. Fernando Mendoza')).toBeNull()
    expect(featured('Riley Moss picks off Fernando Mendoza!')).toBeNull()
    expect(featured('Pick six off a tipped ball, Fernando Mendoza stunned')).toBeNull()
  })

  it('is not set on a full game', () => {
    const r = read('Tommy DeVito leads the way! Patriots vs Chiefs Game Highlights | Week 15', null, 900)
    expect(r).toMatchObject({ type: 'game_highlights', players: [{ playerId: 'NE:Tommy DeVito', role: 'appears' }] })
  })
})

describe('readNames refuses instead of guessing', () => {
  it('a name two players share, unless the team settles it', () => {
    expect(readNames('Mike Williams TD!', null, index)).toEqual({
      matches: [],
      refused: [{ name: 'mike williams', reason: 'shared_name' }],
    })
    expect(readNames('Mike Williams TD!', 'NYJ', index).matches[0].playerId).toBe('NYJ:Mike Williams')
  })

  it('does not read "NO" or "WAS" in capitals as a team', () => {
    const pair = buildNameBook([
      { id: 'a', full_name: 'Mike Williams', team: 'NO' },
      { id: 'b', full_name: 'Mike Williams', team: 'NYJ' },
    ])
    expect(readNames('NO WAY MIKE WILLIAMS!', null, pair).matches).toEqual([])
  })

  it('a defender, and a name from a team the channel is not', () => {
    expect(readNames('LB Josh Allen with the sack', null, index).refused).toEqual([{ name: 'josh allen', reason: 'defender' }])
    expect(readNames('Josh Allen with the sack', 'JAX', index).refused).toEqual([{ name: 'josh allen', reason: 'other_team' }])
  })

  it('throws on an unknown team', () => {
    expect(() => readNames('x', 'XYZ', index)).toThrow('unknown team')
  })
})

describe('teamsNamed', () => {
  it.each([
    ['Bucs vs. Ravens Full Game Highlights', ['BAL', 'TB']],
    ['OH MY, REGGIE #NYJvsAZ', ['ARI', 'NYJ']],
    ['WHAT A PLAY THAT WAS, NO WAY', []],
    ['New York and Los Angeles', []],
  ])('%s', (title, want) => expect(teamsNamed(title).sort()).toEqual(want))
  it.each(['KC CONCEPCION 66-YARD TD', "K.C. Concepcion's 66-yard TD"])('does not read the KC in a name as the Chiefs: %s', (title) => {
    expect(teamsNamed(title, ['kc concepcion'])).toEqual([])
    expect(teamsNamed(`${title} vs. KC`, ['kc concepcion'])).toEqual(['KC'])
  })
  it('ignores a city that is a player’s name', () => {
    expect(teamsNamed("Parker Washington's best plays vs. Texans", ['parker washington'])).toEqual(['HOU'])
  })
})

describe('findGame', () => {
  const find = (over: Partial<FindGameInput>) =>
    findGame(
      { title: '', type: 'game_highlights', publishedAt: '2026-12-22T04:44:00Z', namedTeams: [], sourceTeam: null, ...over },
      games,
    )

  it('uses the stated week, or the latest game before the video', () => {
    expect(find({ title: 'Week 5', namedTeams: ['NE', 'KC'] })).toMatchObject({ gameId: '5-KC-NE', week: 5 })
    expect(find({ namedTeams: ['NE', 'KC'] })).toMatchObject({ gameId: '15-NE-KC', week: 15, season: 2026 })
    expect(find({ sourceTeam: 'NE' }).gameId).toBe('15-NE-KC')
    expect(find({ playerTeam: 'NE' }).gameId).toBe('15-NE-KC')
    expect(find({ sourceTeam: 'NE', publishedAt: '2026-12-19T00:00:00Z' }).gameId).toBe('14-NE-MIN')
  })

  it.each([
    ['covers_many_games', { type: 'top_plays', title: 'Week 15' }],
    ['preseason', { title: '2026 Preseason Week 2', namedTeams: ['NE'] }],
    ['no_team', {}],
    ['too_many_teams', { namedTeams: ['NE', 'KC', 'DEN'] }],
    ['no_such_game', { title: 'Week 15', namedTeams: ['NE', 'DEN'] }],
    ['no_such_game', { title: 'Week 16', namedTeams: ['BUF', 'DEN'] }], // not kicked off yet
    ['no_such_game', { sourceTeam: 'NYJ' }],
  ] as const)('%s', (reason, over) => {
    expect(find(over)).toMatchObject({ gameId: null, reason })
  })

  it('says when a week has two games for one team', () => {
    const doubled = [...games, { ...games[2], id: 'copy' }]
    const input: FindGameInput = {
      title: 'Week 15',
      type: 'game_highlights',
      publishedAt: '2026-12-22T04:44:00Z',
      namedTeams: ['NE'],
      sourceTeam: null,
    }
    expect(findGame(input, doubled).reason).toBe('more_than_one_game')
  })
})

describe('readVideo', () => {
  it('takes the week from the game when the title has none', () => {
    expect(read('GAME WINNING TD BY HUNTER HENRY!!')).toMatchObject({
      type: 'player_highlights',
      week: 15,
      season: 2026,
      game: { gameId: '15-NE-KC' },
    })
  })
  describe('KC Concepcion, a Brown', () => {
    const week14 = [
      game(14, 'CIN', 'KC', '2026-12-13T18:00:00Z'),
      game(14, 'CLE', 'TEN', '2026-12-13T18:00:00Z'),
    ]
    const clip = (title: string, sourceTeam: string | null) =>
      readVideo({ title, sourceTeam, durationSeconds: 20, publishedAt: '2026-12-13T20:00:00Z' }, index, week14)

    it('is matched to the Browns game when only the two Browns are named', () => {
      const r = clip('SHEDEUR SANDERS TO KC CONCEPCION FOR A 66-YARD TD 😱⌚️', null)
      expect(r).toMatchObject({ type: 'player_highlights', teams: [], game: { gameId: '14-CLE-TEN' } })
    })
    it.each([null, 'CLE'])('is matched to the game his title names (channel %s)', (source) => {
      const r = clip("KC Concepcion's best plays from 2-TD game vs. Titans | Week 14", source)
      expect(r?.game.gameId).toBe('14-CLE-TEN')
      expect(r?.teams).not.toContain('KC')
    })
  })
  it('finds no game from players on different teams', () => {
    expect(read('Drake Maye and Patrick Mahomes trade touchdowns')?.game.reason).toBe('no_team')
  })
  it('is null for anything that is not a highlight', () => {
    expect(read('Mike Vrabel Press Conference', 'NE')).toBeNull()
  })
})
