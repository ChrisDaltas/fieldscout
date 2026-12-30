import type { SupabaseClient } from '@supabase/supabase-js'

import type { StatLineRow } from '@/lib/leagues/scoring/score-week-worker'
import { BUILDER_STATS_SELECT, BUILDER_TOTAL_COLUMNS, PRESET_BY_BUILDER_KEY, presetLines, presetSeasonDisplay } from '@/lib/players/preset-scoring'
import { currentSeasonHasGames, defaultStatsSeason, type StatsSeason } from '@/lib/players/stats-season'
import { fetchWeeklyStatsForPlayers } from '@/lib/stats/fetch-weekly-stats'
import { gamesLeft, projectedSeasonPoints } from '@/lib/stats/season-projection'
import { logTeamsWithoutSchedule, readSeasonSchedule } from '@/lib/stats/season-schedule'
import { CURRENT_SEASON, LAST_SEASON } from '@/lib/stats/seasons'
import { type PageResponse, pageAll } from '@/lib/supabase/page-all'

/**
 * The player pool behind every stats table: each active player with both
 * seasons' totals and points in one scoring. It is the same for every viewer,
 * so it is worked out ONCE per scoring and shared (`stats-cache.ts`); a
 * request only picks its positions, teams and limit out of it
 * (`selectFromPool`).
 */

export const POOL_POSITIONS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'] as const
export type PoolScoring = keyof typeof PRESET_BY_BUILDER_KEY

export interface PoolPlayerRow {
  id: string
  full_name: string
  /** Sleeper's run-together name ("ajbrown") — the app's name search reads it. */
  search_name: string | null
  position: string
  team: string | null
  headshot_url: string | null
  status: string | null
  adp: number | null
  bye_week: number | null
  depth_chart_order: number | null
  depth_chart_position: string | null
  current_pts: number
  current_games: number
  last_pts: number
  last_games: number
  projected_pts: number | null
  /** The games that projection adds to his points so far. Null: not known. */
  games_left: number | null
  stats_last: Record<string, number>
  stats_current: Record<string, number>
}

export interface PlayerPool {
  players: PoolPlayerRow[]
  season: { current: number; last: number; default: StatsSeason }
  scoring: PoolScoring
}

type SumAccumulator = Record<string, number> & {
  __games?: number
}

/** Raw totals only — points are NOT computed from these (F576: each week
 *  is scored on its own by `presetSeasonDisplay`). */
function addRowToAccumulator(acc: SumAccumulator, row: Record<string, unknown>) {
  for (const k of BUILDER_TOTAL_COLUMNS) acc[k] = (acc[k] ?? 0) + Number(row[k] ?? 0)
  acc.__games = (acc.__games ?? 0) + 1
}

function stripMeta(acc: SumAccumulator): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(acc)) {
    if (k === '__games') continue
    out[k] = Number(v ?? 0)
  }
  return out
}

/** The whole pool in one scoring, in stored-projection order. THROWS on any
 *  failed read — a failure is never cached and never reads as "no players". */
export async function computePlayerPool(supabase: SupabaseClient, scoring: PoolScoring): Promise<PlayerPool> {
  const preset = PRESET_BY_BUILDER_KEY[scoring]
  const projectionColumn =
    scoring === 'standard'
      ? 'projected_pts_standard'
      : scoring === 'half_ppr'
        ? 'projected_pts_half_ppr'
        : 'projected_pts_ppr'

  const poolQuery = (from: number, to: number) =>
    supabase
      .from('players')
      .select(
        `id, full_name, search_name, position, team, headshot_url, status, adp, bye_week, depth_chart_order, depth_chart_position, ${projectionColumn}`,
        // Exact count is the finish line pageAll drains to — without it a
        // short page is indistinguishable from a server-side cap.
        { count: 'exact' },
      )
      // Filter out retirees / free agents — Sleeper still flags these as
      // active=true, so the reliable signal is having a current team.
      .not('team', 'is', null)
      .in('position', [...POOL_POSITIONS])
      // Order by relevance so that any bounded caller truncates the tail
      // rather than a random alphabetical slice (the Justin Herbert bug).
      .order(projectionColumn, { ascending: false, nullsFirst: false })
      .order('adp', { ascending: true, nullsFirst: false })
      .order('full_name', { ascending: true })
      // Unique final tiebreak — REQUIRED for stable paging. full_name is
      // not unique, so it cannot anchor a page boundary.
      .order('id', { ascending: true })
      .range(from, to) as unknown as PageResponse<Record<string, unknown>>

  const players = await pageAll<Record<string, unknown>>(poolQuery)
  const playerIds = players.map((p) => p.id as string)

  const [stats, currentHasGames, schedule] = await Promise.all([
    fetchWeeklyStatsForPlayers<Record<string, unknown>>({
      supabase,
      playerIds,
      seasons: [CURRENT_SEASON, LAST_SEASON],
      select: BUILDER_STATS_SELECT,
    }),
    // Which season the tables open on (stats-season.ts) — asked of the whole
    // table, so it is the same answer whatever filters a request carries.
    currentSeasonHasGames(supabase, CURRENT_SEASON),
    readSeasonSchedule(supabase, CURRENT_SEASON),
  ])
  const unscheduled = new Set<string>()

  // Track current-season totals two ways: all rows (used for the displayed
  // "current_pts" so the modal preview still works) and live-only lines
  // (excludes mock data — used for the projection so we don't amplify fake
  // numbers into absurd full-season projections).
  const currentByPlayer = new Map<string, SumAccumulator>()
  const lastByPlayer = new Map<string, SumAccumulator>()
  // The weekly lines themselves, for the per-week scorer (F576).
  const lines = { current: new Map<string, StatLineRow[]>(), live: new Map<string, StatLineRow[]>(), last: new Map<string, StatLineRow[]>() }
  const pushLine = (m: Map<string, StatLineRow[]>, pid: string, row: Record<string, unknown>) => {
    const list = m.get(pid) ?? []
    list.push(row as StatLineRow)
    m.set(pid, list)
  }
  const positionOf = new Map(players.map((p) => [p.id as string, String(p.position ?? '')]))
  for (const stored of stats) {
    const pid = stored.player_id as string
    // A refused game is not a game (K0): no points, no count, no totals.
    const [row] = presetLines(positionOf.get(pid) ?? '', [stored])
    if (!row) continue
    const isMock = row.source === 'mock'
    if (row.season === CURRENT_SEASON) {
      pushLine(lines.current, pid, row)
      if (!isMock) pushLine(lines.live, pid, row)
    } else {
      pushLine(lines.last, pid, row)
    }

    if (row.season === CURRENT_SEASON) {
      let acc = currentByPlayer.get(pid)
      if (!acc) {
        acc = {}
        currentByPlayer.set(pid, acc)
      }
      addRowToAccumulator(acc, row)
    } else {
      let acc = lastByPlayer.get(pid)
      if (!acc) {
        acc = {}
        lastByPlayer.set(pid, acc)
      }
      addRowToAccumulator(acc, row)
    }
  }

  const enriched = players.map((player) => {
    const id = player.id as string
    const currentAcc = currentByPlayer.get(id) ?? {}
    const lastAcc = lastByPlayer.get(id) ?? {}
    const currentGames = currentAcc.__games ?? 0
    const lastGames = lastAcc.__games ?? 0

    // F576: the player page's scorer — each week alone, canonical engine,
    // the shipped ESPN template rules. No scored game → 0 here (the games
    // count beside it says "none"), the route's long-standing number
    // contract; a K or D/ST with 0 games prints as a dash on every reader.
    const position = String(player.position ?? '')
    const currentPts = presetSeasonDisplay(preset, position, lines.current.get(id) ?? []) ?? 0
    const lastPts = presetSeasonDisplay(preset, position, lines.last.get(id) ?? []) ?? 0

    // Projection rule (don't undo this — the comment is load-bearing):
    //   - Real (non-mock) current-season games → his points so far plus his
    //     pace over the games he has LEFT (`season-projection.ts`): never the
    //     games he missed, and none at all on a long-term injury list.
    //   - No game yet → the stored Sleeper projection for the chosen scoring
    //     variant (synced via scripts/sync-projections.ts), whole before the
    //     season starts and cut to the games left after that.
    //   - Neither → projected_pts is null. We never substitute last_pts:
    //     "projected = last year's actual" was a real bug we hit, and a
    //     forward-looking number must come from a forward-looking source.
    const playerRow = player as unknown as Record<string, unknown>
    const storedProjection = playerRow[projectionColumn]
    const storedProjectionNum =
      storedProjection === null || storedProjection === undefined
        ? null
        : Number(storedProjection)

    const live = lines.live.get(id) ?? []
    const team = player.team as string | null
    const left = gamesLeft(
      { team, status: player.status as string | null, playedWeeks: live.map((row) => Number(row.week)) },
      schedule,
    )
    if (left === null && team) unscheduled.add(team)
    const projected = projectedSeasonPoints({
      points: presetSeasonDisplay(preset, position, live) ?? 0,
      games: live.length,
      stored: storedProjectionNum,
      left,
    })

    return {
      ...player,
      current_pts: Math.round(currentPts * 10) / 10,
      current_games: currentGames,
      last_pts: Math.round(lastPts * 10) / 10,
      last_games: lastGames,
      projected_pts: projected === null ? null : Math.round(projected * 10) / 10,
      games_left: left,
      // Raw season totals for both seasons — the tables show the one
      // `season.default` names (current once it has games) or the viewer's pick.
      stats_last: stripMeta(lastAcc),
      stats_current: stripMeta(currentAcc),
    }
  })
  logTeamsWithoutSchedule('computePlayerPool', unscheduled)

  return {
    players: enriched as unknown as PoolPlayerRow[],
    season: { current: CURRENT_SEASON, last: LAST_SEASON, default: defaultStatsSeason(currentHasGames) },
    scoring,
  }
}

/**
 * One request's cut of the pool: its positions, its teams and its limit, in
 * projection order. The limit is taken in the pool's own (stored-projection)
 * order BEFORE the sort, as the database read used to take it.
 */
export function selectFromPool(
  pool: PlayerPool,
  { positions, teams, limit }: { positions?: readonly string[]; teams?: readonly string[]; limit?: number },
): PlayerPool {
  let players = pool.players
  if (positions && positions.length > 0) players = players.filter((p) => positions.includes(p.position))
  if (teams && teams.length > 0) players = players.filter((p) => p.team !== null && teams.includes(p.team))
  if (limit !== undefined) players = players.slice(0, limit)
  // Sort by projected so the most relevant players surface first.
  // -Infinity, not -1: the full pool includes ~495 projection-less
  // players, and in-season a negative live-pace extrapolation would
  // otherwise sort BELOW them. Matches players-spreadsheet.tsx.
  const sorted = [...players].sort(
    (a, b) => (b.projected_pts ?? -Infinity) - (a.projected_pts ?? -Infinity),
  )
  return { ...pool, players: sorted }
}
