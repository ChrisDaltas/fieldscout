'use client'

import * as DialogPrimitive from '@radix-ui/react-dialog'
import { useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type MutableRefObject } from 'react'

import type { PoolPlayer } from '@/components/draft/available-players-ops'
import { ListPickerSheet, useListRemoval } from '@/components/mobile/player/list-picker-sheet'
import { PlayerMoveSheet, type MoveSheetKind } from '@/components/mobile/player/player-move-sheet'
import { LeaguesTab, QueueButton, TransactionsTab } from '@/components/mobile/player/profile-leagues'
import {
  bioLine,
  currentWeekOf,
  headerColors,
  injuryDetail,
  jerseyText,
  PRESS,
  scoringChipLabel,
  scoringChipName,
  statusPill,
  stripCells,
  teamLine,
} from '@/components/mobile/player/profile-ops'
import { GameLogTab, HistoryTab, TeamTab } from '@/components/mobile/player/profile-stats-tabs'
import { MPlayerHighlights } from '@/components/mobile/player/profile-highlights'
import { PAGE_TAB_KEY, profileTabFor } from '@/components/mobile/player/profile-page-tab'
import { SummaryTab } from '@/components/mobile/player/profile-summary'
import { isPlainClick, markProfileResume, nflTeamDoor, useProfileResume, type TeamDoor } from '@/components/mobile/player/profile-team-door'
import { trailBackTo, usePageHoldsDraft, useProfileUiStore, type ProfileDraftContext } from '@/components/mobile/player/profile-ui-store'
import { poolOf, useProfileLeague, useProfileScoring } from '@/components/mobile/player/use-profile-context'
import { TradeBuilderOverlay } from '@/components/mobile/trades/trade-builder-overlay'
import { MHeadshot } from '@/components/mobile/ui/m-headshot'
import { MIcon } from '@/components/mobile/ui/m-icon'
import { MPosChip, posLabel } from '@/components/mobile/ui/m-pos-chip'
import { ScoringSheet } from '@/components/mobile/ui/scoring-sheet'
import { useCardLeagueView } from '@/components/players/player-card-actions'
import { dropOffered } from '@/components/players/player-card-league-ops'
import { scheduleRows, thisWeek } from '@/components/players/player-page-ops'
import { keepTabInAddress } from '@/components/players/player-page-tab-ops'
import { useDefenseSplits } from '@/hooks/use-defense-splits'
import { usePlayerClips } from '@/hooks/use-highlights'
import { useLeague } from '@/hooks/use-league'
import { useMobileProfileStatLines } from '@/hooks/use-mobile-pprofile-stat-lines'
import { useNflTeamSchedule } from '@/hooks/use-nfl-team-schedule'
import { playerInHand, type PoolPlayerRow } from '@/hooks/use-player-pool'
import { usePlayerStats, type PlayerStatsPlayer, type PlayerStatsResponse } from '@/hooks/use-player-stats'
import { toast } from '@/hooks/use-toast'
import { featureFlags } from '@/lib/feature-flags'
import { CURRENT_SEASON } from '@/lib/stats/seasons'
import { cn } from '@/lib/utils'
import { usePlayerModalStore, type PlayerModalTarget } from '@/stores/player-modal-store'
import { showOpenTab } from '@/utils/show-open-tab'

/** What Escape closes while something sits on top of the profile that is
 *  not a Radix layer (the trade builder) — set by that layer, read by the
 *  profile's own Escape handler. */
const ProfileEscape = createContext<MutableRefObject<(() => void) | null> | null>(null)

/**
 * FieldScout Mobile player profile (handoff spec m-pprofile.md): the
 * full-screen profile every player tap opens in the mobile layout — a
 * team-coloured header, the stat strip and the tab strip fixed above one
 * scrolling body. It covers the dock, opens and closes instantly, and the
 * screen beneath keeps its state (the page is never navigated). Close (×)
 * is the only way out; any link inside it that leaves the page closes it.
 *
 * Built on the app's Radix dialog primitive (Escape, focus looping, nested
 * sheets as Radix layers) with no overlay or motion — the design has none.
 * NON-modal on purpose: the trade builder opens ON TOP of the profile
 * (§3 "Propose trade", §4 z-order) as a mobile overlay that is not a Radix
 * layer, and a modal dialog would make it inert (body pointer-events off,
 * focus trapped back into the profile). The profile covers the whole screen
 * anyway, says `aria-modal`, Tab still loops inside it, and an outside
 * interaction never dismisses it.
 *
 * Stack-aware (Chris, #45 + #27, 2026-10-15): a depth-chart name opens that
 * player's profile in place, and the header's Back (where Close was) returns
 * to the profile it was opened from, on the tab it was left on — the
 * profile's own small stack (`useProfileUiStore().trail`). No history entry
 * is pushed: the page under the profile is never navigated, so the stack
 * ends when the profile closes.
 *
 * The one exception is the header's team (audit frame-2): it opens the
 * player's NFL team page, and Back from there reopens the profile as it was
 * left — tab, stack and all (`profile-team-door.ts`).
 */
export function MobilePlayerProfile({ target, onClose }: { target: PlayerModalTarget | null; onClose: () => void }) {
  useProfileResume()
  const trail = useProfileUiStore((s) => s.trail)
  const backTo = trailBackTo(trail, target?.playerId ?? null)
  // A draft seat belongs to the profile it was opened with — drop it on
  // close. The stack ends with the profile too, and is dropped when another
  // surface opens a player it did not open (Back would lie).
  useEffect(() => {
    const ui = useProfileUiStore.getState()
    if (!target) {
      ui.setDraft(null)
      ui.clearTrail()
    } else if (ui.trail.length > 0 && !trailBackTo(ui.trail, target.playerId)) {
      ui.clearTrail()
    }
  }, [target])

  // Back down the stack: the profile it was opened from, on its tab.
  const back = () => {
    const ui = useProfileUiStore.getState()
    const step = ui.popTrail()
    if (!step) {
      onClose()
      return
    }
    ui.setRestore({ playerId: step.from.playerId, tab: step.fromTab })
    usePlayerModalStore.getState().openPlayerView(step.from.playerId, step.from.leagueId, step.from.listContext)
  }
  // A teammate from the depth chart: opened in place, in the same league.
  const openPlayer = (playerId: string, from: { name: string; tab: string }) => {
    if (!target || playerId === target.playerId) return
    useProfileUiStore.getState().pushTrail({ from: target, fromName: from.name, fromTab: from.tab, to: playerId })
    usePlayerModalStore.getState().openPlayerView(playerId, target.leagueId, null)
  }
  const nav: ProfileNav = backTo ? { kind: 'back', label: `Back to ${backTo.fromName}`, run: back } : { kind: 'close', run: onClose }

  return <ProfileScreen target={target} nav={nav} onClose={onClose} onOpenPlayer={openPlayer} />
}

/**
 * The full-screen frame and the profile in it: over whatever page is open
 * (`MobilePlayerProfile`), or as his own page (`MobilePlayerPage`, `pageTab`).
 */
export function ProfileScreen({
  target,
  nav,
  onClose,
  onOpenPlayer,
  pageTab = null,
}: {
  target: PlayerModalTarget | null
  nav: ProfileNav
  /** Closes the profile once something in it is done. A page stays: no-op. */
  onClose: () => void
  onOpenPlayer: OpenPlayer
  /** Set when this is his page: the tab it opens on. */
  pageTab?: Tab | null
}) {
  const escape = useRef<(() => void) | null>(null)
  return (
    <DialogPrimitive.Root modal={false} open={target !== null} onOpenChange={(open) => !open && nav.run()}>
      <DialogPrimitive.Portal>
        {target && (
          <DialogPrimitive.Content
            // Elevation exception: a full-screen overlay — no shadow at all.
            className="fixed inset-0 z-50 flex flex-col bg-m-b0 pt-[env(safe-area-inset-top)] font-sans leading-[normal] text-m-t1 tabular-nums outline-none"
            aria-modal="true"
            onPointerDownOutside={(e) => e.preventDefault()}
            onInteractOutside={(e) => e.preventDefault()}
            onEscapeKeyDown={(e) => {
              // The trade builder on top takes Escape (closing it returns here).
              const close = escape.current
              if (close) {
                e.preventDefault()
                close()
              } else if (pageTab) {
                // Escape closes what is on top of a page, not the page.
                e.preventDefault()
              }
            }}
            aria-describedby={undefined}
            data-player-profile={target.playerId}
          >
            <ProfileEscape.Provider value={escape}>
              <ProfileBody key={`${target.playerId}:${target.leagueId ?? ''}`} target={target} onClose={onClose} nav={nav} onOpenPlayer={onOpenPlayer} pageTab={pageTab} />
            </ProfileEscape.Provider>
          </DialogPrimitive.Content>
        )}
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

export type Tab = 'summary' | 'highlights' | 'log' | 'leagues' | 'tx' | 'team' | 'history'
type Sheet = { kind: 'list' } | { kind: MoveSheetKind; leagueId: string } | null
type Builder = { leagueId: string; teamId: string } | null

/** The header's left button: Close (×), or Back (‹) to the profile this one
 *  was opened from (#45). */
export type ProfileNav = { kind: 'close'; run: () => void } | { kind: 'back'; label: string; run: () => void }

/** Opens another player's profile in place, remembering where it was left. */
export type OpenPlayer = (playerId: string, from: { name: string; tab: Tab }) => void

const TABS: readonly Tab[] = ['summary', 'highlights', 'log', 'leagues', 'tx', 'team', 'history']

/** The tab a profile opens on: the one Back returns it to, else Summary. */
function openingTab(playerId: string, hasTeam: boolean): Tab {
  const r = useProfileUiStore.getState().restore
  const tab = r && r.playerId === playerId ? (TABS.find((t) => t === r.tab) ?? null) : null
  return tab && hasTab(tab, hasTeam) ? tab : 'summary'
}

function hasTab(tab: Tab, hasTeam: boolean): boolean {
  if (tab === 'team') return hasTeam
  if (tab === 'leagues' || tab === 'tx') return featureFlags.leagues
  return true
}

function ProfileBody({
  target,
  onClose,
  nav,
  onOpenPlayer,
  pageTab,
}: {
  target: PlayerModalTarget
  onClose: () => void
  nav: ProfileNav
  onOpenPlayer: OpenPlayer
  pageTab: Tab | null
}) {
  const { data, isLoading, error, refetch, isFetching } = usePlayerStats(target.playerId)
  // Leaving the page under it (a trade, a team, a username link) closes it.
  const pathname = usePathname()
  const [origin] = useState(pathname)
  useEffect(() => {
    if (pathname !== origin) onClose()
  }, [pathname, origin, onClose])

  if (isLoading) return <ProfileLoading nav={nav} target={target} />
  if (error || !data) {
    // The stats route's 404 reads "Player not found"; anything else is a
    // failed read — said in plain words (never the raw error), with a retry.
    const notFound = !error || error.message === 'Player not found'
    return (
      <>
        <PlainHeader nav={nav} title="Player" />
        <div className="flex flex-col items-center gap-1 px-8 py-16 text-center" role="alert">
          <p className="text-[15px] font-semibold">{notFound ? 'Player not found' : 'Couldn’t load this player'}</p>
          <p className="text-[13px] font-medium text-m-t3">
            {notFound ? 'This player may have moved or been removed.' : 'Check your connection and try again.'}
          </p>
          {!notFound && (
            <button
              type="button"
              disabled={isFetching}
              onClick={() => void refetch()}
              className={cn('mt-3 h-9 rounded-pill bg-m-b2 px-4 text-[13px] font-semibold text-m-t1 disabled:opacity-40', PRESS.control)}
            >
              Try again
            </button>
          )}
        </div>
      </>
    )
  }
  return <ProfileLoaded data={data} target={target} onClose={onClose} nav={nav} onOpenPlayer={onOpenPlayer} pageTab={pageTab} />
}

function PlainHeader({ nav, title }: { nav: ProfileNav; title: string }) {
  return (
    <div className="flex flex-none items-center gap-1.5 bg-m-b1 px-4 pb-3 pt-2">
      <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>
      <NavButton nav={nav} className={cn('bg-m-b2 text-m-t1', PRESS.control)} />
    </div>
  )
}

/** Close (×) — or, one profile down the stack, Back (‹) to the last one. */
function NavButton({ nav, className }: { nav: ProfileNav; className: string }) {
  const isBack = nav.kind === 'back'
  return (
    <button
      type="button"
      onClick={nav.run}
      aria-label={nav.kind === 'back' ? nav.label : 'Close'}
      className={cn('flex size-[30px] flex-none items-center justify-center rounded-full', className)}
      data-profile-close={isBack ? undefined : ''}
      data-profile-back={isBack ? '' : undefined}
    >
      {isBack ? <MIcon name="back" size={14} stroke={2.4} /> : <MIcon name="close" size={14} stroke={2.2} />}
    </button>
  )
}

/**
 * While his row is being read: his face, name, position and team when the
 * player list is already on the phone (grey blocks when it isn't), and the
 * reads that don't need his row already under way.
 */
function ProfileLoading({ nav, target }: { nav: ProfileNav; target: PlayerModalTarget }) {
  const known = playerInHand(useQueryClient(), target.playerId)
  return (
    <div aria-busy="true" className="flex min-h-0 flex-1 flex-col">
      <ReadAhead target={target} team={known?.team ?? null} />
      {known ? (
        <KnownHeader player={known} nav={nav} />
      ) : (
        <BlankHeader>
          <DialogPrimitive.Title className="sr-only">Loading player</DialogPrimitive.Title>
          <NavButton nav={nav} className={cn('bg-m-b2 text-m-t1', PRESS.control)} />
        </BlankHeader>
      )}
      <BlankBody />
    </div>
  )
}

function BlankHeader({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-none flex-col gap-2.5 bg-m-b1 px-4 pb-3 pt-2">
      {children}
      <div className="flex items-center gap-3">
        <span className="size-16 flex-none animate-pulse rounded-full bg-m-b2" />
        <span className="flex flex-1 flex-col gap-2">
          <span className="h-[22px] w-2/3 animate-pulse rounded-md bg-m-b2" />
          <span className="h-3 w-1/2 animate-pulse rounded bg-m-b2" />
        </span>
      </div>
    </div>
  )
}

function BlankBody() {
  return (
    <div className="flex flex-col gap-3 px-4 py-[14px]">
      <div className="h-[52px] animate-pulse rounded-2xl bg-m-b1" />
      <div className="h-9 animate-pulse rounded-xl bg-m-b1" />
      <div className="h-[140px] animate-pulse rounded-2xl bg-m-b1" />
    </div>
  )
}

/**
 * The same grey blocks as plain HTML, under the profile when it is his page:
 * a phone draws the profile only once the app has started, and until then the
 * page beneath it is empty. CSS shows it in the phone layout alone.
 */
export function ProfileBackdrop() {
  return (
    <div aria-hidden className="fixed inset-0 z-50 hidden flex-col bg-m-b0 pt-[env(safe-area-inset-top)] mob:flex" data-profile-backdrop>
      <BlankHeader>
        <span className="size-[30px] flex-none rounded-full bg-m-b2" />
      </BlankHeader>
      <BlankBody />
    </div>
  )
}

/** The profile header's identity block before the rest of it has loaded: the
 *  same team colour, face, name and chip in the same places. */
function KnownHeader({ player, nav }: { player: PoolPlayerRow; nav: ProfileNav }) {
  const colors = headerColors(player.team)
  const light = colors?.light ?? false
  return (
    <div
      className={cn('flex flex-none flex-col gap-2.5 px-4 pb-3 pt-2', !colors && 'bg-fs-ink-3', light ? 'text-ink' : 'text-white')}
      // The team colour is data (the app's NFL colour table).
      style={colors ? { background: colors.bg } : undefined}
      data-profile-known
    >
      <NavButton nav={nav} className={light ? 'bg-black/[.08] active:bg-black/[.16]' : 'bg-white/[.16] active:bg-white/[.28]'} />
      <div className="flex items-center gap-3">
        <MHeadshot player={player} size={64} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <DialogPrimitive.Title className="truncate text-[22px] font-bold leading-[1.1] tracking-[-0.02em]">{player.full_name}</DialogPrimitive.Title>
          <span className="flex h-[18px] items-center gap-1.5 text-[12px] font-semibold">
            <MPosChip pos={player.position} className="h-[17px] min-w-0 rounded px-[5px] text-[10px] font-semibold" />
            {player.team ?? 'FA'}
          </span>
          {/* The line his age, height and weight will take. */}
          <span aria-hidden className="h-[14px]" />
        </div>
      </div>
    </div>
  )
}

/** Starts what the loaded profile reads and his row isn't needed for. Draws
 *  nothing. */
function ReadAhead({ target, team }: { target: PlayerModalTarget; team: string | null }) {
  const ctx = useProfileLeague(featureFlags.leagues ? target.leagueId : null)
  useProfileScoring(target.playerId, ctx.explicit ? ctx.leagueId : null)
  useNflTeamSchedule(CURRENT_SEASON, team)
  useDefenseSplits(CURRENT_SEASON)
  useMobileProfileStatLines(target.playerId, CURRENT_SEASON)
  usePlayerClips(target.playerId)
  return null
}

export function ProfileLoaded({
  data,
  target,
  onClose,
  nav = { kind: 'close', run: onClose },
  onOpenPlayer,
  pageTab = null,
}: {
  data: PlayerStatsResponse
  target: PlayerModalTarget
  /** Closes the profile (and its whole stack). */
  onClose: () => void
  /** The header's left button (Close unless this profile was opened from another). */
  nav?: ProfileNav
  /** Opens a depth-chart teammate's profile in place (#45). */
  onOpenPlayer?: OpenPlayer
  /** Set when this is his page: the tab it opens on. */
  pageTab?: Tab | null
}) {
  const { player } = data
  const season = data.seasons.current.season
  const ctx = useProfileLeague(featureFlags.leagues ? target.leagueId : null)
  const scoring = useProfileScoring(player.id, ctx.explicit ? ctx.leagueId : null)
  const core = scoring.stats.data ?? null
  const games = useNflTeamSchedule(season, player.team, { pollWhileLive: true })
  const splits = useDefenseSplits(season)
  const lines = useMobileProfileStatLines(player.id, season)
  const schedule = useMemo(
    () => scheduleRows(player.team, player.position, games.data ?? [], splits.data ?? [], player.bye_week),
    [player.team, player.position, player.bye_week, games.data, splits.data],
  )
  const tw = games.data ? thisWeek(player.team, player.position, games.data, splits.data ?? [], player.bye_week) : null
  // The week being played: his live game, else the NFL calendar's week (the
  // core-stats read), else the schedule's next game / bye.
  const currentWeek = currentWeekOf(games.data ?? [], core?.week ?? null, tw?.week ?? null)
  const pool = useMemo(() => poolOf(player), [player])
  // The draft seat he was opened from (the draft card's Queue), if it is his.
  const draftSeat = useProfileUiStore((s) => s.draft)
  const draft = draftSeat && draftSeat.playerId === player.id ? draftSeat : null

  // Summary — or, back from a teammate's profile, the tab it was left on.
  const [picked, setTab] = useState<Tab>(() => pageTab ?? openingTab(player.id, !!player.team))
  const clips = usePlayerClips(player.id)
  const tab = (picked === 'highlights' && !clips.has) || !hasTab(picked, !!player.team) ? 'summary' : picked
  // His page keeps the open tab in the address. Coming back to it replays the
  // page's first props, so the address is read again.
  const onPage = pageTab !== null
  useEffect(() => {
    if (onPage) setTab(profileTabFor(new URLSearchParams(window.location.search).get('tab')))
  }, [onPage])
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => showOpenTab(strip.current), [tab])
  useEffect(() => {
    const ui = useProfileUiStore.getState()
    if (ui.restore?.playerId === player.id) ui.setRestore(null)
  }, [player.id])
  const [sheet, setSheet] = useState<Sheet>(null)
  // Opened from your list (its view, or the editor's draft): a visible
  // "Remove" beside "+ List" (Chris, 2026-10-15).
  const removal = useListRemoval(target.listContext, player.id, player.full_name, onClose)
  const [builder, setBuilder] = useState<Builder>(null)
  // The Game log's season: reset when a profile opens, kept across tabs (§3).
  const [logYear, setLogYear] = useState(season)
  const bodyRef = useRef<HTMLDivElement>(null)
  const pick = (t: Tab) => {
    setTab(t)
    if (onPage) keepTabInAddress(window.history, window.location, PAGE_TAB_KEY[t])
    // One body for every tab: a new tab starts at its top (the prototype's
    // kept scrollTop is a quirk the spec says not to copy).
    if (bodyRef.current) bodyRef.current.scrollTop = 0
  }
  const leaguesOn = featureFlags.leagues
  const tabs: Array<{ key: Tab; label: string }> = [
    { key: 'summary', label: 'Summary' },
    ...(clips.has ? [{ key: 'highlights' as const, label: 'Highlights' }] : []),
    { key: 'log', label: 'Game log' },
    ...(leaguesOn ? [{ key: 'leagues' as const, label: 'Leagues' }, { key: 'tx' as const, label: 'Transactions' }] : []),
    ...(player.team ? [{ key: 'team' as const, label: 'Team' }] : []),
    { key: 'history', label: 'History' },
  ]
  const openMove = (kind: MoveSheetKind, leagueId: string) => setSheet({ kind, leagueId })
  // Propose trade / Trade: the builder opens over the profile (§3).
  const openTrade = (leagueId: string, teamId: string) => setBuilder({ leagueId, teamId })
  // His NFL team's page (audit frame-2). Leaving remembers this profile, on
  // this tab, so Back from the team page opens it again; over that very
  // page, the door just closes the profile.
  const pathname = usePathname()
  const door = nflTeamDoor(player.team, pathname, target.listContext, usePageHoldsDraft())
  const goToTeam = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!door) return
    if (door.here) {
      e.preventDefault()
      onClose()
      return
    }
    // Back returns to his page, on the tab in its address; only an overlay has to be reopened.
    if (!pageTab && isPlainClick(e)) markProfileResume(window.history, window.location.pathname, target, tab)
  }

  // Tabs (WAI-ARIA tabs pattern): one tab stop, arrows / Home / End move it.
  const ids = useId()
  const tabId = (k: Tab) => `${ids}-tab-${k}`
  const panelId = `${ids}-panel`
  const onTabKey = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.key === tab)
    const next =
      e.key === 'ArrowRight' ? (i + 1) % tabs.length
      : e.key === 'ArrowLeft' ? (i - 1 + tabs.length) % tabs.length
      : e.key === 'Home' ? 0
      : e.key === 'End' ? tabs.length - 1
      : -1
    if (next < 0) return
    e.preventDefault()
    const key = tabs[next]!.key
    pick(key)
    document.getElementById(tabId(key))?.focus()
  }

  return (
    <>
      <ProfileHeader
        player={player}
        pool={pool}
        leagueId={ctx.leagueId}
        draft={draft}
        draftLeagueName={draft?.leagueId ? (ctx.leagues.find((l) => l.id === draft.leagueId)?.name ?? null) : null}
        nav={nav}
        door={door}
        onTeam={goToTeam}
        onList={() => setSheet({ kind: 'list' })}
        removal={removal}
        onMove={openMove}
        onTrade={openTrade}
      />
      <StatStrip cells={stripCells(core, player, season, posLabel(player.position))} pending={scoring.stats.isPending} scoring={scoring} />
      <div
        ref={strip}
        role="tablist"
        aria-label="Player sections"
        onKeyDown={onTabKey}
        className="flex flex-none gap-[18px] overflow-x-auto border-b border-m-b3 px-4 scrollbar-none"
      >
        {tabs.map((t) => {
          const on = t.key === tab
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={on}
              id={tabId(t.key)}
              aria-controls={on ? panelId : undefined}
              tabIndex={on ? 0 : -1}
              onClick={() => pick(t.key)}
              className={cn('group relative flex h-10 flex-none items-center whitespace-nowrap text-[13px] font-semibold', on ? 'text-m-t1' : 'text-m-t3')}
              data-profile-tab={t.key}
            >
              {/* Pressed: a soft pill behind the word, 8px past it each side
                  (the strip's 18px gap keeps neighbours apart); the word and
                  its underline do not move. */}
              <span className="-mx-2 flex h-7 items-center rounded-pill px-2 group-active:bg-m-b2">{t.label}</span>
              {on && <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 bg-m-ink" />}
            </button>
          )
        })}
      </div>
      <div
        ref={bodyRef}
        id={panelId}
        role="tabpanel"
        aria-labelledby={tabId(tab)}
        tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[calc(28px+env(safe-area-inset-bottom))] outline-none scrollbar-none"
      >
        {tab === 'summary' && (
          <SummaryTab
            player={player}
            pool={pool}
            season={season}
            core={core}
            coreError={scoring.stats.isError}
            ctx={ctx}
            schedule={schedule}
            games={games.data ?? []}
            // The cards wait for the scoring read too: it says which week is
            // current, and the strip is placed on that week once per mount.
            gamesState={games.isError ? 'error' : (player.team && games.isPending) || scoring.stats.isPending ? 'loading' : 'ready'}
            lines={lines.data ?? []}
            currentWeek={currentWeek}
            onLeagues={() => pick(leaguesOn ? 'leagues' : 'summary')}
          />
        )}
        {tab === 'highlights' && <MPlayerHighlights read={clips.read} />}
        {tab === 'log' && (
          <GameLogTab
            player={player}
            season={season}
            year={logYear}
            onYear={setLogYear}
            choice={scoring.choice}
            core={core}
            schedule={schedule}
            lines={lines.data ?? []}
            linesState={lines.isError ? 'error' : lines.isPending ? 'loading' : 'ready'}
          />
        )}
        {tab === 'leagues' && (
          <LeaguesTab
            player={player}
            pool={pool}
            leagues={ctx.leagues}
            pending={ctx.leaguesPending}
            error={ctx.leaguesError}
            onMove={openMove}
            onTrade={openTrade}
          />
        )}
        {tab === 'tx' && <TransactionsTab playerId={player.id} leagues={ctx.leagues} pending={ctx.leaguesPending} error={ctx.leaguesError} />}
        {tab === 'team' && player.team && (
          <TeamTab player={player} onOpenPlayer={onOpenPlayer ? (id) => onOpenPlayer(id, { name: player.full_name, tab: 'team' }) : undefined} />
        )}
        {tab === 'history' && (
          <HistoryTab
            player={player}
            season={season}
            choice={scoring.choice}
            core={core}
            lines={lines.data ?? []}
            linesState={lines.isError ? 'error' : lines.isPending ? 'loading' : 'ready'}
            movesLeagueIds={leaguesOn ? (ctx.leagueId ? [ctx.leagueId] : ctx.leagues.map((l) => l.id)) : null}
          />
        )}
      </div>
      <ListPickerSheet
        open={sheet?.kind === 'list'}
        onOpenChange={(o) => !o && setSheet(null)}
        playerId={player.id}
        playerName={player.full_name}
        listContext={target.listContext}
        onRemoved={onClose}
      />
      {sheet && sheet.kind !== 'list' && (
        <PlayerMoveSheet
          open
          onOpenChange={(o) => !o && setSheet(null)}
          kind={sheet.kind}
          leagueId={sheet.leagueId}
          player={pool}
        />
      )}
      {builder && (
        <ProfileTradeBuilder
          leagueId={builder.leagueId}
          teamId={builder.teamId}
          playerId={player.id}
          onClose={() => setBuilder(null)}
          onSent={() => {
            setBuilder(null)
            onClose()
          }}
        />
      )}
    </>
  )
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** A trade proposal's variables (`proposeTradeVariables` — 151's
 *  `trade_propose` body), told apart in the shared mutation cache. */
function isTradeProposal(v: unknown): boolean {
  return isObj(v) && typeof v.from_team_id === 'string' && typeof v.to_team_id === 'string' && Array.isArray(v.items) && typeof v.action_id === 'string'
}

/**
 * The league's mobile trade builder, opened over the profile with him asked
 * for from the team that holds him (§3 "Action: Propose trade" / "Leagues:
 * Trade"; §4: the builder sits above the profile). Closing it returns to the
 * profile as it was; Send closes both, back to the screen under the profile
 * (the builder's own toast names the manager). The builder reports both
 * through one `onClose`, so a proposal that went through is recognised from
 * the shared mutation cache — the builder itself is untouched.
 */
function ProfileTradeBuilder({
  leagueId,
  teamId,
  playerId,
  onClose,
  onSent,
}: {
  leagueId: string
  teamId: string
  playerId: string
  onClose: () => void
  onSent: () => void
}) {
  const league = useLeague(leagueId)
  const queryClient = useQueryClient()
  const escape = useContext(ProfileEscape)
  const status = useRef({ sending: false, sent: false })
  const done = useRef({ onClose, onSent })
  done.current = { onClose, onSent }
  const finish = () => (status.current.sent ? done.current.onSent() : done.current.onClose())

  useEffect(
    () =>
      queryClient.getMutationCache().subscribe((e) => {
        if (e.type !== 'updated' || !isTradeProposal(e.mutation.state.variables)) return
        if (e.action.type === 'pending') status.current.sending = true
        if (e.action.type === 'error') status.current.sending = false
        if (e.action.type === 'success') status.current = { sending: false, sent: true }
      }),
    [queryClient],
  )
  // Escape closes the builder (never mid-send, like its own ×).
  useEffect(() => {
    if (!escape) return
    escape.current = () => {
      if (!status.current.sending) done.current.onClose()
    }
    return () => {
      escape.current = null
    }
  }, [escape])
  // Focus goes back to what opened it (the pill or the row's Trade).
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    return () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])
  useEffect(() => {
    if (!league.isError) return
    toast({ title: 'Couldn’t open the trade builder — try again.' })
    done.current.onClose()
  }, [league.isError])

  if (!league.data) return null
  return (
    <TradeBuilderOverlay leagueId={leagueId} detail={league.data} mode="propose" initialTo={teamId} initialGet={[playerId]} onClose={finish} />
  )
}

// ---------------------------------------------------------------------------
// Header (§2.1)
// ---------------------------------------------------------------------------

function ProfileHeader({
  player,
  pool,
  leagueId,
  draft,
  draftLeagueName,
  nav,
  door,
  onTeam,
  onList,
  removal,
  onMove,
  onTrade,
}: {
  player: PlayerStatsPlayer
  pool: PoolPlayer
  leagueId: string | null
  /** Opened from a draft seat: the action is the draft card's Queue. */
  draft: ProfileDraftContext | null
  draftLeagueName: string | null
  nav: ProfileNav
  /** His NFL team's page, when he has one to open (`nflTeamDoor`). */
  door: TeamDoor | null
  onTeam: (e: React.MouseEvent<HTMLAnchorElement>) => void
  onList: () => void
  /** "Remove from list" when the profile was opened from the viewer's list. */
  removal: ReturnType<typeof useListRemoval>
  onMove: (kind: MoveSheetKind, leagueId: string) => void
  onTrade: (leagueId: string, teamId: string) => void
}) {
  const colors = headerColors(player.team)
  const light = colors?.light ?? false
  const status = statusPill(player.status)
  const injury = injuryDetail(player)
  const bio = bioLine(player, new Date())
  return (
    <div
      className={cn('flex flex-none flex-col gap-2.5 px-4 pb-3 pt-2', !colors && 'bg-fs-ink-3', light ? 'text-ink' : 'text-white')}
      // The team colour is data (the app's NFL colour table).
      style={colors ? { background: colors.bg } : undefined}
      data-profile-header
    >
      <div className="flex items-center gap-1.5">
        {/* On the team colour: the same see-through fill, twice as strong when pressed. */}
        <NavButton nav={nav} className={light ? 'bg-black/[.08] active:bg-black/[.16]' : 'bg-white/[.16] active:bg-white/[.28]'} />
        {draft ? (
          <QueueButton
            variant="header"
            leagueId={draft.leagueId}
            leagueName={draftLeagueName}
            draftId={draft.draftId}
            teamId={draft.teamId}
            playerId={player.id}
          />
        ) : (
          leagueId && <HeaderAction pool={pool} leagueId={leagueId} light={light} onMove={onMove} onTrade={onTrade} />
        )}
        <button
          type="button"
          onClick={onList}
          title="Add to list"
          aria-label={`Add ${player.full_name} to a list`}
          className={cn('flex h-[30px] flex-none items-center gap-[5px] rounded-pill bg-m-b2 px-3 text-[13px] font-semibold text-m-t1', PRESS.control)}
          data-profile-list
        >
          <MIcon name="add" size={11} stroke={2.4} />
          List
        </button>
        {removal.mode !== 'none' && (
          <button
            type="button"
            onClick={removal.remove}
            disabled={removal.pending}
            aria-label={`Remove ${player.full_name} from the list`}
            className={cn('flex h-[30px] flex-none items-center rounded-pill bg-m-b2 px-3 text-[13px] font-semibold text-m-red disabled:opacity-40', PRESS.control)}
            data-profile-remove
          >
            {removal.pending ? 'Removing…' : 'Remove'}
          </button>
        )}
        <span className="flex-1" />
        {status && (
          <span
            className={cn(
              'flex h-[22px] flex-none items-center rounded-pill px-[9px] text-[11px] font-semibold',
              // Out / IR / PUP / Suspended: the red tint with red text — the
              // bright red is for text and small icons, never a fill (2026-10-18).
              status.tone === 'warn' ? 'bg-warn text-white' : 'bg-m-gr text-m-tr',
            )}
            data-profile-status
          >
            {status.label}
          </span>
        )}
      </div>
      <div className="flex items-center gap-3">
        <MHeadshot player={player} size={64} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <DialogPrimitive.Title className="truncate text-[22px] font-bold leading-[1.1] tracking-[-0.02em]">
            {player.full_name}
          </DialogPrimitive.Title>
          <span className="flex items-center gap-1.5 text-[12px] font-semibold">
            <MPosChip pos={player.position} className="h-[17px] min-w-0 rounded px-[5px] text-[10px] font-semibold" />
            {door && player.team ? (
              <>
                {/* His NFL team's page (audit frame-2; desktop's header
                    links the team the same way). The design draws plain
                    text, and a touch screen has no hover, so the team wears
                    the header's see-through control fill and a chevron — a
                    pill, like the header's other controls — with a 36px
                    touch area over the lines above and below (neither is
                    tappable). */}
                <Link
                  href={door.href}
                  onClick={onTeam}
                  className={cn(
                    "relative flex h-[18px] flex-none items-center gap-[3px] rounded-pill pl-1.5 pr-[5px] after:absolute after:-inset-x-1.5 after:-inset-y-[9px] after:content-['']",
                    light ? 'bg-black/[.08] active:bg-black/[.16]' : 'bg-white/[.16] active:bg-white/[.28]',
                  )}
                  data-profile-team={door.href}
                >
                  {player.team}
                  <span className="sr-only">, {door.name} team page</span>
                  <MIcon name="chevronRight" size={8} stroke={2.6} />
                </Link>
                {/* After a pill no "·" is needed — chip, pill, number, as
                    the position chip and the team sit side by side. */}
                {jerseyText(player) && <span>{jerseyText(player)}</span>}
              </>
            ) : (
              teamLine(player)
            )}
          </span>
          {bio && <span className={cn('truncate text-[11px] font-medium', light ? 'text-ink/[.72]' : 'text-white/80')}>{bio}</span>}
          {/* What the pill is about (pprofile-1): "Hamstring · limited
              practice", in words — a touch screen never shows a tooltip.
              Home's injury row puts the same note under the name with the
              pill at the right; here it closes the name block, in the
              header's own colour, and wraps rather than cut words off. */}
          {injury && (
            <span className="break-words text-[11px] font-semibold leading-[14px]" data-profile-injury>
              {injury}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * The one roster move that fits in the profile's league (H1): Drop (yours),
 * Propose trade (another team's — the builder opens over the profile),
 * Claim off waivers / Add (available) — the player card's gates
 * (`cardLeagueView`). A closed door is shown dimmed and says why when
 * tapped; it never sends. F692 (Chris 2026-10-21: "…should have "Drop" as an
 * option if they are droppable. Not if they are locked for the week
 * though."): one of yours shows Drop only while he is droppable
 * (`dropOffered`) — locked, there is no Drop at all.
 */
function HeaderAction({
  pool,
  leagueId,
  light,
  onMove,
  onTrade,
}: {
  pool: PoolPlayer
  leagueId: string
  light: boolean
  onMove: (kind: MoveSheetKind, leagueId: string) => void
  onTrade: (leagueId: string, teamId: string) => void
}) {
  const card = useCardLeagueView(pool, leagueId)
  if (card.state === 'loading') {
    // Holds the pill's place so "+ List" does not jump when it lands.
    return <span aria-hidden className={cn('h-[30px] w-[60px] flex-none animate-pulse rounded-pill', light ? 'bg-black/[.08]' : 'bg-white/[.16]')} />
  }
  if (card.state !== 'ready') return null
  const v = card.view
  if (v.kind === 'no_seat') return null
  const pill = (label: string, cls: string, open: boolean, reason: string | undefined, run: () => void) => (
    <button
      type="button"
      aria-disabled={!open || undefined}
      onClick={() => (open ? run() : toast({ title: reason ?? 'Not available right now.' }))}
      className={cn('flex h-[30px] flex-none items-center whitespace-nowrap rounded-pill px-3.5 text-[13px] font-semibold', cls, !open && 'opacity-40')}
      data-profile-action={v.kind}
    >
      {label}
    </button>
  )
  if (v.kind === 'mine') return dropOffered(v) ? pill('Drop', cn('bg-m-gr text-m-tr', PRESS.danger), true, undefined, () => onMove('drop', leagueId)) : null
  if (v.kind === 'theirs') {
    return pill('Propose trade', cn('bg-accent text-white', PRESS.accent), v.trade.open, v.trade.open ? undefined : v.trade.reason, () => onTrade(leagueId, v.teamId))
  }
  const claim = v.acquire.kind === 'claim' || (v.acquire.kind === 'none' && v.row.availability.kind === 'on_waivers')
  return pill(
    claim ? 'Claim off waivers' : 'Add',
    claim ? cn('bg-m-gold text-white', PRESS.gold) : cn('bg-confirm text-white', PRESS.confirm),
    !v.acquire.disabled,
    v.acquire.disabled ? v.acquire.title : undefined,
    () => onMove('acquire', leagueId),
  )
}

// ---------------------------------------------------------------------------
// Stat strip (§2.2)
// ---------------------------------------------------------------------------

/**
 * The design's five cells — position rank, Avg pts, season pts, (Rost %),
 * Bye week — with the scoring chip (gap list §3 #18) in the Rost % cell,
 * which has no source: right after the three numbers it scores. The chip
 * names the scoring and opens the Scoring sheet; a pick re-reads every
 * number on the profile under it (one core-stats read feeds the strip, the
 * cards, the Game log and History). The design has no picker, so the chip
 * extends its language: the list stats' scoring pill, sized to the strip's
 * value line, over the strip's own "Scoring" label.
 */
function StatStrip({
  cells,
  pending,
  scoring,
}: {
  cells: ReturnType<typeof stripCells>
  pending: boolean
  scoring: ReturnType<typeof useProfileScoring>
}) {
  const [open, setOpen] = useState(false)
  const at = Math.min(3, cells.length)
  const items: Array<{ kind: 'cell'; cell: (typeof cells)[number] } | { kind: 'chip' }> = [
    ...cells.slice(0, at).map((cell) => ({ kind: 'cell' as const, cell })),
    { kind: 'chip' as const },
    ...cells.slice(at).map((cell) => ({ kind: 'cell' as const, cell })),
  ]
  return (
    <>
      <div
        className="grid flex-none border-b border-m-b3 px-2 py-2.5"
        // The chip takes the width it needs ("0.25 PPR"); the numbers share the rest.
        style={{ gridTemplateColumns: items.map((i) => (i.kind === 'chip' ? 'auto' : 'minmax(0, 1fr)')).join(' ') }}
        data-profile-strip
      >
        {items.map((i) =>
          i.kind === 'chip' ? (
            <button
              key="scoring"
              type="button"
              aria-haspopup="dialog"
              aria-label={scoringChipName(scoring.choice, scoring.options)}
              onClick={() => setOpen(true)}
              className="group flex min-w-0 flex-col items-center gap-px px-1 text-center"
              data-strip="scoring"
              data-profile-scoring={scoring.value}
            >
              {/* 20px drawn, 18px of layout: its label sits on the numbers' label line. */}
              <span className="-my-px flex h-5 items-center gap-[3px] whitespace-nowrap rounded-pill bg-m-b2 pl-2 pr-1.5 text-[11px] font-semibold text-m-t1 group-active:bg-m-b3s">
                {scoringChipLabel(scoring.choice)}
                <MIcon name="chevronDown" size={8} stroke={2.4} />
              </span>
              <span className="whitespace-nowrap text-[9.5px] font-medium text-m-t3">Scoring</span>
            </button>
          ) : (
            <div key={i.cell.key} className="flex min-w-0 flex-col items-center gap-px text-center" data-strip={i.cell.key}>
              <span className={cn('whitespace-nowrap text-[15px] font-bold', i.cell.missing && 'text-m-t4', pending && i.cell.missing && 'animate-pulse')}>
                {i.cell.value}
              </span>
              <span className="whitespace-nowrap text-[9.5px] font-medium text-m-t3">{i.cell.label}</span>
            </div>
          ),
        )}
      </div>
      <ScoringSheet
        open={open}
        onOpenChange={setOpen}
        subtitle="The points on this profile"
        options={scoring.options}
        value={scoring.value}
        onPick={scoring.onPick}
      />
    </>
  )
}
