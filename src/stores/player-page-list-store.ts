import { useEffect, useRef } from 'react'
import { create } from 'zustand'

import type { PlayerListContext } from '@/components/players/player-detail-actions'

/** The list a player's card was opened from, on its way to his page. */
interface ListHandOff {
  playerId: string
  list: PlayerListContext
}

interface PlayerPageListStore {
  handOff: ListHandOff | null
  /** Null: his page is being opened from no list, so an older one goes. */
  handOver: (playerId: string, list: PlayerListContext | null) => void
  /** Drops `handOff` unless a newer one has taken its place. */
  release: (handOff: ListHandOff | null) => void
}

export const usePlayerPageListStore = create<PlayerPageListStore>()((set) => ({
  handOff: null,
  handOver: (playerId, list) => set({ handOff: list ? { playerId, list } : null }),
  release: (handOff) => set((s) => (s.handOff === handOff ? { handOff: null } : s)),
}))

/**
 * The list this player's page was opened from, for "Remove from list", and
 * `forget` for after he is removed. It lasts one visit: leaving the page (or a
 * reload) drops it, so a later visit never offers an old list.
 */
export function usePlayerPageList(playerId: string): { list: PlayerListContext | null; forget: () => void } {
  const handOff = usePlayerPageListStore((s) => (s.handOff?.playerId === playerId ? s.handOff : null))
  const latest = useRef(handOff)
  latest.current = handOff
  const showing = useRef<string | null>(null)
  useEffect(() => {
    showing.current = playerId
    return () => {
      showing.current = null
      const left = latest.current
      // Next tick: React's development double mount isn't leaving.
      setTimeout(() => {
        if (showing.current !== playerId) usePlayerPageListStore.getState().release(left)
      })
    }
  }, [playerId])
  return { list: handOff?.list ?? null, forget: () => usePlayerPageListStore.getState().release(handOff) }
}
