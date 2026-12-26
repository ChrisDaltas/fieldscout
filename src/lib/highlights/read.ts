/**
 * Highlights — the read service behind GET /api/highlights and
 * GET /api/highlights/clips (`read-mine.ts` has /mine; docs/specs/tasks-highlights.md §3).
 *
 * WHO SEES WHAT is the database's rule, not this file's: every read goes
 * through the anon role, where a removed, hidden or 28-days-unchecked clip does
 * not exist (migration 232). A switched-off source does not exist either, and
 * the inner join on `source` drops its clips. So never hand these functions a
 * service-role client.
 *
 * QUERIES. The page: 9 for a normal week (newest clips, the latest season with
 * clips, that season's and the one before's games, the latest finished week
 * with clips, that week's clips, its stat lines, the waiver adds, the shown
 * players' other clips, their points in those weeks), plus one per 1,000 rows
 * or 200 players beyond the first. A list page: 6 for a player, 3 for a team.
 *
 * A failed read throws `HighlightsReadError`; nothing here turns one into an
 * empty answer.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import { DB_FAILURE_COPY } from '@/lib/leagues/api/db-failure'
import { CORE_STATS_DEFAULT_SEASON } from '@/lib/players/core-stats-service'
import { PRESET_LINE_SELECT, presetGamePoints } from '@/lib/players/preset-scoring'
import { type PageResponse, pageAll } from '@/lib/supabase/page-all'
import { isMissingSchemaObject, type PostgrestErrorLike } from '@/lib/supabase/postgrest-errors'
import type { Database } from '@/types/database'

import {
  buildPage,
  type ClipCursor,
  type ClipRow,
  encodeCursor,
  finishedWeeks,
  type GameRow,
  gamesInWeek,
  LIST_PAGE_SIZE,
  LIST_PARTS,
  type ListPart,
  type PlayerRow,
  PLAYS_HERE_SOURCES,
  pointsKey,
  type PointsMap,
  ROW_CAP,
  type ScoredPlayer,
  type SeasonWeek,
  subjectsOf,
  toClip,
  topFive,
  toPlayer,
  type WaiverRow,
} from './read-ops'
import type { HighlightsList, HighlightsPage } from './types'

export type Supabase = SupabaseClient<Database>

const IN_CHUNK = 200
const chunked = (ids: readonly string[]) =>
  Array.from({ length: Math.ceil(ids.length / IN_CHUNK) }, (_, i) => ids.slice(i * IN_CHUNK, (i + 1) * IN_CHUNK))
const HIGHLIGHT_TABLES = ['videos', 'video_sources', 'video_players', 'video_teams']

export const NOT_READY_COPY = 'Highlights aren’t set up yet. Check back soon.'

/** `message` is fit to show; the database's own words go to the server log. */
export class HighlightsReadError extends Error {
  constructor(
    readonly status: 401 | 404 | 500 | 503,
    message: string,
  ) {
    super(message)
    this.name = 'HighlightsReadError'
  }
}

function readFailed(where: string, error: PostgrestErrorLike): HighlightsReadError {
  if (isMissingSchemaObject(error, HIGHLIGHT_TABLES)) {
    console.error(`highlights: migration 232 is not on this database (${where}): ${error.message}`)
    return new HighlightsReadError(503, NOT_READY_COPY)
  }
  console.error(`highlights read failed (${where}): ${error.message}`)
  return new HighlightsReadError(500, DB_FAILURE_COPY)
}

/** The answer to send for anything these functions threw. */
export function highlightsFailure(error: unknown): { status: number; body: { error: string } } {
  if (error instanceof HighlightsReadError) return { status: error.status, body: { error: error.message } }
  console.error('highlights read failed:', error)
  return { status: 500, body: { error: DB_FAILURE_COPY } }
}

/** Signed-out visitors read this too, so no cookies: everyone gets one answer. */
export function createHighlightsClient(): Supabase {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('supabase env missing (NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY)')
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

const PLAYER_COLUMNS = 'id, full_name, position, team, headshot_url'
const CLIP_COLUMNS =
  'youtube_id, title, type, thumbnail_url, duration_s, is_short, published_at, season, week, game_id, ' +
  `source:video_sources!inner(key, label, kind), players:video_players(focus, player:players(${PLAYER_COLUMNS}))`

type Rows<T> = { data: T[] | null; error: PostgrestErrorLike | null }

function rowsOf<T>(where: string, { data, error }: Rows<T>): T[] {
  if (error) throw readFailed(where, error)
  if (!data) throw readFailed(where, { message: 'no rows and no error' })
  return data
}

export async function pagedRows<T>(where: string, build: (from: number, to: number) => PageResponse<T>): Promise<T[]> {
  try {
    return await pageAll(build)
  } catch (error) {
    throw readFailed(where, { message: error instanceof Error ? error.message : String(error) })
  }
}

// ---------------------------------------------------------------------------
// Points
// ---------------------------------------------------------------------------

type PointsNeed = SeasonWeek & { player: PlayerRow }

export function needsOf(clips: readonly ClipRow[]): PointsNeed[] {
  return clips.flatMap((c) => {
    const { season, week } = c
    return season === null || week === null ? [] : subjectsOf(c).map((player) => ({ season, week, player }))
  })
}

type StatRow = { player_id: string; season: number; week: number }

/** ESPN Standard points for each player's week, by the one preset scorer. */
export async function readPoints(supabase: Supabase, needs: readonly PointsNeed[]): Promise<PointsMap> {
  const seasons = new Map<number, { weeks: Set<number>; positions: Map<string, string> }>()
  for (const { season, week, player } of needs) {
    const s = seasons.get(season) ?? { weeks: new Set(), positions: new Map() }
    s.weeks.add(week)
    s.positions.set(player.id, player.position)
    seasons.set(season, s)
  }
  const out = new Map<string, number>()
  await Promise.all(
    [...seasons].flatMap(([season, { weeks, positions }]) => {
      return chunked([...positions.keys()]).map(async (chunk) => {
        const rows = await pagedRows(
          'player_stats',
          (from, to) =>
            supabase
              .from('player_stats')
              .select(`id, ${PRESET_LINE_SELECT}`, { count: 'exact' })
              .eq('season', season)
              .in('week', [...weeks])
              .in('player_id', chunk)
              .order('id')
              .range(from, to) as unknown as PageResponse<StatRow>,
        )
        for (const row of rows) {
          const points = presetGamePoints('espn_standard', positions.get(row.player_id) ?? '', row)
          if (points !== null) out.set(pointsKey(row.season, row.week, row.player_id), points)
        }
      })
    }),
  )
  return out
}

/** Every scored stat line of one week, clip or not. */
async function readWeekScores(supabase: Supabase, at: SeasonWeek): Promise<ScoredPlayer[]> {
  const rows = await pagedRows(
    'player_stats: week',
    (from, to) =>
      supabase
        .from('player_stats')
        .select(`id, ${PRESET_LINE_SELECT}, player:players!inner(${PLAYER_COLUMNS})`, { count: 'exact' })
        .eq('season', at.season)
        .eq('week', at.week)
        .order('id')
        .range(from, to) as unknown as PageResponse<StatRow & { player: PlayerRow }>,
  )
  return rows.flatMap((row) => {
    const points = presetGamePoints('espn_standard', row.player.position, row)
    return points === null ? [] : [{ player: row.player, points }]
  })
}

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------

export interface PageOptions {
  /** Read this season only. Tests use it to stay clear of everyone else's rows. */
  season?: number
}

/** The latest week that is over and has a clip. Before Tuesday's run that is
 *  the week before last. */
async function latestWeekWithClips(supabase: Supabase, weeks: readonly SeasonWeek[]): Promise<SeasonWeek | null> {
  if (weeks.length === 0) return null
  const bySeason = new Map<number, number[]>()
  for (const { season, week } of weeks) bySeason.set(season, [...(bySeason.get(season) ?? []), week])
  const filter = [...bySeason].map(([season, list]) => `and(season.eq.${season},week.in.(${list.join(',')}))`).join(',')
  const [row] = rowsOf(
    'videos: latest finished week',
    await supabase
      .from('videos')
      .select('season, week, source:video_sources!inner(key)')
      .or(filter)
      .order('season', { ascending: false })
      .order('week', { ascending: false })
      .limit(1),
  )
  return row && row.season !== null && row.week !== null ? { season: row.season, week: row.week } : null
}

async function readNewest(supabase: Supabase, season: number | undefined): Promise<ClipRow[]> {
  const query = supabase.from('videos').select(CLIP_COLUMNS)
  const scoped = season === undefined ? query : query.eq('season', season)
  return rowsOf(
    'videos: newest',
    (await scoped
      .order('published_at', { ascending: false })
      .order('youtube_id', { ascending: false })
      .limit(ROW_CAP)) as unknown as Rows<ClipRow>,
  )
}

async function latestClipSeason(supabase: Supabase): Promise<number | null> {
  const [row] = rowsOf(
    'videos: latest season',
    await supabase
      .from('videos')
      .select('season, source:video_sources!inner(key)')
      .not('season', 'is', null)
      .order('season', { ascending: false })
      .limit(1),
  )
  return row?.season ?? null
}

/** With no clip to say so, the season is the schedule's latest. */
async function latestScheduleSeason(supabase: Supabase): Promise<number> {
  const [row] = rowsOf(
    'nfl_games: latest season',
    await supabase.from('nfl_games').select('season').order('season', { ascending: false }).limit(1),
  )
  return row?.season ?? CORE_STATS_DEFAULT_SEASON
}

async function readGames(supabase: Supabase, seasons: number[]): Promise<GameRow[]> {
  return pagedRows<GameRow>('nfl_games', (from, to) =>
    supabase
      .from('nfl_games')
      .select('id, season, week, home_team, away_team, home_score, away_score, kickoff_at, status, operator_hold', { count: 'exact' })
      .in('season', seasons)
      .order('id')
      .range(from, to),
  )
}

async function readWeekClips(supabase: Supabase, at: SeasonWeek): Promise<ClipRow[]> {
  return pagedRows<ClipRow>(
    'videos: week',
    (from, to) =>
      supabase
        .from('videos')
        .select(CLIP_COLUMNS, { count: 'exact' })
        .eq('season', at.season)
        .eq('week', at.week)
        .order('published_at', { ascending: false })
        .order('youtube_id', { ascending: false })
        .range(from, to) as unknown as PageResponse<ClipRow>,
  )
}

/** Every clip of these players that plays here, that season. */
export async function readPlayerClips(supabase: Supabase, season: number, playerIds: readonly string[]): Promise<ClipRow[]> {
  const parts = await Promise.all(
    chunked(playerIds).map((ids) =>
      pagedRows<ClipRow>(
        'videos: players',
        (from, to) =>
          supabase
            .from('videos')
            .select(`${CLIP_COLUMNS}, match:video_players!inner(player_id)`, { count: 'exact' })
            .in('match.player_id', ids)
            .eq('season', season)
            .eq('is_short', true)
            .in('source_key', PLAYS_HERE_SOURCES)
            .order('published_at', { ascending: false })
            .order('youtube_id', { ascending: false })
            .range(from, to) as unknown as PageResponse<ClipRow>,
      ),
    ),
  )
  return parts.flat()
}

/** The latest stored week's most-added players. The table came after the
 *  other four; on a database without it the row is empty. */
async function readWaiverAdds(supabase: Supabase, season: number | undefined): Promise<WaiverRow[]> {
  // Untyped: the generated types get this table in another branch (HL.7a).
  const query = (supabase as unknown as SupabaseClient).from('highlight_waiver_adds').select('season, week, player_id, adds, rank')
  const { data, error } = await (season === undefined ? query : query.eq('season', season))
    .order('season', { ascending: false })
    .order('week', { ascending: false })
    .order('rank')
    .limit(IN_CHUNK)
  if (isMissingSchemaObject(error, ['highlight_waiver_adds'])) return []
  const rows = rowsOf('highlight_waiver_adds', { data: data as (WaiverRow & SeasonWeek)[] | null, error })
  return rows.filter((r) => r.season === rows[0]?.season && r.week === rows[0]?.week)
}

export interface CurrentWeek {
  /** The latest finished week with a clip. */
  at: SeasonWeek | null
  /** Its season; with no such week, the latest season there is. */
  season: number
  games: GameRow[]
}

export async function readCurrentWeek(supabase: Supabase, options: PageOptions): Promise<CurrentWeek> {
  const clipSeason = options.season ?? (await latestClipSeason(supabase))
  if (clipSeason === null) return { at: null, season: await latestScheduleSeason(supabase), games: [] }
  // The season before too: in a new season's first days its only clips can be
  // from a week still being played.
  const games = await readGames(supabase, options.season === undefined ? [clipSeason, clipSeason - 1] : [clipSeason])
  const at = await latestWeekWithClips(supabase, finishedWeeks(games))
  return { at, season: at?.season ?? clipSeason, games: at ? gamesInWeek(games, at) : [] }
}

export async function loadPage(supabase: Supabase, options: PageOptions = {}): Promise<HighlightsPage> {
  const [newest, { at, season, games }] = await Promise.all([readNewest(supabase, options.season), readCurrentWeek(supabase, options)])
  if (!at) {
    const points = await readPoints(supabase, needsOf(newest))
    return buildPage({ season, week: null, games, clips: [], scored: [], adds: [], playerClips: [], newest, points })
  }
  const [clips, scored, adds] = await Promise.all([
    readWeekClips(supabase, at),
    readWeekScores(supabase, at),
    readWaiverAdds(supabase, options.season),
  ])
  const shown = (['QB', 'RB', 'WR'] as const).flatMap((position) => topFive(scored, position).map((s) => s.player.id))
  const playerClips = await readPlayerClips(supabase, at.season, [...new Set([...shown, ...adds.map((a) => a.player_id)])])
  const otherWeeks = [...newest, ...playerClips].filter((c) => c.season !== at.season || c.week !== at.week)
  const points = new Map([
    ...scored.map((s): [string, number] => [pointsKey(at.season, at.week, s.player.id), s.points]),
    ...(await readPoints(supabase, needsOf(otherWeeks))),
  ])
  return buildPage({ season, week: at.week, games, clips, scored, adds, playerClips, newest, points })
}

// ---------------------------------------------------------------------------
// One player's or one team's clips
// ---------------------------------------------------------------------------

export type ListTarget = { kind: 'player'; id: string } | { kind: 'team'; abbr: string }

/** One part of the list, newest first, after `after`. One clip more than a
 *  page tells us whether another page exists. */
async function readPart(
  supabase: Supabase,
  target: ListTarget,
  part: ListPart,
  after: ClipCursor | null,
): Promise<ClipRow[]> {
  const match = target.kind === 'player' ? 'match:video_players!inner(player_id, focus)' : 'match:video_teams!inner(nfl_team)'
  let query = supabase.from('videos').select(`${CLIP_COLUMNS}, ${match}`)
  query =
    target.kind === 'player'
      ? query.eq('match.player_id', target.id).eq('match.focus', part.endsWith('featured') ? 'featured' : 'appears')
      : query.eq('match.nfl_team', target.abbr)
  query = part.startsWith('here')
    ? query.eq('is_short', true).in('source_key', PLAYS_HERE_SOURCES)
    : query.or(`is_short.eq.false,source_key.not.in.(${PLAYS_HERE_SOURCES.join(',')})`)
  if (after) query = query.or(`published_at.lt."${after.at}",and(published_at.eq."${after.at}",youtube_id.lt."${after.id}")`)
  return rowsOf(
    `videos: ${target.kind} list`,
    (await query
      .order('published_at', { ascending: false })
      .order('youtube_id', { ascending: false })
      .limit(LIST_PAGE_SIZE + 1)) as unknown as Rows<ClipRow>,
  )
}

async function readPage(supabase: Supabase, target: ListTarget, cursor: ClipCursor | null) {
  const parts: readonly ListPart[] = LIST_PARTS[target.kind]
  const left = parts.slice(cursor ? parts.indexOf(cursor.part) : 0)
  // Most lists are shorter than a page and need every part, so read them at once.
  const found = (
    await Promise.all(
      left.map(async (part) => {
        const rows = await readPart(supabase, target, part, cursor?.part === part ? cursor : null)
        return rows.map((row) => ({ part, row }))
      }),
    )
  ).flat()
  const page = found.slice(0, LIST_PAGE_SIZE)
  const last = page.at(-1)
  return {
    rows: page.map((p) => p.row),
    nextCursor: last && found.length > LIST_PAGE_SIZE ? encodeCursor(last.part, last.row) : null,
  }
}

async function readPlayer(supabase: Supabase, id: string): Promise<PlayerRow> {
  const [row] = rowsOf('players', await supabase.from('players').select(PLAYER_COLUMNS).eq('id', id).limit(1))
  if (!row) throw new HighlightsReadError(404, 'Player not found.')
  return row
}

/** The heading player's points are null: a list has no one week. Each clip's
 *  are from its own. */
export async function loadList(supabase: Supabase, target: ListTarget, cursor: ClipCursor | null): Promise<HighlightsList> {
  const [player, page] = await Promise.all([
    target.kind === 'player' ? readPlayer(supabase, target.id) : null,
    readPage(supabase, target, cursor),
  ])
  const points = await readPoints(supabase, needsOf(page.rows))
  return {
    player: player && toPlayer(player, null),
    team: target.kind === 'team' ? target.abbr : null,
    clips: page.rows.map((row) => toClip(row, points)),
    nextCursor: page.nextCursor,
  }
}
