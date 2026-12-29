/** `/app/players/<id>` on a phone: the profile as a page (tasks-player-page.md §4). */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type ScreenProps = Parameters<typeof import('./mobile-player-profile').ProfileScreen>[0]
const h = vi.hoisted(() => ({ goBack: vi.fn(), screen: null as unknown, flags: { leagues: true } }))
vi.mock('@/lib/feature-flags', () => ({ featureFlags: h.flags }))
vi.mock('@/components/mobile/ui/back-nav', () => ({ useGoBack: () => h.goBack }))
vi.mock('./mobile-player-profile', () => ({
  ProfileScreen: (props: unknown) => {
    h.screen = props
    return null
  },
}))

import { usePlayerModalStore } from '@/stores/player-modal-store'

import { MobilePlayerPage } from './mobile-player-page'
import { PAGE_TAB_KEY, profileTabFor } from './profile-page-tab'
import { useProfileUiStore } from './profile-ui-store'

function page(props: Partial<Parameters<typeof MobilePlayerPage>[0]> = {}): ScreenProps {
  renderToStaticMarkup(createElement(MobilePlayerPage, { playerId: 'p1', ...props }))
  return h.screen as ScreenProps
}

beforeEach(() => {
  h.goBack.mockClear()
  h.flags.leagues = true
  usePlayerModalStore.setState({ target: null })
  vi.stubGlobal('document', { activeElement: null })
  vi.stubGlobal('HTMLElement', class {})
})

describe('the phone player page', () => {
  it('opens the profile for him, in the address’s league and tab', () => {
    expect(page({ leagueId: 'L1', initialTab: 'log' })).toMatchObject({
      target: { playerId: 'p1', leagueId: 'L1', listContext: null },
      pageTab: 'log',
    })
    h.flags.leagues = false
    expect(page({ leagueId: 'L1' }).target?.leagueId).toBeNull()
  })

  it('maps the page’s tabs to the profile’s; anything else is Summary', () => {
    expect(['overview', 'stats', 'log', 'highlights', 'ranks', 'news', 'x', null].map(profileTabFor)).toEqual([
      'summary', 'history', 'log', 'highlights', 'summary', 'summary', 'summary', 'summary',
    ])
    // Each of the phone's own tabs comes back from the key it is kept under.
    for (const [tab, key] of Object.entries(PAGE_TAB_KEY)) expect(profileTabFor(key)).toBe(tab)
  })

  it('Close goes back, else to the Players tab; something finishing inside it does not leave', () => {
    const { nav, onClose } = page()
    onClose()
    expect(h.goBack).not.toHaveBeenCalled()
    expect(nav.kind).toBe('close')
    nav.run()
    expect(h.goBack).toHaveBeenCalledExactlyOnceWith('/app/research')
  })

  it('a teammate opens over the page in the same league, with Close and no stack', () => {
    page({ leagueId: 'L1' }).onOpenPlayer('p2', { name: 'Him', tab: 'team' })
    expect(usePlayerModalStore.getState().target).toEqual({ playerId: 'p2', leagueId: 'L1', listContext: null })
    expect(useProfileUiStore.getState().trail).toEqual([])
  })

  it('his own name opens nothing', () => {
    page().onOpenPlayer('p1', { name: 'Him', tab: 'team' })
    expect(usePlayerModalStore.getState().target).toBeNull()
  })
})
