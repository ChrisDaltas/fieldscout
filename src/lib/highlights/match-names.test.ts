import { describe, expect, it } from 'vitest'

import { FIXTURE_PLAYERS } from './__fixtures__/players'
import { cleanTitle } from './match-teams'
import { buildNameBook, type NameContext, readNames } from './match-names'
import { readVideo } from './match'

const WEEK = { season: 2026, week: 15 }
const EXTRA = [
  { id: 'GB:Jayden Reed', full_name: 'Jayden Reed', team: 'GB' },
  { id: 'BUF:Kyle Allen', full_name: 'Kyle Allen', team: 'BUF' },
  // Traded since: he played week 15 for Denver.
  { id: 'JAX:J.K. Dobbins', full_name: 'J.K. Dobbins', team: 'JAX' },
  { id: 'NE:DeMario Douglas', full_name: 'DeMario Douglas', team: 'NE' },
  { id: 'MIN:Myles Price', full_name: 'Myles Price', team: 'MIN' },
]
const players = [...FIXTURE_PLAYERS, ...EXTRA]
const didNotPlay = ['BUF:Kyle Allen', 'PIT:Pat Freiermuth']
const book = buildNameBook(
  players,
  players.filter((p) => !didNotPlay.includes(p.id)).map((p) => ({ ...WEEK, playerId: p.id, team: p.full_name === 'J.K. Dobbins' ? 'DEN' : p.team })),
)
const team = (team: string): NameContext => ({ team, week: WEEK })
const network: NameContext = { team: null, network: true, week: WEEK }
const found = (title: string, context: NameContext) => readNames(title, context, book).matches.map((m) => `${m.playerId.split(':')[1]} ${m.rule}`)

describe('short names on a team channel', () => {
  it.each([
    ['WATSON TD', 'GB', ['Christian Watson team_surname']],
    ['BREEEEEECE TD ✈️', 'NYJ', ['Breece Hall team_first_name']],
    ['Touchdown Tee', 'CIN', ['Tee Higgins nickname']],
    ['K9 PUNCHES IT HOME 🥊', 'KC', ['Kenneth Walker III nickname']],
    ['#DakPrescott powers in 4️⃣ the TD!', 'DAL', ['Dak Prescott hashtag']],
    ['Waiting on this one #skattebo #touchdown', 'NYG', ['Cam Skattebo hashtag']],
    // The other Allen did not play that week.
    ['A thing of beauty from Allen to Shakir.', 'BUF', ['Josh Allen team_surname', 'Khalil Shakir team_surname']],
    ['#CeeDeeLamb picks up the first on 4th down', 'DAL', ['CeeDee Lamb hashtag']],
    ['TOUCHDOWN POP‼️', 'NE', ['DeMario Douglas nickname']],
    ['Dobbins takes it in for 6', 'DEN', ['J.K. Dobbins team_surname']],
    ['J.K. Dobbins runs it in 🔥', 'DEN', ['J.K. Dobbins unique_name']],
  ])('%s', (title, abbr, want) => expect(found(title, team(abbr))).toEqual(want))

  it.each([
    ['no capital, no hashtag', 'watson with the catch', 'GB'],
    ['a player of another team', 'Pickens spike', 'GB'],
    ['somebody else’s full name', 'Nohl Watson is different', 'GB'],
    ['somebody else’s full name, first half', 'Jayden Price with the catch', 'GB'],
    ['a defender’s play', 'WATSON WITH THE INT', 'GB'],
    ['a defender’s pick', 'Watson picks it and is gone', 'GB'],
    ['the side it was done to', 'Hutchinson sacks Love', 'GB'],
    ['a first name with no stat line that week', 'Pat with the grab', 'PIT'],
    ['a coach', 'Coach Watson breaks it down', 'GB'],
    ['a hashtag of another team’s player', 'What a view #dakprescott', 'GB'],
  ])('not %s: %s', (_, title, abbr) => expect(found(title, team(abbr))).toEqual([]))
})

describe('names that are also words', () => {
  it.each([
    ['Love finds Watson for the TD', 'GB', ['Jordan Love team_surname', 'Christian Watson team_surname']],
    ['Pollard TD, then Tate TD', 'TEN', ['Tony Pollard team_surname', 'Carnell Tate team_surname']],
    ['18-yard TD for Chase!', 'CIN', ["Ja'Marr Chase team_surname"]],
  ])('%s', (title, abbr, want) => expect(found(title, team(abbr))).toEqual(want))

  it.each([
    ['Love to see it', 'GB'],
    ['Love this TD', 'GB'],
    ['The Chase is on', 'CIN'],
    ['CHASE THE TITLE', 'CIN'],
    ['Young legs all day', 'CAR'],
    ['Drake was at the game', 'NE'],
    ['Air Washington 💨', 'JAX'],
    ['#love #touchdown', 'GB'],
  ])('%s', (title, abbr) => expect(found(title, team(abbr))).toEqual([]))
})

describe('NFL Network and the NFL channel', () => {
  it('a surname counts on NFL Network when one player who played that week has it', () => {
    expect(found('Skattebo is back in business 💪', network)).toEqual(['Cam Skattebo week_surname'])
    expect(found('Freiermuth is back in business 💪', network)).toEqual([])
    expect(found('Williams is back in business 💪', network)).toEqual([])
    expect(found('Skattebo is back in business 💪', { team: null })).toEqual([])
    expect(found('Skattebo is back in business 💪', { ...network, week: null })).toEqual([])
  })

  it('a nickname counts anywhere, while one player has the full name', () => {
    expect(found('Kirko to Jettas TD!', { team: null })).toEqual(['Kirk Cousins nickname', 'Justin Jefferson nickname'])
    const two = buildNameBook([...players, { id: 'x', full_name: 'Tee Higgins', team: 'NYJ' }])
    expect(readNames('Tee too tall', { team: null }, two).matches).toEqual([])
  })
})

describe('the featured player', () => {
  const games = [{ id: 'g', season: 2026, week: 15, home_team: 'HOU', away_team: 'JAX', kickoff_at: '2026-12-20T18:00:00Z' }]
  const featured = (title: string, sourceTeam = 'HOU') => {
    const p = readVideo({ title, sourceTeam, durationSeconds: 20, publishedAt: '2026-12-20T19:00:00Z' }, book, games)?.players.find((x) => x.role === 'featured')
    return p ? `${p.playerId.split(':')[1]} ${p.rule}` : null
  }
  it.each([
    ['Stroud to Marv touchdown 🏈', 'Marvin Harrison Jr. receiver:nickname'],
    ['Stroud ➡️ Nico for 6', 'Nico Collins receiver:team_first_name'],
    ["C.J. Stroud's best throws to Nico Collins", 'C.J. Stroud headline'],
    ['Marv gets his first catch', 'Marvin Harrison Jr. only_name:nickname'],
    // The catch was somebody's we do not know.
    ['Stroud finds Hutchy in the end zone', null],
    ['Stroud and Marv combine for another touchdown', null],
    // The words and the hashtag disagree.
    ['An ode to Stroud after the TD #nicocollins', null],
  ])('%s', (title, want) => expect(featured(title)).toBe(want))
})

it('a next-game tag with a date does not hide the game just played', () => {
  const games = [{ id: 'g', season: 2026, week: 14, home_team: 'IND', away_team: 'PHI', kickoff_at: '2026-12-13T18:00:00Z' }]
  const read = (title: string) => readVideo({ title, sourceTeam: 'IND', durationSeconds: 20, publishedAt: '2026-12-14T15:00:00Z' }, book, games)
  expect(read('QUEZ✈️ #touchdown #INDvsTEN 12/20 on CBS')).toMatchObject({ week: 14, game: { gameId: 'g' } })
  expect(read('#fbf to this Hines Ward TD #INDvsTEN 12/20 on CBS')).toBeNull()
})

describe('cleanTitle', () => {
  it.each([
    ['Touchdown Uno. #CINatPIT on CBS/Paramount+', 'Touchdown Uno. #CINatPIT |'],
    ['Perine for six. Next up: #CINatIND Dec 26 at 4:30 PM on NFL Network', 'Perine for six.'],
    ['QUEZ✈️ #touchdown #INDvsTEN 12/20 on CBS', 'QUEZ✈️ #touchdown |'],
    ['Quez for six #INDvsTEN', 'Quez for six #INDvsTEN'],
    ['Ward ➡️ Tate = TD📺: @NFLonFOX#ProBowlVote Carnell Tate', 'Ward to Tate = TD | #CarnellTate'],
  ])('%s', (title, want) => expect(cleanTitle(title)).toBe(want))
})
