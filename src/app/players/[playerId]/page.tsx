import { HydrationBoundary } from '@tanstack/react-query'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { readPublicPlayerStats } from '@/app/players/public-player-stats'
import { publicPlayerMetadata, readPublicPlayer } from '@/app/players/public-players'
import { GuestShell } from '@/components/layout/guest-shell'
import { PlayerPage } from '@/components/players/player-page'
import { playerIdFromSegment } from '@/components/players/player-routes'

/** Made on the first visit, then served from the cache for an hour. */
export const revalidate = 3600
export function generateStaticParams() {
  return []
}

interface PublicPlayerPageProps {
  params: Promise<{ playerId: string }>
}

/** A player's number, or a defense's team letters. Anything else is a made-up
 *  address, answered without asking the database. */
const PLAYER_ID = /^(\d{1,7}|[A-Z]{2,4})$/

/** A 404 for a player nobody has; a failed read throws instead, which keeps
 *  the last good copy of a cached page. */
async function playerOf(params: PublicPlayerPageProps['params']) {
  const playerId = playerIdFromSegment((await params).playerId)
  const player = playerId && PLAYER_ID.test(playerId) ? await readPublicPlayer(playerId) : null
  if (!player) notFound()
  return player
}

export async function generateMetadata({ params }: PublicPlayerPageProps): Promise<Metadata> {
  return publicPlayerMetadata(await playerOf(params))
}

/**
 * A player's public page (docs/specs/tasks-player-page.md §3). It must read no
 * cookies and no query string, or it can't be cached. The middleware sends
 * signed-in visitors to `/app/players/<id>`.
 */
export default async function PublicPlayerPage({ params }: PublicPlayerPageProps) {
  const player = await playerOf(params)
  const stats = await readPublicPlayerStats(player.id)
  return (
    <GuestShell>
      <HydrationBoundary state={stats}>
        <PlayerPage playerId={player.id} surface="public" asOf={new Date().toISOString()} />
      </HydrationBoundary>
    </GuestShell>
  )
}
