'use client'

import { useRouter } from 'next/navigation'
import { useLayoutEffect, useRef, useState } from 'react'

import { playerHighlightsHref } from '@/components/highlights/highlights-ops'
import { MOverlay, MOverlayScroll } from '@/components/mobile/trades/m-overlay'
import { MHeadshot } from '@/components/mobile/ui/m-headshot'
import { MIcon } from '@/components/mobile/ui/m-icon'
import { posLabel } from '@/components/mobile/ui/m-pos-chip'
import { useDebounced } from '@/hooks/use-debounced'
import { useHighlightsPlayerSearch } from '@/hooks/use-highlights'

import { MHighlightsError } from './m-highlights-error'

/** The phone's player search for Highlights, full screen like the app's own
 *  search: picking a player opens his highlights. */
export function MHighlightsSearch({ onClose }: { onClose: () => void }) {
  return (
    <MOverlay label="Search a player’s highlights" onClose={onClose}>
      <MHighlightsSearchPanel onClose={onClose} />
    </MOverlay>
  )
}

/** The overlay's contents (exported for the render tests; the overlay itself
 *  portals after mount). */
export function MHighlightsSearchPanel({ onClose, initialQuery = '' }: { onClose: () => void; initialQuery?: string }) {
  const router = useRouter()
  const [raw, setRaw] = useState(initialQuery)
  const q = raw.trim()
  const term = useDebounced(q, 200)
  const search = useHighlightsPlayerSearch(term)
  const inputRef = useRef<HTMLInputElement>(null)

  // Focus in the tap's own commit, so iOS raises the keyboard.
  useLayoutEffect(() => {
    inputRef.current?.focus({ preventScroll: true })
  }, [])

  const settled = term === q && !search.isPlaceholderData
  const players = q && term ? (search.data ?? []) : []
  return (
    <>
      <form
        role="search"
        className="flex h-[52px] flex-none items-center gap-[10px] px-4"
        onSubmit={(e) => {
          e.preventDefault()
          inputRef.current?.blur()
        }}
      >
        <label className="flex h-[38px] min-w-0 flex-1 items-center gap-2 rounded-md bg-m-b2 px-3 shadow-well">
          <MIcon name="search" size={15} stroke={1.8} className="text-m-t4" />
          <input
            ref={inputRef}
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder="Search a player’s highlights"
            aria-label="Search a player’s highlights"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className="min-w-0 flex-1 border-0 bg-transparent text-[15px] font-medium text-m-t1 outline-none placeholder:text-m-t3"
          />
        </label>
        <button type="button" onClick={onClose} className="flex-none text-[15px] font-medium text-accent">
          Cancel
        </button>
      </form>
      <MOverlayScroll className="px-4 pb-[calc(24px+env(safe-area-inset-bottom))]">
        {q === '' ? null : search.isError && term === q ? (
          <MHighlightsError
            title="Couldn’t search players."
            error={search.error}
            retrying={search.isFetching}
            onRetry={() => void search.refetch()}
          />
        ) : players.length > 0 ? (
          <ul>
            {players.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    router.push(playerHighlightsHref(p.id))
                  }}
                  className="flex w-full items-center gap-[10px] border-b border-m-b2 py-2 pl-1 text-left"
                >
                  <MHeadshot player={p} size={34} />
                  <span className="flex min-w-0 flex-1 flex-col gap-px">
                    <span className="truncate text-[14px] font-semibold text-m-t1">{p.full_name}</span>
                    <span className="text-[11px] font-medium text-m-t3">
                      {[posLabel(p.position), p.team].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-10 text-center text-[14px] font-medium text-m-t3">
            {settled && search.data ? 'No players found' : 'Searching…'}
          </p>
        )}
      </MOverlayScroll>
    </>
  )
}
