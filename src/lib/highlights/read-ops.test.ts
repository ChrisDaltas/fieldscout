/** Every row rule of the hub (tasks-highlights §3), its ties, the week, and the cursor. */
import { describe, expect, it } from 'vitest'

import {
  buildHub,
  type ClipRow,
  decodeCursor,
  encodeCursor,
  finishedWeeks,
  type GameRow,
  gamesInWeek,
  type HubRows,
  type PlayerRow,
  pointsKey,
} from './read-ops'

const NFL = { key: 'nfl', label: 'NFL', kind: 'nfl' }
const TEAM = { key: 'den', label: 'Denver Broncos', kind: 'team' }

const player = (id: string, position = 'WR', over: Partial<PlayerRow> = {}): PlayerRow => ({
  id,
  full_name: `Name ${id}`,
  position,
  team: 'DEN',
  headshot_url: null,
  ...over,
})

function clip(id: string, over: Partial<ClipRow> = {}, featured?: PlayerRow, appears: PlayerRow[] = []): ClipRow {
  return {
    youtube_id: id,
    title: id,
    type: 'player_highlights',
    thumbnail_url: 'https://i.ytimg.com/x.jpg',
    duration_s: 60,
    is_short: false,
    published_at: '2026-12-21T12:00:00+00:00',
    season: 2026,
    week: 15,
    game_id: null,
    source: TEAM,
    players: [
      ...(featured ? [{ focus: 'featured', player: featured }] : []),
      ...appears.map((p) => ({ focus: 'appears', player: p })),
    ],
    ...over,
  }
}

const game = (id: string, week: number, over: Partial<GameRow> = {}): GameRow => ({
  id,
  season: 2026,
  week,
  home_team: 'KC',
  away_team: 'NE',
  home_score: 20,
  away_score: 10,
  kickoff_at: `2026-10-${String(week + 9)}T17:00:00Z`,
  status: 'final',
  operator_hold: null,
  ...over,
})

const pts = (entries: Record<string, number>) => new Map(Object.entries(entries).map(([id, p]) => [pointsKey(2026, 15, id), p]))

const hub = (over: Partial<HubRows>) =>
  buildHub({ season: 2026, week: 15, games: [], clips: [], newest: [], points: new Map(), ...over })
const ids = (clips: { youtubeId: string }[]) => clips.map((c) => c.youtubeId)

describe('the week', () => {
  it('counts a week only when every game is final, latest first', () => {
    const games = [game('a', 1), game('b', 2), game('c', 2), game('d', 3), game('e', 3, { status: 'scheduled' }), game('f', 4, { status: 'live' })]
    expect(finishedWeeks(games).map((w) => w.week)).toEqual([2, 1])
  })

  it('orders seasons before weeks', () => {
    expect(finishedWeeks([game('a', 17, { season: 2025 }), game('b', 1)])).toEqual([
      { season: 2026, week: 1 },
      { season: 2025, week: 17 },
    ])
  })

  it('a cancelled game, or one moved to a later week, does not hold its week; one moved inside it does', () => {
    const next = game('n', 2, { status: 'scheduled' }) // kicks off 10-11
    expect(finishedWeeks([game('a', 1), game('b', 1, { status: 'postponed', operator_hold: 'cancelled' }), next])).toHaveLength(1)
    expect(finishedWeeks([game('a', 1), game('b', 1, { status: 'postponed', kickoff_at: '2026-12-01T17:00:00Z' }), next])).toHaveLength(1)
    expect(finishedWeeks([game('a', 1), game('b', 1, { status: 'postponed', kickoff_at: '2026-10-10T20:00:00Z' }), next])).toHaveLength(0)
  })

  it('a week with every game called off is not a finished week, and no games means none', () => {
    expect(finishedWeeks([game('a', 1, { status: 'postponed', operator_hold: 'cancelled' })])).toEqual([])
    expect(finishedWeeks([])).toEqual([])
  })

  it('leaves the called-off game out of the week', () => {
    const games = [game('a', 1), game('b', 1, { operator_hold: 'out_of_week', status: 'postponed' }), game('c', 2)]
    expect(gamesInWeek(games, { season: 2026, week: 1 }).map((g) => g.id)).toEqual(['a'])
  })
})

describe('hero and best plays', () => {
  const p1 = player('p1')
  const p2 = player('p2', 'RB')
  const p3 = player('p3', 'TE')

  it("leads with the NFL's countdown, then its other round-ups, team ones, then players by points", () => {
    const h = hub({
      clips: [
        clip('low', {}, p1),
        clip('high', {}, p2),
        clip('team-top', { type: 'top_plays', title: 'Top 10 Plays', published_at: '2026-12-22T09:00:00Z' }),
        clip('every-td', { type: 'top_plays', source: NFL, title: 'Every Touchdown of Week 15', published_at: '2026-12-22T08:00:00Z' }),
        clip('countdown', { type: 'top_plays', source: NFL, title: 'Top 15 Plays of Week 15!', published_at: '2026-12-22T05:00:00Z' }),
      ],
      points: pts({ p1: 5, p2: 25 }),
    })
    expect(h.hero?.youtubeId).toBe('countdown')
    expect(ids(h.bestPlays)).toEqual(['every-td', 'team-top', 'high', 'low'])
  })

  it('with no top-plays video the best player clip is the hero, and is not repeated', () => {
    const h = hub({ clips: [clip('a', {}, p1), clip('b', {}, p2)], points: pts({ p1: 5, p2: 25 }) })
    expect(h.hero?.youtubeId).toBe('b')
    expect(ids(h.bestPlays)).toEqual(['a'])
    // His position row still has it.
    expect(ids(h.positions.RB)).toEqual(['b'])
  })

  it('no Shorts, even as the only top-plays video', () => {
    const h = hub({
      clips: [clip('short-top', { type: 'top_plays', source: NFL, is_short: true }), clip('short', { is_short: true }, p1), clip('ok', {}, p2)],
    })
    expect(h.hero?.youtubeId).toBe('ok')
    expect(h.bestPlays).toEqual([])
    expect(h.positions.WR).toEqual([])
  })

  it('one clip per player, his newest; a clip about no one is left out', () => {
    const h = hub({
      clips: [clip('old', {}, p1), clip('new', { published_at: '2026-12-21T13:00:00Z' }, p1), clip('nobody', {}, undefined, [p2]), clip('x', {}, p3)],
      points: pts({ p1: 9, p3: 1 }),
    })
    expect(ids([h.hero!, ...h.bestPlays])).toEqual(['new', 'x'])
  })

  it('a player’s clip that names the week beats a newer one that does not; another week’s number does not count', () => {
    const at = (h: number) => ({ published_at: `2026-12-21T${h}:00:00Z` })
    const h = hub({
      clips: [
        clip('week', { title: "Chuba Hubbard's best plays from 2-TD game | Week 15", ...at(10) }, p1),
        clip('reel', { title: "All of Chuba Hubbard's TDs", ...at(20) }, p1),
        clip('w1', { title: 'Back to Week 1 form', ...at(10) }, p3),
        clip('late', { title: 'Another one', ...at(20) }, p3),
        clip('play', { title: "Kenneth Walker finishes what the defense started! That's 6!!", ...at(10) }, p2),
        clip('joke', { title: 'Kenneth Walker thinks he is DJ Khaled', ...at(20) }, p2),
      ],
      points: pts({ p1: 9, p2: 5, p3: 1 }),
    })
    expect(ids([h.hero!, ...h.bestPlays])).toEqual(['week', 'play', 'late'])
  })

  it('no stat line is null and sorts after a real zero and a negative; ties go to the newest, then the id', () => {
    const h = hub({
      clips: [
        clip('none', {}, player('n')),
        clip('neg', {}, player('m')),
        clip('zero', {}, player('z')),
        clip('tie-a', {}, player('a')),
        clip('tie-b', {}, player('b')),
        clip('tie-new', { published_at: '2026-12-21T13:00:00Z' }, player('c')),
      ],
      points: pts({ z: 0, m: -1, a: 7, b: 7, c: 7 }),
    })
    const all = [h.hero!, ...h.bestPlays]
    expect(ids(all)).toEqual(['tie-new', 'tie-b', 'tie-a', 'zero', 'neg', 'none'])
    expect(all.map((c) => c.featured?.points)).toEqual([7, 7, 7, 0, -1, null])
  })

  it('caps every row', () => {
    const clips = Array.from({ length: 30 }, (_, i) => clip(`c${i}`, { game_id: 'g' }, player(`q${i}`, 'QB')))
    const h = hub({ clips, newest: clips, games: [game('g', 15)] })
    expect([h.bestPlays, h.bestPlayers, h.positions.QB, h.newest, h.games[0]!.clips].map((r) => r.length)).toEqual([20, 20, 20, 20, 12])
  })
})

describe('best players', () => {
  it('counts every clip he is in, by points, no points last, then clip count', () => {
    const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((id) => player(id)) as [PlayerRow, PlayerRow, PlayerRow, PlayerRow]
    const h = hub({
      clips: [clip('1', {}, a, [b]), clip('2', { is_short: true }, b), clip('3', {}, c), clip('4', {}, d), clip('5', {}, d)],
      points: pts({ a: 12.34, b: 20 }),
    })
    expect(h.bestPlayers.map((p) => [p.id, p.points, p.clipCount])).toEqual([
      ['b', 20, 2],
      ['a', 12.3, 1],
      ['d', null, 2],
      ['c', null, 1],
    ])
  })

  it('a defense shows its team logo', () => {
    const h = hub({ clips: [clip('1', {}, player('DEN', 'DEF', { headshot_url: 'https://x/DEN.jpg' }))] })
    expect(h.bestPlayers[0]?.headshotUrl).toBe('https://sleepercdn.com/images/team_logos/nfl/den.png')
  })
})

describe('games, positions, newest', () => {
  it('one entry per game by kickoff, its whole-game video first', () => {
    const h = hub({
      games: [game('late', 15, { kickoff_at: '2026-12-22T01:15:00Z' }), game('early', 15, { kickoff_at: '2026-12-20T18:00:00Z' })],
      clips: [
        clip('play', { game_id: 'late', published_at: '2026-12-22T09:00:00Z' }),
        clip('team-game', { game_id: 'late', type: 'game_highlights', published_at: '2026-12-22T08:00:00Z' }),
        clip('nfl-game', { game_id: 'late', type: 'game_highlights', source: NFL }),
        clip('older', { game_id: 'late' }),
        clip('elsewhere', { game_id: null }),
      ],
    })
    expect(h.games.map((g) => g.gameId)).toEqual(['early', 'late'])
    expect(h.games[0]?.clips).toEqual([])
    expect(ids(h.games[1]!.clips)).toEqual(['nfl-game', 'team-game', 'play', 'older'])
    expect(h.games[1]).toMatchObject({ awayTeam: 'NE', homeTeam: 'KC', awayScore: 10, homeScore: 20 })
  })

  it('the full game leads its row, a team’s included, ahead of a newer ending or Short', () => {
    const g = { game_id: 'g', type: 'game_highlights' as const }
    const h = hub({
      games: [game('g', 15)],
      clips: [
        clip('ending', { ...g, source: NFL, title: 'Seahawks vs Eagles Week 15 Crazy Ending', published_at: '2026-12-22T09:00:00Z' }),
        clip('short', { ...g, title: 'Game highlights', is_short: true, published_at: '2026-12-22T09:00:00Z' }),
        clip('team', { ...g, title: 'Seahawks vs. Eagles Highlights' }),
        clip('nfl', { ...g, source: NFL, title: 'Seattle Seahawks vs Philadelphia Eagles Game Highlights' }),
      ],
    })
    expect(ids(h.games[0]!.clips)).toEqual(['nfl', 'team', 'ending', 'short'])
  })

  it('a stored 0–0 is an unknown score, a shutout is a real one', () => {
    const h = hub({ games: [game('a', 15, { away_score: 0, home_score: 0 }), game('b', 15, { away_score: 0, home_score: 3 })] })
    expect(h.games.map((g) => [g.awayScore, g.homeScore])).toEqual([[null, null], [0, 3]])
  })

  it('splits player clips by position; a kicker is in none', () => {
    const h = hub({ clips: ['QB', 'RB', 'WR', 'TE', 'K'].map((pos) => clip(pos, {}, player(pos, pos))) })
    expect(Object.fromEntries(Object.entries(h.positions).map(([k, v]) => [k, ids(v)]))).toEqual({ QB: ['QB'], RB: ['RB'], WR: ['WR'], TE: ['TE'] })
  })

  it("newest keeps Shorts and each clip's own week's points", () => {
    const p = player('p')
    const h = hub({
      newest: [clip('a', { week: 14 }, p), clip('b', { is_short: true, published_at: '2026-12-22T00:00:00Z' }, p), clip('c', { season: null, week: null, published_at: '2026-12-01T00:00:00Z' }, p)],
      points: new Map([[pointsKey(2026, 14, 'p'), 3], [pointsKey(2026, 15, 'p'), 9]]),
    })
    expect(h.newest.map((c) => [c.youtubeId, c.featured?.points])).toEqual([['b', 9], ['a', 3], ['c', null]])
  })

  it('nothing indexed is a null week and empty rows', () => {
    expect(hub({ week: null })).toEqual({
      season: 2026, week: null, hero: null, bestPlays: [], bestPlayers: [], games: [], positions: { QB: [], RB: [], WR: [], TE: [] }, newest: [],
    })
  })
})

describe('the cursor', () => {
  const last = { published_at: '2026-12-21T12:00:00.123456+00:00', youtube_id: 'abc-_123456' }

  it('round-trips, and only for its own kind of list', () => {
    const team = encodeCursor('team', last)
    expect(decodeCursor(team, 'team')).toEqual({ part: 'team', at: last.published_at, id: last.youtube_id })
    expect(decodeCursor(team, 'player')).toBeNull()
    expect(decodeCursor(encodeCursor('appears', last), 'player')?.part).toBe('appears')
  })

  it('refuses anything else, including text that would change the filter', () => {
    const forged = (over: object) => Buffer.from(JSON.stringify({ part: 'team', at: last.published_at, id: last.youtube_id, ...over })).toString('base64url')
    for (const raw of ['', 'junk', forged({ id: 'a"),or(x.eq.1' }), forged({ at: '2026-12-21T12:00:00Z",x' }), forged({ at: '2026-99-99T12:00:00Z' }), forged({ extra: 1 })]) {
      expect(decodeCursor(raw, 'team')).toBeNull()
    }
  })
})
