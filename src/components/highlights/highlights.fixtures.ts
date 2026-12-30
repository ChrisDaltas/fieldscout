import type {
  HighlightClip,
  HighlightPlayer,
  HighlightsList,
  HighlightsPage,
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
    college: false,
    featured: null,
    ...over,
  }
}

export const HERO = clip('H8OzFhm3hsg', 'Top 15 Plays of Week 15! | 2026 NFL Season', { type: 'top_plays', durationSeconds: 612 })
export const TEAM_BEST = clip('SoGPPwFGfFk', "Every Team's Best Play of Week 15 | 2026 NFL Season", { type: 'top_plays', durationSeconds: 1085 })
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
  college: [],
  nextCursor: 'c2',
}

export const PATRIOTS_LIST: HighlightsList = {
  player: null,
  team: 'NE',
  clips: [GAME_CLIP, DEVITO_CLIP, HENRY_CLIP],
  college: [],
  nextCursor: null,
}

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------

/** A Short that plays here. */
export function short(youtubeId: string, title: string, over: Partial<HighlightClip> = {}): HighlightClip {
  return clip(youtubeId, title, { isShort: true, playsHere: true, durationSeconds: 14, sourceLabel: 'New York Giants', ...over })
}

export const NABERS_SHORT = short('fixture-s1', 'Malik Nabers toe-tap TD 🔥 #giants #nfl #shorts', { featured: NABERS })
export const NABERS_SHORT_2 = short('fixture-s2', 'Nabers goes deep', { featured: NABERS, week: 14 })
export const DEVITO_SHORT = short('fixture-s3', 'DeVito finds the corner', { featured: DEVITO, gameId: 'g-ne-kc', sourceLabel: 'New England Patriots' })
export const CROWD_SHORT = short('fixture-s4', 'Arrowhead goes quiet', { gameId: 'g-ne-kc' })

/** A longer video that plays here. */
export const CARDS_CLIP = clip('fixture-v1', 'Trey McBride Highlights vs. Jets | Week 15', {
  playsHere: true,
  sourceLabel: 'Arizona Cardinals',
  featured: player('p-mcbride', 'Trey McBride', 'TE', 'ARI', 18.2),
})
/** A Short that opens YouTube. */
export const NINERS_SHORT = short('fixture-s6', 'Brock Purdy TD to Kittle', { playsHere: false, featured: PURDY, sourceLabel: 'San Francisco 49ers' })

const GAMES = {
  jaxHou: { gameId: 'g-jax-hou', awayTeam: 'JAX', homeTeam: 'HOU', awayScore: null, homeScore: null, kickoffAt: '2026-12-20T18:00:00Z' },
  neKc: { gameId: 'g-ne-kc', awayTeam: 'NE', homeTeam: 'KC', awayScore: 31, homeScore: 28, kickoffAt: '2026-12-22T01:15:00Z' },
}

/** Both sides with every kind of card: plays here, opens YouTube, photo only.
 *  Jaguars at Texans has no clip at all, so it has no row. */
export const PAGE: HighlightsPage = {
  season: 2026,
  week: 15,
  videos: {
    playersOfTheWeek: {
      QB: [
        { rank: 1, player: PURDY, clip: PURDY_CLIP, more: [] },
        { rank: 2, player: DALTON, clip: null, more: [] },
      ],
      RB: [],
      WR: [{ rank: 1, player: NABERS, clip: { ...NABERS_CLIP, week: 13 }, more: [] }],
    },
    waiver: [{ player: CARDS_CLIP.featured!, clip: CARDS_CLIP, more: [CARDS_CLIP], adds: 41250 }],
    games: [
      { ...GAMES.jaxHou, clips: [] },
      { ...GAMES.neKc, clips: [GAME_CLIP, DEVITO_CLIP] },
    ],
    bestPlays: [HERO, TEAM_BEST, EVERY_TD],
    newest: [CMC_CLIP, CARDS_CLIP],
  },
  reels: {
    playersOfTheWeek: {
      QB: [
        { rank: 1, player: PURDY, clip: NINERS_SHORT, more: [] },
        { rank: 2, player: DALTON, clip: null, more: [] },
        { rank: 3, player: DEVITO, clip: DEVITO_SHORT, more: [DEVITO_SHORT] },
      ],
      RB: [],
      WR: [{ rank: 1, player: NABERS, clip: NABERS_SHORT, more: [NABERS_SHORT_2, NABERS_SHORT] }],
    },
    waiver: [{ player: SKATTEBO, clip: short('fixture-s5', 'Skattebo truck stick', { featured: SKATTEBO }), more: [], adds: 41250 }],
    quickClips: [NABERS_SHORT, DEVITO_SHORT, CROWD_SHORT],
    games: [
      { ...GAMES.jaxHou, clips: [] },
      { ...GAMES.neKc, clips: [DEVITO_SHORT, CROWD_SHORT] },
    ],
    newest: [CROWD_SHORT, NINERS_SHORT],
  },
}

const NO_ROWS = { playersOfTheWeek: { QB: [], RB: [], WR: [] }, waiver: [], games: [], newest: [] }
export const EMPTY_PAGE: HighlightsPage = {
  season: 2026,
  week: null,
  videos: { ...NO_ROWS, bestPlays: [] },
  reels: { ...NO_ROWS, quickClips: [] },
}

export const MINE: MyHighlights = {
  week: 15,
  hasTeam: true,
  videos: [{ player: NABERS, clip: NABERS_CLIP, more: [] }],
  reels: [{ player: NABERS, clip: NABERS_SHORT, more: [NABERS_SHORT] }],
}

/** Two videos, one that plays here, and two reels, as the list route sends them. */
export const MIXED_LIST: Record<'videos' | 'reels', HighlightsList> = {
  videos: { player: NABERS, team: null, clips: [NABERS_CLIP, CARDS_CLIP], college: [], nextCursor: null },
  reels: { player: NABERS, team: null, clips: [NABERS_SHORT, NABERS_SHORT_2], college: [], nextCursor: null },
}

/** A rookie (a made-up one). */
export const ROOKIE = player('p-rookie', 'Theo Marsh', 'RB', 'TEN', 12.6)
const OF_ROOKIE = { college: true, season: null, week: null, featured: { ...ROOKIE, points: null } }
export const COLLEGE_CLIP = clip('fixture-c1', 'Theo Marsh 2025 Season Highlights', { ...OF_ROOKIE, playsHere: true, durationSeconds: 623, sourceLabel: 'Big Ten Football' })
/** From an NFL team that YouTube doesn't let play here. */
export const COLLEGE_CLIP_YT = clip('fixture-c2', 'Theo Marsh College Highlights', { ...OF_ROOKIE, sourceLabel: 'New York Giants' })
const ROOKIE_NONE: HighlightsList = { player: ROOKIE, team: null, clips: [], college: [], nextCursor: null }
/** A rookie with no NFL clip yet, only college videos. */
export const COLLEGE_LIST: Record<'videos' | 'reels', HighlightsList> = {
  videos: { ...ROOKIE_NONE, college: [COLLEGE_CLIP, COLLEGE_CLIP_YT] },
  reels: ROOKIE_NONE,
}
