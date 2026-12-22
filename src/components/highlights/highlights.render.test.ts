/**
 * The Highlights page in both layouts, over canned reads: the rows and the
 * hidden-row rule, one card = one YouTube link, where a player tap goes, the
 * two list views, and loading / error / empty.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  mode: 'desktop' as 'desktop' | 'mobile',
  search: '',
  hub: {} as Record<string, unknown>,
  clips: {} as Record<string, unknown>,
  asked: [] as unknown[],
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, back: () => {} }),
  usePathname: () => '/app/highlights',
  useSearchParams: () => new URLSearchParams(h.search),
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`)
  },
}))
vi.mock('@/hooks/use-layout-mode', async (orig) => ({
  ...(await orig<typeof import('@/hooks/use-layout-mode')>()),
  useLayoutModeValue: () => h.mode,
}))
vi.mock('@/hooks/use-highlights', async (orig) => ({
  ...(await orig<typeof import('@/hooks/use-highlights')>()),
  useHighlightsHub: () => h.hub,
  useHighlightClips: (target: unknown) => {
    h.asked.push(target)
    return h.clips
  },
}))

import HighlightsPage from '@/app/app/(shell)/highlights/page'
import { MHighlightsSearchPanel } from '@/components/mobile/highlights/m-highlights-search'
import { mobileSearchKeys } from '@/hooks/use-mobile-search'
import type { HighlightsList } from '@/lib/highlights/types'

import { ClipThumb } from './clip-thumb'
import { EMPTY_HUB, HUB, NABERS_LIST, PATRIOTS_LIST } from './highlights.fixtures'

const READ = { data: undefined, isError: false, isPending: false, isFetching: false, error: null, refetch: () => {} }
const paged = (list: HighlightsList) => ({
  ...READ,
  data: { pages: [list], pageParams: [null] },
  hasNextPage: list.nextCursor !== null,
  isFetchingNextPage: false,
  isFetchNextPageError: false,
  fetchNextPage: () => {},
})

function page(mode: 'desktop' | 'mobile', search = ''): string {
  h.mode = mode
  h.search = search
  return renderToStaticMarkup(createElement(HighlightsPage))
}
const rowKeys = (html: string) => [...html.matchAll(/data-highlights-row="([^"]+)"/g)].map((m) => m[1])
/** The markup of one row. */
const row = (html: string, key: string) => {
  const from = html.indexOf(`data-highlights-row="${key}"`)
  return html.slice(from, html.indexOf('</section>', from))
}

beforeEach(() => {
  h.hub = { ...READ, data: HUB }
  h.clips = paged(NABERS_LIST)
  h.asked = []
})

describe.each(['desktop', 'mobile'] as const)('the hub on %s', (mode) => {
  it('draws the hero and every row in order, without the rows under three clips', () => {
    const html = page(mode)
    expect(rowKeys(html)).toEqual(['hero', 'best-plays', 'best-players', 'game-g-ne-kc', 'top-QB', 'top-RB', 'top-WR', 'teams', 'new'])
    expect(html).toContain('Best plays from Week 15')
    expect(html).not.toContain('Jaguars at Texans')
    expect(html).not.toContain('Top TEs')
    expect(row(html, 'game-g-ne-kc')).toContain('NE 31, KC 28 · Mon, Dec 21')
  })

  it('every video link opens YouTube in a new tab and says so', () => {
    const links = [...page(mode).matchAll(/<a\b[^>]*href="https:[^>]*>/g)].map((m) => m[0])
    expect(links.length).toBeGreaterThan(20)
    for (const link of links) {
      expect(link).toMatch(/href="https:\/\/www\.youtube\.com\/watch\?v=[\w-]+"/)
      expect(link).toContain('target="_blank"')
      expect(link).toContain('rel="noopener noreferrer"')
      expect(link).toMatch(/aria-label="[^"]*opens on YouTube"/)
    }
  })

  it('a card shows its length, player, team, week, points and source; never a made-up score', () => {
    const html = row(page(mode), 'game-g-ne-kc')
    expect(html).toContain('12:24')
    const henry = html.slice(html.indexOf('data-clip-card="wpc8wZu8Y6E"'), html.indexOf('data-clip-card="lkAqlvVycKo"'))
    expect(henry).toContain('Hunter Henry')
    expect(henry).toContain('NE · Wk 15')
    expect(henry).toContain('NFL')
    expect(henry).not.toContain(' pts')
    expect(row(page(mode), 'top-WR')).toContain('24.3 pts')
  })

  it('a player opens his highlights, from Best players and from a card', () => {
    const html = page(mode)
    expect(row(html, 'best-players')).toMatch(/href="\/app\/highlights\?player=p-nabers"/)
    expect(row(html, 'best-players')).toContain('2 clips')
    expect(row(html, 'best-players')).toContain('1 clip<')
    expect(row(html, 'top-WR')).toMatch(/href="\/app\/highlights\?player=p-nabers"/)
  })

  it('Teams links all 32 by name', () => {
    const html = row(page(mode), 'teams')
    expect(html.match(/href="\/app\/highlights\?team=/g)).toHaveLength(32)
    expect(html).toContain('aria-label="Denver Broncos highlights"')
  })

  it('loads as a skeleton, and says when highlights are added when there are none', () => {
    h.hub = { ...READ, isPending: true }
    expect(page(mode)).toContain('data-highlights-loading')
    h.hub = { ...READ, data: EMPTY_HUB }
    const html = page(mode)
    expect(html).toContain('Highlights are added every Tuesday.')
    expect(rowKeys(html)).toEqual([])
  })

  it('a failed read is an alert with the reason and Retry, not the empty line', () => {
    h.hub = { ...READ, isError: true, error: new Error('Highlights are not set up yet') }
    const html = page(mode)
    expect(html).toMatch(/role="alert"[^>]*rounded-message/)
    expect(html).toContain('Highlights are not set up yet')
    expect(html).toContain('Retry')
    expect(html).not.toContain('every Tuesday')
  })

  it('a failed refresh keeps what was read', () => {
    h.hub = { ...READ, data: HUB, isError: true, error: new Error('x') }
    expect(rowKeys(page(mode))).toContain('best-plays')
  })
})

describe.each(['desktop', 'mobile'] as const)('the list views on %s', (mode) => {
  it('?player= lists his clips under his name, which opens the app’s player card or profile', () => {
    const html = page(mode, 'player=p-nabers')
    expect(h.asked).toEqual([{ kind: 'player', id: 'p-nabers' }])
    expect(html).toContain('New York Giants')
    expect(html).toContain(mode === 'desktop' ? 'data-player-link="p-nabers"' : 'data-highlights-profile="p-nabers"')
    expect(html.match(/data-clip-card=/g)).toHaveLength(2)
    // His name on his own cards doesn't link back to this same list.
    expect(html).not.toContain('?player=')
    expect(html).toContain('Load more')
    expect(html).toContain('data-page-back')
    expect(rowKeys(html)).toEqual([])
  })

  it('?team= lists the team’s clips; a player on a card opens his', () => {
    h.clips = paged(PATRIOTS_LIST)
    const html = page(mode, 'team=NE')
    expect(h.asked).toEqual([{ kind: 'team', abbr: 'NE' }])
    expect(html).toContain('New England Patriots')
    expect(html.match(/data-clip-card=/g)).toHaveLength(3)
    expect(html).toContain('/app/highlights?player=p-devito')
    expect(html).not.toContain('Load more')
  })

  it('loading, failed, and none yet', () => {
    h.clips = { ...READ, isPending: true }
    expect(page(mode, 'team=NE')).toContain('data-highlights-loading')
    h.clips = { ...READ, isError: true, error: new Error('Unknown player') }
    const failed = page(mode, 'player=nope')
    expect(failed).toContain('role="alert"')
    expect(failed).toContain('Unknown player')
    h.clips = paged({ ...NABERS_LIST, clips: [], nextCursor: null })
    const none = page(mode, 'player=p-nabers')
    expect(none).toContain('Malik Nabers')
    expect(none).toContain('No highlights yet.')
  })

  it('a later page that fails keeps the clips and offers another try', () => {
    h.clips = { ...paged(NABERS_LIST), isError: true, isFetchNextPageError: true, error: new Error('timeout') }
    const html = page(mode, 'player=p-nabers')
    expect(html.match(/data-clip-card=/g)).toHaveLength(2)
    expect(html).toContain('Couldn’t load more highlights.')
    expect(html).toMatch(/Retry|Try again/)
  })
})

describe('the thumbnail', () => {
  it('is a plain lazy image from YouTube in a 16:9 box, with the white play mark', () => {
    const html = renderToStaticMarkup(createElement(ClipThumb, { clip: HUB.bestPlays[0]! }))
    expect(html).toContain('aspect-video')
    expect(html).toContain('loading="lazy"')
    expect(html).toContain('src="https://i.ytimg.com/vi/SoGPPwFGfFk/hqdefault.jpg"')
    expect(html).toContain('data-youtube-mark="media"')
  })
  it('without a picture is the neutral box, no broken image', () => {
    const html = renderToStaticMarkup(createElement(ClipThumb, { clip: { thumbnailUrl: '', durationSeconds: null } }))
    expect(html).toContain('data-clip-thumb="fallback"')
    expect(html).not.toContain('<img')
  })
})

describe('the phone’s player search', () => {
  const panel = (seed?: (qc: QueryClient) => void) => {
    const qc = new QueryClient()
    seed?.(qc)
    return renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client: qc },
        createElement(MHighlightsSearchPanel, { onClose: () => {}, initialQuery: 'malik' }),
      ),
    )
  }
  it('lists the matches, says when there are none, and is searching until then', () => {
    const nabers = { id: 'p-nabers', full_name: 'Malik Nabers', position: 'WR', team: 'NYG', headshot_url: null }
    expect(panel((qc) => qc.setQueryData(mobileSearchKeys.players('malik'), [nabers]))).toContain('Malik Nabers')
    expect(panel((qc) => qc.setQueryData(mobileSearchKeys.players('malik'), []))).toContain('No players found')
    expect(panel()).toContain('Searching…')
  })
})

describe('the release gate', () => {
  it('sends the page home while the flag is off, and shows it while on', async () => {
    for (const [on, want] of [
      [false, 'redirect:/app'],
      [true, 'page'],
    ] as const) {
      vi.resetModules()
      vi.doMock('@/lib/feature-flags', () => ({ featureFlags: { highlights: on } }))
      const { default: Gate } = await import('@/app/app/(shell)/highlights/layout')
      let got: string
      try {
        got = renderToStaticMarkup(createElement(Gate, null, 'page'))
      } catch (e) {
        got = (e as Error).message
      }
      expect(got).toBe(want)
    }
    vi.doUnmock('@/lib/feature-flags')
  })
})
