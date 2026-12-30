'use client'

import { useEffect, type ReactNode } from 'react'

import { leagueCardContext } from '@/components/players/player-card-context'
import { usePlayerWindowsStore } from '@/stores/player-windows-store'

/**
 * Wraps every league page (`[leagueId]/layout.tsx`). The league's own menu —
 * its identity and its pages — is the left sidebar (`league-sidebar.tsx`),
 * which the app shell shows while you are inside a league. In the mobile
 * layout the dock is the league's navigation, and each league screen draws
 * its own header (a page with no mobile screen yet gets the shell's close +
 * title row, `MobileFallbackHeader`).
 */
export function LeagueShell({ leagueId, children }: { leagueId: string; children: ReactNode }) {
  // League UX batch 2: a player card opened on a league page without its own
  // context (the draft recap's names) is that league's card.
  const setAmbientCard = usePlayerWindowsStore((s) => s.setAmbient)
  useEffect(() => {
    setAmbientCard(leagueCardContext(leagueId))
    return () => setAmbientCard(null)
  }, [setAmbientCard, leagueId])
  return <>{children}</>
}
