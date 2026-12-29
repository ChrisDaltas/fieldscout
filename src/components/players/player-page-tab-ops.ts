import type { Tone } from '@/components/leagues/my-team-ops'
import {
  boxGroups,
  byeCell,
  type CareerSeason,
  type CellKind,
  dash,
  gameLogTable,
  plain,
  type StatsTable,
  type TableCell,
  type TableRow,
} from '@/components/mobile/player/profile-ops'
import { ordinal, type ScheduleRow, type SeasonTableRow, shortKickoff, type TeamGame } from '@/components/players/player-page-ops'
import type { GameLogRow, PlayerStatsPlayer } from '@/hooks/use-player-stats'
import { type CoreStatsPayload, posRankText, type ScoringChoice } from '@/lib/players/core-stats-ops'
import type { PresetSystem } from '@/lib/players/preset-scoring'
import type { ProfileStatLine } from '@/lib/players/profile-stat-lines'
import type { SeasonRankLine } from '@/lib/players/season-ranks-ops'
import { CURRENT_SEASON, FIRST_STATS_SEASON } from '@/lib/stats/seasons'

// ---------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------

export const PLAYER_TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'stats', label: 'Stats' },
  { key: 'log', label: 'Game log' },
  { key: 'ranks', label: 'Ranks' },
  { key: 'highlights', label: 'Highlights' },
  { key: 'news', label: 'News' },
] as const
export type PlayerTab = (typeof PLAYER_TABS)[number]['key']

/** What the page knows about his clips: `failed` still shows the tab, so a
 *  read that broke never passes for a player with none. */
export type ClipsState = 'some' | 'none' | 'loading' | 'failed'

/** The tabs this visitor gets. While his clips load, their tab shows only when
 *  the address asked for it. */
export function playerTabs({ guest, clips, wanted }: { guest: boolean; clips: ClipsState; wanted: string | null }) {
  return PLAYER_TABS.filter(({ key }) => {
    if (key === 'news') return !guest
    if (key === 'highlights') return clips === 'some' || clips === 'failed' || (clips === 'loading' && wanted === 'highlights')
    return true
  })
}

/** The tab to open: the one asked for, or Overview when it isn't there. */
export function openTab(wanted: string | null, tabs: readonly { key: PlayerTab }[]): PlayerTab {
  return tabs.find((t) => t.key === wanted)?.key ?? 'overview'
}

/** The address with `tab` in it. Overview is the bare page. */
export function tabHref(pathname: string, search: string, tab: string): string {
  const params = new URLSearchParams(search)
  if (tab === 'overview') params.delete('tab')
  else params.set('tab', tab)
  const query = params.toString()
  return query ? `${pathname}?${query}` : pathname
}

/** Puts the open tab in the address without a new history entry, so Back
 *  leaves the page. */
export function keepTabInAddress(history: Pick<History, 'replaceState'>, at: Pick<Location, 'pathname' | 'search'>, tab: string) {
  history.replaceState(null, '', tabHref(at.pathname, at.search, tab))
}

// ---------------------------------------------------------------------------
// Tables — the phone's `StatsTable`, plus what only the wide page shows
// ---------------------------------------------------------------------------

export interface PageCell {
  value: string
  /** `strong` the number that matters, `proj` a projection, `note` words where
   *  a number will go, `wait` still being read. */
  kind: CellKind | 'strong' | 'proj' | 'note' | 'wait'
}

export interface PageRow extends Omit<TableRow, 'cells'> {
  cells: PageCell[]
  /** The opponent's rank against his position, for the chip. */
  oprk?: string
  /** This week. */
  current?: boolean
}

/** An empty `k2Label` leaves the second column out. */
export interface PageTable extends Omit<StatsTable, 'rows' | 'k1Width'> {
  rows: PageRow[]
}

const strong = (cell: TableCell): PageCell => (cell.kind === 'dash' || cell.kind === 'bye' ? cell : { value: cell.value, kind: 'strong' })
const wait: PageCell = { value: '', kind: 'wait' }

/** His rank in a season: read, still being read, or not read at all. */
export type RankOf = (season: number) => number | null | 'wait'

export function careerPageTable(position: string, seasons: readonly CareerSeason[], rankOf: RankOf): PageTable {
  const groups = boxGroups(position)
  return {
    k1Label: 'Season',
    k2Label: '',
    groups: [{ label: 'Fantasy', cols: 4 }, ...groups.map(([label, c]) => ({ label, cols: c.length }))],
    cols: ['Games', 'Points', 'Average', 'Pos rank', ...groups.flatMap(([, c]) => c.map(([label]) => label))],
    rows: seasons.map((s) => {
      const rank = rankOf(s.season)
      return {
        key: String(s.season),
        k1: String(s.season),
        k2: '',
        k2Tone: 'none',
        cells: [
          plain(String(s.games)),
          s.pointsText === null ? dash : { value: s.pointsText, kind: 'strong' },
          s.average === null ? dash : plain(s.average.toFixed(1)),
          rank === 'wait' ? wait : rank === null ? dash : plain(posRankText(position, rank)),
          ...s.box,
        ],
      }
    }),
  }
}

/** The seasons worth a row: this one goes when he hasn't played in it, unless
 *  it is all he has or it couldn't be read. */
export function careerRows(seasons: readonly CareerSeason[], core: CoreStatsPayload | null): CareerSeason[] {
  return seasons.filter((s) => !s.isCurrent || seasons.length === 1 || !core || s.games > 0)
}

/** True when he came into the league before the first season we hold. Unknown
 *  is false: the page then says nothing. */
export function startedBeforeStats(player: Pick<PlayerStatsPlayer, 'draft_year' | 'experience_years'>): boolean {
  const entered = player.draft_year ?? (player.experience_years > 0 ? CURRENT_SEASON - player.experience_years : null)
  return entered !== null && entered < FIRST_STATS_SEASON
}

interface LogArgs {
  position: string
  lines: readonly ProfileStatLine[]
  system: PresetSystem
}

/** This season's games. Points and projections are the season table's own
 *  (`seasonTable`), the box line is the phone's (`gameLogTable`). */
export function seasonLogTable(
  args: LogArgs & { season: number; schedule: readonly ScheduleRow[]; weeks: readonly SeasonTableRow[]; projections: boolean },
): PageTable {
  const log = gameLogTable({ ...args, current: true, weekly: args.weeks, digits: 1 })
  const rows = log.rows.map((row): PageRow => {
    const week = args.weeks.find((w) => String(w.week) === row.key)
    const [points, ...box] = row.cells
    const bye = week?.opponent?.kind === 'bye'
    const kickoff = week?.points == null && week?.kickoff_at ? shortKickoff(week.kickoff_at) : null
    const proj: PageCell = bye ? byeCell : week?.proj != null ? { value: week.proj.toFixed(1), kind: 'proj' } : dash
    return {
      key: row.key,
      k1: row.k1,
      k2: week?.opponent?.kind === 'game' ? week.opponent.label : row.k2,
      k2Tone: row.k2Tone,
      oprk: week?.oprk ? ordinal(week.oprk) : undefined,
      current: week?.current,
      cells: [
        ...(args.projections ? [proj] : []),
        kickoff ? { value: kickoff, kind: 'note' } : strong(points!),
        // A game to come has no box line yet: blank, not a row of dashes.
        ...(kickoff ? box.map(() => byeCell) : box),
      ],
    }
  })
  return {
    k1Label: 'Week',
    k2Label: 'Opponent',
    groups: log.groups.map((g, i) => (i === 0 ? { ...g, cols: args.projections ? 2 : 1 } : g)),
    cols: [...(args.projections ? ['Proj'] : []), 'Points', ...log.cols.slice(1)],
    rows,
  }
}

/** A past season's games: the weeks he has a line in. No schedule is stored
 *  for one, so there is no opponent column. */
export function pastLogTable(args: LogArgs & { season: number }): PageTable {
  const log = gameLogTable({ ...args, current: false, schedule: [], weekly: [], digits: 1 })
  return {
    k1Label: 'Week',
    k2Label: '',
    groups: log.groups,
    cols: ['Points', ...log.cols.slice(1)],
    rows: log.rows
      .filter((row) => row.cells.some((c) => c.kind !== 'dash'))
      .map((row) => ({ ...row, cells: [strong(row.cells[0]!), ...row.cells.slice(1)] })),
  }
}

/** Why his points don't divide by his games: the total has the week still being
 *  played, and what is named as `waiting` counts it once it has finished. Null
 *  when that week adds nothing. */
export function liveWeekNote(
  core: CoreStatsPayload | null,
  gameLog: readonly Pick<GameLogRow, 'week'>[],
  waiting = 'Games and average',
): string | null {
  if (!core || core.week === null || core.total_points === null) return null
  const finished = core.weekly.reduce((sum, w) => sum + (w.points ?? 0), 0)
  // The line itself must be on file: a game played in what is now his bye week
  // (he changed teams) also sets the two apart.
  if (Math.abs(core.total_points - finished) < 0.005 || !gameLog.some((g) => g.week === core.week)) return null
  return `${core.season} points include Week ${core.week}. ${waiting} count finished weeks.`
}

export interface RankRow extends SeasonRankLine {
  key: string
  label: string
}

export function ranksPageTable(position: string, firstLabel: string, rows: readonly RankRow[]): PageTable {
  const points = (n: number | null): PageCell => (n === null ? dash : plain(n.toFixed(1)))
  return {
    k1Label: firstLabel,
    k2Label: '',
    groups: [],
    cols: ['Pos rank', 'Overall rank', 'Points', 'Average'],
    rows: rows.map((r) => ({
      key: r.key,
      k1: r.label,
      k2: '',
      k2Tone: 'none',
      cells: [
        r.pos_rank === null ? dash : { value: posRankText(position, r.pos_rank), kind: 'strong' },
        r.overall_rank === null ? dash : plain(`#${r.overall_rank}`),
        points(r.total),
        points(r.avg),
      ],
    })),
  }
}

/** What past seasons are scored under when it isn't the chosen scoring. */
export function pastScoringNote(choice: ScoringChoice): string | null {
  return choice.kind === 'league' ? 'League scoring covers this season only. Past seasons use ESPN Standard.' : null
}

// ---------------------------------------------------------------------------
// Upcoming
// ---------------------------------------------------------------------------

export interface UpcomingRow {
  week: number
  /** Null: his bye. */
  opponent: string | null
  kickoff: string | null
  rank: { text: string; tone: Tone } | null
}

/** The four weeks after `week`, his bye among them. */
export function upcomingWeeks(schedule: readonly ScheduleRow[], games: readonly TeamGame[], week: number, position: string): UpcomingRow[] {
  const pos = position === 'DST' ? 'DEF' : position
  return schedule
    .filter((r) => r.week > week)
    .slice(0, 4)
    .map((r) => {
      const game = games.find((g) => g.week === r.week)
      const playing = r.opponent.kind === 'game'
      return {
        week: r.week,
        opponent: r.opponent.kind === 'game' ? r.opponent.label : null,
        kickoff: playing && game ? shortKickoff(game.kickoff_at) : null,
        rank: playing && r.oprk && r.tone ? { text: `${ordinal(r.oprk)} vs ${pos}`, tone: r.tone } : null,
      }
    })
}
