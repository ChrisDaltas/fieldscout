/**
 * Highlights — turning database rows into the page, one person's
 * players and the list views
 * (docs/specs/tasks-highlights.md §3). Pure: no reads, no clock.
 */
import { z } from 'zod'

import { normalizePosition } from '@/lib/leagues/scoring/score-week-worker'
import { getPlayerImageUrl } from '@/lib/player-image'
import { roundOneDecimal } from '@/lib/players/preset-scoring'

import { clipPlaysHere, HIGHLIGHT_CHANNELS } from './channels'
import { namesAPlay } from './classify'
import type {
  HighlightClip,
  HighlightGame,
  HighlightPlayer,
  HighlightPlayerCard,
  HighlightRankedPlayer,
  HighlightsPage,
  HighlightType,
  HighlightWaiverPlayer,
} from './types'

export const ROW_CAP = 20
export const QUICK_CAP = 25
/** Chris asked for very short clips ("a 3 to, 10-second clip"); most Shorts run
 *  10 to 30 seconds. This keeps the 3-minute reels out of the row. */
export const QUICK_MAX_SECONDS = 60
/** Clips one card's viewer rolls through. */
export const MORE_CAP = 12
export const TOP_PLAYERS = 5
export const LIST_PAGE_SIZE = 24

export interface PlayerRow {
  id: string
  full_name: string
  position: string
  team: string | null
  headshot_url: string | null
}

export interface ClipRow {
  youtube_id: string
  title: string
  type: HighlightType
  thumbnail_url: string
  duration_s: number | null
  is_short: boolean
  published_at: string
  season: number | null
  week: number | null
  game_id: string | null
  source: { key: string; label: string; kind: string }
  players: { focus: string; player: PlayerRow | null }[]
}

export interface GameRow {
  id: string
  season: number
  week: number
  home_team: string
  away_team: string
  home_score: number | null
  away_score: number | null
  kickoff_at: string
  status: string | null
  operator_hold: string | null
}

export interface SeasonWeek {
  season: number
  week: number
}

/** `pointsKey` → ESPN Standard points. No entry = no stat line that week. */
export type PointsMap = ReadonlyMap<string, number>

export function pointsKey(season: number, week: number, playerId: string): string {
  return `${season}:${week}:${playerId}`
}

const time = (iso: string) => Date.parse(iso)

const newestFirst = (a: ClipRow, b: ClipRow) =>
  time(b.published_at) - time(a.published_at) || (a.youtube_id < b.youtube_id ? 1 : a.youtube_id > b.youtube_id ? -1 : 0)

/** The channels whose Shorts play here: `clipPlaysHere` as a filter the
 *  database can run. */
export const PLAYS_HERE_SOURCES: readonly string[] = HIGHLIGHT_CHANNELS.map((c) => c.key).filter((key) => clipPlaysHere(key, true))

const playsHere = (clip: ClipRow) => clipPlaysHere(clip.source.key, clip.is_short)

/** Highest first; no points last. */
const byPoints = (a: number | null, b: number | null) =>
  a === b ? 0 : a === null ? 1 : b === null ? -1 : b - a

// ---------------------------------------------------------------------------
// The week
// ---------------------------------------------------------------------------

/** The games still in the week they are filed under: not cancelled, and not
 *  postponed to a later week (the league's own rule, migrations 116 and 184). */
export function gamesInWeek(games: readonly GameRow[], at: SeasonWeek): GameRow[] {
  const nextWeek = games
    .filter((g) => g.season === at.season && g.week === at.week + 1 && g.status !== 'postponed')
    .map((g) => time(g.kickoff_at))
  const nextStart = nextWeek.length > 0 ? Math.min(...nextWeek) : Infinity
  return games.filter(
    (g) =>
      g.season === at.season &&
      g.week === at.week &&
      g.operator_hold !== 'out_of_week' &&
      g.operator_hold !== 'cancelled' &&
      !(g.status === 'postponed' && time(g.kickoff_at) >= nextStart),
  )
}

/** Every week whose games are all over, latest first. */
export function finishedWeeks(games: readonly GameRow[]): SeasonWeek[] {
  const weeks = new Map<string, SeasonWeek>()
  for (const { season, week } of games) weeks.set(`${season}:${week}`, { season, week })
  return [...weeks.values()]
    .filter((w) => {
      const own = gamesInWeek(games, w)
      return own.length > 0 && own.every((g) => g.status === 'final')
    })
    .sort((a, b) => b.season - a.season || b.week - a.week)
}

// ---------------------------------------------------------------------------
// One clip
// ---------------------------------------------------------------------------

export function featuredOf(row: ClipRow): PlayerRow | null {
  return row.players.find((p) => p.focus === 'featured')?.player ?? null
}

function pointsFor(row: ClipRow, playerId: string, points: PointsMap): number | null {
  if (row.season === null || row.week === null) return null
  return points.get(pointsKey(row.season, row.week, playerId)) ?? null
}

export function toPlayer(row: PlayerRow, points: number | null): HighlightPlayer {
  return {
    id: row.id,
    name: row.full_name,
    position: row.position,
    team: row.team,
    headshotUrl: getPlayerImageUrl(row),
    points: points === null ? null : roundOneDecimal(points),
  }
}

export function toClip(row: ClipRow, points: PointsMap): HighlightClip {
  const featured = featuredOf(row)
  return {
    youtubeId: row.youtube_id,
    title: row.title,
    type: row.type,
    thumbnailUrl: row.thumbnail_url,
    durationSeconds: row.duration_s,
    isShort: row.is_short,
    playsHere: clipPlaysHere(row.source.key, row.is_short),
    publishedAt: row.published_at,
    sourceLabel: row.source.label,
    season: row.season,
    week: row.week,
    gameId: row.game_id,
    featured: featured && toPlayer(featured, pointsFor(row, featured.id, points)),
  }
}

// ---------------------------------------------------------------------------
// Whose clip it is, and which is better
// ---------------------------------------------------------------------------

/** Who a clip counts for: the player it is about, or everyone in it when it
 *  is about nobody. */
export function subjectsOf(clip: ClipRow): PlayerRow[] {
  const featured = featuredOf(clip)
  return featured ? [featured] : clip.players.flatMap((p) => (p.player ? [p.player] : []))
}

/** Whether a title names the clip's own week ("… | Week 15", "Week15"). */
function namesItsWeek(clip: ClipRow): boolean {
  return clip.week !== null && new RegExp(`\\bweek ?${clip.week}\\b`, 'i').test(clip.title)
}

/** How much a title says it is this week's play: names the week, then names a
 *  play, then neither. */
function titleRank(clip: ClipRow): number {
  return namesItsWeek(clip) ? 0 : namesAPlay(clip.title) ? 1 : 2
}

const byTitle = (a: ClipRow, b: ClipRow) => titleRank(a) - titleRank(b) || newestFirst(a, b)

const byName = (a: PlayerRow, b: PlayerRow) => a.full_name.localeCompare(b.full_name) || a.id.localeCompare(b.id)

/** 0 = the page's week, 1 = the week before… Infinity = another season, a week
 *  not over yet, or no week. */
function weeksAgo(clip: ClipRow, at: SeasonWeek): number {
  return clip.season === at.season && clip.week !== null && clip.week <= at.week ? at.week - clip.week : Infinity
}

// ---------------------------------------------------------------------------
// A player's card
// ---------------------------------------------------------------------------

/**
 * His clip: the best that plays here from the last `weeks` weeks, newest week
 * first; else this week's that opens YouTube; else none. An older clip that
 * plays here comes before a newer one that sends people away (Chris,
 * 2026-12-23: "we're trying to keep people here"); the card says its week.
 * The points are always the page's week's.
 */
export function playerCard(
  player: PlayerRow,
  clips: readonly ClipRow[],
  points: PointsMap,
  at: SeasonWeek,
  weeks = 1,
): HighlightPlayerCard {
  const his = clips.filter((c) => subjectsOf(c).some((p) => p.id === player.id)).sort(byTitle)
  const age = new Map(his.map((c) => [c, weeksAgo(c, at)]))
  const ago = (c: ClipRow) => age.get(c) ?? Infinity
  const here = his.filter(playsHere).sort((a, b) => (ago(a) === ago(b) ? 0 : ago(a) - ago(b)))
  const best = here[0]
  const clip = best && ago(best) < weeks ? best : (his.find((c) => !playsHere(c) && ago(c) === 0) ?? null)
  return {
    player: toPlayer(player, points.get(pointsKey(at.season, at.week, player.id)) ?? null),
    clip: clip && toClip(clip, points),
    more: here.slice(0, MORE_CAP).map((c) => toClip(c, points)),
  }
}

/** One card per player who has a clip that plays here from the last two
 *  weeks, most points in the page's week first. */
export function myPlayers(clips: readonly ClipRow[], mine: ReadonlySet<string>, points: PointsMap, at: SeasonWeek): HighlightPlayerCard[] {
  const players = new Map(clips.flatMap((c) => subjectsOf(c).filter((p) => mine.has(p.id)).map((p) => [p.id, p])))
  const thisWeek = (p: PlayerRow) => points.get(pointsKey(at.season, at.week, p.id)) ?? null
  return [...players.values()]
    .sort((a, b) => byPoints(thisWeek(a), thisWeek(b)) || byName(a, b))
    .map((p) => playerCard(p, clips, points, at, 2))
    .filter((card) => card.clip?.playsHere)
}

// ---------------------------------------------------------------------------
// The page's rows
// ---------------------------------------------------------------------------

export interface ScoredPlayer {
  player: PlayerRow
  points: number
}

export interface WaiverRow {
  player_id: string
  adds: number
  rank: number
}

/** The week's five best at one position. Ties go by name. */
export function topFive(scored: readonly ScoredPlayer[], position: 'QB' | 'RB' | 'WR'): ScoredPlayer[] {
  return scored
    .filter((s) => normalizePosition(s.player.position) === position)
    .sort((a, b) => b.points - a.points || byName(a.player, b.player))
    .slice(0, TOP_PLAYERS)
}

/** "Top 15 Plays of Week 15!" leads "Every Touchdown of Week 15". */
const COUNTDOWN = /\btop \d+ plays\b/i

/** The NFL's own first, its countdown before its other round-ups, then newest. */
function topPlays(clips: readonly ClipRow[]): ClipRow[] {
  const rank = (c: ClipRow) => (c.source.kind === 'nfl' ? 0 : 2) + (COUNTDOWN.test(c.title) ? 0 : 1)
  return clips.filter((c) => c.type === 'top_plays' && !c.is_short).sort((a, b) => rank(a) - rank(b) || newestFirst(a, b))
}

/** One longer video per featured player, most points first. */
function playerPlays(clips: readonly ClipRow[], points: PointsMap): ClipRow[] {
  const byPlayer = new Map<string, { clip: ClipRow; points: number | null }>()
  for (const clip of clips.filter((c) => c.type === 'player_highlights' && !c.is_short).sort(byTitle)) {
    const player = featuredOf(clip)
    if (player && !byPlayer.has(player.id)) byPlayer.set(player.id, { clip, points: pointsFor(clip, player.id, points) })
  }
  return [...byPlayer.values()]
    .sort((a, b) => byPoints(a.points, b.points) || newestFirst(a.clip, b.clip))
    .map((p) => p.clip)
}

/**
 * Clips that play here, best first: every player's best clip by his points,
 * then every player's second, and so on; clips about nobody last. A clip with
 * several players counts as the one with the most points.
 */
function inTurn(clips: readonly ClipRow[], points: PointsMap): ClipRow[] {
  const taken = new Map<string, number>()
  return clips
    .filter(playsHere)
    .sort(byTitle)
    .map((clip) => {
      const [who] = subjectsOf(clip)
        .map((player) => ({ player, points: pointsFor(clip, player.id, points) }))
        .sort((a, b) => byPoints(a.points, b.points) || byName(a.player, b.player))
      const turn = who ? (taken.get(who.player.id) ?? 0) : Infinity
      if (who) taken.set(who.player.id, turn + 1)
      return { clip, who, turn }
    })
    .sort((a, b) => {
      if (!a.who || !b.who) return a.who ? -1 : b.who ? 1 : 0
      return a.turn - b.turn || byPoints(a.who.points, b.who.points) || byName(a.who.player, b.who.player)
    })
    .map((c) => c.clip)
}

/** 0–0 is the column default: no sync stores NFL scores, so it means "not
 *  known", never a scoreless game. */
function scoreKnown(g: GameRow): boolean {
  return g.away_score !== null && g.home_score !== null && (g.away_score !== 0 || g.home_score !== 0)
}

/** The full game's highlights, the NFL's before a team's. An ending or a
 *  winning drive is not the full game. */
function fullGameOf(clips: readonly ClipRow[]): ClipRow | null {
  const nflFirst = (c: ClipRow) => (c.source.kind === 'nfl' ? 0 : 1)
  const [full] = clips
    .filter((c) => c.type === 'game_highlights' && !c.is_short && /\bhighlights\b/i.test(c.title))
    .sort((a, b) => nflFirst(a) - nflFirst(b) || newestFirst(a, b))
  return full ?? null
}

function gameRows(games: readonly GameRow[], clips: readonly ClipRow[], points: PointsMap): HighlightGame[] {
  return [...games]
    .sort((a, b) => time(a.kickoff_at) - time(b.kickoff_at) || a.id.localeCompare(b.id))
    .map((g) => {
      const its = clips.filter((c) => c.game_id === g.id)
      const full = fullGameOf(its)
      return {
        gameId: g.id,
        awayTeam: g.away_team,
        homeTeam: g.home_team,
        awayScore: scoreKnown(g) ? g.away_score : null,
        homeScore: scoreKnown(g) ? g.home_score : null,
        kickoffAt: g.kickoff_at,
        clips: inTurn(its, points)
          .slice(0, ROW_CAP)
          .map((c) => toClip(c, points)),
        fullGame: full && toClip(full, points),
      }
    })
}

/** The most-added players who have a clip that plays here from the last three weeks. */
function waiverRow(adds: readonly WaiverRow[], clips: readonly ClipRow[], points: PointsMap, at: SeasonWeek): HighlightWaiverPlayer[] {
  const players = new Map(clips.flatMap((c) => subjectsOf(c).map((p) => [p.id, p])))
  return [...adds]
    .sort((a, b) => a.rank - b.rank || b.adds - a.adds || a.player_id.localeCompare(b.player_id))
    .flatMap(({ player_id, adds: count }) => {
      const player = players.get(player_id)
      return player ? [{ ...playerCard(player, clips, points, at, 3), adds: count }] : []
    })
    .filter((card) => card.clip?.playsHere)
    .slice(0, ROW_CAP)
}

export interface PageRows {
  season: number
  /** null = no finished week has a clip. */
  week: number | null
  /** That week's games, live clips and scored stat lines. */
  games: readonly GameRow[]
  clips: readonly ClipRow[]
  scored: readonly ScoredPlayer[]
  adds: readonly WaiverRow[]
  /** Every clip that plays here of the top fives and the most added. */
  playerClips: readonly ClipRow[]
  /** The newest live clips of any week. */
  newest: readonly ClipRow[]
  points: PointsMap
}

export function buildPage({ season, week, games, clips, scored, adds, playerClips, newest, points }: PageRows): HighlightsPage {
  const at: SeasonWeek = { season, week: week ?? 0 }
  const cardClips = [...new Map([...clips, ...playerClips].map((c) => [c.youtube_id, c])).values()]
  const top = (position: 'QB' | 'RB' | 'WR'): HighlightRankedPlayer[] =>
    topFive(scored, position).map(({ player }, i) => ({ ...playerCard(player, cardClips, points, at, at.week), rank: i + 1 }))
  return {
    season,
    week,
    playersOfTheWeek: { QB: top('QB'), RB: top('RB'), WR: top('WR') },
    waiver: waiverRow(adds, cardClips, points, at),
    quickClips: inTurn(clips.filter((c) => (c.duration_s ?? 0) <= QUICK_MAX_SECONDS), points).slice(0, QUICK_CAP).map((c) => toClip(c, points)),
    games: gameRows(games, clips, points),
    bestPlays: [...topPlays(clips), ...playerPlays(clips, points)].slice(0, ROW_CAP).map((c) => toClip(c, points)),
    newest: [...newest].sort(newestFirst).slice(0, ROW_CAP).map((c) => toClip(c, points)),
  }
}

// ---------------------------------------------------------------------------
// The list's cursor
// ---------------------------------------------------------------------------

/** A list's parts, in order: clips that play here, then the rest. A player's
 *  are his featured clips, then the ones he appears in, each time. */
export const LIST_PARTS = {
  player: ['here-featured', 'here-appears', 'rest-featured', 'rest-appears'],
  team: ['here-team', 'rest-team'],
} as const
export type ListPart = (typeof LIST_PARTS)[keyof typeof LIST_PARTS][number]

/** The clip a page ended on, and which part of the list it was in. */
const cursorSchema = z.strictObject({
  part: z.enum([...LIST_PARTS.player, ...LIST_PARTS.team]),
  // Exactly what PostgREST prints. It goes into a filter, so nothing looser.
  at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/).refine((s) => !Number.isNaN(Date.parse(s))),
  id: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
})
export type ClipCursor = z.infer<typeof cursorSchema>

export function encodeCursor(part: ListPart, last: Pick<ClipRow, 'published_at' | 'youtube_id'>): string {
  const cursor: ClipCursor = { part, at: last.published_at, id: last.youtube_id }
  return Buffer.from(JSON.stringify(cursor)).toString('base64url')
}

/** null = not a cursor this list handed out. */
export function decodeCursor(raw: string, kind: 'player' | 'team'): ClipCursor | null {
  let body: unknown
  try {
    body = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'))
  } catch {
    return null
  }
  const parsed = cursorSchema.safeParse(body)
  return parsed.success && LIST_PARTS[kind].some((part) => part === parsed.data.part) ? parsed.data : null
}
