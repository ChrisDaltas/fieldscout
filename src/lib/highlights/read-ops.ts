/**
 * Highlights — turning database rows into the hub and the list views
 * (docs/specs/tasks-highlights.md §3). Pure: no reads, no clock.
 */
import { z } from 'zod'

import { normalizePosition } from '@/lib/leagues/scoring/score-week-worker'
import { getPlayerImageUrl } from '@/lib/player-image'
import { roundOneDecimal } from '@/lib/players/preset-scoring'

import { clipPlaysHere } from './channels'
import { namesAPlay } from './classify'
import type {
  HighlightClip,
  HighlightGameRow,
  HighlightPlayer,
  HighlightPosition,
  HighlightsHub,
  HighlightTopPlayer,
  HighlightType,
} from './types'

export const HUB_ROW_CAP = 20
export const HUB_GAME_CAP = 12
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
// The hub's rows
// ---------------------------------------------------------------------------

/** "Top 15 Plays of Week 15!" leads "Every Touchdown of Week 15". */
const COUNTDOWN = /\btop \d+ plays\b/i

/** The NFL's own first, its countdown before its other round-ups, then newest. */
function topPlays(clips: readonly ClipRow[]): ClipRow[] {
  const rank = (c: ClipRow) => (c.source.kind === 'nfl' ? 0 : 2) + (COUNTDOWN.test(c.title) ? 0 : 1)
  return clips.filter((c) => c.type === 'top_plays' && !c.is_short).sort((a, b) => rank(a) - rank(b) || newestFirst(a, b))
}

/** Whether a title names the clip's own week ("… | Week 15", "Week15"). */
function namesItsWeek(clip: ClipRow): boolean {
  return clip.week !== null && new RegExp(`\\bweek ?${clip.week}\\b`, 'i').test(clip.title)
}

/** How much a title says it is this week's play: names the week, then names a
 *  play, then neither. */
function clipRank(clip: ClipRow): number {
  return namesItsWeek(clip) ? 0 : namesAPlay(clip.title) ? 1 : 2
}

/** One clip per featured player, most points first; no Shorts. His clip is
 *  the best-ranked one, then the newest, so "best plays from 2-TD game |
 *  Week 15" beats a later joke. */
function playerPlays(clips: readonly ClipRow[], points: PointsMap): ClipRow[] {
  const byPlayer = new Map<string, { clip: ClipRow; points: number | null }>()
  const his = clips
    .filter((c) => c.type === 'player_highlights' && !c.is_short)
    .sort((a, b) => clipRank(a) - clipRank(b) || newestFirst(a, b))
  for (const clip of his) {
    const player = featuredOf(clip)
    if (player && !byPlayer.has(player.id)) byPlayer.set(player.id, { clip, points: pointsFor(clip, player.id, points) })
  }
  return [...byPlayer.values()]
    .sort((a, b) => byPoints(a.points, b.points) || newestFirst(a.clip, b.clip))
    .map((p) => p.clip)
}

/** Players with at least one clip, whether it is about him or he appears in
 *  it: the same clips his own list shows. */
function bestPlayers(clips: readonly ClipRow[], points: PointsMap): HighlightTopPlayer[] {
  const tally = new Map<string, { row: PlayerRow; points: number | null; clipCount: number }>()
  for (const clip of clips) {
    for (const { player } of clip.players) {
      if (!player) continue
      const seen = tally.get(player.id)
      if (seen) seen.clipCount += 1
      else tally.set(player.id, { row: player, points: pointsFor(clip, player.id, points), clipCount: 1 })
    }
  }
  return [...tally.values()]
    .sort(
      (a, b) =>
        byPoints(a.points, b.points) ||
        b.clipCount - a.clipCount ||
        a.row.full_name.localeCompare(b.row.full_name) ||
        a.row.id.localeCompare(b.row.id),
    )
    .slice(0, HUB_ROW_CAP)
    .map((p) => ({ ...toPlayer(p.row, p.points), clipCount: p.clipCount }))
}

/** 0–0 is the column default: no sync stores NFL scores, so it means "not
 *  known", never a scoreless game. */
function scoreKnown(g: GameRow): boolean {
  return g.away_score !== null && g.home_score !== null && (g.away_score !== 0 || g.home_score !== 0)
}

function gameRows(games: readonly GameRow[], clips: readonly ClipRow[], points: PointsMap): HighlightGameRow[] {
  /** The full game's highlights first, then its other whole-game videos (an
   *  ending, a winning drive), then plays; the NFL's before a team's. */
  const rank = (c: ClipRow) =>
    c.type !== 'game_highlights' ? 4 : (/\bhighlights\b/i.test(c.title) && !c.is_short ? 0 : 2) + (c.source.kind === 'nfl' ? 0 : 1)
  return [...games]
    .sort((a, b) => time(a.kickoff_at) - time(b.kickoff_at) || a.id.localeCompare(b.id))
    .map((g) => ({
      gameId: g.id,
      awayTeam: g.away_team,
      homeTeam: g.home_team,
      awayScore: scoreKnown(g) ? g.away_score : null,
      homeScore: scoreKnown(g) ? g.home_score : null,
      kickoffAt: g.kickoff_at,
      clips: clips
        .filter((c) => c.game_id === g.id)
        .sort((a, b) => rank(a) - rank(b) || newestFirst(a, b))
        .slice(0, HUB_GAME_CAP)
        .map((c) => toClip(c, points)),
    }))
}

export interface HubRows {
  season: number
  /** null = no finished week has a clip. */
  week: number | null
  /** That week's games and live clips. */
  games: readonly GameRow[]
  clips: readonly ClipRow[]
  /** The newest live clips of any week. */
  newest: readonly ClipRow[]
  points: PointsMap
}

export function buildHub({ season, week, games, clips, newest, points }: HubRows): HighlightsHub {
  const players = playerPlays(clips, points)
  const [hero, ...rest] = [...topPlays(clips), ...players]
  const position = (pos: HighlightPosition) =>
    players
      .filter((c) => normalizePosition(featuredOf(c)?.position ?? '') === pos)
      .slice(0, HUB_ROW_CAP)
      .map((c) => toClip(c, points))
  return {
    season,
    week,
    hero: hero ? toClip(hero, points) : null,
    bestPlays: rest.slice(0, HUB_ROW_CAP).map((c) => toClip(c, points)),
    bestPlayers: bestPlayers(clips, points),
    games: gameRows(games, clips, points),
    positions: { QB: position('QB'), RB: position('RB'), WR: position('WR'), TE: position('TE') },
    newest: [...newest].sort(newestFirst).slice(0, HUB_ROW_CAP).map((c) => toClip(c, points)),
  }
}

// ---------------------------------------------------------------------------
// The list's cursor
// ---------------------------------------------------------------------------

/** The clip a page ended on, and which part of the list it was in. A player's
 *  list is his featured clips, then the ones he appears in. */
const cursorSchema = z.strictObject({
  part: z.enum(['featured', 'appears', 'team']),
  // Exactly what PostgREST prints. It goes into a filter, so nothing looser.
  at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/).refine((s) => !Number.isNaN(Date.parse(s))),
  id: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
})
export type ClipCursor = z.infer<typeof cursorSchema>
export type ListPart = ClipCursor['part']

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
  return parsed.success && (parsed.data.part === 'team') === (kind === 'team') ? parsed.data : null
}
