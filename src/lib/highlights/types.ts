/**
 * Highlights — the contract between the index, the read service and the two
 * layouts (docs/specs/tasks-highlights.md §2–§4). Types only.
 *
 * Two sides that never mix (§3a): VIDEOS, and REELS (YouTube Shorts,
 * `isShort`). Most reels PLAY HERE; most videos open on YouTube, because the
 * NFL blocks its footage from playing inside other sites (§2).
 */

/** What a video is, decided from its title and source. Anything else (press
 *  conferences, podcasts, shows, mic'd-up features) is not stored. */
export type HighlightType = 'top_plays' | 'game_highlights' | 'player_highlights'

export interface HighlightPlayer {
  id: string
  name: string
  position: string
  team: string | null
  headshotUrl: string | null
  /** ESPN Standard points in the clip's week; null = no stat line that week
   *  (never 0 for "unknown"). */
  points: number | null
}

export interface HighlightClip {
  youtubeId: string
  title: string
  type: HighlightType
  thumbnailUrl: string
  durationSeconds: number | null
  isShort: boolean
  /** Plays inside FieldScout (§2's rule); false = it opens on YouTube. */
  playsHere: boolean
  /** ISO instant. */
  publishedAt: string
  /** "NFL", "Denver Broncos" — the channel it came from. */
  sourceLabel: string
  season: number | null
  week: number | null
  gameId: string | null
  /** A rookie's college video (§3b): no season, week, game or points. */
  college: boolean
  /** The player the clip is about, when it is about one. */
  featured: HighlightPlayer | null
}

/** A player and the clip his card shows. `player.points` are the page's
 *  week's, whatever week the clip is from. */
export interface HighlightPlayerCard {
  player: HighlightPlayer
  /** This side's clip: this week's, else his latest earlier one this season,
   *  else, for a rookie on the Videos side, a college video. null = none: the
   *  card is his photo. */
  clip: HighlightClip | null
  /** His clips on this side that play here, best first: what the viewer rolls
   *  through from his card. */
  more: HighlightClip[]
}

export interface HighlightRankedPlayer extends HighlightPlayerCard {
  /** 1–5 within his position. */
  rank: number
}

export interface HighlightWaiverPlayer extends HighlightPlayerCard {
  /** Times added across Sleeper in the week before the last Tuesday run. */
  adds: number
}

export interface HighlightGame {
  gameId: string
  /** Team abbreviations (`src/lib/nfl-teams.ts`). */
  awayTeam: string
  homeTeam: string
  awayScore: number | null
  homeScore: number | null
  kickoffAt: string
  /** Videos: the full game first, when there is one, then its other highlight
   *  videos. Reels: the ones that play here, best first. May be empty. */
  clips: HighlightClip[]
}

/** The rows both sides have. */
export interface HighlightsSide {
  playersOfTheWeek: Record<'QB' | 'RB' | 'WR', HighlightRankedPlayer[]>
  waiver: HighlightWaiverPlayer[]
  games: HighlightGame[]
  newest: HighlightClip[]
}

/** Only videos whose title says they are highlights. */
export interface HighlightsVideos extends HighlightsSide {
  bestPlays: HighlightClip[]
}

export interface HighlightsReels extends HighlightsSide {
  /** Under a minute, and every one plays here. */
  quickClips: HighlightClip[]
}

/** GET /api/highlights — the page (§3a), the same for everybody. */
export interface HighlightsPage {
  season: number
  /** The latest finished week the weekly rows are drawn from; null = nothing
   *  has been indexed yet. */
  week: number | null
  /** `isShort` false on every clip. */
  videos: HighlightsVideos
  /** `isShort` true on every clip. */
  reels: HighlightsReels
}

/** GET /api/highlights/mine — the signed-in person's rostered players. */
export interface MyHighlights {
  week: number | null
  /** false = he has no team in any league this season. */
  hasTeam: boolean
  /** Only players with a clip on that side. */
  videos: HighlightPlayerCard[]
  reels: HighlightPlayerCard[]
}

/** GET /api/highlights/clips?side=videos|reels&player=<id> | &team=<abbr> [&cursor=] */
export interface HighlightsList {
  player: HighlightPlayer | null
  team: string | null
  /** One side's, newest first. College videos are never among them. */
  clips: HighlightClip[]
  /** A rookie's college videos, newest first, at most 24: with the first page
   *  of his Videos side; empty everywhere else. */
  college: HighlightClip[]
  /** Opaque; null on the last page. */
  nextCursor: string | null
}
