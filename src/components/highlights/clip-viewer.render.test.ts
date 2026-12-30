/** The desktop viewer's markup as it opens (the dialog itself is a portal,
 *  so it is a plain box here). Its behaviour is `clip-roll.test.ts`. */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

vi.mock('@/components/ui/dialog', () => {
  const box = ({ children }: { children?: React.ReactNode }) => createElement('div', null, children)
  return { Dialog: box, DialogContent: box, DialogTitle: box, DialogDescription: box }
})

import { ClipViewer } from './clip-viewer'
import { CARDS_CLIP, COLLEGE_CLIP, CROWD_SHORT, DEVITO_SHORT, NABERS_SHORT } from './highlights.fixtures'

const html = (start: number, clips = [NABERS_SHORT, DEVITO_SHORT, CROWD_SHORT]) =>
  renderToStaticMarkup(createElement(ClipViewer, { list: { clips, start }, onClose: () => {} }))

it('says who it is, his points and week, where you are, and what is next', () => {
  const at = html(0)
  expect(at).toContain('1 of 3')
  expect(at).toContain('WR · NYG · Week 15 · 24.3 pts')
  expect(at).toContain('data-player-link="p-nabers"')
  expect(at).toContain('href="/app/highlights?player=p-nabers"')
  expect(at.match(/<li>/g)).toHaveLength(3)
  expect(at.match(/aria-current="true"/g)).toHaveLength(1)
  expect(at).toMatch(/disabled="" aria-label="Previous clip"/)
  expect(at).not.toMatch(/disabled="" aria-label="Next clip"/)
  expect(at).toContain('aria-label="Mute"')
})

it('a clip about nobody still says what it is; one clip has no list', () => {
  const at = html(0, [CROWD_SHORT])
  expect(at).toContain('Arrowhead goes quiet')
  expect(at).toContain('New York Giants · Week 15')
  expect(at).not.toContain('data-player-link')
  expect(at).not.toContain('data-viewer-list')
})

it('a college video says College where the week goes, and has no points', () => {
  const at = html(0, [COLLEGE_CLIP, CARDS_CLIP])
  expect(at).toContain('RB · TEN · College<')
  expect(at).toContain('Theo Marsh · TEN · College<')
})

it('never links to YouTube', () => {
  expect(html(1)).not.toContain('youtube.com')
})

it('a video is in a 16:9 box, never under YouTube’s 200px, a reel in a 9:16 one', () => {
  const box = (at: string) => at.match(/<div class="([^"]*)" data-viewer-player/)?.[1]
  const wide = box(html(0, [CARDS_CLIP]))
  expect(wide).toContain('aspect-video')
  expect(wide).toContain('min-w-[356px]')
  expect(wide).not.toContain('aspect-[9/16]')
  expect(box(html(0))).toContain('aspect-[9/16]')
})
