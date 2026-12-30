import { ASSUMED_TOTAL_GAMES } from '@/lib/stats/seasons'

/**
 * The season projection, the one copy of the rule:
 *
 *   points so far + points per game × games he has left.
 *
 * A game he already missed is gone, so it is never added back, and a player on
 * a long-term injury list has none left. Every projected season number comes
 * from here (`season-projection-rule.test.ts` pins that).
 *
 * Pure, and safe in the browser: the schedule is read by `season-schedule.ts`.
 * Points come back unrounded; each caller rounds as it always has.
 */

export interface SeasonSchedule {
  /** A game of this season is final. */
  started: boolean
  /** Each team with a game on the schedule, and its weeks that aren't final. */
  unfinishedWeeks: ReadonlyMap<string, ReadonlySet<number>>
}

/**
 * `players.status` values that end his projection. "Out" is left off on
 * purpose: it is a one-week tag in our feed, which has no out-for-season flag.
 * When he comes off the list his status changes and the projection resumes.
 * The feed's roster status spells PUP and NFI out, and is what we store when
 * it sends no injury tag.
 */
const LONG_TERM_INJURY: ReadonlySet<string> = new Set([
  'ir',
  'injured reserve',
  'injured',
  'pup',
  'physically unable to perform',
  'nfi',
  'non football injury',
])

export function onLongTermInjuryList(status: string | null | undefined): boolean {
  return LONG_TERM_INJURY.has((status ?? '').trim().toLowerCase())
}

export interface GamesLeftInput {
  /** His team now, whoever he played for earlier. */
  team: string | null | undefined
  status: string | null | undefined
  /** The weeks he has a counted game for: scored, and not mock. */
  playedWeeks: readonly number[]
}

/** How many games he has left. Null: the season is on and his team isn't on
 *  the schedule, so nobody knows. */
export function gamesLeft({ team, status, playedWeeks }: GamesLeftInput, schedule: SeasonSchedule): number | null {
  const noSchedule = schedule.unfinishedWeeks.size === 0
  // Before the first final the stored number is a full-season forecast that
  // already allows for injuries, so status and team don't touch it.
  const preseason = !schedule.started && !(noSchedule && playedWeeks.length > 0)
  if (preseason) return Math.max(0, ASSUMED_TOTAL_GAMES - playedWeeks.length)
  if (!team || onLongTermInjuryList(status)) return 0
  const unfinished = schedule.unfinishedWeeks.get(team)
  if (!unfinished) return null
  // A game in progress is already in his points once he has a line for it.
  return [...unfinished].filter((week) => !playedWeeks.includes(week)).length
}

/** A total so far, carried on at the same pace for the games left. */
function paced(total: number, games: number, left: number): number {
  return total + (total / games) * left
}

/** The part of a full-season number that is still to come. */
function shareLeft(fullSeason: number, left: number): number {
  return fullSeason * (left / ASSUMED_TOTAL_GAMES)
}

/**
 * Projected season points, unrounded. His own pace once he has a game; before
 * that, the stored preseason projection. Null (a dash) with neither, or when
 * the games left aren't known. Last season's points never stand in for a
 * projection: "projected = last year's actual" was a real bug.
 */
export function projectedSeasonPoints({
  points,
  games,
  stored,
  left,
}: {
  points: number
  games: number
  stored: number | null | undefined
  left: number | null | undefined
}): number | null {
  if (left === null || left === undefined) return null
  if (games > 0) return paced(points, games, left)
  return typeof stored === 'number' && Number.isFinite(stored) ? shareLeft(stored, left) : null
}

/**
 * The projected stat line, by the same rule: his totals paced over the games
 * left, or before his first game the full-season line cut to them. Whole
 * numbers, except that a full-season line with every game still to come is
 * returned exactly as stored. Empty when the games left aren't known.
 */
export function projectedSeasonLine({
  totals,
  games,
  fullSeason,
  left,
}: {
  /** Both are stat columns to numbers. */
  totals: object
  games: number
  fullSeason: object
  left: number | null
}): Record<string, number | null> {
  if (left === null) return {}
  if (games === 0 && left === ASSUMED_TOTAL_GAMES) return { ...fullSeason }
  const out: Record<string, number | null> = {}
  const line = (games > 0 ? totals : fullSeason) as Readonly<Record<string, number | null | undefined>>
  for (const [stat, value] of Object.entries(line)) {
    if (games > 0) out[stat] = Math.round(paced(Number(value ?? 0), games, left))
    // A stat the forecast leaves out stays left out, never a 0.
    else out[stat] = value === null || value === undefined ? null : Math.round(shareLeft(Number(value), left))
  }
  return out
}
