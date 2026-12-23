'use client'

import Link from 'next/link'

import { Badge } from '@/components/ui/badge'
import { UsernameLink } from '@/components/shared/username-link'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { LeagueStandings } from '@/lib/leagues/api/standings-service'
import { cn } from '@/lib/utils'

import { commishTeamHref } from './activity-page-ops'
import { Crest, TeamNameLink } from './league-cells'
import {
  STANDINGS_OVERRIDDEN_LEGEND,
  STANDINGS_OVERRIDDEN_MARK,
  STANDINGS_OVERRIDES_UNKNOWN_COPY,
  formatPoints,
  formatRecord,
  formatWinPct,
  overriddenTitle,
  recordColumns,
  renderedChain,
  separatorLabel,
  skipNotes,
  standingsEmptyCopy,
} from './standings-table-ops'

/**
 * StandingsTable (§16.2 `standings-table`: "tiebreaker-ordered, one table,
 * no grouping" — v2.16.12/Q30; §7.3.7; §11.5 — M4 task L.D5.3; PROGRESS
 * D297, D314, D317).
 *
 * ONE table over 117's document, in 117's order. The rows arrive ranked;
 * this component paints them top to bottom and never sorts. The chain strip
 * above the table is `chain` IN STORED ORDER (`renderedChain`), each entry
 * labelled and, when 117 skipped or inerted it, saying why (E63 / E64 /
 * Q30). Each row's `separated_by` renders as the chip that placed it —
 * the RPC's word, never a re-derivation.
 *
 * Empty is BY REASON: `reason: 'no_final_weeks'` renders designed copy over
 * the (still ranked, all-zero) rows; the table never infers emptiness from
 * `standings.length` (rule 10).
 *
 * The `✸` marker beside a team (M6A L.E1.12) is `matchups.is_overridden`
 * read through the schedule — present exactly when the flag is, with a
 * legend under the table and a named line when the flag could not be read.
 *
 * Numbers are `fs-num` (mono, tabular — the table primitive's contract).
 * Elevation: rows rest flat; the primitive's hover wash is the only
 * interaction paint (CLAUDE.md).
 */
export function StandingsTable({
  doc,
  settings,
  teamNames,
  highlightTeamId,
  overridden = null,
  overridesUnknown = false,
  managers = null,
}: {
  doc: LeagueStandings
  /** `waiver_type` (L.D2.13): a FAAB league shows each team's balance. */
  settings: { median_game: boolean; second_opponent: boolean; waiver_type?: string }
  /** `teams.id → name` from the league detail, for the E63 footnote (117's
   *  rows carry their own `name`). */
  teamNames: ReadonlyMap<string, string>
  /** The viewer's own franchise, if any — a resting fill, never a shadow. */
  highlightTeamId: string | null
  /** `team_id → weeks` whose matchup carries `matchups.is_overridden`
   *  (`overriddenWeeksByTeam` over the schedule read — M6A L.E1.12). 117's
   *  document does not carry the flag, so the PAGE supplies it; null/absent
   *  (the bracket's mount) renders no marker and no legend. */
  overridden?: ReadonlyMap<string, readonly number[]> | null
  /** The flag could not be read — say so rather than show a clean table. */
  overridesUnknown?: boolean
  /** `team_id → username` (League UX batch 4): renders the Manager column,
   *  each name a `UsernameLink`. Absent → no column (the bracket's mount). */
  managers?: ReadonlyMap<string, string> | null
}) {
  const chain = renderedChain(doc.chain)
  const columns = recordColumns(doc.standings, settings)
  const faab = settings.waiver_type === 'faab'
  const emptyCopy = standingsEmptyCopy(doc)
  const notes = skipNotes(doc.skipped, teamNames)
  // The legend shows exactly when a RENDERED row carries the marker.
  const anyOverridden = overridden != null && doc.standings.some((row) => overridden.has(row.team_id))

  return (
    <div className="flex flex-col gap-3" data-standings-table>
      <ol className="flex flex-wrap items-center gap-1.5" aria-label="Tiebreaker order" data-chain>
        {chain.map((entry, i) => (
          <li key={entry.entry} className="flex items-center gap-1.5" data-chain-entry={entry.entry}>
            {i > 0 && <span className="text-[10px] font-semibold text-n-7">→</span>}
            <Badge
              variant={entry.status === 'applied' ? 'stroke' : 'stroke-pink'}
              className={cn(entry.status !== 'applied' && 'line-through')}
              title={entry.note ?? undefined}
            >
              {entry.label}
            </Badge>
          </li>
        ))}
      </ol>

      {emptyCopy && (
        <p role="status" className="rounded-xl bg-surface-sunken px-3.5 py-2.5 text-[11px] font-medium text-n-3">
          {emptyCopy}
        </p>
      )}

      <div className="overflow-hidden rounded-2xl bg-white shadow-panel">
      <Table className="text-[11px]">
        <TableHeader>
          <TableRow>
            <TableHead className="w-8 text-right">#</TableHead>
            <TableHead>Team</TableHead>
            {managers && <TableHead>Manager</TableHead>}
            <TableHead className="text-right">W-L{doc.standings.some((r) => r.ties > 0) ? '-T' : ''}</TableHead>
            <TableHead className="text-right">Win %</TableHead>
            <TableHead className="text-right">PF</TableHead>
            <TableHead className="text-right">PA</TableHead>
            {columns.median && <TableHead className="text-right">vs median</TableHead>}
            {columns.second && <TableHead className="text-right">2nd opp</TableHead>}
            {faab && <TableHead className="text-right">FAAB</TableHead>}
            <TableHead>Placed by</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {doc.standings.map((row) => {
            const separator = separatorLabel(row.separated_by)
            const overriddenWeeks = overridden?.get(row.team_id) ?? null
            const manager = managers?.get(row.team_id) ?? null
            return (
              <TableRow
                key={row.team_id}
                data-team={row.team_id}
                data-separated-by={row.separated_by ?? ''}
                className={cn(row.team_id === highlightTeamId && 'bg-accent-soft hover:bg-accent-soft')}
              >
                <TableCell className="fs-num text-right text-[10px] font-semibold text-n-6">{row.rank}</TableCell>
                <TableCell>
                  <span className="flex items-center gap-2">
                    <Crest name={row.name} src={null} className="h-[17px] w-[17px] rounded" />
                    {/* The one list of every franchise with its id in hand —
                        so it is the commissioner's index into the team pages
                        (§16.1). `doc.league_id` is 117's own; no new prop.
                        The link carries its OWN hover underline because the
                        viewer's row deliberately suppresses the table's row
                        wash (`hover:bg-accent-soft` above). */}
                    <TeamNameLink
                      name={row.name}
                      leagueId={doc.league_id}
                      teamId={row.team_id}
                      className={cn('text-ink', row.team_id === highlightTeamId ? 'font-bold' : 'font-semibold')}
                    />
                    {/* §10.3 / F233(d): the ✸ lands on the log — every action naming this team. */}
                    {overriddenWeeks && (
                      <Link
                        href={commishTeamHref(doc.league_id, row.team_id)}
                        className="shrink-0 rounded-pill focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                        data-overridden-link
                      >
                        <Badge variant="stroke-purple" className="hover:bg-accent-soft" title={overriddenTitle(overriddenWeeks)} data-overridden={overriddenWeeks.join(',')}>
                          <span aria-hidden="true">{STANDINGS_OVERRIDDEN_MARK}</span>
                          <span className="sr-only">{overriddenTitle(overriddenWeeks)}</span>
                        </Badge>
                      </Link>
                    )}
                  </span>
                </TableCell>
                {managers && (
                  <TableCell className="text-[11px] text-n-3" data-manager={manager ?? ''}>
                    {manager ? <UsernameLink username={manager} /> : <span className="text-n-6">—</span>}
                  </TableCell>
                )}
                <TableCell className="fs-num text-right font-semibold">{formatRecord(row)}</TableCell>
                <TableCell className="fs-num text-right">{formatWinPct(row.win_pct)}</TableCell>
                <TableCell className="fs-num text-right">{formatPoints(row.points_for)}</TableCell>
                <TableCell className="fs-num text-right">{formatPoints(row.points_against)}</TableCell>
                {columns.median && <TableCell className="fs-num text-right">{formatRecord(row.median_record)}</TableCell>}
                {columns.second && <TableCell className="fs-num text-right">{formatRecord(row.second_record)}</TableCell>}
                {faab && (
                  <TableCell className="fs-num text-right" data-faab={row.faab_balance ?? ''}>
                    {row.faab_balance === null || row.faab_balance === undefined ? '—' : `$${row.faab_balance}`}
                  </TableCell>
                )}
                <TableCell>
                  {separator ? (
                    <Badge variant="stroke">{separator}</Badge>
                  ) : (
                    <span className="text-n-6">—</span>
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      </div>

      {overridesUnknown && (
        <p role="status" className="text-[11px] font-semibold text-ink" data-overrides-unknown>
          {STANDINGS_OVERRIDES_UNKNOWN_COPY}
        </p>
      )}
      {anyOverridden && (
        <p className="text-[10px] font-medium text-n-6" data-overridden-legend>
          {STANDINGS_OVERRIDDEN_LEGEND}
        </p>
      )}
      {notes.length > 0 && (
        <ul className="flex flex-col gap-1 text-[10px] font-medium text-n-6" data-skip-notes>
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      <p className="text-[10px] font-medium text-n-6">
        Coin flips are seeded on the league’s schedule seed (<span className="fs-num">{doc.coin_flip_seed}</span>) — the same
        tie always breaks the same way.
      </p>
    </div>
  )
}
