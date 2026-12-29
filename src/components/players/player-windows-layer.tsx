'use client'

import dynamic from 'next/dynamic'
import { usePathname } from 'next/navigation'
import { Suspense, useEffect, useState } from 'react'

import { useMobileCardRedirect } from '@/components/mobile/player/use-mobile-card-redirect'
import { PlayerModalUrlSync } from '@/components/players/player-modal-url-sync'
import { useLayoutModeValue } from '@/hooks/use-layout-mode'
import { useWarmPlayers } from '@/hooks/use-warm-players'
import { usePlayerModalStore } from '@/stores/player-modal-store'
import { usePlayerWindowsStore } from '@/stores/player-windows-store'

/**
 * The windows themselves, loaded on demand (perf, 2026-12-19). This layer is
 * mounted in the ROOT layout, so whatever it imports ships with every page —
 * the landing and sign-in pages included. Importing the player card, the full
 * player view and the phone's player profile here put ~230 kB of compressed
 * JavaScript on every public page before anything could be clicked (measured
 * on the production build: landing and sign-in 463 kB → 233 kB).
 *
 * Nothing was server-rendered here to begin with (no window is open on the
 * server, and a closed dialog renders nothing), so `ssr: false` changes no
 * HTML.
 */
const PlayerWindowsContent = dynamic(() => import('@/components/players/player-windows-content'), {
  ssr: false,
})

/** How long a browser without `requestIdleCallback` (Safari) waits before
 *  fetching the windows inside the app. */
const IDLE_FALLBACK_MS = 1500

/**
 * Renders every open player window. Mounted once at the app root so windows
 * survive route changes and any page can open them via the store.
 *
 * The mobile layout has no mini card: an open there becomes the full player
 * profile (`useMobileCardRedirect`), and no window renders.
 *
 * WHEN THE WINDOWS' CODE LOADS:
 *  - the moment one is wanted — a mini card is open or the player view has
 *    a target — on any page;
 *  - otherwise, inside the app (`/app…`), as soon as the browser is idle, so
 *    the first player click does not wait on a download;
 *  - on public pages, not until a player is opened.
 * Once loaded it stays mounted, exactly as before, so closing animates.
 */
export function PlayerWindowsLayer() {
  const windows = usePlayerWindowsStore((s) => s.windows)
  const viewOpen = usePlayerModalStore((s) => s.target !== null)
  const mobile = useLayoutModeValue() === 'mobile'
  useMobileCardRedirect(mobile, windows)
  useWarmPlayers()

  const pathname = usePathname()
  const inApp = pathname === '/app' || pathname.startsWith('/app/')
  const wanted = windows.length > 0 || viewOpen
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (wanted) setLoaded(true)
  }, [wanted])

  useEffect(() => {
    if (loaded || !inApp) return
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(() => setLoaded(true), { timeout: 4000 })
      return () => window.cancelIdleCallback(id)
    }
    const timer = window.setTimeout(() => setLoaded(true), IDLE_FALLBACK_MS)
    return () => window.clearTimeout(timer)
  }, [loaded, inApp])

  return (
    <>
      {(loaded || wanted) && <PlayerWindowsContent windows={windows} mobile={mobile} />}
      {/* `?player=` opens it (links shared before players had their own page). */}
      <Suspense fallback={null}>
        <PlayerModalUrlSync />
      </Suspense>
    </>
  )
}
