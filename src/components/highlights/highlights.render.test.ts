/**
 * The Highlights page in both layouts, over canned reads: the rows, what each
 * card opens, where a player tap goes, the two list views, and loading /
 * error / empty. The phone is still on the first version's hub.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  mode: 'desktop' as 'desktop' | 'mobile',
  search: '',
  hub: {} as Record<string, unknown>,
  page: {} as Record<string, unknown>,
  mine: {} as Record<string, unknown>,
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
  useHighlightsPage: () => h.page,
  useMyHighlights: () => h.mine,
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
import { EMPTY_HUB, EMPTY_PAGE, HUB, MINE, MIXED_LIST, NABERS_LIST, NABERS_SHORT, PAGE, PATRIOTS_LIST } from './highlights.fixtures'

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
  h.page = { ...READ, data: PAGE }
  h.mine = { ...READ, data: MINE }
  h.clips = paged(NABERS_LIST)
  h.asked = []
})

describe('the page on desktop', () => {
  /** One card's markup. */
  const card = (html: string, attr: string) => {
    const from = html.indexOf(attr)
    return html.slice(html.lastIndexOf('<article', from), html.indexOf('</article>', from))
  }

  it('draws every row in order, with no hero', () => {
    const html = page('desktop')
    expect(rowKeys(html)).toEqual(['week-QB', 'week-WR', 'mine', 'waiver', 'quick-clips', 'game-g-ne-kc', 'best-plays', 'teams', 'new'])
    expect(html).toContain('Players of the week')
    expect(row(html, 'game-g-ne-kc')).toContain('NE 31, KC 28 · Mon, Dec 21')
    expect(row(html, 'quick-clips')).toContain('Play all')
    expect(html.match(/Play all/g)).toHaveLength(1)
    expect(html).not.toContain('<iframe')
  })

  it('a clip that plays here is a tall card with a play button and no way to YouTube', () => {
    const html = row(page('desktop'), 'quick-clips')
    const nabers = card(html, 'data-reel-card="fixture-s1"')
    expect(nabers).toContain('aspect-[9/16]')
    expect(nabers).toMatch(/<button[^>]*aria-label="Play Malik Nabers toe-tap TD 🔥, Malik Nabers, Week 15"/)
    expect(nabers).toContain('src="https://i.ytimg.com/vi/fixture-s1/oardefault.jpg"')
    expect(nabers).toContain('24.3 pts')
    expect(nabers).not.toContain('data-youtube-mark')
    expect(html).not.toContain('youtube.com')
  })

  it('a clip that doesn’t is the wide card, opening YouTube in a new tab and saying so', () => {
    const html = page('desktop')
    const links = [...html.matchAll(/<a\b[^>]*href="https:[^>]*>/g)].map((m) => m[0])
    // Purdy's card, the full game, and three Best plays.
    expect(links).toHaveLength(5)
    for (const link of links) {
      expect(link).toMatch(/href="https:\/\/www\.youtube\.com\/watch\?v=[\w-]+"/)
      expect(link).toContain('target="_blank"')
      expect(link).toContain('rel="noopener noreferrer"')
      expect(link).toMatch(/aria-label="[^"]*opens on YouTube"/)
    }
    const game = row(html, 'game-g-ne-kc')
    expect(game.lastIndexOf('data-clip-card=')).toBeGreaterThan(game.lastIndexOf('data-reel-card='))
  })

  it('a ranked player shows his rank and points; his name opens his highlights', () => {
    const html = row(page('desktop'), 'week-QB')
    const purdy = card(html, 'data-player-card="p-purdy"')
    expect(purdy).toContain('>1</span>')
    expect(purdy).toContain('23.9 pts')
    expect(purdy).toContain('href="/app/highlights?player=p-purdy"')
    expect(purdy).toContain('data-youtube-mark')
    // No clip: his photo, no play mark of any kind.
    const dalton = card(html, 'data-player-card="p-dalton"')
    expect(dalton).not.toMatch(/data-clip-thumb|data-youtube-mark|youtube\.com|<button/)
  })

  it('a waiver pickup says how often he was added', () => {
    expect(row(page('desktop'), 'waiver')).toContain('Added 41,250 times')
  })

  it('Your players never holds up or breaks the page', () => {
    h.mine = { ...READ, isPending: true }
    expect(rowKeys(page('desktop'))).not.toContain('mine')
    h.mine = { ...READ, data: { week: 15, hasTeam: false, players: [] } }
    expect(rowKeys(page('desktop'))).not.toContain('mine')
    h.mine = { ...READ, isError: true, error: new Error('Leagues are down') }
    const html = page('desktop')
    expect(html).toContain('Couldn’t load your players’ highlights.')
    expect(html).toContain('Leagues are down')
    expect(rowKeys(html)).toContain('quick-clips')
  })

  it('Teams links all 32 by name', () => {
    expect(row(page('desktop'), 'teams').match(/href="\/app\/highlights\?team=/g)).toHaveLength(32)
  })

  it('loads as a skeleton, says when highlights are added, and fails out loud', () => {
    h.page = { ...READ, isPending: true }
    expect(page('desktop')).toContain('data-highlights-loading')
    h.page = { ...READ, data: EMPTY_PAGE }
    const none = page('desktop')
    expect(none).toContain('Highlights are added every Tuesday.')
    expect(rowKeys(none)).toEqual([])
    h.page = { ...READ, isError: true, error: new Error('Highlights are not set up yet') }
    const failed = page('desktop')
    expect(failed).toMatch(/role="alert"[^>]*rounded-message/)
    expect(failed).toContain('Highlights are not set up yet')
    expect(failed).not.toContain('every Tuesday')
  })

  it('a list puts what plays here first, then More on YouTube', () => {
    h.clips = paged(MIXED_LIST)
    const html = page('desktop', 'player=p-nabers')
    const [here, youtube] = html.split('data-highlights-youtube')
    expect(here!.match(/data-reel-card=/g)).toHaveLength(2)
    expect(here).not.toContain('data-clip-card=')
    expect(youtube).toContain('More on YouTube')
    expect(youtube!.match(/data-clip-card=/g)).toHaveLength(1)
    expect(html).not.toContain('?player=')
  })
})

describe.each(['mobile'] as const)('the hub on %s', (mode) => {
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
  it('for a tall card is the upright picture; one that opens YouTube keeps its own', () => {
    const src = (clip: typeof NABERS_SHORT) => renderToStaticMarkup(createElement(ClipThumb, { clip, shape: 'tall' })).match(/src="([^"]+)"/)?.[1]
    expect(src(NABERS_SHORT)).toBe('https://i.ytimg.com/vi/fixture-s1/oardefault.jpg')
    expect(src(HUB.bestPlays[0]!)).toBe('https://i.ytimg.com/vi/SoGPPwFGfFk/hqdefault.jpg')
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
