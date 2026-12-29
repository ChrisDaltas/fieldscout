/** Clear of the strip's edge, so the next tab shows there is more. */
const EDGE = 24

/** Scrolls a sideways tab strip, and nothing else, until its open tab is in
 *  view. `scrollIntoView` could move the page too. */
export function showOpenTab(strip: HTMLElement | null) {
  const tab = strip?.querySelector('[role="tab"][aria-selected="true"]')
  if (!strip || !tab) return
  const view = strip.getBoundingClientRect()
  const at = tab.getBoundingClientRect()
  if (at.left < view.left) strip.scrollLeft += at.left - view.left - EDGE
  else if (at.right > view.right) strip.scrollLeft += at.right - view.right + EDGE
}
