/** Every row rule of the page and of a person's own players (tasks-highlights §3a), its ties, and the week. */
import { describe, expect, it } from 'vitest'

import {
  buildPage,
  type ClipRow,
  finishedWeeks,
  forCards,
  type GameRow,
  gamesInWeek,
  myPlayers,
  type PageRows,
  type PlayerRow,
  playerCard,
  pointsKey,
  sideClips,
} from './read-ops'

const NFL = { key: 'nfl', label: 'NFL', kind: 'nfl' }
const TEAM = { key: 'den', label: 'Denver Broncos', kind: 'team' }

const player = (id: string, position = 'WR', over: Partial<PlayerRow> = {}): PlayerRow => ({
  id,
  full_name: `Name ${id}`,
  position,
  team: 'DEN',
  headshot_url: null,
  experience_years: 3,
  ...over,
})

function clip(id: string, over: Partial<ClipRow> = {}, featured?: PlayerRow, appears: PlayerRow[] = []): ClipRow {
  return {
    youtube_id: id,
    title: `Best plays ${id}`,
    type: 'player_highlights',
    thumbnail_url: 'https://i.ytimg.com/x.jpg',
    duration_s: 60,
    is_short: false,
    published_at: '2026-12-21T12:00:00+00:00',
    season: 2026,
    week: 15,
    game_id: null,
    college: false,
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
/** A Short from a team channel plays here; the rest here open YouTube. */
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
  const card = (clips: ClipRow[]) => playerCard(p, clips, pts({ p: 20 }), AT)

  it('highlights, then a title that names the week, then the newest', () => {
    const named = clip('named', { ...HERE, title: 'P with the TD | Week 15', ...at(21, 1) }, p)
    const best = clip('best', { ...HERE, ...at(21, 0) }, p)
    const older = clip('older', { ...HERE, title: 'P with the TD', ...at(21, 3) }, p)
    const newer = clip('newer', { ...HERE, title: 'P catch', ...at(21, 4) }, p)
    expect(ids(card([older, newer, named, best]).more)).toEqual(['best', 'named', 'newer', 'older'])
  })

  it('this week’s before an older one that plays here; in one week, the one that plays here', () => {
    const w14 = clip('w14', { ...HERE, week: 14 }, p)
    const nfl = clip('nfl', { ...HERE, source: NFL }, p)
    const c = card([w14, nfl])
    expect([c.clip?.youtubeId, c.clip?.playsHere, ids(c.more)]).toEqual(['nfl', false, ['w14']])
    expect(card([w14, nfl, clip('here', { ...HERE, title: 'P with the TD', ...at(1) }, p)]).clip?.youtubeId).toBe('here')
  })

  it('else his latest earlier one this season, with its own week; the points stay this week’s', () => {
    const points = new Map([[pointsKey(2026, 15, 'p'), 20], [pointsKey(2026, 3, 'p'), 3]])
    const old = [clip('w2', { week: 2, ...at(23) }, p), clip('w3', { week: 3 }, p), clip('w16', { week: 16 }, p), clip('last', { season: 2025 }, p)]
    expect(playerCard(p, old, points, AT)).toMatchObject({ clip: { youtubeId: 'w3', week: 3, featured: { points: 3 } }, player: { points: 20 } })
  })

  it('none he can show: his photo, with this week’s points', () => {
    const c = card([clip('undated', { ...HERE, week: null }, p), clip('next', { ...HERE, week: 16 }, p)])
    expect([c.clip, c.player.points, ids(c.more)]).toEqual([null, 20, ['undated', 'next']])
  })

  it('a clip he only appears in counts when it is about nobody, but a whole game’s video is nobody’s', () => {
    const c = card([
      clip('about-q', HERE, player('q'), [p]), clip('nobody', HERE, undefined, [player('q'), p]),
      clip('game', { type: 'game_highlights', ...at(22) }, undefined, [p]),
    ])
    expect([c.clip?.youtubeId, ids(c.more)]).toEqual(['nobody', ['nobody']])
  })

  it('`more` stops at 12', () => {
    expect(card(Array.from({ length: 20 }, (_, i) => clip(`c${i}`, HERE, p))).more).toHaveLength(12)
  })
})

describe('the two sides', () => {
  it('never share a clip, in any row', () => {
    const [q, r, w] = [player('q', 'QB'), player('r', 'RB'), player('w')]
    const g = { game_id: 'g' }
    const both = [q, r, w].flatMap((who) => [
      clip(`v-${who.id}`, g, who), clip(`s-${who.id}`, { ...g, ...HERE }, who), clip(`old-${who.id}`, { ...HERE, week: 9 }, who),
      clip(`nfl-${who.id}`, { ...g, ...HERE, source: NFL }, who),
    ])
    const whole = [
      clip('full', { ...g, type: 'game_highlights', title: 'NE vs KC Game Highlights' }), clip('full-s', { ...g, ...HERE, type: 'game_highlights', title: 'Highlights' }),
      clip('top', { type: 'top_plays', title: 'Top 15 Plays of Week 15!' }), clip('top-s', { ...HERE, type: 'top_plays', title: 'Top 5 Plays of Week 15!' }),
    ]
    const clips = [...both, ...whole]
    const answer = page({
      games: [game('g', 15)], clips, playerClips: both, newest: clips,
      scored: [q, r, w].map((x) => ({ player: x, points: 10 })), adds: [{ player_id: 'w', adds: 5, rank: 1 }],
    })
    const shorts = (value: unknown): boolean[] =>
      typeof value !== 'object' || value === null ? [] : 'youtubeId' in value && 'isShort' in value ? [value.isShort === true] : Object.values(value).flatMap(shorts)
    for (const [side, isShort] of [['videos', false], ['reels', true]] as const) {
      for (const [row, content] of Object.entries(answer[side])) expect([side, row, [...new Set(shorts(content))]]).toEqual([side, row, [isShort]])
    }
  })

  it('a player with nothing on one side is not lent the other’s', () => {
    const q = player('q', 'QB')
    const { videos, reels } = page({ scored: [{ player: q, points: 9 }], clips: [clip('s', HERE, q)], adds: [{ player_id: 'q', adds: 5, rank: 1 }] })
    expect([videos.playersOfTheWeek.QB[0]?.clip, videos.playersOfTheWeek.QB[0]?.more, videos.waiver]).toEqual([null, [], []])
    expect([reels.playersOfTheWeek.QB[0]?.clip?.youtubeId, reels.waiver.length]).toEqual(['s', 1])
  })

  it('videos hold only highlights; reels also a named play, never talk or a nobody’s title that says nothing', () => {
    const titles = { play: 'Bo Nix TD', best: 'Best Plays vs. Raiders', talk: 'Bo Nix After Comeback Victory', none: 'Bo Nix is him #highlights' }
    const of = (over: Partial<ClipRow>) => Object.entries(titles).map(([id, title]) => clip(id, { ...over, title }))
    expect(sideClips(of({}), 'videos').map((c) => c.youtube_id)).toEqual(['best'])
    expect(sideClips(of(HERE), 'reels').map((c) => c.youtube_id)).toEqual(['play', 'best'])
    expect([sideClips(of(HERE), 'videos'), sideClips(of({}), 'reels')]).toEqual([[], []])
  })

  it('his reel from this week beats an older one that names its play, and comes after one that does', () => {
    const rb = player('rb', 'RB')
    const vague = clip('vague', { ...HERE, title: 'Jahmyr Gibbs are you kidding???' }, rb)
    const older = clip('older', { ...HERE, title: 'Jahmyr Gibbs TD', week: 9 }, rb)
    const named = clip('named', { ...HERE, title: 'Jahmyr Gibbs TD' }, rb)
    const card = (clips: ClipRow[]) => page({ scored: [{ player: rb, points: 9 }], clips, playerClips: clips }).reels.playersOfTheWeek.RB[0]?.clip?.youtubeId
    expect([card([older, vague]), card([older, vague, named])]).toEqual(['vague', 'named'])
    expect(sideClips([clip('v', { title: vague.title }, rb)], 'videos')).toEqual([])
  })
})

describe('players of the week', () => {
  it('five a position by points, the same on both sides, with or without a clip; ties by name; no tight ends', () => {
    const scored = [
      ...[1, 2, 3, 4, 5, 6].map((n) => ({ player: player(`q${n}`, 'QB'), points: n })),
      { player: player('r2', 'RB', { full_name: 'Bo' }), points: 10 },
      { player: player('r1', 'RB', { full_name: 'Al' }), points: 10 },
      { player: player('t', 'TE'), points: 50 },
    ]
    const { videos, reels } = page({ scored, clips: [clip('c', {}, player('q6', 'QB'))], points: pts({ q6: 6 }) })
    const top = videos.playersOfTheWeek
    expect(top.QB.map((c) => [c.rank, c.player.id, c.clip?.youtubeId])).toEqual([
      [1, 'q6', 'c'], [2, 'q5', undefined], [3, 'q4', undefined], [4, 'q3', undefined], [5, 'q2', undefined],
    ])
    expect(top.RB.map((c) => c.player.name)).toEqual(['Al', 'Bo'])
    expect(top.WR).toEqual([])
    expect(reels.playersOfTheWeek.QB.map((c) => c.player.id)).toEqual(top.QB.map((c) => c.player.id))
  })
})

describe('waiver wire pickups', () => {
  it('most added first, only with a clip on that side, opening YouTube or not', () => {
    const [a, b, c] = ['a', 'b', 'c'].map((id) => player(id)) as [PlayerRow, PlayerRow, PlayerRow]
    const { videos, reels } = page({
      adds: [
        { player_id: 'b', adds: 50, rank: 2 }, { player_id: 'a', adds: 90, rank: 1 }, { player_id: 'c', adds: 40, rank: 3 },
        { player_id: 'no-clip', adds: 20, rank: 5 },
      ],
      clips: [clip('c-yt', {}, c)],
      playerClips: [clip('b2', { ...HERE, week: 2 }, b), clip('a15', HERE, a), clip('a9', { week: 9 }, a)],
    })
    expect(reels.waiver.map((w) => [w.player.id, w.adds, w.clip?.youtubeId])).toEqual([['a', 90, 'a15'], ['b', 50, 'b2']])
    expect(videos.waiver.map((w) => [w.player.id, w.adds, w.clip?.youtubeId])).toEqual([['a', 90, 'a9'], ['c', 40, 'c-yt']])
  })
})

describe('quick clips', () => {
  it('one a player by points, then second ones, then clips about nobody', () => {
    const [a, b, n] = [player('a'), player('b'), player('n')]
    const { quickClips } = page({
      clips: [
        clip('nobody', { ...HERE, title: 'Touchdown | Week 15' }), clip('b-2', { ...HERE, ...at(20) }, b), clip('b-1', HERE, b), clip('n-1', HERE, n),
        clip('a-1', HERE, a), clip('a-2', { ...HERE, ...at(20) }, a), clip('a-nfl', { ...HERE, source: NFL }, a),
      ],
      points: pts({ a: 30, b: 10 }),
    }).reels
    expect(ids(quickClips)).toEqual(['a-1', 'b-1', 'n-1', 'a-2', 'b-2', 'nobody'])
  })

  it('a highlight reel about nobody comes before a player’s single play, in a game’s row too', () => {
    const g = { ...HERE, game_id: 'g' }
    const { quickClips, games } = page({
      games: [game('g', 15)],
      clips: [clip('td', { ...g, title: 'Name a TD' }, player('a')), clip('top5', { ...g, title: 'Top 5 Plays against the Saints' }), clip('best', g, player('b'))],
      points: pts({ a: 30, b: 10 }),
    }).reels
    expect([ids(quickClips), ids(games[0]!.clips)]).toEqual([['best', 'top5', 'td'], ['best', 'top5', 'td']])
  })

  it('a clip with several players goes by the one with the most points; ties go by name', () => {
    const { quickClips } = page({
      clips: [clip('b', HERE, player('b')), clip('pair', HERE, undefined, [player('x'), player('a')]), clip('top', HERE, player('t'))],
      points: pts({ a: 10, b: 10, x: 1, t: 11 }),
    }).reels
    expect(ids(quickClips)).toEqual(['top', 'pair', 'b'])
  })

  it('leaves out clips over a minute, keeps one of unknown length, and stops at 25', () => {
    const { quickClips } = page({ clips: [clip('long', { ...HERE, duration_s: 61 }), clip('unknown', { ...HERE, duration_s: null })] }).reels
    expect(ids(quickClips)).toEqual(['unknown'])
    expect(page({ clips: Array.from({ length: 30 }, (_, i) => clip(`c${i}`, HERE)) }).reels.quickClips).toHaveLength(25)
  })
})

describe('games', () => {
  const g = { game_id: 'late' }

  it('every game by kickoff: the full game first among the videos, and the reels that play here', () => {
    const { videos, reels } = page({
      games: [game('late', 15, { kickoff_at: '2026-12-22T01:15:00Z' }), game('early', 15, { kickoff_at: '2026-12-20T18:00:00Z' })],
      clips: [
        clip('low', { ...g, ...HERE }, player('l')), clip('high', { ...g, ...HERE }, player('h')), clip('nfl-reel', { ...g, ...HERE, source: NFL }, player('h')),
        clip('low-v', g, player('l')), clip('high-v', g, player('h')),
        clip('nfl', { ...g, type: 'game_highlights', source: NFL, title: 'NE vs KC Game Highlights' }),
        clip('team', { ...g, type: 'game_highlights', title: 'Patriots Highlights', ...at(22) }, undefined, [player('h')]),
        clip('ending', { ...g, type: 'game_highlights', source: NFL, title: 'NE vs KC Week 15 Crazy Ending', ...at(22) }),
        clip('elsewhere', HERE),
      ],
      points: pts({ h: 9, l: 2 }),
    })
    expect(videos.games.map((x) => [x.gameId, ids(x.clips)])).toEqual([['early', []], ['late', ['nfl', 'high-v', 'low-v', 'team']]])
    expect(reels.games.map((x) => [x.gameId, ids(x.clips)])).toEqual([['early', []], ['late', ['high', 'low']]])
    expect(videos.games[1]).toMatchObject({ awayTeam: 'NE', homeTeam: 'KC', awayScore: 10, homeScore: 20 })
  })

  it('a team’s full game leads when the NFL has none; a drive or its best plays are not one', () => {
    const team = { ...g, type: 'game_highlights' as const }
    const first = (clips: ClipRow[]) => page({ games: [game('late', 15)], clips }).videos.games[0]?.clips[0]?.youtubeId
    const rest = [clip('his', g, player('h')), clip('drive', { ...team, title: 'Game-Winning Drive', ...at(22) }), clip('best', { ...team, title: 'Best Defensive Plays | Week 7 Highlights', ...at(22) })]
    expect(first([...rest, clip('team', { ...team, title: 'Seahawks vs. Eagles Highlights' })])).toBe('team')
    expect(first(rest)).toBe('his')
  })

  it('a stored 0–0 is an unknown score, a shutout is a real one', () => {
    const { games } = page({ games: [game('a', 15, { away_score: 0, home_score: 0 }), game('b', 15, { away_score: 0, home_score: 3 })] }).videos
    expect(games.map((x) => [x.awayScore, x.homeScore])).toEqual([[null, null], [0, 3]])
  })
})

describe('best plays and newest', () => {
  it("the NFL's countdown, its other round-ups, team ones, then a clip a player by points", () => {
    const [p1, p2] = [player('p1'), player('p2')]
    const { bestPlays } = page({
      clips: [
        clip('low', {}, p1), clip('high', {}, p2), clip('high-old', at(20), p2), clip('short', HERE, p2), clip('one-play', { title: 'P2 TD', ...at(23) }, p2),
        clip('team-top', { type: 'top_plays', title: 'Top 10 Plays', ...at(22, 9) }),
        clip('every-td', { type: 'top_plays', source: NFL, title: 'Every Touchdown of Week 15', ...at(22, 8) }),
        clip('countdown', { type: 'top_plays', source: NFL, title: 'Top 15 Plays of Week 15!', ...at(22, 5) }),
      ],
      points: pts({ p1: 5, p2: 25 }),
    }).videos
    expect(ids(bestPlays)).toEqual(['countdown', 'every-td', 'team-top', 'high', 'low'])
  })

  it('no stat line is null and sorts after a real zero and a negative', () => {
    const { bestPlays } = page({ clips: ['n', 'm', 'z'].map((id) => clip(id, {}, player(id))), points: pts({ z: 0, m: -1 }) }).videos
    expect(bestPlays.map((c) => [c.youtubeId, c.featured?.points])).toEqual([['z', 0], ['m', -1], ['n', null]])
  })

  it('newest first on each side, 20 at most', () => {
    const { videos, reels } = page({ newest: [clip('a', { week: 14 }), clip('b', { ...HERE, ...at(22) }), clip('c', at(22))] })
    expect([ids(videos.newest), ids(reels.newest)]).toEqual([['c', 'a'], ['b']])
    expect(page({ newest: Array.from({ length: 30 }, (_, i) => clip(`c${i}`)) }).videos.newest).toHaveLength(20)
  })

  it('nothing indexed is a null week and empty rows', () => {
    const empty = { playersOfTheWeek: { QB: [], RB: [], WR: [] }, waiver: [], games: [], newest: [] }
    expect(page({ week: null })).toEqual({ season: 2026, week: null, videos: { ...empty, bestPlays: [] }, reels: { ...empty, quickClips: [] } })
  })
})

describe('your players', () => {
  it('only his, with a clip, most points this week first', () => {
    const [a, b, d, z] = ['a', 'b', 'd', 'z'].map((id) => player(id)) as [PlayerRow, PlayerRow, PlayerRow, PlayerRow]
    const clips = [
      clip('a4', { ...HERE, week: 4 }, a), clip('b15', HERE, b), clip('z15', HERE, z),
      clip('not-mine', HERE, player('other')), clip('about-other', HERE, player('other'), [d]),
    ]
    const cards = myPlayers(clips, new Set(['a', 'b', 'd', 'z']), pts({ a: 30, other: 99 }), AT)
    // a leads on this week's points though his clip is older; b and z have none, so by name.
    expect(cards.map((x) => [x.player.id, x.clip?.youtubeId])).toEqual([['a', 'a4'], ['b', 'b15'], ['z', 'z15']])
  })
})

describe('college videos (§3b)', () => {
  const BIG = { key: 'acc', label: 'ACC Digital Network', kind: 'college' }
  const rookie = (id: string, over: Partial<PlayerRow> = {}) => player(id, 'WR', { experience_years: 0, ...over })
  const tape = (id: string, over: Partial<ClipRow> = {}, featured?: PlayerRow, appears: PlayerRow[] = []) =>
    clip(id, { title: 'P 2026 NFL Draft Tape', season: null, week: null, college: true, source: BIG, ...over }, featured, appears)
  const r = rookie('r')
  const card = (clips: ClipRow[], who = r) => playerCard(who, forCards(clips, 'videos'), pts({ r: 20 }), AT)

  it('fill a rookie’s card only when he has no video this season', () => {
    const c = card([tape('c', {}, r)])
    expect(c).toMatchObject({ clip: { youtubeId: 'c', college: true, playsHere: true, week: null, featured: { points: null } }, player: { points: 20 } })
    const both = card([tape('c', {}, r), clip('w2', { week: 2 }, r)])
    expect([both.clip?.youtubeId, both.clip?.college, ids(both.more)]).toEqual(['w2', false, ['c']])
    // An NFL video with no usable week is not one he can show.
    expect(card([tape('c', {}, r), clip('undated', { week: null }, r)]).clip?.youtubeId).toBe('c')
  })

  it('about him alone, then plays here, then a season over one game, then the newest', () => {
    const shared = tape('shared', at(24), undefined, [r, rookie('x')])
    const refused = tape('refused', { ...at(23), source: { key: 'min', label: 'Vikings', kind: 'team' } }, r)
    const oneGame = tape('game', { ...at(22), title: 'P Highlights vs. UCLA' }, r)
    const older = tape('older', at(1), r)
    const newer = tape('newer', at(2), r)
    const all = [shared, refused, oneGame, older, newer]
    expect(ids(card(all).more)).toEqual(['newer', 'older', 'game', 'shared'])
    const best = (...without: ClipRow[]) => card(all.filter((c) => !without.includes(c))).clip?.youtubeId
    expect([best(), best(newer, older), best(newer, older, oneGame), best(newer, older, oneGame, refused)]).toEqual(['newer', 'game', 'refused', 'shared'])
  })

  it('come after his NFL clips in what the card rolls through', () => {
    const here = { ...at(1), source: { ...TEAM, key: 'hou' } }
    const c = playerCard(r, [tape('c', at(20), r), clip('nfl', { ...HERE, ...here }, r)], new Map(), AT)
    expect(ids(c.more)).toEqual(['nfl', 'c'])
  })

  it('never reach a player who is not a rookie, or whose years are unknown', () => {
    for (const experience_years of [1, null]) {
      const vet = player('v', 'WR', { experience_years })
      const clips = [tape('c', {}, vet), tape('pair', {}, undefined, [vet, r])]
      expect(card(clips, vet)).toMatchObject({ clip: null, more: [] })
      expect(ids(card(clips).more)).toEqual(['pair'])
      expect(myPlayers(forCards(clips, 'videos'), new Set(['v']), new Map(), AT)).toEqual([])
    }
  })

  it('list a rookie in Your players and Waiver on the Videos side only', () => {
    const clips = [tape('c', {}, r)]
    const answer = page({ scored: [{ player: r, points: 9 }], playerClips: clips, adds: [{ player_id: 'r', adds: 5, rank: 1 }] })
    expect(answer.videos.waiver.map((w) => [w.player.id, w.clip?.youtubeId])).toEqual([['r', 'c']])
    expect(answer.videos.playersOfTheWeek.WR[0]?.clip?.youtubeId).toBe('c')
    expect([answer.reels.waiver, answer.reels.playersOfTheWeek.WR[0]?.clip]).toEqual([[], null])
    expect(myPlayers(forCards(clips, 'videos'), new Set(['r']), new Map(), AT)).toHaveLength(1)
    expect(myPlayers(forCards(clips, 'reels'), new Set(['r']), new Map(), AT)).toEqual([])
  })

  it('are in no other row, whatever is handed in', () => {
    const c = tape('c', { title: 'Best plays', game_id: 'g' }, r)
    const { videos, reels } = page({ games: [game('g', 15)], clips: [c], newest: [c] })
    expect([videos.newest, videos.bestPlays, videos.games[0]?.clips, reels.newest, reels.quickClips]).toEqual([[], [], [], [], []])
  })
})
