'use client'

import { useCallback, useRef } from 'react'

/** The pill is each item's own `::before`, so when the selection moves the new
 *  item's pill starts where the old one was and springs into place. The slide
 *  shows what changed; nothing about layout or state depends on it. */
function slide(from: HTMLElement, to: HTMLElement) {
  const a = from.getBoundingClientRect()
  const b = to.getBoundingClientRect()
  // A wrapped row, or a group that isn't on screen: just switch.
  if (!a.width || !b.width || Math.abs(a.top - b.top) > 2) return
  const css = getComputedStyle(document.documentElement)
  const easing = css.getPropertyValue('--spring').trim()
  const duration = parseFloat(css.getPropertyValue('--spring-ms'))
  const options = { duration, easing, pseudoElement: '::before' }
  const frames = [
    { left: `${a.left - b.left}px`, right: `${b.right - a.right}px` },
    { left: '0px', right: '0px' },
  ]
  try {
    to.animate(frames, options)
  } catch {
    // No `linear()` easing in this browser: a plain ease instead of a spring.
    to.animate(frames, { ...options, duration: 200, easing: 'ease-out' })
  }
}

/** Ref callback for a tab row / segmented control. Items carry `data-state`. */
export function useSlidingPill<T extends HTMLElement>(forwarded: React.ForwardedRef<T>) {
  const stop = useRef<(() => void) | null>(null)
  return useCallback(
    (node: T | null) => {
      if (typeof forwarded === 'function') forwarded(node)
      else if (forwarded) forwarded.current = node
      stop.current?.()
      stop.current = null
      if (!node || typeof MutationObserver === 'undefined') return
      const active = () => node.querySelector<HTMLElement>(':scope > [data-state="active"]')
      let last = active()
      const observer = new MutationObserver(() => {
        const next = active()
        if (next && last && next !== last && last.isConnected) slide(last, next)
        last = next
      })
      observer.observe(node, { subtree: true, attributeFilter: ['data-state'] })
      stop.current = () => observer.disconnect()
    },
    [forwarded],
  )
}
