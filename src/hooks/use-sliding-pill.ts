'use client'

import { useCallback, useRef } from 'react'

/** The pill is each item's own `::before`, so when the selection moves the new
 *  item's pill starts where the old one was and springs into place. The slide
 *  shows what changed; nothing about layout or state depends on it. */
function slide(from: HTMLElement, to: HTMLElement) {
  const a = from.getBoundingClientRect()
  const b = to.getBoundingClientRect()
  // A wrapped row, or a group that isn't on screen: just switch.
  const row = Math.abs(a.top - b.top) <= 2
  const column = Math.abs(a.left - b.left) <= 2 && Math.abs(a.width - b.width) <= 2
  if (!a.width || !b.width || !(row || column)) return
  const css = getComputedStyle(document.documentElement)
  const easing = css.getPropertyValue('--spring').trim()
  const duration = parseFloat(css.getPropertyValue('--spring-ms'))
  const options = { duration, easing, pseudoElement: '::before' }
  const frames = row
    ? [
        { left: `${a.left - b.left}px`, right: `${b.right - a.right}px` },
        { left: '0px', right: '0px' },
      ]
    : [
        { top: `${a.top - b.top}px`, bottom: `${b.bottom - a.bottom}px` },
        { top: '0px', bottom: '0px' },
      ]
  try {
    to.animate(frames, options)
  } catch {
    // No `linear()` easing in this browser: a plain ease instead of a spring.
    to.animate(frames, { ...options, duration: 200, easing: 'ease-out' })
  }
}

/** Ref callback for a tab row, a segmented control or a column of nav rows. Items carry `data-state`. */
export function useSlidingPill<T extends HTMLElement>(forwarded: React.ForwardedRef<T>) {
  const watched = useRef<{ node: T; observer: MutationObserver } | null>(null)
  return useCallback(
    (node: T | null) => {
      if (typeof forwarded === 'function') forwarded(node)
      else if (forwarded) forwarded.current = node
      // Radix hands its rows a new ref on every render: detach (null), then the
      // same node again, before the observer has reported the change. Starting
      // over there would forget the old selection, so a null is ignored and
      // the same node keeps its observer. An unmounted row takes its observer
      // with it: nothing else holds on to either.
      if (!node || node === watched.current?.node || typeof MutationObserver === 'undefined') return
      watched.current?.observer.disconnect()
      const active = () => node.querySelector<HTMLElement>(':scope > [data-state="active"]')
      let last = active()
      const observer = new MutationObserver(() => {
        const next = active()
        if (next && last && next !== last && last.isConnected) slide(last, next)
        last = next
      })
      observer.observe(node, { subtree: true, attributeFilter: ['data-state'] })
      watched.current = { node, observer }
    },
    [forwarded],
  )
}
