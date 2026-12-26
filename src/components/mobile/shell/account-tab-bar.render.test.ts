/** The phone's bottom bar outside a league: which tabs show under each switch,
 *  in what order, and which one is lit. */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

const flags = vi.hoisted(() => ({ highlights: false, community: false, leagues: false }))
vi.mock('@/lib/feature-flags', () => ({ featureFlags: flags }))
vi.mock('@/hooks/use-auth', () => ({ useAuth: () => ({ profile: { username: 'dalton', avatar_url: null } }) }))
vi.mock('next/navigation', () => ({ usePathname: () => '/app', useRouter: () => ({ push: () => {} }) }))
vi.mock('@/lib/supabase/client', () => ({ createBrowserClient: () => ({}) }))

import { AccountTabBar } from './mobile-dock'

function bar(on: Partial<typeof flags>, active = 'home') {
  Object.assign(flags, { highlights: false, community: false }, on)
  const html = renderToStaticMarkup(createElement(AccountTabBar, { active }))
  return { html, labels: [...html.matchAll(/font-semibold">([^<]+)<\/span><\/a>/g)].map((m) => m[1]) }
}

describe('the account tab bar', () => {
  it('Highlights sits after Home; Community keeps its place before Players', () => {
    expect(bar({ highlights: true }).labels).toEqual(['Home', 'Highlights', 'Players', 'Profile'])
    expect(bar({ highlights: true, community: true }).labels).toEqual(['Home', 'Highlights', 'Community', 'Players', 'Profile'])
  })
  it('flag off: no Highlights tab', () => {
    const off = bar({})
    expect(off.labels).toEqual(['Home', 'Players', 'Profile'])
    expect(off.html).not.toContain('/app/highlights')
  })
  it('is lit on Highlights', () => {
    expect(bar({ highlights: true }, 'highlights').html).toMatch(/<a[^>]*aria-current="page"[^>]*href="\/app\/highlights"|<a[^>]*href="\/app\/highlights"[^>]*aria-current="page"/)
  })
})
