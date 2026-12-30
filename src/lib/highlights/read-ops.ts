/**
 * Highlights — turning database rows into the page and one person's players
 * (docs/specs/tasks-highlights.md §3a). Pure: no reads, no clock. The lists
 * are in `list-ops.ts`.
 */
import { normalizePosition } from '@/lib/leagues/scoring/score-week-worker'
import { getPlayerImageUrl } from '@/lib/player-image'
import { roundOneDecimal } from '@/lib/players/preset-scoring'

import { clipPlaysHere } from './channels'
import { BEST_PLAYS } from './classify'
import { isOneGame } from './college'
import { type HighlightKind, highlightKind } from './literal'
import type {
  HighlightClip,
  HighlightGame,
  HighlightPlayer,
  HighlightPlayerCard,
  HighlightRankedPlayer,
  HighlightsPage,
  HighlightsSide,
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

export interface PlayerRow {
  id: string
  full_name: string
  position: string
  team: string | null
  headshot_url: string | null
  experience_years: number | null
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
  college: boolean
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

export const newestFirst = (a: Pick<ClipRow, 'published_at' | 'youtube_id'>, b: Pick<ClipRow, 'published_at' | 'youtube_id'>) =>
  time(b.published_at) - time(a.published_at) || (a.youtube_id < b.youtube_id ? 1 : a.youtube_id > b.youtube_id ? -1 : 0)

const playsHere = (clip: ClipRow) => clipPlaysHere(clip.source.key, clip.is_short, clip.college)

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
    playsHere: playsHere(row),
    publishedAt: row.published_at,
    sourceLabel: row.source.label,
    season: row.season,
    week: row.week,
    gameId: row.game_id,
    college: row.college,
    featured: featured && toPlayer(featured, pointsFor(row, featured.id, points)),
  }
}

// ---------------------------------------------------------------------------
// Whose clip it is, and which is better
// ---------------------------------------------------------------------------

/** Asked at each read, so his college videos leave with his rookie year (§3b).
 *  An unknown number of years is not a rookie. */
export const isRookie = (player: PlayerRow) => player.experience_years === 0

/** Who a clip counts for: the player it is about, or everyone in it when it
 *  is about nobody. A college video counts for rookies only. */
export function subjectsOf(clip: ClipRow): PlayerRow[] {
  if (clip.college) return clip.players.flatMap((p) => (p.player && isRookie(p.player) ? [p.player] : []))
  const featured = featuredOf(clip)
  if (featured) return [featured]
  // A longer video of a whole game is nobody's own, whoever its title lists.
  if (!clip.is_short && clip.type !== 'player_highlights') return []
  return clip.players.flatMap((p) => (p.player ? [p.player] : []))
}

/** Whether a title names the clip's own week ("… | Week 15", "Week15"). */
function namesItsWeek(clip: ClipRow): boolean {
  return clip.week !== null && new RegExp(`\\bweek ?${clip.week}\\b`, 'i').test(clip.title)
}

const kinds = new WeakMap<ClipRow, HighlightKind>()
export function kindOf(clip: ClipRow): HighlightKind {
  const kind = kinds.get(clip) ?? highlightKind(clip.title)
  kinds.set(clip, kind)
  return kind
}

export type Side = 'videos' | 'reels'

/** A title that says nothing ("Jahmyr Gibbs are you kidding???") is still his
 *  play: the index only takes such a reel when it names him during his game. */
const isHisPlay = (clip: ClipRow) => kindOf(clip) === 'unclear' && clip.week !== null && featuredOf(clip) !== null

/** The clips one side's rows may use (§3a): videos that say they are
 *  highlights; reels that say so, name a play, or are one player's. Never a
 *  college video. */
export function sideClips(clips: readonly ClipRow[], side: Side): ClipRow[] {
  return clips.filter((c) =>
    side === 'videos'
      ? !c.is_short && !c.college && kindOf(c) === 'highlights'
      : c.is_short && (kindOf(c) === 'highlights' || kindOf(c) === 'play' || isHisPlay(c)),
  )
}

/** The clips one side's player cards may show: its rows' clips and, among the
 *  videos, college ones (§3b). */
export function forCards(clips: readonly ClipRow[], side: Side): ClipRow[] {
  return side === 'videos' ? [...sideClips(clips, side), ...clips.filter((c) => c.college)] : sideClips(clips, side)
}

const KIND_ORDER: readonly HighlightKind[] = ['highlights', 'play', 'unclear', 'talk']
const byKind = (a: ClipRow, b: ClipRow) => KIND_ORDER.indexOf(kindOf(a)) - KIND_ORDER.indexOf(kindOf(b))

/** Highlights, then named plays, then the rest; a title that names its own week, then newest. */
const byTitle = (a: ClipRow, b: ClipRow) =>
  byKind(a, b) || Number(namesItsWeek(b)) - Number(namesItsWeek(a)) || newestFirst(a, b)

const byName = (a: PlayerRow, b: PlayerRow) => a.full_name.localeCompare(b.full_name) || a.id.localeCompare(b.id)

/** 0 = the page's week, 1 = the week before… Infinity = another season, a week
 *  not over yet, or no week. */
function weeksAgo(clip: ClipRow, at: SeasonWeek): number {
  return clip.season === at.season && clip.week !== null && clip.week <= at.week ? at.week - clip.week : Infinity
}

// ---------------------------------------------------------------------------
// A player's card
// ---------------------------------------------------------------------------

/** A video about him alone, then one that plays here, then a season or a career
 *  over one game, then the newest (§3b). */
const byCollege = (a: ClipRow, b: ClipRow) =>
  Number(featuredOf(b) !== null) - Number(featuredOf(a) !== null) ||
  Number(playsHere(b)) - Number(playsHere(a)) ||
  Number(isOneGame(a.title)) - Number(isOneGame(b.title)) ||
  newestFirst(a, b)

/**
 * His clip from one side's `forCards`: this week's, else his latest earlier one
 * this season (the card says its week), else a rookie's college video, else
 * none. In a week, one that plays here
 * comes first (Chris, 2026-12-23: "we're trying to keep people here"). The
 * points are always the page's week's.
 */
export function playerCard(player: PlayerRow, clips: readonly ClipRow[], points: PointsMap, at: SeasonWeek): HighlightPlayerCard {
  const age = new Map(clips.filter((c) => subjectsOf(c).some((p) => p.id === player.id)).map((c) => [c, weeksAgo(c, at)]))
  const ago = (c: ClipRow) => age.get(c) ?? Infinity
  const nfl = [...age.keys()].filter((c) => !c.college).sort(
    (a, b) => (ago(a) === ago(b) ? 0 : ago(a) - ago(b)) || Number(playsHere(b)) - Number(playsHere(a)) || byTitle(a, b),
  )
  const college = [...age.keys()].filter((c) => c.college).sort(byCollege)
  const best = nfl[0] && ago(nfl[0]) < Infinity ? nfl[0] : college[0]
  return {
    player: toPlayer(player, points.get(pointsKey(at.season, at.week, player.id)) ?? null),
    clip: best ? toClip(best, points) : null,
    more: [...nfl, ...college]
      .filter(playsHere)
      .slice(0, MORE_CAP)
      .map((c) => toClip(c, points)),
  }
}

/** One card per player who has a clip on this side, most points in the page's
 *  week first. */
export function myPlayers(clips: readonly ClipRow[], mine: ReadonlySet<string>, points: PointsMap, at: SeasonWeek): HighlightPlayerCard[] {
  const players = new Map(clips.flatMap((c) => subjectsOf(c).filter((p) => mine.has(p.id)).map((p) => [p.id, p])))
  const thisWeek = (p: PlayerRow) => points.get(pointsKey(at.season, at.week, p.id)) ?? null
  return [...players.values()]
    .sort((a, b) => byPoints(thisWeek(a), thisWeek(b)) || byName(a, b))
    .map((p) => playerCard(p, clips, points, at))
    .filter((card) => card.clip !== null)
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
  return clips.filter((c) => c.type === 'top_plays').sort((a, b) => rank(a) - rank(b) || newestFirst(a, b))
}

/** One video per featured player, most points first. */
function playerPlays(clips: readonly ClipRow[], points: PointsMap): ClipRow[] {
  const byPlayer = new Map<string, { clip: ClipRow; points: number | null }>()
  for (const clip of clips.filter((c) => c.type === 'player_highlights').sort(byTitle)) {
    const player = featuredOf(clip)
    if (player && !byPlayer.has(player.id)) byPlayer.set(player.id, { clip, points: pointsFor(clip, player.id, points) })
  }
  return [...byPlayer.values()]
    .sort((a, b) => byPoints(a.points, b.points) || newestFirst(a.clip, b.clip))
    .map((p) => p.clip)
}

/**
 * Highlights before single plays (§3a). In each: every player's best clip by
 * his points, then every player's second, and so on; clips about nobody last. A
 * clip with several players counts as the one with the most points.
 */
function inTurn(clips: readonly ClipRow[], points: PointsMap): ClipRow[] {
  const taken = new Map<string, number>()
  return clips
    .slice()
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
      const kind = byKind(a.clip, b.clip)
      if (kind !== 0) return kind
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

/** The full game's highlights, the NFL's before a team's. A winning
 *  drive or a team's best plays are not the full game. */
function fullGameOf(clips: readonly ClipRow[]): ClipRow | null {
  const nflFirst = (c: ClipRow) => (c.source.kind === 'nfl' ? 0 : 1)
  const [full] = clips
    .filter((c) => c.type === 'game_highlights' && /\bhighlights\b/i.test(c.title) && !BEST_PLAYS.test(c.title.toLowerCase()))
    .sort((a, b) => nflFirst(a) - nflFirst(b) || newestFirst(a, b))
  return full ?? null
}

function gameRows(side: Side, games: readonly GameRow[], clips: readonly ClipRow[], points: PointsMap): HighlightGame[] {
  return [...games]
    .sort((a, b) => time(a.kickoff_at) - time(b.kickoff_at) || a.id.localeCompare(b.id))
    .map((g) => {
      const its = clips.filter((c) => c.game_id === g.id)
      const full = side === 'videos' ? fullGameOf(its) : null
      const rest = inTurn(side === 'videos' ? its.filter((c) => c !== full) : its.filter(playsHere), points)
      return {
        gameId: g.id,
        awayTeam: g.away_team,
        homeTeam: g.home_team,
        awayScore: scoreKnown(g) ? g.away_score : null,
        homeScore: scoreKnown(g) ? g.home_score : null,
        kickoffAt: g.kickoff_at,
        clips: [...(full ? [full] : []), ...rest].slice(0, ROW_CAP).map((c) => toClip(c, points)),
      }
    })
}

/** The most-added players who have a clip on this side. */
function waiverRow(adds: readonly WaiverRow[], clips: readonly ClipRow[], points: PointsMap, at: SeasonWeek): HighlightWaiverPlayer[] {
  const players = new Map(clips.flatMap((c) => subjectsOf(c).map((p) => [p.id, p])))
  return [...adds]
    .sort((a, b) => a.rank - b.rank || b.adds - a.adds || a.player_id.localeCompare(b.player_id))
    .flatMap(({ player_id, adds: count }) => {
      const player = players.get(player_id)
      return player ? [{ ...playerCard(player, clips, points, at), adds: count }] : []
    })
    .filter((card) => card.clip !== null)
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
  /** That season's clips, and the college videos, of the top fives and the
   *  most added. */
  playerClips: readonly ClipRow[]
  /** The newest live clips of any week, enough of each side to fill a row. */
  newest: readonly ClipRow[]
  points: PointsMap
}

export function buildPage({ season, week, games, clips, scored, adds, playerClips, newest, points }: PageRows): HighlightsPage {
  const at: SeasonWeek = { season, week: week ?? 0 }
  const cardClips = [...new Map([...clips, ...playerClips].map((c) => [c.youtube_id, c])).values()]
  const show = (rows: readonly ClipRow[], cap: number) => rows.slice(0, cap).map((c) => toClip(c, points))
  const rowsOf = (side: Side): HighlightsSide => {
    const his = forCards(cardClips, side)
    const top = (position: 'QB' | 'RB' | 'WR'): HighlightRankedPlayer[] =>
      topFive(scored, position).map(({ player }, i) => ({ ...playerCard(player, his, points, at), rank: i + 1 }))
    return {
      playersOfTheWeek: { QB: top('QB'), RB: top('RB'), WR: top('WR') },
      waiver: waiverRow(adds, his, points, at),
      games: gameRows(side, games, sideClips(clips, side), points),
      newest: show(sideClips(newest, side).sort(newestFirst), ROW_CAP),
    }
  }
  const videos = sideClips(clips, 'videos')
  const quick = sideClips(clips, 'reels').filter((c) => playsHere(c) && (c.duration_s ?? 0) <= QUICK_MAX_SECONDS)
  return {
    season,
    week,
    videos: { ...rowsOf('videos'), bestPlays: show([...topPlays(videos), ...playerPlays(videos, points)], ROW_CAP) },
    reels: { ...rowsOf('reels'), quickClips: show(inTurn(quick, points), QUICK_CAP) },
  }
}
