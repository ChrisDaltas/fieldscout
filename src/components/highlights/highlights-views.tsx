'use client'

import { useSearchParams } from 'next/navigation'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import type { HighlightsTarget } from '@/hooks/use-highlights'

import { highlightsTarget } from './highlights-ops'

/** The shell's scrolling main column, on both layouts (`AppShell`). */
const scrollRoot = () => document.querySelector<HTMLElement>('[data-app-main]')

/**
 * The hub, or one player's or team's list (`?player=` / `?team=`). The hub
 * stays mounted but hidden while a list opened from it shows, so Back returns
 * to the same place in it; the list opens at the top with focus on Back.
 */
export function HighlightsViews({
  hub,
  list,
}: {
  hub: React.ReactNode
  list: (target: HighlightsTarget) => React.ReactNode
}) {
  const target = highlightsTarget(useSearchParams())
  const key = target ? (target.kind === 'player' ? `player:${target.id}` : `team:${target.abbr}`) : null
  const [sawHub, setSawHub] = useState(key === null)
  if (key === null && !sawHub) setSawHub(true)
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

  useLayoutEffect(() => {
    listOpen.current = key !== null
    const main = scrollRoot()
    if (main) main.scrollTop = key === null ? hubScroll.current : 0
    if (key !== null && sawHub) listRef.current?.querySelector<HTMLElement>('[data-page-back]')?.focus({ preventScroll: true })
  }, [key, sawHub])

  return (
    <>
      {sawHub && (
        <div className={key === null ? 'contents' : 'hidden'} data-highlights-hub>
          {hub}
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
