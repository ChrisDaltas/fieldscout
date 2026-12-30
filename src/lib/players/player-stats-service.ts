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
import { gamesLeft, projectedSeasonLine, projectedSeasonPoints } from '@/lib/stats/season-projection'
import { logTeamsWithoutSchedule, readSeasonSchedule } from '@/lib/stats/season-schedule'
import { CURRENT_SEASON, LAST_SEASON, REGULAR_SEASON_WEEKS } from '@/lib/stats/seasons'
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
  const [{ data: rows, error: statsError }, schedule] = await Promise.all([
    supabase
      .from('player_stats')
      .select(LINE_SELECT)
      .eq('player_id', id)
      .in('season', [CURRENT_SEASON, LAST_SEASON])
      .lte('week', REGULAR_SEASON_WEEKS)
      .order('season', { ascending: false })
      .order('week', { ascending: true, nullsFirst: false }),
    readSeasonSchedule(supabase, CURRENT_SEASON).catch((err: Error) => err),
  ])

  if (statsError) {
    return { status: 500, body: { error: statsError.message } }
  }
  if (schedule instanceof Error) {
    return { status: 500, body: { error: schedule.message } }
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
  // Null when his team isn't on the schedule: the projection is then a dash.
  const left = gamesLeft(
    { team: player.team, status: player.status, playedWeeks: currentLiveWeekly.map((row) => Number(row.week)) },
    schedule,
  )
  if (left === null && player.team) logTeamsWithoutSchedule('readPlayerStats', new Set([player.team]))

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

  // The projected stat line: totals so far plus their pace over the games he
  // has left. With no game yet, the synced full-season line (last season's
  // totals as a final fallback), cut to the games left.
  const fullLine: StatRow = sleeperProjection ?? lastTotals
  const projection = projectedSeasonLine({ totals: liveTotals, games: liveGames, fullSeason: fullLine, left }) as StatRow

  // Offense with games scores the projected stat line (each stat paced, then
  // rounded). A K or D/ST can't score a summed line, so its pace is its points
  // per scored game. With no game yet, everyone's full-season points are cut to
  // the games left: scoring the cut line instead would turn half a touchdown,
  // rounded up, into six points.
  const projectionFantasy = (() => {
    if (left === null) return { ppr: null, standard: null }
    const scoreLine = (line: StatRow) => ({
      ppr: presetTotalsPoints('ppr', position, line),
      standard: presetTotalsPoints('espn_standard', position, line),
    })
    if (basis === 'pace' && offense) return scoreLine(projection)
    const from =
      basis === 'pace'
        ? seasonFantasy(currentLiveWeekly)
        : basis === 'last_season'
          ? lastFantasy
          : offense
            ? scoreLine(fullLine)
            : storedProjection
    const project = (points: number | null) => {
      if (points === null) return null
      const projected = projectedSeasonPoints({ points, games: liveGames, stored: points, left })
      return projected === null ? null : roundOneDecimal(projected)
    }
    return { ppr: project(from.ppr), standard: project(from.standard) }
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
