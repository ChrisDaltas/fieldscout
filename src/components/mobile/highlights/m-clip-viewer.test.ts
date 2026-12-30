/** The phone viewer: what a swipe does, what Back does, and its markup. The
 *  playback itself is `clip-roll.test.ts`. */
import { createElement, createRef } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@radix-ui/react-dialog', async (orig) => ({
  ...(await orig<typeof import('@radix-ui/react-dialog')>()),
  Title: ({ children }: { children?: React.ReactNode }) => createElement('h2', null, children),
}))

import { CARDS_CLIP, COLLEGE_CLIP, CROWD_SHORT, DEVITO_SHORT, NABERS_SHORT } from '@/components/highlights/highlights.fixtures'

import { Viewer } from './m-clip-viewer'
import { holdBack, releaseBack } from './viewer-back'
import { attachViewerSwipe, swipeAxis, viewerSwipe, type ViewerSwipe } from './viewer-swipe'

describe('letting go of a swipe', () => {
  const at = (dy: number, over: Partial<Parameters<typeof viewerSwipe>[0]> = {}) =>
    viewerSwipe({ dy, vy: 0, height: 800, backUp: 0, first: false, last: false, ...over })
  it('up is next, down is the one before', () => {
    expect([at(-200), at(200)]).toEqual(['next', 'previous'])
  })
  it('down on the first closes; up on the last does nothing', () => {
    expect([at(200, { first: true }), at(-200, { last: true })]).toEqual(['close', 'stay'])
  })
  it('a short pull stays, a flick counts, a change of mind stays', () => {
    expect([at(-60), at(-60, { vy: -1 }), at(60, { vy: 1 }), at(-200, { backUp: 40 })]).toEqual(['stay', 'next', 'previous', 'stay'])
  })
  it('sideways is the browser’s own Back', () => {
    expect([swipeAxis(40, 10), swipeAxis(10, -40), swipeAxis(2, 3)]).toEqual(['ignore', 'ours', 'wait'])
  })
})

describe('the wired swipe', () => {
  const drive = (points: [number, number][], ends = { first: false, last: false }) => {
    const on = new Map<string, (e: unknown) => void>()
    const root = { offsetHeight: 800, addEventListener: (t: string, f: (e: unknown) => void) => on.set(t, f), removeEventListener: () => {} }
    const stage = { offsetHeight: 800, style: { transform: '', transition: '' } }
    const did: ViewerSwipe[] = []
    let held = 0
    attachViewerSwipe(root as unknown as HTMLElement, stage as unknown as HTMLElement, () => ends, (s) => did.push(s))
    points.forEach(([clientX, clientY], i) =>
      on.get(i === 0 ? 'touchstart' : 'touchmove')!({ touches: [{ clientX, clientY }], timeStamp: i * 16, cancelable: true, preventDefault: () => (held += 1) }),
    )
    on.get('touchend')!({ timeStamp: points.length * 16 })
    return { did, held, transform: stage.style.transform }
  }
  it('acts once, holds the page still, and settles', () => {
    expect(drive([[100, 600], [100, 500], [100, 400]])).toEqual({ did: ['next'], held: 2, transform: '' })
    expect(drive([[100, 300], [100, 400], [100, 500]], { first: true, last: false }).did).toEqual(['close'])
  })
  it('leaves a tap and a sideways move alone', () => {
    expect(drive([[100, 600], [101, 601]])).toMatchObject({ did: [], held: 0 })
    expect(drive([[10, 600], [80, 605], [200, 700]])).toMatchObject({ did: [], held: 0 })
  })
})

describe('the phone’s Back', () => {
  const fake = (state: unknown) => {
    const h = { state, pushed: 0, backs: 0, pushState: (s: unknown) => { h.state = s; h.pushed += 1 }, back: () => { h.backs += 1 } }
    return h
  }
  it('has one entry of the viewer’s own to go back over, and a close takes it off', () => {
    const h = fake({ next: 1 })
    holdBack(h)
    holdBack(h)
    expect(h.pushed).toBe(1)
    releaseBack(h)
    expect(h.backs).toBe(1)
  })
  it('a close with no entry of ours never leaves the page', () => {
    const h = fake(null)
    releaseBack(h)
    expect(h.backs).toBe(0)
  })
})

describe('the viewer', () => {
  const html = (start: number, clips = [NABERS_SHORT, DEVITO_SHORT, CROWD_SHORT]) =>
    renderToStaticMarkup(createElement(Viewer, { rootRef: createRef<HTMLDivElement>(), list: { clips, start }, onClose: () => {}, onLeave: () => {} }))
  it('says who, his team, week and points, and where you are; buttons for everything a swipe does', () => {
    const at = html(0)
    expect(at.replace(/<[^>]*>/g, '')).toContain('WR · NYG · Wk 15 · 24.3 pts')
    expect(at).toContain('1 of 3')
    expect(at).toContain('data-viewer-profile="p-nabers"')
    expect(at).toContain('href="/app/highlights?player=p-nabers"')
    expect(at).toMatch(/disabled="" aria-label="Previous clip"/)
    for (const label of ['Next clip', 'Mute', 'Close']) expect(at).toContain(`aria-label="${label}"`)
    expect(at).not.toContain('youtube.com')
  })
  it('on a narrow phone: his points are never cut, and the count is not squeezed by Unmute', () => {
    const at = html(0)
    expect(at).toMatch(/<span class="flex-none" data-viewer-points="true"> · 24\.3 pts</)
    expect(at).toMatch(/<\/h2><p class="[^"]*flex-none whitespace-nowrap[^"]*"[^>]*data-viewer-position/)
  })
  it('puts nothing in or over the player’s box', () => {
    expect(html(0)).toMatch(/<div class="[^"]*aspect-\[9\/16\][^"]*" data-viewer-player="true"><\/div><\/div>/)
  })
  it('a video is in a 16:9 box as wide as the phone, at least 200px high', () => {
    const box = html(0, [CARDS_CLIP]).match(/<div class="([^"]*)" data-viewer-player="true"><\/div>/)?.[1]
    expect(box).toMatch(/aspect-video min-h-\[200px\] w-full/)
    expect(box).not.toContain('aspect-[9/16]')
  })
  it('a college video says College where the week goes, and has no points', () => {
    const at = html(0, [COLLEGE_CLIP])
    expect(at).toContain('RB · TEN · College<')
    expect(at).not.toContain('data-viewer-points')
  })
  it('a clip about nobody still says what it is', () => {
    const at = html(2)
    expect(at).toContain('Arrowhead goes quiet')
    expect(at).not.toContain('data-viewer-profile')
  })
})
