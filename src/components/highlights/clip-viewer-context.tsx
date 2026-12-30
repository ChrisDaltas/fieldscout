'use client'

import { createContext, useCallback, useContext, useState } from 'react'

import type { HighlightClip } from '@/lib/highlights/types'

import { playableClips } from './highlights-ops'

export interface ViewerList {
  clips: readonly HighlightClip[]
  start: number
}

type OpenViewer = (clips: readonly HighlightClip[], start: number) => void

/** Holds only the open function, which never changes. */
const OpenViewerContext = createContext<OpenViewer | null>(null)

/** Opens the viewer on a list of clips that play here. */
export function useOpenViewer(): OpenViewer {
  const open = useContext(OpenViewerContext)
  if (!open) throw new Error('useOpenViewer needs a ClipViewerProvider above it')
  return open
}

/** What pressing each card of a row does: the viewer, on the row's clips that
 *  play here. undefined = that card opens YouTube. */
export function useRowOpener(clips: readonly HighlightClip[]): (clip: HighlightClip) => (() => void) | undefined {
  const openViewer = useOpenViewer()
  const here = playableClips(clips)
  return (clip) => (clip.playsHere ? () => openViewer(here, here.indexOf(clip)) : undefined)
}

/** One viewer for the page. Each layout brings its own: `viewer` draws it. */
export function ClipViewerProvider({
  viewer,
  children,
}: {
  viewer: (list: ViewerList, close: () => void) => React.ReactNode
  children: React.ReactNode
}) {
  const [list, setList] = useState<ViewerList | null>(null)
  const open = useCallback<OpenViewer>((clips, start) => {
    if (clips[start]) setList({ clips, start })
  }, [])
  const close = useCallback(() => setList(null), [])
  return (
    <OpenViewerContext.Provider value={open}>
      {children}
      {list && viewer(list, close)}
    </OpenViewerContext.Provider>
  )
}
