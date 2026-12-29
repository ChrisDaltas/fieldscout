'use client'

import { type ReactNode, useState } from 'react'

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Segment, SegmentItem } from '@/components/ui/tabs'
import type {
  GameLogRow,
  PlayedSeason,
  PlayerStatsPlayer,
  PlayerStatsResponse,
  ProjectedSeason,
  StatTotals,
} from '@/hooks/use-player-stats'
import { statusChip } from '@/components/players/player-detail-header'
import { formatAge, formatHeight } from '@/components/players/player-page-ops'
import { PROJ_TEXT } from '@/components/players/projected-points'
import { cn } from '@/lib/utils'

type View = 'fantasy' | 'nfl'

/** A points value, or the dash for a game or season that can't be scored. */
const pointsText = (value: number | null) => (value === null ? '–' : value.toFixed(1))

// =============================================================================
// Stats — the three season cards with a Fantasy / NFL toggle
// =============================================================================

/** Which season cards have something in them. */
export function seasonsWithNumbers({ current, last, projection }: PlayerStatsResponse['seasons']) {
  const projected = {
    pace: current.gamesPlayed > 0,
    last_season: last.gamesPlayed > 0,
    projections: !!projection.fantasy.ppr || !!projection.fantasy.standard,
  }
  return { current: current.gamesPlayed > 0, projection: projected[projection.basis], last: last.gamesPlayed > 0 }
}

/** On his page (`onPage`) it opens on his NFL stats, since the career table
 *  above has the points, and leaves out a season with nothing in it. */
export function StatsPanel({ data, onPage = false }: { data: PlayerStatsResponse; onPage?: boolean }) {
  const [view, setView] = useState<View>(onPage ? 'nfl' : 'fantasy')
  const { current, last, projection } = data.seasons
  const position = data.player.position
  const has = seasonsWithNumbers(data.seasons)
  const show = (key: keyof typeof has, card: ReactNode) => (!onPage || has[key]) && card

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <ViewToggle view={view} onChange={setView} />
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {show('current', <SeasonCard label={`${current.season} season`} season={current} view={view} position={position} />)}
        {show('projection', <SeasonCard label={`${projection.season} projected`} season={projection} view={view} position={position} />)}
        {show('last', <SeasonCard label={`${last.season} season`} season={last} view={view} position={position} />)}
      </div>
    </div>
  )
}

// =============================================================================
// Game log — weekly rows with performance-colored fantasy chips
// =============================================================================

export function GameLogPanel({ data }: { data: PlayerStatsResponse }) {
  const [view, setView] = useState<View>('fantasy')
  const rows = data.gameLog
  const { current } = data.seasons
  const ppg = current.gamesPlayed > 0 && current.fantasy.ppr !== null ? current.fantasy.ppr / current.gamesPlayed : 0
  const position = data.player.position

  if (rows.length === 0) {
    return (
      <p className="rounded-xl bg-surface-sunken p-5 text-center text-[11px] font-semibold text-n-3">
        No game log yet for the current season.
      </p>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <ViewToggle view={view} onChange={setView} />
      </div>
      {view === 'fantasy' ? (
        <FantasyGameLog rows={rows} ppg={ppg} />
      ) : (
        <NflGameLog rows={rows} position={position} />
      )}
    </div>
  )
}

/**
 * Color a weekly fantasy score relative to the player's own season average —
 * positive for a hit week, negative for a bust, caution in between (football
 * semantic fills, ink text).
 */
function performanceChip(ppr: number | null, ppg: number): string {
  if (ppr === null || ppg <= 0) return 'bg-n-4'
  const ratio = ppr / ppg
  if (ratio >= 1.15) return 'bg-positive'
  if (ratio <= 0.6) return 'bg-negative'
  return 'bg-caution'
}

function FantasyGameLog({ rows, ppg }: { rows: GameLogRow[]; ppg: number }) {
  return (
    <div className="overflow-hidden rounded-xl bg-white shadow-panel">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Wk</TableHead>
            <TableHead className="text-right">PPR</TableHead>
            <TableHead className="text-right">Std</TableHead>
            <TableHead className="text-right">Source</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.week}>
              <TableCell className="fs-num font-bold">Wk {row.week}</TableCell>
              <TableCell className="text-right">
                <span
                  className={cn(
                    'fs-num inline-block min-w-[3rem] rounded px-1.5 py-px text-right text-[11px] font-bold text-ink',
                    performanceChip(row.fantasy.ppr, ppg),
                  )}
                >
                  {pointsText(row.fantasy.ppr)}
                </span>
              </TableCell>
              <TableCell className="fs-num text-right">
                {pointsText(row.fantasy.standard)}
              </TableCell>
              <TableCell className="text-right">
                <span className="fs-overline text-n-3">
                  {row.source === 'mock' ? 'preview' : (row.source ?? 'live')}
                </span>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function NflGameLog({ rows, position }: { rows: GameLogRow[]; position: string }) {
  const cols = positionColumns(position)
  return (
    <div className="overflow-hidden rounded-xl bg-white shadow-panel">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Wk</TableHead>
            {cols.map((c) => (
              <TableHead key={c.label} className="text-right">
                {c.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.week}>
              <TableCell className="fs-num font-bold">Wk {row.week}</TableCell>
              {cols.map((c) => (
                <TableCell key={c.label} className="fs-num text-right">
                  {c.render(row.stats)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

// =============================================================================
// Bio
// =============================================================================

/**
 * His profile facts. The card shows every one, with a dash for what we don't
 * have. `onPage` (his page) shows only what is on file, leaves out a status its
 * header already carries, and adds his 40-yard dash time (`forty`).
 */
export function BioPanel({
  player,
  today = new Date(),
  onPage = false,
  forty,
}: {
  player: PlayerStatsPlayer
  today?: Date
  onPage?: boolean
  forty?: number
}) {
  // No draft data ≠ undrafted in this dataset — show "—" rather than guessing.
  const pick = player.draft_pick != null ? `, Pick ${player.draft_pick}` : ''
  const round = player.draft_round != null ? ` · Rd ${player.draft_round}${pick}` : ''
  const facts: { label: string; value: string | null }[] = [
    { label: 'Height', value: formatHeight(player.height) },
    { label: 'Weight', value: player.weight != null ? `${player.weight} lb` : null },
    { label: 'Age', value: formatAge(player.birth_date, today) },
    { label: 'College', value: player.college },
    { label: 'Drafted', value: player.draft_year != null ? `${player.draft_year}${round}` : null },
    { label: 'Experience', value: player.experience_years > 0 ? `${player.experience_years} yr` : 'Rookie' },
    { label: 'Jersey', value: player.jersey_number != null ? `#${player.jersey_number}` : null },
    { label: 'Status', value: player.status },
    { label: 'Bye week', value: player.bye_week != null ? `Week ${player.bye_week}` : null },
  ]
  const isDefense = player.position === 'DEF' || player.position === 'DST'
  if (onPage && forty !== undefined) facts.push({ label: '40 time', value: `${forty.toFixed(2)}s` })
  const inHeader = player.status === 'Active' || statusChip(player.status) !== undefined
  const shown = onPage
    ? facts.filter((f) => f.value !== null && !(f.label === 'Status' && inHeader) && !(isDefense && f.label === 'Experience'))
    : facts
  if (shown.length === 0) return <p className="text-[11px] font-medium text-n-6">Nothing on file yet.</p>
  return (
    <div className={cn('grid grid-cols-2 gap-2', onPage ? 'sm:grid-cols-4' : 'sm:grid-cols-3')} data-player-bio>
      {shown.map((f) => (
        <Stat key={f.label} label={f.label} value={f.value ?? '—'} />
      ))}
    </div>
  )
}

// =============================================================================
// Shared building blocks
// =============================================================================

export function SeasonCard({
  label,
  season,
  view,
  position,
}: {
  label: string
  season: PlayedSeason | ProjectedSeason
  view: View
  position: string
}) {
  const basis = 'basis' in season ? season.basis : null
  return (
    <div
      className={cn(
        'rounded-2xl border bg-white p-3.5',
        // Projected card takes the quieter grey border; real seasons get ink.
        'border-n-4',
      )}
    >
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <p className="fs-overline text-n-3">{label}</p>
        {basis === 'last_season' && (
          <span className="fs-num text-[10px] font-medium text-n-3">
            basis: {season.season - 1}
          </span>
        )}
        {basis === 'projections' && (
          <span className="fs-num text-[10px] font-medium text-n-3">
            basis: projections
          </span>
        )}
      </div>
      {view === 'fantasy' ? (
        <FantasyBlock season={season} />
      ) : (
        <NflBlock totals={season.totals} position={position} />
      )}
      {'gamesPlayed' in season && (
        <p className="mt-3 text-[10px] font-medium text-n-3">
          <span className="fs-num">{season.gamesPlayed}</span> game
          {season.gamesPlayed === 1 ? '' : 's'}
        </p>
      )}
    </div>
  )
}

function FantasyBlock({ season }: { season: PlayedSeason | ProjectedSeason }) {
  const ppr = season.fantasy.ppr
  const games = 'gamesPlayed' in season ? season.gamesPlayed : null
  return (
    <div className="space-y-2">
      <div className="flex items-baseline gap-2">
        <span className={cn('fs-num text-[24px] font-bold leading-none', games === null ? PROJ_TEXT : 'text-ink')}>
          {pointsText(season.fantasy.ppr)}
        </span>
        <span className="text-[11px] font-semibold text-n-3">PPR</span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <Stat label="Standard" value={pointsText(season.fantasy.standard)} />
        {games !== null && <Stat label="PPR / game" value={pointsText(ppr === null ? null : games > 0 ? ppr / games : 0)} />}
      </div>
    </div>
  )
}

interface StatField {
  label: string
  value: number | null | undefined
}

function getNflFields(totals: StatTotals, position: string): StatField[] {
  if (position === 'QB') {
    return [
      { label: 'Pass yds', value: totals.pass_yards },
      { label: 'Pass TD', value: totals.pass_tds },
      { label: 'INT', value: totals.interceptions },
      { label: 'Comp / att', value: null },
      { label: 'Rush yds', value: totals.rush_yards },
      { label: 'Rush TD', value: totals.rush_tds },
    ]
  }
  if (position === 'RB') {
    return [
      { label: 'Rush att', value: totals.rush_attempts },
      { label: 'Rush yds', value: totals.rush_yards },
      { label: 'Rush TD', value: totals.rush_tds },
      { label: 'Tgt', value: totals.targets },
      { label: 'Rec', value: totals.receptions },
      { label: 'Rec yds', value: totals.receiving_yards },
    ]
  }
  if (position === 'WR' || position === 'TE') {
    return [
      { label: 'Tgt', value: totals.targets },
      { label: 'Rec', value: totals.receptions },
      { label: 'Rec yds', value: totals.receiving_yards },
      { label: 'Rec TD', value: totals.receiving_tds },
      { label: 'Rush yds', value: totals.rush_yards },
      { label: 'Rush TD', value: totals.rush_tds },
    ]
  }
  if (position === 'K') {
    return [
      { label: 'FG made', value: totals.fg_made },
      { label: 'FG att', value: totals.fg_attempted },
      { label: 'XP made', value: totals.xp_made },
    ]
  }
  // DEF
  return [
    { label: 'Sacks', value: totals.def_sacks },
    { label: 'INT', value: totals.def_interceptions },
    { label: 'TD', value: totals.def_tds },
  ]
}

function NflBlock({ totals, position }: { totals: StatTotals; position: string }) {
  // A projected line may lack a stat (no attempts, say): no 0 for it.
  const fields = getNflFields(totals, position).filter((f) => (f.label === 'Comp / att' ? totals.pass_attempts : f.value) != null)
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {fields.map((field) => (
        <Stat
          key={field.label}
          label={field.label}
          value={
            field.label === 'Comp / att'
              ? `${totals.pass_completions ?? 0} / ${totals.pass_attempts ?? 0}`
              : Number(field.value ?? 0).toLocaleString('en-US')
          }
        />
      ))}
    </div>
  )
}

/** Hairline stat cell — overline label over a mono value. */
export function Stat({
  label,
  value,
}: {
  label: string
  value: string | number
}) {
  return (
    <div className="rounded-lg bg-surface-sunken px-2 py-1.5">
      <p className="fs-overline truncate text-n-3">{label}</p>
      <p className="fs-num text-[13px] font-bold">{value}</p>
    </div>
  )
}

/**
 * Fantasy / NFL — the **label-only** variation of the shared segmented control
 * (`ui/tabs.tsx`). It was hand-rolled with its own near-copy of the same
 * treatment (`hover:bg-n-4` rather than the `accent-soft` wash, `font-bold`
 * rather than bold), which is one of the four looks Chris asked to collapse
 * into one (2026-08-11).
 *
 * A `Segment` and not a Radix `Tabs`: the panels it switches are rendered by
 * this component's callers, above and outside the toggle, so there is no
 * sibling `tabpanel` to associate.
 */
function ViewToggle({ view, onChange }: { view: View; onChange: (v: View) => void }) {
  return (
    <Segment aria-label="Stat view">
      <SegmentItem active={view === 'fantasy'} onClick={() => onChange('fantasy')}>
        Fantasy
      </SegmentItem>
      <SegmentItem active={view === 'nfl'} onClick={() => onChange('nfl')}>
        NFL
      </SegmentItem>
    </Segment>
  )
}

interface LogColumn {
  label: string
  render: (stats: StatTotals) => string
}

const num = (v: number | null | undefined) => Number(v ?? 0).toLocaleString('en-US')

/**
 * Weekly NFL stat columns by position — passing detail incl. CMP% and sacks
 * for QBs, rushing + receiving splits for skill positions.
 */
function positionColumns(position: string): LogColumn[] {
  if (position === 'QB') {
    return [
      { label: 'Att', render: (s) => num(s.pass_attempts) },
      { label: 'Yd', render: (s) => num(s.pass_yards) },
      { label: 'TD', render: (s) => num(s.pass_tds) },
      {
        label: 'Cmp%',
        render: (s) => {
          const att = Number(s.pass_attempts ?? 0)
          if (att === 0) return '—'
          return `${((Number(s.pass_completions ?? 0) / att) * 100).toFixed(1)}%`
        },
      },
      { label: 'INT', render: (s) => num(s.interceptions) },
      { label: 'Sack', render: (s) => num(s.sacks_taken) },
      { label: 'Car', render: (s) => num(s.rush_attempts) },
      { label: 'Rush yd', render: (s) => num(s.rush_yards) },
      { label: 'Rush TD', render: (s) => num(s.rush_tds) },
    ]
  }
  if (position === 'RB') {
    return [
      { label: 'Car', render: (s) => num(s.rush_attempts) },
      { label: 'Yd', render: (s) => num(s.rush_yards) },
      { label: 'TD', render: (s) => num(s.rush_tds) },
      { label: 'Tgt', render: (s) => num(s.targets) },
      { label: 'Rec', render: (s) => num(s.receptions) },
      { label: 'Rec yd', render: (s) => num(s.receiving_yards) },
      { label: 'Rec TD', render: (s) => num(s.receiving_tds) },
    ]
  }
  if (position === 'WR' || position === 'TE') {
    return [
      { label: 'Tgt', render: (s) => num(s.targets) },
      { label: 'Rec', render: (s) => num(s.receptions) },
      { label: 'Yd', render: (s) => num(s.receiving_yards) },
      { label: 'TD', render: (s) => num(s.receiving_tds) },
      { label: 'Rush yd', render: (s) => num(s.rush_yards) },
      { label: 'Rush TD', render: (s) => num(s.rush_tds) },
    ]
  }
  if (position === 'K') {
    return [
      { label: 'FGM', render: (s) => num(s.fg_made) },
      { label: 'FGA', render: (s) => num(s.fg_attempted) },
      { label: 'XPM', render: (s) => num(s.xp_made) },
    ]
  }
  return [
    { label: 'Sk', render: (s) => num(s.def_sacks) },
    { label: 'INT', render: (s) => num(s.def_interceptions) },
    { label: 'TD', render: (s) => num(s.def_tds) },
  ]
}

// ---------------------------------------------------------------------------
// Overview — weekly points bar list from the existing game log data
// ---------------------------------------------------------------------------

/** Shared by the card and the full page's Overview tab. */
export function WeeklyPointsList({ data }: { data: PlayerStatsResponse }) {
  const rows = data.gameLog
  // A game that can't be scored adds nothing and counts for nothing: it stays
  // in the list as a dash, and the guard is on the scored count, so the average
  // can never divide by 0.
  const scored = rows.flatMap((row) => (row.fantasy.ppr === null ? [] : [row.fantasy.ppr]))
  if (scored.length === 0) {
    return (
      <p className="rounded-xl bg-surface-sunken p-3 text-center text-[11px] font-semibold text-n-3">
        No games logged yet for the current season.
      </p>
    )
  }

  const total = scored.reduce((sum, pts) => sum + pts, 0)
  const avg = total / scored.length
  const max = Math.max(...scored)

  return (
    <div data-weekly-points>
      <p className="mb-2.5 text-[11px] font-semibold text-n-3">
        <span className="fs-num text-[15px] font-bold text-ink">
          {avg.toFixed(1)}
        </span>{' '}
        avg per week ·{' '}
        <span className="fs-num text-[15px] font-bold text-ink">
          {Math.round(total)}
        </span>{' '}
        total
      </p>
      <div className="flex flex-col gap-1">
        {rows.map((row) => {
          const pts = row.fantasy.ppr
          const width = pts !== null && max > 0 ? (pts / max) * 100 : 0
          return (
            <div key={row.week} className="flex items-center gap-2">
              <span className="fs-num w-9 shrink-0 text-[11px] font-bold text-n-3">
                Wk {row.week}
              </span>
              <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-pill bg-surface-control">
                {width > 0 && (
                  <span
                    className={cn(
                      'block h-full rounded-pill',
                      pts !== null && pts >= avg ? 'bg-brand' : 'bg-n-3/40',
                    )}
                    style={{ width: `${width}%` }}
                  />
                )}
              </span>
              <span className="fs-num w-10 shrink-0 text-right text-[11px] font-bold">
                {pointsText(pts)}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

