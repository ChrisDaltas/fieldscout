import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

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

/** A 404 for a player nobody has; a failed read throws instead, which keeps
 *  the last good copy of a cached page. */
async function playerOf(params: PublicPlayerPageProps['params']) {
  const playerId = playerIdFromSegment((await params).playerId)
  const player = playerId ? await readPublicPlayer(playerId) : null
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
  return (
    <GuestShell>
      {/* Server-read stats go in here, as a HydrationBoundary around the page. */}
      <PlayerPage playerId={player.id} surface="public" />
    </GuestShell>
  )
}
