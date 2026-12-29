/**
 * The player page's core-stats row (D486(10), Chris 2026-10-04: "the row of
 * core stats in the header: Total fantasy points, avg weekly pts, Projected
 * this week, Positional Rank, overall rank, strength of schedule, BYE Week").
 *
 * Pure: the ranking rule, the per-game average, the basis label and the
 * seven tiles. A value with no real source is "—", never 0.
 */
import { roundHalfUp } from '@/lib/leagues/scoring/calculator'

export const MISSING = '—'

/**
 * Standard competition ranking ("1224"): a player's rank is 1 + the number
 * of players with STRICTLY more points, so ties share a rank and the next
 * rank skips. Players with no points (no games) are unranked — absent from
 * the map. This is how ESPN/Yahoo rank season points.
 */
export function competitionRanks(points: ReadonlyMap<string, number | null>): Map<string, number> {
  const scored = [...points.entries()].filter((e): e is [string, number] => e[1] !== null)
  const sorted = scored.map(([, p]) => p).sort((a, b) => b - a)
  const out = new Map<string, number>()
  for (const [id, p] of scored) {
    // First index holding a value <= p is the count strictly above it.
    let lo = 0
    let hi = sorted.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (sorted[mid] > p) lo = mid + 1
      else hi = mid
    }
    out.set(id, lo + 1)
  }
  return out
}

/**
 * R1506 — what counts as a game. The stats sync stores a row for any line
 * carrying a mapped box key, and a feed line can carry delivered zeros for
 * a player who never took the field; `player_stats` has no appearance
 * column. So a week is a game only when its line has a NONZERO stat (and is
 * not his bye). And the average divides by COMPLETED weeks only — the
 * still-live current week (and any row still flagged live) counts toward
 * the total but not the average ("avg of completed weeks").
 */
export interface GameWeek {
  week: number
  /** Any nonzero stat on the line. */
  appeared: boolean
  /** The row is still live (its game open), or the week is not yet complete. */
  live: boolean
}

/** Completed games: appeared, not live, not his bye. */
export function completedGames(weeks: readonly GameWeek[], byeWeek: number | null): GameWeek[] {
  return weeks.filter((w) => w.appeared && !w.live && w.week !== byeWeek)
}

/** Completed-weeks points ÷ completed games. Null when he has none. */
export function avgPerGame(total: number | null, games: number): number | null {
  if (total === null || games <= 0) return null
  return roundHalfUp(total / games)
}

// ---------------------------------------------------------------------------
// Scoring choice (Chris 2026-10-04: "we want this to be a dropdown menu so
// the user can decide, by default i would do ESPN standard")
// ---------------------------------------------------------------------------

/** Every preset the core-stats read scores: ESPN Standard, Half PPR, Full
 *  PPR and 0.25 PPR (0.25 a catch — the phone profile's scoring chip offers
 *  PPR / Half / 0.25 / Standard, gap list §3 #18 after rulings #19/#30). */
export const SCORING_SYSTEM_KEYS = ['espn_standard', 'half_ppr', 'ppr', 'quarter_ppr'] as const
export type ScoringSystemKey = (typeof SCORING_SYSTEM_KEYS)[number]

/** The desktop dropdown's presets (D486(11)) — 0.25 PPR is phone-only. */
export const SCORING_SYSTEMS: ReadonlyArray<{ key: ScoringSystemKey; label: string }> = [
  { key: 'espn_standard', label: 'ESPN Standard' },
  { key: 'half_ppr', label: 'Half PPR' },
  { key: 'ppr', label: 'Full PPR' },
]
const SYSTEM_LABELS: Record<ScoringSystemKey, string> = {
  espn_standard: 'ESPN Standard',
  half_ppr: 'Half PPR',
  ppr: 'Full PPR',
  quarter_ppr: '0.25 PPR',
}
export const DEFAULT_SCORING_SYSTEM: ScoringSystemKey = 'espn_standard'
export const SCORING_CHOICE_STORAGE_KEY = 'fs.player-core-stats.scoring'

export function isScoringSystemKey(v: string): v is ScoringSystemKey {
  return (SCORING_SYSTEM_KEYS as readonly string[]).includes(v)
}

export function systemLabel(key: ScoringSystemKey): string {
  return SYSTEM_LABELS[key]
}

/** A dropdown value: a preset system key, or `league:<id>`. */
export type ScoringChoice = { kind: 'system'; system: ScoringSystemKey } | { kind: 'league'; leagueId: string }

export function choiceValue(c: ScoringChoice): string {
  return c.kind === 'system' ? c.system : `league:${c.leagueId}`
}

export function parseChoice(v: string | null | undefined): ScoringChoice | null {
  if (!v) return null
  if (isScoringSystemKey(v)) return { kind: 'system', system: v }
  if (v.startsWith('league:') && v.length > 7) return { kind: 'league', leagueId: v.slice(7) }
  return null
}

export interface ScoringOption {
  value: string
  label: string
}

/** The leagues a scoring picker can offer: a league's scoring is frozen at
 *  draft start (spec §7.3.3), so before it (setup / scheduled) the league
 *  has no scoring to read and the core-stats read refuses it. Feed this to
 *  both the options and `resolveChoice`, so a remembered pre-draft league
 *  falls back to the default too. */
export function scoredLeagues<T extends { status: string }>(leagues: readonly T[]): T[] {
  return leagues.filter((l) => l.status !== 'setup' && l.status !== 'scheduled')
}

/** The three presets, then one option per league the viewer is in. */
export function scoringOptions(leagues: readonly { id: string; name: string }[]): ScoringOption[] {
  return [
    ...SCORING_SYSTEMS.map((s) => ({ value: s.key, label: s.label })),
    ...leagues.map((l) => ({ value: `league:${l.id}`, label: l.name })),
  ]
}

/**
 * The selected choice. An explicit user pick this session wins; else
 * `?league=` (when the viewer can read it); else the stored choice when it
 * is still valid (a league they have left is not); else ESPN Standard.
 * `leagues` null = not loaded yet — a stored league choice is held until
 * the list proves it valid or gone. `systems` = the presets this picker
 * offers (default the desktop dropdown's three): a remembered preset it
 * doesn't offer is not a valid choice there.
 */
export function resolveChoice(args: {
  picked: string | null
  leagueParam: string | null
  stored: string | null
  leagues: readonly { id: string }[] | null
  systems?: readonly ScoringSystemKey[]
}): ScoringChoice {
  const systems = args.systems ?? SCORING_SYSTEMS.map((s) => s.key)
  const valid = (c: ScoringChoice | null): c is ScoringChoice =>
    c !== null &&
    (c.kind === 'system' ? systems.includes(c.system) : args.leagues !== null && args.leagues.some((l) => l.id === c.leagueId))
  const picked = parseChoice(args.picked)
  if (picked && (picked.kind === 'system' ? systems.includes(picked.system) : args.leagues === null || valid(picked))) return picked
  if (args.leagueParam) return { kind: 'league', leagueId: args.leagueParam }
  const stored = parseChoice(args.stored)
  if (valid(stored)) return stored
  return { kind: 'system', system: DEFAULT_SCORING_SYSTEM }
}

/** The route's query string for a choice — the query key moves with it. */
export function coreStatsQuery(c: ScoringChoice): string {
  return c.kind === 'league' ? `?league=${encodeURIComponent(c.leagueId)}` : `?scoring=${c.system}`
}

/** The query key the browser reads under, for a server that seeds the cache. */
export function playerCoreStatsKey(playerId: string, c: ScoringChoice) {
  return ['player-core-stats', playerId, choiceValue(c)] as const
}

/** `sign_in`: nobody was signed in, so weekly projections were not asked for.
 *  A null projection then means "not shown", not "he has none". */
export type ProjectionsAccess = 'on' | 'sign_in'

/** A signed-in viewer still holding the copy read before they signed in. */
export function heldFromBeforeSignIn(signedIn: boolean, access: ProjectionsAccess | undefined): boolean {
  return signedIn && access === 'sign_in'
}

export type ScoringBasis = { kind: 'league'; league_name: string } | { kind: 'system'; system: ScoringSystemKey }

export function basisLabel(basis: ScoringBasis): string {
  return basis.kind === 'league' ? `${basis.league_name} scoring` : `${systemLabel(basis.system)} scoring`
}

export interface CoreStatsPayload {
  basis: ScoringBasis
  season: number
  week: number | null
  total_points: number | null
  games: number
  avg_points: number | null
  projected_points: number | null
  projections: ProjectionsAccess
  pos_rank: number | null
  overall_rank: number | null
  /** D486(12) season table: per week, his points under the same scoring
   *  (completed games only) and the stored weekly projection scored under
   *  it (only where `player_weekly_projections` has a line). Weeks with
   *  neither are absent. */
  weekly: WeeklyCell[]
  /** D486(14) Key stats: box totals over his COMPLETED games (the same
   *  games the average divides by) and the season usage row, if any. */
  box: { games: number; totals: BoxTotals; extra?: ExtraStats }
  usage: { snap_pct: number | null; target_share: number | null } | null
}

/** The stored `player_stats` box columns the Key stats panel reads. */
export const BOX_KEYS = [
  'pass_attempts',
  'pass_completions',
  'pass_yards',
  'pass_tds',
  'interceptions',
  'rush_attempts',
  'rush_yards',
  'rush_tds',
  'targets',
  'receptions',
  'receiving_yards',
  'receiving_tds',
  'fg_made',
  'fg_attempted',
  'fg_made_40_plus',
  'fg_made_50_plus',
  'xp_made',
  'xp_attempted',
  'def_sacks',
  'def_interceptions',
  'def_fumble_recoveries',
  'def_tds',
  'def_points_allowed',
  'def_yards_allowed',
] as const
export type BoxKey = (typeof BOX_KEYS)[number]
export type BoxTotals = Partial<Record<BoxKey, number>>

/** Sum the box columns over the given lines. A column no line carries is
 *  absent (never 0); a stored 0 is a real 0. */
export function sumBox(lines: ReadonlyArray<Partial<Record<BoxKey, unknown>>>): BoxTotals {
  const out: BoxTotals = {}
  for (const line of lines) {
    for (const k of BOX_KEYS) {
      const v = line[k]
      if (typeof v === 'number' && Number.isFinite(v)) out[k] = (out[k] ?? 0) + v
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// F578 (D539 / D540): the usage stats and the 40 time
// ---------------------------------------------------------------------------

/** The F578 usage keys summed over a season (`player_stats.advanced`). */
export const USAGE_SUM_KEYS = ['off_snaps', 'pass_rz_att', 'rush_rz_att', 'rec_rz_tgt'] as const
export type UsageSumKey = (typeof USAGE_SUM_KEYS)[number]

/** Season usage totals, the longest field goal, and the Combine 40 time.
 *  An absent field is NOT KNOWN — the tile is omitted, never a 0. */
export type ExtraStats = Partial<Record<UsageSumKey | 'fg_long' | 'forty_time', number>>

const advancedOf = (line: { advanced?: unknown }): Record<string, unknown> =>
  line.advanced && typeof line.advanced === 'object' ? (line.advanced as Record<string, unknown>) : {}
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

/**
 * The usage totals over his completed lines, honestly:
 *  - snaps and the red-zone counts are reported only when EVERY line carries
 *    `off_snaps` — the marker that the line came through the usage-aware
 *    sync. Sleeper omits a zero, so on such a line an absent red-zone key is
 *    a real 0; a line without the marker (stored before the sync carried
 *    these, or a game with no offensive snap) makes the season total
 *    unknown, so it is omitted rather than undercounted.
 *  - FG long is the longest `fg_long` over his lines, reported only when
 *    every line with a made field goal carries one (measured: every Sleeper
 *    kicker line with a make does — fixture note).
 */
export function sumUsage(lines: ReadonlyArray<{ advanced?: unknown; fg_made?: unknown }>): ExtraStats {
  const out: ExtraStats = {}
  if (lines.length === 0) return out
  if (lines.every((l) => num(advancedOf(l).off_snaps) !== undefined)) {
    for (const k of USAGE_SUM_KEYS) out[k] = lines.reduce((s, l) => s + (num(advancedOf(l)[k]) ?? 0), 0)
  }
  const made = lines.filter((l) => (num(l.fg_made) ?? 0) > 0)
  if (made.length > 0 && made.every((l) => num(advancedOf(l).fg_long) !== undefined)) {
    out.fg_long = Math.max(...made.map((l) => num(advancedOf(l).fg_long)!))
  }
  return out
}

export interface WeeklyCell {
  week: number
  points: number | null
  proj: number | null
}

/** The weeks whose points the table shows: completed games (appeared, not
 *  live, not his bye), ascending. */
export function pointsWeeks(weeks: readonly GameWeek[], byeWeek: number | null): number[] {
  return completedGames(weeks, byeWeek)
    .map((w) => w.week)
    .sort((a, b) => a - b)
}

/** Merge points and projections into one ascending list. */
export function weeklyCells(
  points: ReadonlyMap<number, number>,
  projections: ReadonlyMap<number, number>,
): WeeklyCell[] {
  const weeks = [...new Set([...points.keys(), ...projections.keys()])].sort((a, b) => a - b)
  return weeks.map((week) => ({ week, points: points.get(week) ?? null, proj: projections.get(week) ?? null }))
}

export interface CoreTile {
  key: string
  label: string
  value: string
}

/** "RB3". */
export function posRankText(position: string, rank: number): string {
  return `${position === 'DST' ? 'DEF' : position}${rank}`
}

function pts(n: number | null): string {
  return n === null ? MISSING : n.toFixed(1)
}

/** The key-numbers strip (D486(12), the waiver read): Pos rank · Overall ·
 *  Avg / week · Total pts · Proj this wk. SOS moved to "Draft & value" and the bye to the identity line —
 *  each fact once. `stats` is null while loading/failed (every tile "—"). */
export function coreTiles(stats: CoreStatsPayload | null, player: { position: string }): CoreTile[] {
  return [
    { key: 'pos-rank', label: 'Pos rank', value: stats?.pos_rank != null ? posRankText(player.position, stats.pos_rank) : MISSING },
    { key: 'overall-rank', label: 'Overall', value: stats?.overall_rank != null ? `#${stats.overall_rank}` : MISSING },
    { key: 'avg', label: 'Avg / week', value: pts(stats?.avg_points ?? null) },
    { key: 'total', label: 'Total pts', value: pts(stats?.total_points ?? null) },
    { key: 'proj', label: 'Proj this wk', value: pts(stats?.projected_points ?? null) },
  ]
}

/** The decision line (D486(13)): Pos rank · Avg / week · Proj this wk. */
export function decisionTiles(stats: CoreStatsPayload | null, player: { position: string }): CoreTile[] {
  const all = coreTiles(stats, player)
  return ['pos-rank', 'avg', 'proj'].map((k) => all.find((t) => t.key === k)!)
}

/** Total pts + Overall — one tap away, in Draft & value (D486(13)). */
export function valueTiles(stats: CoreStatsPayload | null): CoreTile[] {
  const all = coreTiles(stats, { position: '' })
  return ['total', 'overall-rank'].map((k) => all.find((t) => t.key === k)!)
}
