'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

import { createHoverPlay, hoverCardProps, STILL, type HoverPlay, type HoverState } from './hover-play'

/**
 * Hover (and keyboard focus) play for one card. `cardProps` go on the card,
 * `hostRef` on the empty box the player fills. A touch never starts it: a tap
 * opens the viewer.
 */
export function useHoverPlay(videoId: string | null) {
  const hostRef = useRef<HTMLDivElement>(null)
  const play = useRef<HoverPlay | null>(null)
  const [state, setState] = useState<HoverState>(STILL)

  useEffect(() => {
    const host = hostRef.current
    if (!host || videoId === null) return
    const control = createHoverPlay({ videoId, host, onChange: setState })
    play.current = control
    const observer = new IntersectionObserver(
      (entries) => control.see((entries[entries.length - 1]?.intersectionRatio ?? 0) > 0.5),
      { threshold: [0, 0.51] },
    )
    observer.observe(host)
    return () => {
      observer.disconnect()
      control.destroy()
      play.current = null
      setState(STILL)
    }
  }, [videoId])

  const cardProps = useMemo(() => hoverCardProps(() => play.current), [])

  return { state, hostRef, cardProps, toggleMute: () => play.current?.toggleMute() }
}
