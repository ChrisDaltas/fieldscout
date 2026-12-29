/** Where the mini card's Expand goes, and what travels with it. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  url: '/app/lists',
  push: vi.fn(),
  prefetch: vi.fn(),
  shell: null as { onExpand: () => void; expandLabel: string } | null,
}))
// No DOM in this suite: effects run as the component renders.
vi.mock('react', async (orig) => ({
  ...(await orig<typeof import('react')>()),
  useEffect: (effect: () => void) => void effect(),
}))
vi.mock('next/navigation', () => ({
  usePathname: () => new URL(h.url, 'http://test').pathname,
  useRouter: () => ({ push: h.push, prefetch: h.prefetch }),
}))
vi.mock('@/hooks/use-player-stats', () => ({ usePlayerStats: () => ({ data: undefined, isLoading: true, error: null }) }))
vi.mock('@/components/shared/window-shell', () => ({
  WindowShell: (props: { onExpand: () => void; expandLabel: string }) => {
    h.shell = props
    return null
  },
}))

import { usePlayerModalStore } from '@/stores/player-modal-store'
import { usePlayerPageListStore } from '@/stores/player-page-list-store'
import { usePlayerWindowsStore } from '@/stores/player-windows-store'

import { GLOBAL_CARD_CONTEXT, leagueCardContext, type PlayerCardContext } from './player-card-context'
import { PlayerWindow } from './player-window'

const list = { listId: 'l1', listTitle: 'Sleepers' }
const draft: PlayerCardContext = { kind: 'draft', leagueId: 'L1', draftId: 'd1', teamId: 't1' }

function expand({ url = '/app/lists', context = GLOBAL_CARD_CONTEXT, listContext = null as typeof list | null, readOnly = false } = {}) {
  h.url = url
  vi.stubGlobal('window', { location: new URL(url, 'http://test') })
  const win = { playerId: 'p1', context, listContext, readOnly }
  usePlayerWindowsStore.setState({ windows: [win] })
  renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(PlayerWindow, { window: win, stackIndex: 0, zIndex: 60, isTop: true }),
    ),
  )
  h.shell!.onExpand()
  expect(usePlayerWindowsStore.getState().windows).toEqual([])
}

beforeEach(() => {
  h.push.mockClear()
  h.prefetch.mockClear()
  usePlayerModalStore.setState({ target: null })
  usePlayerPageListStore.setState({ handOff: null })
})
afterEach(() => {
  vi.unstubAllGlobals()
  // A static render reads zustand's initial state.
  usePlayerWindowsStore.getInitialState().ambient = null
})

describe('Expand on the mini card', () => {
  it('closes the card and goes to his page, loaded ahead', () => {
    expand()
    expect(h.shell!.expandLabel).toBe('Open player page')
    expect(h.prefetch).toHaveBeenCalledWith('/app/players/p1')
    expect(h.push).toHaveBeenCalledExactlyOnceWith('/app/players/p1')
    expect(usePlayerModalStore.getState().target).toBeNull()
  })

  it('keeps the league the card was opened in', () => {
    expand({ context: leagueCardContext('L1') })
    expect(h.push).toHaveBeenCalledExactlyOnceWith('/app/players/p1?league=L1')
  })

  it('hands his page the list the card was opened from', () => {
    expand({ listContext: list })
    expect(usePlayerPageListStore.getState().handOff).toEqual({ playerId: 'p1', list })
  })

  it('opened from no list, an earlier list is dropped', () => {
    usePlayerPageListStore.getState().handOver('p1', list)
    expand()
    expect(usePlayerPageListStore.getState().handOff).toBeNull()
  })

  it('signed out, the same address: the middleware opens the public page', () => {
    expand({ url: '/', readOnly: true })
    expect(h.push).toHaveBeenCalledExactlyOnceWith('/app/players/p1')
  })

  it('on his page already, only closes; the page keeps its list', () => {
    usePlayerPageListStore.getState().handOver('p1', list)
    expand({ url: '/app/players/p1?league=L1&tab=log', context: leagueCardContext('L1') })
    expand({ url: '/players/p1' })
    expect(h.push).not.toHaveBeenCalled()
    expect(usePlayerPageListStore.getState().handOff?.list).toEqual(list)
  })

  it('on his page in another league, changes the league', () => {
    expand({ url: '/app/players/p1', context: leagueCardContext('L2') })
    expect(h.push).toHaveBeenCalledExactlyOnceWith('/app/players/p1?league=L2')
  })

  it.each([
    ['the card’s own seat', draft, null],
    ['a card opened with no seat inside the room', GLOBAL_CARD_CONTEXT, draft],
  ])('in a draft room it keeps the pop-up: %s', (_name, context, ambient) => {
    usePlayerWindowsStore.getInitialState().ambient = ambient
    expand({ context, listContext: list })
    expect(h.shell!.expandLabel).toBe('Open player view')
    expect(h.push).not.toHaveBeenCalled()
    expect(h.prefetch).not.toHaveBeenCalled()
    expect(usePlayerModalStore.getState().target).toEqual({ playerId: 'p1', leagueId: null, listContext: list })
  })
})
