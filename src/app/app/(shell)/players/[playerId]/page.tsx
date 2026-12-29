import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'

import { readPlayerIdentity } from '@/app/players/public-players'
import { ByLayout } from '@/components/mobile/by-layout'
import { MobilePlayerPage } from '@/components/mobile/player/mobile-player-page'
import { ProfileBackdrop } from '@/components/mobile/player/mobile-player-profile'
import { PlayerPage } from '@/components/players/player-page'
import { playerIdFromSegment } from '@/components/players/player-routes'
import { createServerClient } from '@/lib/supabase/server'

interface PlayerDetailPageProps {
  params: Promise<{ playerId: string }>
  searchParams: Promise<{ league?: string | string[]; tab?: string | string[] }>
}

const readPlayer = cache(async (segment: string) => {
  const playerId = playerIdFromSegment(segment)
  return playerId ? readPlayerIdentity(await createServerClient(), playerId) : null
})

const one = (value: string | string[] | undefined) => (typeof value === 'string' && value !== '' ? value : null)

export async function generateMetadata({ params }: PlayerDetailPageProps): Promise<Metadata> {
  const player = await readPlayer((await params).playerId)
  return { title: `${player?.full_name ?? 'Player not found'} · FieldScout` }
}

/**
 * A player's page inside the app (docs/specs/tasks-player-page.md §3):
 * `?league=` keeps one league's view, `?tab=` opens a tab. Signed out, the
 * middleware sends the visitor to the public `/players/<id>`.
 */
export default async function PlayerDetailPage({ params, searchParams }: PlayerDetailPageProps) {
  const player = await readPlayer((await params).playerId)
  if (!player) notFound()
  const query = await searchParams
  const props = { playerId: player.id, leagueId: one(query.league), initialTab: one(query.tab) }
  return (
    <>
      <ProfileBackdrop />
      <ByLayout desktop={<PlayerPage {...props} surface="app" />} mobile={<MobilePlayerPage {...props} />} />
    </>
  )
}
