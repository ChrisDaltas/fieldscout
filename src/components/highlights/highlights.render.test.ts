/**
 * The Highlights page in both layouts, over canned reads: the rows, what each
 * card opens, where a player tap goes, the two list views, and loading /
 * error / empty.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  mode: 'desktop' as 'desktop' | 'mobile',
  search: '',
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
import { EMPTY_PAGE, MINE, MIXED_LIST, NABERS_LIST, NABERS_SHORT, PAGE, PATRIOTS_LIST, TEAM_BEST } from './highlights.fixtures'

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
  h.page = { ...READ, data: PAGE }
  h.mine = { ...READ, data: MINE }
  h.clips = paged(NABERS_LIST)
  h.asked = []
})

/** One card's markup. */
const card = (html: string, attr: string) => {
  const from = html.indexOf(attr)
  return html.slice(html.lastIndexOf('<article', from), html.indexOf('</article>', from))
}

describe('the page on desktop', () => {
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
})

describe('the page on the phone', () => {
  it('has the desktop page’s rows in the same order; nothing plays on it', () => {
    const html = page('mobile')
    expect(rowKeys(html)).toEqual(rowKeys(page('desktop')))
    expect(html).toContain('Players of the week')
    expect(row(html, 'game-g-ne-kc')).toContain('NE 31, KC 28 · Mon, Dec 21')
    expect(html.match(/>Play all</g) ?? html.match(/ Play all/g)).toHaveLength(1)
    expect(html).not.toMatch(/<iframe|data-hover-play/)
  })

  it('a clip that plays here is a 9:16 still whose button opens the viewer, never YouTube', () => {
    const html = row(page('mobile'), 'quick-clips')
    const nabers = card(html, 'data-reel-card="fixture-s1"')
    expect(nabers).toContain('aspect-[9/16]')
    expect(nabers).toMatch(/<button[^>]*aria-label="Play Malik Nabers toe-tap TD 🔥, Malik Nabers, Week 15"/)
    expect(nabers).toContain('24.3 pts')
    expect(html).not.toContain('youtube.com')
  })

  it('the full game comes last and opens YouTube', () => {
    const game = row(page('mobile'), 'game-g-ne-kc')
    expect(game.lastIndexOf('data-clip-card=')).toBeGreaterThan(game.lastIndexOf('data-reel-card='))
    expect(game.match(/youtube\.com\/watch/g)).toHaveLength(1)
  })

  it('a ranked player shows his rank and points; with no clip, his photo; an older clip says its week', () => {
    const [first, ...rest] = PAGE.playersOfTheWeek.WR
    h.page = { ...READ, data: { ...PAGE, playersOfTheWeek: { ...PAGE.playersOfTheWeek, WR: [{ ...first!, clip: { ...NABERS_SHORT, week: 13 } }, ...rest] } } }
    const html = page('mobile')
    const purdy = card(row(html, 'week-QB'), 'data-player-card="p-purdy"')
    expect(purdy).toContain('>1</span>')
    expect(purdy).toContain('23.9 pts')
    expect(purdy).toContain('href="/app/highlights?player=p-purdy"')
    expect(card(row(html, 'week-QB'), 'data-player-card="p-dalton"')).not.toMatch(/data-clip-thumb|youtube\.com|<button/)
    expect(row(html, 'week-WR')).toContain('WR · NYG · Wk 13 clip')
  })

  it('a waiver pickup says how often he was added, short enough for the card', () => {
    expect(row(page('mobile'), 'waiver')).toContain('Added 41K times')
  })

  it('Your players is absent until there is someone in it, and its failure stays its own', () => {
    h.mine = { ...READ, isPending: true }
    expect(rowKeys(page('mobile'))).not.toContain('mine')
    h.mine = { ...READ, data: { week: 15, hasTeam: true, players: [] } }
    expect(rowKeys(page('mobile'))).not.toContain('mine')
    h.mine = { ...READ, isError: true, error: new Error('Leagues are down') }
    const html = page('mobile')
    expect(html).toContain('Leagues are down')
    expect(rowKeys(html)).toContain('quick-clips')
  })

  it('loads as a skeleton, says when highlights are added, and fails out loud', () => {
    h.page = { ...READ, isPending: true }
    expect(page('mobile')).toContain('data-highlights-loading')
    h.page = { ...READ, data: EMPTY_PAGE }
    const none = page('mobile')
    expect(none).toContain('Highlights are added every Tuesday.')
    expect(rowKeys(none)).toEqual([])
    h.page = { ...READ, isError: true, error: new Error('Highlights are not set up yet') }
    const failed = page('mobile')
    expect(failed).toMatch(/role="alert"[^>]*rounded-message/)
    expect(failed).toContain('Highlights are not set up yet')
    expect(failed).toContain('Retry')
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

  it('a list puts what plays here first, then More on YouTube', () => {
    h.clips = paged(MIXED_LIST)
    const html = page(mode, 'player=p-nabers')
    const [here, youtube] = html.split('data-highlights-youtube')
    expect(here!.match(/data-reel-card=/g)).toHaveLength(2)
    expect(here).not.toContain('data-clip-card=')
    expect(youtube).toContain('More on YouTube')
    expect(youtube!.match(/data-clip-card=/g)).toHaveLength(1)
    expect(html).not.toContain('?player=')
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
    const html = renderToStaticMarkup(createElement(ClipThumb, { clip: TEAM_BEST }))
    expect(html).toContain('aspect-video')
    expect(html).toContain('loading="lazy"')
    expect(html).toContain('src="https://i.ytimg.com/vi/SoGPPwFGfFk/hqdefault.jpg"')
    expect(html).toContain('data-youtube-mark="media"')
  })
  it('for a tall card is the upright picture; one that opens YouTube keeps its own', () => {
    const src = (clip: typeof NABERS_SHORT) => renderToStaticMarkup(createElement(ClipThumb, { clip, shape: 'tall' })).match(/src="([^"]+)"/)?.[1]
    expect(src(NABERS_SHORT)).toBe('https://i.ytimg.com/vi/fixture-s1/oardefault.jpg')
    expect(src(TEAM_BEST)).toBe('https://i.ytimg.com/vi/SoGPPwFGfFk/hqdefault.jpg')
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
