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
import { PlayerHighlightsSection } from '@/components/players/player-highlights-section'
import { mobileSearchKeys } from '@/hooks/use-mobile-search'
import type { HighlightsList } from '@/lib/highlights/types'

import { ClipThumb } from './clip-thumb'
import { COLLEGE_CLIP, COLLEGE_LIST, CROWD_SHORT, EMPTY_PAGE, MINE, MIXED_LIST, NABERS_LIST, NABERS_SHORT, PAGE, PATRIOTS_LIST, ROOKIE, TEAM_BEST } from './highlights.fixtures'

const READ = { data: undefined, isError: false, isPending: false, isFetching: false, error: null, refetch: () => {} }
const pagedSide = (list: HighlightsList) => ({
  ...READ,
  data: { pages: [list], pageParams: [null] },
  hasNextPage: list.nextCursor !== null,
  isFetchingNextPage: false,
  isFetchNextPageError: false,
  fetchNextPage: () => {},
})
/** A list with only videos, unless it is given reels. */
const paged = (videos: HighlightsList, reels: HighlightsList = { ...videos, clips: [], nextCursor: null }) => ({
  videos: pagedSide(videos),
  reels: pagedSide(reels),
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
const sides = (html: string) => new Set([...html.matchAll(/data-clip-side="(\w+)"/g)].map((m) => m[1]))
const REELS = 'show=reels'

describe.each(['desktop', 'mobile'] as const)('the page on %s', (mode) => {
  it('opens on Videos: its rows in order, 16:9 cards, and no reel anywhere', () => {
    const html = page(mode)
    expect(rowKeys(html)).toEqual(['week-QB', 'week-WR', 'mine', 'waiver', 'game-g-ne-kc', 'best-plays', 'teams', 'new'])
    expect(html).toContain('Players of the week')
    expect(row(html, 'game-g-ne-kc')).toContain('NE 31, KC 28 · Mon, Dec 21')
    expect(sides(html)).toEqual(new Set(['videos']))
    expect(html).toContain('aspect-video')
    expect(html).not.toMatch(/aspect-\[9\/16\]|Play all|<iframe|fixture-s\d/)
  })

  it('?show=reels is Reels: its rows in order, 9:16 cards, and no longer video anywhere', () => {
    const html = page(mode, REELS)
    expect(rowKeys(html)).toEqual(['week-QB', 'week-WR', 'mine', 'waiver', 'quick-clips', 'game-g-ne-kc', 'teams', 'new'])
    expect(sides(html)).toEqual(new Set(['reels']))
    expect(html.match(/Play all/g)).toHaveLength(1)
    expect(html).not.toMatch(/aspect-video|<iframe/)
  })

  it('the switch says which side is showing', () => {
    const on = (html: string) => html.match(/<button[^>]*data-state="active"[^>]*>([^<]*)/)?.[1]
    expect([on(page(mode)), on(page(mode, REELS))]).toEqual(['Videos', 'Reels'])
  })

  it('the full game leads its row; a video that opens YouTube says so, in a new tab', () => {
    const game = row(page(mode), 'game-g-ne-kc')
    expect(game.match(/data-clip-card="([^"]+)"/)?.[1]).toBe('twapPFezhe0')
    const links = [...page(mode).matchAll(/<a\b[^>]*href="https:[^>]*>/g)].map((m) => m[0])
    expect(links.length).toBeGreaterThan(5)
    for (const link of links) {
      expect(link).toMatch(/href="https:\/\/www\.youtube\.com\/watch\?v=[\w-]+"/)
      expect(link).toContain('target="_blank"')
      expect(link).toContain('rel="noopener noreferrer"')
      expect(link).toMatch(/aria-label="[^"]*opens on YouTube"/)
    }
  })

  it('a video that plays here has a play button and no way to YouTube', () => {
    const html = card(row(page(mode), 'new'), 'data-clip-card="fixture-v1"')
    expect(html).toMatch(/<button[^>]*aria-label="Play Trey McBride Highlights vs\. Jets \| Week 15, Trey McBride, Week 15"/)
    expect(html).not.toMatch(/youtube\.com|data-youtube-mark/)
  })

  it('a reel that plays here has one too; one that doesn’t is still 9:16', () => {
    const html = page(mode, REELS)
    const nabers = card(row(html, 'quick-clips'), 'data-clip-card="fixture-s1"')
    expect(nabers).toMatch(/<button[^>]*aria-label="Play Malik Nabers toe-tap TD 🔥, Malik Nabers, Week 15"/)
    expect(nabers).toContain('src="https://i.ytimg.com/vi/fixture-s1/oardefault.jpg"')
    expect(nabers).toContain('24.3 pts')
    expect(nabers).not.toMatch(/youtube\.com|data-youtube-mark/)
    const niners = card(row(html, 'new'), 'data-clip-card="fixture-s6"')
    expect(niners).toContain('aspect-[9/16]')
    expect(niners).toContain('opens on YouTube')
  })

  it('a ranked player’s video card: rank, name, points, title, length and channel', () => {
    const html = page(mode)
    const purdy = card(row(html, 'week-QB'), 'data-player-card="p-purdy"')
    for (const text of ['>1</span>', '23.9 pts', 'Best Plays from 3-TD Game', '4:07', 'San Francisco 49ers', 'QB · SF', 'href="/app/highlights?player=p-purdy"']) expect(purdy).toContain(text)
    // An older clip says its week.
    expect(row(html, 'week-WR')).toContain('WR · NYG · Wk 13 clip')
  })

  it('with nothing on that side he is his photo, with no play mark', () => {
    for (const search of ['', REELS]) {
      const dalton = card(row(page(mode, search), 'week-QB'), 'data-player-card="p-dalton"')
      expect(dalton).not.toMatch(/data-clip-thumb|data-youtube-mark|youtube\.com|<button/)
      expect(dalton).toContain(search ? 'aspect-[9/16]' : 'aspect-video')
    }
  })

  it('a rookie’s card with a college video: labelled College, beside this week’s points', () => {
    h.mine = { ...READ, data: { ...MINE, videos: [{ player: ROOKIE, clip: COLLEGE_CLIP, more: [COLLEGE_CLIP] }] } }
    const mine = row(page(mode), 'mine')
    for (const text of ['RB · TEN · College', '12.6 pts', 'Big Ten Football', 'aria-label="Play Theo Marsh 2025 Season Highlights, Theo Marsh, College"']) expect(mine).toContain(text)
    expect(mine).not.toMatch(/youtube\.com|Wk /)
  })

  it('a waiver pickup says how often he was added', () => {
    expect(row(page(mode), 'waiver')).toContain(mode === 'desktop' ? 'Added 41,250 times' : 'Added 41K times')
  })

  it('Your players takes its own side, and never holds up or breaks the page', () => {
    h.mine = { ...READ, data: { ...MINE, videos: [] } }
    expect([rowKeys(page(mode)).includes('mine'), rowKeys(page(mode, REELS)).includes('mine')]).toEqual([false, true])
    h.mine = { ...READ, isPending: true }
    expect(rowKeys(page(mode))).not.toContain('mine')
    h.mine = { ...READ, isError: true, error: new Error('Leagues are down') }
    const html = page(mode)
    expect(html).toContain('Couldn’t load your players’ highlights.')
    expect(html).toContain('Leagues are down')
    expect(rowKeys(html)).toContain('best-plays')
  })

  it('Teams links all 32 by name', () => {
    expect(row(page(mode), 'teams').match(/href="\/app\/highlights\?team=/g)).toHaveLength(32)
  })

  it('an empty side says so and offers the other', () => {
    h.page = { ...READ, data: { ...PAGE, videos: EMPTY_PAGE.videos } }
    const videos = page(mode)
    expect(videos).toContain('No highlight videos yet.')
    expect(videos).toMatch(/<button[^>]*>See reels</)
    expect(rowKeys(videos)).toEqual([])
    expect(rowKeys(page(mode, REELS))).toContain('quick-clips')
    h.page = { ...READ, data: { ...PAGE, reels: EMPTY_PAGE.reels } }
    const reels = page(mode, REELS)
    expect(reels).toContain('No reels yet.')
    expect(reels).toMatch(/<button[^>]*>See videos</)
  })

  it.each(['', REELS])('loads as a skeleton, says when highlights are added, and fails out loud (%s)', (search) => {
    h.page = { ...READ, isPending: true }
    expect(page(mode, search)).toContain('data-highlights-loading')
    h.page = { ...READ, data: EMPTY_PAGE }
    const none = page(mode, search)
    expect(none).toContain('Highlights are added every Tuesday.')
    expect(none).not.toMatch(/See (reels|videos)/)
    expect(rowKeys(none)).toEqual([])
    h.page = { ...READ, isError: true, error: new Error('Highlights are not set up yet') }
    const failed = page(mode, search)
    expect(failed).toMatch(/role="alert"[^>]*rounded-message/)
    expect(failed).toContain('Highlights are not set up yet')
    expect(failed).toContain('Retry')
    expect(failed).not.toContain('every Tuesday')
  })
})

it('nothing plays on the phone’s cards', () => {
  expect(page('mobile') + page('mobile', REELS)).not.toContain('data-hover-play')
  expect(page('desktop', REELS)).toContain('data-hover-play="still"')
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

  it('a list is Videos, then Reels, each under its heading', () => {
    h.clips = paged(MIXED_LIST.videos, MIXED_LIST.reels)
    const html = page(mode, 'player=p-nabers')
    const [, videos, reels] = html.split('data-highlights-group=')
    expect(videos).toMatch(/>Videos<\/h3>/)
    expect([...sides(videos!)]).toEqual(['videos'])
    expect(reels).toMatch(/>Reels<\/h3>/)
    expect([...sides(reels!)]).toEqual(['reels'])
    expect(html.match(/data-clip-card=/g)).toHaveLength(4)
    expect(html).not.toMatch(/More on YouTube|\?player=/)
  })

  it('a rookie’s College group sits between them, in video cards, with nothing more to load', () => {
    const { college } = COLLEGE_LIST.videos
    h.clips = paged({ ...MIXED_LIST.videos, college, nextCursor: 'v2' }, MIXED_LIST.reels)
    const html = page(mode, 'player=p-rookie')
    expect([...html.matchAll(/data-highlights-group="(\w+)"/g)].map((m) => m[1])).toEqual(['videos', 'college', 'reels'])
    const his = html.split('data-highlights-group=')[2]!
    expect(his).toMatch(/>College<\/h3>/)
    expect([...sides(his)]).toEqual(['videos'])
    expect(his).toMatch(/<button[^>]*aria-label="Play Theo Marsh 2025 Season Highlights, Theo Marsh, College"/)
    expect(his).toMatch(/<a [^>]*href="https:\/\/www\.youtube\.com\/watch\?v=fixture-c2"/)
    expect(his.replace(/<[^>]*>/g, '')).toContain('Theo Marsh · TEN · College')
    expect(his).not.toMatch(/ pts|Load more/)
    // The videos above it wait for a tap.
    expect(html.match(/Load more videos/g)).toHaveLength(1)
  })

  it('a rookie with only college videos has just that group', () => {
    h.clips = paged(COLLEGE_LIST.videos, COLLEGE_LIST.reels)
    const html = page(mode, 'player=p-rookie')
    expect([...html.matchAll(/data-highlights-group="(\w+)"/g)].map((m) => m[1])).toEqual(['college'])
    expect(html).not.toMatch(/No highlights yet|Load more/)
  })

  it('an answer the CDN kept from before College is a list without it', () => {
    const old = { ...MIXED_LIST.videos, college: undefined }
    h.clips = paged(old as unknown as HighlightsList, MIXED_LIST.reels)
    const html = page(mode, 'player=p-nabers')
    expect(html).not.toContain('>College</h3>')
    expect(html.match(/data-clip-card=/g)).toHaveLength(4)
  })

  it('a group with nothing in it has no heading', () => {
    h.clips = paged({ ...PATRIOTS_LIST, clips: [] }, { ...PATRIOTS_LIST, clips: [CROWD_SHORT] })
    const reels = page(mode, 'team=NYG')
    expect(reels).toContain('>Reels</h3>')
    expect(reels).not.toContain('>Videos</h3>')
    h.clips = paged(PATRIOTS_LIST)
    expect(page(mode, 'team=NE')).not.toContain('>Reels</h3>')
  })

  it('?show=reels beside a player or team is still the list', () => {
    expect(rowKeys(page(mode, 'show=reels&team=NE'))).toEqual([])
    expect(h.asked).toEqual([{ kind: 'team', abbr: 'NE' }])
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
    h.clips = { videos: { ...READ, isPending: true }, reels: { ...READ, isPending: true } }
    expect(page(mode, 'team=NE')).toContain('data-highlights-loading')
    const nope = { ...READ, isError: true, error: new Error('Unknown player') }
    h.clips = { videos: nope, reels: nope }
    const failed = page(mode, 'player=nope')
    expect(failed.match(/role="alert"/g)).toHaveLength(1)
    expect(failed).toContain('Unknown player')
    h.clips = paged({ ...NABERS_LIST, clips: [], nextCursor: null })
    const none = page(mode, 'player=p-nabers')
    expect(none).toContain('Malik Nabers')
    expect(none).toContain('No highlights yet.')
  })

  it('a later page that fails keeps the clips and offers another try', () => {
    h.clips = { ...paged(NABERS_LIST), videos: { ...pagedSide(NABERS_LIST), isError: true, isFetchNextPageError: true, error: new Error('timeout') } }
    const html = page(mode, 'player=p-nabers')
    expect(html.match(/data-clip-card=/g)).toHaveLength(2)
    expect(html).toContain('Couldn’t load more videos.')
    expect(html).toMatch(/Retry|Try again/)
  })

  it('reels are there before the videos are paged through, and each side loads its own', () => {
    h.clips = paged({ ...MIXED_LIST.videos, nextCursor: 'v2' }, { ...MIXED_LIST.reels, nextCursor: 'r2' })
    const [, videos, reels] = page(mode, 'player=p-nabers').split('data-highlights-group=')
    expect(videos).toContain('Load more videos')
    expect(reels).toContain('Load more reels')
    expect(reels!.match(/data-clip-card=/g)).toHaveLength(2)
  })

  it('one side that fails says so under its heading, and the other still shows', () => {
    h.clips = { ...paged(MIXED_LIST.videos), reels: { ...READ, isError: true, error: new Error('timeout') } }
    const [, videos, reels] = page(mode, 'player=p-nabers').split('data-highlights-group=')
    expect(videos!.match(/data-clip-card=/g)).toHaveLength(2)
    expect(reels).toContain('Couldn’t load reels.')
    expect(reels).toMatch(/Retry|Try again/)
  })
})

it('the player pop-up has a College row between Videos and Reels', () => {
  const read = paged({ ...MIXED_LIST.videos, college: COLLEGE_LIST.videos.college }, MIXED_LIST.reels) as unknown as Parameters<typeof PlayerHighlightsSection>[0]['read']
  const html = renderToStaticMarkup(createElement(PlayerHighlightsSection, { playerId: 'p-rookie', read }))
  expect(rowKeys(html)).toEqual(['player-videos', 'player-college', 'player-reels'])
  expect(row(html, 'player-college')).toContain('>College</h2>')
  expect(row(html, 'player-college').match(/w-\[230px\]/g)).toHaveLength(2)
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
