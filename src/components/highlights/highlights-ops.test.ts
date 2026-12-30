import { describe, expect, it } from 'vitest'

import type { HighlightClip } from '@/lib/highlights/types'

import {
  addsLabel,
  clipContext,
  clipGroups,
  clipLinkLabel,
  clipPlayLabel,
  clipTitle,
  clipsState,
  durationLabel,
  gameNote,
  gameTitle,
  HIGHLIGHT_TEAMS,
  highlightsSide,
  highlightsTarget,
  pagedClips,
  pageIsEmpty,
  pageRows,
  playerCardLine,
  playerHighlightsHref,
  playerRoll,
  pointsLabel,
  sideHref,
  sideIsEmpty,
} from './highlights-ops'
import {
  CARDS_CLIP,
  COLLEGE_CLIP,
  COLLEGE_CLIP_YT,
  CROWD_SHORT,
  EMPTY_PAGE,
  GAME_CLIP,
  HENRY_CLIP,
  HERO,
  NABERS_CLIP,
  NABERS_SHORT,
  NABERS_SHORT_2,
  PAGE,
  ROOKIE,
} from './highlights.fixtures'

describe('playerCardLine', () => {
  it('names the clip’s week only when it is not the page’s', () => {
    const player = NABERS_SHORT.featured!
    const at = (week: number | null) => playerCardLine({ player, clip: { ...NABERS_SHORT, week }, more: [] }, 15)
    expect([at(15), at(13), at(null)]).toEqual(['WR · NYG', 'WR · NYG · Wk 13 clip', 'WR · NYG'])
    expect(playerCardLine({ player, clip: null, more: [] }, 15)).toBe('WR · NYG')
  })
  it('says College where an older clip shows its week', () => {
    for (const week of [15, null]) expect(playerCardLine({ player: ROOKIE, clip: COLLEGE_CLIP, more: [] }, week)).toBe('RB · TEN · College')
  })
})

describe('pageRows', () => {
  it('keeps §3a’s order on each side and leaves out what is empty', () => {
    const keys = (side: 'videos' | 'reels') => pageRows(PAGE, side).map((r) => r.key)
    expect(keys('videos')).toEqual(['players-of-the-week', 'mine', 'waiver', 'game-g-ne-kc', 'best-plays', 'teams', 'new'])
    expect(keys('reels')).toEqual(['players-of-the-week', 'mine', 'waiver', 'quick-clips', 'game-g-ne-kc', 'teams', 'new'])
  })
  it('ranks QB, RB, WR, without a position nobody is in', () => {
    const row = pageRows(PAGE, 'reels')[0]!
    expect(row.kind === 'ranked' && [row.note, row.groups.map((g) => g.title)]).toEqual(['Week 15', ['Quarterbacks', 'Wide receivers']])
  })
  it('a game’s videos stay in the order they came, the full game first', () => {
    const game = pageRows(PAGE, 'videos').find((r) => r.key === 'game-g-ne-kc')
    expect(game?.kind === 'clips' && game.clips[0]).toBe(GAME_CLIP)
  })
  it('only Quick clips has Play all', () => {
    const all = (['videos', 'reels'] as const).flatMap((side) => pageRows(PAGE, side))
    expect(all.filter((r) => r.kind === 'clips' && r.playAll).map((r) => r.key)).toEqual(['quick-clips'])
  })
  it('a side is empty when no clip is on it, ranked players or not; the page when both are', () => {
    const photo = { ...EMPTY_PAGE.videos.playersOfTheWeek, QB: [PAGE.videos.playersOfTheWeek.QB[1]!] }
    const reelsOnly = { ...PAGE, videos: { ...EMPTY_PAGE.videos, playersOfTheWeek: photo } }
    expect([sideIsEmpty(reelsOnly, 'videos'), sideIsEmpty(reelsOnly, 'reels'), pageIsEmpty(reelsOnly)]).toEqual([true, false, false])
    expect([pageIsEmpty(EMPTY_PAGE), pageIsEmpty(PAGE)]).toEqual([true, false])
    expect(sideIsEmpty({ ...EMPTY_PAGE, videos: { ...EMPTY_PAGE.videos, bestPlays: [HERO] } }, 'videos')).toBe(false)
  })
})

describe('the side in the address', () => {
  const read = (href: string) => highlightsSide(new URL(href, 'https://x.test').searchParams)
  it('goes there and back; Videos is the bare address', () => {
    expect([sideHref('', 'videos'), sideHref('', 'reels'), sideHref('?show=reels', 'videos')]).toEqual([
      '/app/highlights',
      '/app/highlights?show=reels',
      '/app/highlights',
    ])
    for (const side of ['videos', 'reels'] as const) expect(read(sideHref('?show=reels', side))).toBe(side)
    expect(read('/app/highlights?show=nonsense')).toBe('videos')
  })
  it('keeps what else is in it, and never hides a list', () => {
    expect(sideHref('?ref=a', 'reels')).toBe('/app/highlights?ref=a&show=reels')
    expect(highlightsTarget(new URLSearchParams('show=reels&player=p-1'))).toEqual({ kind: 'player', id: 'p-1' })
  })
})

describe('a list’s groups', () => {
  type Read = { data?: { pages: { clips: HighlightClip[]; college?: HighlightClip[] }[] }; isError: boolean }
  const some = (...clips: HighlightClip[]): Read => ({ data: { pages: [{ clips }] }, isError: false })
  const failed: Read = { isError: true }
  const loading: Read = { isError: false }

  it('are Videos, then Reels, and no group for none', () => {
    expect(clipGroups({ videos: some(NABERS_CLIP, CARDS_CLIP), reels: some(NABERS_SHORT) }).map((g) => [g.title, g.clips])).toEqual([
      ['Videos', [NABERS_CLIP, CARDS_CLIP]],
      ['Reels', [NABERS_SHORT]],
    ])
    expect(clipGroups({ videos: some(HERO), reels: some() }).map((g) => g.side)).toEqual(['videos'])
    expect(clipGroups({ videos: some(), reels: some(CROWD_SHORT) }).map((g) => g.side)).toEqual(['reels'])
  })
  it('has College between them, all of it there at once, only when he has some', () => {
    const videos = (clips: HighlightClip[], college?: HighlightClip[]): Read => ({ data: { pages: [{ clips, college }, { clips: [], college: [] }] }, isError: false })
    const his = [COLLEGE_CLIP, COLLEGE_CLIP_YT]
    expect(clipGroups({ videos: videos([NABERS_CLIP], his), reels: some(NABERS_SHORT) }).map((g) => [g.title, g.side, g.read === null])).toEqual([
      ['Videos', 'videos', false],
      ['College', 'videos', true],
      ['Reels', 'reels', false],
    ])
    expect(clipGroups({ videos: videos([], his), reels: some() }).map((g) => [g.group, g.clips])).toEqual([['college', his]])
    // An empty one, and an answer the CDN kept from before the field existed.
    for (const none of [[], undefined]) expect(clipGroups({ videos: videos([HERO], none), reels: some() }).map((g) => g.group)).toEqual(['videos'])
    expect(clipGroups({ videos: failed, reels: some(CROWD_SHORT) }).map((g) => g.group)).toEqual(['videos', 'reels'])
  })
  it('a side that failed keeps its place; the list fails only when both do, and waits for both', () => {
    expect(clipGroups({ videos: some(HERO), reels: failed }).map((g) => [g.side, g.clips.length])).toEqual([['videos', 1], ['reels', 0]])
    expect([clipsState({ videos: some(HERO), reels: failed }), clipsState({ videos: failed, reels: failed }), clipsState({ videos: some(HERO), reels: loading })]).toEqual([
      'ready', 'failed', 'loading',
    ])
  })
})

describe('what a card opens', () => {
  it('his clips, from the one on the card', () => {
    expect(playerRoll(PAGE.reels.playersOfTheWeek.WR[0]!)).toEqual({ clips: [NABERS_SHORT_2, NABERS_SHORT], start: 1 })
    expect(playerRoll({ clip: NABERS_SHORT, more: [] })).toEqual({ clips: [NABERS_SHORT], start: 0 })
  })
  it('nothing here when his clip opens on YouTube or he has none', () => {
    expect([playerRoll({ clip: NABERS_CLIP, more: [NABERS_SHORT] }), playerRoll({ clip: null, more: [] })]).toEqual([null, null])
  })
})

it('Teams holds all 32', () => {
  expect(HIGHLIGHT_TEAMS).toHaveLength(32)
  expect(HIGHLIGHT_TEAMS[0]?.abbr).toBe('ARI')
})

describe('highlightsTarget', () => {
  const at = (q: string) => highlightsTarget(new URLSearchParams(q))
  it('reads a player, a team in any case, or the hub', () => {
    expect(at('player=p-1')).toEqual({ kind: 'player', id: 'p-1' })
    expect(at('team=ne')).toEqual({ kind: 'team', abbr: 'NE' })
    expect(at('')).toBeNull()
  })
  it('an unknown team or a blank value is the hub', () => {
    expect(at('team=XYZ')).toBeNull()
    expect(at('player=%20')).toBeNull()
  })
  it('encodes an id into the link', () => {
    expect(playerHighlightsHref('a&b')).toBe('/app/highlights?player=a%26b')
  })
})

describe('wording', () => {
  it('names a game, its score and its day in Eastern time', () => {
    const game = PAGE.videos.games[1]!
    expect(gameTitle(game)).toBe('Patriots at Chiefs')
    // 01:15 UTC on the 22nd is Monday night, the 21st, in the East.
    expect(gameNote(game)).toBe('NE 31, KC 28 · Mon, Dec 21')
    expect(gameNote({ ...game, awayScore: null })).toBe('Mon, Dec 21')
    expect(gameNote({ ...game, awayScore: null, kickoffAt: 'nope' })).toBeNull()
  })

  it('formats lengths, and nothing for an unknown one', () => {
    expect([durationLabel(247), durationLabel(3729), durationLabel(9), durationLabel(null), durationLabel(0)]).toEqual([
      '4:07',
      '1:02:09',
      '0:09',
      null,
      null,
    ])
  })

  it('never shows an unknown score as 0', () => {
    expect([pointsLabel(null), pointsLabel(undefined), pointsLabel(0), pointsLabel(24.34)]).toEqual([null, null, '0.0 pts', '24.3 pts'])
  })

  it('describes a clip', () => {
    expect(clipContext(NABERS_CLIP)).toBe('NYG · Wk 15')
    expect(clipContext(GAME_CLIP)).toBe('Wk 15')
    expect(clipContext({ featured: null, week: null })).toBeNull()
    expect(clipLinkLabel(HENRY_CLIP)).toBe('GAME WINNING TD BY HUNTER HENRY!!, Hunter Henry, Week 15, NFL, opens on YouTube')
  })

  it('a college video says so where a week would be, and has no points', () => {
    expect(clipContext(COLLEGE_CLIP)).toBe('TEN · College')
    expect(clipContext({ ...COLLEGE_CLIP, featured: null })).toBe('College')
    expect(clipPlayLabel(COLLEGE_CLIP)).toBe('Play Theo Marsh 2025 Season Highlights, Theo Marsh, College')
    expect(clipLinkLabel(COLLEGE_CLIP_YT)).toBe('Theo Marsh College Highlights, Theo Marsh, College, New York Giants, opens on YouTube')
    expect(pointsLabel(COLLEGE_CLIP.featured?.points)).toBeNull()
  })

  it('drops the hashtags a Short’s title ends in, and nothing else', () => {
    expect(clipTitle('Malik Nabers toe-tap TD 🔥 #giants #nfl #shorts')).toBe('Malik Nabers toe-tap TD 🔥')
    expect(clipTitle('#TBvsBAL on FOX')).toBe('#TBvsBAL on FOX')
    expect(clipTitle('The #1 pick, again')).toBe('The #1 pick, again')
    expect(clipTitle('#nfl #shorts')).toBe('#nfl #shorts')
    expect(clipPlayLabel(NABERS_SHORT)).toBe('Play Malik Nabers toe-tap TD 🔥, Malik Nabers, Week 15')
    expect([addsLabel(41250), addsLabel(1), addsLabel(1_545_740, true)]).toEqual(['Added 41,250 times', 'Added 1 time', 'Added 1.5M times'])
  })

  it('shows a video once when two pages both carry it', () => {
    expect(pagedClips([{ clips: [HERO, GAME_CLIP] }, { clips: [GAME_CLIP, HENRY_CLIP] }])).toEqual([HERO, GAME_CLIP, HENRY_CLIP])
  })
})

it('the first version’s pieces are gone', async () => {
  const all = { ...(await import('./highlights-ops')), ...(await import('@/hooks/use-highlights')), ...(await import('./highlights.fixtures')) }
  for (const name of ['hubRows', 'rowCells', 'gameClips', 'hubIsEmpty', 'heroHeading', 'heroMeta', 'useHighlightsHub', 'readHighlightsHub', 'HUB', 'EMPTY_HUB']) expect(all).not.toHaveProperty(name)
})
