/**
 * The top bar's main menu — its order (Community launch plan C7, readiness F3).
 *
 * Chris (2026-10-27) put Community in the main menu right after Lists. It
 * used to sit under More, closed by default. It is behind its own switch
 * (`featureFlags.community`), so with Community off the menu is exactly what
 * it was: Home · Lists · Players. With the rankings rows on, Community stays
 * right after Lists.
 *
 * The menu moved from the left sidebar into the top bar (Chris, 2026-12-30);
 * the left sidebar now belongs to a league (`leagues/league-sidebar.tsx`).
 *
 * `PRIMARY` is built when the module loads, so each case loads a fresh copy
 * of the menu under its own switches. The More list's contents are pinned
 * by `more-lists.test.ts` (Community is in neither More list).
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ usePathname: () => '/app' }))
const leagues = { current: [] as unknown[] }
vi.mock('@/hooks/use-leagues', () => ({ useLeagues: () => ({ data: leagues.current }) }))

type Flags = {
  community: boolean
  bigBoard: boolean
  weeklyRanks: boolean
  leagues: boolean
  mockDrafts: boolean
  highlights: boolean
}

const OFF: Flags = { community: false, bigBoard: false, weeklyRanks: false, leagues: false, mockDrafts: true, highlights: false }

async function renderMenu(flags: Partial<Flags>, pathname = '/app'): Promise<string> {
  vi.resetModules()
  vi.doMock('@/lib/feature-flags', () => ({ featureFlags: { ...OFF, ...flags } }))
  vi.doMock('next/navigation', () => ({ usePathname: () => pathname }))
  const { MainNav } = await import('./main-nav')
  return renderToStaticMarkup(createElement(MainNav))
}

/** The main menu's rows, in order: each `<a>` in the nav's label. */
function rows(html: string): string[] {
  const nav = html.slice(html.indexOf('<nav'), html.indexOf('</nav>'))
  return [...nav.matchAll(/<a\b[^>]*>[\s\S]*?<span[^>]*>([^<]+)<\/span><\/a>/g)].map((m) => m[1]!)
}

/** The link(s) marked as the page you are on. */
function current(html: string): string[] {
  return [...html.matchAll(/<a\b[^>]*aria-current="page"[^>]*>/g)].map((m) => /href="([^"]+)"/.exec(m[0])![1]!)
}

/** A menu button in the bar (Leagues / More), by its label; '' if absent. */
function menuButton(html: string, label: string): string {
  return new RegExp(`<button\\b[^>]*>${label}<`).exec(html)?.[0] ?? ''
}

afterEach(() => {
  leagues.current = []
  vi.doUnmock('@/lib/feature-flags')
})

describe('the desktop main menu (plan C7)', () => {
  it('Community on: Home · Lists · Community · Players', async () => {
    expect(rows(await renderMenu({ community: true }))).toEqual(['Home', 'Lists', 'Community', 'Players'])
  })

  it('Community links to the Community feed', async () => {
    const html = await renderMenu({ community: true })
    expect(html).toMatch(/<a[^>]*href="\/app\/explore"[^>]*>[\s\S]*?Community<\/span><\/a>/)
  })

  it('Community off: no Community row anywhere — the menu is Home · Lists · Players', async () => {
    const html = await renderMenu({ community: false })
    expect(rows(html)).toEqual(['Home', 'Lists', 'Players'])
    expect(html).not.toContain('/app/explore')
    expect(html).not.toContain('Community')
  })

  it('with the rankings rows on, Community stays right after Lists', async () => {
    expect(rows(await renderMenu({ community: true, bigBoard: true, weeklyRanks: true }))).toEqual([
      'Home',
      'Lists',
      'Community',
      'Big Board',
      'Rankings',
      'Players',
    ])
  })

  it('Highlights on: right after Players, and selected on its own pages', async () => {
    const html = await renderMenu({ highlights: true, community: true }, '/app/highlights')
    expect(rows(html)).toEqual(['Home', 'Lists', 'Community', 'Players', 'Highlights'])
    expect(current(html)).toEqual(['/app/highlights'])
  })

  it('Highlights off: no row', async () => {
    expect(await renderMenu({})).not.toContain('/app/highlights')
  })

  it('on a Community page its row is the selected one', async () => {
    const html = await renderMenu({ community: true }, '/app/explore')
    expect(current(html)).toEqual(['/app/explore'])
  })
})

describe('Leagues and More, at the end of the bar', () => {
  const LEAGUE = { id: 'lg-1', name: 'Sunday League', avatar_url: null, my_role: 'manager' }

  it('Leagues is in the bar before and after your leagues load, and is the selected item on every league page', async () => {
    expect(menuButton(await renderMenu({ leagues: true }), 'Leagues')).not.toBe('')
    leagues.current = [LEAGUE]
    expect(menuButton(await renderMenu({ leagues: true }), 'Leagues')).toContain('data-state="inactive"')
    expect(menuButton(await renderMenu({ leagues: true }, '/app/leagues/lg-1/schedule'), 'Leagues')).toContain('data-state="active"')
  })

  it('with the leagues release off there is no Leagues menu', async () => {
    leagues.current = [LEAGUE]
    expect(menuButton(await renderMenu({ leagues: false }), 'Leagues')).toBe('')
  })

  it('More is always there, and selected on the pages it holds', async () => {
    expect(menuButton(await renderMenu({}), 'More')).toContain('data-state="inactive"')
    for (const page of ['/app/stats', '/app/trade-calculator', '/app/mocks']) {
      expect(menuButton(await renderMenu({}, page), 'More'), page).toContain('data-state="active"')
    }
  })
})
