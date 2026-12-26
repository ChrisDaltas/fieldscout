import { releaseSpeed, SWIPE_HOLD_MS, SWIPE_SLOP, SWIPE_SPEED_WINDOW_MS, swipeEnd, type SwipeSample } from '@/components/mobile/ui/sheet-swipe'

/** Up = the next clip. Down = the one before, or close on the first. */
export type ViewerSwipe = 'next' | 'previous' | 'close' | 'stay'

/** What letting go does. The distances and speeds are the bottom sheet's.
 *  `backUp` is how far the finger had come back from its furthest point. */
export function viewerSwipe({
  dy,
  vy,
  height,
  backUp,
  first,
  last,
}: {
  dy: number
  vy: number
  height: number
  backUp: number
  first: boolean
  last: boolean
}): ViewerSwipe {
  const up = dy < 0
  if (swipeEnd({ dy: Math.abs(dy), vy: up ? -vy : vy, height, backUp }) === 'stay') return 'stay'
  if (up) return last ? 'stay' : 'next'
  return first ? 'close' : 'previous'
}

/** The first real movement: up or down is ours, sideways is the browser's
 *  (its own Back gesture). */
export function swipeAxis(dx: number, dy: number): 'wait' | 'ours' | 'ignore' {
  if (Math.abs(dx) < SWIPE_SLOP && Math.abs(dy) < SWIPE_SLOP) return 'wait'
  return Math.abs(dy) > Math.abs(dx) ? 'ours' : 'ignore'
}

/** How far the picture follows the finger when letting go would not close. */
const FOLLOW = 0.4
/** Where the next clip comes in from. */
const ENTER_PX = 72

/**
 * Wires the swipe onto the viewer. `stage` is what moves. Returns the detach.
 */
export function attachViewerSwipe(
  root: HTMLElement,
  stage: HTMLElement,
  ends: () => { first: boolean; last: boolean },
  act: (swipe: Exclude<ViewerSwipe, 'stay'>) => void,
): () => void {
  let drag: { x: number; y: number; samples: SwipeSample[]; dy: number; far: number; live: boolean } | null = null

  const settle = () => {
    stage.style.transition = 'transform var(--spring-ms) var(--spring)'
    stage.style.transform = ''
  }
  const enterFrom = (px: number) => {
    stage.style.transition = 'none'
    stage.style.transform = `translate3d(0, ${px}px, 0)`
    void stage.offsetHeight
    settle()
  }

  const onStart = (e: TouchEvent) => {
    if (e.touches.length !== 1) return onCancel()
    const { clientX: x, clientY: y } = e.touches[0]!
    drag = { x, y, samples: [{ y, t: e.timeStamp }], dy: 0, far: 0, live: false }
  }
  const onMove = (e: TouchEvent) => {
    if (!drag) return
    if (e.touches.length !== 1) return onCancel()
    const { clientX: x, clientY: y } = e.touches[0]!
    const dy = y - drag.y
    if (!drag.live) {
      const axis = swipeAxis(x - drag.x, dy)
      if (axis === 'ignore') drag = null
      if (axis !== 'ours' || !drag) return
      drag.live = true
    }
    if (e.cancelable) e.preventDefault()
    const { samples } = drag
    samples.push({ y, t: e.timeStamp })
    while (samples.length > 2 && e.timeStamp - samples[1]!.t > SWIPE_SPEED_WINDOW_MS) samples.shift()
    // Past its start the other way: a new swipe, from nothing.
    if (Math.sign(dy) !== Math.sign(drag.dy)) drag.far = 0
    drag.dy = dy
    drag.far = Math.max(drag.far, Math.abs(dy))
    stage.style.transition = 'none'
    stage.style.transform = `translate3d(0, ${dy > 0 && ends().first ? dy : dy * FOLLOW}px, 0)`
  }
  const onEnd = (e: TouchEvent) => {
    const d = drag
    drag = null
    if (!d?.live) return
    const held = e.timeStamp - d.samples[d.samples.length - 1]!.t > SWIPE_HOLD_MS
    const swipe = viewerSwipe({
      dy: d.dy,
      vy: held ? 0 : releaseSpeed(d.samples),
      height: root.offsetHeight,
      backUp: d.far - Math.abs(d.dy),
      ...ends(),
    })
    if (swipe === 'next') enterFrom(ENTER_PX)
    else if (swipe === 'previous') enterFrom(-ENTER_PX)
    else if (swipe === 'stay') settle()
    if (swipe !== 'stay') act(swipe)
  }
  const onCancel = () => {
    if (drag?.live) settle()
    drag = null
  }

  root.addEventListener('touchstart', onStart, { passive: true })
  // Not passive: the page must not scroll or pull to refresh with it.
  root.addEventListener('touchmove', onMove, { passive: false })
  root.addEventListener('touchend', onEnd)
  root.addEventListener('touchcancel', onCancel)
  return () => {
    root.removeEventListener('touchstart', onStart)
    root.removeEventListener('touchmove', onMove)
    root.removeEventListener('touchend', onEnd)
    root.removeEventListener('touchcancel', onCancel)
  }
}
