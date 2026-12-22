'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef } from 'react'

import { usePlayerModalStore } from '@/stores/player-modal-store'

/** Highlights uses `?player=<id>` for that player's list of clips. Written out
 *  here because this file ships with every page, public ones included. */
const HIGHLIGHTS_PATH = '/app/highlights'

/** The player whose view the address asks for; null when it asks for none. */
function playerViewParam(pathname: string, params: Pick<URLSearchParams, 'get'>): string | null {
  if (pathname !== '/app' && !pathname.startsWith('/app/')) return null
  if (pathname === HIGHLIGHTS_PATH || pathname.startsWith(`${HIGHLIGHTS_PATH}/`)) return null
  return params.get('player') || null
}

/**
 * `?player=<id>` (+ `&league=`) opens the player view modal on every `/app`
 * page except Highlights (`playerViewParam`) — the landing for
 * a shared link or an old `/app/players/<id>` URL (which redirects here).
 * Closing the modal clears both params, leaving the page under it. A door
 * that left the page (`leavePlayerView`) already has its own navigation under
 * way, so the params go with the page.
 */
export function PlayerModalUrlSync() {
  const params = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()
  const openPlayerView = usePlayerModalStore((s) => s.openPlayerView)
  const target = usePlayerModalStore((s) => s.target)
  const leftPage = usePlayerModalStore((s) => s.leftPage)
  const playerParam = playerViewParam(pathname, params)
  const opened = useRef<string | null>(null)
  // The param's modal has actually been shown — only then does a null
  // target mean "closed" (the first commit still sees null before the open).
  const shown = useRef(false)

  useEffect(() => {
    if (!playerParam) return
    opened.current = playerParam
    shown.current = false
    openPlayerView(playerParam, params.get('league') || null)
  }, [playerParam, params, openPlayerView])

  useEffect(() => {
    if (opened.current === null || playerParam !== opened.current) return
    if (target !== null) {
      shown.current = true
      return
    }
    if (!shown.current) return
    opened.current = null
    shown.current = false
    if (leftPage) return
    const next = new URLSearchParams(params.toString())
    next.delete('player')
    next.delete('league')
    const q = next.toString()
    router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false })
  }, [target, leftPage, playerParam, params, pathname, router])

  return null
}
