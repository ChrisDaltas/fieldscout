import { describe, expect, it } from 'vitest'

import {
  addsLabel,
  clipContext,
  clipLinkLabel,
  clipPlayLabel,
  clipTitle,
  durationLabel,
  gameNote,
  gameTitle,
  heroHeading,
  heroMeta,
  HIGHLIGHT_TEAMS,
  highlightsTarget,
  hubIsEmpty,
  hubRows,
  pagedClips,
  pageIsEmpty,
  pageRows,
  playerCardLine,
  playerHighlightsHref,
  playerRoll,
  pointsLabel,
  rowCells,
} from './highlights-ops'
import {
  CMC_CLIP,
  CROWD_SHORT,
  DEVITO_SHORT,
  EMPTY_HUB,
  EMPTY_PAGE,
  GAME_CLIP,
  HENRY_CLIP,
  HERO,
  HUB,
  NABERS_CLIP,
  NABERS_SHORT,
  NABERS_SHORT_2,
  PAGE,
} from './highlights.fixtures'

describe('playerCardLine', () => {
  it('names the clip’s week only when it is not the page’s', () => {
    const player = NABERS_SHORT.featured!
    const at = (week: number | null) => playerCardLine({ player, clip: { ...NABERS_SHORT, week }, more: [] }, 15)
    expect([at(15), at(13), at(null)]).toEqual(['WR · NYG', 'WR · NYG · Wk 13 clip', 'WR · NYG'])
    expect(playerCardLine({ player, clip: null, more: [] }, 15)).toBe('WR · NYG')
  })
})

describe('pageRows', () => {
  it('keeps §3’s order and leaves out what is empty', () => {
    expect(pageRows(PAGE).map((r) => r.key)).toEqual([
      'players-of-the-week',
      'mine',
      'waiver',
      'quick-clips',
      'game-g-ne-kc',
      'best-plays',
      'teams',
      'new',
    ])
  })
  it('ranks QB, RB, WR, without a position nobody is in', () => {
    const row = pageRows(PAGE)[0]!
    expect(row.kind === 'ranked' && [row.note, row.groups.map((g) => g.title)]).toEqual(['Week 15', ['Quarterbacks', 'Wide receivers']])
  })
  it('a game’s full highlights come last, and are enough for a row', () => {
    const clips = (over: object) => {
      const row = pageRows({ ...EMPTY_PAGE, games: [{ ...PAGE.games[1]!, ...over }] }).find((r) => r.kind === 'clips')
      return row?.kind === 'clips' ? row.clips : null
    }
    expect(clips({})).toEqual([DEVITO_SHORT, CROWD_SHORT, GAME_CLIP])
    expect(clips({ clips: [] })).toEqual([GAME_CLIP])
    expect(clips({ clips: [], fullGame: null })).toBeNull()
  })
  it('only Quick clips has Play all', () => {
    expect(pageRows(PAGE).filter((r) => r.kind === 'clips' && r.playAll).map((r) => r.key)).toEqual(['quick-clips'])
  })
  it('is empty when no clip exists anywhere, ranked players or not', () => {
    expect([pageIsEmpty(EMPTY_PAGE), pageIsEmpty(PAGE), pageIsEmpty({ ...EMPTY_PAGE, newest: [HERO] })]).toEqual([true, false, false])
    const ranked = { ...EMPTY_PAGE, playersOfTheWeek: { ...EMPTY_PAGE.playersOfTheWeek, QB: [PAGE.playersOfTheWeek.QB[1]!] } }
    expect(pageIsEmpty(ranked)).toBe(true)
  })
})

describe('what a card opens', () => {
  it('his clips, from the one on the card', () => {
    expect(playerRoll(PAGE.playersOfTheWeek.WR[0]!)).toEqual({ clips: [NABERS_SHORT_2, NABERS_SHORT], start: 1 })
    expect(playerRoll({ clip: NABERS_SHORT, more: [] })).toEqual({ clips: [NABERS_SHORT], start: 0 })
  })
  it('nothing here when his clip opens on YouTube or he has none', () => {
    expect([playerRoll({ clip: NABERS_CLIP, more: [NABERS_SHORT] }), playerRoll({ clip: null, more: [] })]).toEqual([null, null])
  })
})

describe('rowCells', () => {
  it('stacks YouTube’s wide cards in twos beside tall ones, in order', () => {
    expect(rowCells([HERO, GAME_CLIP, HENRY_CLIP, NABERS_SHORT, NABERS_CLIP])).toEqual([[HERO, GAME_CLIP], [HENRY_CLIP], [NABERS_SHORT], [NABERS_CLIP]])
  })
  it('keeps a row of only wide cards in one line', () => {
    expect(rowCells([HERO, GAME_CLIP])).toEqual([[HERO], [GAME_CLIP]])
  })
})

describe('hubRows', () => {
  it('keeps the spec’s order and hides clip rows with fewer than three clips', () => {
    // Hidden: Jaguars at Texans (one clip) and Top TEs (one clip).
    expect(hubRows(HUB).map((r) => r.title)).toEqual([
      'Best plays',
      'Best players',
      'Patriots at Chiefs',
      'Top QBs',
      'Top RBs',
      'Top WRs',
      'Teams',
      'New this week',
    ])
  })

  it('shows a row at exactly three clips and hides it at two', () => {
    const at = (n: number) => hubRows({ ...HUB, bestPlays: HUB.bestPlays.slice(0, n) }).some((r) => r.key === 'best-plays')
    expect([at(3), at(2)]).toEqual([true, false])
  })

  it('Best players and Teams are not held to three', () => {
    const rows = hubRows({ ...EMPTY_HUB, bestPlayers: HUB.bestPlayers.slice(0, 1) })
    expect(rows.map((r) => r.key)).toEqual(['best-players', 'teams'])
  })

  it('Teams holds all 32', () => {
    expect(HIGHLIGHT_TEAMS).toHaveLength(32)
    expect(HIGHLIGHT_TEAMS[0]?.abbr).toBe('ARI')
  })
})

describe('hubIsEmpty', () => {
  it('is true only when no clip exists anywhere', () => {
    expect(hubIsEmpty(EMPTY_HUB)).toBe(true)
    expect(hubIsEmpty(HUB)).toBe(false)
    // One clip in rows too short to show is still not "nothing indexed".
    expect(hubIsEmpty({ ...EMPTY_HUB, newest: [HERO] })).toBe(false)
  })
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
    const game = HUB.games[1]!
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
    expect(heroMeta(CMC_CLIP)).toBe('Christian McCaffrey · SF · 27.2 pts · San Francisco 49ers')
    expect([heroHeading(15), heroHeading(null)]).toEqual(['Best plays from Week 15', 'Best plays'])
  })

  it('drops the hashtags a Short’s title ends in, and nothing else', () => {
    expect(clipTitle('Malik Nabers toe-tap TD 🔥 #giants #nfl #shorts')).toBe('Malik Nabers toe-tap TD 🔥')
    expect(clipTitle('#TBvsBAL on FOX')).toBe('#TBvsBAL on FOX')
    expect(clipTitle('The #1 pick, again')).toBe('The #1 pick, again')
    expect(clipTitle('#nfl #shorts')).toBe('#nfl #shorts')
    expect(clipPlayLabel(NABERS_SHORT)).toBe('Play Malik Nabers toe-tap TD 🔥, Malik Nabers, Week 15')
    expect([addsLabel(41250), addsLabel(1)]).toEqual(['Added 41,250 times', 'Added 1 time'])
  })

  it('shows a video once when two pages both carry it', () => {
    expect(pagedClips([{ clips: [HERO, GAME_CLIP] }, { clips: [GAME_CLIP, HENRY_CLIP] }])).toEqual([HERO, GAME_CLIP, HENRY_CLIP])
  })
})
