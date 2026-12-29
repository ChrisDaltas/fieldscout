import type { SupabaseClient } from '@supabase/supabase-js'

import type { PlayerStatsResponse } from '@/hooks/use-player-stats'
import { BOX_KEYS, sumBox } from '@/lib/players/core-stats-ops'
import { appeared } from '@/lib/players/core-stats-service'
import {
  isOffensePosition,
  PRESET_LINE_COLUMNS,
  presetGamePoints,
  presetLines,
  presetSeasonDisplay,
  presetTotalsPoints,
  roundOneDecimal,
  type PresetSystem,
} from '@/lib/players/preset-scoring'
import { sumStatRows, type StatRow } from '@/lib/scoring/default'
import { ASSUMED_TOTAL_GAMES, CURRENT_SEASON, LAST_SEASON, REGULAR_SEASON_WEEKS } from '@/lib/stats/seasons'
import type { Database } from '@/types/database'

export type PlayerStatsResult =
  | { status: 200; body: PlayerStatsResponse }
  | { status: 404 | 500; body: { error: string } }

/** What the scorer reads, and the box stats the cards and the game log show. */
const LINE_SELECT = [
  ...new Set(['player_id', 'season', 'week', 'source', 'is_live', 'advanced', 'sacks_taken', ...PRESET_LINE_COLUMNS, ...BOX_KEYS]),
].join(', ')

interface WeeklyStat extends StatRow {
  advanced?: unknown
  week: number | null
  season: number
  source: string | null
  is_live: boolean | null
}

/** A stored projection total, to 1 dp, or null when there is none. */
function storedPoints(value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null
  const n = Number(value)
  return Number.isFinite(n) ? roundOneDecimal(n) : null
}

/** The games among his lines, as the career table and his ranks count them: a
 *  line of zeros is a week he didn't play. */
const gamesIn = (lines: readonly WeeklyStat[]) =>
  lines.filter((line) => appeared(line) || Object.values(sumBox([line])).some((n) => n !== 0)).length

const totalsOf = (lines: WeeklyStat[]): StatRow => ({ ...sumBox(lines), ...sumStatRows(lines) })

/** The player card's numbers. Reads world-readable tables only, so the public
 *  page can ask with the public key and no cookies. */
export async function readPlayerStats(supabase: SupabaseClient<Database>, id: string): Promise<PlayerStatsResult> {
  const { data: player, error: playerError } = await supabase
    .from('players')
    .select(
      'id, full_name, first_name, last_name, position, team, headshot_url, status, jersey_number, height, weight, birth_date, college, experience_years, bye_week, draft_year, draft_round, draft_pick, adp, sos, auction_value, projected_pts_ppr, projected_pts_standard, projected_pts_half_ppr, projected_stats, injury_body_part, injury_notes, injury_start_date, practice_participation',
    )
    .eq('id', id)
    .maybeSingle()

  if (playerError) {
    return { status: 500, body: { error: playerError.message } }
  }
  if (!player) {
    return { status: 404, body: { error: 'Player not found' } }
  }

  // No positional rank pre-season: rank on a board is an opinion; an
  // OBJECTIVE rank only exists once real points are scored. When the season
  // is live this can return, computed from actual fantasy points.
  const { data: rows, error: statsError } = await supabase
    .from('player_stats')
    .select(LINE_SELECT)
    .eq('player_id', id)
    .in('season', [CURRENT_SEASON, LAST_SEASON])
    .lte('week', REGULAR_SEASON_WEEKS)
    .order('season', { ascending: false })
    .order('week', { ascending: true, nullsFirst: false })

  if (statsError) {
    return { status: 500, body: { error: statsError.message } }
  }

  const position = player.position
  const all = (rows ?? []) as unknown as WeeklyStat[]
  const currentRows = all.filter((r) => r.season === CURRENT_SEASON && r.week != null)
  // A refused game is not a game (K0): it adds no points, no totals and no
  // count. Every count and sum below reads these prepared lines; only the game
  // log keeps the refused row, as a dash.
  const currentWeekly = presetLines(position, currentRows)
  // Live (non-mock) rows are the only honest signal for projecting current
  // season totals — mock data is starter-level numbers for every player.
  const currentLiveWeekly = currentWeekly.filter((r) => r.source !== 'mock')
  const lastWeekly = presetLines(
    position,
    all.filter((r) => r.season === LAST_SEASON && r.week != null),
  )

  const currentTotals = totalsOf(currentWeekly)
  const liveTotals = totalsOf(currentLiveWeekly)
  const lastTotals = totalsOf(lastWeekly)

  const liveGames = currentLiveWeekly.length
  const remainingGames = Math.max(0, ASSUMED_TOTAL_GAMES - liveGames)

  const seasonFantasy = (lines: readonly object[]) => ({
    ppr: presetSeasonDisplay('ppr', position, lines),
    standard: presetSeasonDisplay('espn_standard', position, lines),
  })
  const currentFantasy = seasonFantasy(currentWeekly)
  const lastFantasy = seasonFantasy(lastWeekly)

  // Real projected stat line synced from Sleeper (sync-projections.ts), the
  // honest pre-season basis for the NFL view and for offense points.
  // Empty {} lines don't count: fall back to last season rather than
  // rendering a blank projection.
  const sleeperProjection =
    player.projected_stats &&
    typeof player.projected_stats === 'object' &&
    Object.keys(player.projected_stats).length > 0
      ? (player.projected_stats as StatRow)
      : null

  // Sleeper's own totals. A K or D/ST reads these pre-season, as the Stats
  // Center does: ESPN's table can't be computed from a season line, which has
  // no short field goals and no points allowed.
  const storedProjection = {
    ppr: storedPoints(player.projected_pts_ppr),
    standard: storedPoints(player.projected_pts_standard),
  }
  const offense = isOffensePosition(position)
  const hasStoredProjection = storedProjection.ppr !== null || storedProjection.standard !== null

  // Scored live games pick the basis. A season whose every game was refused
  // falls through to the stored projection, exactly as the Stats Center does.
  const basis =
    liveGames > 0
      ? 'pace'
      : sleeperProjection || (!offense && hasStoredProjection)
        ? 'projections'
        : 'last_season'

  // Projection: pace × remaining games when real games exist; otherwise the
  // synced projected stat line; last-season totals only as a final fallback.
  const projection: StatRow = (() => {
    if (liveGames === 0) {
      return sleeperProjection ? { ...sleeperProjection } : { ...lastTotals }
    }
    const proj: Record<string, number> = {}
    for (const [k, v] of Object.entries(liveTotals)) {
      const total = Number(v ?? 0)
      const perGame = total / liveGames
      proj[k] = Math.round(total + perGame * remainingGames)
    }
    return proj as StatRow
  })()

  // Offense scores the projected stat line (each stat paced, then rounded). A K
  // or D/ST can't score a summed line, so its pace is its points per scored game.
  const projectionFantasy = (() => {
    if (basis === 'last_season') return lastFantasy
    if (offense) {
      return {
        ppr: presetTotalsPoints('ppr', position, projection),
        standard: presetTotalsPoints('espn_standard', position, projection),
      }
    }
    if (basis === 'projections') return storedProjection
    const paced = (points: number | null) =>
      points === null ? null : roundOneDecimal(points + (points / liveGames) * remainingGames)
    const live = seasonFantasy(currentLiveWeekly)
    return { ppr: paced(live.ppr), standard: paced(live.standard) }
  })()

  /** One game at 1 dp (the route's contract), or null when it can't be scored. */
  const gameFantasy = (system: PresetSystem, row: WeeklyStat) => {
    const points = presetGamePoints(system, position, row)
    return points === null ? null : roundOneDecimal(points)
  }

  const body = {
    player,
    seasons: {
      current: {
        season: CURRENT_SEASON,
        gamesPlayed: gamesIn(currentWeekly),
        totals: currentTotals,
        fantasy: currentFantasy,
      },
      last: {
        season: LAST_SEASON,
        gamesPlayed: gamesIn(lastWeekly),
        totals: lastTotals,
        fantasy: lastFantasy,
      },
      projection: {
        season: CURRENT_SEASON,
        basis,
        totals: projection,
        fantasy: projectionFantasy,
      },
    },
    gameLog: currentRows.map((row) => ({
      week: row.week,
      source: row.source,
      is_live: row.is_live,
      stats: { ...row, advanced: undefined },
      fantasy: {
        ppr: gameFantasy('ppr', row),
        standard: gameFantasy('espn_standard', row),
      },
    })),
  }
  return { status: 200, body: body as unknown as PlayerStatsResponse }
}
