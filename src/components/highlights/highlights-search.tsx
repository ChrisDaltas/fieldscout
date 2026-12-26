'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { PlayerSearch } from '@/components/players/player-search'

import { playerHighlightsHref } from './highlights-ops'

/**
 * The app's player search, in the page header: picking a player opens his
 * highlights. A field is cut in; its matches drop down over the page (a true overlay, so it
 * carries its shadow). Leaving it or Escape closes and clears it.
 */
export function HighlightsSearch() {
  const router = useRouter()
  // A new key is a fresh, empty search.
  const [round, setRound] = useState(0)
  const reset = () => setRound((n) => n + 1)
  return (
    <div className="relative h-input w-64 shrink-0" data-highlights-search>
      <div
        className="absolute inset-x-0 top-0 z-30 rounded-xl has-[[cmdk-empty]]:shadow-hard-8 has-[[cmdk-item]]:shadow-hard-8 [&:not(:has([cmdk-item],[cmdk-empty]))_[cmdk-root]]:bg-surface-control [&:not(:has([cmdk-item],[cmdk-empty]))_[cmdk-root]]:shadow-well [&_[cmdk-input-wrapper]]:h-[27px] [&_[cmdk-input-wrapper]]:border-b-0 [&_input]:text-[11px]"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) reset()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') reset()
        }}
      >
        <PlayerSearch
          key={round}
          placeholder="Search a player’s highlights"
          onSelect={(player) => {
            reset()
            router.push(playerHighlightsHref(player.id))
          }}
        />
      </div>
    </div>
  )
}
