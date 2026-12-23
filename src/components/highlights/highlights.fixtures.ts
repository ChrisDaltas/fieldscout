import type {
  HighlightClip,
  HighlightPlayer,
  HighlightsHub,
  HighlightsList,
  HighlightsPage,
  HighlightTopPlayer,
  MyHighlights,
} from '@/lib/highlights/types'
import { youTubeThumb } from '@/utils/youtube'

/** Test data for the Highlights screens: real Week 15, 2026 videos (ids and
 *  titles), with made-up player ids, points, lengths and times. */

function player(id: string, name: string, position: string, team: string, points: number | null): HighlightPlayer {
  return { id, name, position, team, headshotUrl: null, points }
}

export const NABERS = player('p-nabers', 'Malik Nabers', 'WR', 'NYG', 24.3)
export const SKATTEBO = player('p-skattebo', 'Cam Skattebo', 'RB', 'NYG', 17.8)
export const PURDY = player('p-purdy', 'Brock Purdy', 'QB', 'SF', 23.9)
export const MCCAFFREY = player('p-cmc', 'Christian McCaffrey', 'RB', 'SF', 27.2)
export const DEVITO = player('p-devito', 'Tommy DeVito', 'QB', 'NE', 19.4)
export const DALTON = player('p-dalton', 'Andy Dalton', 'QB', 'ATL', 22.6)
export const HUBBARD = player('p-hubbard', 'Chuba Hubbard', 'RB', 'CAR', 21.1)
export const CORUM = player('p-corum', 'Blake Corum', 'RB', 'LAR', 20.9)
/** Has a clip but no stat line that week. */
export const HENRY = player('p-henry', 'Hunter Henry', 'TE', 'NE', null)

export function clip(youtubeId: string, title: string, over: Partial<HighlightClip> = {}): HighlightClip {
  return {
    youtubeId,
    title,
    type: 'player_highlights',
    thumbnailUrl: youTubeThumb(youtubeId),
    durationSeconds: 247,
    isShort: false,
    playsHere: false,
    publishedAt: '2026-12-21T15:00:00Z',
    sourceLabel: 'NFL',
    season: 2026,
    week: 15,
    gameId: null,
    featured: null,
    ...over,
  }
}

export const HERO = clip('H8OzFhm3hsg', 'Top 15 Plays of Week 15! | 2026 NFL Season', { type: 'top_plays', durationSeconds: 612 })
const TEAM_BEST = clip('SoGPPwFGfFk', "Every Team's Best Play of Week 15 | 2026 NFL Season", { type: 'top_plays', durationSeconds: 1085 })
const EVERY_TD = clip('FAUZ6HFDBvo', 'Every Touchdown of Week 15 | 2026 NFL Season', { type: 'top_plays', durationSeconds: 3729 })
export const CMC_CLIP = clip('JjpmqhbbEHs', "Christian McCaffrey's Best Plays From 152-Yard Game vs. Chargers | Week 15", {
  sourceLabel: 'San Francisco 49ers',
  featured: MCCAFFREY,
  gameId: 'g-sf-lac',
})
export const NABERS_CLIP = clip('JwclEiqH5jI', 'Highlights: Malik Nabers Top Plays vs. Browns | 2026 Regular Season Week 15', {
  sourceLabel: 'New York Giants',
  featured: NABERS,
})
const PURDY_CLIP = clip('F0WxRq69FDU', "Brock Purdy's Best Plays from 3-TD Game vs. Chargers | Week 15", {
  sourceLabel: 'San Francisco 49ers',
  featured: PURDY,
  gameId: 'g-sf-lac',
})
const DALTON_CLIP = clip('8tiEK_iLShI', "Andy Dalton's 309-yard, 3-TD game vs. Commanders | Week 15", {
  sourceLabel: 'Atlanta Falcons',
  featured: DALTON,
})
const HUBBARD_CLIP = clip('O4R9c_gDhEg', "Chuba Hubbard's best plays from 2-TD game | Week 15", { sourceLabel: 'Carolina Panthers', featured: HUBBARD })
const CORUM_CLIP = clip('3VWlOjbAlA8', "Blake Corum's Best Runs From 149-Yard, 1-Touchdown Game vs. Dallas Cowboys", {
  sourceLabel: 'Los Angeles Rams',
  featured: CORUM,
})
const SKATTEBO_CLIP = clip('ZMcR1t0SIGk', "HIghlights: Cam Skattebo's Top Plays vs. Browns | 2026 Regular Season Week 15", {
  sourceLabel: 'New York Giants',
  featured: SKATTEBO,
})
const DEVITO_CLIP = clip('-ObcaY9mIo0', "Tommy DeVito's Best Plays from 255 Yard, 2-TD Game at Chiefs | NFL Week 15", {
  sourceLabel: 'New England Patriots',
  featured: DEVITO,
  gameId: 'g-ne-kc',
})
export const HENRY_CLIP = clip('wpc8wZu8Y6E', 'GAME WINNING TD BY HUNTER HENRY!!', { featured: HENRY, gameId: 'g-ne-kc', durationSeconds: null })
export const GAME_CLIP = clip('twapPFezhe0', 'New England Patriots vs Kansas City Chiefs Game Highlights | 2026 NFL Season Week 15', {
  type: 'game_highlights',
  gameId: 'g-ne-kc',
  durationSeconds: 744,
})
const JAX_GAME = clip('F9yqSkGnSaE', 'Jaguars vs. Texans Week 15 Highlights | Jacksonville Jaguars', {
  type: 'game_highlights',
  sourceLabel: 'Jacksonville Jaguars',
  gameId: 'g-jax-hou',
})

const top = (p: HighlightPlayer, clipCount: number): HighlightTopPlayer => ({ ...p, clipCount })

/** Ten rows' worth of a real week. Two rows are too short to show: the
 *  Jaguars at Texans game (one clip) and Top TEs (one clip). */
export const HUB: HighlightsHub = {
  season: 2026,
  week: 15,
  hero: HERO,
  bestPlays: [TEAM_BEST, EVERY_TD, CMC_CLIP, NABERS_CLIP, PURDY_CLIP, DALTON_CLIP, HUBBARD_CLIP],
  bestPlayers: [
    top(MCCAFFREY, 3),
    top(NABERS, 2),
    top(PURDY, 2),
    top(DALTON, 1),
    top(HUBBARD, 1),
    top(CORUM, 1),
    top(DEVITO, 4),
    top(SKATTEBO, 1),
    top(HENRY, 2),
  ],
  games: [
    {
      gameId: 'g-jax-hou',
      awayTeam: 'JAX',
      homeTeam: 'HOU',
      awayScore: 27,
      homeScore: 20,
      kickoffAt: '2026-12-20T18:00:00Z',
      clips: [JAX_GAME],
    },
    {
      gameId: 'g-ne-kc',
      awayTeam: 'NE',
      homeTeam: 'KC',
      awayScore: 31,
      homeScore: 28,
      kickoffAt: '2026-12-22T01:15:00Z',
      clips: [
        GAME_CLIP,
        DEVITO_CLIP,
        HENRY_CLIP,
        clip('lkAqlvVycKo', 'Tommy DeVito Every Throw & Run | Week 15', { featured: DEVITO, gameId: 'g-ne-kc' }),
      ],
    },
  ],
  positions: {
    QB: [PURDY_CLIP, DALTON_CLIP, DEVITO_CLIP],
    RB: [CMC_CLIP, HUBBARD_CLIP, CORUM_CLIP, SKATTEBO_CLIP],
    WR: [
      NABERS_CLIP,
      clip('fixture-wr1', 'Ja’Marr Chase’s best catches vs. Panthers | Week 15', { featured: player('p-chase', 'Ja’Marr Chase', 'WR', 'CIN', 16.2) }),
      clip('fixture-wr2', 'Puka Nacua’s best catches vs. Cowboys | Week 15', { featured: player('p-puka', 'Puka Nacua', 'WR', 'LAR', 15) }),
    ],
    TE: [HENRY_CLIP],
  },
  newest: [GAME_CLIP, HENRY_CLIP, DEVITO_CLIP, NABERS_CLIP, SKATTEBO_CLIP],
}

/** A hub answer before the first Tuesday run. */
export const EMPTY_HUB: HighlightsHub = {
  season: 2026,
  week: null,
  hero: null,
  bestPlays: [],
  bestPlayers: [],
  games: [],
  positions: { QB: [], RB: [], WR: [], TE: [] },
  newest: [],
}

export const NABERS_LIST: HighlightsList = {
  player: NABERS,
  team: null,
  clips: [
    NABERS_CLIP,
    clip('sObBmL-02-A', '🗣️ Postgame Victory Speech: John Harbaugh, Malik Nabers, Micah McFadden', {
      type: 'top_plays',
      sourceLabel: 'New York Giants',
    }),
  ],
  nextCursor: 'c2',
}

export const PATRIOTS_LIST: HighlightsList = {
  player: null,
  team: 'NE',
  clips: [GAME_CLIP, DEVITO_CLIP, HENRY_CLIP],
  nextCursor: null,
}

// ---------------------------------------------------------------------------
// The redesigned page
// ---------------------------------------------------------------------------

/** A Short that plays here. */
export function short(youtubeId: string, title: string, over: Partial<HighlightClip> = {}): HighlightClip {
  return clip(youtubeId, title, { isShort: true, playsHere: true, durationSeconds: 14, sourceLabel: 'New York Giants', ...over })
}

export const NABERS_SHORT = short('fixture-s1', 'Malik Nabers toe-tap TD 🔥 #giants #nfl #shorts', { featured: NABERS })
export const NABERS_SHORT_2 = short('fixture-s2', 'Nabers goes deep', { featured: NABERS, week: 14 })
export const DEVITO_SHORT = short('fixture-s3', 'DeVito finds the corner', { featured: DEVITO, gameId: 'g-ne-kc', sourceLabel: 'New England Patriots' })
export const CROWD_SHORT = short('fixture-s4', 'Arrowhead goes quiet', { gameId: 'g-ne-kc' })

/** Every kind of card: plays here, opens YouTube, photo only. Jaguars at
 *  Texans has no clip at all, so it has no row. */
export const PAGE: HighlightsPage = {
  season: 2026,
  week: 15,
  playersOfTheWeek: {
    QB: [
      { rank: 1, player: PURDY, clip: PURDY_CLIP, more: [] },
      { rank: 2, player: DALTON, clip: null, more: [] },
      { rank: 3, player: DEVITO, clip: DEVITO_SHORT, more: [DEVITO_SHORT] },
    ],
    RB: [],
    WR: [{ rank: 1, player: NABERS, clip: NABERS_SHORT, more: [NABERS_SHORT_2, NABERS_SHORT] }],
  },
  waiver: [{ player: SKATTEBO, clip: short('fixture-s5', 'Skattebo truck stick', { featured: SKATTEBO }), more: [], adds: 41250 }],
  quickClips: [NABERS_SHORT, DEVITO_SHORT, CROWD_SHORT],
  games: [
    { gameId: 'g-jax-hou', awayTeam: 'JAX', homeTeam: 'HOU', awayScore: null, homeScore: null, kickoffAt: '2026-12-20T18:00:00Z', clips: [], fullGame: null },
    { gameId: 'g-ne-kc', awayTeam: 'NE', homeTeam: 'KC', awayScore: 31, homeScore: 28, kickoffAt: '2026-12-22T01:15:00Z', clips: [DEVITO_SHORT, CROWD_SHORT], fullGame: GAME_CLIP },
  ],
  bestPlays: [HERO, TEAM_BEST, EVERY_TD, NABERS_SHORT],
  newest: [CROWD_SHORT],
}

export const EMPTY_PAGE: HighlightsPage = {
  season: 2026,
  week: null,
  playersOfTheWeek: { QB: [], RB: [], WR: [] },
  waiver: [],
  quickClips: [],
  games: [],
  bestPlays: [],
  newest: [],
}

export const MINE: MyHighlights = { week: 15, hasTeam: true, players: [{ player: NABERS, clip: NABERS_SHORT, more: [NABERS_SHORT] }] }

export const MIXED_LIST: HighlightsList = {
  player: NABERS,
  team: null,
  clips: [NABERS_SHORT, NABERS_CLIP, NABERS_SHORT_2],
  nextCursor: null,
}
