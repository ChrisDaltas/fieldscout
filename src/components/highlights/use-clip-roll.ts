'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

import type { HighlightClip } from '@/lib/highlights/types'

import { createClipRoll, initialRoll, rollKey, type ClipRoll } from './clip-roll'

/** The viewer's playback, for either layout: `hostRef` goes on the empty box
 *  the player fills. `clips` and `start` are read once; give the viewer a new
 *  `key` to open another list. */
export function useClipRoll(clips: readonly HighlightClip[], start: number) {
  const [opened] = useState({ clips, start })
  const hostRef = useRef<HTMLDivElement>(null)
  const roll = useRef<ClipRoll | null>(null)
  const [state, setState] = useState(() => initialRoll(start, clips.length))

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    // A reel is over in seconds; ten minutes of highlights need a way to skip
    // ahead. A list is all videos or all reels.
    const controls = !opened.clips[opened.start]!.isShort
    const control = createClipRoll({ ...opened, host, controls, onChange: setState })
    roll.current = control
    return () => {
      control.destroy()
      roll.current = null
    }
  }, [opened])

  const controls = useMemo(
    () => ({
      go: (index: number) => roll.current?.go(index),
      next: () => roll.current?.next(),
      previous: () => roll.current?.previous(),
      togglePlay: () => roll.current?.togglePlay(),
      toggleMute: () => roll.current?.toggleMute(),
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.altKey || e.ctrlKey || e.metaKey) return
        const onControl = e.target instanceof Element && e.target.closest('a, button') !== null
        const action = rollKey(e.key, onControl)
        if (!action) return
        e.preventDefault()
        roll.current?.[action]()
      },
    }),
    [],
  )

  return { state, clip: opened.clips[state.index]!, count: opened.clips.length, hostRef, ...controls }
}
