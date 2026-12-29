/**
 * GET /api/players/[id]/core-stats?scoring=|?league= — the player page's
 * core-stats row (D486(10), the scoring dropdown D486(11)): season points,
 * avg per game, this week's projection, and his positional + overall rank
 * by season points.
 *
 * ONE engine for every basis (D33): the league-player-values job's own code —
 * `computePlayerValue` for his projection and `seasonToDate` for every
 * player in the pool (totals, the completed-weeks average, the ranks) — fed
 * by the job's readers (`readOpenedWeekRules` / `readWeeklyLines`).
 *
 *  - A league: the league's frozen snapshot, each opened week under its own
 *    stored rules (144 / F397). The week is `valueWeekOf` over the league's
 *    schedule. Member-gated.
 *  - A preset (Chris 2026-10-04 — ESPN Standard default, Half PPR, Full PPR):
 *    the shipped ESPN templates (templates.ts; Half = ESPN Standard with
 *    receptions 0.5), and the NFL calendar's current week
 *    (`planProjectionWeeks` at the TimeProvider's now). The pool standings
 *    are viewer-independent, so the route shares one copy per
 *    (system, season, week) — `StandingsCache` (R1503). A league's are shared
 *    the same way, keyed by the rules themselves.
 *
 * Season points sum EVERY stored week (a live week counts as it stands).
 * The average divides completed weeks only (R1506 — see core-stats-ops).
 * Ranks: every player with a stored week this season, standard competition
 * ranking (ties share). The pool is read whole, paged past the 1000-row cap
 * (pageAll, exact count). Nothing is written. A failed read is a 500.
 *
 * Playoff weeks are stored too and never read here (`REGULAR_SEASON_WEEKS`).
 */
import type { SupabaseClient } from '@supabase/supabase-js'

import { dbFailure } from '@/lib/leagues/api/db-failure'
import { assertLeagueMember } from '@/lib/leagues/api/inseason-reads'
import type { ServiceResult } from '@/lib/leagues/api/leagues-service'
import { computePlayerValue, scoreWeeklyProjection, seasonToDate } from '@/lib/leagues/scoring/player-values'
import { readOpenedWeekRules, readWeeklyLines } from '@/lib/leagues/scoring/player-values-job'
import type { ScoringRulesDoc } from '@/lib/leagues/scoring/rules-doc'
import {
  assertSnapshotScorable,
  normalizePosition,
  STAT_LINE_COLUMNS,
  type StatLineRow,
  weekScoringRules,
} from '@/lib/leagues/scoring/score-week-worker'
import { PRESET_LINE_COLUMNS, presetLines, systemRules } from '@/lib/players/preset-scoring'
import type { TimeProvider } from '@/lib/leagues/time/time-provider'
import { valueWeekOf } from '@/lib/leagues/value-week'
import { REGULAR_SEASON_WEEKS } from '@/lib/stats/seasons'
import { type PageResponse, pageAllParallel } from '@/lib/supabase/page-all'
import { planProjectionWeeks, readProjectionCalendar } from '@/lib/sync/weekly-projections'
import type { Database, Json } from '@/types/database'

import {
  avgPerGame,
  BOX_KEYS,
  completedGames,
  competitionRanks,
  type CoreStatsPayload,
  type GameWeek,
  type ProjectionsAccess,
  pointsWeeks,
  sumBox,
  sumUsage,
  weeklyCells,
  type ScoringBasis,
  type ScoringChoice,
  type ScoringSystemKey,
} from './core-stats-ops'

type Supabase = SupabaseClient<Database>

/** The page's season (the player stats route's CURRENT_SEASON). */
export const CORE_STATS_DEFAULT_SEASON = 2026
const IN_CHUNK = 200
/** Regular-season weeks the table can show. */
const SEASON_WEEKS = Array.from({ length: REGULAR_SEASON_WEEKS }, (_, i) => i + 1)

type Line = StatLineRow & { week: number; is_live?: boolean | null }

/**
 * How a basis prepares a player's stored lines before scoring. A preset passes
 * `presetLines` (K0: kicker lines worked out, refused games dropped, the 2-pt
 * fill). A league scores the stored lines as they are: `deliveredLine` reads by
 * key, and `appeared` and `sumBox` read fixed lists, so the extra
 * `two_point_conversions` column in the reads changes nothing.
 */
type PrepareLines = (position: string, rows: readonly Line[]) => readonly Line[]
export const storedLines: PrepareLines = (_position, rows) => rows

async function readSeasonPool(supabase: Supabase, season: number): Promise<Map<string, Line[]>> {
  const select = ['id', 'player_id', 'week', 'is_live', 'updated_at', 'advanced', ...PRESET_LINE_COLUMNS].join(', ')
  const rows = await pageAllParallel<Line>(
    (from, to) =>
      supabase
        .from('player_stats')
        .select(select, { count: 'exact' })
        .eq('season', season)
        .gte('week', 1)
        .lte('week', REGULAR_SEASON_WEEKS)
        .order('player_id')
        .order('week')
        .order('id')
        .range(from, to) as unknown as PageResponse<Line>,
  )
  const out = new Map<string, Line[]>()
  for (const r of rows) {
    const list = out.get(r.player_id) ?? []
    list.push(r)
    out.set(r.player_id, list)
  }
  return out
}

async function readOwnSeason(supabase: Supabase, season: number, playerId: string): Promise<Line[]> {
  // The scoring columns plus the Key stats box columns (D486(14)).
  const cols = new Set([...PRESET_LINE_COLUMNS, ...BOX_KEYS])
  const select = ['id', 'player_id', 'week', 'is_live', 'updated_at', 'advanced', ...cols].join(', ')
  const { data, error } = await supabase
    .from('player_stats')
    .select(select)
    .eq('season', season)
    .eq('player_id', playerId)
    .gte('week', 1)
    .lte('week', REGULAR_SEASON_WEEKS)
    .order('week')
  if (error) throw new Error(`player_stats: ${error.message}`)
  return (data ?? []) as unknown as Line[]
}

async function readUsage(supabase: Supabase, season: number, playerId: string): Promise<CoreStatsPayload['usage']> {
  const { data, error } = await supabase
    .from('player_usage')
    .select('snap_pct, target_share')
    .eq('season', season)
    .eq('player_id', playerId)
    .maybeSingle()
  if (error) throw new Error(`player_usage: ${error.message}`)
  if (!data) return null
  const n = (v: unknown) => (v === null || v === undefined ? null : Number(v))
  return { snap_pct: n(data.snap_pct), target_share: n(data.target_share) }
}

/**
 * F578 / D540: his Combine 40 (`players.forty_time`, migration 195). Merge
 * deploys before `db push`, so on a database without 195 the column does not
 * exist: THAT error (42703, undefined column) reads as "no time recorded";
 * any other error is loud.
 */
async function readFortyTime(supabase: Supabase, playerId: string): Promise<number | null> {
  const { data, error } = await supabase
    .from('players')
    .select('forty_time')
    .eq('id', playerId)
    .maybeSingle()
  if (error) {
    if (error.code === '42703') return null
    throw new Error(`players.forty_time: ${error.message}`)
  }
  const v = data?.forty_time
  return v === null || v === undefined ? null : Number(v)
}

interface PlayerFacts {
  position: string | null
  bye_week: number | null
}

/** Each player's position and bye, read in id chunks at the same time. */
async function readPlayerFacts(supabase: Supabase, ids: readonly string[]): Promise<Map<string, PlayerFacts>> {
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += IN_CHUNK) chunks.push(ids.slice(i, i + IN_CHUNK))
  const out = new Map<string, PlayerFacts>()
  const parts = await Promise.all(
    chunks.map(async (chunk) => {
      const { data, error } = await supabase.from('players').select('id, position, bye_week').in('id', chunk)
      if (error) throw new Error(`players: ${error.message}`)
      if ((data ?? []).length > chunk.length) throw new Error('players: more rows than ids asked for')
      return data ?? []
    }),
  )
  for (const r of parts.flat()) out.set(r.id, { position: r.position, bye_week: r.bye_week })
  return out
}

/** The preset systems' rules — ONE definition, shared with the Stats Center
 *  (F576 / D537): `preset-scoring.ts`. */
export { systemRules }

/** Any nonzero scoring stat on the line (R1506's appearance proxy). */
export function appeared(row: object): boolean {
  for (const col of STAT_LINE_COLUMNS) {
    const v = (row as Record<string, unknown>)[col]
    if (typeof v === 'number' && v !== 0) return true
  }
  for (const v of Object.values((row as { advanced?: Record<string, unknown> | null }).advanced ?? {})) if (typeof v === 'number' && v !== 0) return true
  return false
}

export interface PoolEntry {
  total: number | null
  games: number
  avg: number | null
  pos_rank: number | null
  overall_rank: number | null
}
/** Player id → his standing. Plain object so it serializes into a cache. */
export type PoolStandings = Record<string, PoolEntry>

/**
 * Every player's total, completed-weeks average and both ranks, scored once.
 * `week` is the current (incomplete) week: weeks at or after it, and rows
 * still flagged live, are left out of the average. `prepare` has no default on
 * purpose: a caller that forgot it would read a preset pool as a league pool,
 * and only type-check would see it. `players` holds this season's bye only, so
 * a past season sets `pastSeason` or a game he played that week is not counted.
 */
export async function computePoolStandings(
  supabase: Supabase,
  snapshot: ScoringRulesDoc,
  pastWeekRules: ReadonlyMap<number, ScoringRulesDoc>,
  season: number,
  week: number | null,
  prepare: PrepareLines,
  { pastSeason = false }: { pastSeason?: boolean } = {},
): Promise<PoolStandings> {
  const pool = await readSeasonPool(supabase, season)
  const facts = await readPlayerFacts(supabase, [...pool.keys()])
  const overall = new Map<string, number | null>()
  const byPos = new Map<string, Map<string, number | null>>()
  const partial = new Map<string, { total: number | null; games: number; avg: number | null }>()
  for (const [id, stored] of pool) {
    const raw = facts.get(id)?.position
    if (!raw) continue
    const pos = normalizePosition(raw)
    const rows = prepare(pos, stored)
    const total = seasonToDate(snapshot, id, pos, rows, pastWeekRules).points
    const gw: GameWeek[] = rows.map((r) => ({
      week: r.week,
      appeared: appeared(r),
      live: r.is_live === true || (week !== null && r.week >= week),
    }))
    const done = new Set(completedGames(gw, pastSeason ? null : (facts.get(id)?.bye_week ?? null)).map((g) => g.week))
    const doneRows = rows.filter((r) => done.has(r.week))
    const donePts = seasonToDate(snapshot, id, pos, doneRows, pastWeekRules).points
    partial.set(id, { total, games: doneRows.length, avg: avgPerGame(donePts, doneRows.length) })
    overall.set(id, total)
    const m = byPos.get(pos) ?? new Map<string, number | null>()
    m.set(id, total)
    byPos.set(pos, m)
  }
  const overallRanks = competitionRanks(overall)
  const posRanks = new Map<string, number>()
  for (const m of byPos.values()) for (const [id, r] of competitionRanks(m)) posRanks.set(id, r)
  const out: PoolStandings = {}
  for (const [id, p] of partial) {
    out[id] = { ...p, pos_rank: posRanks.get(id) ?? null, overall_rank: overallRanks.get(id) ?? null }
  }
  return out
}

/** The route's cache seam (`stats-cache.ts`): the shared standings under a
 *  preset, and under a league's own rules. */
export interface StandingsCache {
  preset: (system: ScoringSystemKey, season: number, week: number | null) => Promise<PoolStandings>
  league: (
    rules: ScoringRulesDoc,
    pastWeekRules: ReadonlyMap<number, ScoringRulesDoc>,
    season: number,
    week: number | null,
  ) => Promise<PoolStandings>
}

/** The NFL calendar's current week, which a preset's averages stop before. */
export async function presetWeek(supabase: Supabase, season: number, time: TimeProvider): Promise<number | null> {
  return planProjectionWeeks(await readProjectionCalendar(supabase, season), time.now()).currentWeek
}

export async function readPlayerCoreStats(
  supabase: Supabase,
  playerId: string,
  choice: ScoringChoice,
  time: TimeProvider,
  /**
   * `defaultSeason`: preset mode's season (tests use a synthetic one).
   * `projections: 'sign_in'`: nobody is signed in. Row security would answer
   * that read with no rows and no error, so it is not made.
   */
  opts: { defaultSeason?: number; cache?: StandingsCache; projections?: ProjectionsAccess } = {},
): Promise<ServiceResult> {
  const leagueId = choice.kind === 'league' ? choice.leagueId : null
  const projectionsAccess = opts.projections ?? 'on'
  const { data: player, error: playerError } = await supabase.from('players').select('id, position, bye_week').eq('id', playerId).maybeSingle()
  if (playerError) return dbFailure('players', playerError)
  if (!player) return { status: 404, body: { error: 'Player not found' } }

  let basis: ScoringBasis
  let season: number
  let week: number | null
  let snapshot: ScoringRulesDoc
  const pastWeekRules = new Map<number, ScoringRulesDoc>()

  if (leagueId) {
    const refused = await assertLeagueMember(supabase, leagueId)
    if (refused) return refused
    const { data: league, error } = await supabase
      .from('leagues')
      .select('id, name, season, scoring_rules_snapshot')
      .eq('id', leagueId)
      .is('deleted_at', null)
      .maybeSingle()
    if (error) return dbFailure('leagues', error)
    if (!league) return { status: 500, body: { error: 'leagues: the league row read empty after membership passed' } }
    const weeks = await supabase.from('league_weeks').select('week, status').eq('league_id', leagueId).eq('season', league.season)
    if (weeks.error) return dbFailure('league_weeks', weeks.error)
    basis = { kind: 'league', league_name: league.name }
    season = league.season
    week = valueWeekOf(weeks.data ?? []) ?? null
    try {
      assertSnapshotScorable(league.scoring_rules_snapshot)
      snapshot = league.scoring_rules_snapshot as unknown as ScoringRulesDoc
      const opened = await readOpenedWeekRules(supabase, season, [leagueId])
      for (const row of opened.get(leagueId) ?? []) pastWeekRules.set(row.week, weekScoringRules(row, null))
    } catch (err) {
      return { status: 500, body: { error: `scoring rules: ${err instanceof Error ? err.message : String(err)}` } }
    }
  } else {
    const system = (choice as { kind: 'system'; system: ScoringSystemKey }).system
    basis = { kind: 'system', system }
    season = opts.defaultSeason ?? CORE_STATS_DEFAULT_SEASON
    try {
      snapshot = systemRules(system)
      week = await presetWeek(supabase, season, time)
    } catch (err) {
      return { status: 500, body: { error: err instanceof Error ? err.message : String(err) } }
    }
  }

  const prepare: PrepareLines = choice.kind === 'system' ? presetLines : storedLines
  let standings: PoolStandings
  let lines: Awaited<ReturnType<typeof readWeeklyLines>>
  let ownStored: Line[]
  let ownProjections: Awaited<ReturnType<typeof readWeeklyLines>>
  let usage: CoreStatsPayload['usage']
  let forty: number | null
  try {
    ;[standings, lines, ownStored, ownProjections, usage, forty] = await Promise.all([
      !opts.cache
        ? computePoolStandings(supabase, snapshot, pastWeekRules, season, week, prepare)
        : choice.kind === 'system'
          ? opts.cache.preset(choice.system, season, week)
          : opts.cache.league(snapshot, pastWeekRules, season, week),
      week === null || projectionsAccess === 'sign_in' ? Promise.resolve(new Map()) : readWeeklyLines(supabase, season, [week], [playerId]),
      readOwnSeason(supabase, season, playerId),
      projectionsAccess === 'sign_in' ? Promise.resolve(new Map()) : readWeeklyLines(supabase, season, SEASON_WEEKS, [playerId]),
      readUsage(supabase, season, playerId),
      readFortyTime(supabase, playerId),
    ])
  } catch (err) {
    return { status: 500, body: { error: err instanceof Error ? err.message : String(err) } }
  }

  const own = standings[playerId]
  const value = computePlayerValue(
    snapshot,
    { league_id: leagueId ?? 'default', season, week: week ?? 0, now: time.now() },
    {
      player_id: playerId,
      position: normalizePosition(player.position),
      weekly: week === null ? null : (lines.get(`${week}:${playerId}`) ?? null),
      seasonRows: [],
      preseason: null,
    },
    pastWeekRules,
  )

  // D486(12) season table: each completed game scored alone by the same
  // engine and rules as the total (an opened week under its own), and each
  // stored weekly projection scored under that week's rules. This week's
  // projection is the strip's own (freshness-gated) number, so they agree.
  const pos = normalizePosition(player.position)
  const ownRows = prepare(pos, ownStored)
  const ownGames: GameWeek[] = ownRows.map((r) => ({
    week: r.week,
    appeared: appeared(r),
    live: r.is_live === true || (week !== null && r.week >= week),
  }))
  const points = new Map<number, number>()
  const completed = pointsWeeks(ownGames, player.bye_week)
  const completedRows = ownRows.filter((r) => completed.includes(r.week))
  for (const w of completed) {
    const p = seasonToDate(snapshot, playerId, pos, ownRows.filter((r) => r.week === w), pastWeekRules).points
    if (p !== null) points.set(w, p)
  }
  const projections = new Map<number, number>()
  for (const [key, line] of ownProjections) {
    const w = Number(key.split(':')[0])
    if (w === week) continue
    const p = scoreWeeklyProjection(pastWeekRules.get(w) ?? snapshot, pos, line.stats).points
    if (p !== null) projections.set(w, p)
  }
  if (week !== null && value.projected_points !== null) projections.set(week, value.projected_points)

  const body: CoreStatsPayload = {
    basis,
    season,
    week,
    total_points: own?.total ?? null,
    games: own?.games ?? 0,
    avg_points: own?.avg ?? null,
    projected_points: week === null ? null : value.projected_points,
    projections: projectionsAccess,
    pos_rank: own?.pos_rank ?? null,
    overall_rank: own?.overall_rank ?? null,
    weekly: weeklyCells(points, projections),
    box: {
      games: completed.length,
      totals: sumBox(completedRows as unknown as Array<Record<string, unknown>>),
      // F578: snaps / red zone / FG long (advanced) and the Combine 40.
      extra: { ...sumUsage(completedRows), ...(forty === null ? {} : { forty_time: forty }) },
    },
    usage,
  }
  return { status: 200, body: body as unknown as Json }
}
