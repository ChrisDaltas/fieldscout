/**
 * Highlights — the contract between the index, the read service and the two
 * layouts (docs/specs/tasks-highlights.md §3–§4). Types only.
 *
 * A clip OPENS ON YOUTUBE: the NFL blocks its footage from playing inside
 * other sites (tasks-highlights §2, measured 2026-12-22), so there is no
 * "can it play here" field — it would be false for nearly every real clip.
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
  /** ISO instant. */
  publishedAt: string
  /** "NFL", "Denver Broncos" — the channel it came from. */
  sourceLabel: string
  season: number | null
  week: number | null
  gameId: string | null
  /** The player the clip is about, when it is about one. */
  featured: HighlightPlayer | null
}

export interface HighlightGameRow {
  gameId: string
  /** Team abbreviations (`src/lib/nfl-teams.ts`). */
  awayTeam: string
  homeTeam: string
  awayScore: number | null
  homeScore: number | null
  kickoffAt: string
  clips: HighlightClip[]
}

export interface HighlightTopPlayer extends HighlightPlayer {
  clipCount: number
}

export type HighlightPosition = 'QB' | 'RB' | 'WR' | 'TE'

/** GET /api/highlights */
export interface HighlightsHub {
  season: number
  /** The latest finished week every weekly row is drawn from; null = nothing
   *  has been indexed yet (the page says when highlights are added). */
  week: number | null
  hero: HighlightClip | null
  bestPlays: HighlightClip[]
  bestPlayers: HighlightTopPlayer[]
  games: HighlightGameRow[]
  positions: Record<HighlightPosition, HighlightClip[]>
  newest: HighlightClip[]
}

/** GET /api/highlights/clips?player=<id> | ?team=<abbr> [&cursor=] */
export interface HighlightsList {
  player: HighlightPlayer | null
  team: string | null
  clips: HighlightClip[]
  /** Opaque; null on the last page. */
  nextCursor: string | null
}
