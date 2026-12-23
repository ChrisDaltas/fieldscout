'use client'

import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { playerPoolQuery } from '@/hooks/use-player-pool'
import { playerStatsQuery } from '@/hooks/use-player-stats'

/**
 * Loading ahead of the click (perf, 2026-12-23).
 *
 * One listener for the whole app instead of one per row: anything that opens
 * a player names him in one of these attributes, and pointing at it (mouse)
 * or putting a finger down on it (touch) starts reading his card, so it is
 * usually here by the time it opens. A new kind of player row needs only
 * `data-warm-player={id}`.
 */
const ATTRIBUTES = ['data-warm-player', 'data-player-link', 'data-player-face', 'data-player-row'] as const
const SELECTOR = ATTRIBUTES.map((a) => `[${a}]`).join(',')

/** A mouse passing over a table on its way elsewhere reads nothing. */
const REST_MS = 60

/** The player an event's target sits in, or null. */
export function warmPlayerId(target: EventTarget | null): string | null {
  const el = target instanceof Element ? target.closest(SELECTOR) : null
  if (!el) return null
  for (const a of ATTRIBUTES) {
    const id = el.getAttribute(a)
    if (id) return id
  }
  return null
}

export function useWarmPlayers() {
  const client = useQueryClient()
  useEffect(() => {
    let over: string | null = null
    let timer: number | undefined
    // A failed read-ahead is silent: the card asks again itself and says so.
    const warm = (id: string) => void client.prefetchQuery(playerStatsQuery(id))
    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const id = warmPlayerId(e.target)
      if (id === over) return
      over = id
      window.clearTimeout(timer)
      if (id) timer = window.setTimeout(() => warm(id), REST_MS)
    }
    const onDown = (e: PointerEvent) => {
      const id = warmPlayerId(e.target)
      if (id) warm(id)
    }
    // Capture: rows inside a drag area stop these events before they bubble.
    const opts = { capture: true, passive: true } as const
    document.addEventListener('pointerover', onOver, opts)
    document.addEventListener('pointerdown', onDown, opts)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('pointerover', onOver, opts)
      document.removeEventListener('pointerdown', onDown, opts)
    }
  }, [client])
}

/** How long a browser without `requestIdleCallback` (Safari) waits. */
const IDLE_FALLBACK_MS = 2000

/**
 * Brings the player pool in once the app has opened and the browser is idle,
 * so the Players table and search have it before they are asked. PPR is the
 * scoring both Players screens open on. Skipped when the visitor's browser
 * asks to save data.
 */
export function useWarmPlayerPool() {
  const client = useQueryClient()
  useEffect(() => {
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } }
    if (connection?.saveData) return
    const load = () => void client.prefetchQuery(playerPoolQuery('ppr'))
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(load, { timeout: 4000 })
      return () => window.cancelIdleCallback(id)
    }
    const timer = window.setTimeout(load, IDLE_FALLBACK_MS)
    return () => window.clearTimeout(timer)
  }, [client])
}
