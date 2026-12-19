/**
 * Lineup editor — pure derivation (M4 task L.D5.1; spec §11.2 lineups &
 * lock, §12.13 `slot_map`, §16.2 `lineup-editor`, §16.5.4 the badge catalog
 * + the four required states; PROGRESS D293 (lineup law), D315 (the hooks'
 * contracts), F224(e)/R779 (what the surface renders), F241(d) (the
 * `'infinity'` lock view)).
 *
 * Colocated with the component and pure (the `league-home-states-ops` /
 * `roster-tracker-ops` precedent) so every decision the editor makes can be
 * pinned in node without React or a socket. Deliberately NOT under
 * `src/lib/leagues/**`: this is a UI surface, not league engine. Even so,
 * nothing here reads a clock — there is no `now` in this file at all.
 *
 * ## The lock is READ, never computed here
 *
 * §11.2: a starter's slot locks at his own kickoff, evaluated from
 * `nfl_games.kickoff_at` at transaction time (E42 — a moved kickoff moves
 * the lock). The editor does not re-derive that: the per-player 🔒 comes
 * from the FETCHED evaluation — `use-rosters`'s `game_lock`, the pool VIEW
 * migration 116's `lineup_lock_tick` refreshes every minute around games (227) from 115's
 * `pool_game_lock_any_internal` at the tick's instant (`unlocked` /
 * `locked_until` / `locked_release_unrecorded`; D315(5)). It never comes
 * from a stored instant: `team_lineups.locked_at` is the RECORD of the
 * earliest kickoff among the starters and is rendered as "locks at"
 * (R779), and `starters[].kickoff_at` is a datum shown beside the row,
 * never the decider. `lockedPlayerIds` is the one function that answers
 * "is this player locked" and it reads `game_lock` only — the DoD probe
 * (render the lock from `locked_at` instead) reds `lineup-editor-ops.test.ts`
 * on the moved-kickoff fixture.
 *
 * The pool view is the CURRENT week's evaluation (the tick evaluates every
 * week ≤ current whose last game has not ended), so it is applied only when
 * the lineup's week IS the league's current week: a future week has nothing
 * kicked off, and a past week is closed whole (`weekEditability`). The
 * server is the decider either way — `set_lineup` refuses a locked move by
 * name, and the surface renders that refusal verbatim (F224(e)).
 *
 * ## Current week, mirrored from the ladder
 *
 * 112's `lineup_current_week_internal` is the greatest `league_weeks` week
 * whose `nfl_weeks.starts_at` ≤ now, else the league's first week — and it
 * is deliberately not granted to clients (D315(3)/F248(b)). The UI reads
 * the same fact through `league_weeks.status` (`useSchedule`'s ladder):
 * `league_week_advance` flips a week out of `upcoming` at its `starts_at`
 * (116), so the greatest NON-`upcoming` week is the started one, and when
 * nothing has started the first week is current (112's COALESCE arm). No
 * wall-clock arithmetic anywhere (§23.3).
 */

import type { ScheduleWeek } from '@/hooks/use-schedule'
import type { LineupStarter, SetLineupResult } from '@/lib/leagues/api/lineup-service'
import type { GameLockView, RosterPlayer } from '@/lib/leagues/api/rosters-service'
import type { RosterSettings } from '@/lib/leagues/settings/league-settings'

import { formatInstantInZone } from './league-home-states-ops'

// ---------------------------------------------------------------------------
// Slot instances (§12.13 — `"<slot_key>:<index>"`)
// ---------------------------------------------------------------------------

export interface SlotInstance {
  /** The §12.13 instance key — `qb:0`, `wr:2`, `ir1:0`. */
  key: string
  slotKey: string
  label: string
  /** Positions the slot takes (`players.position` vocabulary — DEF for D/ST,
   *  which 112 fits as DST; empty for an IR spot, which takes a designation
   *  rather than a position). */
  eligible: readonly string[]
  kind: 'start' | 'ir'
}

/** 112's position bridge: `players.position` says `DEF`, the catalog's
 *  slot says `DST` (F224(h) — single-valued until a duals column exists). */
export function positionMatches(position: string, eligible: readonly string[]): boolean {
  const p = position === 'DEF' ? 'DST' : position
  return eligible.some((e) => (e === 'DEF' ? 'DST' : e) === p)
}

export function slotInstances(roster: RosterSettings): SlotInstance[] {
  const out: SlotInstance[] = []
  for (const slot of roster.starting_slots) {
    for (let i = 0; i < slot.count; i += 1) {
      out.push({ key: `${slot.key}:${i}`, slotKey: slot.key, label: slot.label, eligible: slot.eligible, kind: 'start' })
    }
  }
  for (const ir of roster.ir_slots) {
    out.push({ key: `${ir.key}:0`, slotKey: ir.key, label: ir.label ?? 'IR', eligible: [], kind: 'ir' })
  }
  return out
}

// ---------------------------------------------------------------------------
// The editor model — a placement over the roster
// ---------------------------------------------------------------------------

/** A `slot_map` as the client holds it while editing (§12.13's shape). */
export type Placement = Record<string, string>

export interface SlotRow {
  slot: SlotInstance
  player: RosterPlayer | null
}

export interface EditorModel {
  starters: SlotRow[]
  ir: SlotRow[]
  bench: RosterPlayer[]
  /** Map entries whose player is no longer on the roster (a drop since the
   *  set — 113 clears them, so this is a fault to NAME, never hide). */
  orphaned: Array<{ key: string; player_id: string }>
}

export function buildEditorModel(
  placement: Placement,
  roster: readonly RosterPlayer[],
  settings: RosterSettings,
): EditorModel {
  const byId = new Map(roster.map((p) => [p.player_id, p]))
  const placed = new Set<string>()
  const orphaned: EditorModel['orphaned'] = []
  const rows: SlotRow[] = slotInstances(settings).map((slot) => {
    const pid = placement[slot.key]
    if (!pid) return { slot, player: null }
    const player = byId.get(pid) ?? null
    if (!player) orphaned.push({ key: slot.key, player_id: pid })
    else placed.add(pid)
    return { slot, player }
  })
  const bench = roster.filter((p) => !placed.has(p.player_id))
  return {
    starters: rows.filter((r) => r.slot.kind === 'start'),
    ir: rows.filter((r) => r.slot.kind === 'ir'),
    bench,
    orphaned,
  }
}

/** The stored row's `slot_map` normalised to what the editor holds: every
 *  key whose player is rostered. Null (no row yet — D293/D313's "nothing
 *  set, week not opened") is an EMPTY placement: every slot open, the
 *  roster on the bench, exactly the row auto-carry would write. */
export function placementFromStored(
  slotMap: Record<string, string> | null | undefined,
  roster: readonly RosterPlayer[],
): Placement {
  if (!slotMap) return {}
  const ids = new Set(roster.map((p) => p.player_id))
  const out: Placement = {}
  for (const [key, pid] of Object.entries(slotMap)) if (ids.has(pid)) out[key] = pid
  return out
}

export function placementsEqual(a: Placement, b: Placement): boolean {
  const ak = Object.keys(a).sort()
  const bk = Object.keys(b).sort()
  if (ak.length !== bk.length) return false
  return ak.every((k, i) => k === bk[i] && a[k] === b[k])
}

// ---------------------------------------------------------------------------
// Lock state — the FETCHED evaluation only (§11.2 / D315(5) / F241(d))
// ---------------------------------------------------------------------------

export type LockBadge =
  | { locked: false }
  | { locked: true; copy: string; until: string | null }

/** F241(d)'s copy, rendered from the STATE and never from the raw column. */
export const LOCK_RELEASE_UNRECORDED_COPY = "locked — the week's last game has not ended"
export const LOCK_UNTIL_COPY = 'locked — game started'

export function lockBadgeFor(gameLock: GameLockView, weekIsCurrent: boolean): LockBadge {
  if (!weekIsCurrent) return { locked: false }
  switch (gameLock.state) {
    case 'unlocked':
      return { locked: false }
    case 'locked_until':
      return { locked: true, copy: LOCK_UNTIL_COPY, until: gameLock.until }
    case 'locked_release_unrecorded':
      return { locked: true, copy: LOCK_RELEASE_UNRECORDED_COPY, until: null }
  }
}

/**
 * THE lock decision for the editor: which rostered players may not move.
 * Reads `game_lock` — the server's own evaluation — and nothing else. A
 * moved kickoff (E42) reaches this through the tick's refresh of the pool
 * view; a stored `locked_at` / `starters[].kickoff_at` does not enter here
 * (the DoD probe: swap this to read the lineup row's instant and the
 * moved-kickoff fixture shows a stale 🔒).
 */
export function lockedPlayerIds(roster: readonly RosterPlayer[], weekIsCurrent: boolean): Set<string> {
  const out = new Set<string>()
  if (!weekIsCurrent) return out
  for (const p of roster) if (lockBadgeFor(p.game_lock, true).locked) out.add(p.player_id)
  return out
}

/*
 * The 60 s lock POLL that lived here (`LOCK_POLL_MS` / `lockPollInterval`,
 * R822(ii)) RETIRED with L.D5.4 (F259(a) / F252(a)): since migration 119
 * `lineup_lock_tick` broadcasts ONE coalesced `league_player_pool` summary
 * per league per pass that changed a lock, and `useRostersLive` refetches on
 * it (`ROSTERS_INVALIDATING_EVENTS`), so the tick's re-evaluation reaches an
 * open page by the room, not by a timer.
 */

// ---------------------------------------------------------------------------
// Instants — §16.4: viewer-local, the league zone on hover; STORED values
// ---------------------------------------------------------------------------

/** A stored instant as the viewer sees it (weekday + time — a kickoff, a
 *  lock), the league zone's full rendering on hover. Formatting only — no
 *  clock is read (hoisted from `lineup-editor.tsx` at L.D5.4, F275(d), so a
 *  page needing a kickoff string does not pull the editor's drag stack). */
export function formatKickoff(iso: string, leagueTimeZone: string | null): { local: string; title: string | null } {
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) return { local: iso, title: null }
  const local = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(ms))
  const zoned = leagueTimeZone ? formatInstantInZone(ms, leagueTimeZone) : null
  return { local, title: zoned ? `${zoned.text}${zoned.zoneAbbrev ? ` ${zoned.zoneAbbrev}` : ''} (league time)` : null }
}

/** The same instant WITH its date — for a banner's "last update" or a
 *  waiver clearing instant, where a bare weekday would be ambiguous
 *  (F277(d)). */
export function formatInstantWithDate(iso: string, leagueTimeZone: string | null): { local: string; title: string | null } {
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) return { local: iso, title: null }
  const local = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(ms))
  const zoned = leagueTimeZone ? formatInstantInZone(ms, leagueTimeZone) : null
  return { local, title: zoned ? `${zoned.text}${zoned.zoneAbbrev ? ` ${zoned.zoneAbbrev}` : ''} (league time)` : null }
}

// ---------------------------------------------------------------------------
// Week ladder → current week + editability
// ---------------------------------------------------------------------------

/** 112's current-week fact read through the ladder (see the header). Null
 *  for a league with no `league_weeks` rows (pre-schedule). */
export function currentWeekOf(weeks: readonly Pick<ScheduleWeek, 'week' | 'status'>[]): number | null {
  if (weeks.length === 0) return null
  const started = weeks.filter((w) => w.status !== 'upcoming').map((w) => w.week)
  if (started.length > 0) return Math.max(...started)
  return Math.min(...weeks.map((w) => w.week))
}

export type WeekEditability =
  | { state: 'open' }
  | { state: 'closed'; reason: string }
  | { state: 'unknown' }

export const PAST_WEEK_COPY =
  'This week is in the past — a past week’s lineup changes only through the commissioner’s override mode.'
export const WEEK_OVER_COPY = 'This week’s games are over — the lineup is final for scoring.'

export function weekEditability(
  weeks: readonly Pick<ScheduleWeek, 'week' | 'status'>[],
  week: number,
  currentWeek: number | null,
): WeekEditability {
  if (currentWeek === null) return { state: 'unknown' }
  if (week < currentWeek) return { state: 'closed', reason: PAST_WEEK_COPY }
  const row = weeks.find((w) => w.week === week)
  if (row && (row.status === 'correction_window' || row.status === 'final')) {
    return { state: 'closed', reason: WEEK_OVER_COPY }
  }
  return { state: 'open' }
}

/** The week the page opens on: the current week when the ladder has one,
 *  else the first week of the ladder, else week 1. */
export function defaultLineupWeek(weeks: readonly Pick<ScheduleWeek, 'week' | 'status'>[]): number {
  return currentWeekOf(weeks) ?? 1
}

// ---------------------------------------------------------------------------
// Moves — the client's placement edits before a submit
// ---------------------------------------------------------------------------

export type MoveTarget = { kind: 'slot'; key: string } | { kind: 'bench' }

export interface MoveContext {
  slots: readonly SlotInstance[]
  players: ReadonlyMap<string, RosterPlayer>
  locked: ReadonlySet<string>
  /** Week ≥ current for IR-stint arithmetic (§7.3.2 Restricted IR). */
  currentWeek: number | null
  /**
   * COMMISSIONER OVERRIDE MODE (M6A, §15.4:1695 / PROGRESS §3(g)). When true,
   * the lock stops being a wall in the editor so a commissioner can BUILD the
   * map that `commish_edit_lineup` will accept — the server verb lifts the
   * lock, and a client that refuses to construct a lock-violating map would
   * leave that verb with no door.
   *
   * It relaxes ONLY the two lock arms below, and it must be relaxed together
   * with `useDraggable`/`useDroppable`/the bench control in `lineup-editor.tsx`
   * — relaxing three of the four makes a player draggable but undroppable.
   * Everything else (position eligibility, the IR designation, the Restricted
   * stint chip) still applies, because the override lifts TIMING rules, not
   * LEGALITY rules. Default false: an ordinary manager never sees this.
   */
  lockExempt?: boolean
  /** F443 (L.D2.13): slot key → the off-roster starter the week KEEPS there
   *  (`keptStarters`). A kept seat is locked like a kicked-off one. */
  kept?: ReadonlyMap<string, string>
}

/**
 * F443 (L.D2.13): the stored starters who are NO LONGER ON THE ROSTER. Since
 * 152 / 154 a drop leaves a player who already played in the week's lineup
 * (his points stay with the team — D411 / D413), so a stored key naming an
 * unrostered player is that kept starter, not a stale entry: the editor shows
 * him locked in his seat and never offers the seat to anyone else (the
 * manager's `set_lineup` refuses a replacement by name; the commissioner's
 * override records one). The draft placement still omits him — both verbs
 * carry him when the save leaves him out (D413(3)).
 */
export function keptStarters(slotMap: Record<string, string> | null | undefined, roster: readonly RosterPlayer[]): Map<string, string> {
  const out = new Map<string, string>()
  if (!slotMap) return out
  const ids = new Set(roster.map((p) => p.player_id))
  for (const [key, pid] of Object.entries(slotMap)) if (!ids.has(pid)) out.set(key, pid)
  return out
}

export const KEPT_STARTER_COPY = 'dropped after he played — his points this week still count, so the seat stays his until the week ends'
/** R1221: a week that is not the current one (a past week's record) — no
 *  claim about "playing" or "until the week ends". */
export const KEPT_STARTER_OTHER_WEEK_COPY = 'no longer on the roster — kept in this week’s lineup'

export type MovePlan =
  | { ok: true; next: Placement; displaced: string | null }
  | { ok: false; reason: 'locked' | 'ineligible' | 'ir_stint' | 'ir_designation' | 'noop'; message: string }

function keyOf(placement: Placement, playerId: string): string | null {
  for (const [k, v] of Object.entries(placement)) if (v === playerId) return k
  return null
}

function shortName(p: RosterPlayer | undefined, id: string): string {
  return p?.full_name ?? id
}

/** 112's designation bridge, mirrored for the PRE-submit hint only (the
 *  server judges the real placement — F224(b) owns the vocabulary). */
export function designationOf(status: string | null | undefined): string | null {
  switch ((status ?? '').trim().toLowerCase()) {
    case 'out':
      return 'OUT'
    case 'ir':
      return 'IR'
    case 'doubtful':
      return 'Doubtful'
    case 'pup':
      return 'PUP'
    case 'nfi':
      return 'NFI'
    case 'sus':
    case 'suspended':
      return 'Suspended'
    default:
      return null
  }
}

/**
 * Plan a move of `playerId` to `target` over `placement`. Refusals here are
 * the ones the CLIENT can see without the server (a locked player, a
 * position the slot does not take, a Restricted IR stint still running) —
 * copy the manager reads before a submit; every other law (E16's fit, the
 * kickoff read at transaction time) is 112's and arrives as its verbatim
 * refusal after the submit. A bye / OUT starter or an empty slot never
 * refuses a save (D591, migration 201 — "Allow illegal lineups" is retired).
 */
export function planMove(
  placement: Placement,
  playerId: string,
  target: MoveTarget,
  ctx: MoveContext,
): MovePlan {
  const player = ctx.players.get(playerId)
  const name = shortName(player, playerId)
  const from = keyOf(placement, playerId)
  if (ctx.locked.has(playerId) && !ctx.lockExempt) {
    return {
      ok: false,
      reason: 'locked',
      message: `${name} is locked — his game has started, so he stays where he is until it’s over.`,
    }
  }
  if (target.kind === 'bench') {
    if (from === null) return { ok: false, reason: 'noop', message: `${name} is already on the bench.` }
    const fromSlot = ctx.slots.find((s) => s.key === from)
    const stint = fromSlot?.kind === 'ir' ? irStintRefusal(player, ctx.currentWeek) : null
    if (stint) return stint
    const next = { ...placement }
    delete next[from]
    return { ok: true, next, displaced: null }
  }
  const slot = ctx.slots.find((s) => s.key === target.key)
  if (!slot) return { ok: false, reason: 'ineligible', message: `There is no slot "${target.key}" in this league.` }
  if (from === target.key) return { ok: false, reason: 'noop', message: `${name} is already at ${slot.label}.` }
  if (slot.kind === 'ir') {
    const designation = designationOf(player?.status)
    if (!designation) {
      return {
        ok: false,
        reason: 'ir_designation',
        message: `${name} can’t go on ${slot.label} — an IR spot is for a player listed as out or on IR, and he isn’t.`,
      }
    }
  } else if (player && !positionMatches(player.position, slot.eligible)) {
    return {
      ok: false,
      reason: 'ineligible',
      message: `${name} can’t start at ${slot.label} — it takes ${slot.eligible.join('/')}.`,
    }
  }
  const fromSlot = from ? ctx.slots.find((s) => s.key === from) : undefined
  if (fromSlot?.kind === 'ir') {
    const stint = irStintRefusal(player, ctx.currentWeek)
    if (stint) return stint
  }
  if (ctx.kept?.has(target.key) && !ctx.lockExempt) {
    return {
      ok: false,
      reason: 'locked',
      message: `${slot.label} is locked — the player there was ${KEPT_STARTER_COPY}.`,
    }
  }
  const occupant = placement[target.key] ?? null
  if (occupant && ctx.locked.has(occupant) && !ctx.lockExempt) {
    const occ = ctx.players.get(occupant)
    return {
      ok: false,
      reason: 'locked',
      message: `${slot.label} is locked — ${shortName(occ, occupant)} has kicked off, so that seat stays as it is.`,
    }
  }
  const next = { ...placement }
  if (from) delete next[from]
  next[target.key] = playerId
  // A swap: the occupant takes the mover's old slot when he fits it, else
  // he goes to the bench (E16's re-seat is the server's; the client keeps
  // every move legible).
  if (occupant) {
    const occ = ctx.players.get(occupant)
    if (from && fromSlot && fromSlot.kind === 'start' && occ && positionMatches(occ.position, fromSlot.eligible)) {
      next[from] = occupant
    }
  }
  return { ok: true, next, displaced: occupant }
}

function irStintRefusal(player: RosterPlayer | undefined, currentWeek: number | null): MovePlan | null {
  if (!player || player.ir_lock_until_week === null || currentWeek === null) return null
  if (currentWeek < player.ir_lock_until_week) {
    const left = player.ir_lock_until_week - currentWeek
    return {
      ok: false,
      reason: 'ir_stint',
      message: `${player.full_name} is on a Restricted IR stint until week ${player.ir_lock_until_week} (${left} ${left === 1 ? 'week' : 'weeks'} left).`,
    }
  }
  return null
}

// ---------------------------------------------------------------------------
// Chips & hints (§16.5.4's catalog — locked 🔒 · DL stint · bye/OUT flags)
// ---------------------------------------------------------------------------

/** The DL-stint chip's copy ("weeks remaining"); null when the player is
 *  not on a counted stint. */
export function irStintChip(player: Pick<RosterPlayer, 'ir_lock_until_week' | 'ir_placed_week' | 'slot_key'>, currentWeek: number | null): string | null {
  if (player.ir_lock_until_week === null) return null
  if (currentWeek === null) return `IR · until wk ${player.ir_lock_until_week}`
  const left = player.ir_lock_until_week - currentWeek
  if (left <= 0) return 'IR · stint served'
  return `IR · ${left} ${left === 1 ? 'wk' : 'wks'} left`
}

export type HintTone = 'caution' | 'negative'
export interface StarterHint {
  tone: HintTone
  text: string
}

/** The PRE-submit hint for a placed starter (bye / designation) — a caution,
 *  never a refusal. D591 (Chris 2026-10-20, retiring "Allow illegal lineups":
 *  "You can always start a player on a buy [bye]. That's not against any
 *  rules. That's just not a good idea."): the save always goes through. A bye
 *  man has no game, so he scores 0; an injured one scores only if he plays —
 *  never "scores 0" for an OUT / Doubtful tag, which can be wrong. */
export function starterHint(
  player: Pick<RosterPlayer, 'bye_week' | 'status' | 'full_name'>,
  week: number,
): StarterHint | null {
  const onBye = player.bye_week !== null && player.bye_week === week
  if (onBye) return { tone: 'caution', text: 'on bye — starts and scores 0 this week' }
  const designation = designationOf(player.status)
  if (!designation) return null
  return { tone: 'caution', text: `${designation} — scores only if he plays` }
}

/** The server's OWN flags on a stored starter (112 writes `bye` / `out` /
 *  `empty` / `ir_ineligible`) — rendered after a set, verbatim in spirit.
 *  A bye / OUT flag is a caution (D591: it never blocks a save); an IR man
 *  who is no longer eligible stays the one negative. */
export function starterFlagChips(flags: readonly string[]): StarterHint[] {
  const out: StarterHint[] = []
  for (const f of flags) {
    if (f === 'bye') out.push({ tone: 'caution', text: 'Bye — scores 0' })
    else if (f === 'out') out.push({ tone: 'caution', text: 'OUT — may not play' })
    else if (f === 'ir_ineligible') out.push({ tone: 'negative', text: 'IR spot — no longer eligible' })
  }
  return out
}

/** `starters[]` by instance key — the stored flags and kickoff datum. */
export function startersByKey(starters: readonly LineupStarter[] | undefined): Map<string, LineupStarter> {
  return new Map((starters ?? []).map((s) => [s.slot, s]))
}

// ---------------------------------------------------------------------------
// COMMISSIONER OVERRIDE MODE — which verb a save goes through (M6A; PROGRESS
// §3 STANDING RULE (a)/(b)/(g)/(h); Q66)
// ---------------------------------------------------------------------------

/**
 * NO REASON GOES ON THE WIRE — and there is no label standing in for one
 * (M6A L.E1.13; PROGRESS F363(d) / F343; Q66, spec v2.16.41).
 *
 * **Chris, 2026-09-11, superseding §(h)'s "captured once" clause:** *"yeah i
 * think no reason at all is fine"* … *"if anyone cares they can ask"*. So the
 * commissioner is never prompted — not per save, not on entering the mode.
 * The receipt he cares about is the one §(b) names: WHO changed WHAT, WHEN,
 * and the before/after map — and `commissioner_actions` stores all of that
 * without a sentence from him.
 *
 * Until migration 131 both verbs RAISEd on a blank `p_reason` (123:666,
 * 114:317), so this file sent two fixed LABELS (`'commissioner override'`,
 * `'commissioner action'`) purely to satisfy that gate. 130 §0 made the
 * column nullable and 131 made every commissioner verb NORMALISE a blank
 * reason to NULL, so the labels had no job left — and they had a cost:
 * League Home's activity section (Q66's second clause) renders a receipt's
 * reason when it has one, so a label would print as if the commissioner had
 * SAID "commissioner override" about every lineup he fixed, beside matchup,
 * roster, rename and settings rows that correctly print none (D365(3)).
 * They are REMOVED: the receipt is `reason IS NULL` and the §10.3 post has
 * no "— reason:" clause, the same as every other M6A surface.
 */

/** The request a Save makes — which verb. Pure, so the "no input is ever
 *  needed, and the second save is the same as the first" property is pinnable
 *  without a browser. There is deliberately NO `reason` member: nothing a
 *  future edit could populate from a text field. */
export type LineupSaveRequest =
  | { verb: 'commish_edit_lineup'; slotMap: Placement }
  | { verb: 'set_lineup'; slotMap: Placement }

/**
 * Decide the save. `overrideMode` wins over everything: while it is on the
 * commissioner is acting as this team's GM through the audited, lock-exempt
 * verb, whether or not the team is his own (§3(a) — any action, any team).
 *
 * NOTHING here reads a text field, and nothing here is stateful: the same
 * arguments always produce the same request, which is exactly the property the
 * shipped flow lacked (its second save waited on a Reason field the screen
 * never mentioned).
 */
export function lineupSaveRequest(args: { overrideMode: boolean; slotMap: Placement }): LineupSaveRequest {
  return { verb: args.overrideMode ? 'commish_edit_lineup' : 'set_lineup', slotMap: args.slotMap }
}

/**
 * Leaving the mode NEVER discards the draft — that is the bug class this
 * feature exists to end ("i just set the lineup for team 6, hit refresh and
 * it's unset again"). It does change what the draft is allowed to be, so the
 * consequence is SAID rather than left to be discovered at the next refusal.
 */
export function overrideExitCopy(unsavedPlacements: boolean): string {
  if (!unsavedPlacements) return 'Override mode off — you are back to ordinary manager rules.'
  return 'Override mode off — your unsaved placements are still here, but the kickoff locks apply again, so saving may be refused. Turn override mode back on to keep them.'
}

// ---------------------------------------------------------------------------
// The save's outcome (R779: `no_changes`, `rearranged` + `moved[]`)
// ---------------------------------------------------------------------------

/**
 * `commish_edit_lineup` (123) adds two keys to the settled document, and they
 * are the only place the write's SCORE consequence is said out loud:
 * `score_stale` is TRUE when the lineup moved and the score did not, and
 * `score_stale_reason` names which. `set_lineup` cannot produce them (it
 * cannot create the situation), so both are optional here.
 */
export interface ScoreConsequence {
  score_stale?: boolean
  score_stale_reason?: string | null
}

/** The reasons 123 can return, in the commissioner's words rather than the
 *  verb's. An unknown reason is still SAID — a new reason must never fall
 *  through into "Lineup saved." */
export function scoreStaleCopy(reason: string | null | undefined): string {
  if (reason === 'week_final')
    return 'the week is already final, so the standings and the matchup keep their existing score. Ask for a score correction if this edit should change it.'
  if (reason === 'stats_unstamped')
    return 'this week’s stats for one of the players you changed are not timestamped, so the re-score could not be queued. It will follow the next stats update — check the score after it lands.'
  return `the re-score could not be queued (${reason ?? 'reason not given'}). Check the score for this week.`
}

export function saveOutcomeCopy(
  result: Pick<SetLineupResult, 'no_changes' | 'rearranged' | 'moved' | 'flags'> & ScoreConsequence,
  nameOf: (playerId: string) => string,
  slotLabelOf: (key: string) => string,
): string {
  if (result.no_changes) return 'Nothing changed — this lineup was already set.'
  // THE SCORE ARM COMES FIRST among the "it saved" branches, and it is its own
  // sentence rather than a suffix: the whole purpose of `score_stale` is to
  // say that the write's consequence did NOT happen, and a client that renders
  // "Lineup saved." over it is CLAUDE.md's "never let 'nothing happened' mean
  // 'it worked'" committed in the UI (R971). `rebuild_team_week_results`
  // cannot repair it either (117:838-880 re-derives from matchups, never from
  // lineups), so nothing downstream will ever say it for us.
  if (result.score_stale === true) {
    const head =
      result.rearranged && result.moved.length > 0
        ? `Saved — we re-seated ${result.moved.length === 1 ? 'one placement' : `${result.moved.length} placements`} so every starter fits.`
        : 'Lineup saved.'
    return `${head} The SCORE did not follow: ${scoreStaleCopy(result.score_stale_reason)}`
  }
  if (result.rearranged && result.moved.length > 0) {
    const moves = result.moved
      .map((m) => `${nameOf(m.player_id)} → ${slotLabelOf(m.to)}${m.from ? ` (from ${slotLabelOf(m.from)})` : ''}`)
      .join(', ')
    return `Saved — we re-seated ${result.moved.length === 1 ? 'one placement' : `${result.moved.length} placements`} so every starter fits: ${moves}.`
  }
  // D592 (Chris 2026-10-18: "Injuries should not block roster moves and
  // users are not required to remove injured players from their lineups."):
  // a flagged starter (bye / OUT) is NOT re-announced on every save — that
  // toast repeated on each move, and it is wrong for a listed player who
  // plays. The warning lives on the player's row and the Lineup check card.
  return 'Lineup saved.'
}

/** R779: `locked_at` is the RECORD ("locks at"), never the lock. The
 *  component formats the instant (viewer-local, league TZ on hover — §16.4);
 *  this pins the words around it. */
export const NO_LOCK_RECORD_COPY = 'No starter has a kickoff on record yet.'
export function locksAtCopy(formattedInstant: string | null): string {
  if (!formattedInstant) return NO_LOCK_RECORD_COPY
  return `Locks from ${formattedInstant}`
}

