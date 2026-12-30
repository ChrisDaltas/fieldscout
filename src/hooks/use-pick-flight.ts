'use client'

import { useCallback, useLayoutEffect, useRef, type MouseEvent } from 'react'

/** More new picks than this at once is a catch-up (a reconnect, a rejoin):
 *  the board just shows them. */
export const MAX_ANIMATED_PICKS = 3
const FLIGHT_MS = 380
/** Longer than your own pick: nobody pressed anything, so the eye needs a
 *  beat to catch the player leaving the card. */
const AWARD_MS = 560
const CHIP_WIDTH = 160
const CHIP_LIFT = 1.5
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

interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

/** Where a flight ends: the middle of its target, or, when that is scrolled
 *  away or behind the dock, the nearest edge you can see. */
export function flightEnd(target: Box, view: Box): { x: number; y: number; seen: boolean } {
  const x = (target.left + target.right) / 2
  const y = (target.top + target.bottom) / 2
  const end = {
    x: Math.max(view.left, Math.min(x, view.right)),
    y: Math.max(view.top, Math.min(y, view.bottom)),
  }
  return { ...end, seen: end.x === x && end.y === y }
}

/** The part of the room a target can be seen in: the board, above an open
 *  dock panel, inside the sideways-scrolling strip the target sits in. */
function visibleBox(root: HTMLElement, target: HTMLElement): Box {
  const zone = (target.closest('[data-board-zone]') ?? root).getBoundingClientRect()
  const panel = root.querySelector('[data-dock-panel]')?.getBoundingClientRect()
  const strip = target.closest('[data-team-strip]')?.getBoundingClientRect() ?? zone
  return {
    left: Math.max(zone.left, strip.left),
    right: Math.min(zone.right, strip.right),
    top: zone.top,
    bottom: Math.min(zone.bottom, panel?.top ?? zone.bottom),
  }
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

/** The square looks open until `release` runs. */
function holdOpen(cell: HTMLElement, duration: number): () => void {
  const hold = { duration, fill: 'forwards' } as const
  const open = 'color-mix(in srgb, currentColor 8%, transparent)'
  const held = [
    cell.animate([{ backgroundColor: open }, { backgroundColor: open }], hold),
    ...Array.from(cell.children, (c) => c.animate([{ opacity: 0 }, { opacity: 0 }], hold)),
  ]
  return () => held.forEach((h) => h.cancel())
}

/** A copy of the square, floating over the room where `box` says. */
function liftCopy(cell: HTMLElement, box: { left: number; top: number; width: number; height: number }) {
  const ghost = cell.cloneNode(true) as HTMLElement
  ghost.removeAttribute('data-pick-player')
  ghost.setAttribute('aria-hidden', 'true')
  ghost.inert = true
  // In the air it is an overlay, so it carries the overlay shadow.
  ghost.classList.add('shadow-hard-8')
  Object.assign(ghost.style, {
    position: 'fixed',
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    margin: '0',
    zIndex: '60',
    pointerEvents: 'none',
  })
  document.body.append(ghost)
  return ghost
}

/** Bring your own column into view, sliding sideways as the player flies.
 *  Returns the slide, to start once the landing spot has been measured. */
function revealColumn(row: HTMLElement): (() => void) | undefined {
  const strip = row.closest<HTMLElement>('[data-team-strip]')
  const column = row.closest<HTMLElement>('[data-my-team]')
  if (!strip || !column) return
  const mine = column.getBoundingClientRect()
  const view = strip.getBoundingClientRect()
  const before = strip.scrollLeft
  strip.scrollLeft += scrollToReveal(
    { top: mine.left, bottom: mine.right },
    { top: view.left, bottom: view.right },
    0,
  )
  const moved = strip.scrollLeft - before
  if (!moved) return
  return () => {
    for (const child of Array.from(strip.children)) {
      child.animate([{ transform: `translateX(${moved}px)` }, { transform: 'none' }], {
        duration: FLIGHT_MS,
        easing: 'ease-out',
      })
    }
  }
}

/**
 * An auction win leaves the "Up for bid" card and drops into the winning
 * team's column. Everyone in the room was watching that player, so this
 * plays for every team's win, not just yours.
 *
 * The room is never scrolled up or down for it: the next player may already
 * be up and the bid box has to stay put. A column you can't see (off to the
 * side, behind the dock) gets the flight as far as the edge, where it fades
 * out. On a phone the other teams are folded away, so theirs goes into the
 * button that opens them.
 */
function award(root: HTMLElement, playerId: string) {
  const row = shownCell(root, playerId)
  const source =
    row ?? root.querySelector<HTMLElement>(`[data-pick-player="${CSS.escape(playerId)}"]`)
  const target = row ?? root.querySelector<HTMLElement>('[data-other-teams]')
  const stage = root.querySelector<HTMLElement>('[data-auction-stage]')
  if (!source || !target || !stage) return
  const slide = row ? revealColumn(row) : undefined

  const to = target.getBoundingClientRect()
  if (to.width === 0) return
  // The chip is a column's width even over a phone's full-width row, with
  // the name where the row's name will be.
  const width = Math.min(row ? to.width : CHIP_WIDTH, CHIP_WIDTH) + 16
  const height = Math.max(row ? to.height : 0, 17) + 10
  const box = {
    left: row ? to.left - 8 : (to.left + to.right - width) / 2,
    top: (to.top + to.bottom - height) / 2,
    width,
    height,
  }
  const mid = { x: box.left + width / 2, y: box.top + height / 2 }
  const view = visibleBox(root, target)
  const end = flightEnd({ left: mid.x, right: mid.x, top: mid.y, bottom: mid.y }, view)
  const from = stage.getBoundingClientRect()
  const start = {
    x: Math.max(from.left, 0) + (width * CHIP_LIFT) / 2,
    y: Math.max(from.top + from.height / 2, view.top),
  }

  const ghost = liftCopy(source, box)
  ghost.classList.add('rounded-md', 'bg-white', 'px-2', 'py-[5px]')
  slide?.()
  const release = row ? holdOpen(row, AWARD_MS) : undefined
  const at = (p: { x: number; y: number }, scale: number, lift = 0) =>
    `translate(${p.x - mid.x}px, ${p.y - mid.y - lift}px) scale(${scale})`
  const flight = ghost.animate(
    [
      { transform: at(start, CHIP_LIFT - 0.15), opacity: 0, easing: 'ease-out' },
      {
        transform: at(start, CHIP_LIFT, 6),
        opacity: 1,
        offset: 0.25,
        easing: 'cubic-bezier(.5,0,.8,.5)',
      },
      {
        transform: at(end, row ? LAND_FROM : 0.6),
        opacity: row && end.seen ? 1 : 0,
      },
    ],
    { duration: AWARD_MS, fill: 'forwards' },
  )
  const done = () => {
    release?.()
    ghost.remove()
  }
  flight.onfinish = () => {
    done()
    if (end.seen) land(target, row ? LAND_FROM : 1.08)
  }
  flight.oncancel = done
}

/** A copy of the finished square travels from the button to the board. The
 *  real square is already there, hidden until the copy arrives, so nothing
 *  about the board waits on this. */
function fly(root: HTMLElement, cell: HTMLElement, from: DOMRect) {
  const slid = reveal(root, cell)
  const to = cell.getBoundingClientRect()
  const ghost = liftCopy(cell, to)

  // Kept on screen: the button can sit closer to the edge than half a square.
  const half = (to.width * 1.15) / 2 + 4
  const startX = Math.min(Math.max(from.left + from.width / 2, half), window.innerWidth - half)
  const dx = startX - to.left - to.width / 2
  const dy = from.top + from.height / 2 - to.top - to.height / 2
  const release = holdOpen(cell, FLIGHT_MS)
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
    release()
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
 *
 * In an auction, `upForBid` is the player on the card right now. A win by
 * someone who was up for bid flies from the card; a player the commissioner
 * hands to a team was never up, so they just settle into the column.
 */
export function usePickFlight(
  picks: readonly FlightPick[],
  ready: boolean,
  upForBid: string | null = null,
) {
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

  // Remembered: the card has often moved on by the time the win arrives.
  const wasUp = useRef(new Set<string>())
  useLayoutEffect(() => {
    if (upForBid) wasUp.current.add(upForBid)
  }, [upForBid])

  useLayoutEffect(() => {
    if (!ready) return
    const fresh = newlyLanded(known.current, picks)
    known.current = new Set(picks.map(keyOf))
    for (const pick of fresh) {
      const mine = launched.current?.playerId === pick.player_id ? launched.current : null
      if (mine) launched.current = null
      if (!root.current || document.hidden) continue
      if (wasUp.current.delete(pick.player_id)) {
        award(root.current, pick.player_id)
        continue
      }
      const cell = shownCell(root.current, pick.player_id)
      if (!cell || typeof cell.animate !== 'function') continue
      if (mine) fly(root.current, cell, mine.from)
      else land(cell, 1.08)
    }
  }, [picks, ready])

  return { rootProps: { ref: root, onClickCapture }, launch }
}
