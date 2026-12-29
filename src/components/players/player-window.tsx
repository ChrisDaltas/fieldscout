'use client'

import { useQueryClient } from '@tanstack/react-query'
import { usePathname, useRouter } from 'next/navigation'
import { useCallback, useEffect } from 'react'

import type { PoolPlayer } from '@/components/draft/available-players-ops'
import { DraftCardActions, GlobalLeaguesExpander, LeagueCardActions } from '@/components/players/player-card-actions'
import { GLOBAL_CARD_CONTEXT, type PlayerCardContext } from '@/components/players/player-card-context'
import { PlayerDetailActions } from '@/components/players/player-detail-actions'
import {
  BioPanel,
  GameLogPanel,
  StatsPanel,
  WeeklyPointsList,
} from '@/components/players/player-detail-panels'
import { playerPageHref, vitalCells } from '@/components/players/player-page-ops'
import { onPlayerPage } from '@/components/players/player-routes'
import { PositionBadge } from '@/components/players/position-badge'
import {
  WindowShell,
  type DetailWindowTab,
} from '@/components/shared/window-shell'
import { PlayerAvatarImage } from '@/components/players/player-image'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Skeleton } from '@/components/ui/skeleton'
import { playerInHand } from '@/hooks/use-player-pool'
import {
  usePlayerStats,
  type PlayerStatsPlayer,
} from '@/hooks/use-player-stats'
import { featureFlags } from '@/lib/feature-flags'
import { NFL_TEAM_COLORS } from '@/lib/nfl-team-colors'
import { cn } from '@/lib/utils'
import {
  usePlayerWindowsStore,
  type PlayerWindowState,
} from '@/stores/player-windows-store'
import { usePlayerModalStore } from '@/stores/player-modal-store'
import { usePlayerPageListStore } from '@/stores/player-page-list-store'

interface PlayerWindowProps {
  window: PlayerWindowState
  stackIndex: number
  zIndex: number
  isTop: boolean
}

/**
 * One floating player mini card — Field Scout reskin of the draggable,
 * multi-instance WindowShell. Identity header (drag handle), vitals grid,
 * leagues expander + list actions, then the tab set.
 */
export function PlayerWindow({
  window: win,
  stackIndex,
  zIndex,
  isTop,
}: PlayerWindowProps) {
  const { playerId, listContext, readOnly, context } = win
  const closeWindow = usePlayerWindowsStore((s) => s.close)
  const openPlayerView = usePlayerModalStore((s) => s.openPlayerView)
  const focusWindow = usePlayerWindowsStore((s) => s.focus)
  const setPosition = usePlayerWindowsStore((s) => s.setPosition)
  const savedPosition = usePlayerWindowsStore((s) => s.positions[playerId])
  const { data, isLoading, error } = usePlayerStats(playerId)
  // Who he is, from the player list already here, so the card opens with his
  // face and name at once and only the numbers are still on their way.
  const queryClient = useQueryClient()
  const known: PlayerIdentity | null = data?.player ?? playerInHand(queryClient, playerId)

  const handleClose = useCallback(
    () => closeWindow(playerId),
    [closeWindow, playerId],
  )
  const handleFocus = useCallback(
    () => focusWindow(playerId),
    [focusWindow, playerId],
  )
  const handlePositionChange = useCallback(
    (pos: { x: number; y: number }) => setPosition(playerId, pos),
    [setPosition, playerId],
  )
  // The expand arrow closes the card and goes to his page, in the league the
  // card was opened in. In a draft room it opens the pop-up over the room
  // instead: nobody leaves a draft to look at a player.
  const router = useRouter()
  const pathname = usePathname()
  const inDraft = usePlayerWindowsStore((s) => context.kind === 'draft' || s.ambient?.kind === 'draft')
  const handOverList = usePlayerPageListStore((s) => s.handOver)
  const expandLeagueId = context.kind === 'league' ? context.leagueId : null
  const pageHref = playerPageHref(playerId, expandLeagueId)
  const openLabel = inDraft ? 'Open player view' : 'Open player page'
  useEffect(() => {
    if (!inDraft) router.prefetch(pageHref)
  }, [inDraft, router, pageHref])
  // D494: Expand carries the list context too, so Remove is still offered.
  const handleExpand = useCallback(() => {
    closeWindow(playerId)
    if (inDraft) {
      openPlayerView(playerId, expandLeagueId, listContext)
      return
    }
    const here = onPlayerPage(pathname, window.location.search, playerId, expandLeagueId)
    if (listContext || !here) handOverList(playerId, listContext)
    if (!here) router.push(pageHref)
  }, [closeWindow, playerId, inDraft, openPlayerView, expandLeagueId, listContext, pathname, handOverList, router, pageHref])

  const tabs: DetailWindowTab[] = data
    ? [
        {
          value: 'overview',
          label: 'Overview',
          content: <WeeklyPointsList data={data} />,
        },
        { value: 'stats', label: 'Stats', content: <StatsPanel data={data} /> },
        {
          value: 'log',
          label: 'Game log',
          content: <GameLogPanel data={data} />,
        },
        { value: 'bio', label: 'Bio', content: <BioPanel player={data.player} /> },
      ]
    : []

  return (
    <WindowShell
      title={known ? known.full_name : 'Player details'}
      onClose={handleClose}
      onFocus={handleFocus}
      onExpand={handleExpand}
      expandLabel={openLabel}
      zIndex={zIndex}
      stackIndex={stackIndex}
      initialPosition={savedPosition}
      onPositionChange={handlePositionChange}
      isTop={isTop}
      loading={isLoading}
      error={error ? error.message : null}
      loadingFallback={<PlayerWindowSkeleton identity={!known} />}
      header={known ? <MiniCardHeader player={known} /> : null}
      tabs={tabs}
    >
      {data && (
        <>
          <VitalsGrid player={data.player} />
          <LeaguesAndActionsRow
            player={data.player}
            context={context}
            actions={
              <PlayerDetailActions
                player={data.player}
                listContext={listContext}
                readOnly={readOnly}
                onRemoved={handleClose}
                onOpenPlayer={handleExpand}
                openLabel={openLabel}
              />
            }
          />
        </>
      )}
    </WindowShell>
  )
}

// ---------------------------------------------------------------------------
// Header — v7: round headshot with a team-colour ring, name, position pill +
// team · bye in grey
// ---------------------------------------------------------------------------

/** Status designation chip (Q / D / O / IR …) after the name, kit-style. */
const STATUS_CHIPS: Record<string, { label: string; tone: 'caution' | 'negative' }> = {
  Questionable: { label: 'Q', tone: 'caution' },
  Doubtful: { label: 'D', tone: 'caution' },
  Out: { label: 'O', tone: 'negative' },
  IR: { label: 'IR', tone: 'negative' },
  PUP: { label: 'PUP', tone: 'negative' },
  Suspended: { label: 'SUS', tone: 'negative' },
  injured: { label: 'IR', tone: 'negative' },
}

/** What the card's header shows: the read's own row, or the player list's
 *  (which has no injury detail yet). */
type PlayerIdentity = Pick<PlayerStatsPlayer, 'id' | 'full_name' | 'position' | 'team' | 'headshot_url' | 'status' | 'bye_week'> &
  Partial<Pick<PlayerStatsPlayer, 'injury_body_part' | 'injury_notes'>>

function MiniCardHeader({ player }: { player: PlayerIdentity }) {
  const initials = player.full_name
    .split(' ')
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()
  const status = player.status ? STATUS_CHIPS[player.status] : undefined
  // v7 headshot ring: white gap, then the team colour (data, not a token).
  const teamColor = player.team ? NFL_TEAM_COLORS[player.team]?.primary : undefined

  return (
    <div className="flex min-w-0 items-center gap-[11px]">
      <Avatar
        className="size-10"
        style={teamColor ? { boxShadow: `0 0 0 1px #fff, 0 0 0 2.5px ${teamColor}` } : undefined}
      >
        <PlayerAvatarImage player={player} alt={player.full_name} />
        <AvatarFallback className="text-[13px] text-n-3">{initials}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[15px] font-bold leading-tight tracking-[-0.02em]">
          <span className="truncate">{player.full_name}</span>
          {status && (
            <span
              title={
                [player.injury_body_part, player.injury_notes]
                  .filter(Boolean)
                  .join(' — ') || undefined
              }
              className={cn(
                'inline-flex h-4 shrink-0 items-center rounded-pill px-1.5 text-[9px] font-semibold leading-none tracking-normal',
                status.tone === 'caution'
                  ? 'bg-caution-soft text-caution-strong'
                  : 'bg-negative-soft text-negative-strong',
              )}
            >
              {status.label}
              {player.injury_body_part && (
                <span className="ml-1 font-medium opacity-80">
                  — {player.injury_body_part}
                </span>
              )}
            </span>
          )}
        </p>
        <p className="mt-1 flex items-center gap-1.5">
          <PositionBadge position={player.position} />
          <span className="truncate text-[11px] font-semibold text-n-3">
            {player.team ?? 'FA'}
            {player.bye_week != null ? ` · Bye ${player.bye_week}` : ''}
          </span>
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Vitals — v7 mini tiles under the header
// ---------------------------------------------------------------------------

function VitalsGrid({ player }: { player: PlayerStatsPlayer }) {
  // The card keeps every cell (a "—" where there is no source); the full
  // page omits them. One cell builder for both (player-page-ops).
  const cells = vitalCells(player, new Date())

  return (
    <div className="grid shrink-0 grid-cols-4 gap-1.5 px-3.5 pb-3">
      {cells.map(({ label, value }) => (
        <div
          key={label}
          className="min-w-0 rounded-lg bg-surface-sunken px-2 py-[7px]"
        >
          <p className="truncate text-[9px] font-semibold leading-tight text-n-3">
            {label}
          </p>
          <p className="fs-num mt-0.5 truncate text-[13px] font-bold leading-tight tracking-[-0.01em]">
            {value ?? '—'}
          </p>
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Leagues expander + actions row
// ---------------------------------------------------------------------------

/**
 * The actions block (League UX batch 2 — the prototype's PlayerCard): what
 * the card can DO depends on where it was opened.
 *
 * - From a league page: where he is in that league and the one move that
 *   fits — Add / Claim / FAAB bid, Drop, or Propose trade
 *   (`LeagueCardActions`, each closed door with its reason).
 * - From the draft room: Queue (the seat's Targets).
 * - Anywhere else: the viewer's leagues, each with where he is there and a
 *   door into that league's card (`GlobalLeaguesExpander`).
 *
 * The list actions (Add to list, More) ride along in every context. With
 * the leagues release gated off, only they render.
 */
function LeaguesAndActionsRow({
  player,
  context,
  actions,
}: {
  player: PlayerStatsPlayer
  context: PlayerCardContext
  actions: React.ReactNode
}) {
  const leaguesEnabled = featureFlags.leagues
  const pool: PoolPlayer = {
    id: player.id,
    full_name: player.full_name,
    position: player.position,
    team: player.team,
    adp: player.adp,
    headshot_url: player.headshot_url,
    status: player.status,
  }
  const setContext = usePlayerWindowsStore((s) => s.setContext)

  return (
    <div className="flex flex-col gap-2 border-y border-n-4 px-3.5 py-3" data-card-actions={context.kind}>
      {leaguesEnabled && context.kind === 'league' && (
        <>
          <LeagueCardActions player={pool} leagueId={context.leagueId} />
          <button
            type="button"
            onClick={() => setContext(player.id, GLOBAL_CARD_CONTEXT)}
            className="self-start text-[10px] font-semibold text-n-3 underline decoration-transparent underline-offset-2 transition-colors hover:text-accent hover:decoration-current"
            data-card-all-leagues
          >
            See all my leagues
          </button>
        </>
      )}
      {leaguesEnabled && context.kind === 'global' && <GlobalLeaguesExpander player={pool} />}
      <div className="flex flex-wrap items-center gap-1.5">
        {context.kind === 'draft' && <DraftCardActions playerId={player.id} context={context} />}
        {/* Downsize the (shared) action buttons to the mini-card scale. */}
        <span className="ml-auto flex flex-wrap items-center justify-end gap-1.5 [&>a]:h-btn-sm [&>a]:px-[9px] [&>a]:text-[10px] [&>button]:h-btn-sm [&>button]:px-[9px] [&>button]:text-[10px]">
          {actions}
        </span>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Loading skeleton
// ---------------------------------------------------------------------------

/** `identity`: the header's own placeholder, when nothing is known yet. */
function PlayerWindowSkeleton({ identity }: { identity: boolean }) {
  return (
    <div className="space-y-3 p-3.5">
      {identity && (
        <div className="flex items-center gap-[11px]">
          <Skeleton className="size-10 rounded-full" />
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-24" />
          </div>
        </div>
      )}
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-28 w-full" />
    </div>
  )
}
