/**
 * Pure helpers for `matchup-view.tsx` — M4 task L.D5.2 (spec §11.4, §16.2
 * `matchup-view`, §16.5.3 the scoring-mode variants, §16.5.4 the badge
 * lifecycle; PROGRESS D295/D296/D298/D321(4)/Q42). The `-ops` split
 * (`standings-table-ops.ts`, `schedule-view-ops.ts`): every decision the
 * view makes over the server's payloads lives here, node-testable, and the
 * component keeps only the hooks and the markup.
 *
 * NOTHING HERE COMPUTES A SCORE, A LOCK OR A COUNTDOWN. Every number is the
 * server's — `matchups.home_score` / `away_score` (the door's), a
 * `team_week_results.points` row, `league_weeks.median_score`, a box line's
 * `points` (the worker's function, run server-side) — and every state is a
 * stored status (`league_weeks.status`, `matchups.status`, `nfl_games.status`).
 * No clock is read (§23.3; the F226 posture extends to the UI: render the
 * server's instants, compute nothing).
 */
import type { BenchSourceKind, BoxBenchLine, BoxStarter, StarterPhase, TeamBoxScore } from '@/lib/leagues/api/box-score-service'
import type { MatchupRow, TeamWeekResultRow, WeekMatchups } from '@/lib/leagues/api/matchups-service'
import type { RosterPlayer } from '@/lib/leagues/api/rosters-service'
import type { ScheduleWeek } from '@/hooks/use-schedule'

import { currentWeekOf } from './lineup-editor-ops'
import { wholeProjectedTotal, type ProjectedTotal } from './my-team-ops'
import { formatScore, weekGamesStarted, weekKind, weekStatusBadge } from './schedule-view-ops'
import { formatPoints } from './standings-table-ops'

export { formatPoints }

// ---------------------------------------------------------------------------
// Copy — single-sourced (§16.5.4 "designed copy, not blank")
// ---------------------------------------------------------------------------

export const NO_MATCHUPS_COPY = 'No matchups on record for this week.'
export const LOSERS_BRACKET_LABEL = 'Losers bracket'
const POSTSEASON_LABELS: Readonly<Record<string, string>> = { playoff: 'Playoffs', consolation: LOSERS_BRACKET_LABEL, third_place: 'Third place' }
/** Which postseason bracket a game belongs to, in words — null for a
 *  regular-season game (and its second-opponent twin). */
export function postseasonLabel(roundType: string): string | null {
  return POSTSEASON_LABELS[roundType] ?? null
}
/** A playoff week before its round exists: the bracket is (re)built at the
 *  prior stage's ROLLOVER (`nfl_weeks.last_game_ends_at` — Q39 (E), 118). */
export const PLAYOFF_ROUND_PENDING_COPY = 'Playoff week — the pairings appear when the previous round rolls over.'
export const NO_LEADERBOARD_ROWS_COPY = 'No scores yet this week — the field fills in as the first scoring batch lands.'
export const NO_LINEUP_COPY = 'No lineup on record for this week.'
export const NO_STARTERS_COPY = 'Every starting slot is empty.'
export const NO_WEEK_COPY = 'No schedule yet — it is generated the moment the draft completes.'
/** What a points cell with no number shows: the dash. Chris 2026-11-06
 *  (D845): "i've never heard of this pending thing before" — the word is spec
 *  vocabulary (E61), never manager copy. The constant keeps its name; a NULL
 *  is still never shown as 0.00. */
export const PENDING_SCORE_COPY = '—'
export const WEEK_NOT_STARTED_TITLE = 'No score yet — the week has not started.'
export const PENDING_SCORE_TITLE = 'No score yet — some of this team’s stats aren’t in yet.'
export const BOX_SUM_LABEL = 'Total'
export const LEADERBOARD_TITLE = 'Week leaderboard'
export const MEDIAN_ROW_LABEL = 'vs League Median'
export const MEDIAN_PENDING_TITLE = 'The median line renders once every score of the week is in.'
export const SECOND_CHIP_LABEL = '2nd opponent'

// ---------------------------------------------------------------------------
// The week badge — §16.5.4's correction window → final (both read "Final"
// to a manager — D845)
// ---------------------------------------------------------------------------

export type WeekBadgeState = 'upcoming' | 'live' | 'pending_corrections' | 'final'

export interface WeekBadge {
  state: WeekBadgeState
  label: string
  variant: ReturnType<typeof weekStatusBadge>['variant']
  title: string
}

const WEEK_BADGE_TITLES: Record<WeekBadgeState, string> = {
  upcoming: 'The week has not started.',
  live: 'Scores update as the pipeline writes them.',
  pending_corrections: 'Final. A late official stat correction can still change it this week.',
  final: 'Finalized — only a commissioner override changes it now.',
}

/**
 * THE badge lifecycle, driven by `league_weeks.status` as the server holds
 * it (D295: `correction_window` is §16.5.4's "final (pending corrections)",
 * labelled plain "Final" for managers since D845; 116's
 * `finalize_matchups` flips the week to `final` after the window closes and
 * every game is final — the client never decides that). `upcoming` and
 * `live` are the two states before it. The LABEL and VARIANT are the
 * schedule grid's own (`weekStatusBadge`, L.D5.3 — one spelling of the
 * §16.5.4 vocabulary across the two surfaces); this adds the named state
 * the lifecycle pins assert on and the hover title.
 */
export function weekBadge(weekStatus: string): WeekBadge {
  const { label, variant } = weekStatusBadge(weekStatus)
  const state: WeekBadgeState =
    weekStatus === 'live' ? 'live' : weekStatus === 'correction_window' ? 'pending_corrections' : weekStatus === 'final' ? 'final' : 'upcoming'
  return { state, label, variant, title: WEEK_BADGE_TITLES[state] }
}

export const OVERRIDDEN_LABEL = '✸ Adjusted'
export const OVERRIDDEN_TITLE = 'Commissioner-adjusted — the stored scores and result stand as written.'

// ---------------------------------------------------------------------------
// Scores and results — the server's cells, rendered
// ---------------------------------------------------------------------------

export interface ScoreCell {
  text: string
  title: string | null
  pending: boolean
  /** Q108 (Chris 2026-11-06): the text is the team's PROJECTED total, not a
   *  score — render it in the projected-points blue (`PROJ_TEXT` /
   *  `M_PROJ_TEXT`). Absent = a real score or a dash. */
  projected?: boolean
}

/** A team score as the door wrote it: a number, or NULL — no score yet
 *  (E61 / F241(a); the R788 posture: never 0.00). The TEXT is the schedule
 *  grid's `formatScore` (a NULL is a dash, never the word "pending" — D845);
 *  this adds the hover title. With no projection to offer — callers that
 *  have one use `teamScoreCell`. */
export function scoreCell(score: number | null, matchupStatus: string): ScoreCell {
  const text = formatScore(score, matchupStatus)
  if (score !== null) return { text, title: null, pending: false }
  if (matchupStatus === 'scheduled') return { text, title: WEEK_NOT_STARTED_TITLE, pending: false }
  return { text, title: PENDING_SCORE_TITLE, pending: true }
}

export const PROJECTED_SCORE_TITLE = 'Projected — this team hasn’t scored yet this week.'
export const NO_PROJECTION_TITLE =
  'No score yet this week, and no projection to show: the lineup has no starters, or one of them has no projection on record.'

/** "Proj 98.4" — a team's projected total where its score would be. One
 *  decimal, the matchup page's `projectedTotalText` spelling, so it never
 *  reads like a two-decimal score. */
export function projectedScoreText(projected: number): string {
  return `Proj ${projected.toFixed(1)}`
}

/**
 * A team's score cell — Q108's rule (Chris 2026-11-06: "a Team with no score
 * should show the projected total for the week, and that projection should
 * keep updating as projections change"), widened by D845 (Chris 2026-11-06:
 * "i've never heard of this pending thing before") to every week whose games
 * have started. A stored score always wins. A team with no score in a
 * started week (`weekGamesStarted` — live, the correction window or final)
 * shows its projected total for the week (`wholeProjectedTotal`'s number —
 * the caller passes null when it can't be stated truthfully, and the cell is
 * then the dash, never "Proj 0.0"). A week that has not started is the dash.
 * Never the word "pending". Display only: the projection never feeds a
 * result, the median, the win chance, the standings or a sort.
 */
export function teamScoreCell(score: number | null, matchupStatus: string, weekStatus: string | null | undefined, projected: number | null | undefined): ScoreCell {
  if (score !== null) return scoreCell(score, matchupStatus)
  if (!weekGamesStarted(weekStatus, matchupStatus)) return { text: '—', title: WEEK_NOT_STARTED_TITLE, pending: false }
  if (projected === null || projected === undefined) return { text: '—', title: NO_PROJECTION_TITLE, pending: false }
  return { text: projectedScoreText(projected), title: PROJECTED_SCORE_TITLE, pending: false, projected: true }
}

/**
 * The teams of one week's read that have no score yet — the only teams a
 * projection is read for (R1807: a fully scored week reads nothing). A side
 * of a matchup row with a NULL score (the filter `scheduleProjectionWeeks`
 * uses), plus a seated team on no row with no results row (a `total_points`
 * week's leaderboard absence — `leaderboardPendingCell`).
 */
export function unscoredTeamIds(doc: Pick<WeekMatchups, 'teams' | 'matchups' | 'results'> | null | undefined): string[] {
  if (!doc) return []
  const ids = new Set<string>()
  const onRow = new Set<string>()
  for (const m of doc.matchups) {
    onRow.add(m.home_team_id)
    if (m.home_score === null) ids.add(m.home_team_id)
    if (m.away_team_id) {
      onRow.add(m.away_team_id)
      if (m.away_score === null) ids.add(m.away_team_id)
    }
  }
  const resulted = new Set(doc.results.map((r) => r.team_id))
  for (const t of doc.teams) if (t.status !== 'retired' && !onRow.has(t.id) && !resulted.has(t.id)) ids.add(t.id)
  return [...ids].sort()
}

/** A `total_points` leaderboard row with no results row yet: the same cell
 *  as any unscored team (`teamScoreCell` — its projected total once the
 *  week's games have started, else the dash). Shown as text only; the row
 *  stays unranked at the bottom. */
export function leaderboardPendingCell(weekStatus: string | null | undefined, projected: number | null | undefined): ScoreCell {
  return teamScoreCell(null, 'live', weekStatus, projected)
}

export type ResultVariant = 'green' | 'pink' | 'stroke'

export interface ResultChip {
  text: string
  variant: ResultVariant
  title: string
  decided: boolean
}

/** A stored `result` (E38's derivation, 116/117) as a chip. `null` is "not
 *  decided" — a live week, or a pending score — never inferred from the
 *  scores on the client. */
export function resultChip(result: string | null | undefined): ResultChip {
  switch (result) {
    case 'win':
      return { text: 'W', variant: 'green', title: 'Win', decided: true }
    case 'loss':
      return { text: 'L', variant: 'pink', title: 'Loss', decided: true }
    case 'tie':
      return { text: 'T', variant: 'stroke', title: 'Tie — the two-decimal scores are equal.', decided: true }
    case 'bye':
      return { text: 'Bye', variant: 'stroke', title: 'Bye week — no opponent', decided: true }
    default:
      return { text: '—', variant: 'stroke', title: 'Not decided — the result is written at finalization.', decided: false }
  }
}

// ---------------------------------------------------------------------------
// The box lines — the worker's three starter states (D321(4)), rendered
// ---------------------------------------------------------------------------

export type StarterCellTone = 'scored' | 'pending' | 'zero_by_name' | 'yet_to_play' | 'bye' | 'empty' | 'unknown'

export interface StarterCell {
  text: string
  title: string | null
  tone: StarterCellTone
}

/** A starter (or bench player) with a stat still to come in — E61's
 *  pending keys, said in plain words (D845); the cell is the dash. */
export const STATS_NOT_IN_TITLE = 'Some of his stats aren’t in yet.'
/** The box total while a starter's stats are still to come in (D845). */
export const TEAM_STATS_NOT_IN_TITLE = 'Some of this team’s stats aren’t in yet.'
export const ZERO_BY_NAME_TITLE = 'No stat line on record for this game — scored 0 by name.'
export const PLAYING_NO_LINE_TITLE = 'Playing — no stat line yet; counts as 0 until one lands.'
export const YET_TO_PLAY_TITLE = 'Yet to play — counts as 0 until a stat line lands.'
export const BYE_TITLE = 'Bye week — no game on record for this team; scores 0.'
export const EMPTY_SEAT_TITLE = 'Empty slot.'
export const UNKNOWN_PLAYER_TITLE = 'Player not found — not scored.'

/**
 * One starter's points cell. PENDING (E61) renders as the dash with a plain
 * title (D845 — never the word "pending"), NEVER a number — a starter with
 * an undelivered applicable key holds his team at NULL. NO STAT LINE is the worker's "0 by name"
 * (Q42): in a game that is DONE the cell shows the 0.00 the worker scored
 * with the reason in its title; before or during his game the cell shows a
 * dash with the same reason (the number is 0 either way — the dash is a
 * presentation of "nothing landed yet", not a different score). A bye is
 * §11.2's own reading and scores 0.
 */
export function starterCell(starter: Pick<BoxStarter, 'points' | 'pending' | 'reason' | 'phase'>): StarterCell {
  if (starter.reason === 'empty') return { text: '—', title: EMPTY_SEAT_TITLE, tone: 'empty' }
  if (starter.reason === 'unknown_player') return { text: '—', title: UNKNOWN_PLAYER_TITLE, tone: 'unknown' }
  if (starter.pending.length > 0) {
    return { text: PENDING_SCORE_COPY, title: STATS_NOT_IN_TITLE, tone: 'pending' }
  }
  if (starter.reason === 'no_stat_row') {
    if (starter.phase === 'bye') return { text: formatPoints(0), title: BYE_TITLE, tone: 'bye' }
    if (starter.phase === 'done') return { text: formatPoints(0), title: ZERO_BY_NAME_TITLE, tone: 'zero_by_name' }
    if (starter.phase === 'now_playing') return { text: '—', title: PLAYING_NO_LINE_TITLE, tone: 'yet_to_play' }
    return { text: '—', title: YET_TO_PLAY_TITLE, tone: 'yet_to_play' }
  }
  return { text: formatPoints(starter.points), title: null, tone: 'scored' }
}

/** The box's own sum, or the dash: the worker's `computeTeamWeek` NULL (a
 *  starter's stats still to come in — E61; D845's plain title). */
export function boxSumCell(box: Pick<TeamBoxScore, 'points'>): ScoreCell {
  if (box.points !== null) return { text: formatPoints(box.points), title: null, pending: false }
  return { text: PENDING_SCORE_COPY, title: TEAM_STATS_NOT_IN_TITLE, pending: true }
}

/** Live Mode's three groups (§11.4) — in this order; a bye is its own
 *  fourth so it never masquerades as "up next". */
export const PHASE_ORDER: readonly StarterPhase[] = ['now_playing', 'done', 'up_next', 'bye']
export const PHASE_LABELS: Record<StarterPhase, string> = {
  now_playing: 'Now playing',
  done: 'Done',
  up_next: 'Up next',
  bye: 'Bye',
}

export interface PhaseGroup {
  phase: StarterPhase
  label: string
  starters: BoxStarter[]
}

/** Starters grouped by phase in `PHASE_ORDER`, empty groups omitted; within
 *  a group the lineup's own slot order is kept. */
export function groupByPhase(starters: readonly BoxStarter[]): PhaseGroup[] {
  return PHASE_ORDER.map((phase) => ({
    phase,
    label: PHASE_LABELS[phase],
    starters: starters.filter((s) => s.phase === phase),
  })).filter((g) => g.starters.length > 0)
}

const LINE_LABELS: ReadonlyArray<[keyof NonNullable<BoxStarter['line']>, (n: number) => string]> = [
  ['pass_yards', (n) => `${n} pass yds`],
  ['pass_tds', (n) => `${n} pass TD`],
  ['interceptions', (n) => `${n} INT`],
  ['rush_yards', (n) => `${n} rush yds`],
  ['rush_tds', (n) => `${n} rush TD`],
  ['receptions', (n) => `${n} rec`],
  ['receiving_yards', (n) => `${n} rec yds`],
  ['receiving_tds', (n) => `${n} rec TD`],
  ['fumbles_lost', (n) => `${n} fum lost`],
  ['fg_made', (n) => `${n} FG`],
  ['def_sacks', (n) => `${n} sack${n === 1 ? '' : 's'}`],
  ['def_interceptions', (n) => `${n} INT`],
  ['def_tds', (n) => `${n} TD`],
  ['def_points_allowed', (n) => `${n} PA`],
]

/** The stored line as one glanceable string — non-zero headline stats
 *  only; an empty string for no line. */
export function lineSummary(line: BoxStarter['line']): string {
  if (!line) return ''
  const parts: string[] = []
  for (const [key, render] of LINE_LABELS) {
    const value = line[key]
    if (typeof value === 'number' && value !== 0) parts.push(render(value))
  }
  return parts.join(' · ')
}

/** A game's own state line for a Now Playing row — the provider's stored
 *  `quarter` / `game_clock` / score, never a clock. */
export function gameStateLine(game: BoxStarter['game']): string | null {
  if (!game) return null
  if (game.status === 'live') {
    const clock = [game.quarter !== null ? `Q${game.quarter}` : null, game.game_clock].filter(Boolean).join(' ')
    const score = game.home_score !== null && game.away_score !== null ? `${game.away_team} ${game.away_score} – ${game.home_team} ${game.home_score}` : `${game.away_team} @ ${game.home_team}`
    return clock ? `${score} · ${clock}` : score
  }
  if (game.status === 'final') {
    return game.home_score !== null && game.away_score !== null
      ? `Final · ${game.away_team} ${game.away_score} – ${game.home_team} ${game.home_score}`
      : `Final · ${game.away_team} @ ${game.home_team}`
  }
  return `${game.away_team} @ ${game.home_team}`
}

// ---------------------------------------------------------------------------
// The week — which matchup, which rows, which variant
// ---------------------------------------------------------------------------

/** `?week=` as the page received it: an integer 1–18 or nothing. */
export function weekFromParam(raw: string | string[] | undefined): number | null {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (value === undefined || value === '') return null
  const n = Number(value)
  return Number.isInteger(n) && n >= 1 && n <= 18 ? n : null
}

/**
 * The week a page shows. A matchup id names its own week through the
 * ladder (`useSchedule` carries every pairing); else the `?week=` param;
 * else the ladder's current week (`currentWeekOf` — D316(2): the greatest
 * started week, or the first) — the F248(b) product choice, the same one
 * the team page makes. `null` while the ladder is unknown and nothing else
 * names a week.
 */
export function resolveWeek(input: {
  matchupId: string | null
  weekParam: number | null
  weeks: readonly Pick<ScheduleWeek, 'week' | 'status'>[] | undefined
  matchups: readonly Pick<MatchupRow, 'id' | 'week'>[] | undefined
}): number | null {
  if (input.matchupId && input.matchups) {
    const row = input.matchups.find((m) => m.id === input.matchupId)
    if (row) return row.week
  }
  if (input.weekParam !== null) return input.weekParam
  if (!input.weeks) return null
  return currentWeekOf(input.weeks)
}

export function weekNav(weeks: readonly Pick<ScheduleWeek, 'week'>[], week: number): { prev: number | null; next: number | null } {
  const sorted = [...new Set(weeks.map((w) => w.week))].sort((a, b) => a - b)
  const prev = sorted.filter((w) => w < week).pop() ?? null
  const next = sorted.find((w) => w > week) ?? null
  return { prev, next }
}

/** The week's primary rows (`regular` / `playoff`) and its `secondary`
 *  rows (the second-opponent games 110 materialised — §11.7), in the
 *  service's order. */
export function splitRows(matchups: readonly MatchupRow[]): { primary: MatchupRow[]; secondary: MatchupRow[] } {
  return {
    primary: matchups.filter((m) => m.round_type !== 'secondary'),
    secondary: matchups.filter((m) => m.round_type === 'secondary'),
  }
}

/** Which primary row a page opens on: the one named in the URL when it is
 *  of this week; else the viewer's own; else the first. `null` for a week
 *  with no primary rows. */
export function selectedMatchup(primary: readonly MatchupRow[], matchupId: string | null, myTeamId: string | null): MatchupRow | null {
  if (primary.length === 0) return null
  if (matchupId) {
    const named = primary.find((m) => m.id === matchupId)
    if (named) return named
  }
  if (myTeamId) {
    const mine = primary.find((m) => m.home_team_id === myTeamId || m.away_team_id === myTeamId)
    if (mine) return mine
  }
  return primary[0]
}

export function teamName(doc: Pick<WeekMatchups, 'teams'>, teamId: string | null): string {
  if (!teamId) return 'Bye'
  return doc.teams.find((t) => t.id === teamId)?.name ?? teamId
}

export function teamResult(doc: Pick<WeekMatchups, 'results'>, teamId: string): TeamWeekResultRow | null {
  return doc.results.find((r) => r.team_id === teamId) ?? null
}

/** The H2H result chip for one side of a primary row: the stored `result`
 *  read from the row's perspective (`home` / `away` / `tie` / `bye`), or
 *  the finalized `h2h_result` when the results row exists. */
export function sideResult(row: Pick<MatchupRow, 'result' | 'home_team_id' | 'away_team_id'>, teamId: string, results: readonly TeamWeekResultRow[]): string | null {
  const final = results.find((r) => r.team_id === teamId)
  if (final?.h2h_result) return final.h2h_result
  if (row.result === null) return null
  if (row.away_team_id === null) return 'bye'
  if (row.result === 'tie') return 'tie'
  if (row.result === 'home') return row.home_team_id === teamId ? 'win' : 'loss'
  if (row.result === 'away') return row.away_team_id === teamId ? 'win' : 'loss'
  return row.result
}

// ---------------------------------------------------------------------------
// §16.5.3 variants
// ---------------------------------------------------------------------------

export interface MedianRow {
  /** `league_weeks.median_score` — the rounded store of the exact median
   *  116 compared; NULL until finalization writes it ("once all scores are
   *  in", §16.5.3). */
  median: number | null
  /** The team's `median_result` from its results row, or null. */
  result: string | null
}

/** The `median_game` second row for one team, or null when the setting is
 *  off. Its OWN W/L chip (§16.5.3), from the stored `median_result` — never
 *  compared on the client. */
export function medianRow(doc: Pick<WeekMatchups, 'league_week' | 'results'>, teamId: string, medianGame: boolean): MedianRow | null {
  if (!medianGame) return null
  return { median: doc.league_week.median_score, result: teamResult(doc, teamId)?.median_result ?? null }
}

export interface SecondChip {
  opponent_team_id: string | null
  /** The `secondary` row's live scores for the pair, when one exists. */
  score: number | null
  opponent_score: number | null
  result: string | null
}

/** The `second_opponent` second chip for one team (§16.5.3 — "two result
 *  chips per week, both feeding the record"): the finalized `second_result`
 *  when the results row exists, else the live `secondary` row's scores with
 *  no result yet. Null when the setting is off. */
export function secondChip(doc: Pick<WeekMatchups, 'matchups' | 'results'>, teamId: string, secondOpponent: boolean): SecondChip | null {
  if (!secondOpponent) return null
  const final = teamResult(doc, teamId)
  const row = doc.matchups.find((m) => m.round_type === 'secondary' && (m.home_team_id === teamId || m.away_team_id === teamId)) ?? null
  const home = row?.home_team_id === teamId
  return {
    opponent_team_id: final?.second_opponent_team_id ?? (row ? (home ? row.away_team_id : row.home_team_id) : null),
    score: row ? (home ? row.home_score : row.away_score) : null,
    opponent_score: row ? (home ? row.away_score : row.home_score) : null,
    result: final?.second_result ?? (row ? sideResult(row, teamId, []) : null),
  }
}

export interface LeaderboardRow {
  rank: number | null
  team_id: string
  name: string
  /** `team_week_results.points` — the worker's provisional row (F241(b):
   *  one per seated team at its first batch) or the final one. */
  points: number | null
  is_final: boolean
}

/**
 * The `total_points` weekly leaderboard (§16.5.3 — "matchup routes render a
 * weekly scores leaderboard instead"): every seated (non-retired) team,
 * ranked by its stored `points` descending; a team with NO results row is
 * PENDING at the bottom, unranked — the worker's absence is not a score
 * (R788 / F241(b): never zero-filled). Ties share a rank (1, 1, 3).
 */
export function leaderboardRows(doc: Pick<WeekMatchups, 'teams' | 'results'>): LeaderboardRow[] {
  const seated = doc.teams.filter((t) => t.status !== 'retired')
  const scored: LeaderboardRow[] = []
  const pending: LeaderboardRow[] = []
  for (const team of seated) {
    const row = teamResult(doc, team.id)
    if (row) scored.push({ rank: null, team_id: team.id, name: team.name, points: Number(row.points), is_final: row.is_final })
    else pending.push({ rank: null, team_id: team.id, name: team.name, points: null, is_final: false })
  }
  scored.sort((a, b) => (b.points ?? 0) - (a.points ?? 0) || a.name.localeCompare(b.name))
  let rank = 0
  scored.forEach((row, i) => {
    if (i === 0 || row.points !== scored[i - 1].points) rank = i + 1
    row.rank = rank
  })
  return [...scored, ...pending]
}

/** The empty-state copy for an h2h week with no primary rows, BY REASON: a
 *  playoff week before its round exists (Q39 (E) — `weekKind` is the
 *  schedule grid's own regular/playoff reading, §7.3.1), else "none on
 *  record". */
export function emptyWeekCopy(week: number, weeks: readonly Pick<ScheduleWeek, 'week'>[], regularSeasonWeeks: number): string {
  if (weeks.length > 0) {
    const firstWeek = Math.min(...weeks.map((w) => w.week))
    if (weekKind(week, firstWeek, regularSeasonWeeks) === 'playoff') return PLAYOFF_ROUND_PENDING_COPY
  }
  return NO_MATCHUPS_COPY
}

// ---------------------------------------------------------------------------
// The bench — League UX batch 5 (Chris 2026-10-03)
// ---------------------------------------------------------------------------

export const BENCH_LABEL = 'Bench'
export const BENCH_NOT_COUNTED_COPY = 'Bench points don’t count toward the total.'
/** A box read that predates F567 (no `bench_source`) computes a past week's
 *  bench from the CURRENT roster, so that week says which roster it shows. */
export const BENCH_TODAY_COPY = 'This is the team’s bench today — a player moved since this week isn’t listed.'
/** F567: a scored week with no bench stored with its lineup — said, never
 *  filled in from today's roster. */
export const BENCH_NOT_RECORDED_COPY = 'Bench not recorded for this week.'
export const EMPTY_BENCH_COPY = 'Nobody on the bench.'

export interface BenchRow {
  player_id: string
  player: { id: string; full_name: string; position: string; nfl_team: string | null; headshot_url?: string | null } | null
  /** On an IR spot rather than the bench proper. */
  ir: boolean
  cell: StarterCell
}

const BENCH_POSITION_ORDER = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF', 'DST']

/** The box's bench lines joined to the rosters read for names (IR last,
 *  then position order, then name — the way ESPN / Yahoo list a bench).
 *  Each cell reads exactly like a starter's (`starterCell`); none is ever
 *  summed into anything. */
export function benchRows(
  bench: readonly BoxBenchLine[] | undefined,
  roster: readonly Pick<RosterPlayer, 'player_id' | 'full_name' | 'position' | 'nfl_team' | 'slot_key'>[] | undefined,
): BenchRow[] {
  const byId = new Map((roster ?? []).map((p) => [p.player_id, p]))
  const rows = (bench ?? []).map((line): BenchRow => {
    const p = byId.get(line.player_id)
    // F567: a stored past-week bench names its own players (one dropped
    // since is not on today's roster) and says who sat on IR that week.
    const own = line.player
    return {
      player_id: line.player_id,
      player: p
        ? { id: p.player_id, full_name: p.full_name, position: p.position, nfl_team: p.nfl_team }
        : own
          ? { id: line.player_id, full_name: own.full_name, position: own.position, nfl_team: own.nfl_team, headshot_url: own.headshot_url }
          : null,
      ir: line.ir ?? Boolean(p?.slot_key?.startsWith('ir')),
      cell: starterCell(line),
    }
  })
  const rank = (pos: string | undefined) => {
    const i = BENCH_POSITION_ORDER.indexOf(pos ?? '')
    return i === -1 ? BENCH_POSITION_ORDER.length : i
  }
  return rows.sort(
    (a, b) =>
      Number(a.ir) - Number(b.ir) ||
      rank(a.player?.position) - rank(b.player?.position) ||
      (a.player?.full_name ?? a.player_id).localeCompare(b.player?.full_name ?? b.player_id),
  )
}

/** The bench's note (F567). Each side is `{ source, team }` from its box
 *  read. A side whose bench was not recorded is named; when none was, one
 *  line says so. A stored bench needs no note. A read without
 *  `bench_source` (pre-F567) keeps the today's-roster note on a past week. */
export function benchNote(
  weekStatus: string,
  sides: ReadonlyArray<{ source: BenchSourceKind | undefined; team: string }> = [],
): string | null {
  const missing = sides.filter((s) => s.source === 'not_recorded')
  if (missing.length > 0) {
    return missing.length === sides.length ? BENCH_NOT_RECORDED_COPY : `${missing.map((s) => s.team).join(' and ')}’s bench wasn’t recorded for this week.`
  }
  if (weekStatus === 'upcoming' || weekStatus === 'live') return null
  return sides.length > 0 && sides.every((s) => s.source === 'stored') ? null : BENCH_TODAY_COPY
}

/** F567: every side's bench is unrecorded — the note says so, so the empty
 *  bench is not also "Nobody on the bench". */
export function benchUnrecorded(sides: ReadonlyArray<{ source: BenchSourceKind | undefined }>): boolean {
  return sides.length > 0 && sides.every((s) => s.source === 'not_recorded')
}

// ---------------------------------------------------------------------------
// The head-to-head board (the Matchup page built to the prototype — D484)
// ---------------------------------------------------------------------------

/** One row of the slot-aligned board: the slot's label in the middle, each
 *  side's starter in that slot (null = no such seat on that side, or no
 *  lineup on record). */
export interface SlotPair {
  key: string
  label: string
  home: BoxStarter | null
  away: BoxStarter | null
}

/** Pairs the two boxes' starters by SLOT KEY (`qb:0`, `flex:1` — the
 *  §12.13 instance key), never by lineup index (R1493): a scored week's box
 *  lists the league's slot order and then any stored slot the settings no
 *  longer name, and the two sides' stale extras can differ. Rows follow the
 *  union of both lists in order — the settings slots first (each box lists
 *  them in the same order), then each side's stale keys as first seen — so
 *  a slot only one side has leaves the other side's cell blank rather than
 *  borrowing a neighbour's label. A side with no lineup leaves its cells
 *  blank rather than inventing seats. */
export function pairSlots(home: readonly BoxStarter[] | null | undefined, away: readonly BoxStarter[] | null | undefined): SlotPair[] {
  const h = new Map((home ?? []).map((s) => [s.slot, s]))
  const a = new Map((away ?? []).map((s) => [s.slot, s]))
  const order: string[] = []
  for (const k of [...h.keys(), ...a.keys()]) if (!order.includes(k)) order.push(k)
  return order.map((key) => {
    const hs = h.get(key) ?? null
    const as = a.get(key) ?? null
    return { key, label: (hs ?? (as as BoxStarter)).label, home: hs, away: as }
  })
}

/** The two benches side by side, row i of each (each already in bench order). */
export function pairBench<T>(home: readonly T[], away: readonly T[]): Array<{ home: T | null; away: T | null }> {
  return Array.from({ length: Math.max(home.length, away.length) }, (_, i) => ({ home: home[i] ?? null, away: away[i] ?? null }))
}

/** "vs MIA" / "@ MIA" from the stored game row — null without a game. */
export function opponentLabel(nflTeam: string | null, game: BoxStarter['game']): string | null {
  if (!game || !nflTeam) return null
  if (game.home_team === nflTeam) return `vs ${game.away_team}`
  if (game.away_team === nflTeam) return `@ ${game.home_team}`
  return null
}

/** A starter's projection from `league_player_values` — null (render
 *  nothing) when none is stored. Never a zero by default. */
export function projectionText(value: number | null | undefined): string | null {
  return value === null || value === undefined ? null : `Proj ${value.toFixed(1)}`
}

/** Filled starters whose game has not kicked off — the box pipeline's
 *  `up_next` phase, which is read from each game's stored status. A bye is
 *  not "yet to play". */
export function yetToPlayCount(starters: readonly Pick<BoxStarter, 'player' | 'phase'>[]): number {
  return starters.filter((s) => s.player !== null && s.phase === 'up_next').length
}

export function yetToPlayCopy(n: number): string {
  return `${n} yet to play`
}

/** A side's projected total — only when it has filled starters and EVERY one
 *  has a stored projection (a partial sum would understate the side; an
 *  empty lineup has nothing to project, never "Proj 0.0"; `wholeProjectedTotal`). */
export function projectedTotalText(total: ProjectedTotal | null, filled: number): string | null {
  const whole = wholeProjectedTotal(total, filled)
  return whole === null ? null : `Proj ${whole.toFixed(1)}`
}

/** The bench row's middle label: IR only when every player on the row is on
 *  an IR spot, else BN. */
export function benchSlotLabel(pair: { home: { ir: boolean } | null; away: { ir: boolean } | null }): string {
  const rows = [pair.home, pair.away].filter((r): r is { ir: boolean } => r !== null)
  return rows.length > 0 && rows.every((r) => r.ir) ? 'IR' : 'BN'
}

// ---------------------------------------------------------------------------
// Win chance — F566 (Chris 2026-10-17: "a simple win probability from both
// teams' remaining projections — plain, transparent, no invented models")
// ---------------------------------------------------------------------------

export const WIN_CHANCE_LABEL = 'Win chance'
/** Says exactly how the number is worked out (the meter's note). */
export const WIN_CHANCE_HOW =
  'Projected final = points so far + projections of starters yet to play. 50% when level; 100% once a lead is bigger than all the points still to come.'

export interface WinChanceSide {
  /** The box's worker total so far; null = pending. */
  points: number | null
  starters: readonly Pick<BoxStarter, 'player' | 'phase'>[]
}

export interface WinChance {
  /** Whole percent, the two sides adding to 100. */
  home: number
  away: number
  homeFinal: number
  awayFinal: number
}

/**
 * The plain rule (F566). Per side: projected final = points so far + the
 * stored projections of its starters still `up_next`. With R = both sides'
 * projected points still to come, home's chance = 0.5 + (home final − away
 * final) / 2R, held between 0 and 1. Before kickoff that is each side's share
 * of the two projected totals; as games finish R shrinks and a lead counts
 * for more. Null — no meter, never a guess — when the week is not upcoming /
 * live, either side has no filled lineup, a side's total is pending once its
 * games have started, a starter still to play has no stored projection, or
 * nothing is left to play (the stored result decides then).
 */
export function winChance(
  weekStatus: string,
  home: WinChanceSide | null,
  away: WinChanceSide | null,
  projOf: (playerId: string) => number | null | undefined,
): WinChance | null {
  if (weekStatus !== 'upcoming' && weekStatus !== 'live') return null
  if (!home || !away) return null
  const side = (s: WinChanceSide): { now: number; left: number } | null => {
    const filled = s.starters.filter((x) => x.player !== null)
    if (filled.length === 0) return null
    const started = filled.some((x) => x.phase !== 'up_next')
    if (s.points === null && started) return null
    let left = 0
    for (const x of filled) {
      if (x.phase !== 'up_next') continue
      const p = projOf(x.player!.id)
      if (p === null || p === undefined) return null
      left += p
    }
    return { now: s.points ?? 0, left }
  }
  const h = side(home)
  const a = side(away)
  if (!h || !a) return null
  const remaining = h.left + a.left
  if (remaining <= 0) return null
  const homeFinal = h.now + h.left
  const awayFinal = a.now + a.left
  const p = Math.min(1, Math.max(0, 0.5 + (homeFinal - awayFinal) / (2 * remaining)))
  // R1570: a rounded 0% / 100% is shown only when it is certain (p exactly
  // 0 or 1); otherwise the display stays within 1–99%.
  const homePct = p === 0 || p === 1 ? p * 100 : Math.min(99, Math.max(1, Math.round(p * 100)))
  const r2 = (n: number) => Math.round(n * 100) / 100
  return { home: homePct, away: 100 - homePct, homeFinal: r2(homeFinal), awayFinal: r2(awayFinal) }
}
