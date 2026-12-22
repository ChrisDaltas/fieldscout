/**
 * `?player=<id>` opens the full player view on every /app page except
 * Highlights, where the same parameter is that player's list of clips.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ url: '', open: vi.fn(), replace: vi.fn() }))

// No DOM in this suite: effects run as the component renders.
vi.mock('react', async (orig) => ({
  ...(await orig<typeof import('react')>()),
  useEffect: (effect: () => void) => void effect(),
}))
vi.mock('next/navigation', () => ({
  usePathname: () => new URL(h.url, 'http://test').pathname,
  useSearchParams: () => new URL(h.url, 'http://test').searchParams,
  useRouter: () => ({ replace: h.replace }),
}))
vi.mock('@/stores/player-modal-store', () => ({
  usePlayerModalStore: (pick: (s: unknown) => unknown) =>
    pick({ openPlayerView: h.open, target: null, leftPage: false }),
}))

import { HIGHLIGHTS_HREF, playerHighlightsHref } from '@/components/highlights/highlights-ops'

import { PlayerModalUrlSync } from './player-modal-url-sync'

function mountAt(url: string) {
  h.url = url
  renderToStaticMarkup(createElement(PlayerModalUrlSync))
}

beforeEach(() => {
  h.open.mockClear()
  h.replace.mockClear()
})

describe('PlayerModalUrlSync', () => {
  it.each([playerHighlightsHref('p1'), `${HIGHLIGHTS_HREF}/week-15?player=p1`])(
    'leaves %s to Highlights: no player view, address untouched',
    (url) => {
      mountAt(url)
      expect(h.open).not.toHaveBeenCalled()
      expect(h.replace).not.toHaveBeenCalled()
    },
  )

  it.each(['/app', '/app/players', '/app/highlights-other'])('opens the player view on %s', (path) => {
    mountAt(`${path}?player=p1&league=L1`)
    expect(h.open).toHaveBeenCalledExactlyOnceWith('p1', 'L1')
  })

  it('opens nothing without the parameter, or off /app', () => {
    mountAt('/app/players')
    mountAt('/login?player=p1')
    expect(h.open).not.toHaveBeenCalled()
  })
})
