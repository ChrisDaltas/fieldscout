import 'server-only'

import { getCurrentNflWeek } from '@/lib/sports-data/nfl-state'
import { createAdminClient } from '@/lib/supabase/admin'
import { pageAll } from '@/lib/supabase/page-all'
import { sleeperWeeklyProjectionsUrl } from '@/lib/sync/weekly-projections'

import type { BasePoints, TradePlayer, TradePosition } from './values'

const POSITIONS: readonly TradePosition[] = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF']

/** The last week of the fantasy season (most leagues' championship week). */
export const FANTASY_LAST_WEEK = 17

/** How long a fetched week of projections is reused (Sleeper's CDN caches 10 min). */
const REVALIDATE_SECONDS = 3600

export type ValueBasis =
  | { kind: 'rest_of_season'; season: number; fromWeek: number; toWeek: number }
  | { kind: 'season'; season: number }

export interface TradeCalculatorData {
  players: TradePlayer[]
  basis: ValueBasis
}

interface PlayerRow {
  id: string
  full_name: string
  search_name: string | null
  position: string
  team: string | null
  headshot_url: string | null
  status: string | null
  sleeper_id: string | null
  projected_pts_standard: number | null
  projected_pts_half_ppr: number | null
  projected_pts_ppr: number | null
  projections_season: number | null
}

interface WeeklyRow {
  player_id?: string
  stats?: { pts_std?: number | null; pts_half_ppr?: number | null; pts_ppr?: number | null } | null
}

/** The weeks still to play, or none outside the fantasy season. */
export function remainingFantasyWeeks(currentWeek: number): number[] {
  if (currentWeek < 1 || currentWeek > FANTASY_LAST_WEEK) return []
  return Array.from({ length: FANTASY_LAST_WEEK - currentWeek + 1 }, (_, i) => currentWeek + i)
}

/** Sum weekly projection rows into rest-of-season points per Sleeper id. */
export function sumWeeklyPoints(weeks: readonly (readonly WeeklyRow[])[]): Map<string, BasePoints> {
  const totals = new Map<string, BasePoints>()
  for (const rows of weeks) {
    for (const row of rows) {
      if (!row.player_id || !row.stats) continue
      const t = totals.get(row.player_id) ?? { std: 0, half: 0, ppr: 0 }
      t.std += row.stats.pts_std ?? 0
      t.half += row.stats.pts_half_ppr ?? 0
      t.ppr += row.stats.pts_ppr ?? 0
      totals.set(row.player_id, t)
    }
  }
  return totals
}

async function fetchWeek(season: number, week: number): Promise<WeeklyRow[]> {
  const perPosition = await Promise.all(
    POSITIONS.map(async (pos) => {
      const res = await fetch(sleeperWeeklyProjectionsUrl(season, week, pos), {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(15_000),
        next: { revalidate: REVALIDATE_SECONDS },
      })
      if (!res.ok) throw new Error(`Sleeper week ${week} ${pos}: HTTP ${res.status}`)
      const body: unknown = await res.json()
      if (!Array.isArray(body)) throw new Error(`Sleeper week ${week} ${pos}: not a list`)
      return body as WeeklyRow[]
    }),
  )
  return perPosition.flat()
}

/**
 * Every player the calculator can price. In season, values are rest of season:
 * the sum of this week's through the fantasy final's weekly projections, so an
 * injured or benched player's value falls the moment his projections do.
 * Outside the season (or if Sleeper can't be reached) they fall back to the
 * full-season projections we already store, and `basis` says which it is.
 */
export async function loadTradeCalculatorData(): Promise<TradeCalculatorData> {
  const supabase = createAdminClient()
  const rows = await pageAll<PlayerRow>((from, to) =>
    supabase
      .from('players')
      .select(
        'id, full_name, search_name, position, team, headshot_url, status, sleeper_id, projected_pts_standard, projected_pts_half_ppr, projected_pts_ppr, projections_season',
        { count: 'exact' },
      )
      .in('position', POSITIONS as string[])
      .not('team', 'is', null)
      .not('projected_pts_ppr', 'is', null)
      .order('id')
      .range(from, to),
  )

  const season = Math.max(0, ...rows.map((r) => r.projections_season ?? 0))
  const pool = rows.filter((r) => r.projections_season === season)

  let ros: Map<string, BasePoints> | null = null
  const weeks = remainingFantasyWeeks(await getCurrentNflWeek())
  if (weeks.length > 0 && season > 0) {
    try {
      const fetched: WeeklyRow[][] = []
      for (const w of weeks) fetched.push(await fetchWeek(season, w))
      ros = sumWeeklyPoints(fetched)
    } catch (err) {
      // Loud in the logs, honest on the page: the basis line says "season".
      console.error('[trade-calculator] rest-of-season projections unavailable, using season projections', err)
      ros = null
    }
  }

  const players: TradePlayer[] = pool.map((r) => {
    const seasonPoints: BasePoints = {
      std: r.projected_pts_standard ?? 0,
      half: r.projected_pts_half_ppr ?? 0,
      ppr: r.projected_pts_ppr ?? 0,
    }
    return {
      id: r.id,
      full_name: r.full_name,
      search_name: r.search_name,
      position: r.position as TradePosition,
      team: r.team,
      headshot_url: r.headshot_url,
      status: r.status,
      // In season, a player Sleeper no longer projects (out for the year)
      // has no rest-of-season points — a real 0, not a missing value.
      points: ros ? (ros.get(r.sleeper_id ?? '') ?? { std: 0, half: 0, ppr: 0 }) : seasonPoints,
    }
  })

  const basis: ValueBasis = ros
    ? { kind: 'rest_of_season', season, fromWeek: weeks[0], toWeek: FANTASY_LAST_WEEK }
    : { kind: 'season', season }
  return { players, basis }
}
