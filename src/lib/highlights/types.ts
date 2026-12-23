/**
 * Highlights — the contract between the index, the read service and the two
 * layouts (docs/specs/tasks-highlights.md §2–§4). Types only.
 *
 * Most clips the page shows PLAY HERE: Shorts from the team channels and NFL
 * Network. The rest open on YouTube, because the NFL blocks its other footage
 * from playing inside other sites (§2, measured 2026-12-22 and 12-23).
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

/** A player and the clip his card shows. `player.points` are the page's
 *  week's, whatever week the clip is from. */
export interface HighlightPlayerCard {
  player: HighlightPlayer
  /** null = no clip to show: the card is his photo. */
  clip: HighlightClip | null
  /** His clips that play here, this one included, best first: what the
   *  viewer rolls through from his card. */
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
  /** Clips that play here, best first. */
  clips: HighlightClip[]
  /** The full game's highlights, which open on YouTube. */
  fullGame: HighlightClip | null
}

/** GET /api/highlights — the page (§3), the same for everybody. */
export interface HighlightsPage {
  season: number
  /** The latest finished week the weekly rows are drawn from; null = nothing
   *  has been indexed yet. */
  week: number | null
  playersOfTheWeek: Record<'QB' | 'RB' | 'WR', HighlightRankedPlayer[]>
  waiver: HighlightWaiverPlayer[]
  quickClips: HighlightClip[]
  games: HighlightGame[]
  bestPlays: HighlightClip[]
  newest: HighlightClip[]
}

/** GET /api/highlights/mine — the signed-in person's rostered players. */
export interface MyHighlights {
  week: number | null
  /** false = he has no team in any league this season. */
  hasTeam: boolean
  players: HighlightPlayerCard[]
}

/** The first version's answer. Goes when both layouts are on HighlightsPage. */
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
