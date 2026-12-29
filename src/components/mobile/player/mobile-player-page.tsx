'use client'

import { useCallback, useEffect, useRef } from 'react'

import { ProfileScreen, type OpenPlayer, type Tab } from '@/components/mobile/player/mobile-player-profile'
import { useGoBack } from '@/components/mobile/ui/back-nav'
import { featureFlags } from '@/lib/feature-flags'
import { usePlayerModalStore } from '@/stores/player-modal-store'

/** Where Close goes when nothing in the app is behind his page. */
const PLAYERS_TAB = '/app/research'

/** The profile's tab for the page's `?tab=` key. */
export function profileTabFor(tab: string | null | undefined): Tab {
  if (tab === 'stats') return 'history'
  if (tab === 'log' || tab === 'highlights') return tab
  return 'summary'
}

const stay = () => {}

/**
 * `/app/players/<id>` on a phone: the profile every player tap opens, as a
 * page. Close goes back. A teammate from the Team tab opens over it the way
 * any player tap does, and closing him returns here.
 */
export function MobilePlayerPage({
  playerId,
  leagueId = null,
  initialTab = null,
}: {
  playerId: string
  leagueId?: string | null
  initialTab?: string | null
}) {
  const goBack = useGoBack()
  const openPlayerView = usePlayerModalStore((s) => s.openPlayerView)
  const covered = usePlayerModalStore((s) => s.target !== null)
  const league = featureFlags.leagues ? leagueId : null

  // Focus returns to the name that opened the teammate.
  const opener = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (covered) return
    if (opener.current?.isConnected) opener.current.focus({ preventScroll: true })
    opener.current = null
  }, [covered])

  const openTeammate = useCallback<OpenPlayer>(
    (id) => {
      if (id === playerId) return
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      openPlayerView(id, league)
    },
    [playerId, league, openPlayerView],
  )

  return (
    <ProfileScreen
      target={{ playerId, leagueId: league, listContext: null }}
      nav={{ kind: 'close', run: () => goBack(PLAYERS_TAB) }}
      onClose={stay}
      onOpenPlayer={openTeammate}
      pageTab={profileTabFor(initialTab)}
    />
  )
}
