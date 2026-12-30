'use client'

import { useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { PageHeader } from '@/components/layout/app-header'
import { useGoBack } from '@/components/mobile/ui/back-nav'
import { ActionsColumn } from '@/components/players/player-detail-page-view'
import { PlayerDetailHeader } from '@/components/players/player-detail-header'
import { PlayerNewsPanel } from '@/components/players/player-news-panel'
import { playerPageHref, playerShareHref } from '@/components/players/player-page-ops'
import { type ClipsState, keepTabInAddress, openTab, type PlayerTab, playerTabs, tabHref } from '@/components/players/player-page-tab-ops'
import { GameLogTab, HighlightsTab, OverviewTab, RanksTab, StatsTab } from '@/components/players/player-page-tabs'
import { ScoringPicker, useScoredStats } from '@/components/players/player-view-parts'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { clipsState } from '@/components/highlights/highlights-ops'
import { usePlayerClips } from '@/hooks/use-highlights'
import { playerInHand } from '@/hooks/use-player-pool'
import { type PlayerStatsResponse, usePlayerStats } from '@/hooks/use-player-stats'
import { featureFlags } from '@/lib/feature-flags'
import { usePlayerPageList } from '@/stores/player-page-list-store'
import { showOpenTab } from '@/utils/show-open-tab'
import { signUpHref } from '@/utils/after-sign-up'

export interface PlayerPageProps {
  playerId: string
  /** The league whose view this is (`?league=`). In the app only. */
  leagueId?: string | null
  /** `?tab=`. The public page is cached and can't know it: it is read after mount. */
  initialTab?: string | null
  surface: 'app' | 'public'
  /** The day the public page's HTML was made, so his age reads the same in the
   *  browser as it did there. */
  asOf?: string
}

/**
 * A player's page (docs/specs/tasks-player-page.md §4), at both addresses:
 * `app` inside the signed-in shell, `public` in the guest one, where nothing
 * may ask for a read that needs signing in.
 */
export function PlayerPage({ playerId, leagueId = null, initialTab = null, surface, asOf }: PlayerPageProps) {
  const { data, isLoading, error, refetch, isFetching } = usePlayerStats(playerId)
  return (
    <div className="mx-auto w-full max-w-[833px] space-y-5" data-player-page={surface}>
      <BackButton surface={surface} />
      {data ? (
        <Loaded
          data={data}
          leagueId={surface === 'app' && featureFlags.leagues ? leagueId : null}
          initialTab={initialTab}
          surface={surface}
          asOf={asOf}
        />
      ) : isLoading ? (
        <Loading playerId={playerId} surface={surface} />
      ) : (
        <NoPlayer notFound={!error || error.message === 'Player not found'} retrying={isFetching} onRetry={() => void refetch()} />
      )}
    </div>
  )
}

/** In the app it sits in the shell's header, as on an NFL team's page. */
function BackButton({ surface }: { surface: 'app' | 'public' }) {
  const goBack = useGoBack()
  const back = useMemo(
    () => (
      <Button variant="ghost" size="sm" className="max-sm:h-btn" onClick={() => goBack(surface === 'app' ? '/app/players' : '/')} data-page-back>
        <Icon name="arrow-prev" size={13} />
        Back
      </Button>
    ),
    [goBack, surface],
  )
  return surface === 'app' ? <PageHeader title="Players" actions={back} /> : <div>{back}</div>
}

/** Who he is at once when a player list is already in memory. */
function Loading({ playerId, surface }: { playerId: string; surface: 'app' | 'public' }) {
  const known = playerInHand(useQueryClient(), playerId)
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading player">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_264px]">
        {known ? (
          <PlayerDetailHeader player={known} page={surface} />
        ) : (
          <div className="flex items-center gap-[15px]">
            <Skeleton className="size-[65px] shrink-0 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-6 w-44" />
              <Skeleton className="h-3 w-28" />
            </div>
          </div>
        )}
        {surface === 'app' && <Skeleton className="h-16 w-full" />}
      </div>
      <Skeleton className="h-btn-md w-full max-w-md" />
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-60 w-full" />
    </div>
  )
}

export function NoPlayer({ notFound, retrying, onRetry }: { notFound: boolean; retrying: boolean; onRetry: () => void }) {
  return (
    <div role="alert">
      <p className="text-h5">{notFound ? 'Player not found' : 'Couldn’t load this player'}</p>
      <p className="mt-1 text-[11px] font-medium text-n-3">
        {notFound ? 'This player may have moved or been removed.' : 'Check your connection and try again.'}
      </p>
      {!notFound && (
        <Button size="sm" className="mt-3" disabled={retrying} onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  )
}

/** The open tab, kept in the address with a replace, so Back leaves the page. */
function useTab(initialTab: string | null, leagueId: string | null) {
  const [wanted, setWanted] = useState(initialTab)
  // The address is the truth once there is one: the cached public page never
  // saw it, and coming back through history replays the page's first props.
  // A new league or Back can change it without a new page.
  useEffect(() => {
    const read = () => setWanted(new URLSearchParams(window.location.search).get('tab'))
    read()
    window.addEventListener('popstate', read)
    return () => window.removeEventListener('popstate', read)
  }, [leagueId])
  const show = useCallback((tab: PlayerTab) => {
    setWanted(tab)
    keepTabInAddress(window.history, window.location, tab)
  }, [])
  return { wanted, show }
}

function Loaded({
  data,
  leagueId,
  initialTab,
  surface,
  asOf,
}: {
  data: PlayerStatsResponse
  leagueId: string | null
  initialTab: string | null
  surface: 'app' | 'public'
  asOf?: string
}) {
  const { player } = data
  const guest = surface === 'public'
  const scored = useScoredStats(player.id, leagueId, { guest })
  const clips = usePlayerClips(player.id)
  const { wanted, show } = useTab(initialTab, leagueId)
  const clipsTab: ClipsState = !featureFlags.highlights
    ? 'none'
    : clips.has
      ? 'some'
      : clips.read.videos.isError || clips.read.reels.isError
        ? 'failed'
        : clipsState(clips.read) === 'loading'
          ? 'loading'
          : 'none'
  const tabs = playerTabs({ guest, clips: clipsTab, wanted })
  const open = openTab(wanted, tabs)
  const tab = { data, scored, guest }
  const tabRow = useRef<HTMLDivElement>(null)
  useEffect(() => showOpenTab(tabRow.current), [open])
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
        <PlayerDetailHeader player={player} page={surface} />
        {guest ? (
          <Button variant="blue" size="md" asChild className="w-fit">
            <Link href={signUpHref(playerShareHref(player.id))}>Sign up to add to lists</Link>
          </Button>
        ) : (
          <AppActions data={data} leagueId={leagueId} tab={open} />
        )}
      </div>

      <Tabs value={open} onValueChange={(v) => show(v as PlayerTab)} className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Six labels don't fit a phone: the row scrolls inside itself. */}
          <div ref={tabRow} className="max-w-full overflow-x-auto scrollbar-none" data-tab-row>
            <TabsList appearance="boxed" aria-label="Player">
              {tabs.map((t) => (
                <TabsTrigger key={t.key} value={t.key} className="max-sm:h-btn">
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          {/* A clip's points are ESPN Standard whatever is picked; news has none. */}
          {open !== 'highlights' && open !== 'news' && <ScoringPicker scored={scored} note={false} />}
        </div>
        <TabsContent value="overview" className="mt-0">
          <OverviewTab {...tab} asOf={asOf ? new Date(asOf) : undefined} />
        </TabsContent>
        {/* The public page keeps this one in its HTML: search engines read the
            career table without opening a tab. */}
        <TabsContent value="stats" className="mt-0 data-[state=inactive]:hidden" forceMount={guest || undefined}>
          <StatsTab {...tab} active={open === 'stats'} />
        </TabsContent>
        <TabsContent value="log" className="mt-0">
          <GameLogTab {...tab} />
        </TabsContent>
        <TabsContent value="ranks" className="mt-0">
          <RanksTab {...tab} />
        </TabsContent>
        <TabsContent value="highlights" className="mt-0">
          <HighlightsTab read={clips.read} guest={guest} />
        </TabsContent>
        {!guest && (
          <TabsContent value="news" className="mt-0">
            <PlayerNewsPanel playerId={player.id} />
          </TabsContent>
        )}
      </Tabs>
    </>
  )
}

function AppActions({ data, leagueId, tab }: { data: PlayerStatsResponse; leagueId: string | null; tab: PlayerTab }) {
  const router = useRouter()
  const { player } = data
  const { list, forget } = usePlayerPageList(player.id)
  const goContext = (id: string | null) => {
    const [path, query = ''] = playerPageHref(player.id, id).split('?')
    router.replace(tabHref(path!, query, tab), { scroll: false })
  }
  return <ActionsColumn player={player} leagueId={leagueId} goContext={goContext} listContext={list} onRemoved={forget} />
}
