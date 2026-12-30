'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'

import { SidebarResizeHandle } from '@/components/layout/sidebar-resize-handle'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Icon, type IconName } from '@/components/ui/icon'
import { Skeleton } from '@/components/ui/skeleton'
import { segmentItemVariants } from '@/components/ui/tabs'
import { useAuth } from '@/hooks/use-auth'
import { useLeagueScoringFamily } from '@/hooks/use-draft-pool'
import { useLeague, type LeagueDetail } from '@/hooks/use-league'
import { useRoomEntryTarget } from '@/hooks/use-room-entry-target'
import { useSlidingPill } from '@/hooks/use-sliding-pill'
import { useStandings } from '@/hooks/use-standings'
import { deriveRosterSize } from '@/lib/leagues/settings/league-settings'
import { cn } from '@/lib/utils'
import { useCommishOverrideStore, useOverrideMode, useOverrideSaving } from '@/stores/commish-override-store'
import { SIDEBAR_DIMENSIONS, useUIStore } from '@/stores/ui-store'

import { Crest } from './league-cells'
import {
  LEAGUE_STATUS_BADGE,
  OVERRIDE_ON_INDICATOR,
  SCORING_FAMILY_LABEL,
  activeLeagueSection,
  identityLine,
  leagueMoreItems,
  leagueTabs,
  seasonStarted,
  type LeagueMoreKey,
  type LeagueTabKey,
} from './league-shell-ops'
import { formatRecord } from './standings-table-ops'

/**
 * The left sidebar, and it belongs to a league (Chris, 2026-12-30: "the user
 * will then get a left hand sidebar for navigating their league pages … a
 * left hand sidebar that is contextual rather than persistent"). The app
 * shell shows it on every page of a league and nowhere else; the main menu is
 * in the top bar (`layout/main-nav.tsx`).
 *
 * Top: the league, your team, the record and rank. Then the six league pages
 * and, under a rule, the ones visited a handful of times a season — all in
 * view, no More menu. Drag its edge to resize; minimise it to icons.
 *
 * Reads only the league detail query the pages already share, the viewer's
 * standings row (record / rank — omitted until the season has results) and
 * the scoring family. Playoff odds are not computed anywhere, so they are
 * not shown. Desktop only: on a phone the dock is the league's navigation.
 */
export function LeagueSidebar({ leagueId }: { leagueId: string }) {
  const league = useLeague(leagueId)
  const width = useUIStore((s) => s.sidebarWidth)
  const collapsed = useUIStore((s) => s.isSidebarCollapsed)
  const toggleCollapsed = useUIStore((s) => s.toggleSidebarCollapsed)

  // Animate the width only once it is on screen.
  const [animateWidth, setAnimateWidth] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => setAnimateWidth(true))
    return () => cancelAnimationFrame(id)
  }, [])

  // A league that can't be read has no pages to list; the page says why.
  if (league.isError && !league.data) return null
  const toggleLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar'

  return (
    <aside
      style={{ width: collapsed ? SIDEBAR_DIMENSIONS.collapsed : width }}
      className={cn(
        'relative hidden shrink-0 flex-col border-r border-n-4 bg-white pb-[7px] text-ink desk:flex',
        collapsed ? 'px-[5px]' : 'px-2',
        animateWidth && 'transition-[width] duration-200',
      )}
      aria-label="League sidebar"
      data-league-sidebar
    >
      <div className="min-h-0 flex-1 -mx-1 overflow-y-auto overflow-x-hidden px-1 py-px scrollbar-none">
        {league.data ? (
          <LeagueSidebarBody leagueId={leagueId} data={league.data} collapsed={collapsed} />
        ) : (
          <SidebarSkeleton collapsed={collapsed} />
        )}
      </div>
      <button
        type="button"
        onClick={toggleCollapsed}
        title={toggleLabel}
        aria-label={toggleLabel}
        className={cn(
          'mt-1 flex size-btn-md shrink-0 items-center justify-center rounded-pill text-n-6 transition-colors hover:bg-surface-hover hover:text-ink',
          collapsed && 'self-center',
        )}
      >
        <Icon name="burger" size={14} />
      </button>
      <SidebarResizeHandle />
    </aside>
  )
}

const PAGE_ICON: Record<LeagueTabKey | LeagueMoreKey, IconName> = {
  home: 'dashboard',
  team: 'profile',
  matchup: 'cup',
  players: 'table',
  schedule: 'calendar',
  stats: 'chart',
  settings: 'gear',
  draft: 'rocket',
  trades: 'transfer',
  members: 'team',
  activity: 'clock',
}

const rowClass = cn(segmentItemVariants({ appearance: 'boxed', shape: 'label' }), 'h-nav-tile w-full justify-start gap-[9px] rounded-md data-[state=inactive]:text-n-3')

/** The league's identity and its pages (also the render-test surface). */
export function LeagueSidebarBody({
  leagueId,
  data,
  collapsed = false,
}: {
  leagueId: string
  data: LeagueDetail
  collapsed?: boolean
}) {
  const pathname = usePathname() ?? ''
  const { user } = useAuth()
  const roomEntry = useRoomEntryTarget()
  const slidingRef = useSlidingPill<HTMLElement>(null)
  const myTeamId = data.members.find((m) => m.user_id && m.user_id === user?.id)?.team_id ?? null
  const status = data.league.status
  const active = activeLeagueSection(pathname, leagueId, myTeamId)
  const identity = useIdentity(leagueId, data, myTeamId)
  const row = cn(rowClass, collapsed && 'justify-center gap-0 px-0')

  const face = (key: LeagueTabKey | LeagueMoreKey, label: string) => (
    <>
      <Icon name={PAGE_ICON[key]} size={14} />
      <span className={cn('truncate leading-normal', collapsed && 'sr-only')}>{label}</span>
    </>
  )

  return (
    <>
      <LeagueIdentity {...identity} collapsed={collapsed} />
      <nav ref={slidingRef} className="flex flex-col gap-0.5" aria-label="League pages" data-league-nav>
        {leagueTabs(leagueId, status, myTeamId).map((tab) =>
          tab.href ? (
            <Link
              key={tab.key}
              href={tab.href}
              title={collapsed ? tab.label : undefined}
              className={row}
              data-state={active === tab.key ? 'active' : 'inactive'}
              aria-current={active === tab.key ? 'page' : undefined}
              data-nav={tab.key}
            >
              {face(tab.key, tab.label)}
            </Link>
          ) : (
            // A page with no meaning in this league state is shown disabled
            // with its reason — never a dead link.
            <span
              key={tab.key}
              className={cn(row, 'cursor-not-allowed opacity-40 data-[state=inactive]:hover:bg-transparent')}
              data-state="inactive"
              aria-disabled="true"
              title={collapsed ? `${tab.label}: ${tab.disabledReason}` : (tab.disabledReason ?? undefined)}
              data-nav={tab.key}
              data-nav-disabled={tab.disabledReason ?? ''}
            >
              {face(tab.key, tab.label)}
            </span>
          ),
        )}
        <div className="mx-1 my-1.5 h-px shrink-0 bg-n-4" aria-hidden />
        {leagueMoreItems(leagueId, status).map((item) => (
          <Link
            key={item.key}
            href={item.href}
            title={collapsed ? item.label : undefined}
            className={row}
            data-state={active === item.key ? 'active' : 'inactive'}
            aria-current={active === item.key ? 'page' : undefined}
            data-nav={item.key}
            {...(item.room ? roomEntry : {})}
          >
            {face(item.key, item.label)}
          </Link>
        ))}
      </nav>
    </>
  )
}

/** Holds the same room while the league loads, so nothing jumps. */
function SidebarSkeleton({ collapsed }: { collapsed: boolean }) {
  return (
    <div aria-busy="true" data-league-sidebar-loading>
      <div className={cn('flex items-center gap-2 pb-3 pt-3', collapsed ? 'justify-center' : 'px-1.5')}>
        <Skeleton className={cn('shrink-0 rounded-md', collapsed ? 'size-[26px]' : 'size-8')} />
        {!collapsed && <Skeleton className="h-3 w-24" />}
      </div>
      <div className="flex flex-col gap-0.5">
        {Array.from({ length: 11 }, (_, i) => (
          <div key={i} className={cn('flex h-nav-tile items-center gap-[9px]', collapsed ? 'justify-center' : 'px-[9px]')}>
            <Skeleton className="size-3.5 shrink-0" />
            {!collapsed && <Skeleton className="h-2.5 w-20" />}
          </div>
        ))}
      </div>
    </div>
  )
}

interface IdentityProps {
  teamName: string | null
  leagueName: string
  leagueAvatar: string | null
  line: string
  status: string
  record: string | null
  rank: number | null
}

function useIdentity(leagueId: string, data: LeagueDetail, myTeamId: string | null): IdentityProps {
  const started = seasonStarted(data.league.status)
  const standings = useStandings(started ? leagueId : undefined)
  const scoring = useLeagueScoringFamily(leagueId)
  const myRow = myTeamId ? standings.data?.standings.find((r) => r.team_id === myTeamId) : undefined
  // A record only once a week has gone final — never an invented 0-0.
  const hasResults = Boolean(myRow && standings.data?.reason !== 'no_final_weeks' && myRow.games > 0)
  const teamName = myTeamId ? (data.teams.find((t) => t.id === myTeamId)?.name ?? null) : null
  const teamCount = data.teams.filter((t) => t.status !== 'retired').length || data.settings.team_count
  return {
    teamName,
    leagueName: data.league.name,
    leagueAvatar: data.league.avatar_url,
    line: identityLine(
      teamCount,
      data.settings.roster_settings ? deriveRosterSize(data.settings.roster_settings) : null,
      scoring.family ? SCORING_FAMILY_LABEL[scoring.family] : null,
    ),
    status: data.league.status,
    record: hasResults && myRow ? formatRecord(myRow) : null,
    rank: hasResults && myRow ? myRow.rank : null,
  }
}

/** League crest + name, your team under it, then record / rank (the league's
 *  status until there is a record) and the league line. */
function LeagueIdentity({
  teamName,
  leagueName,
  leagueAvatar,
  line,
  status,
  record,
  rank,
  collapsed,
}: IdentityProps & { collapsed: boolean }) {
  const statusBadge = LEAGUE_STATUS_BADGE[status] ?? { label: status, variant: 'stroke' as const }
  if (collapsed) {
    return (
      <div className="flex justify-center pb-3 pt-3" title={leagueName} data-league-identity>
        <Crest name={leagueName} src={leagueAvatar} className="size-[26px]" />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2 px-1.5 pb-3 pt-3" data-league-identity>
      <div className="flex min-w-0 items-center gap-2">
        <Crest name={leagueName} src={leagueAvatar} className="size-8" fallbackClassName="text-[11px]" />
        <div className="min-w-0">
          <div className="line-clamp-2 break-words text-[12px] font-bold leading-tight tracking-[-0.01em]" title={leagueName}>
            {leagueName}
          </div>
          {teamName && (
            <div className="mt-0.5 truncate text-[10px] font-medium text-n-3" title={teamName} data-identity-team>
              {teamName}
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {record !== null ? (
          <Badge variant="green" data-identity-record>
            {record}
          </Badge>
        ) : (
          <Badge variant={statusBadge.variant} data-identity-status>
            {statusBadge.label}
          </Badge>
        )}
        {rank !== null && (
          <Badge variant="stroke" data-identity-rank>
            Rank #{rank}
          </Badge>
        )}
      </div>
      <div className="text-[10px] font-medium leading-[1.4] text-n-6" data-identity-line>
        {line}
      </div>
    </div>
  )
}

/**
 * The strip over a league page while the commissioner's override mode is on —
 * nothing otherwise. The league pages title themselves (`LeaguePageTitle`),
 * so this is all the shell puts above them.
 */
export function LeagueOverrideBar({ leagueId }: { leagueId: string }) {
  const { data } = useLeague(leagueId)
  const overrideOn = useOverrideMode(leagueId)
  const isCommish = data?.my_role === 'commissioner' || data?.my_role === 'co_commissioner'
  if (!overrideOn || !isCommish) return null
  return (
    <div className="flex h-10 shrink-0 items-center border-b border-n-4 bg-white px-7" data-league-header>
      <OverrideIndicator />
    </div>
  )
}

/** While override mode is on: a slim reminder with its off switch. It is
 *  turned ON only from League settings / the Commissioner console. */
function OverrideIndicator() {
  const exit = useCommishOverrideStore((s) => s.exit)
  // R1460: the same in-flight lock OverrideModeBar gave its switch — the
  // mode cannot be turned off under a save that is still on the wire.
  const busy = useOverrideSaving()
  return (
    <div className="flex shrink-0 items-center gap-2" role="status" data-override-indicator>
      <Badge variant="black">{OVERRIDE_ON_INDICATOR}</Badge>
      <Button
        variant="stroke"
        size="sm"
        disabled={busy}
        title={busy ? 'Wait for the save to finish.' : undefined}
        onClick={() => {
          if (busy) return
          exit()
        }}
        data-override-off
        data-override-toggle-blocked={busy ? 'saving' : undefined}
      >
        Turn off
      </Button>
    </div>
  )
}
