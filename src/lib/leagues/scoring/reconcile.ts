/**
 * reconcile — §23.2's reconciliation job (task L.D2.3; spec §23.2 "recompute
 * every league-week team score from raw `player_stats` and assert it
 * matches stored `matchups`/`team_week_results` (excluding overridden
 * cells). Drift ⇒ alert, never silent fix" / §23.4 / §24.1 "reconciliation
 * drift: 0 cells — page on any" / §22.2 / §7.3.3; PROGRESS D322;
 * discharges F238's assertion half, F263(a), and D294's
 * nightly pool-mirror check; F257(c) is NOT here — see the banner's last
 * paragraph).
 *
 * THIS MODULE WRITES NOTHING. Every finding is returned on the report (and
 * the route / CLI print it); a "fix" is a human's act through the audited
 * commissioner paths (M6) or the rebuild RPC (117) — never this job's.
 *
 * ONE IMPLEMENTATION (D33/D57): the recompute is the worker's own exported
 * pipeline — `computeTeamWeek(snapshot, team, starters, stats)` over the
 * WEEK's `team_lineups.slot_map` (F262(d): the franchise whose book the
 * week is), `deliveredLine` → `deriveTierIndicators` → `scorePlayerWeek`,
 * per-player `roundHalfUp` before the team sum (§7.3.3 verbatim). Never a
 * second dot product. Because it recomputes FROM LINEUPS, a correction on a
 * player dropped out of the league after his game (no roster row — the
 * worker's map cannot reach him, F263(a)) IS caught here.
 *
 * WHAT IT CHECKS, and how each finding is classified (severity in brackets;
 * `alert` is §24.1's page — the CLI exits 1 on any):
 *
 *   CALENDAR (season-wide; F228 / F238 / Q37's shape):
 *   * `no_game_rows` [alert] — an `nfl_weeks` row whose `starts_at` is at or
 *     before now + `CALENDAR_LOOKAHEAD_MS` (7 days) has ZERO `nfl_games`
 *     rows: every player in every league locks from the week datum until
 *     rows exist (F228 — the dated go-live gate, alerted a week ahead).
 *   * `all_final_unstamped` [alert] — every in-week game is `final` (116's
 *     rule: a `postponed` game has LEFT the week only when its kickoff is
 *     at or past the next week's `starts_at`) and `last_game_ends_at` is
 *     NULL: the release event was never observed (F238 — the sync-live
 *     poll is the only writer; the operator escape is a service-role
 *     stamp, said in the finding).
 *   * `game_not_final_late` [warn → ALERT past the window, R878] — a game
 *     kicked off more than `GAME_LATE_MS` (8 h) ago and is still
 *     `scheduled`/`live`: the provider never flipped it (Q37's cancelled
 *     game; an outage). A warn while the week's `correction_window_ends_at`
 *     is ahead (a Monday-morning provider lag is not an incident); an ALERT
 *     once the week is past it, because that is the one calendar state that
 *     stalls a league for good: `weekBounds` never stamps
 *     `last_game_ends_at` (it needs EVERY in-week game final), 116 only
 *     NAMES a `live` week past its window, 115 keeps every kicked-off
 *     player locked — and the sync-live plan stays HOT on it (three polls
 *     a minute, ~2 MB of nflverse CSV each) for the rest of the season. The
 *     operator escape is Q37's `nfl_games` edit, said in the finding.
 *   * `team_stats_missing` [alert] — an in-week `final` game, and one of its
 *     NFL teams has NO player stat line at all that week (its own D/ST line
 *     does not count). Somebody on a team that played has stats, so the feed
 *     missed the team and everyone on it is scoring 0 (Chris 2026-12-29;
 *     PROGRESS D857). One finding per team, never one per player. A line's
 *     team is `player_stats.team` (194), else the player's current team.
 *     Repeats nightly until the stats are loaded.
 *
 *   SCORES (per league in `in_season | playoffs`, per `league_weeks` row in
 *   `live | correction_window | final`; h2h cells are `matchups`
 *   home/away scores per pairing incl. `secondary`/playoff rows,
 *   `total_points` cells are `team_week_results.points`):
 *   * `excluded_overridden` — an `is_overridden` matchup row is never
 *     compared (§22.2/§23.2); counted on the report.
 *   * `drift` [alert] — stored ≠ recomputed (two-decimal equality) with no
 *     benign explanation below. Names league, week, team, stored,
 *     recomputed, and the per-starter breakdown.
 *   * `post_window_correction` [warn, the delta NAMED — R876] — the league
 *     week is `final`, stored ≠ recomputed, and a starter's
 *     `player_stats.updated_at` is AFTER the week's
 *     `correction_window_ends_at`: §23.4/D295(b) — a post-window delta
 *     lands in `player_stats` and changes NO league cell by law; it is the
 *     commissioner's flagged event (M6's L.E2 detection), not drift. THIS
 *     ARM IS NOT EXACT and is the one classification that can hide a real
 *     drift: the pre-correction line is gone (no history exists until L.E2's
 *     `stat_correction_events`), and `diffStats`'s `metaOnly` rewrite bumps
 *     `updated_at` with no scoring delta — so from the first post-window
 *     mover a final-week cell is checked no further, for the rest of the
 *     season (PROGRESS F268). Hence a WARN with `stored X ≠ recomputed Y,
 *     Δ Z` in the message — visible every night, never exit-1, never info.
 *     **A LOCKED WEEK WITH STORED PER-PLAYER POINTS IS CHECKED EXACTLY
 *     (M5 L.D3.11, migration 158; PROGRESS F405 — Chris 2026-09-28 "okay lets
 *     stay in line with standard platforms"; F268's post-window part folds
 *     in here).** A `final` week's cell whose team has rows in
 *     `league_week_player_points` is compared with THOSE, not with today's
 *     stats: stored score ≠ Σ stored rows ⇒ `drift` [alert] (exact — the rows
 *     were stored with the score, so nothing benign explains a difference);
 *     equal ⇒ clean, and where today's stats score a starter differently
 *     (a correction after the week locked) the cell earns
 *     `post_window_correction` [INFO] naming each player's stored and
 *     current points — research moved, the locked week did not, by law. No
 *     nightly warn, and the cell stays drift-checked for the rest of the
 *     season. A team-week the 158 backfill could not recover (its stats
 *     moved after it was scored — rows marked `backfill_unrecoverable`) is
 *     `backfill_unrecoverable` [info], named once per night with both sums.
 *     A final week with NO stored rows (scored before 158, not yet
 *     backfilled) keeps the arm above, unchanged. On a database without
 *     the table (pre-158) one `player_points_store_missing` [info] says so
 *     and every check is today's.
 *   * `in_flight` [info] — a starter of the cell still has a `score_fanout`
 *     row for (season, week): the worker has not drained it; the mismatch
 *     is expected. The queue's AGE is not a cell property (R881): a row
 *     older than `STALE_QUEUE_MS` (1 h) is `stuck_queue` [alert] emitted
 *     ONCE per queue row (season, week, player_id) beside the calendar
 *     findings — the worker is not draining — whether or not any cell
 *     disagrees.
 *   * `pending_vs_stored` — recomputed PENDING (E61: an applicable rules
 *     key undelivered) while a number is stored: [alert] on h2h (the door
 *     writes NULL for pending); [warn] on `total_points` (F263(c): the door
 *     keeps a provisional row's last value — the known hole, named).
 *   * `twr_mirror_drift` [alert] — a `final` h2h week whose
 *     `team_week_results.points` ≠ the matchup score for the same team
 *     (117's results are derived from `matchups`; `rebuild_team_week_results`
 *     is the operator's tool, not this job's).
 *   * `no_lineup_row` [warn] — a team on a non-`upcoming` week with no
 *     `team_lineups` row: D293's auto-carry did not materialize; the cell
 *     cannot be recomputed and is said, never assumed 0.
 *   * `lineup_unreadable` [alert] — a `slot_map` that is not an object.
 *   * `snapshot_unscorable` [alert] — a started week's stored rules
 *     (`league_weeks.scoring_rules_snapshot`, 144 / F397) are missing or do
 *     not resolve/score, so the week is not recomputed (D292's quarantine,
 *     seen from here); or the league's own snapshot — the rules the NEXT
 *     week to open takes — does not.
 *   * NOT CHECKED, on purpose: a starter with no `player_stats` row. He
 *     didn't play (hurt, scratched, benched) and his score is 0 — a score,
 *     not a fault, so nothing is reported or logged about him (Chris
 *     2026-12-29; PROGRESS D856).
 *
 *   POOL MIRROR (per league; D294 "asserted, not trusted"):
 *   * `pool_mirror_broken` [alert] — a `league_player_pool` row in state
 *     `rostered` with no `league_rosters` row (113 refuses adds on exactly
 *     this), or a `league_rosters` row whose pool row is in a non-`rostered`
 *     state (a rostered player shown as available / locked-as-FA). A roster
 *     row with NO pool row is legal (lazy rows, §12.19) and not a finding.
 *
 * NOT HERE — F257(c) (a bracket blocked longer than one correction window):
 * the `bracket_blocked` verdict is produced only by 118's
 * `playoff_bracket_sync_internal`, a WRITER; a read-only job cannot observe
 * it without invoking the writer. Routed on the ledger (F265): the hourly
 * job persists the verdict to `system_flags` when it next changes.
 *
 * `complete` leagues are out of scope on purpose (§23.2 says in-season;
 * every week of a complete league is `final` and its post-window deltas
 * would be one `post_window_correction` per night forever).
 *
 * Time only via `time` (the D3 fence; the `now` every calendar and queue
 * age comparison uses). Every read pages past the PostgREST cap or is
 * bounded by a league; nothing here trusts a result set at the cap.
 */

import type { Json } from '@/types/database'

import { pageAll, type PageResponse } from '@/lib/supabase/page-all'
import { isMissingSchemaObject } from '@/lib/supabase/postgrest-errors'

import type { TimeProvider } from '../time/time-provider'
import { roundHalfUp } from './calculator'
import { readHeldGames, withoutHeldLines } from './held-games'
import { readStoredPlayerPointsForSeason, type StoredPlayerPoints, storedTeamPoints } from './player-points-store'
import type { ScoringRulesDoc } from './rules-doc'
import {
  assertSnapshotScorable,
  computeTeamWeek,
  irKeysOf,
  normalizePosition,
  type ScoreWorkerClient,
  STAT_LINE_COLUMNS,
  type StarterRef,
  startersOf,
  type StatLineRow,
  type TeamWeekScore,
  weekScoringRules,
} from './score-week-worker'

// ── Constants ──────────────────────────────────────────────────────────────

/** `no_game_rows` looks this far ahead: F228's gate is BEFORE the week starts. */
export const CALENDAR_LOOKAHEAD_MS = 7 * 24 * 60 * 60_000
/** A game this long past kickoff and still not final is named (Q37's shape). */
export const GAME_LATE_MS = 8 * 60 * 60_000
/** A queue row older than this is not "in flight" — the worker is not draining. */
export const STALE_QUEUE_MS = 60 * 60_000
/** 216 (F863): finalize runs hourly, so a week an hour past its window is normal; two is a held week. */
export const WEEK_HELD_GRACE_MS = 2 * 60 * 60_000

// ── The report ─────────────────────────────────────────────────────────────

export type FindingKind =
  | 'no_game_rows'
  | 'all_final_unstamped'
  | 'game_not_final_late'
  | 'team_stats_missing'
  | 'drift'
  | 'post_window_correction'
  | 'in_flight'
  | 'stuck_queue'
  | 'pending_vs_stored'
  | 'twr_mirror_drift'
  | 'no_lineup_row'
  | 'lineup_unreadable'
  | 'snapshot_unscorable'
  | 'pool_mirror_broken'
  | 'backfill_unrecoverable'
  | 'player_points_store_missing'
  | 'blank_owed'
  | 'week_held'

export type Severity = 'alert' | 'warn' | 'info'

export interface Finding {
  kind: FindingKind
  severity: Severity
  season: number
  week?: number
  league_id?: string
  team_id?: string
  player_id?: string
  stored?: number | null
  recomputed?: number | null
  /** One line an operator can act on. */
  message: string
  detail?: Json
}

export interface ReconcileReport {
  ran_at: string
  season: number
  /** Leagues in scope (in_season | playoffs of the season, not deleted). */
  leagues: number
  /** League-weeks compared (live | correction_window | final). */
  league_weeks: number
  /** Cells compared (a team's stored score on one week). */
  cells: number
  excluded_overridden: number
  findings: Finding[]
  counts: Partial<Record<FindingKind, number>>
  alerts: number
  warns: number
  infos: number
  /** Why nothing was compared — never an empty success by default. */
  reason: 'no_leagues_in_scope' | 'no_league_weeks_started' | null
}

// ── Pure helpers (unit-tested in reconcile.test.ts) ────────────────────────

const SEVERITY: Record<FindingKind, Severity> = {
  no_game_rows: 'alert',
  all_final_unstamped: 'alert',
  game_not_final_late: 'warn', // ALERT once the week is past its correction window (R878) — calendarFindings
  team_stats_missing: 'alert', // D857: a whole team, never one player
  drift: 'alert',
  post_window_correction: 'warn', // R876: not exact — the delta is named, the cell is unchecked thereafter (F268)
  in_flight: 'info',
  stuck_queue: 'alert',
  pending_vs_stored: 'alert', // h2h; total_points downgrades to warn (F263(c))
  twr_mirror_drift: 'alert',
  no_lineup_row: 'warn',
  lineup_unreadable: 'alert',
  snapshot_unscorable: 'alert',
  blank_owed: 'warn', // 216 (F863): a blank with points behind it; the close pass or the next update writes it
  week_held: 'alert', // 216 (F863): past its window and not final
  pool_mirror_broken: 'alert',
  backfill_unrecoverable: 'info', // 158: a known, recorded state — named, never re-alerted
  player_points_store_missing: 'info', // 158 not pushed yet: today's checks run
}

/**
 * A LOCKED (final) week's cell whose team has STORED per-player points (158 /
 * F405): the exact check. The rows were stored WITH the score, so stored ≠ Σ
 * rows is drift, full stop; a starter whose points under today's stats
 * differ from his stored points is a correction that landed after the week
 * locked — research moved, the league cell did not (§23.4) — named as INFO.
 * Returns the findings for the cell (empty = clean).
 */
/** One recorded stat correction behind a moved line (167's `stat_correction_events`). */
export interface CorrectionEventLite {
  stat_key: string
  old_value: number | null
  new_value: number | null
  detected_at: string
  /** 167: the NFL week's state when the fix was seen. */
  week_state: 'open' | 'final'
}

/**
 * R1344: the events behind a LOCKED week's moved line are only those seen
 * after the week locked — recorded with the NFL week `final`, or seen after
 * THIS league finalized the week (another league may still have held it
 * open). An in-window event is already in the stored points (the door
 * re-scored it) and is never cited as the reason a locked line moved.
 */
export function postLockEvents(events: readonly CorrectionEventLite[], finalizedAt: string | null | undefined): CorrectionEventLite[] {
  const lockedAt = finalizedAt ? Date.parse(finalizedAt) : null
  return events.filter((e) => e.week_state === 'final' || (lockedAt !== null && Date.parse(e.detected_at) >= lockedAt))
}

/**
 * The events that moved a locked week's starter (M6 L.E2.2 — F268's last
 * half, D453): each recorded correction by key, old → new and when it was
 * seen; none recorded ⇒ said so (a move before detection existed — 167 —
 * or the operator's own re-ingest); the event table absent ⇒ said so.
 * `events` undefined = the table is absent (pre-167).
 */
export function correctionEventsWords(events: readonly CorrectionEventLite[] | undefined, available: boolean): string {
  if (!available) return 'the stat-correction record is unavailable (the database predates migration 167)'
  if (!events || events.length === 0) return 'no stat correction was recorded for him (the line moved before corrections were recorded — migration 167 — or by the operator’s re-ingest)'
  return `the stat correction${events.length === 1 ? '' : 's'} behind it: ${events
    .map((e) => `${e.stat_key} ${e.old_value ?? 'none'} → ${e.new_value ?? 'none'} (seen ${e.detected_at})`)
    .join(', ')}`
}

export function classifyLockedCell(
  stored: number | null,
  rows: readonly StoredPlayerPoints[],
  computed: TeamWeekScore | null,
  /** M6 L.E2.2 (F268): this week's recorded corrections by player — omitted by callers that have none to name. */
  events?: { byPlayer: ReadonlyMap<string, readonly CorrectionEventLite[]>; available: boolean },
): Array<{ kind: FindingKind; severity: Severity; explanation: string }> {
  const sum = storedTeamPoints(rows)
  if (rows.some((r) => r.source === 'backfill_unrecoverable')) {
    return [
      {
        kind: 'backfill_unrecoverable',
        severity: SEVERITY.backfill_unrecoverable,
        explanation: `stored ${stored}; the stored per-player points add up to ${sum} — this final week's stats moved after it was scored and the line it was scored on no longer exists, so the 158 backfill stored the corrected recompute, marked as such (F405 / F268); the final score and result stand`,
      },
    ]
  }
  if (!sameScore(stored, sum)) {
    return [
      {
        kind: 'drift',
        severity: SEVERITY.drift,
        explanation: `stored ${stored} ≠ Σ of the stored per-player points ${sum} on a locked week — the rows were stored WITH the score (158 / F405), so nothing benign explains this`,
      },
    ]
  }
  if (computed === null) return []
  const bySlotPlayer = new Map(computed.starters.map((s) => [s.player_id, s]))
  const moved: string[] = []
  for (const r of rows) {
    const now = bySlotPlayer.get(r.player_id)
    if (now === undefined) {
      moved.push(`${r.player_id} (${r.slot}) stored ${r.points}, no longer in the week's lineup`)
      continue
    }
    if (!sameScore(now.points, r.points) || now.pending.length !== r.pending.length) {
      moved.push(
        `${r.player_id} (${r.slot}) stored ${r.points}, today's stats ${now.pending.length > 0 ? 'pending' : now.points}` +
          (events ? ` — ${correctionEventsWords(events.byPlayer.get(r.player_id), events.available)}` : ''),
      )
    }
  }
  if (moved.length === 0) return []
  return [
    {
      kind: 'post_window_correction',
      severity: 'info',
      explanation: `the week is final and locked at ${stored} (= its stored per-player points); since then ${moved.join('; ')} — a correction after the week locked updates the players' stats (research), never the week's score or result (§23.4 / F405; exact, so the cell stays drift-checked)`,
    },
  ]
}

/** Two stored-precision scores are equal when they agree to the cent (both are two-decimal values by law). */
export function sameScore(a: number | null, b: number | null): boolean {
  if (a === null || b === null) return a === b
  return Math.abs(roundHalfUp(a) - roundHalfUp(b)) < 0.005
}

export interface CellContext {
  mode: 'h2h' | 'total_points'
  weekStatus: string
  /** ISO — the week's `nfl_weeks.correction_window_ends_at` (null when the calendar lacks it). */
  windowEndsAt: string | null
  /** ISO per starter — `player_stats.updated_at` for the starters that have a line. */
  starterUpdatedAt: ReadonlyMap<string, string>
  /** ISO per starter — `score_fanout.enqueued_at` for starters still queued. */
  starterQueuedAt: ReadonlyMap<string, string>
}

/**
 * Classify ONE cell: stored vs recomputed under the context. Returns null
 * when the cell agrees. The order is the law's: a benign explanation
 * (in flight; a post-window delta on a final week) is looked for BEFORE
 * drift is declared. A STUCK queue is not a cell's property — see
 * `queueFindings` (R881): the age alert is emitted once per queue row.
 */
export function classifyCell(stored: number | null, computed: TeamWeekScore, ctx: CellContext): { kind: FindingKind; severity: Severity; explanation: string } | null {
  const recomputed = computed.points
  const starters = computed.starters.map((s) => s.player_id)

  // A queued delta for any starter: the worker has not scored it yet.
  const queued = starters.filter((pid) => ctx.starterQueuedAt.has(pid))
  if (queued.length > 0) {
    if (!sameScore(stored, recomputed)) {
      return { kind: 'in_flight', severity: SEVERITY.in_flight, explanation: `deltas for ${queued.join(', ')} still queued — the worker has not drained them (a row older than ${STALE_QUEUE_MS / 60_000} min is alerted once as stuck_queue)` }
    }
    return null
  }

  // 216 (F273 / F863): a blank on an open week is "not scored yet", never drift.
  // With no points behind it (nobody has played, or a starter with no line) it
  // is simply the truth until the close pass writes the real 0; with points
  // behind it an update was lost, and the close pass or the next update owes it.
  if (stored === null && ctx.weekStatus !== 'final') {
    if (recomputed === null || recomputed === 0) return null
    return {
      kind: 'blank_owed',
      severity: SEVERITY.blank_owed,
      explanation: `the score is blank but its starters' lines come to ${recomputed}, with nothing queued for them — the close pass, or the team's next update, writes it; the week can't close until then`,
    }
  }

  if (sameScore(stored, recomputed)) return null

  if (recomputed === null) {
    const severity: Severity = ctx.mode === 'total_points' ? 'warn' : SEVERITY.pending_vs_stored
    const pending = computed.pending.map((p) => `${p.player_id}: ${p.keys.join('/')}`).join('; ')
    return {
      kind: 'pending_vs_stored',
      severity,
      explanation: `recomputed PENDING (E61 — ${pending}) while ${stored} is stored${ctx.mode === 'total_points' ? ' (F263(c): the door keeps a provisional row’s last value)' : ''}`,
    }
  }

  if (ctx.weekStatus === 'final' && ctx.windowEndsAt !== null) {
    const windowMs = new Date(ctx.windowEndsAt).getTime()
    const late = starters.filter((pid) => {
      const at = ctx.starterUpdatedAt.get(pid)
      return at !== undefined && new Date(at).getTime() > windowMs
    })
    if (late.length > 0) {
      const delta = stored === null ? 'n/a' : roundHalfUp(recomputed - stored).toFixed(2)
      return {
        kind: 'post_window_correction',
        severity: SEVERITY.post_window_correction,
        explanation: `the week is final and ${late.join(', ')} moved after the correction window closed (${new Date(ctx.windowEndsAt).toISOString()}): stored ${stored} ≠ recomputed ${recomputed}, Δ ${delta} — not auto-applied by law (§23.4/D295(b)); the commissioner's flagged event (M6 L.E2). NOT EXACT (R876/F268): the pre-correction line is gone and a metadata-only rewrite reads the same, so this cell is drift-checked no further until L.E2's stat_correction_events`,
      }
    }
  }

  return { kind: 'drift', severity: SEVERITY.drift, explanation: `stored ${stored} ≠ recomputed ${recomputed} from raw player_stats through the frozen snapshot (§23.2)` }
}

export interface QueueRow {
  week: number
  player_id: string
  enqueued_at: string
  /** R1753: the lease and the defer stamps — a row is aged from the NEWEST of
   *  the three, as 124's `scoring_stall_check` reads it (a restore's re-queue
   *  carries an old stat stamp but `deferred_until` = the restore, R1731).
   *  Optional so older callers / fixtures keep the enqueue-only reading. */
  claimed_at?: string | null
  deferred_until?: string | null
}

/** A queue row's last sign of life (R1753): the newest of `enqueued_at`,
 *  `claimed_at` and `deferred_until` — 124's stall check treats each as an
 *  instant the row was touched. */
export function queueRowTouchedMs(q: QueueRow): number {
  return Math.max(
    ...[q.enqueued_at, q.claimed_at ?? null, q.deferred_until ?? null]
      .filter((v): v is string => typeof v === 'string')
      .map((v) => new Date(v).getTime())
      .filter((ms) => Number.isFinite(ms)),
  )
}

/** The QUEUE findings (pure; R881): one `stuck_queue` alert per row untouched for longer than `STALE_QUEUE_MS` — exactly one hour is still in flight, one millisecond more is stuck. A row's age runs from its NEWEST stamp (R1753). */
export function queueFindings(queue: readonly QueueRow[], season: number, now: Date): Finding[] {
  const nowMs = now.getTime()
  const out: Finding[] = []
  for (const q of queue) {
    const ageMs = nowMs - queueRowTouchedMs(q)
    if (ageMs <= STALE_QUEUE_MS) continue
    out.push({
      kind: 'stuck_queue',
      severity: SEVERITY.stuck_queue,
      season,
      week: q.week,
      player_id: q.player_id,
      message: `${season} week ${q.week}: score_fanout row for ${q.player_id} enqueued ${q.enqueued_at} is ${Math.round(ageMs / 60_000)} min old (> ${STALE_QUEUE_MS / 60_000}) — the worker is not draining it; every cell starting him reads in_flight until it does`,
    })
  }
  return out
}

export interface CalendarWeekRow {
  season: number
  week: number
  starts_at: string
  last_game_ends_at: string | null
  correction_window_ends_at: string | null
}

export interface CalendarGameRow {
  id: string
  season: number
  week: number
  kickoff_at: string
  /** 001's column is nullable (DEFAULT 'scheduled'); NULL reads as scheduled. */
  status: string | null
  home_team: string
  away_team: string
  /** Migration 184 (M8 TD7 / Q100): an operator's mark. ABSENT before 184 —
   *  read through `select('*')` so the alert works on both sides of the push. */
  operator_hold?: string | null
}

function gameStatus(g: CalendarGameRow): string {
  return g.status ?? 'scheduled'
}

/** 116's rule (as 184 extends it): a postponed game has LEFT the week only when its kickoff is at or past the next calendar week's start —
 *  or when an operator marked it moved out of the week / cancelled (M8 TD7 / Q100; NFL week 18 included). */
export function inWeekGames(games: readonly CalendarGameRow[], week: number, nextStartsAt: string | null): CalendarGameRow[] {
  const nextMs = nextStartsAt === null ? null : new Date(nextStartsAt).getTime()
  return games.filter(
    (g) =>
      g.week === week &&
      g.operator_hold !== 'out_of_week' &&
      g.operator_hold !== 'cancelled' &&
      !(gameStatus(g) === 'postponed' && nextMs !== null && new Date(g.kickoff_at).getTime() >= nextMs),
  )
}

/** The CALENDAR findings (pure over the two tables). */
export function calendarFindings(weeks: readonly CalendarWeekRow[], games: readonly CalendarGameRow[], now: Date): Finding[] {
  const out: Finding[] = []
  const nowMs = now.getTime()
  const sorted = [...weeks].sort((a, b) => a.week - b.week)
  for (const w of sorted) {
    const startsMs = new Date(w.starts_at).getTime()
    if (startsMs > nowMs + CALENDAR_LOOKAHEAD_MS) continue
    const next = sorted.find((n) => n.week > w.week) ?? null
    const inWeek = inWeekGames(games, w.week, next?.starts_at ?? null)
    const rows = games.filter((g) => g.week === w.week)
    if (rows.length === 0) {
      out.push({
        kind: 'no_game_rows',
        severity: SEVERITY.no_game_rows,
        season: w.season,
        week: w.week,
        message: `${w.season} week ${w.week} (starts ${w.starts_at}) has ZERO nfl_games rows — every player locks from the week datum until rows exist (F228; run the nflverse back-fill / let sync-live's sweep land the calendar)`,
      })
      continue
    }
    const allFinal = inWeek.length > 0 && inWeek.every((g) => gameStatus(g) === 'final')
    if (allFinal && w.last_game_ends_at === null) {
      out.push({
        kind: 'all_final_unstamped',
        severity: SEVERITY.all_final_unstamped,
        season: w.season,
        week: w.week,
        message: `${w.season} week ${w.week}: every in-week game is final (${inWeek.length}) but nfl_weeks.last_game_ends_at is NULL — the release was never OBSERVED by a sync-live poll (F238); every player who kicked off stays locked until one runs (operator escape: a service-role stamp)`,
      })
    }
    // R878: past the week's correction window the never-flipped game is the
    // state that stalls the league for good — an ALERT; before it, a warn.
    const windowMs = w.correction_window_ends_at === null ? null : new Date(w.correction_window_ends_at).getTime()
    const pastWindow = windowMs !== null && nowMs > windowMs
    for (const g of inWeek) {
      const kickMs = new Date(g.kickoff_at).getTime()
      if ((gameStatus(g) === 'scheduled' || gameStatus(g) === 'live') && nowMs - kickMs > GAME_LATE_MS) {
        const stuck = pastWindow
          ? ` THE WEEK IS PAST ITS CORRECTION WINDOW (${w.correction_window_ends_at}) AND CAN NO LONGER FINALIZE: nfl_weeks.last_game_ends_at cannot be written (weekBounds needs every in-week game final), every league on the week is held at 'live' (116 names it, never finalizes it), every player who kicked off stays locked (115). Operator escape — Q37's nfl_games edit: move the row OUT of the week (status 'postponed' with kickoff_at at/after the next week's starts_at — E43's rule) and stamp last_game_ends_at by hand (F238); sync-live re-polls a 'scheduled'/'live' game three times a minute and the provider re-writes the status on any week it polls, so the edit holds only once nothing re-polls that week.`
          : ` A provider lag on a fresh week is not an incident; it becomes an ALERT once the week is past its correction window${w.correction_window_ends_at === null ? ' (this week has no correction_window_ends_at — never)' : ` (${w.correction_window_ends_at})`}.`
        out.push({
          kind: 'game_not_final_late',
          severity: pastWindow ? 'alert' : SEVERITY.game_not_final_late,
          season: w.season,
          week: w.week,
          message: `${w.season} week ${w.week}: game ${g.id} (${g.away_team} @ ${g.home_team}) kicked off ${Math.round((nowMs - kickMs) / 3_600_000)} h ago and is still '${gameStatus(g)}' — never observed final (Q37's shape: a cancelled game, or a provider that never flipped it); sync-live keeps polling it.${stuck}`,
          detail: { game_id: g.id, status: g.status, kickoff_at: g.kickoff_at, past_correction_window: pastWindow },
        })
      }
    }
  }
  return out
}

/** One stat line, as far as `teamStatsMissing` reads it: who, which week, for which NFL team. */
export interface TeamLineRow {
  week: number
  player_id: string
  team: string | null
}

/** The weeks with a finished in-week game — the only ones `teamStatsMissing` judges. */
export function finalGamesByWeek(weeks: readonly CalendarWeekRow[], games: readonly CalendarGameRow[]): Map<number, CalendarGameRow[]> {
  const sorted = [...weeks].sort((a, b) => a.week - b.week)
  const out = new Map<number, CalendarGameRow[]>()
  for (const w of sorted) {
    const next = sorted.find((n) => n.week > w.week) ?? null
    const final = inWeekGames(games, w.week, next?.starts_at ?? null).filter((g) => gameStatus(g) === 'final')
    if (final.length > 0) out.set(w.week, final)
  }
  return out
}

/** D857: each NFL team of a finished game with no player stat line that week (pure). A D/ST line (its id IS the team) is not a player's. */
export function teamStatsMissing(finals: ReadonlyMap<number, readonly CalendarGameRow[]>, lines: readonly TeamLineRow[]): Finding[] {
  const seen = new Set<string>()
  for (const l of lines) if (l.team !== null && l.player_id !== l.team) seen.add(`${l.week}:${l.team}`)
  const out: Finding[] = []
  for (const [week, games] of finals) {
    for (const g of games) {
      for (const team of [g.away_team, g.home_team]) {
        if (seen.has(`${week}:${team}`)) continue
        out.push({
          kind: 'team_stats_missing',
          severity: SEVERITY.team_stats_missing,
          season: g.season,
          week,
          message: `${g.season} week ${week}: ${team} has NO player stats, and its game (${g.away_team} @ ${g.home_team}, ${g.id}) is final — the stats feed missed the whole team, so every ${team} player is scoring 0. Load the week again (npm run sync:reingest) before the week's scores are final`,
          detail: { game_id: g.id, team },
        })
      }
    }
  }
  return out
}

// ── DB shapes ──────────────────────────────────────────────────────────────

interface LeagueRow {
  id: string
  name: string
  status: string
  season: number
  settings: Json
  roster_settings: Json
  scoring_rules_snapshot: Json
}

interface LeagueWeekRow {
  week: number
  status: string
  /** 144 / F397: the rules THIS week is played with — every cell of the week is recomputed under them. */
  scoring_rules_snapshot: unknown
  /** When the league finalized the week (NULL until final) — a correction seen after it moved the line past the lock (R1344). */
  finalized_at?: string | null
}

interface MatchupRow {
  id: string
  week: number
  round_type: string
  home_team_id: string
  away_team_id: string | null
  home_score: number | string | null
  away_score: number | string | null
  status: string
  is_overridden: boolean
}

interface ResultRow {
  team_id: string
  week: number
  points: number | string
  is_final: boolean
}

/**
 * `week_held`'s words for what holds the week (216 / F863). R1796: each mode
 * names its OWN hold — an h2h week holds on a blank matchup cell (or a round
 * with no games); a total-points week reads no matchup and holds on a seated
 * team with no result row, finalize's `pending_results`.
 */
export function weekHeldHolds(
  mode: 'h2h' | 'total_points',
  week: number,
  matchups: ReadonlyArray<Pick<MatchupRow, 'week' | 'away_team_id' | 'home_score' | 'away_score'>>,
  results: ReadonlyArray<Pick<ResultRow, 'week' | 'team_id'>>,
  teamIds: readonly string[],
): string {
  if (mode === 'h2h') {
    if (!matchups.some((m) => m.week === week)) return 'its round has no games yet'
    const blanks = matchups.filter((m) => m.week === week && (m.home_score === null || (m.away_team_id !== null && m.away_score === null))).length
    return `${blanks} matchup(s) hold a blank score`
  }
  const resulted = new Set(results.filter((r) => r.week === week).map((r) => r.team_id))
  const missing = teamIds.filter((t) => !resulted.has(t)).length
  return `${missing} team(s) have no result row yet (pending_results)`
}

interface LineupRow {
  team_id: string
  week: number
  slot_map: Json
}

interface PlayerRow {
  id: string
  position: string
  team: string | null
}

function must<T>(result: { data: T | null; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`${what}: ${result.error.message}`)
  if (result.data === null) throw new Error(`${what}: no data`)
  return result.data
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

const IN_CHUNK = 150

function num(value: number | string | null): number | null {
  if (value === null) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function modeOf(settings: Json): 'h2h' | 'total_points' {
  const mode = (settings as { schedule_mode?: unknown } | null)?.schedule_mode
  return mode === 'total_points' ? 'total_points' : 'h2h'
}

// ── Reads ──────────────────────────────────────────────────────────────────

async function readCalendarRows(db: ScoreWorkerClient, season: number): Promise<{ weeks: CalendarWeekRow[]; games: CalendarGameRow[] }> {
  const weeks = must(
    await db.from('nfl_weeks').select('season, week, starts_at, last_game_ends_at, correction_window_ends_at').eq('season', season).order('week'),
    'nfl_weeks read',
  ) as CalendarWeekRow[]
  const games = await pageAll<CalendarGameRow>((from, to) =>
    // '*': `operator_hold` exists only from migration 184 (deploy before push, TD9).
    db.from('nfl_games').select('*', { count: 'exact' }).eq('season', season).order('id').range(from, to),
  )
  return { weeks, games }
}

async function readLeagues(db: ScoreWorkerClient, season: number, scope: readonly string[] | null): Promise<LeagueRow[]> {
  return pageAll<LeagueRow>((from, to) => {
    let q = db
      .from('leagues')
      .select('id, name, status, season, settings, roster_settings, scoring_rules_snapshot', { count: 'exact' })
      .eq('season', season)
      .in('status', ['in_season', 'playoffs'])
      .is('deleted_at', null)
    if (scope) q = q.in('id', [...scope])
    return q.order('id').range(from, to) as unknown as PageResponse<LeagueRow>
  })
}

async function readStatLines(db: ScoreWorkerClient, season: number, week: number, playerIds: readonly string[]): Promise<Map<string, StatLineRow>> {
  const select = ['player_id', 'updated_at', 'advanced', 'game_id', ...STAT_LINE_COLUMNS].join(', ')
  const out = new Map<string, StatLineRow>()
  for (const ids of chunk(playerIds, IN_CHUNK)) {
    const rows = must(
      (await db.from('player_stats').select(select).eq('season', season).eq('week', week).in('player_id', ids)) as unknown as {
        data: StatLineRow[] | null
        error: { message: string } | null
      },
      'player_stats read',
    )
    if (rows.length >= 1000) throw new Error(`player_stats read returned ${rows.length} rows for a ${ids.length}-id chunk — at the PostgREST cap, refusing to trust it`)
    for (const row of rows) out.set(row.player_id, row)
  }
  return out
}

async function readPlayers(db: ScoreWorkerClient, ids: readonly string[]): Promise<Map<string, PlayerRow>> {
  const out = new Map<string, PlayerRow>()
  for (const part of chunk(ids, IN_CHUNK)) {
    const rows = must(await db.from('players').select('id, position, team').in('id', part), 'players read')
    for (const row of rows) out.set(row.id, { id: row.id, position: normalizePosition(row.position), team: row.team })
  }
  return out
}

/** Every stat line of these weeks with the NFL team it was played for; a line that names none takes the player's current team (held-games.ts's F589 rule). */
async function readTeamLines(db: ScoreWorkerClient, season: number, weeks: readonly number[]): Promise<TeamLineRow[]> {
  if (weeks.length === 0) return []
  // The generated types call `week` / `player_id` nullable; no line can be without them (001's unique key is what the ingest upserts on).
  const raw = await pageAll<{ week: number | null; player_id: string | null; team: string | null }>((from, to) =>
    db.from('player_stats').select('week, player_id, team', { count: 'exact' }).eq('season', season).in('week', [...weeks]).order('week').order('player_id').range(from, to),
  )
  const rows = raw.filter((r): r is TeamLineRow => r.week !== null && r.player_id !== null)
  const unnamed = [...new Set(rows.filter((r) => !r.team).map((r) => r.player_id))]
  if (unnamed.length === 0) return rows
  const players = await readPlayers(db, unnamed)
  return rows.map((r) => (r.team ? r : { ...r, team: players.get(r.player_id)?.team ?? null }))
}

async function readQueue(db: ScoreWorkerClient, season: number): Promise<QueueRow[]> {
  return pageAll<QueueRow>((from, to) =>
    db.from('score_fanout').select('week, player_id, enqueued_at, claimed_at, deferred_until', { count: 'exact' }).eq('season', season).order('week').order('player_id').range(from, to),
  )
}

// ── The job ────────────────────────────────────────────────────────────────

export interface ReconcileDeps {
  time: TimeProvider
  db: ScoreWorkerClient
}

export interface ReconcileOptions {
  season: number
  /** The stack lane's scope seam (D313(2)'s shape): only these leagues' cells; the calendar checks stay season-wide. */
  leagueIds?: readonly string[]
}

export async function reconcileSeason(deps: ReconcileDeps, opts: ReconcileOptions): Promise<ReconcileReport> {
  const { db } = deps
  const now = deps.time.now()
  const season = opts.season
  const findings: Finding[] = []
  const report: ReconcileReport = {
    ran_at: now.toISOString(),
    season,
    leagues: 0,
    league_weeks: 0,
    cells: 0,
    excluded_overridden: 0,
    findings,
    counts: {},
    alerts: 0,
    warns: 0,
    infos: 0,
    reason: null,
  }

  // CALENDAR (season-wide, F228 / F238 / Q37's shape).
  const calendar = await readCalendarRows(db, season)
  findings.push(...calendarFindings(calendar.weeks, calendar.games, now))
  const finals = finalGamesByWeek(calendar.weeks, calendar.games)
  findings.push(...teamStatsMissing(finals, await readTeamLines(db, season, [...finals.keys()])))
  const weekByNumber = new Map(calendar.weeks.map((w) => [w.week, w]))

  // THE QUEUE (season-wide; per-week, per-player stamps). A stuck row is
  // alerted ONCE here, per row (R881) — the cells only read `in_flight`.
  const queue = await readQueue(db, season)
  findings.push(...queueFindings(queue, season, now))
  const queuedByWeek = new Map<number, Map<string, string>>()
  for (const q of queue) {
    let m = queuedByWeek.get(q.week)
    if (!m) {
      m = new Map()
      queuedByWeek.set(q.week, m)
    }
    m.set(q.player_id, q.enqueued_at)
  }

  // M6 L.E2.2 (F268's last half): the season's recorded stat corrections —
  // a locked week's moved line names the event behind it. Read once, paged;
  // absent table (pre-167) ⇒ said in the finding, today's checks unchanged.
  const correctionEvents = await readCorrectionEventsForSeason(db, season)

  // LEAGUES in scope.
  let storeMissingNamed = false
  const leagues = await readLeagues(db, season, opts.leagueIds ?? null)
  report.leagues = leagues.length
  if (leagues.length === 0) report.reason = 'no_leagues_in_scope'

  for (const league of leagues) {
    const mode = modeOf(league.settings)
    const irKeys = irKeysOf(league.roster_settings)

    // The LEAGUE's snapshot gate (D292, seen from here) — from 144 (F397) the
    // league column is the rules the NEXT week to open takes; no started week
    // is recomputed under it (each week under its OWN rules, below).
    try {
      assertSnapshotScorable(league.scoring_rules_snapshot)
    } catch (err) {
      findings.push({
        kind: 'snapshot_unscorable',
        severity: SEVERITY.snapshot_unscorable,
        season,
        league_id: league.id,
        message: `league_id=${league.id} (${league.name}): the league's frozen scoring snapshot does not resolve/score — ${err instanceof Error ? err.message : String(err)} (D292: the next week to open takes these rules, and the worker would quarantine it)`,
      })
    }

    const weeks = must(await db.from('league_weeks').select('week, status, scoring_rules_snapshot, finalized_at').eq('league_id', league.id).eq('season', season).order('week'), 'league_weeks read') as LeagueWeekRow[]
    const started = weeks.filter((w) => w.status === 'live' || w.status === 'correction_window' || w.status === 'final')
    report.league_weeks += started.length

    // POOL MIRROR (D294).
    const rosters = must(await db.from('league_rosters').select('player_id, team_id').eq('league_id', league.id), 'league_rosters read')
    const pool = must(await db.from('league_player_pool').select('player_id, state').eq('league_id', league.id), 'league_player_pool read')
    const rostered = new Map(rosters.map((r) => [r.player_id, r.team_id]))
    const poolState = new Map(pool.map((p) => [p.player_id, p.state]))
    for (const [pid, state] of poolState) {
      if (state === 'rostered' && !rostered.has(pid)) {
        findings.push({
          kind: 'pool_mirror_broken',
          severity: SEVERITY.pool_mirror_broken,
          season,
          league_id: league.id,
          player_id: pid,
          message: `league_id=${league.id}: league_player_pool says ${pid} is rostered but league_rosters has no row — the mirror is broken (D294; 113's add path refuses on this until repaired)`,
        })
      }
    }
    for (const [pid, teamId] of rostered) {
      const state = poolState.get(pid)
      if (state !== undefined && state !== 'rostered') {
        findings.push({
          kind: 'pool_mirror_broken',
          severity: SEVERITY.pool_mirror_broken,
          season,
          league_id: league.id,
          team_id: teamId,
          player_id: pid,
          message: `league_id=${league.id}: ${pid} is on team ${teamId}'s roster but league_player_pool says '${state}' — the mirror is broken (D294)`,
        })
      }
    }

    if (started.length === 0) continue

    const teams = must(await db.from('teams').select('id').eq('league_id', league.id), 'teams read').map((t) => t.id)
    const lineups: LineupRow[] = []
    for (const part of chunk(teams, IN_CHUNK)) {
      const rows = must(await db.from('team_lineups').select('team_id, week, slot_map').eq('season', season).in('team_id', part), 'team_lineups read')
      lineups.push(...rows)
    }
    const lineupByTeamWeek = new Map(lineups.map((l) => [`${l.team_id}:${l.week}`, l]))
    const matchups = must(
      await db.from('matchups').select('id, week, round_type, home_team_id, away_team_id, home_score, away_score, status, is_overridden').eq('league_id', league.id).eq('season', season),
      'matchups read',
    ) as MatchupRow[]
    const results = must(await db.from('team_week_results').select('team_id, week, points, is_final').eq('league_id', league.id).eq('season', season), 'team_week_results read') as ResultRow[]

    // 158 (F405): the STORED per-player points — a locked week's cells are
    // checked against these. Pre-158: named once, today's checks run.
    const storedByTeamWeek = new Map<string, StoredPlayerPoints[]>()
    if (started.some((w) => w.status === 'final')) {
      const read = await readStoredPlayerPointsForSeason(db, league.id, season)
      if (read.available) {
        for (const r of read.rows) {
          const key = `${r.team_id}:${r.week}`
          const bucket = storedByTeamWeek.get(key)
          if (bucket) bucket.push(r)
          else storedByTeamWeek.set(key, [r])
        }
      } else if (!storeMissingNamed) {
        storeMissingNamed = true
        findings.push({
          kind: 'player_points_store_missing',
          severity: SEVERITY.player_points_store_missing,
          season,
          message: `${season}: ${read.reason}; final weeks are checked as before (post_window_correction stays a warn — F268)`,
        })
      }
    }

    for (const lw of started) {
      const week = lw.week
      // 216 (F863 — "never let nothing happened mean it worked"): a week past
      // its window and not final is held, whatever holds it. Finalize names the
      // reason on its own report; this is the page a held week can't hide from.
      const heldWindowEnds = weekByNumber.get(week)?.correction_window_ends_at ?? null
      if (lw.status === 'correction_window' && heldWindowEnds !== null && now.getTime() - Date.parse(heldWindowEnds) > WEEK_HELD_GRACE_MS) {
        const holds = weekHeldHolds(mode, week, matchups, results, teams)
        findings.push({
          kind: 'week_held',
          severity: SEVERITY.week_held,
          season,
          week,
          league_id: league.id,
          message: `league_id=${league.id} (${league.name}) week ${week} is past its correction window (${new Date(heldWindowEnds).toISOString()}) and not final — ${holds}; finalize_matchups' report names the reason (F863)`,
        })
      }
      // THE WEEK's rules (144 / F397 — Chris: "F397 yes build it"): a finished
      // week kept under the rules it was played with after a mid-season
      // scoring change is recomputed under THOSE, so it reads clean, not
      // drift (Q64 / Q69). Missing or broken ⇒ named, the week not recomputed.
      let snapshot: ScoringRulesDoc
      try {
        snapshot = weekScoringRules(lw, league.scoring_rules_snapshot)
      } catch (err) {
        findings.push({
          kind: 'snapshot_unscorable',
          severity: SEVERITY.snapshot_unscorable,
          season,
          week,
          league_id: league.id,
          message: `league_id=${league.id} (${league.name}) week ${week}: the week's stored scoring rules do not resolve/score — ${err instanceof Error ? err.message : String(err)} (D292: the worker quarantines this week; its cells are not recomputed)`,
        })
        continue
      }
      const calWeek = weekByNumber.get(week) ?? null
      const queuedAt = queuedByWeek.get(week) ?? new Map<string, string>()

      // The cells: who is compared this week, and what is stored for them.
      const cells: Array<{ team_id: string; stored: number | null; source: string }> = []
      if (mode === 'h2h') {
        for (const m of matchups.filter((x) => x.week === week)) {
          if (m.is_overridden) {
            report.excluded_overridden += 1
            continue
          }
          cells.push({ team_id: m.home_team_id, stored: num(m.home_score), source: `matchup ${m.id} (${m.round_type}) home` })
          if (m.away_team_id !== null) cells.push({ team_id: m.away_team_id, stored: num(m.away_score), source: `matchup ${m.id} (${m.round_type}) away` })
        }
      } else {
        for (const r of results.filter((x) => x.week === week)) {
          cells.push({ team_id: r.team_id, stored: num(r.points), source: 'team_week_results' })
        }
      }
      if (cells.length === 0) continue

      // Starters of every compared team through the WEEK's lineup.
      const startersByTeam = new Map<string, string[]>()
      const teamIds = [...new Set(cells.map((c) => c.team_id))]
      for (const teamId of teamIds) {
        const row = lineupByTeamWeek.get(`${teamId}:${week}`)
        if (!row) {
          findings.push({
            kind: 'no_lineup_row',
            severity: SEVERITY.no_lineup_row,
            season,
            week,
            league_id: league.id,
            team_id: teamId,
            message: `league_id=${league.id} week ${week}: team ${teamId} has no team_lineups row (D293's auto-carry did not materialize) — its cell cannot be recomputed and is NOT assumed`,
          })
          continue
        }
        const starters = startersOf(row.slot_map, irKeys)
        if (starters === null) {
          findings.push({
            kind: 'lineup_unreadable',
            severity: SEVERITY.lineup_unreadable,
            season,
            week,
            league_id: league.id,
            team_id: teamId,
            message: `league_id=${league.id} week ${week}: team ${teamId}'s team_lineups.slot_map is not an object — unreadable, not recomputed`,
          })
          continue
        }
        startersByTeam.set(teamId, starters)
      }
      const starterIds = [...new Set([...startersByTeam.values()].flat())]
      const [allStats, players, held] = await Promise.all([
        readStatLines(db, season, week, starterIds),
        readPlayers(db, starterIds),
        readHeldGames(db, season, week),
      ])
      // M8 TD7 / R1547: the worker's own held-game rule — a line on a game
      // marked out of the week / cancelled scores 0, so the check expects 0.
      const stats = withoutHeldLines(allStats, held, (pid) => players.get(pid)?.team).kept
      const updatedAt = new Map<string, string>()
      for (const [pid, row] of stats) updatedAt.set(pid, row.updated_at)
      const ctx: CellContext = {
        mode,
        weekStatus: lw.status,
        windowEndsAt: calWeek?.correction_window_ends_at ?? null,
        starterUpdatedAt: updatedAt,
        starterQueuedAt: queuedAt,
      }
      const computedByTeam = new Map<string, TeamWeekScore>()

      for (const cell of cells) {
        const starters = startersByTeam.get(cell.team_id)
        // 158 (F405): a LOCKED week's stored per-player points, when it has them.
        const lockedRows = lw.status === 'final' ? storedByTeamWeek.get(`${cell.team_id}:${week}`) : undefined
        if (!starters) {
          if (lockedRows && lockedRows.length > 0) {
            // The exact Σ check needs no lineup: the rows ARE what it was scored on.
            report.cells += 1
            for (const v of classifyLockedCell(cell.stored, lockedRows, null)) {
              findings.push({ kind: v.kind, severity: v.severity, season, week, league_id: league.id, team_id: cell.team_id, stored: cell.stored, recomputed: storedTeamPoints(lockedRows), message: `league_id=${league.id} (${league.name}) week ${week} team ${cell.team_id} [${cell.source}]: ${v.explanation}` })
            }
          }
          continue
        }
        report.cells += 1
        let computed = computedByTeam.get(cell.team_id)
        if (!computed) {
          const refs: StarterRef[] = []
          let unknown: string | null = null
          for (const pid of starters) {
            const p = players.get(pid)
            if (!p) {
              unknown = pid
              break
            }
            refs.push({ player_id: pid, position: p.position })
          }
          if (unknown !== null) {
            findings.push({
              kind: 'lineup_unreadable',
              severity: SEVERITY.lineup_unreadable,
              season,
              week,
              league_id: league.id,
              team_id: cell.team_id,
              player_id: unknown,
              message: `league_id=${league.id} week ${week}: team ${cell.team_id} starts ${unknown}, a player the players table does not know — not recomputed`,
            })
            continue
          }
          computed = computeTeamWeek(snapshot, cell.team_id, refs, stats)
          computedByTeam.set(cell.team_id, computed)
        }
        if (lockedRows && lockedRows.length > 0) {
          // The exact check (158 / F405): stored vs Σ stored rows; today's
          // stats vs the stored rows is information, never a warn.
          const weekEvents = correctionEvents.byWeek.get(week) ?? new Map<string, CorrectionEventLite[]>()
          const postLock = new Map([...weekEvents].map(([pid, list]) => [pid, postLockEvents(list, lw.finalized_at)]))
          for (const v of classifyLockedCell(cell.stored, lockedRows, computed, {
            byPlayer: postLock,
            available: correctionEvents.available,
          })) {
            findings.push({
              kind: v.kind,
              severity: v.severity,
              season,
              week,
              league_id: league.id,
              team_id: cell.team_id,
              stored: cell.stored,
              recomputed: storedTeamPoints(lockedRows),
              message: `league_id=${league.id} (${league.name}) week ${week} team ${cell.team_id} [${cell.source}]: ${v.explanation}`,
              detail: {
                stored_rows: lockedRows.map((r) => ({ slot: r.slot, player_id: r.player_id, points: r.points, pending: r.pending, source: r.source })),
                today: computed.starters.map((s) => ({ player_id: s.player_id, points: s.points, pending: s.pending })),
              } as unknown as Json,
            })
          }
          continue
        }
        const verdict = classifyCell(cell.stored, computed, ctx)
        if (verdict) {
          findings.push({
            kind: verdict.kind,
            severity: verdict.severity,
            season,
            week,
            league_id: league.id,
            team_id: cell.team_id,
            stored: cell.stored,
            recomputed: computed.points,
            message: `league_id=${league.id} (${league.name}) week ${week} team ${cell.team_id} [${cell.source}]: ${verdict.explanation}`,
            detail: {
              starters: computed.starters.map((s) => ({ player_id: s.player_id, position: s.position, points: s.points, reason: s.reason, pending: s.pending })),
            } as unknown as Json,
          })
        }
      }

      // A final h2h week: the derived results mirror the matchup scores.
      if (mode === 'h2h' && lw.status === 'final') {
        const scoreByTeam = new Map<string, number | null>()
        for (const m of matchups.filter((x) => x.week === week && x.round_type !== 'secondary')) {
          scoreByTeam.set(m.home_team_id, num(m.home_score))
          if (m.away_team_id !== null) scoreByTeam.set(m.away_team_id, num(m.away_score))
        }
        for (const r of results.filter((x) => x.week === week)) {
          const matchup = scoreByTeam.get(r.team_id)
          if (matchup === undefined) continue
          if (!sameScore(num(r.points), matchup)) {
            findings.push({
              kind: 'twr_mirror_drift',
              severity: SEVERITY.twr_mirror_drift,
              season,
              week,
              league_id: league.id,
              team_id: r.team_id,
              stored: num(r.points),
              recomputed: matchup,
              message: `league_id=${league.id} week ${week} team ${r.team_id}: team_week_results.points ${num(r.points)} ≠ the matchup score ${matchup} on a final week (117's derived results drifted from matchups — rebuild_team_week_results is the operator's tool, never this job's)`,
            })
          }
        }
      }
    }
  }

  if (report.reason === null && report.league_weeks === 0) report.reason = 'no_league_weeks_started'
  for (const f of findings) {
    report.counts[f.kind] = (report.counts[f.kind] ?? 0) + 1
    if (f.severity === 'alert') report.alerts += 1
    else if (f.severity === 'warn') report.warns += 1
    else report.infos += 1
  }
  return report
}

/**
 * The season's `stat_correction_events` (167) by week → player — read by GET,
 * paged past the cap with an exact count; the table absent (PGRST205 /
 * 42P01 naming it — a database before 167) ⇒ `available: false`.
 */
async function readCorrectionEventsForSeason(
  db: ScoreWorkerClient,
  season: number,
): Promise<{ byWeek: Map<number, Map<string, CorrectionEventLite[]>>; available: boolean }> {
  const byWeek = new Map<number, Map<string, CorrectionEventLite[]>>()
  type Row = { id: string; week: number; player_id: string; stat_key: string; old_value: number | null; new_value: number | null; detected_at: string; week_state: 'open' | 'final' }
  const rows: Row[] = []
  let total: number | null = null
  for (let offset = 0; ; ) {
    const page = await db
      .from('stat_correction_events')
      .select('id, week, player_id, stat_key, old_value, new_value, detected_at, week_state', { count: 'exact' })
      .eq('season', season)
      .order('id', { ascending: true })
      .range(offset, offset + 999)
    if (page.error) {
      if (isMissingSchemaObject(page.error, ['stat_correction_events'])) return { byWeek, available: false }
      throw new Error(`stat_correction_events read: ${page.error.message}`)
    }
    const data = (page.data ?? []) as Row[]
    if (page.count !== null && page.count !== undefined) total = page.count
    rows.push(...data)
    offset += data.length
    if (data.length === 0 || (total !== null && offset >= total) || (total === null && data.length < 1000)) break
  }
  for (const r of rows) {
    let week = byWeek.get(r.week)
    if (!week) {
      week = new Map()
      byWeek.set(r.week, week)
    }
    const list = week.get(r.player_id) ?? []
    list.push({ stat_key: r.stat_key, old_value: r.old_value === null ? null : Number(r.old_value), new_value: r.new_value === null ? null : Number(r.new_value), detected_at: r.detected_at, week_state: r.week_state })
    week.set(r.player_id, list)
  }
  for (const week of byWeek.values()) for (const list of week.values()) list.sort((a, b) => a.detected_at.localeCompare(b.detected_at) || a.stat_key.localeCompare(b.stat_key))
  return { byWeek, available: true }
}

/** One line per finding, the alerts first — what the route logs and the CLI prints. */
export function renderFindings(report: ReconcileReport): string[] {
  const order: Record<Severity, number> = { alert: 0, warn: 1, info: 2 }
  return [...report.findings]
    .sort((a, b) => order[a.severity] - order[b.severity] || a.kind.localeCompare(b.kind))
    .map((f) => `[${f.severity.toUpperCase()}] ${f.kind}: ${f.message}`)
}
