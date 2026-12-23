/**
 * Trade calculator values (docs/specs/spec-trade-calculator.md).
 *
 * A player's value is his projected points for the chosen PPR setting minus
 * the projected points of the best player likely still on waivers at his
 * position — "points over a waiver pickup". Below-waiver players are worth 0:
 * nobody gives anything up for a player they could pick up for free.
 *
 * Pure functions only, shared by the server page and the client calculator
 * so switching settings re-prices instantly in the browser.
 */

export const PPR_OPTIONS = [
  { value: 0, label: 'No PPR' },
  { value: 0.25, label: '.25 PPR' },
  { value: 0.5, label: 'Half PPR' },
  { value: 1, label: 'Full PPR' },
] as const

export type PprSetting = (typeof PPR_OPTIONS)[number]['value']

export const TEAM_COUNT_OPTIONS = [8, 10, 12, 14, 16] as const

export type TeamCount = (typeof TEAM_COUNT_OPTIONS)[number]

export const DEFAULT_SETTINGS = { ppr: 0.5 as PprSetting, teams: 12 as TeamCount }

export const MAX_TEAMS_IN_TRADE = 4

export type TradePosition = 'QB' | 'RB' | 'WR' | 'TE' | 'K' | 'DEF'

/** Projected points under the three presets we store. */
export interface BasePoints {
  std: number
  half: number
  ppr: number
}

export interface TradePlayer {
  id: string
  full_name: string
  search_name: string | null
  position: TradePosition
  team: string | null
  headshot_url: string | null
  status: string | null
  points: BasePoints
}

/**
 * The adjustable parts of the formula, kept in one place so they can be tuned
 * from feedback without touching the math (build-for-flexibility).
 *
 * `starPremium` bends values so one star is worth more than two players whose
 * points add up to the same total (managers pay extra to consolidate). 1 = off,
 * i.e. pure points over waiver. Trade data, once we have it, is the better
 * source for this, so it ships off.
 */
export const VALUE_KNOBS = {
  starPremium: 1,
}

/**
 * Points for a PPR setting. Our three stored presets differ only by
 * catches × 0.5, so .25 PPR is exactly the midpoint of no-PPR and half.
 */
export function pointsFor(points: BasePoints, ppr: PprSetting): number {
  switch (ppr) {
    case 0:
      return points.std
    case 0.25:
      return (points.std + points.half) / 2
    case 0.5:
      return points.half
    case 1:
      return points.ppr
  }
}

/**
 * The 1-indexed rank, per position, of the first player who doesn't start in
 * a league of `teams` teams with the standard 1 QB / 2 RB / 2 WR / 1 TE /
 * 1 FLEX / K / DEF lineup. The FLEX splits half-and-half across RB and WR
 * (the same convention as `src/lib/scoring/vorp.ts`, whose 12-team default
 * this reproduces: QB13, RB31, WR31, TE13).
 */
export function replacementRanks(teams: number): Record<TradePosition, number> {
  const flexEach = teams / 2
  return {
    QB: teams + 1,
    RB: Math.round(teams * 2 + flexEach) + 1,
    WR: Math.round(teams * 2 + flexEach) + 1,
    TE: teams + 1,
    K: teams + 1,
    DEF: teams + 1,
  }
}

export interface PlayerValue {
  points: number
  /** Projected points minus the waiver-level player at his position. */
  overWaiver: number
  /** What the calculator adds up: overWaiver floored at 0, star premium applied. */
  value: number
}

/** Every player's value under one set of league settings. */
export function computeValues(
  players: readonly TradePlayer[],
  settings: { ppr: PprSetting; teams: number },
  knobs: typeof VALUE_KNOBS = VALUE_KNOBS,
): Map<string, PlayerValue> {
  const ranks = replacementRanks(settings.teams)
  const byPosition = new Map<TradePosition, number[]>()
  for (const p of players) {
    const list = byPosition.get(p.position) ?? []
    list.push(pointsFor(p.points, settings.ppr))
    byPosition.set(p.position, list)
  }

  const waiverPoints = new Map<TradePosition, number>()
  byPosition.forEach((list, pos) => {
    list.sort((a, b) => b - a)
    // A pool shallower than the replacement rank means everyone starts:
    // waiver level is then 0 points, never the last starter.
    waiverPoints.set(pos, list[ranks[pos] - 1] ?? 0)
  })

  const values = new Map<string, PlayerValue>()
  for (const p of players) {
    const points = pointsFor(p.points, settings.ppr)
    const overWaiver = points - (waiverPoints.get(p.position) ?? 0)
    const value = overWaiver > 0 ? overWaiver ** knobs.starPremium : 0
    values.set(p.id, { points, overWaiver, value })
  }
  return values
}

/** One player moving in a trade. `from` and `to` are team indexes. */
export interface TradeAsset {
  playerId: string
  from: number
  to: number
}

export interface TeamResult {
  gave: number
  got: number
  /** got − gave: positive means this team comes out ahead. */
  net: number
}

/**
 * Each team's result. A multi-team deal can look fair overall and still be
 * lopsided for one team, so there is deliberately no single verdict.
 */
export function evaluateTrade(
  teamCount: number,
  assets: readonly TradeAsset[],
  values: ReadonlyMap<string, PlayerValue>,
): TeamResult[] {
  const results = Array.from({ length: teamCount }, () => ({ gave: 0, got: 0, net: 0 }))
  for (const a of assets) {
    const v = values.get(a.playerId)?.value ?? 0
    if (results[a.from]) results[a.from].gave += v
    if (results[a.to]) results[a.to].got += v
  }
  for (const r of results) r.net = r.got - r.gave
  return results
}

/** A team's result reads as even when the difference is under this share
 *  of the bigger side. Relative, so a late-season trade (a few weeks left,
 *  small numbers) and a preseason one (a whole season) read the same way. */
export const EVEN_TRADE_SHARE = 0.05

export function isEven(r: TeamResult): boolean {
  return Math.abs(r.net) < Math.max(1, EVEN_TRADE_SHARE * Math.max(r.gave, r.got))
}
