'use client'

import { useCallback, useEffect, useRef } from 'react'

const MARK = 'fsClipViewer'

type HistoryLike = Pick<History, 'state' | 'pushState' | 'back'>

const onOurEntry = (history: Pick<History, 'state'>): boolean =>
  typeof history.state === 'object' && history.state !== null && MARK in history.state

/** Gives the open viewer a history entry of its own (once), same address. */
export function holdBack(history: HistoryLike) {
  if (!onOurEntry(history)) history.pushState({ [MARK]: true }, '')
}

/** Closed by a button or a swipe: takes that entry off again. */
export function releaseBack(history: HistoryLike) {
  if (onOurEntry(history)) history.back()
}

/** The phone's Back closes the viewer and stays on the page. Returns the
 *  close for everything else. A link out replaces the entry instead, so it
 *  calls `onClose` alone. */
export function useBackCloses(onClose: () => void): () => void {
  const latest = useRef(onClose)
  useEffect(() => {
    latest.current = onClose
  })
  useEffect(() => {
    holdBack(window.history)
    const onPop = () => latest.current()
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  return useCallback(() => {
    latest.current()
    releaseBack(window.history)
  }, [])
}
