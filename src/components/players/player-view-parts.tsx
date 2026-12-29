'use client'

/** The pieces the pop-up (`PlayerBody`) and the player page draw alike. */
import { useEffect, useState } from 'react'

import { oprkPillClass } from '@/components/leagues/my-team-ops'
import { draftValueCells, formatKickoff, matchupBadge, type ThisWeek } from '@/components/players/player-page-ops'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useLeague } from '@/hooks/use-league'
import { useLeagues } from '@/hooks/use-leagues'
import { usePlayerCoreStats } from '@/hooks/use-player-core-stats'
import type { PlayerStatsPlayer } from '@/hooks/use-player-stats'
import { featureFlags } from '@/lib/feature-flags'
import { getNflTeam } from '@/lib/nfl-teams'
import {
  basisLabel,
  choiceValue,
  type CoreStatsPayload,
  type CoreTile,
  MISSING,
  resolveChoice,
  SCORING_CHOICE_STORAGE_KEY,
  scoringOptions,
  systemLabel,
  valueTiles,
} from '@/lib/players/core-stats-ops'
import type { KeyStatTile } from '@/lib/players/key-stats-ops'
import { cn } from '@/lib/utils'

function readStoredChoice(): string | null {
  try {
    return window.localStorage.getItem(SCORING_CHOICE_STORAGE_KEY)
  } catch {
    return null
  }
}

function writeStoredChoice(v: string) {
  try {
    window.localStorage.setItem(SCORING_CHOICE_STORAGE_KEY, v)
  } catch {
    // Private window / blocked storage — the choice just isn't remembered.
  }
}

/** The scoring choice (D486(11)) and the core-stats read under it — one
 *  read feeds the key numbers AND the season table, so they always agree. */
export function useScoredStats(
  playerId: string,
  leagueId: string | null,
  { guest = false }: {
    /** The public page: asks for no leagues, and reads the remembered choice
     *  after mount, so the first draw matches the server's HTML. */
    guest?: boolean
  } = {},
) {
  const leaguesOn = featureFlags.leagues && !guest
  // R1501's fallback: a `?league=` the viewer can't read scores by default.
  const league = useLeague(leaguesOn && leagueId ? leagueId : undefined)
  const leagueParam = leagueId && !league.isError ? leagueId : null
  const leagues = useLeagues({ enabled: leaguesOn })
  const myLeagues = leaguesOn ? (leagues.isError ? [] : (leagues.data ?? null)) : []
  const [picked, setPicked] = useState<string | null>(null)
  // Read at once where the view only ever draws in the browser, so the default
  // scoring isn't read first and thrown away.
  const [stored, setStored] = useState(() => (guest ? null : readStoredChoice()))
  useEffect(() => {
    if (guest) setStored(readStoredChoice())
  }, [guest])
  const choice = resolveChoice({ picked, leagueParam, stored, leagues: myLeagues })
  const options = scoringOptions(myLeagues ?? [])
  // The ?league= league shows as an option even before the list loads.
  if (leagueParam && !options.some((o) => o.value === `league:${leagueParam}`)) {
    options.push({ value: `league:${leagueParam}`, label: league.data?.league.name ?? 'This league' })
  }
  const stats = usePlayerCoreStats(playerId, choice)
  const label = stats.data
    ? basisLabel(stats.data.basis)
    : stats.isError
      ? 'Couldn’t load points'
      : choice.kind === 'league'
        ? `${options.find((o) => o.value === choiceValue(choice))?.label ?? 'League'} scoring`
        : `${systemLabel(choice.system)} scoring`
  const onPick = (v: string) => {
    setPicked(v)
    writeStoredChoice(v)
  }
  return { choice, value: choiceValue(choice), options, onPick, stats, label }
}
export type ScoredStats = ReturnType<typeof useScoredStats>

/** The decision numbers as v7 overview tiles — grey 14px-radius tiles, a
 *  10px label over a 19px value. On his page (`onPage`) as many go in a row as
 *  fit at the design's 111px. */
export function StatsStrip({ tiles, pending = false, onPage = false }: { tiles: CoreTile[]; pending?: boolean; onPage?: boolean }) {
  return (
    <div className={cn('grid gap-2.5', onPage ? 'grid-cols-[repeat(auto-fit,minmax(111px,1fr))]' : 'grid-cols-3')} data-stats-strip>
      {tiles.map((t) => (
        <div
          key={t.key}
          className="flex min-w-0 flex-col gap-[3px] rounded-2xl bg-surface-sunken px-[15px] py-3.5"
          data-core-tile={t.key}
        >
          <p className="truncate text-[10px] font-semibold text-n-3">{t.label}</p>
          <p
            className={cn(
              'fs-num truncate text-[19px] font-bold leading-tight tracking-[-0.02em]',
              t.value === '—' && 'text-n-6',
              pending && 'animate-pulse',
            )}
          >
            {t.value}
          </p>
        </div>
      ))}
    </div>
  )
}

/**
 * Key stats (D486(14)): about six compact, position-specific tiles — stored
 * or derived from stored fields, season to date over completed games. None
 * on file → the panel is omitted. `more` = the Full-stats extras.
 */
export function KeyStatsPanel({ tiles, more = false }: { tiles: KeyStatTile[]; more?: boolean }) {
  if (tiles.length === 0) return null
  return (
    <div data-key-stats={more ? 'more' : 'primary'}>
      {!more && <h2 className="mb-[7px] text-[14px] font-bold tracking-[-0.015em]">Key stats · season</h2>}
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
        {tiles.map((t) => (
          <div key={t.key} className="flex min-w-0 flex-col gap-0.5 rounded-xl bg-surface-sunken px-3 py-2.5" data-key-stat={t.key}>
            <p className="truncate text-[10px] font-semibold text-n-3" title={t.label}>
              {t.label}
            </p>
            <p className="fs-num truncate text-[15px] font-bold leading-tight tracking-[-0.015em]">{t.value}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

/** The D486(11) scoring dropdown. `note` = the avg note the pop-up's Scoring
 *  section carries beside it. */
export function ScoringPicker({ scored, note = true }: { scored: ScoredStats; note?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Select value={scored.value} onValueChange={scored.onPick}>
        <SelectTrigger className="h-btn-md w-auto min-w-[170px] rounded-pill px-3" aria-label="Scoring" data-core-scoring>
          {/* Named here so the server's HTML has it too. */}
          <SelectValue>{scored.options.find((o) => o.value === scored.value)?.label ?? 'League scoring'}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {scored.options.map((o) => (
            <SelectItem key={o.value} value={o.value} data-core-scoring-option={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {note && (
        <p className="text-[10px] font-medium text-n-6" data-core-avg-note>
          Avg of completed weeks
        </p>
      )}
    </div>
  )
}

/** Draft & value: ADP · Auction $ · SOS · Total pts · Overall — present
 *  values only (a missing one is omitted, never "—"). */
export function DraftValue({ player, stats }: { player: PlayerStatsPlayer; stats: CoreStatsPayload | null }) {
  const cells = [
    ...draftValueCells(player),
    ...valueTiles(stats).filter((t) => t.value !== MISSING),
  ]
  if (cells.length === 0) return <p className="text-[11px] font-medium text-n-6">Nothing on file yet.</p>
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5" data-draft-value>
      {cells.map((c) => (
        <div key={c.key} className="flex flex-col gap-0.5 rounded-xl bg-surface-sunken px-3 py-2.5" data-draft-cell={c.key}>
          <p className="text-[10px] font-semibold text-n-3">{c.label}</p>
          <p className="fs-num text-[15px] font-bold leading-tight tracking-[-0.015em]">{c.value}</p>
        </div>
      ))}
    </div>
  )
}

/**
 * "This week" — the factual matchup (D486(12)): "@ SEA · Sun 1:05 PM ET"
 * and the matchup badge from `defense_position_splits` (OPRK, 1 = toughest;
 * My Team's chip tones). A bye says so. No rank → no badge, never invented.
 */
export function ThisWeekBlock({ tw, position }: { tw: ThisWeek; position: string }) {
  if (tw.kind === 'bye') {
    return (
      <div data-this-week="bye">
        <p className="text-[10px] font-semibold text-n-6">This week · Wk {tw.week}</p>
        <p className="mt-0.5 text-[15px] font-bold tracking-[-0.02em]" data-this-week-bye>
          Bye week
        </p>
      </div>
    )
  }
  const team = getNflTeam(tw.opp)
  const kickoff = formatKickoff(tw.kickoff_at)
  const badge = tw.oprk !== null ? matchupBadge(tw.oprk, tw.ranked, position) : null
  const vs = tw.home ? 'vs' : '@'
  return (
    <div data-this-week="game">
      <p className="text-[10px] font-semibold text-n-6">This week · Wk {tw.week}</p>
      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-[15px] font-bold tracking-[-0.02em]" title={team ? `${vs} ${team.city} ${team.name}` : undefined} data-this-week-opp>
          {`${vs} ${tw.opp}`}
        </span>
        {kickoff && (
          <span className="fs-num text-[11px] font-medium text-n-3" data-this-week-kickoff>
            {`· ${kickoff}`}
          </span>
        )}
        {badge && (
          <span
            className={cn('inline-flex h-[18px] items-center rounded-pill px-[7px] text-[10px] font-semibold', oprkPillClass(badge.tone))}
            data-matchup-badge={badge.tone}
          >
            {badge.text}
          </span>
        )}
      </div>
    </div>
  )
}
