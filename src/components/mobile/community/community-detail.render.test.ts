/**
 * The Community list detail's body. Pinned:
 *  - Like (with its count) and Comments beside Save / Share (gap list §3
 *    #26): the like pressed from the viewer's real `is_liked`; the comment
 *    count only once it's read; the Comments sheet on the list's own switch;
 *    Follow is the shared FollowButton's phone pill, never on your own list
 *    or an AI expert's;
 *  - the kind pill and the projections follow the scoring the ranking counts
 *    as (Chris, 2026-10-16): its saved scoring; none saved is Half PPR; an AI
 *    expert's board with none saved is its persona's usual scoring (what
 *    migration 190 saves) — just "Ranking" until that is read;
 *  - the pill never asks for a scoring system;
 *  - 1-2-3 numbers only on a numbered list (`isNumbered`), "Tier N" headings
 *    only on a tiered one (`hasTiers`) — the phone's List view rule;
 *  - the projections are dark blue (D497, gap list §4 item 15), through the
 *    phone's `M_PROJ_TEXT`;
 *  - a ranking offers no Duplicate (Chris, 2026-10-19: Duplicate is removed
 *    from rankings everywhere) — anyone's season, weekly or AI expert board;
 *  - on a long list the List view's slim Back · title bar takes over once
 *    the cover has scrolled off (plan C7, readiness S16).
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { createElement, Fragment, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { M_PROJ_TEXT } from '@/components/players/projected-points'
import type { ListPlayerWithPlayer, ListWithDetails } from '@/hooks/use-lists'

const h = vi.hoisted(() => ({
  list: null as unknown,
  meta: {} as Record<string, unknown>,
  metaArg: undefined as unknown,
  comments: { data: undefined } as { data?: { pagination: { total: number } } },
  sheet: null as Record<string, unknown> | null,
  persona: undefined as { username: string; display_name: string } | null | undefined,
  coverOff: false,
  coverWatchReady: [] as boolean[],
  community: false,
  reported: false,
  /** The weekly read behind every scoring but PPR. */
  frames: { data: new Map(), isError: false } as { data?: Map<string, unknown>; isError: boolean },
  framesOn: [] as boolean[],
}))

// The detail is a Radix dialog in a portal, which renders nothing on the
// server: render its parts in place. The rest of the module stays real — the
// detail's YouTube mark comes from `lists-parts`, whose scoring sheet builds
// on the shared Sheet (Trigger, Close…).
vi.mock('@radix-ui/react-dialog', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@radix-ui/react-dialog')>()
  const react = await import('react')
  const pass = ({ children }: { children?: ReactNode }) => react.createElement(react.Fragment, null, children)
  return {
    ...actual,
    Root: pass,
    Portal: pass,
    Content: ({ children }: { children?: ReactNode }) => react.createElement('div', { 'data-dialog': '' }, children),
    Title: ({ children, asChild }: { children?: ReactNode; asChild?: boolean }) =>
      asChild ? react.createElement(react.Fragment, null, children) : react.createElement('h2', null, children),
  }
})
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, back: () => {} }),
  usePathname: () => '/app/explore',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/lib/feature-flags', () => ({
  featureFlags: {
    personas: false,
    get community() {
      return h.community
    },
  },
}))
// The Report sheet's controller (plan C10) — its answers are pinned in
// report-ops.test.ts; here only whether the list counts as reported.
vi.mock('@/hooks/use-report', () => ({
  useReport: () => ({ reported: h.reported, send: () => {}, sending: false }),
}))
// The ⋯'s sheets (plan C10) are Radix dialogs too: drawn in place, open or
// not, so their rows can be read.
vi.mock('@/components/mobile/ui/mobile-sheet', async () => {
  const react = await import('react')
  return {
    MobileSheet: ({ open, title, children, footer }: { open: boolean; title: string; children?: ReactNode; footer?: ReactNode }) =>
      react.createElement('section', { 'data-sheet': title, 'data-open': String(open) }, children, footer),
  }
})
vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({ user: { id: 'u-me' }, profile: { username: 'me', avatar_url: null } }),
}))
vi.mock('@/hooks/use-comments', () => ({ useComments: () => h.comments }))
vi.mock('@/components/mobile/lists/comments-sheet', () => ({
  CommentsSheet: (props: Record<string, unknown>) => {
    h.sheet = props
    return null
  },
}))
vi.mock('@/hooks/use-follows', () => ({
  useFollowingIds: () => ({ data: new Set<string>() }),
  useToggleFollow: () => ({ mutate: () => {}, isPending: false }),
}))
vi.mock('@/hooks/use-lists', () => ({
  useList: () => ({ data: h.list, isError: false, error: null, refetch: () => {} }),
  useToggleFavorite: () => ({ mutate: () => {}, isPending: false }),
  useToggleLike: () => ({ mutate: () => {}, isPending: false }),
}))
vi.mock('@/hooks/use-mobile-community-detail', () => ({
  useMobileCommunityListMeta: (arg: unknown) => {
    h.metaArg = arg
    return h.meta
  },
}))
vi.mock('@/hooks/use-mobile-lists-timeframe-stats', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-mobile-lists-timeframe-stats')>()),
  useMobileListsTimeframeStats: (_players: unknown, _week: unknown, enabled: boolean) => {
    h.framesOn.push(enabled)
    return enabled ? { ...h.frames, refetch: () => {} } : { data: undefined, isError: false, refetch: () => {} }
  },
}))
vi.mock('@/hooks/use-list-persona', () => ({ useListPersona: () => ({ data: h.persona }) }))
// Whether the cover has scrolled off (plan C7). Scrolling can't happen under
// `renderToStaticMarkup`, so the tests say; the watcher itself is covered in
// use-mobile-lists-cover-passed.test.ts. Each call's `ready` is kept.
vi.mock('@/hooks/use-mobile-lists-cover-passed', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-mobile-lists-cover-passed')>()),
  useMobileListsCoverPassed: (_cover: unknown, _bar: unknown, ready: boolean) => {
    h.coverWatchReady.push(ready)
    return ready && h.coverOff
  },
}))
vi.mock('@/stores/player-modal-store', () => ({
  usePlayerModalStore: (pick: (s: { openPlayerView: () => void }) => unknown) => pick({ openPlayerView: () => {} }),
}))

import { useReportedStore } from '@/stores/reported-store'

import { CommunityDetail } from './community-detail'
import { ReportRow } from './report-sheet'

const PERSON = { profileId: 'u-kelly', username: 'kelly', avatarUrl: null, followers: 10, isPersona: false }
const EXPERT = { profileId: null, username: 'bathew-merry-ai', avatarUrl: null, followers: null, isPersona: true }

function entry(n: number, tier: string | null = null): ListPlayerWithPlayer {
  return {
    id: `lp-${n}`,
    list_id: 'l1',
    player_id: `p-${n}`,
    position: n,
    tier,
    player: {
      id: `p-${n}`,
      full_name: `Player Number${n}`,
      position: 'WR',
      team: 'PHI',
      headshot_url: null,
      status: null,
      projected_pts_ppr: 20,
      projected_pts_half_ppr: 16,
      projected_pts_standard: 12,
    },
    // Preseason: every game still to come.
    stats: { current_pts: null, current_games: 0, last_pts: null, last_games: 0, projected_pts: 20, games_left: 17 },
  } as unknown as ListPlayerWithPlayer
}

function list(over: Record<string, unknown> = {}): ListWithDetails {
  return {
    id: 'l1',
    owner_id: 'u-kelly',
    title: 'Week 7 board',
    slug: 'week-7',
    description: null,
    is_big_board: true,
    ai_persona_id: null,
    scoring_system_id: 'ss-1',
    ranking_mode: 'ranked',
    position_filter: null,
    thumbnail_url: null,
    is_owner: false,
    is_favorited: false,
    players: [entry(1), entry(2), entry(3)],
    links: [],
    tags: [],
    ...over,
  } as unknown as ListWithDetails
}

const render = () =>
  renderToStaticMarkup(createElement(Fragment, null, createElement(CommunityDetail, { listId: 'l1', onBack: () => {} })))
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')

/** The row numbers, in order (the 13px tabular figure before each headshot). */
const numbers = (out: string) => [...out.matchAll(/tabular-nums text-m-t3">(\d+)<\/span>/g)].map((m) => Number(m[1]))
/** The projections, in order. */
const projections = (out: string) => [...out.matchAll(/tabular-nums[^"]*">(\d+\.\d)<\/span>/g)].map((m) => m[1])

beforeEach(() => {
  h.frames = { data: new Map(), isError: false }
  h.list = list()
  h.meta = { data: { ownerUsername: 'kelly', author: PERSON, scoring: null }, isError: false }
  h.metaArg = undefined
  h.comments = { data: undefined }
  h.sheet = null
  h.persona = undefined
  h.coverOff = false
  h.coverWatchReady = []
  h.community = false
  h.reported = false
  useReportedStore.setState({ reported: {} })
})

/** A pill's opening tag, found by its data attribute. */
const pill = (out: string, attr: string) => out.match(new RegExp(`<button[^>]*${attr}[^>]*>`))?.[0] ?? ''
/** A pill's whole markup. */
const pillHtml = (out: string, attr: string) =>
  out.match(new RegExp(`<button[^>]*${attr}[^>]*>.*?</button>`))?.[0] ?? ''

describe('the Community detail — Like, Comments, Follow (gap list §3 #26)', () => {
  it('Like shows the list’s count, pressed and filled once you’ve liked it', () => {
    h.list = list({ like_count: 12, is_liked: false })
    let out = render()
    expect(pill(out, 'data-like')).toContain('aria-pressed="false"')
    expect(pill(out, 'data-like')).toContain('aria-label="Like · 12 likes"')
    expect(pillHtml(out, 'data-like')).toContain('>12</span>')
    expect(pillHtml(out, 'data-like')).toContain('fill="none"')

    h.list = list({ like_count: 1, is_liked: true })
    out = render()
    expect(pill(out, 'data-like')).toContain('aria-pressed="true"')
    expect(pill(out, 'data-like')).toContain('text-accent')
    expect(pill(out, 'data-like')).toContain('aria-label="Like · 1 like"')
    expect(pillHtml(out, 'data-like')).toContain('fill="currentColor"')
  })

  it('an unknown liked state (or no count) reads as not liked, 0 — never a guess', () => {
    h.list = list({ like_count: null, is_liked: null })
    const out = render()
    expect(pill(out, 'data-like')).toContain('aria-pressed="false"')
    expect(pillHtml(out, 'data-like')).toContain('>0</span>')
  })

  it('big counts are compact (1.2k)', () => {
    h.list = list({ like_count: 1234 })
    expect(pillHtml(render(), 'data-like')).toContain('>1.2k</span>')
  })

  it('Comments: no number until the thread is read, then its total', () => {
    let out = render()
    expect(pill(out, 'data-comments')).toContain('aria-label="Comments"')
    expect(pillHtml(out, 'data-comments')).not.toMatch(/tabular-nums">\d/)

    h.comments = { data: { pagination: { total: 3 } } }
    out = render()
    expect(pill(out, 'data-comments')).toContain('aria-label="Comments · 3 comments"')
    expect(pillHtml(out, 'data-comments')).toContain('>3</span>')
  })

  it('the Comments sheet is the list’s, on its own switch, with your name on the composer', () => {
    render()
    expect(h.sheet).toMatchObject({ open: false, listId: 'l1', enabled: true, viewer: { username: 'me', avatarUrl: null } })
    h.list = list({ comments_enabled: false })
    render()
    expect(h.sheet).toMatchObject({ enabled: false })
  })

  it('the pills sit in one row: Like, Comments, Save, Share', () => {
    const out = render()
    const at = (needle: string) => out.indexOf(needle)
    expect(at('data-like')).toBeLessThan(at('data-comments'))
    expect(at('data-comments')).toBeLessThan(at('>Save<'))
    expect(at('>Save<')).toBeLessThan(at('Share'))
  })

  it('Follow: the phone pill on someone else’s list; none on yours or an AI expert’s', () => {
    expect(render()).toMatch(/<button[^>]*aria-pressed="false"[^>]*h-\[30px\][^>]*>Follow<\/button>/)
    h.list = list({ is_owner: true })
    expect(render()).not.toContain('>Follow<')
    h.list = list({ ai_persona_id: 'persona-1' })
    h.meta = { data: { ownerUsername: 'fieldscout', author: EXPERT, scoring: 'PPR' }, isError: false }
    expect(render()).not.toContain('>Follow<')
  })
})

describe('the Community detail — scoring', () => {
  it('a ranking with no saved scoring: "Ranking · Half PPR" and Half PPR projections', () => {
    const out = render()
    expect(out).toContain('Ranking · Half PPR')
    expect(projections(out)).toEqual(['16.0', '16.0', '16.0'])
  })

  it('a saved scoring wins: 0.25 PPR, halfway between Standard and Half', () => {
    h.list = list({ scoring_format: 'quarter' })
    const out = render()
    expect(out).toContain('Ranking · 0.25 PPR')
    expect(projections(out)).toEqual(['14.0', '14.0', '14.0'])
  })

  it('an AI expert’s board with none saved: its persona’s usual scoring, as 190 saves it', () => {
    h.list = list({ is_big_board: false, ai_persona_id: 'persona-1' })
    h.meta = { data: { ownerUsername: 'fieldscout', author: EXPERT, scoring: 'PPR' }, isError: false }
    const out = render()
    expect(out).toContain('Ranking · PPR')
    expect(projections(out)).toEqual(['20.0', '20.0', '20.0'])
  })

  it('…an unknown one is Half PPR; and until it is read the pill says just "Ranking" (no guessed projections)', () => {
    h.list = list({ is_big_board: false, ai_persona_id: 'persona-1' })
    h.meta = { data: { ownerUsername: 'fieldscout', author: EXPERT, scoring: null }, isError: false }
    expect(render()).toContain('Ranking · Half PPR')
    h.meta = { data: undefined, isError: false }
    const out = render()
    expect(out).toMatch(/>Ranking<\/span>/)
    expect(out).not.toContain('Ranking ·')
    expect(projections(out)).toEqual([])
  })

  describe('the numbers are the season projection the Lists column shows, not the stored forecast', () => {
    const ppr = { scoring_format: 'ppr' }
    const stats = (over: Record<string, unknown>) => ({ ...entry(1), stats: { ...entry(1).stats, ...over } }) as ListPlayerWithPlayer

    it('on IR all year: nothing left to project, in PPR and in Half PPR', () => {
      const players = [stats({ projected_pts: 0, games_left: 0 })]
      h.list = list({ ...ppr, players })
      expect(projections(render())).toEqual(['0.0'])
      h.list = list({ players })
      expect(projections(render())).toEqual(['0.0'])
    })

    it('on IR after 7 games: exactly the points he has', () => {
      const players = [stats({ projected_pts: 173.6, games_left: 0 })]
      h.list = list({ ...ppr, players })
      expect(projections(render())).toEqual(['173.6'])
      h.frames = { data: new Map([['p-1', { season: { games: 7, pts: { ppr: 173.6, half: 145.1, quarter: 130.9, standard: 116.6 } } }]]), isError: false }
      h.list = list({ players })
      expect(projections(render())).toEqual(['145.1'])
    })

    it('healthy with 2 left: his pace over them', () => {
      h.frames = { data: new Map([['p-1', { season: { games: 15, pts: { ppr: 300, half: 270, quarter: 255, standard: 240 } } }]]), isError: false }
      h.list = list({ players: [stats({ games_left: 2 })] })
      expect(projections(render())).toEqual(['306.0'])
    })

    it('only a scoring other than PPR reads the weekly rows; no number until they land, and a failure says so', () => {
      h.framesOn = []
      h.list = list(ppr)
      render()
      expect(h.framesOn).toEqual([false])
      h.list = list()
      h.frames = { data: undefined, isError: false }
      expect(projections(render())).toEqual([])
      expect(render()).not.toContain('Projections could not be loaded.')
      h.frames = { data: undefined, isError: true }
      expect(render()).toContain('Projections could not be loaded.')
    })
  })

  it('never asks for a scoring system (190 doesn’t read one)', () => {
    render()
    expect(h.metaArg).toEqual({ owner_id: 'u-kelly', ai_persona_id: null, scoring_system_id: null })
  })
})

describe('the Community detail — "Season proj" (gap list §3 #29)', () => {
  /** The column label on the players heading row. */
  const label = (out: string) => out.match(/<span[^>]*data-proj-label[^>]*>([^<]*)<\/span>/)
  /** Each row button's screen-reader label before its projection. */
  const rowLabels = (out: string) =>
    [...out.matchAll(/<span class="sr-only">([^<]*)<\/span><span class="[^"]*tabular-nums[^"]*">\d+\.\d<\/span>/g)].map((m) => m[1])

  it('the projections are labelled "Season proj" — once, on the players heading row', () => {
    const out = render()
    expect(label(out)?.[1]).toBe('Season proj')
    expect(out.match(/data-proj-label/g)).toHaveLength(1)
    // It sits beside "Ranked players · 3", after it, before the first row
    // (the table, past the cover's heads).
    const table = out.slice(out.indexOf('Ranked players'))
    expect(table).toContain('data-proj-label')
    expect(table.indexOf('data-proj-label')).toBeLessThan(table.indexOf('Player Number1'))
  })

  it('screen readers hear it on each row instead of the heading', () => {
    const out = render()
    expect(label(out)?.[0]).toContain('aria-hidden="true"')
    expect(rowLabels(out)).toEqual(['Season proj', 'Season proj', 'Season proj'])
  })

  it('a plain list is labelled too (its numbers are the same season ones)', () => {
    h.list = list({ is_big_board: false, slug: 'rb-targets', ranking_mode: 'unranked' })
    const out = render()
    expect(label(out)?.[1]).toBe('Season proj')
    expect(projections(out)).toEqual(['16.0', '16.0', '16.0'])
  })

  it('no label over a column with no numbers: scoring not read yet, no projections, no players', () => {
    h.list = list({ is_big_board: false, ai_persona_id: 'persona-1' })
    h.meta = { data: undefined, isError: false }
    expect(label(render())).toBeNull()

    h.meta = { data: { ownerUsername: 'kelly', author: PERSON, scoring: null }, isError: false }
    const none = entry(1)
    Object.assign(none.player, { projected_pts_ppr: null, projected_pts_half_ppr: null, projected_pts_standard: null })
    h.list = list({ players: [none] })
    let out = render()
    expect(label(out)).toBeNull()
    expect(out).not.toContain('Season proj')

    h.list = list({ players: [] })
    out = render()
    expect(out).toContain('Ranked players')
    expect(label(out)).toBeNull()
  })

  it('one player with a projection is enough for the label; the others show none', () => {
    const none = entry(2)
    Object.assign(none.player, { projected_pts_ppr: null, projected_pts_half_ppr: null, projected_pts_standard: null })
    h.list = list({ players: [entry(1), none] })
    const out = render()
    expect(label(out)?.[1]).toBe('Season proj')
    expect(projections(out)).toEqual(['16.0'])
    expect(rowLabels(out)).toEqual(['Season proj'])
  })
})

describe('the Community detail — projections are dark blue (D497; gap list §4 item 15)', () => {
  /** Each projection's class list, in order. */
  const projClasses = (out: string) => [...out.matchAll(/<span class="([^"]*tabular-nums[^"]*)">\d+\.\d<\/span>/g)].map((m) => m[1]!)

  it('every projection is the phone’s projection blue (M_PROJ_TEXT), never the ink of points scored', () => {
    h.list = list({ is_big_board: false, slug: 'rb-targets', ranking_mode: 'ranked' })
    const classes = projClasses(render())
    expect(classes).toHaveLength(3)
    for (const c of classes) {
      expect(c.split(' ')).toContain(M_PROJ_TEXT)
      expect(c).not.toMatch(/(?<![\w-])text-(?:m-t\d|m-ink|ink)(?![\w-])/)
    }
  })

  it('…on a tiered list and an unnumbered one too; the row numbers and the label stay grey', () => {
    h.list = list({ is_big_board: false, slug: 'tiers', ranking_mode: 'tier_only', players: [entry(1, 'S'), entry(2, 'A')] })
    let out = render()
    expect(projClasses(out).map((c) => c.split(' ').includes(M_PROJ_TEXT))).toEqual([true, true])
    h.list = list({ is_big_board: false, slug: 'rb-targets', ranking_mode: 'unranked' })
    out = render()
    expect(projClasses(out).map((c) => c.split(' ').includes(M_PROJ_TEXT))).toEqual([true, true, true])

    h.list = list({ is_big_board: false, slug: 'rb-targets', ranking_mode: 'ranked' })
    out = render()
    expect(out).toMatch(/tabular-nums text-m-t3">1<\/span>/)
    expect(out).toMatch(/data-proj-label="true" class="[^"]*text-m-t3[^"]*">Season proj</)
    expect(out).not.toMatch(/text-m-proj[^>]*>(?:\d+|Season proj)</)
  })
})

describe('the Community detail — numbers and tiers (isNumbered / hasTiers)', () => {
  const tiered = [entry(1, 'S'), entry(2, 'S'), entry(3, 'A')]

  it('a ranked list: 1-2-3, no tier headings', () => {
    h.list = list({ is_big_board: false, slug: 'rb-targets', ranking_mode: 'ranked' })
    const out = render()
    expect(numbers(out)).toEqual([1, 2, 3])
    expect(out).not.toContain('Tier 1')
  })

  it('a plain (unranked) list: no numbers, no headings', () => {
    h.list = list({ is_big_board: false, slug: 'rb-targets', ranking_mode: 'unranked' })
    const out = render()
    expect(numbers(out)).toEqual([])
    expect(out).not.toContain('Tier 1')
    expect(out).toContain('Player Number3')
  })

  it('a tier-only list: tier headings, no numbers', () => {
    h.list = list({ is_big_board: false, slug: 'rb-targets', ranking_mode: 'tier_only', players: tiered })
    const out = render()
    expect(numbers(out)).toEqual([])
    expect(out).toMatch(/<h3[^>]*><span[^>]*>Tier 1<\/span><\/h3>/)
    expect(out).toMatch(/<h3[^>]*><span[^>]*>Tier 2<\/span><\/h3>/)
    // Each player under his tier, in list order (the table, past the cover).
    const table = out.slice(out.indexOf('Players · 3'))
    expect(table.indexOf('Tier 1')).toBeLessThan(table.indexOf('Player Number1'))
    expect(table.indexOf('Player Number2')).toBeLessThan(table.indexOf('Tier 2'))
    expect(table.indexOf('Tier 2')).toBeLessThan(table.indexOf('Player Number3'))
  })

  it('ranked with tiers: the headings, and the numbers run on through them', () => {
    h.list = list({ is_big_board: false, slug: 'rb-targets', ranking_mode: 'rank_and_tier', players: tiered })
    const out = render()
    expect(numbers(out)).toEqual([1, 2, 3])
    expect(out).toContain('Tier 1')
    expect(out).toContain('Tier 2')
  })
})

describe('the Community detail — a ranking offers no Duplicate (Chris, 2026-10-19)', () => {
  it('someone else’s season board, weekly board or AI expert board, and your own: no Duplicate', () => {
    for (const over of [
      {},
      { is_big_board: false, slug: 'week-6-big-board-1760000000000' },
      { is_big_board: false, slug: 'top-25-rb-ppr', ai_persona_id: 'p1' },
      { is_owner: true },
    ]) {
      h.list = list(over)
      const out = render()
      // The detail rendered (its players are there) — and no Duplicate.
      expect(out, JSON.stringify(over)).toContain('Player Number3')
      expect(out, JSON.stringify(over)).not.toMatch(/Duplicat/)
    }
  })
})

/**
 * Audit lists-2: someone else's shared list opens here on a phone while
 * Community is on (`inAppListHref`), so an AI expert's list keeps the share page's
 * "Generated by FieldScout AI" line (spec-ai-expert-personas UI requirement 4)
 * — the List view's own line (`ListAiAttribution`), not a copy.
 */
describe('the Community detail — an AI expert’s list says it was made by AI (audit lists-2)', () => {
  const EXPERT_BOARD = { is_big_board: false, slug: 'top-25-rb-ppr', ai_persona_id: 'p1' }

  it('names the expert under the players', () => {
    h.list = list(EXPERT_BOARD)
    h.meta = { data: { ownerUsername: 'bathew_ai', author: EXPERT, scoring: 'PPR' }, isError: false }
    h.persona = { username: 'bathew', display_name: 'Bathew Merry' }
    const out = render()
    expect(out).toContain('data-list-ai-attribution')
    expect(out).toContain('Generated by FieldScout AI as ')
    expect(out).toContain('Bathew Merry')
    expect(out).toContain(' — a fictional, parody analyst persona not affiliated with any real person.')
    expect(out.indexOf('data-list-ai-attribution')).toBeGreaterThan(out.indexOf('Player Number3'))
  })

  it('a switched-off expert’s list has no line; nor has a person’s', () => {
    h.list = list(EXPERT_BOARD)
    h.persona = null
    expect(render()).not.toContain('Generated by FieldScout AI')
    h.list = list()
    h.persona = { username: 'bathew', display_name: 'Bathew Merry' }
    expect(render()).not.toContain('Generated by FieldScout AI')
  })

  /** The Scout AI note's markup. */
  const noteOf = (out: string) => out.match(/<p[^>]*data-scout-ai-note[^>]*>.*?<\/p>/)?.[0] ?? ''

  it('says so up top too: one Scout AI line right under the author (plan C8, readiness F2)', () => {
    h.list = list(EXPERT_BOARD)
    h.meta = { data: { ownerUsername: 'bathew_ai', author: EXPERT, scoring: 'PPR' }, isError: false }
    h.persona = { username: 'bathew', display_name: 'Bathew Merry' }
    const out = render()
    const note = noteOf(out)
    expect(note).toContain('Scout AI · An AI expert’s ranking, made by FieldScout AI')
    // Home's Scout AI label: the blue dot, small grey type, on one line.
    expect(note).toContain('rounded-full bg-accent')
    expect(note).toContain('text-[11px]')
    expect(note).toContain('truncate')
    // Under the author's handle, above Save / Share and the players.
    const at = out.indexOf('data-scout-ai-note')
    expect(at).toBeGreaterThan(out.indexOf('@bathew-merry-ai'))
    expect(at).toBeLessThan(out.indexOf('Save'))
    expect(at).toBeLessThan(out.indexOf('Ranked players'))
    // The full line still closes the page.
    expect(out).toContain('data-list-ai-attribution')
  })

  it('shows before the expert is read (the board is AI-made either way)', () => {
    h.list = list(EXPERT_BOARD)
    h.persona = undefined
    expect(noteOf(render())).toContain('Scout AI')
  })

  it('a switched-off expert’s board has no note; a person’s list never has one', () => {
    h.list = list(EXPERT_BOARD)
    h.persona = null
    expect(render()).not.toContain('data-scout-ai-note')
    h.list = list({ is_big_board: false, slug: 'my-sleepers' })
    h.persona = { username: 'bathew', display_name: 'Bathew Merry' }
    const out = render()
    expect(out).not.toContain('data-scout-ai-note')
    expect(out).not.toContain('Scout AI')
  })
})

/**
 * Plan C7 (readiness S16; the List view's gap list #25 bar): on a long list —
 * an AI stat list can run past 100 players — Back used to scroll away with
 * the cover. Once the cover has scrolled off, the List view's own slim bar
 * (`SlimBar`, not a copy) holds Back and the title at the top. Where the
 * cover has only Back (your own list, or Community off), the bar has no ⋯ or
 * Edit; on someone else's list the cover's ⋯ (plan C10) is on the bar too —
 * pinned in the next block.
 */
describe('the Community detail — the slim Back bar (plan C7)', () => {
  /** The slim bar's markup, from its anchor up to the cover. */
  const barOf = (out: string) => {
    const at = out.indexOf('data-list-slim-bar')
    expect(at).toBeGreaterThan(-1)
    const coverAt = out.indexOf('<div class="relative">', at)
    expect(coverAt).toBeGreaterThan(at)
    return { at, bar: out.slice(at, coverAt) }
  }

  it('floats over the top of the page, ahead of the cover, hidden and inert until the cover scrolls off', () => {
    const out = render()
    const { at, bar } = barOf(out)
    // A zero-height sticky anchor: it takes no room, so nothing moves when
    // the bar appears — the first thing in the page's scroller.
    expect(out.slice(out.lastIndexOf('<div', at), at)).toContain('class="sticky top-0 z-20 h-0"')
    expect(out.indexOf('overflow-y-auto')).toBeLessThan(at)
    expect(bar).toContain('inert=""')
    expect(bar).toContain('invisible opacity-0')
    expect(bar).toContain('h-12')
  })

  it('Back · the title, and nothing else (the cover has only Back)', () => {
    const { bar } = barOf(render())
    const back = bar.indexOf('aria-label="Back"')
    const title = bar.indexOf('>Week 7 board<')
    expect(back).toBeGreaterThan(-1)
    expect(title).toBeGreaterThan(back)
    expect(bar).not.toContain('List options')
    expect(bar).not.toContain('>Edit<')
    // Your own list too: Edit lives on your Lists, not here.
    h.list = list({ is_owner: true })
    expect(barOf(render()).bar).not.toContain('>Edit<')
  })

  it('the cover scrolled off: the bar shows and can be used', () => {
    h.coverOff = true
    const { bar } = barOf(render())
    expect(bar).toContain('visible opacity-100')
    expect(bar).not.toContain('invisible')
    expect(bar).not.toContain('inert')
  })

  it('the cover is watched as soon as the list is on screen', () => {
    render()
    expect(h.coverWatchReady.at(-1)).toBe(true)
  })

  it('is clear of the notch once — the dialog pads its scroller, so the bar adds none', () => {
    // The dialog itself is stubbed here (a portal renders nothing on the
    // server), so its padding is read from the source.
    const source = readFileSync(path.resolve(process.cwd(), 'src/components/mobile/community/community-detail.tsx'), 'utf8')
    expect(source).toMatch(/className="fixed inset-0 z-50 [^"]*pt-\[env\(safe-area-inset-top\)\]/)
    expect(barOf(render()).bar).not.toContain('safe-area-inset-top')
  })

  it('themed for light and dark: m-* tokens, no dark: variants, no resting shadow', () => {
    const { bar } = barOf(render())
    expect(bar).toContain('bg-m-b0')
    expect(bar).toContain('border-m-b2')
    expect(bar).toContain('text-m-t1')
    expect(bar).not.toMatch(/\bdark:/)
    expect(bar).not.toMatch(/\bshadow-/)
  })

  it('no bar while the list loads (there is no cover yet; Back sits on the placeholder)', () => {
    h.list = undefined
    const out = render()
    expect(out).not.toContain('data-list-slim-bar')
    expect(out).toContain('aria-label="Back"')
  })
})

/**
 * Plan C10: Report on the phone Community list page — a ⋯ on the cover (the
 * List view's, top right) and on the slim bar, on someone else's list only.
 * Its sheet holds Report list, then "Reported" once the database says so.
 */
describe('the Community detail — the ⋯ and Report (plan C10)', () => {
  beforeEach(() => {
    h.community = true
  })

  const coverOf = (out: string) => out.slice(out.indexOf('<div class="relative">'), out.indexOf('data-community-list-options') === -1 ? undefined : out.indexOf('data-community-list-options'))

  it('someone else’s list: a ⋯ on the cover, top right, and on the slim bar', () => {
    const out = render()
    expect(out).toContain('data-cover-options')
    expect(pill(out, 'data-cover-options')).toContain('absolute right-3')
    expect(pill(out, 'data-cover-options')).toContain('aria-label="List options"')
    const bar = out.slice(out.indexOf('data-list-slim-bar'), out.indexOf('<div class="relative">'))
    expect(bar).toContain('aria-label="List options"')
    expect(coverOf(out)).toContain('aria-label="Back"')
  })

  it('…its sheet holds Report list', () => {
    const out = render()
    const sheet = out.slice(out.indexOf('data-community-list-options'))
    expect(sheet).toContain('data-report="list"')
    expect(sheet).toContain('Report list')
  })

  it('…and "Reported" once the database has answered — not a control', () => {
    // A server render reads a store's first state, so the row is drawn
    // directly; the sheet's wiring to the session's marks is read from source.
    const out = renderToStaticMarkup(createElement(ReportRow, { type: 'list', reported: true, onReport: () => {} }))
    expect(out).toContain('data-reported="list"')
    expect(out).toContain('>Reported<')
    expect(out).not.toContain('<button')
    expect(out).not.toContain('Report list')
    const source = readFileSync(path.resolve(process.cwd(), 'src/components/mobile/community/community-detail.tsx'), 'utf8')
    expect(source).toContain("reported={wasReported(reportedMarks, user?.id, 'list', list.id)}")
  })

  it('your own list: no ⋯ at all (Report is never offered on your own — prevent, don’t refuse)', () => {
    h.list = list({ is_owner: true, owner_id: 'u-me' })
    const out = render()
    expect(out).not.toContain('data-cover-options')
    expect(out).not.toContain('aria-label="List options"')
    expect(out).not.toContain('Report list')
  })

  it('while Community is off: no ⋯ (the page is as it was)', () => {
    h.community = false
    const out = render()
    expect(out).not.toContain('data-cover-options')
    expect(out).not.toContain('Report list')
  })

  it('themed for light and dark: the ⋯ is the cover’s own glass button; the sheet is on m-* tokens, no dark: variants', () => {
    const out = render()
    expect(pill(out, 'data-cover-options')).toContain('bg-black/35 text-white')
    const sheet = out.slice(out.indexOf('data-community-list-options'))
    expect(sheet).not.toMatch(/\bdark:/)
  })
})

describe('the Community detail — a list with nobody on it (WPO-4)', () => {
  it('says “No players on this list yet.” under the players heading — never a count over blank space', () => {
    h.list = list({ is_big_board: false, players: [] })
    const out = render()
    expect(out).toMatch(/Players · 0/)
    const empty = out.match(/<p[^>]*data-list-empty[^>]*>([^<]*)<\/p>/)
    expect(empty?.[1]).toBe('No players on this list yet.')
    expect(out.indexOf('data-list-empty')).toBeGreaterThan(out.indexOf('Players · 0'))
    // Themed for light and dark: m-* tokens, no dark: variants.
    expect(empty?.[0]).toContain('text-m-t3')
    expect(empty?.[0]).not.toMatch(/\bdark:/)
  })

  it('a list with players has no such line', () => {
    expect(render()).not.toContain('data-list-empty')
  })
})

describe('the Community detail — an AI expert’s byline (XPR-1)', () => {
  it('names the expert as plain text — the shared PersonaHandle, never a person’s profile link', () => {
    h.list = list({ is_big_board: false, slug: 'top-25-rb-ppr', ai_persona_id: 'p1' })
    h.meta = { data: { ownerUsername: 'fieldscout-ai', author: EXPERT, scoring: 'PPR' }, isError: false }
    const out = render()
    expect(out).toMatch(/<span data-persona-handle="bathew-merry-ai">@bathew-merry-ai<\/span>/)
    expect(out).not.toContain('data-username-link')
    expect(out).not.toContain('fieldscout-ai')
  })
})
