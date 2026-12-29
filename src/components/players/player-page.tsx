'use client'

import { useRouter } from 'next/navigation'

import { PlayerBody } from '@/components/players/player-detail-page-view'
import { PlayerDetailHeader } from '@/components/players/player-detail-header'
import { GameLogPanel, StatsPanel } from '@/components/players/player-detail-panels'
import { playerPageHref } from '@/components/players/player-page-ops'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { usePlayerStats, type PlayerStatsResponse } from '@/hooks/use-player-stats'
import { featureFlags } from '@/lib/feature-flags'
import { usePlayerPageList } from '@/stores/player-page-list-store'

export interface PlayerPageProps {
  playerId: string
  /** The league whose view this is (`?league=`). In the app only. */
  leagueId?: string | null
  /** `?tab=`. The public page is cached and can't know it: read it after mount. */
  initialTab?: string | null
  surface: 'app' | 'public'
}

/**
 * A player's page (docs/specs/tasks-player-page.md §4), at both addresses:
 * `app` inside the signed-in shell, `public` in the guest one, where nothing
 * may ask for a read that needs signing in.
 */
export function PlayerPage({ playerId, leagueId = null, surface }: PlayerPageProps) {
  const { data, isLoading, error, refetch, isFetching } = usePlayerStats(playerId)

  if (isLoading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading player">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-60 w-full" />
      </div>
    )
  }
  if (error || !data) {
    const notFound = !error || error.message === 'Player not found'
    return (
      <div role="alert">
        <p className="text-h5">{notFound ? 'Player not found' : 'Couldn’t load this player'}</p>
        <p className="mt-1 text-[11px] font-medium text-n-3">
          {notFound ? 'This player may have moved or been removed.' : 'Check your connection and try again.'}
        </p>
        {!notFound && (
          <Button variant="stroke" size="sm" className="mt-3" disabled={isFetching} onClick={() => void refetch()}>
            Try again
          </Button>
        )}
      </div>
    )
  }
  return (
    <div data-player-page={surface}>
      {surface === 'app' ? (
        <AppPlayer data={data} leagueId={featureFlags.leagues ? leagueId : null} />
      ) : (
        <div className="space-y-5">
          <PlayerDetailHeader player={data.player} />
          <StatsPanel data={data} />
          <GameLogPanel data={data} />
        </div>
      )}
    </div>
  )
}

function AppPlayer({ data, leagueId }: { data: PlayerStatsResponse; leagueId: string | null }) {
  const router = useRouter()
  const playerId = data.player.id
  const { list, forget } = usePlayerPageList(playerId)
  return (
    <PlayerBody
      data={data}
      leagueId={leagueId}
      goContext={(id) => router.replace(playerPageHref(playerId, id), { scroll: false })}
      listContext={list}
      onRemoved={forget}
    />
  )
}
