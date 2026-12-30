'use client'

import { useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

import type { HighlightsTarget } from '@/hooks/use-highlights'

import { highlightsSide, highlightsTarget, sideHref, type SideKey } from './highlights-ops'

/** The shell's scrolling main column, on both layouts (`AppShell`). */
const scrollRoot = () => document.querySelector<HTMLElement>('[data-app-main]')

/**
 * The hub, or one player's or team's list (`?player=` / `?team=`). The hub
 * stays mounted but hidden while a list opened from it shows, so Back returns
 * to the same side and place in it; the list opens at the top with focus on
 * Back. The hub's side is `?show=reels`, or Videos without it.
 */
export function HighlightsViews({
  hub,
  list,
}: {
  hub: (side: SideKey, onSide: (side: SideKey) => void) => React.ReactNode
  list: (target: HighlightsTarget) => React.ReactNode
}) {
  const params = useSearchParams()
  const target = highlightsTarget(params)
  const key = target ? (target.kind === 'player' ? `player:${target.id}` : `team:${target.abbr}`) : null
  const [sawHub, setSawHub] = useState(key === null)
  if (key === null && !sawHub) setSawHub(true)
  // A list's address doesn't say which side it was opened from; the hub does.
  const asked = highlightsSide(params)
  const [side, setSide] = useState(asked)
  if (key === null && side !== asked) setSide(asked)
  const shownSide = useRef(side)
  const listOpen = useRef(key !== null)
  const hubScroll = useRef(0)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const main = scrollRoot()
    if (!main) return
    const onScroll = () => {
      if (!listOpen.current) hubScroll.current = main.scrollTop
    }
    main.addEventListener('scroll', onScroll, { passive: true })
    return () => main.removeEventListener('scroll', onScroll)
  }, [])

  // Replaced, not added, so Back leaves the page rather than changing sides.
  const onSide = useCallback((next: SideKey) => window.history.replaceState(null, '', sideHref(window.location.search, next)), [])

  useLayoutEffect(() => {
    if (shownSide.current !== side) {
      shownSide.current = side
      hubScroll.current = 0
      // The empty side's button goes with its side: the switch takes the focus.
      if (document.activeElement === document.body || document.activeElement?.closest('[data-highlights-empty]'))
        document.querySelector<HTMLElement>('[data-highlights-switch] [data-state="active"]')?.focus({ preventScroll: true })
    }
    listOpen.current = key !== null
    const main = scrollRoot()
    if (main) main.scrollTop = key === null ? hubScroll.current : 0
    if (key !== null && sawHub) listRef.current?.querySelector<HTMLElement>('[data-page-back]')?.focus({ preventScroll: true })
  }, [key, side, sawHub])

  return (
    <>
      {sawHub && (
        <div className={key === null ? 'contents' : 'hidden'} data-highlights-hub>
          {hub(side, onSide)}
        </div>
      )}
      {target && (
        <div key={key} ref={listRef} className="contents" data-highlights-list={key}>
          {list(target)}
        </div>
      )}
    </>
  )
}
