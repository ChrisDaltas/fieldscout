'use client'

import { useCallback, useLayoutEffect, useRef, type MouseEvent } from 'react'

/** More new picks than this at once is a catch-up (a reconnect, a rejoin):
 *  the board just shows them. */
export const MAX_ANIMATED_PICKS = 3
const FLIGHT_MS = 380
const LAND_FROM = 1.12

export interface FlightPick {
  pick_number: number
  player_id: string
}

const keyOf = (pick: FlightPick) => `${pick.pick_number}:${pick.player_id}`

/** The picks that just landed. `known` null = first look at the board, which
 *  is a page load and not news. */
export function newlyLanded<T extends FlightPick>(
  known: ReadonlySet<string> | null,
  picks: readonly T[],
): T[] {
  if (known === null) return []
  const fresh = picks.filter((pick) => !known.has(keyOf(pick)))
  return fresh.length > MAX_ANIMATED_PICKS ? [] : fresh
}

/** The player's square in the layout that is showing: the desktop board, the
 *  phone ticker and the phone board can all be mounted at once. */
function shownCell(root: HTMLElement, playerId: string): HTMLElement | null {
  const cells = root.querySelectorAll<HTMLElement>(`[data-pick-player="${CSS.escape(playerId)}"]`)
  return Array.from(cells).find((cell) => cell.getBoundingClientRect().width > 0) ?? null
}

/** How far to scroll so a square sits inside the part of the board you can
 *  see (0 = it already does). */
export function scrollToReveal(
  cell: { top: number; bottom: number },
  view: { top: number; bottom: number },
  gap = 12,
): number {
  if (cell.bottom > view.bottom - gap) return cell.bottom - view.bottom + gap
  if (cell.top < view.top + gap) return cell.top - view.top - gap
  return 0
}

/** Slide the board so your square is in view above the open dock panel. */
function reveal(root: HTMLElement, cell: HTMLElement) {
  cell.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  const zone = cell.closest<HTMLElement>('[data-board-zone]')
  if (!zone) return
  const view = zone.getBoundingClientRect()
  const panel = root.querySelector('[data-dock-panel]')?.getBoundingClientRect()
  const before = zone.scrollTop
  zone.scrollTop += scrollToReveal(cell.getBoundingClientRect(), {
    top: view.top,
    bottom: Math.min(view.bottom, panel?.top ?? view.bottom),
  })
  return { zone, moved: zone.scrollTop - before }
}

/** The pick springs down into its square. */
function land(cell: HTMLElement, from: number) {
  const css = getComputedStyle(document.documentElement)
  const frames = [
    { transform: `scale(${from})`, zIndex: 1 },
    { transform: 'none', zIndex: 1 },
  ]
  try {
    cell.animate(frames, {
      duration: parseFloat(css.getPropertyValue('--spring-ms')),
      easing: css.getPropertyValue('--spring').trim(),
    })
  } catch {
    // No `linear()` easing in this browser: a plain ease instead of a spring.
    cell.animate(frames, { duration: 200, easing: 'ease-out' })
  }
}

/** A copy of the finished square travels from the button to the board. The
 *  real square is already there, hidden until the copy arrives, so nothing
 *  about the board waits on this. */
function fly(root: HTMLElement, cell: HTMLElement, from: DOMRect) {
  const slid = reveal(root, cell)
  const to = cell.getBoundingClientRect()
  const ghost = cell.cloneNode(true) as HTMLElement
  ghost.removeAttribute('data-pick-player')
  ghost.setAttribute('aria-hidden', 'true')
  ghost.inert = true
  // In the air it is an overlay, so it carries the overlay shadow.
  ghost.classList.add('shadow-hard-8')
  Object.assign(ghost.style, {
    position: 'fixed',
    left: `${to.left}px`,
    top: `${to.top}px`,
    width: `${to.width}px`,
    height: `${to.height}px`,
    margin: '0',
    zIndex: '60',
    pointerEvents: 'none',
  })
  document.body.append(ghost)

  // Kept on screen: the button can sit closer to the edge than half a square.
  const half = (to.width * 1.15) / 2 + 4
  const startX = Math.min(Math.max(from.left + from.width / 2, half), window.innerWidth - half)
  const dx = startX - to.left - to.width / 2
  const dy = from.top + from.height / 2 - to.top - to.height / 2
  // Until it lands the square still looks open.
  const hold = { duration: FLIGHT_MS, fill: 'forwards' } as const
  const open = 'color-mix(in srgb, currentColor 8%, transparent)'
  const hidden = [
    cell.animate([{ backgroundColor: open }, { backgroundColor: open }], hold),
    ...Array.from(cell.children, (c) => c.animate([{ opacity: 0 }, { opacity: 0 }], hold)),
  ]
  if (slid?.moved) {
    slid.zone.firstElementChild?.animate(
      [{ transform: `translateY(${slid.moved}px)` }, { transform: 'none' }],
      { duration: FLIGHT_MS, easing: 'ease-out' },
    )
  }
  const flight = ghost.animate(
    [
      { transform: `translate(${dx}px, ${dy}px) scale(0.9)`, opacity: 0.3, easing: 'ease-out' },
      {
        transform: `translate(${dx * 0.62}px, ${dy * 0.62 - 18}px) scale(1.15)`,
        opacity: 1,
        offset: 0.45,
        easing: 'cubic-bezier(.6,0,.9,.4)',
      },
      { transform: `scale(${LAND_FROM})`, opacity: 1 },
    ],
    { duration: FLIGHT_MS, fill: 'forwards' },
  )
  const done = () => {
    for (const h of hidden) h.cancel()
    ghost.remove()
  }
  flight.onfinish = () => {
    done()
    land(cell, LAND_FROM)
  }
  flight.oncancel = done
}

/**
 * Your draft pick flies from the button you pressed to its square on the
 * board; everyone else's settles into place. It starts when the pick has
 * really landed, never on the press, so a refused pick never flies.
 *
 * Spread `rootProps` on the room, call `launch(playerId)` when a pick is
 * submitted, and mark each square with `data-pick-player`.
 */
export function usePickFlight(picks: readonly FlightPick[], ready: boolean) {
  const root = useRef<HTMLDivElement | null>(null)
  const known = useRef<Set<string> | null>(null)
  const pressed = useRef<DOMRect | null>(null)
  const launched = useRef<{ playerId: string; from: DOMRect } | null>(null)

  // The button is read on the way down: Safari doesn't focus a clicked button,
  // and its row is gone by the time the pick lands.
  const onClickCapture = useCallback((event: MouseEvent) => {
    const button = (event.target as Element).closest?.('button')
    pressed.current = button ? button.getBoundingClientRect() : null
  }, [])

  const launch = useCallback((playerId: string) => {
    launched.current = pressed.current ? { playerId, from: pressed.current } : null
  }, [])

  useLayoutEffect(() => {
    if (!ready) return
    const fresh = newlyLanded(known.current, picks)
    known.current = new Set(picks.map(keyOf))
    for (const pick of fresh) {
      const mine = launched.current?.playerId === pick.player_id ? launched.current : null
      if (mine) launched.current = null
      if (!root.current || document.hidden) continue
      const cell = shownCell(root.current, pick.player_id)
      if (!cell || typeof cell.animate !== 'function') continue
      if (mine) fly(root.current, cell, mine.from)
      else land(cell, 1.08)
    }
  }, [picks, ready])

  return { rootProps: { ref: root, onClickCapture }, launch }
}
