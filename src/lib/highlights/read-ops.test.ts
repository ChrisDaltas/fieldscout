/** Every row rule of the page and of a person's own players (tasks-highlights §3), its ties, the week, and the cursor. */
import { describe, expect, it } from 'vitest'

import {
  buildPage,
  type ClipRow,
  decodeCursor,
  encodeCursor,
  finishedWeeks,
  type GameRow,
  gamesInWeek,
  LIST_PARTS,
  myPlayers,
  type PageRows,
  type PlayerRow,
  playerCard,
  PLAYS_HERE_SOURCES,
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

const AT = { season: 2026, week: 15 }
/** A Short from a team channel plays here; everything else opens YouTube. */
const HERE = { is_short: true }
const at = (day: number, hour = 12) => ({ published_at: `2026-12-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00:00Z` })

const page = (over: Partial<PageRows>) =>
  buildPage({ season: 2026, week: 15, games: [], clips: [], scored: [], adds: [], playerClips: [], newest: [], points: new Map(), ...over })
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

describe('which clip a player shows', () => {
  const p = player('p')
  const card = (clips: ClipRow[], weeks?: number) => playerCard(p, clips, pts({ p: 20 }), AT, weeks)

  it('one that plays here beats a better title that opens YouTube', () => {
    const c = card([clip('yt', { title: 'His best plays | Week 15', ...at(22) }, p), clip('here', { ...HERE, title: 'hello' }, p)])
    expect([c.clip?.youtubeId, c.clip?.playsHere, ids(c.more)]).toEqual(['here', true, ['here']])
  })

  it('the title that names the week, then one that names a play, then the newest', () => {
    const week = clip('week', { ...HERE, title: 'Best plays | Week 15', ...at(21, 1) }, p)
    const play = clip('play', { ...HERE, title: 'P with the TD', ...at(21, 2) }, p)
    const older = clip('older', { ...HERE, title: 'P thinks he is DJ Khaled', ...at(21, 3) }, p)
    const newer = clip('newer', { ...HERE, title: 'Back to Week 1 form', ...at(21, 4) }, p)
    expect(ids(card([older, newer, play, week]).more)).toEqual(['week', 'play', 'newer', 'older'])
  })

  it('with none that plays here, this week’s that opens YouTube; `more` has only what plays here', () => {
    const c = card([clip('yt', {}, p), clip('nfl-short', { ...HERE, source: NFL, ...at(1) }, p), clip('last-week', { ...HERE, week: 14 }, p)])
    expect([c.clip?.youtubeId, c.clip?.playsHere, ids(c.more)]).toEqual(['yt', false, ['last-week']])
  })

  it('no clip this week: his photo, with this week’s points', () => {
    const c = card([clip('old-yt', { week: 14 }, p), clip('undated', { ...HERE, week: null }, p)])
    expect([c.clip, c.player.points, ids(c.more)]).toEqual([null, 20, ['undated']])
  })

  it('a clip he only appears in counts when it is about nobody', () => {
    const c = card([clip('about-q', HERE, player('q'), [p]), clip('nobody', HERE, undefined, [player('q'), p])])
    expect(ids(c.more)).toEqual(['nobody'])
  })

  it('`more` is this week first, then the weeks before, then the rest, and stops at 12', () => {
    const c = card([
      clip('future', { ...HERE, week: 16, ...at(23) }, p),
      clip('w13', { ...HERE, week: 13, ...at(23) }, p),
      clip('w14', { ...HERE, week: 14 }, p),
      clip('w15', { ...HERE, ...at(1) }, p),
    ])
    expect(ids(c.more)).toEqual(['w15', 'w14', 'w13', 'future'])
    expect(card(Array.from({ length: 20 }, (_, i) => clip(`c${i}`, HERE, p))).more).toHaveLength(12)
  })

  it('an older clip that plays here comes before this week’s on YouTube when its week is allowed; the points stay this week’s', () => {
    const points = new Map([[pointsKey(2026, 15, 'p'), 20], [pointsKey(2026, 14, 'p'), 3]])
    const clips = [clip('yt', { title: 'His best plays | Week 15' }, p), clip('w14', { ...HERE, week: 14 }, p), clip('undated', { ...HERE, week: null }, p)]
    expect(playerCard(p, clips, points, AT, 2)).toMatchObject({ clip: { youtubeId: 'w14', week: 14 }, player: { points: 20 } })
    expect(playerCard(p, clips, points, AT, 1).clip?.youtubeId).toBe('yt')
    expect(playerCard(p, [clip('undated', { ...HERE, week: null }, p)], points, AT, 15).clip).toBeNull()
  })
})

describe('players of the week', () => {
  it('five a position by points, with or without a clip; ties by name; no tight ends', () => {
    const scored = [
      ...[1, 2, 3, 4, 5, 6].map((n) => ({ player: player(`q${n}`, 'QB'), points: n })),
      { player: player('r2', 'RB', { full_name: 'Bo' }), points: 10 },
      { player: player('r1', 'RB', { full_name: 'Al' }), points: 10 },
      { player: player('t', 'TE'), points: 50 },
    ]
    const { playersOfTheWeek: top } = page({ scored, clips: [clip('c', HERE, player('q6', 'QB'))], points: pts({ q6: 6 }) })
    expect(top.QB.map((c) => [c.rank, c.player.id, c.clip?.youtubeId])).toEqual([
      [1, 'q6', 'c'], [2, 'q5', undefined], [3, 'q4', undefined], [4, 'q3', undefined], [5, 'q2', undefined],
    ])
    expect(top.RB.map((c) => c.player.name)).toEqual(['Al', 'Bo'])
    expect(top.WR).toEqual([])
  })
})

describe('waiver wire pickups', () => {
  it('most added first, only with a clip that plays here from the last three weeks', () => {
    const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((id) => player(id)) as [PlayerRow, PlayerRow, PlayerRow, PlayerRow]
    const { waiver } = page({
      adds: [
        { player_id: 'b', adds: 50, rank: 2 }, { player_id: 'a', adds: 90, rank: 1 }, { player_id: 'c', adds: 40, rank: 3 },
        { player_id: 'd', adds: 30, rank: 4 }, { player_id: 'no-clip', adds: 20, rank: 5 },
      ],
      clips: [clip('c-yt', {}, c)],
      playerClips: [clip('b13', { ...HERE, week: 13 }, b), clip('a15', HERE, a), clip('d12', { ...HERE, week: 12 }, d)],
    })
    expect(waiver.map((w) => [w.player.id, w.adds, w.clip?.youtubeId])).toEqual([['a', 90, 'a15'], ['b', 50, 'b13']])
  })
})

describe('quick clips', () => {
  it('one a player by points, then second ones, then clips about nobody', () => {
    const [a, b, n] = [player('a'), player('b'), player('n')]
    const { quickClips } = page({
      clips: [
        clip('nobody', { ...HERE, title: 'Touchdown | Week 15' }), clip('b-2', { ...HERE, ...at(20) }, b), clip('b-1', HERE, b), clip('n-1', HERE, n),
        clip('a-1', HERE, a), clip('a-2', { ...HERE, ...at(20) }, a), clip('a-yt', {}, a),
      ],
      points: pts({ a: 30, b: 10 }),
    })
    expect(ids(quickClips)).toEqual(['a-1', 'b-1', 'n-1', 'a-2', 'b-2', 'nobody'])
  })

  it('a clip with several players goes by the one with the most points; ties go by name', () => {
    const { quickClips } = page({
      clips: [clip('b', HERE, player('b')), clip('pair', HERE, undefined, [player('x'), player('a')]), clip('top', HERE, player('t'))],
      points: pts({ a: 10, b: 10, x: 1, t: 11 }),
    })
    expect(ids(quickClips)).toEqual(['top', 'pair', 'b'])
  })

  it('leaves out clips over a minute, keeps one of unknown length, and stops at 25', () => {
    const { quickClips } = page({ clips: [clip('long', { ...HERE, duration_s: 61 }), clip('unknown', { ...HERE, duration_s: null })] })
    expect(ids(quickClips)).toEqual(['unknown'])
    expect(page({ clips: Array.from({ length: 30 }, (_, i) => clip(`c${i}`, HERE)) }).quickClips).toHaveLength(25)
  })
})

describe('games', () => {
  it('every game by kickoff, clips that play here, and the full game apart', () => {
    const g = { game_id: 'late' }
    const { games } = page({
      games: [game('late', 15, { kickoff_at: '2026-12-22T01:15:00Z' }), game('early', 15, { kickoff_at: '2026-12-20T18:00:00Z' })],
      clips: [
        clip('low', { ...g, ...HERE }, player('l')), clip('high', { ...g, ...HERE }, player('h')), clip('yt', g, player('h')),
        clip('nfl', { ...g, type: 'game_highlights', source: NFL, title: 'NE vs KC Game Highlights' }),
        clip('team', { ...g, type: 'game_highlights', title: 'Patriots Highlights', ...at(22) }),
        clip('ending', { ...g, type: 'game_highlights', source: NFL, title: 'NE vs KC Week 15 Crazy Ending', ...at(22) }),
        clip('elsewhere', HERE),
      ],
      points: pts({ h: 9, l: 2 }),
    })
    expect(games.map((x) => [x.gameId, ids(x.clips), x.fullGame?.youtubeId])).toEqual([['early', [], undefined], ['late', ['high', 'low'], 'nfl']])
    expect(games[1]).toMatchObject({ awayTeam: 'NE', homeTeam: 'KC', awayScore: 10, homeScore: 20 })
  })

  it('a team’s full game when the NFL has none; an ending or a Short is not one', () => {
    const g = { game_id: 'g', type: 'game_highlights' as const }
    const full = (clips: ClipRow[]) => page({ games: [game('g', 15)], clips }).games[0]?.fullGame?.youtubeId
    const rest = [clip('ending', { ...g, source: NFL, title: 'Crazy Ending' }), clip('short', { ...g, ...HERE, title: 'Highlights' })]
    expect(full([...rest, clip('team', { ...g, title: 'Seahawks vs. Eagles Highlights' })])).toBe('team')
    expect(full(rest)).toBeUndefined()
  })

  it('a stored 0–0 is an unknown score, a shutout is a real one', () => {
    const { games } = page({ games: [game('a', 15, { away_score: 0, home_score: 0 }), game('b', 15, { away_score: 0, home_score: 3 })] })
    expect(games.map((g) => [g.awayScore, g.homeScore])).toEqual([[null, null], [0, 3]])
  })
})

describe('best plays and newest', () => {
  it("the NFL's countdown, its other round-ups, team ones, then a clip a player by points; no Shorts", () => {
    const [p1, p2] = [player('p1'), player('p2')]
    const { bestPlays } = page({
      clips: [
        clip('low', {}, p1), clip('high', {}, p2), clip('high-old', at(20), p2), clip('short', HERE, p2),
        clip('team-top', { type: 'top_plays', title: 'Top 10 Plays', ...at(22, 9) }),
        clip('every-td', { type: 'top_plays', source: NFL, title: 'Every Touchdown of Week 15', ...at(22, 8) }),
        clip('countdown', { type: 'top_plays', source: NFL, title: 'Top 15 Plays of Week 15!', ...at(22, 5) }),
      ],
      points: pts({ p1: 5, p2: 25 }),
    })
    expect(ids(bestPlays)).toEqual(['countdown', 'every-td', 'team-top', 'high', 'low'])
  })

  it('no stat line is null and sorts after a real zero and a negative', () => {
    const { bestPlays } = page({ clips: ['n', 'm', 'z'].map((id) => clip(id, {}, player(id))), points: pts({ z: 0, m: -1 }) })
    expect(bestPlays.map((c) => [c.youtubeId, c.featured?.points])).toEqual([['z', 0], ['m', -1], ['n', null]])
  })

  it('newest first, whatever it is, 20 at most', () => {
    expect(ids(page({ newest: [clip('a', { week: 14 }), clip('b', { ...HERE, ...at(22) })] }).newest)).toEqual(['b', 'a'])
    expect(page({ newest: Array.from({ length: 30 }, (_, i) => clip(`c${i}`)) }).newest).toHaveLength(20)
  })

  it('nothing indexed is a null week and empty rows', () => {
    expect(page({ week: null })).toEqual({
      season: 2026, week: null, playersOfTheWeek: { QB: [], RB: [], WR: [] }, waiver: [], quickClips: [], games: [], bestPlays: [], newest: [],
    })
  })
})

describe('your players', () => {
  it('only his, with a clip that plays here from the last two weeks, most points this week first', () => {
    const [a, b, c, d, z] = ['a', 'b', 'c', 'd', 'z'].map((id) => player(id)) as [PlayerRow, PlayerRow, PlayerRow, PlayerRow, PlayerRow]
    const clips = [
      clip('a14', { ...HERE, week: 14 }, a), clip('b15', HERE, b), clip('z15', HERE, z), clip('c13', { ...HERE, week: 13 }, c), clip('d15-yt', {}, d),
      clip('not-mine', HERE, player('other')), clip('about-other', HERE, player('other'), [d]),
    ]
    const cards = myPlayers(clips, new Set(['a', 'b', 'c', 'd', 'z']), pts({ a: 30, other: 99 }), AT)
    // a leads on this week's points though his clip is last week's; b and z have none, so by name.
    expect(cards.map((x) => [x.player.id, x.clip?.youtubeId])).toEqual([['a', 'a14'], ['b', 'b15'], ['z', 'z15']])
  })
})

describe('the cursor', () => {
  const last = { published_at: '2026-12-21T12:00:00.123456+00:00', youtube_id: 'abc-_123456' }

  it('round-trips, and only for its own kind of list', () => {
    const team = encodeCursor('rest-team', last)
    expect(decodeCursor(team, 'team')).toEqual({ part: 'rest-team', at: last.published_at, id: last.youtube_id })
    expect(decodeCursor(team, 'player')).toBeNull()
    expect(decodeCursor(encodeCursor('here-appears', last), 'player')?.part).toBe('here-appears')
  })

  it('refuses anything else, including text that would change the filter', () => {
    const forged = (over: object) => Buffer.from(JSON.stringify({ part: 'rest-team', at: last.published_at, id: last.youtube_id, ...over })).toString('base64url')
    for (const raw of ['', 'junk', forged({ id: 'a"),or(x.eq.1' }), forged({ at: '2026-12-21T12:00:00Z",x' }), forged({ at: '2026-99-99T12:00:00Z' }), forged({ extra: 1 })]) {
      expect(decodeCursor(raw, 'team')).toBeNull()
    }
  })
})

describe('the list’s parts', () => {
  it('what plays here comes first, and the database’s filter is the same rule', () => {
    expect(LIST_PARTS.player.map((p) => p.split('-')[0])).toEqual(['here', 'here', 'rest', 'rest'])
    expect(PLAYS_HERE_SOURCES).toContain('den')
    for (const key of ['nfl', 'sea', 'sf']) expect(PLAYS_HERE_SOURCES).not.toContain(key)
  })
})
