'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'

import { HealthTag } from '@/components/players/health-tag'
import { leagueCardContext } from '@/components/players/player-card-context'
import { PlayerLink } from '@/components/players/player-link'
import { PositionBadge } from '@/components/players/position-badge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Segment, SegmentItem } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAuth } from '@/hooks/use-auth'
import { POOL_WINDOW, useDraftPool } from '@/hooks/use-draft-pool'
import { useLeague, type LeagueDetail } from '@/hooks/use-league'
import { useLeaguePoolLive } from '@/hooks/use-league-pool'
import { useNflWeekGames } from '@/hooks/use-nfl-week-games'
import { useWholePoolValues } from '@/hooks/use-pool-values'
import { useSchedule } from '@/hooks/use-schedule'
import { useRostersLive } from '@/hooks/use-rosters'
import { useSubmitClaim } from '@/hooks/use-submit-claim'
import { tradeDeadlinePassed, useTradeDeadline } from '@/hooks/use-trade-deadline'
import { useAddDrop, type AddDropResult } from '@/hooks/use-transactions'
import type { RosterPlayer } from '@/lib/leagues/api/rosters-service'
import { deriveRosterSize } from '@/lib/leagues/settings/league-settings'
import type { WaiverWindowView } from '@/lib/leagues/waivers/waiver-window-view'
import { PROJ_TEXT } from '@/components/players/projected-points'
import { cn } from '@/lib/utils'

import { ClaimDialog } from './claim-dialog'

import { LockTag, TeamNameLink, LeaguePageTitle } from './league-cells'
import { currentWeekGamesOver, healthyIrAddTitle, healthyIrBlockers, healthyIrHeadline } from './healthy-ir-ops'
import { currentWeekOf, formatInstantWithDate, lockBadgeFor } from './lineup-editor-ops'
import { opponentOf } from './my-team-ops'
import {
  FREE_AGENT_LABEL,
  LOCKED_ADD_TITLE,
  LOCKED_DROP_TITLE,
  MOVE_NOTHING_COPY,
  NO_SEAT_COPY,
  ON_WAIVERS_LABEL,
  DEFAULT_POOL_SORT,
  filterPool,
  POOL_PAGE,
  poolCountCopy,
  POSITIONS,
  PROJ_MISSING_TITLE,
  VALUES_PROBLEM_COPY,
  nextSort,
  opponentText,
  pointsText,
  sortPoolRows,
  valueCells,
  valueWeekOf,
  type PoolSort,
  type PoolSortKey,
  type PoolValueCells,
  ROSTERED_ELSEWHERE_TITLE,
  SCOPE_LABELS,
  waiversAddTitle,
  emptyCopy,
  moveProblem,
  moveReadout,
  poolRows,
  rosterFill,
  type MoveIntent,
  type PoolPlayerRow,
  type PoolScope,
} from './players-page-ops'
import { ReconnectingBanner, STALE_LEAGUE_COPY, StaleDataBanner, StatusBanner } from './status-banners'
import { ProblemCard, problemCopy } from './team-page'
import { tradesHref } from './trades-ops'
import { FA_HOLD_TITLE, WAIVERS_PAUSED_COPY, faHoldUntil, pickupActions, windowLine } from './waiver-claims-ops'
import { acquireAction, acquireLabel } from '@/components/players/player-card-league-ops'

/**
 * Players / free agents — §16.1 `…/leagues/[id]/players`, §16.2
 * `free-agents-table` ("add/claim … locked 🔒 rows once a player's game
 * starts (the game-day lock — a RULE since v2.16.21, released at the week's
 * last game end)"), §12.19, §13.1 — M4 task L.D5.4 (PROGRESS D324).
 *
 * **Data, and who gates whom.** `useLeague` is the membership gate for the
 * whole page (the D316(4)/F249(a) posture). Three reads compose §12.19's
 * derived truth per player: the search WINDOW (`useDraftPool` — the draft
 * room's own server-backed player search: ADP-ordered, `ilike` + position
 * narrow the query, never a scan of a page — reused, not forked), the
 * ROSTERS route (who holds whom, with the tick's lock view joined —
 * `game_lock`, F241(d)) and the POOL rows (`useLeaguePoolLive` —
 * `free_agent` / `on_waivers` + `waivers_until` / `locked_in_game`, lazy).
 * The rosters and the pool JOIN the ONE `league:<id>` room (F233(a)) and
 * refetch on `league_rosters` / `transactions` / `league_player_pool`.
 *
 * **The client computes NO lock and NO eligibility.** The 🔒 is the tick's
 * VIEW through the lineup editor's `lockBadgeFor` (one reading across both
 * surfaces; the pool view is the CURRENT week's — F251(b), decided here:
 * no per-week arm on the client). A free agent with NO pool row shows no
 * 🔒 even if his game is on: the tick refreshes existing rows only, and
 * the add is refused by 113's own kickoff evaluation at transaction time —
 * which is what this page renders, VERBATIM (F227(f): the E32 message
 * names the kickoff and when the week clears; the waiver message names
 * `waivers_until`; the cap message names used/cap/week). A locked row's
 * button is disabled with the state's copy because the view says so, not
 * because the client decided anything; the server's answer still governs.
 * An `on_waivers` row's Add is NOT disabled (R894): the client cannot know
 * whether `waivers_until` has lapsed (no clock, and nothing flips the row
 * when it does — F229), and 113 ADMITS the lapsed add (FCFS, Q33) while
 * refusing the open one by name — so the button stays the server's call.
 *
 * **Never optimistic (§15.6 / F224 / F227).** A move is `useAddDrop`'s —
 * one `action_id` per submit — and the list re-reads on the answer either
 * way (the hook invalidates rosters + pool + feed on success, rosters +
 * pool on a refusal — D316(10a)). The result renders 113's stored payload
 * read out (`moveReadout`): the slot the add landed on, every lineup the
 * drop touched, where the dropped player went, the caps after.
 *
 * **Claims (M5 L.D2.13, F425):** every unowned row offers Claim beside Add
 * as the league's waiver WINDOW allows — the server's read (the league
 * detail's `waiver_window`, D414): during free agency Add alone; outside it
 * Claim first and Add still live with an advisory title (the window is not
 * refreshed while the page is open — R1220; a refused add names the next run
 * verbatim); with no window both, and the server answers. A database without
 * the claims (pre-149, `waivers_live: false` — R1219) shows no Claim. Claim
 * opens `ClaimDialog` (a FAAB bid or a priority claim, and an optional drop).
 * The team's claims are not on this page: they live in the Transactions panel
 * on My Team (`team-transactions-panel.tsx`, D492). A player on another roster offers
 * Trade — a link to the trade center's builder (L.D3.7). No button posts
 * nowhere.
 *
 * **§16.5.4:** skeleton · empty by reason (per scope, per search) · error-
 * with-retry (`ProblemCard`) · degraded (stale banner + last-good rows; the
 * reconnecting banner off the room). Mobile: the table scrolls inside its
 * own container; the page never scrolls sideways.
 */
export function PlayersPage({ leagueId }: { leagueId: string }) {
  const league = useLeague(leagueId)
  if (league.isPending) return <PlayersSkeleton />
  if (league.isError || !league.data) {
    return (
      <ProblemCard
        heading="Players"
        title="Couldn’t load this league."
        detail={problemCopy(league.error)}
        onRetry={() => league.refetch()}
        leagueId={null}
      />
    )
  }
  return <PlayersContent leagueId={leagueId} detail={league.data} />
}

function PlayersContent({ leagueId, detail }: { leagueId: string; detail: LeagueDetail }) {
  const { user } = useAuth()
  const myTeamId = detail.members.find((m) => m.user_id && m.user_id === user?.id)?.team_id ?? null
  const leagueTimeZone = detail.settings.draft.time_zone ?? null
  const [search, setSearch] = useState('')
  const [position, setPosition] = useState('')
  const [scope, setScope] = useState<PoolScope>('free_agents')
  const [intent, setIntent] = useState<MoveIntent>({ add: null, drop: null })

  const rosters = useRostersLive(leagueId)
  const pool = useLeaguePoolLive(leagueId)
  // League UX batch 5: the value columns — this week's projection and the
  // season's points under the league's own scoring (the server computes
  // them; this page only sorts and shows them), and this week's opponent.
  const schedule = useSchedule(leagueId)
  const scheduleWeeks = schedule.data?.weeks ?? []
  const valueWeek = valueWeekOf(scheduleWeeks)
  // F568 (D538): with a value week the list is the WHOLE active pool with
  // its values (one read), filtered and paged here — a sort by projection
  // ranks every player, not a 300-player ADP window. Before the league has
  // a schedule there are no values, and the draft room's server-searched
  // ADP window stands in (the count line says so).
  const whole = useWholePoolValues(leagueId, valueWeek)
  const wholeMode = valueWeek !== undefined
  const windowRead = useDraftPool(search, position, !wholeMode)
  const wholePlayers = whole.data?.players
  const players = useMemo(
    () =>
      wholeMode
        ? {
            data: wholePlayers ? filterPool(wholePlayers, position, search) : undefined,
            isPending: whole.isPending,
            isError: whole.isError,
            error: whole.error,
            refetch: whole.refetch,
          }
        : windowRead,
    [wholeMode, wholePlayers, position, search, whole.isPending, whole.isError, whole.error, whole.refetch, windowRead],
  )
  const move = useAddDrop(leagueId)
  const claim = useSubmitClaim(leagueId)
  // D481(n) (Chris 2026-10-03, "Always confirm first"): every + opens ONE
  // step — the add's confirm or the claim's (a FAAB claim's step is its bid)
  // — in the same dialog, so Add and Claim behave the same.
  const [acquire, setAcquire] = useState<{ row: PoolPlayerRow; kind: 'add' | 'claim' } | null>(null)
  const waiverWindow = detail.waiver_window ?? null
  const waiverType = detail.settings.waiver_type
  // R1219: a database without the claims (pre-149) — no Claim, no panel.
  const claimsLive = detail.waivers_live !== false
  // L.D3.12 (Q76 / Chris 2026-09-29): past the trade deadline there is no
  // Trade door on another roster's player — the server's `passed` (162);
  // loading / before 162 keeps the door (the verb still refuses).
  const tradeDeadline = useTradeDeadline(leagueId)
  const tradesClosed = tradeDeadlinePassed(tradeDeadline.data)
  const nextRunLocal = waiverWindow?.next_run_at ? formatInstantWithDate(waiverWindow.next_run_at, leagueTimeZone).local : null
  const line = windowLine(waiverWindow, detail.settings, (iso) => formatInstantWithDate(iso, leagueTimeZone).local)

  const values = whole
  const games = useNflWeekGames(detail.league.season, valueWeek)
  const [sort, setSort] = useState<PoolSort>(DEFAULT_POOL_SORT)

  const rows = useMemo(() => {
    const base = poolRows(players.data ?? [], rosters.data, pool.data ?? [], myTeamId, scope)
    return sortPoolRows(base, (id) => valueCells(values.byPlayer.get(id)), sort)
  }, [players.data, rosters.data, pool.data, myTeamId, scope, values.byPlayer, sort])
  // Paged: POOL_PAGE rows, then "Show more"; any filter or sort change
  // starts again at the top. The count line always says how many there are.
  const pageKey = `${search}|${position}|${scope}|${sort.key}:${sort.dir}`
  const [paging, setPaging] = useState({ key: pageKey, n: POOL_PAGE })
  const shownCount = Math.min(rows.length, paging.key === pageKey ? paging.n : POOL_PAGE)
  const visibleRows = useMemo(() => rows.slice(0, shownCount), [rows, shownCount])
  const valueColumns: ValueColumns | null =
    valueWeek === undefined
      ? null
      : {
          week: valueWeek,
          cells: (id) => valueCells(values.byPlayer.get(id)),
          opponent: (team) => opponentText(opponentOf(team, games.data ?? [])),
          sort,
          onSort: (key) => setSort((s) => nextSort(s, key)),
        }
  const myRosterTeam = rosters.data?.teams.find((t) => t.team_id === myTeamId)
  const myRoster = myRosterTeam?.roster
  const fill = rosterFill(myRoster, deriveRosterSize(detail.settings.roster_settings))
  // D593 (migration 205): a player who isn't IR-eligible in one of my IR
  // spots closes every + until he leaves it — said once above the table.
  const irWeek = currentWeekOf(scheduleWeeks)
  const irBlockers = healthyIrBlockers(myRoster ?? [], detail.settings.roster_settings.ir_slots, irWeek, currentWeekGamesOver(scheduleWeeks, irWeek))
  const irBlockTitle = healthyIrAddTitle(irBlockers)
  const irHeadline = healthyIrHeadline(irBlockers)

  const rostersProblem = rosters.isError ? rosters.error : null
  const poolProblem = pool.isError ? pool.error : null
  const reconnecting = rosters.connection === 'reconnecting' || pool.connection === 'reconnecting'
  const stale = (rostersProblem && rosters.data) || (poolProblem && pool.data)
  const loading = (rosters.isPending && !rosters.data) || (pool.isPending && !pool.data) || (players.isPending && !players.data)

  const header = (
    <LeaguePageTitle title="Players" />
  )

  const submit = () => {
    if (moveProblem(intent)) return
    move.submit({ teamId: myTeamId!, addPlayerId: intent.add?.player.id ?? null, dropPlayerId: intent.drop?.player_id ?? null })
  }
  const clear = () => {
    setIntent({ add: null, drop: null })
    setAcquire(null)
    move.reset()
  }
  // An add sent from the dialog answers in the move panel (its readout).
  const addSent = acquire?.kind === 'add' && move.data !== undefined

  return (
    <div className="flex flex-col gap-4">
      {header}

      {reconnecting && <ReconnectingBanner>Reconnecting — syncing this league…</ReconnectingBanner>}
      {stale && <StaleDataBanner>{STALE_LEAGUE_COPY}</StaleDataBanner>}
      {values.isError && (
        <StatusBanner tone="caution">
          <span data-values-problem>{VALUES_PROBLEM_COPY}</span>
        </StatusBanner>
      )}
      {waiverWindow?.paused && waiverWindow.waivers && (
        <StatusBanner tone="caution">
          <span data-waivers-paused>{WAIVERS_PAUSED_COPY}</span>
        </StatusBanner>
      )}
      {line && (
        <StatusBanner tone={line.tone}>
          <span data-waiver-window={waiverWindow?.why ?? ''}>{line.text}</span>
        </StatusBanner>
      )}
      {irHeadline && (
        <StatusBanner tone="negative">
          <span data-healthy-ir>
            <span className="text-negative-strong">{irHeadline}</span>{' '}
            {myTeamId && (
              <Link href={`/app/leagues/${leagueId}/team/${myTeamId}`} className="font-semibold underline underline-offset-2">
                Fix it on your team
              </Link>
            )}
          </span>
        </StatusBanner>
      )}

      {myTeamId ? (
        <MovePanel
          intent={intent}
          myRoster={myRoster ?? []}
          fill={fill}
          pending={move.isPending}
          result={move.data ?? null}
          refusal={move.isError && acquire === null ? (move.error instanceof Error ? move.error.message : 'The move was refused.') : null}
          leagueTimeZone={leagueTimeZone}
          onDrop={(player) => setIntent((i) => ({ ...i, drop: player }))}
          onClearAdd={() => setIntent((i) => ({ ...i, add: null }))}
          onSubmit={submit}
          onDone={clear}
        />
      ) : (
        <StatusBanner tone="neutral" className="text-n-3">
          {NO_SEAT_COPY}
        </StatusBanner>
      )}

      <ClaimDialog
        row={acquire && !addSent ? acquire.row : null}
        kind={acquire?.kind ?? 'claim'}
        needsDrop={fill.count >= fill.size}
        waiverType={waiverType}
        minBid={detail.settings.faab_min_bid}
        balance={myRosterTeam?.faab_balance ?? null}
        budget={detail.settings.faab_budget}
        roster={myRoster ?? []}
        nextRunLocal={nextRunLocal}
        pending={claim.isPending || move.isPending}
        refusal={
          acquire?.kind === 'add'
            ? move.isError
              ? move.error instanceof Error
                ? move.error.message
                : 'The move was refused.'
              : null
            : claim.isError
              ? claim.error instanceof Error
                ? claim.error.message
                : 'The claim was refused.'
              : null
        }
        result={acquire?.kind === 'claim' ? (claim.data ?? null) : null}
        onSubmit={({ bid, dropPlayerId }) => {
          if (!myTeamId || !acquire) return
          if (acquire.kind === 'add') {
            move.submit({ teamId: myTeamId, addPlayerId: acquire.row.player.id, dropPlayerId })
            return
          }
          claim.submit({ teamId: myTeamId, addPlayerId: acquire.row.player.id, dropPlayerId, ...(bid === undefined ? {} : { faabBid: bid }) })
        }}
        onClose={() => {
          setAcquire(null)
          claim.reset()
          move.reset()
        }}
      />

      <div className="flex flex-wrap items-center gap-2.5">
        <Input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search players"
          aria-label="Search players"
          className="w-full max-w-[272px]"
        />
        <Segment aria-label="Position">
          <SegmentItem active={position === ''} onClick={() => setPosition('')}>
            All
          </SegmentItem>
          {POSITIONS.map((p) => (
            <SegmentItem key={p} active={position === p} onClick={() => setPosition(p)}>
              {p === 'DEF' ? 'D/ST' : p}
            </SegmentItem>
          ))}
        </Segment>
        <Segment aria-label="Availability">
          {(Object.keys(SCOPE_LABELS) as PoolScope[]).map((s) => (
            <SegmentItem key={s} active={scope === s} onClick={() => setScope(s)} data-scope={s}>
              {SCOPE_LABELS[s]}
            </SegmentItem>
          ))}
        </Segment>
      </div>

      {loading ? (
        <TableSkeleton />
      ) : rostersProblem && !rosters.data ? (
        <ProblemCard heading="Players" title="Couldn’t load the rosters." detail={problemCopy(rostersProblem)} onRetry={() => rosters.refetch()} leagueId={leagueId} />
      ) : poolProblem && !pool.data ? (
        <ProblemCard heading="Players" title="Couldn’t load the player pool." detail={problemCopy(poolProblem)} onRetry={() => pool.refetch()} leagueId={leagueId} />
      ) : players.isError && !players.data ? (
        <ProblemCard
          heading="Players"
          title="Couldn’t load the player list."
          detail={players.error instanceof Error ? players.error.message : 'The players read failed.'}
          onRetry={() => players.refetch()}
          leagueId={leagueId}
        />
      ) : (
        <>
        <PoolTable
          leagueId={leagueId}
          rows={visibleRows}
          scope={scope}
          hadSearch={search.trim() !== '' || position !== ''}
          canAct={myTeamId !== null}
          intent={intent}
          leagueTimeZone={leagueTimeZone}
          waiverType={waiverType}
          waiverWindow={waiverWindow}
          nextRunLocal={nextRunLocal}
          claimsLive={claimsLive}
          tradesClosed={tradesClosed}
          irBlockTitle={irBlockTitle}
          faHoldHours={detail.settings.fa_hold_hours}
          values={valueColumns}
          pending={claim.isPending || move.isPending}
          onClaim={(row) => {
            claim.reset()
            move.reset()
            setAcquire({ row, kind: 'claim' })
          }}
          onAdd={(row) => {
            claim.reset()
            move.reset()
            setIntent({ add: null, drop: null })
            setAcquire({ row, kind: 'add' })
          }}
          onDrop={(player) => {
            move.reset()
            setIntent((i) => ({ ...i, drop: player }))
          }}
        />
        {rows.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-[12px] text-n-3" data-pool-count={`${shownCount}/${rows.length}`}>
              {poolCountCopy(shownCount, rows.length, wholeMode, POOL_WINDOW)}
            </span>
            {shownCount < rows.length && (
              <Button variant="stroke" size="sm" data-pool-more onClick={() => setPaging({ key: pageKey, n: shownCount + POOL_PAGE })}>
                Show more
              </Button>
            )}
          </div>
        )}
        </>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// The move panel — what will be sent, the answer as it came back
// ---------------------------------------------------------------------------

const NO_DROP = 'none'

export function MovePanel({
  intent,
  myRoster,
  fill,
  pending,
  result,
  refusal,
  leagueTimeZone,
  onDrop,
  onClearAdd,
  onSubmit,
  onDone,
}: {
  intent: MoveIntent
  myRoster: readonly RosterPlayer[]
  fill: { count: number; size: number }
  pending: boolean
  result: AddDropResult | null
  refusal: string | null
  leagueTimeZone: string | null
  onDrop: (player: RosterPlayer | null) => void
  onClearAdd: () => void
  onSubmit: () => void
  onDone: () => void
}) {
  const problem = moveProblem(intent)
  const idle = !intent.add && !intent.drop && !result && !refusal

  if (result) {
    const readout = moveReadout(result, (iso) => formatInstantWithDate(iso, leagueTimeZone).local)
    return (
      <Card data-move-result>
        <CardContent className="flex flex-col gap-2 px-card-pad py-3">
          <StatusBanner tone="accent">
            <strong>{readout.headline}</strong>
          </StatusBanner>
          <ul className="flex flex-col gap-0.5 text-[11px] font-medium text-n-3">
            {readout.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <span>
            <Button variant="stroke" size="sm" onClick={onDone}>
              Done
            </Button>
          </span>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card data-move-panel={idle ? 'idle' : 'armed'}>
      <CardHeader className="min-h-0 py-2.5">
        <CardTitle className="flex flex-1 items-center gap-2 text-[15px]">
          Roster move
          <span className="ml-auto text-[10px] font-semibold text-n-6">
            Your roster: <span className="fs-num">{fill.count}</span> of <span className="fs-num">{fill.size}</span>
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 px-card-pad py-3">
        {refusal && (
          <div className="flex flex-col items-start gap-2 rounded-xl bg-negative-soft px-3 py-2.5" role="alert" data-move-refusal>
            <p className="text-[11px] font-bold text-ink">That move was refused.</p>
            {/* VERBATIM — the server's own sentence names the player, the
                kickoff, the waiver instant or the cap (F227(f)). */}
            <p className="text-[11px] font-medium text-ink">{refusal}</p>
            <Button variant="stroke" size="sm" onClick={onDone}>
              Dismiss
            </Button>
          </div>
        )}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="flex flex-col gap-1 text-[10px] font-semibold text-n-6">
            Add
            <div className="flex h-input items-center gap-2 rounded-md bg-surface-sunken px-2.5 text-[11px] font-medium text-ink" data-move-add={intent.add?.player.id ?? ''}>
              {intent.add ? (
                <>
                  <PositionBadge position={intent.add.player.position} size="sm" />
                  <span className="min-w-0 flex-1 truncate">{intent.add.player.full_name}</span>
                  <button type="button" className="text-[10px] font-semibold text-accent transition-colors hover:text-accent-strong" onClick={onClearAdd} aria-label="Clear the add">
                    Clear
                  </button>
                </>
              ) : (
                <span className="text-n-6">Pick a free agent below</span>
              )}
            </div>
          </div>
          <label className="flex flex-col gap-1 text-[10px] font-semibold text-n-6">
            Drop
            <Select value={intent.drop?.player_id ?? NO_DROP} onValueChange={(v) => onDrop(v === NO_DROP ? null : (myRoster.find((p) => p.player_id === v) ?? null))}>
              <SelectTrigger data-move-drop={intent.drop?.player_id ?? ''}>
                <SelectValue placeholder="No drop" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_DROP}>No drop</SelectItem>
                {myRoster.map((p) => {
                  const lock = lockBadgeFor(p.game_lock, true)
                  return (
                    <SelectItem key={p.player_id} value={p.player_id} disabled={lock.locked} title={lock.locked ? LOCKED_DROP_TITLE : undefined}>
                      {p.position} · {p.full_name}
                      {lock.locked ? ' 🔒' : ''}
                    </SelectItem>
                  )
                })}
              </SelectContent>
            </Select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="blue" size="md" shadow disabled={pending || problem !== null} onClick={onSubmit} data-move-submit>
            {pending ? 'Sending…' : 'Make move'}
          </Button>
          {!idle && (
            <Button variant="stroke" size="sm" onClick={onDone} disabled={pending}>
              Cancel
            </Button>
          )}
          <span className="text-[10px] font-medium text-n-6">{problem ?? 'The server checks the lock, the roster and the caps — its answer is what you see.'}</span>
        </div>
        {idle && problem === MOVE_NOTHING_COPY && null}
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// The table — §12.19's derived truth per row, the 🔒 from the view
// ---------------------------------------------------------------------------

export function PoolTable({
  leagueId,
  rows,
  scope,
  hadSearch,
  canAct,
  intent,
  leagueTimeZone,
  waiverType = 'faab',
  waiverWindow = null,
  nextRunLocal = null,
  claimsLive = true,
  tradesClosed = false,
  irBlockTitle = null,
  faHoldHours = 0,
  values = null,
  pending = false,
  onAdd,
  onDrop,
  onClaim = () => {},
}: {
  leagueId: string
  rows: readonly PoolPlayerRow[]
  scope: PoolScope
  hadSearch: boolean
  canAct: boolean
  intent: MoveIntent
  leagueTimeZone: string | null
  /** L.D2.13: the league's waiver type and the server's window (null = unread). */
  waiverType?: string
  waiverWindow?: WaiverWindowView | null
  nextRunLocal?: string | null
  /** R1219: false = no claim verb on this database (pre-149). */
  claimsLive?: boolean
  /** L.D3.12: the trade deadline has passed (the server's word) — no Trade door. */
  tradesClosed?: boolean
  /** D593: my team has a player who isn't IR-eligible in an IR spot — every + is closed with this reason. */
  irBlockTitle?: string | null
  faHoldHours?: number
  /** League UX batch 5: the value columns (null = no schedule yet — hidden). */
  values?: ValueColumns | null
  /** R1480: an add or claim is in flight — every + is off until it answers. */
  pending?: boolean
  onAdd: (row: PoolPlayerRow) => void
  onDrop: (player: RosterPlayer) => void
  onClaim?: (row: PoolPlayerRow) => void
}) {
  if (rows.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 px-6 py-10 text-center">
          <Icon name="search" size={18} className="text-n-6" />
          <p className="max-w-md text-[11px] font-medium text-n-6" data-empty={scope}>
            {emptyCopy(scope, hadSearch)}
          </p>
        </CardContent>
      </Card>
    )
  }
  return (
    <div className="overflow-x-auto rounded-2xl border border-n-4 bg-white" data-pool-table>
      <Table>
        <TableHeader>
          <TableRow>
            {/* v7 players table: the Player column stays put while the stats scroll. */}
            <TableHead className="sticky left-0 z-[2] bg-surface-sunken pl-4">Player</TableHead>
            {values && (
              <>
                <TableHead title={`Week ${values.week} opponent`}>Opp</TableHead>
                <SortHead label="Proj" title={`Projected points, week ${values.week} — your league’s scoring`} sortKey="proj" values={values} />
                <SortHead label="Pts" title="Points this season before this week — your league’s scoring" sortKey="season" values={values} />
                <SortHead label="Avg" title="Points per game played this season" sortKey="avg" values={values} />
              </>
            )}
            <TableHead>Status</TableHead>
            <TableHead>Availability</TableHead>
            {canAct && <TableHead className="text-right">Move</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const selected = intent.add?.player.id === row.player.id || intent.drop?.player_id === row.player.id
            return (
              <TableRow
                key={row.player.id}
                data-pool-row={row.player.id}
                data-availability={row.availability.kind}
                data-locked={row.lock.locked || undefined}
                className={cn('lift-row group', selected && 'bg-accent-soft hover:bg-accent-soft')}
              >
                <TableCell className={cn('sticky left-0 z-[1] pl-4 transition-colors', selected ? 'bg-accent-soft' : 'bg-white group-hover:bg-surface-sunken')}>
                  <span className="flex items-center gap-2.5">
                    <PositionBadge position={row.player.position} size="sm" />
                    <span className="flex min-w-0 flex-col">
                      <PlayerLink playerId={row.player.id} name={row.player.full_name} context={leagueCardContext(leagueId)} className="text-[11px] font-semibold text-ink" />
                      <span className="flex items-center gap-1.5 text-[10px] font-medium text-n-6">
                        {row.player.team ?? '—'}
                        <HealthTag status={row.player.status} />
                      </span>
                    </span>
                  </span>
                </TableCell>
                {values && <ValueCellsRow row={row} values={values} />}
                <TableCell>
                  {row.lock.locked ? (
                    <LockTag label="locked" title={row.lock.until ? `Locked until ${formatInstantWithDate(row.lock.until, leagueTimeZone).local}` : row.lock.copy} data-lock />
                  ) : (
                    <span className="text-[11px] text-n-6">—</span>
                  )}
                </TableCell>
                <TableCell>
                  <AvailabilityCell
                    leagueId={leagueId}
                    row={row}
                    leagueTimeZone={leagueTimeZone}
                    faHoldHours={faHoldHours}
                    evaluatedAt={waiverWindow?.evaluated_at ?? null}
                  />
                </TableCell>
                {canAct && (
                  <TableCell className="text-right">
                    <MoveButton
                      leagueId={leagueId}
                      row={row}
                      leagueTimeZone={leagueTimeZone}
                      waiverType={waiverType}
                      waiverWindow={waiverWindow}
                      nextRunLocal={nextRunLocal}
                      claimsLive={claimsLive}
                      tradesClosed={tradesClosed}
                      irBlockTitle={irBlockTitle}
                      pending={pending}
                      onAdd={onAdd}
                      onDrop={onDrop}
                      onClaim={onClaim}
                    />
                  </TableCell>
                )}
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

/** What the table needs to show the value columns — the page builds it. */
export interface ValueColumns {
  week: number
  cells: (playerId: string) => PoolValueCells
  opponent: (nflTeam: string | null) => string
  sort: PoolSort
  onSort: (key: PoolSortKey) => void
}

/** A sortable header — the Research table's: the sorted column tinted
 *  accent with its direction arrow. */
function SortHead({ label, title, sortKey, values }: { label: string; title: string; sortKey: PoolSortKey; values: ValueColumns }) {
  const active = values.sort.key === sortKey
  return (
    <TableHead
      className={cn('whitespace-nowrap text-right', active && 'text-accent')}
      aria-sort={active ? (values.sort.dir === 'desc' ? 'descending' : 'ascending') : undefined}
      data-sort-col={sortKey}
    >
      <button
        type="button"
        onClick={() => values.onSort(sortKey)}
        title={title}
        className={cn('inline-flex w-full items-center justify-end gap-1 transition-colors hover:text-accent', active && 'text-accent')}
      >
        <span>{label}</span>
        {active && <Icon name="arrow-bottom" size={10} className={cn(values.sort.dir === 'asc' && 'rotate-180')} />}
      </button>
    </TableHead>
  )
}

function ValueCellsRow({ row, values }: { row: PoolPlayerRow; values: ValueColumns }) {
  const c = values.cells(row.player.id)
  // v7 (the Research table): the sorted column reads as the primary stat — semibold ink, no tint.
  const tint = (key: PoolSortKey) => cn('fs-num whitespace-nowrap text-right text-[11px] font-medium', values.sort.key === key && 'font-semibold')
  return (
    <>
      <TableCell className="fs-num whitespace-nowrap text-[11px] font-medium text-n-2" data-cell="opp">
        {values.opponent(row.player.team)}
      </TableCell>
      <TableCell className={tint('proj')} data-cell="proj" title={c.proj === null ? PROJ_MISSING_TITLE : undefined}>
        <span className={c.proj === null ? 'text-n-6' : cn('font-semibold', PROJ_TEXT)}>{pointsText(c.proj)}</span>
      </TableCell>
      <TableCell className={tint('season')} data-cell="season">
        <span className={c.season === null ? 'text-n-6' : 'text-n-2'}>{pointsText(c.season)}</span>
      </TableCell>
      <TableCell className={tint('avg')} data-cell="avg" title={c.games > 0 ? `${c.games} game${c.games === 1 ? '' : 's'}` : undefined}>
        <span className={c.avg === null ? 'text-n-6' : 'text-n-2'}>{pointsText(c.avg)}</span>
      </TableCell>
    </>
  )
}

function AvailabilityCell({
  leagueId,
  row,
  leagueTimeZone,
  faHoldHours,
  evaluatedAt,
}: {
  leagueId: string
  row: PoolPlayerRow
  leagueTimeZone: string | null
  faHoldHours: number
  evaluatedAt: string | null
}) {
  const a = row.availability
  if (a.kind === 'free_agent') return <Badge variant="stroke-green">{FREE_AGENT_LABEL}</Badge>
  if (a.kind === 'on_waivers') {
    const until = formatInstantWithDate(a.until, leagueTimeZone)
    return (
      <span className="flex flex-wrap items-center gap-1.5">
        <Badge variant="yellow" title={waiversAddTitle(until.local)}>
          {ON_WAIVERS_LABEL}
        </Badge>
        <span className="fs-num text-[10px] font-medium text-n-6" title={until.title ?? undefined}>
          until {until.local}
        </span>
      </span>
    )
  }
  // The holder links to that team's own page (the row's Trade button is the
  // other door) — and `teamId` is non-nullable on this branch.
  // The accent stays the call site's; the link adds only its underline.
  // §16.5.2's `fa_hold` chip on the viewer's own fresh pickup — the stored
  // pickup instant + the hold, against the SERVER's instant (no clock here).
  const holdUntil = a.mine && row.roster ? faHoldUntil(row.roster, faHoldHours, evaluatedAt) : null
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <span className={cn('text-[11px] font-medium', a.mine ? 'font-semibold text-accent-deep' : 'text-ink')} title={a.mine ? undefined : ROSTERED_ELSEWHERE_TITLE}>
        <TeamNameLink name={a.mine ? 'Your team' : a.teamName} leagueId={leagueId} teamId={a.teamId} />
      </span>
      {holdUntil && (
        <Badge variant="stroke" title={FA_HOLD_TITLE} data-fa-hold={holdUntil}>
          Hold until {formatInstantWithDate(holdUntil, leagueTimeZone).local}
        </Badge>
      )}
    </span>
  )
}

/** The action per row: Drop for the viewer's own player (disabled by the
 *  view's lock), nothing for another roster's, and for an UNOWNED player Add
 *  and / or Claim as `pickupActions` decides from the server's window (F425)
 *  — and Trade (a link to the builder, L.D3.7) for another roster's player
 *  — each disabled only by the view's lock or the window, with the reason in
 *  its title. Never a button that posts nowhere. */
function MoveButton({
  leagueId,
  row,
  leagueTimeZone,
  waiverType,
  waiverWindow,
  nextRunLocal,
  claimsLive,
  tradesClosed,
  irBlockTitle,
  pending,
  onAdd,
  onDrop,
  onClaim,
}: {
  leagueId: string
  row: PoolPlayerRow
  leagueTimeZone: string | null
  waiverType: string
  waiverWindow: WaiverWindowView | null
  nextRunLocal: string | null
  claimsLive: boolean
  tradesClosed: boolean
  irBlockTitle: string | null
  pending: boolean
  onAdd: (row: PoolPlayerRow) => void
  onDrop: (player: RosterPlayer) => void
  onClaim: (row: PoolPlayerRow) => void
}) {
  const a = row.availability
  if (a.kind === 'rostered') {
    // L.D3.7: another team's player — the door to the trade builder, toward
    // his team with him picked (§16.5.2: "player row → propose"). L.D3.12:
    // none past the trade deadline. 174 fix round (R1410, D463): none toward
    // a team with no manager — nobody could answer the offer.
    if (!a.mine) {
      if (tradesClosed || !a.managed) return null
      return (
        <Button variant="stroke" size="sm" asChild title={ROSTERED_ELSEWHERE_TITLE}>
          <Link href={tradesHref(leagueId, { teamId: a.teamId, playerId: row.player.id })} data-action="trade">
            Trade
          </Link>
        </Button>
      )
    }
    // F692 (Chris 2026-10-21): "Drop" while he is droppable — not while he is
    // locked for the week (the tick's lock view, the server's drop lock): no
    // Drop then; the row's lock badge says why. Soft red tint, red words.
    if (row.lock.locked) return null
    return (
      <Button variant="destructive" size="sm" className="bg-negative-soft" onClick={() => onDrop(rosterPlayerOf(row))} data-action="drop">
        Drop
      </Button>
    )
  }
  const waiversTitle = a.kind === 'on_waivers' ? waiversAddTitle(formatInstantWithDate(a.until, leagueTimeZone).local) : undefined
  const actions = pickupActions(row, { waiverType, window: waiverWindow, addTitle: waiversTitle, lockedAddTitle: LOCKED_ADD_TITLE, nextRunLocal, claimsLive, irBlockTitle })
  // D481 (Chris 2026-10-03): ONE "+" — it runs the add or the claim the
  // league's rules allow right now; closed, it says why (supersedes R1220's
  // live-Add-with-a-title here).
  const acq = acquireAction(row, actions.add, actions.claim, waiverWindow)
  // R1481: a closed + is named for why it is closed, not "Add X".
  const label = acquireLabel(acq.kind, row.player.full_name, acq.disabled ? acq.title : undefined)
  return (
    <Button
      variant="green"
      size="icon-sm"
      disabled={acq.disabled || pending}
      aria-label={label}
      title={acq.disabled ? acq.title : label}
      onClick={() => (acq.kind === 'claim' ? onClaim(row) : onAdd(row))}
      data-action="acquire"
      data-acquire={acq.kind}
    >
      <Icon name="plus" size={13} />
    </Button>
  )
}

/** The roster-route shape the drop needs, from a pool row (a rostered row's
 *  player identity is the same `players` row the rosters route joined). */
function rosterPlayerOf(row: PoolPlayerRow): RosterPlayer {
  return {
    player_id: row.player.id,
    full_name: row.player.full_name,
    position: row.player.position,
    nfl_team: row.player.team,
    status: row.player.status,
    bye_week: null,
    slot_key: null,
    acquisition_type: null,
    acquisition_cost: null,
    ir_placed_week: null,
    ir_lock_until_week: null,
    acquired_at: null,
    pool_state: row.poolState,
    game_lock: row.lock.locked ? (row.lock.until ? { state: 'locked_until', until: row.lock.until } : { state: 'locked_release_unrecorded', until: null }) : { state: 'unlocked', until: null },
  }
}

// ---------------------------------------------------------------------------
// States (§16.5.4)
// ---------------------------------------------------------------------------

function PlayersSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <LeaguePageTitle title="Players" />
      <Skeleton className="h-24 rounded-2xl" />
      <Skeleton className="h-tab w-80 rounded-pill" />
      <TableSkeleton />
    </div>
  )
}

function TableSkeleton() {
  return (
    <div className="flex flex-col gap-2" data-skeleton="pool-table">
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="h-9 rounded-md bg-surface-control" />
      ))}
    </div>
  )
}
