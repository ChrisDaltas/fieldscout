import { beforeEach, describe, expect, it } from 'vitest'

import { usePlayerPageListStore } from './player-page-list-store'

const store = () => usePlayerPageListStore.getState()
const list = { listId: 'l1', listTitle: 'Sleepers' }

beforeEach(() => usePlayerPageListStore.setState({ handOff: null }))

describe('the list handed to a player’s page', () => {
  it('is kept with the player it was opened on', () => {
    store().handOver('p1', list)
    expect(store().handOff).toEqual({ playerId: 'p1', list })
  })

  it('goes when a player is opened from no list', () => {
    store().handOver('p1', list)
    store().handOver('p2', null)
    expect(store().handOff).toBeNull()
  })

  it('leaving a page drops its own list, never the next page’s', () => {
    store().handOver('p1', list)
    const first = store().handOff
    store().handOver('p2', { listId: 'l2', listTitle: 'Targets' })
    store().release(first)
    expect(store().handOff?.playerId).toBe('p2')
    store().release(store().handOff)
    expect(store().handOff).toBeNull()
  })
})
