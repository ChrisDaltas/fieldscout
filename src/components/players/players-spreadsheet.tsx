'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'

import { AddToListPopover } from '@/components/players/add-to-list-popover'
import {
  PositionBadge,
  POSITION_TAB_ACTIVE,
} from '@/components/players/position-badge'
import { PlayerAvatarImage } from '@/components/players/player-image'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Icon } from '@/components/ui/icon'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { playerPageHref } from '@/components/players/player-page-ops'
import { isOffensePosition } from '@/lib/players/preset-scoring'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { TableCell, TableHead } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  useFavoritePlayerIds,
  useToggleFavorite,
} from '@/hooks/use-favorites'
import { useOpenPlayer } from '@/hooks/use-open-player'
import { NFL_TEAM_COLORS } from '@/lib/nfl-team-colors'
import { PROJ_TEXT } from '@/components/players/projected-points'
import { shownStatsSeason, type StatsSeason } from '@/lib/players/stats-season'
import { cn } from '@/lib/utils'

interface PlayerRow {
  id: string
  full_name: string
  position: string
  team: string | null
  headshot_url: string | null
  status: string | null
  depth_chart_order: number | null
  depth_chart_position: string | null
  current_pts: number
  current_games: number
  last_pts: number
  last_games: number
  projected_pts: number | null
  stats_last: Record<string, number>
  stats_current: Record<string, number>
}

type ColumnKey =
  | 'projected'
  | 'pts'
  | 'two_point_conversions'
  | 'pass_yards'
  | 'pass_tds'
  | 'interceptions'
  | 'pass_attempts'
  | 'pass_completions'
  | 'sacks_taken'
  | 'rush_attempts'
  | 'rush_yards'
  | 'rush_tds'
  | 'fumbles_lost'
  | 'targets'
  | 'receptions'
  | 'receiving_yards'
  | 'receiving_tds'
  | 'fg_made'
  | 'fg_attempted'
  | 'fg_made_40_plus'
  | 'fg_made_50_plus'
  | 'xp_made'
  | 'xp_attempted'
  | 'def_sacks'
  | 'def_interceptions'
  | 'def_fumble_recoveries'
  | 'def_tds'
  | 'def_safeties'

type GroupKey =
  | 'fantasy'
  | 'passing'
  | 'rushing'
  | 'receiving'
  | 'kicking'
  | 'def_st'

const GROUP_LABELS: Record<GroupKey, string> = {
  fantasy: 'Fantasy points',
  passing: 'Passing',
  rushing: 'Rushing',
  receiving: 'Receiving',
  kicking: 'Kicking',
  def_st: 'Defense',
}

const GROUP_ORDER: GroupKey[] = [
  'fantasy',
  'passing',
  'rushing',
  'receiving',
  'kicking',
  'def_st',
]

interface ColumnDef {
  key: ColumnKey
  /** Short table header — sentence case; stat codes stay caps. */
  label: string
  /** Full name shown in the customize-columns menu. */
  full: string
  group: GroupKey
  /** Season-total field in `stats_current`/`stats_last`. Absent for the
   *  computed fantasy-point columns. */
  statField?: string
  /** Part of the "Advanced stats" toggle set. */
  adv?: boolean
  /** Position-rank direction — false means lower is better (INT, FUM…). */
  higherIsBetter?: boolean
}

const COLUMNS: ColumnDef[] = [
  // Fantasy points
  { key: 'projected', label: 'Proj', full: 'Projected points', group: 'fantasy' },
  { key: 'pts', label: 'Points', full: 'Fantasy points', group: 'fantasy' },
  { key: 'two_point_conversions', label: '2PT', full: '2-point conversions', group: 'fantasy', statField: 'two_point_conversions', adv: true },
  // Passing
  { key: 'pass_yards', label: 'Yds', full: 'Passing yards', group: 'passing', statField: 'pass_yards' },
  { key: 'pass_tds', label: 'TD', full: 'Passing touchdowns', group: 'passing', statField: 'pass_tds' },
  { key: 'interceptions', label: 'INT', full: 'Interceptions thrown', group: 'passing', statField: 'interceptions', higherIsBetter: false },
  { key: 'pass_attempts', label: 'Att', full: 'Pass attempts', group: 'passing', statField: 'pass_attempts', adv: true },
  { key: 'pass_completions', label: 'Comp', full: 'Completions', group: 'passing', statField: 'pass_completions', adv: true },
  { key: 'sacks_taken', label: 'Sacked', full: 'Sacks taken', group: 'passing', statField: 'sacks_taken', adv: true, higherIsBetter: false },
  // Rushing
  { key: 'rush_attempts', label: 'Att', full: 'Rush attempts', group: 'rushing', statField: 'rush_attempts' },
  { key: 'rush_yards', label: 'Yds', full: 'Rushing yards', group: 'rushing', statField: 'rush_yards' },
  { key: 'rush_tds', label: 'TD', full: 'Rushing touchdowns', group: 'rushing', statField: 'rush_tds' },
  { key: 'fumbles_lost', label: 'FUM', full: 'Fumbles lost', group: 'rushing', statField: 'fumbles_lost', higherIsBetter: false },
  // Receiving
  { key: 'targets', label: 'Tgt', full: 'Targets', group: 'receiving', statField: 'targets' },
  { key: 'receptions', label: 'Rec', full: 'Receptions', group: 'receiving', statField: 'receptions' },
  { key: 'receiving_yards', label: 'Yds', full: 'Receiving yards', group: 'receiving', statField: 'receiving_yards' },
  { key: 'receiving_tds', label: 'TD', full: 'Receiving touchdowns', group: 'receiving', statField: 'receiving_tds' },
  // Kicking
  { key: 'fg_made', label: 'FGM', full: 'Field goals made', group: 'kicking', statField: 'fg_made' },
  { key: 'fg_attempted', label: 'FGA', full: 'Field goals attempted', group: 'kicking', statField: 'fg_attempted' },
  { key: 'fg_made_40_plus', label: 'FG 40–49', full: 'Field goals 40–49 yards', group: 'kicking', statField: 'fg_made_40_plus', adv: true },
  { key: 'fg_made_50_plus', label: 'FG 50+', full: 'Field goals 50+ yards', group: 'kicking', statField: 'fg_made_50_plus', adv: true },
  { key: 'xp_made', label: 'XPM', full: 'Extra points made', group: 'kicking', statField: 'xp_made' },
  { key: 'xp_attempted', label: 'XPA', full: 'Extra points attempted', group: 'kicking', statField: 'xp_attempted', adv: true },
  // Defense & special teams
  { key: 'def_sacks', label: 'Sacks', full: 'Sacks', group: 'def_st', statField: 'def_sacks' },
  { key: 'def_interceptions', label: 'INT', full: 'Interceptions', group: 'def_st', statField: 'def_interceptions' },
  { key: 'def_fumble_recoveries', label: 'FR', full: 'Fumble recoveries', group: 'def_st', statField: 'def_fumble_recoveries' },
  { key: 'def_tds', label: 'TD', full: 'Defensive touchdowns', group: 'def_st', statField: 'def_tds' },
  { key: 'def_safeties', label: 'Safety', full: 'Safeties', group: 'def_st', statField: 'def_safeties' },
]

const ADV_KEYS = COLUMNS.filter((c) => c.adv).map((c) => c.key)

const DEFAULT_VISIBLE: ColumnKey[] = [
  'projected',
  'pts',
  'pass_yards',
  'pass_tds',
  'rush_yards',
  'rush_tds',
  'receptions',
  'receiving_yards',
  'receiving_tds',
]

const POSITION_FILTERS = ['All', 'QB', 'RB', 'WR', 'TE', 'K', 'DEF'] as const
type PositionFilter = (typeof POSITION_FILTERS)[number]
const POSITION_LABELS: Record<PositionFilter, string> = {
  All: 'All',
  QB: 'QB',
  RB: 'RB',
  WR: 'WR',
  TE: 'TE',
  K: 'K',
  DEF: 'D/ST',
}

type ScoringKey = 'ppr' | 'half_ppr' | 'standard'
const SCORING_OPTIONS: Array<{ id: ScoringKey; label: string }> = [
  { id: 'ppr', label: 'PPR' },
  { id: 'half_ppr', label: 'Half-PPR' },
  { id: 'standard', label: 'Standard' },
]

/** Which season's totals feed the stat cells. The table opens on — and Reset
 *  returns to — the read's `season.default` (stats-season.ts: the current
 *  season once it has games, last season before). */
type SeasonKey = StatsSeason

const TEAM_OPTIONS = Object.keys(NFL_TEAM_COLORS).sort()
const RECENT_KEY = 'fieldscout.player-search.recent'
const MAX_RECENT_SEARCHES = 5
const DEFAULT_AUTOCOMPLETE_LIMIT = 7

// Rows shown per page; "Show more" appends another page and the page scrolls.
const PAGE_SIZE = 15

type SortKey = 'projected' | 'pts' | { stat: string }

interface SortState {
  key: SortKey
  dir: 'asc' | 'desc'
}

interface PlayersSpreadsheetProps {
  initialPosition?: PositionFilter
}

/** Ordinal for position-rank chips: 1st, 2nd, 3rd, 4th… */
function ord(n: number): string {
  const rem100 = n % 100
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`
  const rem10 = n % 10
  if (rem10 === 1) return `${n}st`
  if (rem10 === 2) return `${n}nd`
  if (rem10 === 3) return `${n}rd`
  return `${n}th`
}

export function PlayersSpreadsheet({ initialPosition = 'All' }: PlayersSpreadsheetProps) {
  const [position, setPosition] = useState<PositionFilter>(initialPosition)
  const [team, setTeam] = useState<string>('')
  const [scoring, setScoring] = useState<ScoringKey>('ppr')
  // The viewer's season pick; null = follow the read's default.
  const [seasonPick, setSeasonPick] = useState<SeasonKey | null>(null)
  const [defaultSeason, setDefaultSeason] = useState<SeasonKey | null>(null)
  const season = shownStatsSeason(seasonPick, defaultSeason)
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [visibleCols, setVisibleCols] = useState<Set<ColumnKey>>(
    () => new Set(DEFAULT_VISIBLE),
  )
  const [advanced, setAdvanced] = useState(false)
  const [showRank, setShowRank] = useState(false)
  const [sort, setSort] = useState<SortState>({ key: 'projected', dir: 'desc' })
  // Load 15 rows at a time; the whole page scrolls and "Show 15 more" appends.
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const { data: favoritedIds } = useFavoritePlayerIds()
  const toggleFavorite = useToggleFavorite()
  const [rows, setRows] = useState<PlayerRow[]>([])
  const [seasons, setSeasons] = useState<{ current: number; last: number }>({
    current: 2026,
    last: 2025,
  })
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const openPlayer = useOpenPlayer()
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    const id = setTimeout(() => setDebounced(query.trim()), 200)
    return () => clearTimeout(id)
  }, [query])

  useEffect(() => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setIsLoading(true)
    setError(null)

    // No limit — the whole pool. This grid sorts and filters client-side, so
    // any bound here makes players unreachable rather than merely unlisted.
    const params = new URLSearchParams({ scoring })
    if (position !== 'All') params.set('positions', position)
    if (team) params.set('teams', team)

    fetch(`/api/players/builder?${params}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`Players failed (${res.status})`)
        return res.json() as Promise<{
          players: PlayerRow[]
          season?: { current: number; last: number; default?: SeasonKey }
        }>
      })
      .then((data) => {
        setRows(data.players ?? [])
        if (data.season) {
          setSeasons({ current: data.season.current, last: data.season.last })
          if (data.season.default) setDefaultSeason(data.season.default)
        }
        setIsLoading(false)
      })
      .catch((err) => {
        if (err.name === 'AbortError') return
        setError(err.message)
        setIsLoading(false)
      })

    return () => controller.abort()
  }, [position, team, scoring])

  const statsOf = (row: PlayerRow) =>
    season === 'current' ? row.stats_current : row.stats_last
  const ptsOf = (row: PlayerRow) =>
    season === 'current' ? row.current_pts : row.last_pts

  const columnValue = (row: PlayerRow, col: ColumnDef): number | null => {
    if (col.key === 'projected') return row.projected_pts
    if (col.key === 'pts') {
      // A K or D/ST with no scored game has no number, not a 0 (K0).
      const games = season === 'current' ? row.current_games : row.last_games
      return games === 0 && !isOffensePosition(row.position) ? null : ptsOf(row)
    }
    return Number(statsOf(row)[col.statField ?? ''] ?? 0)
  }

  const filteredRows = useMemo(() => {
    const q = debounced.toLowerCase()
    if (!q) return rows
    return rows.filter((r) => r.full_name.toLowerCase().includes(q))
  }, [rows, debounced])

  const sortedRows = useMemo(() => {
    const copy = [...filteredRows]
    const dir = sort.dir === 'asc' ? 1 : -1
    copy.sort((a, b) => {
      const av = sortValue(a, sort.key, season)
      const bv = sortValue(b, sort.key, season)
      return (av - bv) * dir
    })
    return copy
  }, [filteredRows, sort, season])

  const visibleColumns = useMemo(
    () => COLUMNS.filter((c) => visibleCols.has(c.key)),
    [visibleCols],
  )

  // Contiguous runs of the same group become spanning header bands
  // (Fantasy points · Passing · Rushing …), ESPN-style.
  const bands = useMemo(() => {
    const out: { group: GroupKey; count: number }[] = []
    for (const c of visibleColumns) {
      const last = out[out.length - 1]
      if (last && last.group === c.group) last.count += 1
      else out.push({ group: c.group, count: 1 })
    }
    return out
  }, [visibleColumns])

  // Position ranks per stat, computed from the fetched rows (the payload has
  // every player for the current filters, so ranks are derived client-side —
  // there is no server-side rank field).
  const rankIndex = useMemo(() => {
    if (!showRank) return null
    const index = new Map<ColumnKey, Map<string, number>>()
    for (const col of visibleColumns) {
      const byPos = new Map<string, { id: string; v: number }[]>()
      for (const row of rows) {
        const v = columnValue(row, col)
        if (v == null || v === 0) continue
        let bucket = byPos.get(row.position)
        if (!bucket) {
          bucket = []
          byPos.set(row.position, bucket)
        }
        bucket.push({ id: row.id, v })
      }
      const colMap = new Map<string, number>()
      const asc = col.higherIsBetter === false
      for (const bucket of byPos.values()) {
        bucket.sort((a, b) => (asc ? a.v - b.v : b.v - a.v))
        bucket.forEach((entry, i) => colMap.set(entry.id, i + 1))
      }
      index.set(col.key, colMap)
    }
    return index
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showRank, rows, visibleColumns, season])

  const toggleColumn = (key: ColumnKey) => {
    setVisibleCols((cur) => {
      const next = new Set(cur)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const toggleAdvanced = (on: boolean) => {
    setAdvanced(on)
    setVisibleCols((cur) => {
      const next = new Set(cur)
      for (const key of ADV_KEYS) {
        if (on) next.add(key)
        else next.delete(key)
      }
      return next
    })
  }

  const resetColumns = () => {
    setVisibleCols(new Set(DEFAULT_VISIBLE))
    setAdvanced(false)
  }

  const resetFilters = () => {
    setQuery('')
    setPosition('All')
    setTeam('')
    setScoring('ppr')
    setSeasonPick(null)
  }

  const handleSort = (col: ColumnDef) => {
    const key: SortKey = col.statField ? { stat: col.statField } : (col.key as 'projected' | 'pts')
    const sameKey = sortKeyEquals(sort.key, key)
    setSort({
      key,
      dir: sameKey ? (sort.dir === 'asc' ? 'desc' : 'asc') : 'desc',
    })
  }

  const sortKeyForColumn = (col: ColumnDef): SortKey =>
    col.statField ? { stat: col.statField } : (col.key as 'projected' | 'pts')

  const showSkeletons = isLoading && rows.length === 0

  // Reset to the first page whenever the result set or ordering changes, so
  // filtering doesn't leave the user deep in a long "show more" list.
  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [debounced, position, team, scoring, season, sort])

  const pagedRows = useMemo(
    () => sortedRows.slice(0, visibleCount),
    [sortedRows, visibleCount],
  )
  const hasMore = visibleCount < sortedRows.length

  const seasonLabel = season === 'current' ? seasons.current : seasons.last
  const ptsHeader = `${seasonLabel} points`

  return (
    <div className="space-y-4">
      {error && (
        <p className="rounded-xl border border-negative bg-negative-soft p-3 text-body font-semibold text-negative-strong">
          {error}
        </p>
      )}

      <Card>
        {/* Row 0 — search */}
        <div className="border-b border-n-4 px-4 py-2.5">
          <SearchAutocomplete
            query={query}
            onQueryChange={setQuery}
            allRows={rows}
          />
        </div>

        {/* Row 1 — positions + table controls */}
        <div className="flex flex-wrap items-center gap-3 border-b border-n-4 px-4 py-3">
          <Tabs
            value={position}
            onValueChange={(v) => setPosition(v as PositionFilter)}
          >
            {/* Boxed, not the bare default: this row filters the table in
                place rather than swapping panels, so it reads as a segmented
                picker — the same frame as the Lists page-mode control. The
                active fill is the position colour instead of accent, which is
                the one sanctioned override of the shared look. */}
            <TabsList appearance="boxed">
              {POSITION_FILTERS.map((p) => (
                <TabsTrigger key={p} value={p} className={POSITION_TAB_ACTIVE[p]}>
                  {POSITION_LABELS[p]}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="ml-auto flex flex-wrap items-center gap-4">
            <label className="flex cursor-pointer items-center gap-2">
              <Switch checked={advanced} onCheckedChange={toggleAdvanced} />
              <span className="text-body font-medium text-n-2">Advanced stats</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <Switch checked={showRank} onCheckedChange={setShowRank} />
              <span className="text-body font-medium text-n-2">Show rank</span>
            </label>
            <CustomizePopover
              visible={visibleCols}
              onToggle={toggleColumn}
              onReset={resetColumns}
            />
          </div>
        </div>

        {/* Row 2 — labeled filters + reset + result count */}
        <div className="flex flex-wrap items-end gap-3 border-b border-n-4 px-4 py-2.5">
          <div className="w-[130px]">
            <div className="mb-1 text-meta font-semibold text-n-6">Pro team</div>
            <Select
              value={team || 'all'}
              onValueChange={(v) => setTeam(v === 'all' ? '' : v)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  All teams
                </SelectItem>
                {TEAM_OPTIONS.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-[124px]">
            <div className="mb-1 text-meta font-semibold text-n-6">Scoring</div>
            <Select
              value={scoring}
              onValueChange={(v) => setScoring(v as ScoringKey)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SCORING_OPTIONS.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-[104px]">
            <div className="mb-1 text-meta font-semibold text-n-6">Season</div>
            <Select
              value={season}
              onValueChange={(v) => setSeasonPick(v as SeasonKey)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="current">
                  {String(seasons.current)}
                </SelectItem>
                <SelectItem value="last">
                  {String(seasons.last)}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button variant="ghost" size="md" onClick={resetFilters}>
            Reset
          </Button>
          <span className="fs-num ml-auto pb-1.5 text-body font-medium text-n-3">
            {sortedRows.length} players · {seasonLabel} season
          </span>
        </div>

        {/* Table — horizontal scroll for wide columns; the page (not the
            table) scrolls vertically, so only the current page of rows is
            mounted. */}
        <div className="overflow-x-auto">
          {/* border-separate (not the ui/table root's border-collapse) so the
              sticky lead columns keep their borders while scrolling. */}
          <table className="w-full min-w-max border-separate border-spacing-0 text-body">
            <thead className="bg-surface-sunken">
              <tr>
                {/* One empty band cell spans the 3 sticky lead columns. */}
                <th
                  colSpan={3}
                  className="sticky left-0 z-[11] border-b border-n-4 bg-surface-sunken"
                />
                {bands.map((b, i) => (
                  <th
                    key={`${b.group}:${i}`}
                    colSpan={b.count}
                    className={cn(
                      'whitespace-nowrap border-b border-n-4 bg-surface-sunken px-[9px] pb-1 pt-2 text-center text-[10px] font-semibold text-n-6',
                      i > 0 && 'border-l border-n-4',
                    )}
                  >
                    {GROUP_LABELS[b.group]}
                  </th>
                ))}
              </tr>
              <tr>
                <StickyTh width="72px">
                  <span className="sr-only">Save</span>
                </StickyTh>
                <StickyTh leftOffset="72px" width="34px" align="right">
                  #
                </StickyTh>
                <StickyTh leftOffset="106px" width="230px">
                  Player
                </StickyTh>
                {visibleColumns.map((c, i) => {
                  const prev = i > 0 ? visibleColumns[i - 1] : undefined
                  const startsGroup = !prev || prev.group !== c.group
                  return (
                    <SortableTh
                      key={c.key}
                      column={c}
                      label={c.key === 'pts' ? ptsHeader : c.label}
                      active={sortKeyEquals(sort.key, sortKeyForColumn(c))}
                      dir={sort.dir}
                      onSort={() => handleSort(c)}
                      groupBoundary={startsGroup}
                    />
                  )
                })}
              </tr>
            </thead>
            {/* The last row drops its hairline — the show-more / footer rule
                below already separates it, so it would double up. */}
            <tbody className="[&>tr:last-child>td]:border-b-0">
              {showSkeletons && (
                <tr>
                  <td colSpan={visibleColumns.length + 3} className="p-3">
                    <div className="space-y-1">
                      {Array.from({ length: 10 }).map((_, i) => (
                        <Skeleton key={i} className="h-9 w-full" />
                      ))}
                    </div>
                  </td>
                </tr>
              )}
              {!isLoading && sortedRows.length === 0 && (
                <tr>
                  <td
                    colSpan={visibleColumns.length + 3}
                    className="p-7 text-center text-body font-medium text-n-3"
                  >
                    {debounced
                      ? `No players match "${debounced}".`
                      : 'No players match these filters.'}
                  </td>
                </tr>
              )}
              {pagedRows.map((row, i) => (
                <PlayerTableRow
                  key={row.id}
                  rank={i + 1}
                  row={row}
                  visibleColumns={visibleColumns}
                  columnValue={columnValue}
                  rankIndex={rankIndex}
                  sortKey={sort.key}
                  favorited={favoritedIds?.has(row.id) ?? false}
                  onToggleFavorite={() =>
                    toggleFavorite.mutate({
                      playerId: row.id,
                      favorited: favoritedIds?.has(row.id) ?? false,
                    })
                  }
                  onOpenPlayer={() => openPlayer(row.id)}
                />
              ))}
            </tbody>
          </table>
        </div>

        {/* Show more */}
        {hasMore && (
          <div className="flex justify-center border-t border-n-4 py-3">
            <Button
              variant="stroke"
              size="sm"
              onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
            >
              Show {Math.min(PAGE_SIZE, sortedRows.length - visibleCount)} more
            </Button>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-n-4 px-4 py-2">
          <span className="fs-num text-meta font-medium text-n-6">
            Showing {pagedRows.length} of {sortedRows.length} players
          </span>
          <span className="text-meta font-medium text-n-6">
            Scroll horizontally for more columns
          </span>
        </div>
      </Card>
    </div>
  )
}

function sortValue(row: PlayerRow, key: SortKey, season: SeasonKey): number {
  if (typeof key === 'object' && 'stat' in key) {
    const stats = season === 'current' ? row.stats_current : row.stats_last
    return Number(stats[key.stat] ?? 0)
  }
  switch (key) {
    case 'projected':
      // Sort missing projections to the bottom — never confuse "no
      // projection" with "0 projected points".
      return row.projected_pts ?? -Infinity
    case 'pts':
      return season === 'current' ? row.current_pts : row.last_pts
    default:
      return 0
  }
}

function sortKeyEquals(a: SortKey, b: SortKey): boolean {
  if (typeof a === 'object' && typeof b === 'object') {
    return a.stat === b.stat
  }
  return a === b
}

function PlayerTableRow({
  rank,
  row,
  visibleColumns,
  columnValue,
  rankIndex,
  sortKey,
  favorited,
  onToggleFavorite,
  onOpenPlayer,
}: {
  rank: number
  row: PlayerRow
  visibleColumns: ColumnDef[]
  columnValue: (row: PlayerRow, col: ColumnDef) => number | null
  rankIndex: Map<ColumnKey, Map<string, number>> | null
  sortKey: SortKey
  favorited: boolean
  onToggleFavorite: () => void
  onOpenPlayer: () => void
}) {
  const initials = row.full_name
    .split(' ')
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')

  return (
    <tr className="lift-row group">
      <StickyTd width="72px">
        <span className="flex items-center gap-1">
          {/* Pin/favorite quick-save + add-to-a-list. */}
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-pressed={favorited}
            aria-label={
              favorited
                ? `Remove ${row.full_name} from favorites`
                : `Save ${row.full_name} to favorites`
            }
            title={favorited ? 'In favorites' : 'Save to favorites'}
            className={cn(
              'flex h-btn-sm w-btn-sm items-center justify-center rounded-pill transition-colors hover:bg-surface-hover',
              favorited ? 'text-accent' : 'text-n-3 hover:text-ink',
            )}
          >
            <Icon name="star" size={13} />
          </button>
          <AddToListPopover
            playerIds={[row.id]}
            playerName={row.full_name}
            triggerVariant="icon"
            align="start"
          />
        </span>
      </StickyTd>
      <StickyTd leftOffset="72px" width="34px" align="right">
        <span className="fs-num text-body font-medium text-n-6">{rank}</span>
      </StickyTd>
      <StickyTd leftOffset="106px" width="230px">
        <div className="flex items-center gap-2.5">
          <Avatar className="h-[26px] w-[26px]">
            <PlayerAvatarImage player={row} alt={row.full_name} />
            <AvatarFallback className="text-[9px]">{initials}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={onOpenPlayer}
              className="block max-w-full truncate text-left text-body font-semibold text-ink transition-colors hover:text-accent focus:outline-none focus-visible:underline"
            >
              {row.full_name}
            </button>
            <div className="mt-0.5 flex items-center gap-1.5">
              <PositionBadge position={row.position} />
              {row.team && (
                <span className="text-meta font-medium text-n-6">
                  {row.team}
                </span>
              )}
              {row.depth_chart_order != null && row.depth_chart_position && (
                <span
                  title={`Depth chart: ${row.depth_chart_position} #${row.depth_chart_order}`}
                  className="fs-num text-meta font-medium text-n-6"
                >
                  · {row.depth_chart_position}
                  {row.depth_chart_order}
                </span>
              )}
            </div>
          </div>
        </div>
      </StickyTd>
      {visibleColumns.map((c, i) => {
        const prev = i > 0 ? visibleColumns[i - 1] : undefined
        const startsGroup = !prev || prev.group !== c.group
        const value = columnValue(row, c)
        const posRank = rankIndex?.get(c.key)?.get(row.id) ?? null
        return (
          <StatCell
            key={c.key}
            column={c}
            value={value}
            posRank={posRank}
            position={row.position}
            groupBoundary={startsGroup}
            sorted={sortKeyEquals(
              sortKey,
              c.statField ? { stat: c.statField } : (c.key as 'projected' | 'pts'),
            )}
          />
        )
      })}
    </tr>
  )
}

function StatCell({
  column,
  value,
  posRank,
  position,
  groupBoundary,
  sorted,
}: {
  column: ColumnDef
  value: number | null
  posRank: number | null
  position: string
  groupBoundary?: boolean
  sorted?: boolean
}) {
  const cellClass = cn(
    'whitespace-nowrap border-b border-n-4 px-[9px] py-1.5 text-right',
    groupBoundary && 'border-l border-n-4',
  )

  // Missing projection / zero counting stat both read as an em dash — we
  // never fabricate a number (see aggregate-fantasy.ts for the rule).
  const empty =
    value == null || (column.key !== 'projected' && column.key !== 'pts' && value === 0)
  if (empty) {
    return (
      <TableCell className={cellClass}>
        <span className="fs-num text-n-6">—</span>
      </TableCell>
    )
  }

  const text =
    column.key === 'projected'
      ? value.toFixed(1)
      : column.key === 'pts'
        ? value.toFixed(0)
        : value.toLocaleString()

  return (
    <TableCell className={cellClass}>
      {/* v7 numbers: medium n-2; the fantasy-point columns and the sorted
          column read as the primary stat (semibold ink); Proj keeps its
          site-wide blue (PROJ_TEXT, D497). */}
      <span
        className={cn(
          'fs-num font-medium text-n-2',
          (column.key === 'projected' || column.key === 'pts' || sorted)
            ? 'font-semibold text-ink'
            : null,
          column.key === 'projected' && PROJ_TEXT,
        )}
      >
        {text}
      </span>
      {posRank != null && (
        <div className="fs-num text-micro font-medium text-n-6">
          {ord(posRank)} {position}
        </div>
      )}
    </TableCell>
  )
}

function SortableTh({
  column,
  label,
  active,
  dir,
  onSort,
  groupBoundary,
}: {
  column: ColumnDef
  label: string
  active: boolean
  dir: 'asc' | 'desc'
  onSort: () => void
  groupBoundary?: boolean
}) {
  return (
    <TableHead
      className={cn(
        'h-auto whitespace-nowrap border-b border-n-4 bg-surface-sunken px-[9px] py-2 text-right align-bottom',
        groupBoundary && 'border-l border-n-4',
        active && 'text-accent',
      )}
      aria-sort={active ? (dir === 'desc' ? 'descending' : 'ascending') : undefined}
    >
      <button
        type="button"
        onClick={onSort}
        title={column.full}
        className="inline-flex w-full items-center justify-end gap-1 transition-colors hover:text-accent"
      >
        <span>{label}</span>
        {active && (
          <Icon
            name="arrow-bottom"
            size={10}
            className={cn(dir === 'asc' && 'rotate-180')}
          />
        )}
      </button>
    </TableHead>
  )
}

function CustomizePopover({
  visible,
  onToggle,
  onReset,
}: {
  visible: Set<ColumnKey>
  onToggle: (key: ColumnKey) => void
  onReset: () => void
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="stroke" size="sm">
          <Icon name="setup" size={13} /> Customize
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-[480px] w-64 overflow-y-auto p-0">
        <div className="flex items-center justify-between gap-2 border-b border-n-4 px-3 py-2">
          <span className="text-meta font-semibold text-n-6">Show columns</span>
          <button
            type="button"
            onClick={onReset}
            className="text-body font-semibold text-accent transition-colors hover:text-accent-strong"
          >
            Reset columns
          </button>
        </div>
        <div className="py-1">
          {GROUP_ORDER.map((group) => (
            <div key={group}>
              <div className="px-3 pb-0.5 pt-2 text-meta font-semibold text-n-6">
                {GROUP_LABELS[group]}
              </div>
              {COLUMNS.filter((c) => c.group === group).map((c) => {
                const checked = visible.has(c.key)
                return (
                  <button
                    key={c.key}
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={checked}
                    onClick={() => onToggle(c.key)}
                    className="group flex w-full items-center gap-2 px-3 py-1 text-left text-body font-medium text-ink transition-colors hover:bg-surface-sunken"
                  >
                    {/* Static check tile (the ui/checkbox recipe) — a real
                        Checkbox here would nest a button inside a button. */}
                    <span
                      className={cn(
                        'flex size-[14px] shrink-0 items-center justify-center rounded-sm transition-colors',
                        checked
                          ? 'bg-accent text-accent-foreground'
                          : 'bg-white shadow-ring-control group-hover:shadow-ring-control-hover',
                      )}
                    >
                      {checked && <Icon name="check" size={10} />}
                    </span>
                    <span>{c.full}</span>
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

function SearchAutocomplete({
  query,
  onQueryChange,
  allRows,
}: {
  query: string
  onQueryChange: (v: string) => void
  allRows: PlayerRow[]
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [open, setOpen] = useState(false)
  const [recents, setRecents] = useState<string[]>([])

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const raw = window.localStorage.getItem(RECENT_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          setRecents(
            parsed
              .filter((s) => typeof s === 'string')
              .slice(0, MAX_RECENT_SEARCHES),
          )
        }
      }
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    if (!open) return
    function handleClick(e: MouseEvent) {
      if (!containerRef.current) return
      if (!containerRef.current.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('mousedown', handleClick)
    return () => window.removeEventListener('mousedown', handleClick)
  }, [open])

  const openPlayer = useOpenPlayer()

  const persistRecent = (value: string) => {
    const trimmed = value.trim()
    if (!trimmed) return
    setRecents((cur) => {
      const next = [trimmed, ...cur.filter((r) => r !== trimmed)].slice(
        0,
        MAX_RECENT_SEARCHES,
      )
      try {
        window.localStorage.setItem(RECENT_KEY, JSON.stringify(next))
      } catch {
        // ignore
      }
      return next
    })
  }

  const showingRecents = query.trim().length === 0 && recents.length > 0

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (q.length === 0) {
      if (recents.length > 0) return null
      return allRows
        .slice()
        .sort((a, b) => a.full_name.localeCompare(b.full_name))
        .slice(0, DEFAULT_AUTOCOMPLETE_LIMIT)
    }
    return allRows
      .filter((p) => p.full_name.toLowerCase().includes(q))
      .slice(0, DEFAULT_AUTOCOMPLETE_LIMIT)
  }, [query, recents.length, allRows])

  return (
    <div ref={containerRef} className="relative max-w-[272px]">
      <div className="flex h-input items-center gap-2 rounded-md bg-surface-sunken px-2.5 shadow-well transition-[background-color,box-shadow] hover:bg-surface-control focus-within:bg-white focus-within:shadow-field">
        <Icon name="search" size={13} className="text-n-6" />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onQueryChange(e.target.value)
            setOpen(true)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && query.trim()) {
              persistRecent(query.trim())
              setOpen(false)
            }
            if (e.key === 'Escape') setOpen(false)
          }}
          onBlur={() => {
            if (query.trim()) persistRecent(query.trim())
          }}
          placeholder="Search players…"
          className="h-full flex-1 bg-transparent text-body font-medium text-ink outline-none placeholder:text-n-6"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            aria-label="Clear search"
            className="text-n-6 transition-colors hover:text-ink"
          >
            <Icon name="close" size={12} />
          </button>
        )}
      </div>

      {open && (
        // A true overlay (absolutely-positioned suggestion menu) — it floats
        // above the table, so it keeps its resting shadow (CLAUDE.md → Elevation).
        <div className="absolute left-0 top-full z-30 mt-1 w-72 overflow-hidden rounded-xl bg-white shadow-hard-8">
          {showingRecents && (
            <div>
              <p className="border-b border-n-4 px-3 py-2 text-meta font-semibold text-n-6">
                Recent searches
              </p>
              <ul className="py-1">
                {recents.map((r) => (
                  <li key={r}>
                    <button
                      type="button"
                      onClick={() => {
                        onQueryChange(r)
                        setOpen(false)
                      }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-body font-medium text-ink transition-colors hover:bg-surface-sunken"
                    >
                      <Icon name="search" size={12} className="text-n-6" />
                      <span>{r}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!showingRecents && suggestions && suggestions.length > 0 && (
            <ul className="py-1">
              {suggestions.map((p) => (
                <li key={p.id}>
                  <Link
                    href={playerPageHref(p.id)}
                    onClick={(e) => {
                      persistRecent(query.trim() || p.full_name)
                      setOpen(false)
                      // D494 (R1529): a plain click opens the mini card first;
                      // a modified click (new tab) keeps the deep link.
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
                      e.preventDefault()
                      openPlayer(p.id)
                    }}
                    className="flex items-center gap-2 px-3 py-1.5 text-body font-semibold text-ink transition-colors hover:bg-surface-sunken"
                  >
                    <span className="truncate">{p.full_name}</span>
                    <span className="ml-auto text-meta font-medium text-n-6">
                      {p.position}
                      {p.team ? ` · ${p.team}` : ''}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {!showingRecents && (!suggestions || suggestions.length === 0) && (
            <p className="px-3 py-3 text-center text-body font-medium text-n-3">
              No matches.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

/** Sticky lead header cell — opaque so scrolled columns slide beneath it. */
function StickyTh({
  children,
  align = 'left',
  width,
  leftOffset,
}: {
  children: React.ReactNode
  align?: 'left' | 'right'
  width?: string
  leftOffset?: string
}) {
  return (
    <TableHead
      style={{ width, position: 'sticky', left: leftOffset ?? 0, zIndex: 11 }}
      className={cn(
        'h-auto border-b border-n-4 bg-surface-sunken px-[9px] py-2 align-bottom',
        // v7 lead inset: the first column starts ~21px in.
        leftOffset == null && 'pl-5 pr-0',
        align === 'right' ? 'text-right' : 'text-left',
      )}
    >
      {children}
    </TableHead>
  )
}

/** Sticky lead body cell — its own fill must follow the row hover/selection
 *  because a transparent sticky cell would show columns sliding beneath. */
function StickyTd({
  children,
  align = 'left',
  width,
  leftOffset,
  highlight,
}: {
  children: React.ReactNode
  align?: 'left' | 'right'
  width?: string
  leftOffset?: string
  highlight?: boolean
}) {
  return (
    <TableCell
      style={{ width, position: 'sticky', left: leftOffset ?? 0, zIndex: 5 }}
      className={cn(
        'border-b border-n-4 px-[9px] py-1.5 transition-colors',
        leftOffset == null && 'pl-5 pr-0',
        highlight ? 'bg-accent-soft' : 'bg-white group-hover:bg-surface-sunken',
        align === 'right' ? 'text-right' : 'text-left',
      )}
    >
      {children}
    </TableCell>
  )
}
