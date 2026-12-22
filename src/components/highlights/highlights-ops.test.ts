import { describe, expect, it } from 'vitest'

import {
  clipContext,
  clipLinkLabel,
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
  playerHighlightsHref,
  pointsLabel,
} from './highlights-ops'
import { CMC_CLIP, EMPTY_HUB, GAME_CLIP, HENRY_CLIP, HERO, HUB, NABERS_CLIP } from './highlights.fixtures'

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

  it('shows a video once when two pages both carry it', () => {
    expect(pagedClips([{ clips: [HERO, GAME_CLIP] }, { clips: [GAME_CLIP, HENRY_CLIP] }])).toEqual([HERO, GAME_CLIP, HENRY_CLIP])
  })
})
