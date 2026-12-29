'use client'

/** The player page's tabs, one component each (tasks-player-page.md §4). */
import { useEffect, useMemo, useState } from 'react'

import { ClipViewerProvider } from '@/components/highlights/clip-viewer-context'
import { HighlightClips } from '@/components/highlights/highlights-list'
import { HighlightsError as LoadError } from '@/components/highlights/highlights-notice'
import { ClipViewer, loadClipViewer, loadMClipViewer, MClipViewer } from '@/components/highlights/lazy-clip-viewers'
import { careerSeasons, pastSeasonSystem, seasonsWithLines } from '@/components/mobile/player/profile-ops'
import { BioPanel, seasonsWithNumbers, StatsPanel } from '@/components/players/player-detail-panels'
import { scheduleRows, seasonTable, thisWeek } from '@/components/players/player-page-ops'
import {
  careerPageTable,
  careerRows,
  liveWeekNote,
  pastLogTable,
  pastScoringNote,
  ranksPageTable,
  type RankOf,
  type RankRow,
  seasonLogTable,
  startedBeforeStats,
  type UpcomingRow,
  upcomingWeeks,
} from '@/components/players/player-page-tab-ops'
import { PlayerTable } from '@/components/players/player-page-table'
import { DraftValue, KeyStatsPanel, type ScoredStats, StatsStrip, ThisWeekBlock } from '@/components/players/player-view-parts'
import { Segment, SegmentItem } from '@/components/ui/tabs'
import { Skeleton } from '@/components/ui/skeleton'
import { useDefenseSplits } from '@/hooks/use-defense-splits'
import type { usePlayerClips } from '@/hooks/use-highlights'
import { detectMode } from '@/hooks/use-layout-mode'
import { useMobileProfileStatLines } from '@/hooks/use-mobile-pprofile-stat-lines'
import { useNflTeamSchedule } from '@/hooks/use-nfl-team-schedule'
import { usePlayerSeasonRanks } from '@/hooks/use-player-season-ranks'
import type { PlayerStatsResponse } from '@/hooks/use-player-stats'
import { coreTiles, SCORING_SYSTEMS } from '@/lib/players/core-stats-ops'
import { keyStats } from '@/lib/players/key-stats-ops'
import { FIRST_STATS_SEASON } from '@/lib/stats/seasons'
import { cn } from '@/lib/utils'

export interface PlayerTabProps {
  data: PlayerStatsResponse
  scored: ScoredStats
  /** Signed out: no projections, and nothing that leads into the app. */
  guest: boolean
}

/** One retry for every read that failed; a read that worked is left alone. */
interface Read {
  isError: boolean
  isFetching: boolean
  error: unknown
  refetch: () => unknown
}

function ReadError({ what, reads }: { what: string; reads: readonly Read[] }) {
  const failed = reads.filter((r) => r.isError)
  if (failed.length === 0) return null
  return (
    <LoadError
      title={`Couldn’t load ${what}.`}
      detail="Check your connection and try again."
      retrying={failed.some((r) => r.isFetching)}
      onRetry={() => failed.forEach((r) => void r.refetch())}
    />
  )
}

function Section({ title, note, children }: { title: string; note?: string | null; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-[14px] font-bold tracking-[-0.015em]">{title}</h2>
      {children}
      {note && <p className="mt-2 text-[10px] font-medium text-n-3">{note}</p>}
    </section>
  )
}

const Plain = ({ children }: { children: React.ReactNode }) => <p className="text-[11px] font-medium text-n-3">{children}</p>

/** His team's games this season and how each opponent ranks against him. */
function useSeason({ player, seasons }: PlayerStatsResponse) {
  const season = seasons.current.season
  const games = useNflTeamSchedule(season, player.team)
  const splits = useDefenseSplits(season)
  const schedule = scheduleRows(player.team, player.position, games.data ?? [], splits.data ?? [], player.bye_week)
  const tw = games.data ? thisWeek(player.team, player.position, games.data, splits.data ?? [], player.bye_week) : null
  return { season, games, splits, schedule, tw, loading: games.isPending && !!player.team }
}

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

export function OverviewTab({ data, scored, guest, asOf }: PlayerTabProps & { asOf?: Date }) {
  const { player } = data
  const { games, splits, schedule, tw, loading } = useSeason(data)
  const core = scored.stats.data ?? null
  const hideProj = guest || core?.projections === 'sign_in'
  const tiles = coreTiles(core, player).filter((t) => t.key !== 'proj' || !hideProj)
  const keys = keyStats(player.position, core ? { ...core.box, usage: core.usage } : null)
  const waiting = liveWeekNote(core, data.gameLog, keys.primary.length > 0 ? 'Average and key stats' : 'Games and average')
  const upcoming = tw ? upcomingWeeks(schedule, games.data ?? [], tw.week, player.position) : []
  return (
    <div className="space-y-5">
      <ReadError what="his numbers" reads={[scored.stats]} />
      {(core || !scored.stats.isError) && <StatsStrip tiles={tiles} pending={scored.stats.isPending} onPage />}
      {loading ? <Skeleton className="h-9 w-48" aria-label="Loading this week" /> : tw && <ThisWeekBlock tw={tw} position={player.position} />}
      {scored.stats.isPending ? <Skeleton className="h-20 w-full" aria-label="Loading key stats" /> : <KeyStatsPanel tiles={keys.primary} />}
      {waiting && <p className="text-[10px] font-medium text-n-3">{waiting}</p>}
      <ReadError what="his schedule" reads={player.team ? [games, splits] : []} />
      {loading ? (
        <Skeleton className="h-40 w-full" aria-label="Loading upcoming games" />
      ) : (
        upcoming.length > 0 && (
          <Section title="Upcoming">
            <Upcoming rows={upcoming} />
          </Section>
        )
      )}
      <Section title="Profile">
        <BioPanel player={player} today={asOf} onPage forty={core?.box.extra?.forty_time} />
      </Section>
    </div>
  )
}

const RANK_TEXT = { positive: 'text-oprk-easy-fg', caution: 'text-oprk-mid-fg', negative: 'text-oprk-hard-fg' }

function Upcoming({ rows }: { rows: readonly UpcomingRow[] }) {
  return (
    <ul className="overflow-hidden rounded-2xl bg-white shadow-panel" data-upcoming>
      {rows.map((r) => (
        <li
          key={r.week}
          className="grid grid-cols-[52px_minmax(0,1fr)_auto_74px] items-center gap-2.5 border-t border-n-4 px-3.5 py-[9px] text-[11px] first:border-t-0"
          data-upcoming-week={r.week}
        >
          <span className="fs-num font-semibold text-n-3">Week {r.week}</span>
          <span className={cn('font-semibold', !r.opponent && 'text-n-3')}>{r.opponent ?? 'Bye'}</span>
          <span className="fs-num font-medium text-n-3">{r.kickoff}</span>
          <span className={cn('fs-num text-right font-semibold', r.rank && RANK_TEXT[r.rank.tone])}>{r.rank?.text}</span>
        </li>
      ))}
    </ul>
  )
}

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------

/** `active` is false while the public page holds this tab in its HTML unseen:
 *  the ranks, a slower read, then wait until it is opened. */
export function StatsTab({ data, scored, active }: PlayerTabProps & { active: boolean }) {
  const { player } = data
  const season = data.seasons.current.season
  const lines = useMobileProfileStatLines(player.id, season)
  const core = scored.stats.data ?? null
  const system = pastSeasonSystem(scored.choice)
  const hasPast = seasonsWithLines(lines.data ?? [], season).length > 0
  const ranks = usePlayerSeasonRanks(player.id, system, active && hasPast)
  const rankOf: RankOf = (year) => {
    if (year === season) return core ? core.pos_rank : scored.stats.isPending ? 'wait' : null
    if (ranks.data) return ranks.data.seasons.find((s) => s.season === year)?.pos_rank ?? null
    return ranks.isError ? null : 'wait'
  }
  const rows = careerRows(careerSeasons({ currentSeason: season, position: player.position, lines: lines.data ?? [], core, system }), core)
  const played = rows.some((r) => r.games > 0)
  // His 40 time isn't from this season: it is in his profile.
  const extra = keyStats(player.position, core ? { ...core.box, usage: core.usage } : null).more.filter((t) => t.key !== 'forty')
  const notes = [
    rows.some((r) => r.isCurrent) && liveWeekNote(core, data.gameLog),
    startedBeforeStats(player) && `Stats go back to ${FIRST_STATS_SEASON}.`,
    hasPast && pastScoringNote(scored.choice),
  ].filter(Boolean)
  return (
    <div className="space-y-5">
      <Section title="Career" note={notes.join(' ')}>
        {lines.isPending ? (
          <Skeleton className="h-40 w-full" aria-label="Loading his career" />
        ) : (
          <div className="space-y-3">
            <ReadError what="all of his career numbers" reads={[lines, scored.stats, ranks]} />
            {lines.data &&
              (played ? (
                <PlayerTable table={careerPageTable(player.position, rows, rankOf)} label="Career stats by season" />
              ) : (
                !scored.stats.isError && !scored.stats.isPending && <Plain>No games on file yet.</Plain>
              ))}
          </div>
        )}
      </Section>
      {Object.values(seasonsWithNumbers(data.seasons)).some(Boolean) && (
        <Section title="Season totals">
          <StatsPanel data={data} onPage />
        </Section>
      )}
      {extra.length > 0 && (
        <Section title={`More from ${season}`}>
          <KeyStatsPanel tiles={extra} more />
        </Section>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Game log
// ---------------------------------------------------------------------------

export function GameLogTab({ data, scored, guest }: PlayerTabProps) {
  const { player } = data
  const { season, games, splits, schedule, tw, loading } = useSeason(data)
  const lines = useMobileProfileStatLines(player.id, season)
  const core = scored.stats.data ?? null
  const system = pastSeasonSystem(scored.choice)
  const past = seasonsWithLines(lines.data ?? [], season)
  const [picked, setPicked] = useState<number | null>(null)
  const years = [season, ...past]
  // A player with nothing this season opens on his last one.
  const idle = !player.team && core?.games === 0 && !loading
  const year = picked ?? (idle ? (past[0] ?? season) : season)
  const current = year === season
  const args = { position: player.position, lines: lines.data ?? [], system, season: year }
  const table = current
    ? seasonLogTable({
        ...args,
        schedule,
        weeks: seasonTable(schedule, games.data ?? [], core?.weekly ?? [], tw?.week ?? core?.week ?? null),
        projections: !guest && core?.projections !== 'sign_in',
      })
    : pastLogTable(args)
  const waiting = lines.isPending || (current && (loading || scored.stats.isPending))
  const reads: Read[] = current ? [lines, scored.stats, ...(player.team ? [games, splits] : [])] : [lines]
  const note = current ? null : pastScoringNote(scored.choice)
  return (
    <div className="space-y-3">
      {years.length > 1 && (
        <div className="max-w-full overflow-x-auto scrollbar-none">
          <Segment aria-label="Season">
            {years.map((y) => (
              <SegmentItem key={y} active={y === year} className="max-sm:h-btn" onClick={() => setPicked(y)}>
                {y}
              </SegmentItem>
            ))}
          </Segment>
        </div>
      )}
      {waiting ? (
        <Skeleton className="h-60 w-full" aria-label="Loading his games" />
      ) : (
        <>
          <ReadError what="all of his games" reads={reads} />
          {table.rows.length > 0 ? (
            <PlayerTable table={table} label={`${year} game log`} />
          ) : (
            !reads.some((r) => r.isError) && <Plain>No games on file for {year}.</Plain>
          )}
        </>
      )}
      {note && <p className="text-[10px] font-medium text-n-3">{note}</p>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Ranks
// ---------------------------------------------------------------------------

export function RanksTab({ data, scored }: PlayerTabProps) {
  const { player } = data
  const season = data.seasons.current.season
  const core = scored.stats.data ?? null
  const ranks = usePlayerSeasonRanks(player.id, pastSeasonSystem(scored.choice), true)

  const thisSeason = useMemo<RankRow[]>(() => {
    const presets = SCORING_SYSTEMS.flatMap(({ key, label }) => {
      const line = ranks.data?.this_season.find((s) => s.scoring === key)
      return line ? [{ ...line, key, label }] : []
    })
    if (scored.choice.kind !== 'league' || !core) return presets
    const league = { games: core.games, total: core.total_points, avg: core.avg_points, pos_rank: core.pos_rank, overall_rank: core.overall_rank }
    return [{ ...league, key: 'league', label: scored.options.find((o) => o.value === scored.value)?.label ?? 'Your league' }, ...presets]
  }, [ranks.data, core, scored.choice, scored.options, scored.value])
  const past: RankRow[] = (ranks.data?.seasons ?? [])
    .filter((s) => s.season !== season)
    .map((s) => ({ ...s, key: String(s.season), label: String(s.season) }))
  const reads: Read[] = scored.choice.kind === 'league' ? [ranks, scored.stats] : [ranks]
  const unranked = thisSeason.length > 0 && thisSeason.every((r) => r.pos_rank === null)

  return (
    <div className="space-y-5">
      <ReadError what="his ranks" reads={reads} />
      {ranks.isPending ? (
        <Skeleton className="h-60 w-full" aria-label="Loading his ranks" />
      ) : (
        ranks.data && (
          <>
            <Section title={`${season} by scoring`} note={unranked ? `No games in ${season} yet, so he isn’t ranked.` : liveWeekNote(core, data.gameLog)}>
              <PlayerTable table={ranksPageTable(player.position, 'Scoring', thisSeason)} label={`${season} ranks by scoring`} />
            </Section>
            {past.length > 0 && (
              <Section title="Past seasons" note={pastScoringNote(scored.choice)}>
                <PlayerTable table={ranksPageTable(player.position, 'Season', past)} label="Ranks in past seasons" />
              </Section>
            )}
          </>
        )
      )}
      <Section title="Draft value">
        {/* No stats: the points and rank it would add are in the table above. */}
        <DraftValue player={player} stats={null} />
      </Section>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Highlights
// ---------------------------------------------------------------------------

export function HighlightsTab({ read, guest }: { read: ReturnType<typeof usePlayerClips>['read']; guest: boolean }) {
  // Fetched as the tab opens, so a tap on a clip doesn't wait for a download:
  // a phone lets a video start with sound only soon after the tap.
  useEffect(() => void (guest && detectMode() === 'mobile' ? loadMClipViewer() : loadClipViewer()).catch(() => {}), [guest])
  return (
    <ClipViewerProvider
      viewer={(list, close) =>
        // A signed-out phone has this page, not the phone's own profile.
        guest && detectMode() === 'mobile' ? (
          <MClipViewer list={list} onClose={close} playerLinks={false} />
        ) : (
          <ClipViewer list={list} onClose={close} playerLinks={false} />
        )
      }
    >
      <h2 className="sr-only">Highlights</h2>
      <HighlightClips read={read} linkPlayer={false} />
    </ClipViewerProvider>
  )
}
