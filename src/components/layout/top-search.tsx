'use client'

import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/utils'
import { useUIStore } from '@/stores/ui-store'

/**
 * Top-bar search trigger — v7 `FSSearch7` look: a 27px grey pill that
 * darkens on hover, with the ⌘K key on white. It opens the search overlay
 * (the command palette owns all live search: players, lists, users, nav).
 * `compact`: just the magnifier below 1280px, where the main menu needs the
 * room.
 */
export function TopSearch({ compact = false }: { compact?: boolean }) {
  const openPalette = useUIStore((s) => s.setCommandPaletteOpen)

  return (
    <button
      type="button"
      onClick={() => openPalette(true)}
      aria-label="Search"
      data-flat
      className={cn(
        'flex h-btn-md min-w-0 items-center text-left text-[11px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        compact
          ? 'w-btn-md justify-center rounded-pill text-ink hover:bg-surface-hover xl:w-full xl:cursor-text xl:justify-start xl:gap-[7px] xl:rounded-md xl:bg-surface-sunken xl:pl-2.5 xl:pr-[5px] xl:text-n-6 xl:shadow-well xl:hover:bg-surface-control'
          : 'w-full cursor-text gap-[7px] rounded-md bg-surface-sunken pl-2.5 pr-[5px] text-n-6 shadow-well hover:bg-surface-control',
      )}
    >
      <Icon name="search" size={12} className="shrink-0" />
      <span className={cn('truncate', compact && 'hidden xl:inline')}>Search</span>
      <kbd
        className={cn(
          'ml-auto hidden h-[17px] shrink-0 items-center rounded-sm bg-white px-[5px] text-[9px] font-semibold text-n-3',
          compact ? 'xl:inline-flex' : 'sm:inline-flex',
        )}
      >
        ⌘K
      </kbd>
    </button>
  )
}
